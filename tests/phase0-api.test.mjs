/**
 * Verrous de la Phase 0 — API d'administration.
 *
 * Ces tests démarrent le VRAI serveur (server.ts compilé par esbuild, comme en
 * production) dans un répertoire de données temporaire, puis vérifient que les
 * protections ne peuvent pas être retirées sans casser la suite :
 *   - jeton admin absent/invalide  -> 401
 *   - ADMIN_TOKEN non configuré    -> 503 (même depuis la boucle locale)
 *   - endpoint newsletter supprimé -> 404 JSON
 *   - routes publiques de lecture  -> toujours 200
 *
 * Aucune donnée du projet n'est lue ni écrite : chaque serveur tourne avec
 * process.cwd() dans un dossier temporaire du système.
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const bundlePath = path.join(projectRoot, '.test-build', 'server.cjs');

const ADMIN_TOKEN = `test-token-${Math.random().toString(36).slice(2)}`;

/** Routes protégées par requireAdmin : [méthode, chemin]. */
const ADMIN_ROUTES = [
  ['POST', '/api/vehicles'],
  ['PUT', '/api/vehicles/v-001'],
  ['DELETE', '/api/vehicles/v-001'],
  ['POST', '/api/vehicles/v-001/simulate-price-drop'],
  ['POST', '/api/faqs'],
  ['PUT', '/api/faqs/faq-1'],
  ['DELETE', '/api/faqs/faq-1'],
  ['POST', '/api/categories'],
  ['PUT', '/api/categories/cat-1'],
  ['DELETE', '/api/categories/cat-1'],
  ['GET', '/api/stats/seller'],
  ['GET', '/api/stats/admin'],
  ['GET', '/api/4x/bank-details'],
  ['POST', '/api/ai/pitch'],
];

function freeLoopbackPort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

/**
 * Démarre le serveur compilé avec un jeu de variables d'environnement donné,
 * dans un répertoire de travail isolé.
 */
async function startServer({ adminToken = '', nodeEnv = 'production' } = {}) {
  const port = await freeLoopbackPort();
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'grauto-phase0-'));

  const env = {
    ...process.env,
    NODE_ENV: nodeEnv,
    PORT: String(port),
    HOST: '127.0.0.1',
    ADMIN_TOKEN: adminToken,
  };
  delete env.GEMINI_API_KEY;

  const child = spawn(process.execPath, [bundlePath], {
    cwd: workDir,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  // Nettoyage fiabilisé : sous Windows, db.json reste verrouillé tant que le
  // processus tourne, d'où la suppression à la sortie plutôt qu'au kill.
  child.on('exit', () => {
    try {
      fs.rmSync(workDir, { recursive: true, force: true });
    } catch {
      /* nettoyage best-effort */
    }
  });

  let output = '';
  child.stdout.on('data', (chunk) => {
    output += chunk;
  });
  child.stderr.on('data', (chunk) => {
    output += chunk;
  });

  const url = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 25_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) break;
    try {
      const res = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(1500) });
      if (res.ok) {
        return {
          url,
          workDir,
          output: () => output,
          stop: () => {
            child.kill();
          },
        };
      }
    } catch {
      /* serveur pas encore prêt */
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }

  child.kill();
  throw new Error(`Le serveur de test n'a pas démarré.\n${output}`);
}

function request(server, method, routePath, { token, body } = {}) {
  const headers = {};
  if (token !== undefined) headers['x-admin-token'] = token;
  if (body !== undefined) headers['content-type'] = 'application/json';
  return fetch(`${server.url}${routePath}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
}

before(() => {
  const esbuildBin = require.resolve('esbuild/bin/esbuild');
  fs.rmSync(path.join(projectRoot, '.test-build'), { recursive: true, force: true });
  execFileSync(
    process.execPath,
    [
      esbuildBin,
      'server.ts',
      '--bundle',
      '--platform=node',
      '--format=cjs',
      '--packages=external',
      '--log-level=warning',
      '--outfile=.test-build/server.cjs',
    ],
    { cwd: projectRoot, stdio: 'inherit' }
  );
});

after(() => {
  fs.rmSync(path.join(projectRoot, '.test-build'), { recursive: true, force: true });
});

describe('ADMIN_TOKEN configuré', () => {
  let server;

  before(async () => {
    server = await startServer({ adminToken: ADMIN_TOKEN, nodeEnv: 'production' });
  });
  after(() => server?.stop());

  test('sans jeton : 401 sur toutes les routes d’administration', async () => {
    for (const [method, routePath] of ADMIN_ROUTES) {
      const res = await request(server, method, routePath, { body: method === 'GET' ? undefined : {} });
      assert.equal(
        res.status,
        401,
        `${method} ${routePath} devrait répondre 401, a répondu ${res.status}`
      );
    }
  });

  test('jeton erroné : 401', async () => {
    const res = await request(server, 'GET', '/api/stats/admin', { token: 'mauvais-jeton' });
    assert.equal(res.status, 401);
  });

  test('jeton valide : accès autorisé', async () => {
    const res = await request(server, 'GET', '/api/stats/admin', { token: ADMIN_TOKEN });
    assert.equal(res.status, 200);
    const payload = await res.json();
    assert.notEqual(payload.error, 'Accès administrateur requis.');
  });

  test('jeton valide via Authorization: Bearer', async () => {
    const res = await fetch(`${server.url}/api/stats/seller`, {
      headers: { authorization: `Bearer ${ADMIN_TOKEN}` },
      signal: AbortSignal.timeout(10_000),
    });
    assert.equal(res.status, 200);
  });

  test('les lectures publiques restent ouvertes', async () => {
    for (const routePath of ['/api/vehicles', '/api/faqs', '/api/categories']) {
      const res = await request(server, 'GET', routePath);
      assert.equal(res.status, 200, `${routePath} devrait rester public`);
    }
  });

  test('la liste des abonnés newsletter est supprimée (404, aucune fuite)', async () => {
    const res = await request(server, 'GET', '/api/newsletter/subscribers');
    assert.equal(res.status, 404);
    assert.match(res.headers.get('content-type') || '', /application\/json/);
    const payload = await res.json();
    assert.equal(payload.subscribers, undefined);
  });
});

describe('ADMIN_TOKEN absent en production', () => {
  let server;

  before(async () => {
    server = await startServer({ adminToken: '', nodeEnv: 'production' });
  });
  after(() => server?.stop());

  test('administration fermée (503), même depuis la boucle locale', async () => {
    for (const [method, routePath] of ADMIN_ROUTES) {
      const res = await request(server, method, routePath, { body: method === 'GET' ? undefined : {} });
      assert.equal(
        res.status,
        503,
        `${method} ${routePath} devrait répondre 503, a répondu ${res.status}`
      );
    }
  });

  test('authentification désactivée sans base : 503 explicite, jamais 200', async () => {
    const session = await request(server, 'GET', '/api/auth/get-session');
    assert.equal(session.status, 503);

    const favorites = await request(server, 'PUT', '/api/account/favorites', {
      body: { favoriteIds: [] },
    });
    assert.ok(
      [401, 503].includes(favorites.status),
      `attendu 401 ou 503, reçu ${favorites.status}`
    );
  });

  test("aucune route d'administration ne répond 2xx", async () => {
    const statuses = [];
    for (const [method, routePath] of ADMIN_ROUTES) {
      const res = await request(server, method, routePath, { body: method === 'GET' ? undefined : {} });
      statuses.push(res.status);
    }
    assert.equal(statuses.some((status) => status >= 200 && status < 300), false);
  });
});
