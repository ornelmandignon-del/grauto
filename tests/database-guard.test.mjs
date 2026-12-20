/**
 * Une base injoignable ne doit jamais arrêter le serveur.
 *
 * Le test compile le vrai serveur, le démarre avec une DATABASE_URL qui refuse
 * la connexion, déclenche une requête qui utilise la base (connexion), puis
 * vérifie que /api/health répond encore 200 et que le processus est vivant.
 */
import test from 'node:test';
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
const buildDir = path.join(projectRoot, '.test-build-db-guard');
const bundlePath = path.join(buildDir, 'server.cjs');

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

async function waitForHealth(origin, child, getLog, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) break;
    try {
      const res = await fetch(`${origin}/api/health`, { signal: AbortSignal.timeout(1500) });
      if (res.status === 200) return 200;
    } catch {
      /* serveur pas encore prêt */
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`Le serveur n'a pas répondu 200 sur /api/health.\n${getLog()}`);
}

test('le serveur reste en vie après une requête vers une base injoignable', async () => {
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
      '--outfile=.test-build-db-guard/server.cjs',
    ],
    { cwd: projectRoot, stdio: 'inherit' },
  );

  const port = await freeLoopbackPort();
  const origin = `http://127.0.0.1:${port}`;
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'grauto-db-guard-'));

  const env = {
    ...process.env,
    NODE_ENV: 'production',
    PORT: String(port),
    HOST: '127.0.0.1',
    // Port 1 sur la boucle locale : aucun serveur Postgres n'écoute ici.
    DATABASE_URL: 'postgresql://guard:guard@127.0.0.1:1/grauto_guard?sslmode=require',
    BETTER_AUTH_SECRET: 'test-db-guard-secret-0123456789abcdef',
    BETTER_AUTH_URL: origin,
    ADMIN_TOKEN: '',
    ADMIN_EMAILS: '',
    RESEND_API_KEY: '',
  };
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

  try {
    assert.equal(
      await waitForHealth(origin, child, () => log),
      200,
      `le serveur doit démarrer même si la base est injoignable.\n${log}`,
    );

    // Requête qui touche la base : la connexion échoue et le pool Neon rejette.
    await fetch(`${origin}/api/auth/sign-in/email`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin,
      },
      body: JSON.stringify({ email: 'guard-test@example.com', password: 'MotDePasse-Test-2026' }),
      signal: AbortSignal.timeout(5000),
    }).catch(() => undefined);

    // Laisse passer la boucle d'événements pour que l'erreur non gérée soit émise.
    await new Promise((resolve) => setTimeout(resolve, 400));

    assert.equal(child.exitCode, null, `le processus serveur ne doit pas s'arrêter.\n${log}`);
    assert.match(log, /\[Process\].*serveur maintenu/, `le garde-fou doit journaliser l'erreur.\n${log}`);

    const health = await fetch(`${origin}/api/health`, { signal: AbortSignal.timeout(3000) });
    assert.equal(health.status, 200, `l'API doit rester disponible après l'échec base.\n${log}`);
    const payload = await health.json();
    assert.equal(payload.status, 'ok');
    assert.equal(child.exitCode, null);
  } finally {
    child.kill();
    const stopDeadline = Date.now() + 8000;
    while (child.exitCode === null && Date.now() < stopDeadline) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    if (child.exitCode === null) child.kill('SIGKILL');
    fs.rmSync(buildDir, { recursive: true, force: true });
    try {
      fs.rmSync(workDir, { recursive: true, force: true });
    } catch {
      /* nettoyage best-effort */
    }
  }
});
