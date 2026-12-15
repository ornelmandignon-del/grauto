/**
 * Routes photo et nettoyage des photos inutilisées.
 *
 * Ces tests démarrent le VRAI serveur (server.ts compilé par esbuild), comme
 * les tests de la Phase 0, mais avec une base Postgres dédiée : elle est créée
 * au début de la suite puis supprimée à la fin, donc aucune donnée du projet
 * n'est lue ni modifiée. Sans DATABASE_URL, la suite est ignorée.
 *
 * Vérifié :
 *   - envoi d'une image, puis lecture des octets ;
 *   - suppression d'une annonce : ses photos partent avec elle ;
 *   - photo partagée par deux annonces : conservée jusqu'à la dernière ;
 *   - nettoyage horaire : photo ancienne et inutilisée supprimée, photo
 *     ancienne mais utilisée conservée, photo récente conservée.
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
import { Pool } from '@neondatabase/serverless';

const require = createRequire(import.meta.url);
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const buildDir = path.join(projectRoot, '.test-build-media');
const bundlePath = path.join(buildDir, 'server.cjs');

const ADMIN_TOKEN = `media-token-${Math.random().toString(36).slice(2)}`;
const TEST_DATABASE = 'grauto_test_media';
// PNG 1×1 valide : le serveur ne décode pas l'image, mais il exige un PNG.
const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const PNG_BYTES = Buffer.from(PNG_BASE64, 'base64');

/** Lit `.env` sans dépendre de dotenv (le testeur n'est pas le serveur). */
function readEnvFile() {
  const file = path.join(projectRoot, '.env');
  if (!fs.existsSync(file)) return {};
  return Object.fromEntries(
    fs
      .readFileSync(file, 'utf8')
      .split(/\r?\n/)
      .map((line) => /^([A-Z0-9_]+)=(.*)$/.exec(line.trim()))
      .filter(Boolean)
      .map((match) => [match[1], match[2]])
  );
}

function databaseUrlFor(url, database) {
  const copy = new URL(url);
  copy.pathname = `/${database}`;
  return copy.toString();
}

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

