/**
 * Sans fournisseur d'e-mail (RESEND_API_KEY absente), l'inscription et la
 * demande de réinitialisation doivent rester sûres :
 *   - le serveur ne plante pas (santé OK avant et après) ;
 *   - /api/account/mail-status explique clairement le manque ;
 *   - la demande de réinitialisation ne promet jamais un e-mail qui ne partira pas.
 *
 * Le serveur compilé démarre dans un dossier temporaire. Si DATABASE_URL ou
 * BETTER_AUTH_SECRET manquent, la suite est ignorée au lieu d'échouer.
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

function readDotEnv() {
  const file = path.join(projectRoot, '.env');
  const entries = {};
  if (!fs.existsSync(file)) return entries;
  for (const line of fs.readFileSync(file, 'utf-8').split(/\r?\n/)) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (match) entries[match[1]] = match[2];
  }
  return entries;
}

const envFile = readDotEnv();
const databaseUrl = (envFile.DATABASE_URL || '').trim();
const authSecret = (envFile.BETTER_AUTH_SECRET || '').trim();
const skip = databaseUrl && authSecret ? undefined : 'DATABASE_URL ou BETTER_AUTH_SECRET absent de .env';

function freePort() {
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

function cookiesFrom(response) {
  const raw = typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : [];
  return raw.map((cookie) => cookie.split(';')[0]).filter(Boolean).join('; ');
}

const PROHIBITED_PROMISES = /vient d'être envoyé|vient d’être envoyé|e-mail a été envoyé|check your email|check your inbox|un e-mail de réinitialisation/i;

test('inscription et réinitialisation sûres sans RESEND_API_KEY', { skip }, async () => {
  const bundleDir = path.join(projectRoot, '.test-build-mail');
  fs.rmSync(bundleDir, { recursive: true, force: true });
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
      '--outfile=.test-build-mail/server.cjs',
    ],
    { cwd: projectRoot, stdio: 'inherit' }
  );

  const port = await freePort();
  const origin = `http://127.0.0.1:${port}`;
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'grauto-mail-'));
  const email = `sans-mail-${Date.now()}@grautomobile.test`;

  const child = spawn(process.execPath, [path.join(bundleDir, 'server.cjs')], {
    cwd: workDir,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: String(port),
      HOST: '127.0.0.1',
      DATABASE_URL: databaseUrl,
      BETTER_AUTH_SECRET: authSecret,
      BETTER_AUTH_URL: origin,
      ADMIN_TOKEN: '',
      ADMIN_EMAILS: '',
      RESEND_API_KEY: '',
      MAIL_FROM: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let log = '';
  child.stdout.on('data', (chunk) => {
    log += chunk;
  });
  child.stderr.on('data', (chunk) => {
    log += chunk;
  });

  const jsonHeaders = (cookie) => ({
    'content-type': 'application/json',
    origin,
    ...(cookie ? { cookie } : {}),
  });

  const health = async () => {
    try {
      const response = await fetch(`${origin}/api/health`, { signal: AbortSignal.timeout(2000) });
      return response.status;
    } catch {
      return 0;
    }
  };

  try {
    const deadline = Date.now() + 30_000;
    let status = 0;
    while (Date.now() < deadline) {
      if (child.exitCode !== null) break;
      status = await health();
      if (status === 200) break;
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    assert.equal(status, 200, `le serveur n'a pas démarré :\n${log.slice(-600)}`);

    // 1. Statut d'envoi clair, sans secret exposé.
    const mailStatus = await fetch(`${origin}/api/account/mail-status`);
    assert.equal(mailStatus.status, 200);
    const mailBody = await mailStatus.json();
    assert.equal(mailBody.configured, false, 'configured doit valoir false sans RESEND_API_KEY');
    assert.match(String(mailBody.issue || ''), /RESEND_API_KEY/i, 'le statut doit nommer la variable manquante');

    // 2. Inscription : elle aboutit et ne casse pas le serveur.
    const signUp = await fetch(`${origin}/api/auth/sign-up/email`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({ email, password: 'MotDePasse-SansMail-2026', name: 'Compte sans mail' }),
    });
    const signUpBody = await signUp.json().catch(() => null);
    assert.ok(signUp.status < 500, `l'inscription ne doit pas échouer en 5xx (reçu ${signUp.status})`);
    assert.equal(signUpBody?.user?.email, email, "l'utilisateur doit être créé même sans compte e-mail");
    assert.ok(cookiesFrom(signUp), "l'inscription doit ouvrir une session");
    assert.doesNotMatch(JSON.stringify(signUpBody), PROHIBITED_PROMISES, "l'inscription ne doit pas annoncer un e-mail parti");
    assert.equal(await health(), 200, 'le serveur doit rester debout après une inscription');

    // 3. Demande de réinitialisation : réponse honnête, jamais une promesse d'e-mail.
    const reset = await fetch(`${origin}/api/auth/request-password-reset`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({ email }),
    });
    const resetText = await reset.text();
    assert.ok(
      reset.status >= 400 && reset.status < 500 || reset.status === 503,
      `la demande doit répondre 4xx/503 quand aucun e-mail ne peut partir (reçu ${reset.status})`
    );
    assert.doesNotMatch(resetText, PROHIBITED_PROMISES, 'la réponse ne doit pas promettre un e-mail');
    assert.match(resetText, /non configur|indisponible|RESEND_API_KEY|e-mail/i, 'la réponse doit expliquer clairement le problème');

    // 4. Le serveur n'a pas planté après les deux appels.
    assert.equal(await health(), 200, 'le serveur doit rester debout après la demande de réinitialisation');
    assert.doesNotMatch(log, /UnhandledPromiseRejection|unhandledRejection/i, 'aucune promesse rejetée non traitée');
  } finally {
    child.kill();
    fs.rmSync(bundleDir, { recursive: true, force: true });

    if (databaseUrl) {
      const { Pool } = await import('@neondatabase/serverless');
      const pool = new Pool({ connectionString: databaseUrl });
      try {
        await pool.query('delete from "user" where email = $1', [email]);
      } finally {
        await pool.end();
      }
    }

    try {
      fs.rmSync(workDir, { recursive: true, force: true });
    } catch {
      /* nettoyage best-effort */
    }
  }
});
