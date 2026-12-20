/**
 * Isolation des alertes et des centres d'intérêt entre propriétaires.
 *
 * Le serveur est compilé et lancé sans base de données (tout reste en mémoire,
 * dossier de travail temporaire). Deux appareils distincts servent de
 * propriétaires : aucun ne doit voir, modifier ou supprimer les données de
 * l'autre, et l'identifiant d'un autre propriétaire dans le corps de la requête
 * doit être refusé.
 */
import { after, before, test } from 'node:test';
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
const buildDir = path.join(projectRoot, '.test-build-isolation');
const bundlePath = path.join(buildDir, 'server.cjs');

const DEVICE_A = `device-alpha-${Date.now()}`;
const DEVICE_B = `device-beta-${Date.now()}`;

let server;
let alertA;

function freeLoopbackPort() {
  return new Promise((resolve, reject) => {
    const listener = net.createServer();
    listener.unref();
    listener.on('error', reject);
    listener.listen(0, '127.0.0.1', () => {
      const { port } = listener.address();
      listener.close(() => resolve(port));
    });
  });
}

async function startServer() {
  const port = await freeLoopbackPort();
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'grauto-isolation-'));
  const env = { ...process.env, NODE_ENV: 'production', PORT: String(port), HOST: '127.0.0.1' };
  delete env.DATABASE_URL;
  delete env.BETTER_AUTH_SECRET;
  delete env.ADMIN_TOKEN;
  delete env.GEMINI_API_KEY;

  const child = spawn(process.execPath, [bundlePath], {
    cwd: workDir,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout.on('data', (chunk) => {
    log += chunk;
  });
  child.stderr.on('data', (chunk) => {
    log += chunk;
  });
  child.on('exit', () => {
    try {
      fs.rmSync(workDir, { recursive: true, force: true });
    } catch {
      /* nettoyage best-effort */
    }
  });

  const url = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 25_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) break;
    try {
      const response = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(1500) });
      if (response.ok) return { url, child, log: () => log };
    } catch {
      /* pas encore prêt */
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  child.kill();
  throw new Error(`Le serveur de test n'a pas démarré.\n${log}`);
}