async function startServer(databaseUrl) {
  const port = await freeLoopbackPort();
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'grauto-media-'));

  const env = {
    ...process.env,
    NODE_ENV: 'production',
    PORT: String(port),
    HOST: '127.0.0.1',
    ADMIN_TOKEN,
    DATABASE_URL: databaseUrl,
    // Nettoyage toutes les 800 ms pour observer le balayage sans attendre une heure.
    MEDIA_SWEEP_MS: '800',
    RESEND_API_KEY: '',
  };
  delete env.GEMINI_API_KEY;

  const child = spawn(process.execPath, [bundlePath], {
    cwd: workDir,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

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
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) break;
    try {
      const res = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(1500) });
      if (res.ok) {
        return {
          url,
          output: () => output,
          async stop() {
            child.kill();
            const stopDeadline = Date.now() + 8000;
            while (child.exitCode === null && Date.now() < stopDeadline) {
              await new Promise((resolve) => setTimeout(resolve, 100));
            }
            if (child.exitCode === null) child.kill('SIGKILL');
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

function request(server, method, routePath, { body } = {}) {
  return fetch(`${server.url}${routePath}`, {
    method,
    headers: {
      'x-admin-token': ADMIN_TOKEN,
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
}

const env = readEnvFile();
const hasDatabase = Boolean((env.DATABASE_URL || '').trim());
const testDatabaseUrl = hasDatabase ? databaseUrlFor(env.DATABASE_URL, TEST_DATABASE) : '';

let server;
let sql;
let owner;

/** Attend qu'une fonction renvoie vrai, ou échoue avec le journal du serveur. */
async function waitFor(check, description, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`Délai dépassé : ${description}\n${server?.output() || ''}`);
}

async function uploadImage() {
  const res = await request(server, 'POST', '/api/vehicles/images', {
    body: { dataUrl: `data:image/png;base64,${PNG_BASE64}` },
  });
  assert.equal(res.status, 201);
  const payload = await res.json();
  assert.match(payload.id, /^img-/);
  assert.equal(payload.url, `/api/media/${payload.id}`);
  return payload;
}

async function createListing(images) {
  const res = await request(server, 'POST', '/api/vehicles', {
    body: {
      title: 'Annonce de test photo',
      price: 12000,
      specs: { brand: 'Test', model: 'Photo', year: 2021, mileage: 1000 },
      images,
    },
  });
  assert.equal(res.status, 201);
  return res.json();
}

async function mediaExists(id) {
  const row = await sql.query('select 1 from app_media where id = $1', [id]);
  return row.rowCount > 0;
}

before(async () => {
  if (!hasDatabase) return;

  owner = new Pool({ connectionString: env.DATABASE_URL });
  await owner.query(`DROP DATABASE IF EXISTS ${TEST_DATABASE} WITH (FORCE)`);
  await owner.query(`CREATE DATABASE ${TEST_DATABASE}`);

  sql = new Pool({ connectionString: testDatabaseUrl });

  const esbuildBin = require.resolve('esbuild/bin/esbuild');
  fs.rmSync(buildDir, { recursive: true, force: true });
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
      '--outfile=.test-build-media/server.cjs',
    ],
    { cwd: projectRoot, stdio: 'inherit' }
  );

  server = await startServer(testDatabaseUrl);
});

after(async () => {
  if (!hasDatabase) return;
  await server?.stop();
  await sql?.end().catch(() => {});
  if (owner) {
    await owner
      .query('select pg_terminate_backend(pid) from pg_stat_activity where datname = $1', [TEST_DATABASE])
      .catch(() => {});
    await owner.query(`DROP DATABASE IF EXISTS ${TEST_DATABASE} WITH (FORCE)`).catch(() => {});
    await owner.end().catch(() => {});
  }
  fs.rmSync(buildDir, { recursive: true, force: true });
});

describe('routes photo', { skip: hasDatabase ? false : 'DATABASE_URL absent : base de test impossible' }, () => {
  test('envoi puis lecture des octets', async () => {
    const media = await uploadImage();

    const res = await fetch(`${server.url}${media.url}`, { signal: AbortSignal.timeout(10_000) });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'image/png');
    assert.match(res.headers.get('cache-control') || '', /immutable/);
    const bytes = Buffer.from(await res.arrayBuffer());
    assert.deepEqual(bytes, PNG_BYTES);
  });

  test('identifiant inconnu : 404', async () => {
    const res = await fetch(`${server.url}/api/media/img-inexistant`, { signal: AbortSignal.timeout(10_000) });
    assert.equal(res.status, 404);
  });

  test('envoi refusé sans data URL d’image', async () => {
    const res = await request(server, 'POST', '/api/vehicles/images', {
      body: { dataUrl: 'data:text/plain;base64,aGVsbG8=' },
    });
    assert.equal(res.status, 400);
  });

  test("supprimer l'annonce supprime sa photo", async () => {
    const media = await uploadImage();
    const vehicle = await createListing([media.url]);

    const deleted = await request(server, 'DELETE', `/api/vehicles/${vehicle.id}`);
    assert.equal(deleted.status, 200);

    assert.equal(await mediaExists(media.id), false, 'la photo devrait être supprimée avec son annonce');
    const res = await fetch(`${server.url}${media.url}`, { signal: AbortSignal.timeout(10_000) });
    assert.equal(res.status, 404);
  });

  test('photo partagée : conservée jusqu’à la dernière annonce', async () => {
    const media = await uploadImage();
    const premiere = await createListing([media.url]);
    const seconde = await createListing([media.url]);

    await request(server, 'DELETE', `/api/vehicles/${premiere.id}`);
    assert.equal(await mediaExists(media.id), true, 'la photo sert encore à la seconde annonce');
    const encore = await fetch(`${server.url}${media.url}`, { signal: AbortSignal.timeout(10_000) });
    assert.equal(encore.status, 200);

    await request(server, 'DELETE', `/api/vehicles/${seconde.id}`);
    assert.equal(await mediaExists(media.id), false, 'plus aucune annonce ne l’utilise');
    const partie = await fetch(`${server.url}${media.url}`, { signal: AbortSignal.timeout(10_000) });
    assert.equal(partie.status, 404);
  });
});

describe('nettoyage des photos inutilisées', { skip: hasDatabase ? false : 'DATABASE_URL absent : base de test impossible' }, () => {
  test('supprime les anciennes inutilisées et garde les autres', async () => {
    const ancienneInutilisee = 'img-test-orpheline';
    const ancienneUtilisee = 'img-test-utilisee';
    const recente = await uploadImage();

    // Les deux photos naissent récentes : elles ne peuvent pas partir avant que
    // l'annonce qui en utilise une ne soit réellement écrite en base.
    for (const id of [ancienneInutilisee, ancienneUtilisee]) {
      await sql.query(
        `INSERT INTO app_media (id, mime, byte_size, data) VALUES ($1, 'image/png', $2, $3)`,
        [id, PNG_BYTES.length, PNG_BYTES]
      );
    }

    const vehicle = await createListing([`/api/media/${ancienneUtilisee}`]);
    await waitFor(
      async () => {
        const row = await sql.query('select data->\'images\' as images from app_vehicles where id = $1', [vehicle.id]);
        return row.rowCount > 0 && JSON.stringify(row.rows[0].images).includes(ancienneUtilisee);
      },
      "l'annonce de test n'arrive pas en base avec sa photo"
    );

    // Seulement maintenant, les deux photos deviennent assez anciennes pour le balayage.
    await sql.query(
      "update app_media set created_at = now() - interval '2 hours' where id = any($1::text[])",
      [[ancienneInutilisee, ancienneUtilisee]]
    );

    await waitFor(
      async () => !(await mediaExists(ancienneInutilisee)),
      "la photo ancienne et inutilisée n'est pas supprimée"
    );

    assert.equal(await mediaExists(ancienneUtilisee), true, 'une photo utilisée ne doit pas partir');
    assert.equal(await mediaExists(recente.id), true, 'une photo récente ne doit pas partir');
  });
});