function api(method, routePath, { device, body } = {}) {
  const headers = {};
  if (device) headers['x-device-id'] = device;
  if (body !== undefined) headers['content-type'] = 'application/json';
  return fetch(`${server.url}${routePath}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
}

before(() => {
  fs.rmSync(buildDir, { recursive: true, force: true });
  execFileSync(
    process.execPath,
    [
      require.resolve('esbuild/bin/esbuild'),
      'server.ts',
      '--bundle',
      '--platform=node',
      '--format=cjs',
      '--packages=external',
      '--log-level=warning',
      `--outfile=${bundlePath}`,
    ],
    { cwd: projectRoot, stdio: 'inherit' },
  );
});

after(() => {
  server?.child.kill();
  fs.rmSync(buildDir, { recursive: true, force: true });
});

test('alertes : un propriétaire ne voit ni ne modifie les alertes d’un autre', async () => {
  server = await startServer();

  const anonymous = await api('GET', '/api/alerts');
  assert.equal(anonymous.status, 400, 'sans session ni appareil, la liste des alertes est refusée');

  const created = await api('POST', '/api/alerts', {
    device: DEVICE_A,
    body: {
      type: 'saved_search',
      searchTitle: 'Recherche privée A',
      searchCriteria: { brand: 'BMW' },
      email: 'alpha@example.test',
      frequency: 'instant',
      notifyMethod: 'app',
    },
  });
  assert.equal(created.status, 201);
  alertA = await created.json();
  assert.ok(alertA.id);
  assert.equal(alertA.ownerId, `device:${DEVICE_A}`);

  const listA = await (await api('GET', '/api/alerts', { device: DEVICE_A })).json();
  assert.equal(listA.filter((item) => item.id === alertA.id).length, 1);

  const listB = await (await api('GET', '/api/alerts', { device: DEVICE_B })).json();
  assert.equal(listB.some((item) => item.id === alertA.id), false, 'B ne voit pas l’alerte de A');

  const patchB = await api('PATCH', `/api/alerts/${alertA.id}`, {
    device: DEVICE_B,
    body: { frequency: 'weekly' },
  });
  assert.equal(patchB.status, 404, 'B ne peut pas modifier l’alerte de A');

  const toggleB = await api('PATCH', `/api/alerts/${alertA.id}/toggle`, { device: DEVICE_B });
  assert.equal(toggleB.status, 404, 'B ne peut pas basculer l’alerte de A');

  const deleteB = await api('DELETE', `/api/alerts/${alertA.id}`, { device: DEVICE_B });
  assert.equal(deleteB.status, 404, 'B ne peut pas supprimer l’alerte de A');

  const afterAttempts = await (await api('GET', '/api/alerts', { device: DEVICE_A })).json();
  const intact = afterAttempts.find((item) => item.id === alertA.id);
  assert.ok(intact, 'l’alerte de A existe toujours');
  assert.equal(intact.active, true);
  assert.equal(intact.frequency, 'instant');

  const deleteA = await api('DELETE', `/api/alerts/${alertA.id}`, { device: DEVICE_A });
  assert.equal(deleteA.status, 200, 'A peut supprimer sa propre alerte');
  const afterDelete = await (await api('GET', '/api/alerts', { device: DEVICE_A })).json();
  assert.equal(afterDelete.some((item) => item.id === alertA.id), false);
});

test('centres d’intérêt : lecture et écriture limitées à son propre identifiant', async () => {
  // Le propriétaire appareil utilise son identifiant d'appareil comme userId.
  const writeA = await api('POST', '/api/user-interests', {
    device: DEVICE_A,
    body: {
      userId: DEVICE_A,
      clickedVehicleIds: ['veh-alpha-1'],
      preferredBrands: ['BMW'],
      totalInteractions: 3,
    },
  });
  assert.equal(writeA.status, 200);
  const recordA = await writeA.json();
  assert.equal(recordA.status, 'ok');
  assert.equal(recordA.record.userId, DEVICE_A);

  const readA = await api('GET', `/api/user-interests/${DEVICE_A}`, { device: DEVICE_A });
  assert.equal(readA.status, 200);
  assert.equal((await readA.json()).userId, DEVICE_A);

  const readByB = await api('GET', `/api/user-interests/${DEVICE_A}`, { device: DEVICE_B });
  assert.equal(readByB.status, 404, 'B ne peut pas lire les intérêts de A');

  const writeByB = await api('POST', '/api/user-interests', {
    device: DEVICE_B,
    body: { userId: DEVICE_A, clickedVehicleIds: ['veh-pirate'], totalInteractions: 1 },
  });
  assert.equal(writeByB.status, 403, 'B ne peut pas écrire dans les intérêts de A');

  const anonymousRead = await api('GET', `/api/user-interests/${DEVICE_A}`);
  assert.equal(anonymousRead.status, 400, 'sans propriétaire, la lecture est refusée');

  const recordAfter = await (await api('GET', `/api/user-interests/${DEVICE_A}`, { device: DEVICE_A })).json();
  assert.deepEqual(recordAfter.clickedVehicleIds, ['veh-alpha-1'], 'les données de A sont intactes');

  const writeOwnB = await api('POST', '/api/user-interests', {
    device: DEVICE_B,
    body: { userId: DEVICE_B, clickedVehicleIds: ['veh-beta-1'], totalInteractions: 1 },
  });
  assert.equal(writeOwnB.status, 200, 'B peut écrire ses propres intérêts');
  const readOwnB = await api('GET', `/api/user-interests/${DEVICE_B}`, { device: DEVICE_B });
  assert.equal(readOwnB.status, 200);
  assert.equal((await readOwnB.json()).userId, DEVICE_B);
});
