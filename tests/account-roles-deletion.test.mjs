/**
 * Rôles (client / administrateur) et suppression complète d'un compte.
 *
 * Ces tests utilisent une vraie base PostgreSQL (Neon) car les sessions et la
 * suppression de compte passent par Better Auth. Chaque exécution crée deux
 * comptes uniques, puis les supprime à la fin ; aucune donnée du projet n'est
 * modifiée. Si `.env` ne contient pas DATABASE_URL / BETTER_AUTH_SECRET, les
 * tests sont ignorés proprement.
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
import { Pool } from '@neondatabase/serverless';

const require = createRequire(import.meta.url);
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const buildDir = path.join(projectRoot, '.test-build-account');
const bundlePath = path.join(buildDir, 'server.cjs');

function readDotEnv() {
  const file = path.join(projectRoot, '.env');
  const entries = {};
  if (!fs.existsSync(file)) return entries;
  for (const line of fs.readFileSync(file, 'utf-8').split(/\r?\n/)) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (match) entries[match[1]] = match[2].replace(/^"(.*)"$/, '$1');
  }
  return entries;
}

const envFile = readDotEnv();
const databaseUrl = envFile.DATABASE_URL || process.env.DATABASE_URL || '';
const authSecret = envFile.BETTER_AUTH_SECRET || process.env.BETTER_AUTH_SECRET || '';
const skip = databaseUrl && authSecret.length >= 32 ? false : 'DATABASE_URL ou BETTER_AUTH_SECRET absent (.env).';

const runTag = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const adminEmail = `test-admin-${runTag}@grautomobile.test`;
const buyerEmail = `test-buyer-${runTag}@grautomobile.test`;
const allEmails = [adminEmail, buyerEmail];
const password = 'MotDePasse-Test-2026!';
const ADMIN_TOKEN = `test-admin-token-${runTag}`;

let server;
let pool;
let buyer;
let admin;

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
  const origin = `http://127.0.0.1:${port}`;
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'grauto-account-'));
  const env = {
    ...process.env,
    NODE_ENV: 'production',
    PORT: String(port),
    HOST: '127.0.0.1',
    DATABASE_URL: databaseUrl,
    BETTER_AUTH_SECRET: authSecret,
    BETTER_AUTH_URL: origin,
    ADMIN_EMAILS: adminEmail,
    ADMIN_TOKEN,
    REQUIRE_EMAIL_VERIFICATION: 'false',
    RESEND_API_KEY: '',
    MAIL_FROM: '',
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
  child.on('exit', () => {
    fs.rmSync(workDir, { recursive: true, force: true });
  });

  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) break;
    try {
      const response = await fetch(`${origin}/api/health`, { signal: AbortSignal.timeout(1500) });
      if (response.ok) return { origin, child };
    } catch {
      /* pas encore prêt */
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  child.kill();
  throw new Error(`Le serveur de test n'a pas démarré.\n${log}`);
}

function request(method, routePath, { cookie, body, headers = {} } = {}) {
  return fetch(`${server.origin}${routePath}`, {
    method,
    headers: {
      origin: server.origin,
      ...(cookie ? { cookie } : {}),
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
}

function cookiesFrom(response) {
  const raw = typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : [];
  return raw.map((cookie) => cookie.split(';')[0]).filter(Boolean).join('; ');
}

async function signUp(email, name) {
  const response = await request('POST', '/api/auth/sign-up/email', { body: { email, password, name } });
  assert.equal(response.status, 200, `inscription de ${email}`);
  const cookie = cookiesFrom(response);
  assert.ok(cookie, `cookie de session émis pour ${email}`);
  const session = await (await request('GET', '/api/auth/get-session', { cookie })).json();
  assert.equal(session?.user?.email, email);
  return { email, cookie, id: session.user.id };
}

async function waitForDb(description, check) {
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  assert.fail(`La base n'a pas reflété l'état attendu : ${description}`);
}

async function cleanupTestData() {
  if (!pool) return;
  const users = await pool.query('SELECT id FROM "user" WHERE email = ANY($1::text[])', [allEmails]);
  const ids = Array.from(new Set([buyer?.id, admin?.id, ...users.rows.map((row) => row.id)].filter(Boolean)));
  for (const id of ids) {
    await pool.query('DELETE FROM session WHERE "userId" = $1', [id]).catch(() => {});
    await pool.query('DELETE FROM account WHERE "userId" = $1', [id]).catch(() => {});
    await pool.query('DELETE FROM account_favorites WHERE user_id = $1', [id]).catch(() => {});
    await pool.query(`DELETE FROM app_records WHERE collection = 'alerts' AND data->>'ownerId' = $1`, [`user:${id}`]).catch(() => {});
    await pool.query(`DELETE FROM app_records WHERE collection = 'userInterests' AND id = $1`, [id]).catch(() => {});
    await pool.query('DELETE FROM "user" WHERE id = $1', [id]).catch(() => {});
  }
}

before(async () => {
  if (skip) return;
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
  pool = new Pool({ connectionString: databaseUrl });
  server = await startServer();
  // Deux comptes uniques suffisent : le client sert aussi au test de suppression.
  buyer = await signUp(buyerEmail, 'Client Test');
  admin = await signUp(adminEmail, 'Admin Test');
});

after(async () => {
  try {
    await cleanupTestData();
  } finally {
    server?.child.kill();
    await pool?.end().catch(() => {});
    fs.rmSync(buildDir, { recursive: true, force: true });
  }
});

test('rôles : client et administrateur sont séparés et décidés côté serveur', { skip }, async () => {
  const anonymousRole = await (await request('GET', '/api/account/role')).json();
  assert.equal(anonymousRole.role, 'buyer', 'sans session, le rôle par défaut est client');

  const buyerRole = await request('GET', '/api/account/role', {
    cookie: buyer.cookie,
    headers: { 'x-admin-token': 'jeton-invente', 'x-role': 'admin' },
  });
  assert.equal(buyerRole.status, 200);
  assert.equal((await buyerRole.json()).role, 'buyer', 'un client ne peut pas se déclarer admin');

  const adminRole = await request('GET', '/api/account/role', { cookie: admin.cookie });
  assert.equal(adminRole.status, 200);
  assert.equal((await adminRole.json()).role, 'admin', 'l’e-mail de ADMIN_EMAILS donne le rôle admin');

  const buyerOnAdminRoute = await request('GET', '/api/admin/chat-reports', {
    cookie: buyer.cookie,
    headers: { 'x-admin-token': 'jeton-invente' },
  });
  assert.equal(buyerOnAdminRoute.status, 401, 'une session client ne donne pas accès à l’administration');

  const anonymousOnAdminRoute = await request('GET', '/api/stats/admin');
  assert.equal(anonymousOnAdminRoute.status, 401, 'sans session ni jeton, l’administration est refusée');

  const adminOnAdminRoute = await request('GET', '/api/admin/chat-reports', { cookie: admin.cookie });
  assert.equal(adminOnAdminRoute.status, 200, 'une session admin accède à l’administration');
  assert.ok(Array.isArray(await adminOnAdminRoute.json()));
});

test('suppression de compte : mot de passe exigé, session coupée et données effacées', { skip }, async () => {
  const user = buyer;

  // Données rattachées au compte avant suppression.
  const favoriteWrite = await request('PUT', '/api/account/favorites', {
    cookie: user.cookie,
    body: { favoriteIds: ['veh-suppression-test'] },
  });
  assert.equal(favoriteWrite.status, 200);

  const alertCreate = await request('POST', '/api/alerts', {
    cookie: user.cookie,
    body: {
      type: 'saved_search',
      searchTitle: 'Alerte du compte à supprimer',
      searchCriteria: { brand: 'Audi' },
      email: user.email,
      frequency: 'app',
      notifyMethod: 'app',
    },
  });
  assert.equal(alertCreate.status, 201);
  const alert = await alertCreate.json();
  assert.equal(alert.ownerId, `user:${user.id}`);

  const interestsWrite = await request('POST', '/api/user-interests', {
    cookie: user.cookie,
    body: {
      userId: user.id,
      clickedVehicleIds: ['veh-interet-test'],
      preferredBrands: ['Audi'],
      totalInteractions: 2,
    },
  });
  assert.equal(interestsWrite.status, 200);

  // Sans mot de passe ou avec un mauvais mot de passe : refus, compte conservé.
  const noPassword = await request('DELETE', '/api/account', { cookie: user.cookie, body: {} });
  assert.equal(noPassword.status, 400);

  const wrongPassword = await request('DELETE', '/api/account', {
    cookie: user.cookie,
    body: { password: 'Mauvais-Mot-De-Passe-2026' },
  });
  assert.equal(wrongPassword.status, 400, 'un mauvais mot de passe refuse la suppression');

  const stillThere = await pool.query('SELECT count(*)::int AS n FROM "user" WHERE id = $1', [user.id]);
  assert.equal(stillThere.rows[0].n, 1, 'le compte existe toujours après un refus');

  const stillSession = await (await request('GET', '/api/auth/get-session', { cookie: user.cookie })).json();
  assert.equal(stillSession?.user?.id, user.id, 'la session reste valide après un refus');

  // Suppression réelle avec le bon mot de passe.
  const deleted = await request('DELETE', '/api/account', { cookie: user.cookie, body: { password } });
  assert.equal(deleted.status, 200, 'la suppression avec le bon mot de passe réussit');
  assert.deepEqual(await deleted.json(), { success: true });

  // La session est coupée et l'ancien cookie ne donne plus accès aux routes protégées.
  const sessionAfter = await (await request('GET', '/api/auth/get-session', { cookie: user.cookie })).json();
  assert.equal(sessionAfter?.user ?? null, null, 'la session est supprimée avec le compte');

  const favoritesAfter = await request('GET', '/api/account/favorites', { cookie: user.cookie });
  assert.equal(favoritesAfter.status, 401);

  const relogin = await request('POST', '/api/auth/sign-in/email', {
    body: { email: user.email, password },
  });
  assert.ok(relogin.status >= 400 && relogin.status < 500, 'la connexion est refusée après suppression');

  // Vérification en base : compte, favoris, alerte, centres d'intérêt et sessions ont disparu.
  await waitForDb('compte et données supprimés', async () => {
    const result = await pool.query(
      `SELECT (
        (SELECT count(*)::int FROM "user" WHERE id = $1) +
        (SELECT count(*)::int FROM account_favorites WHERE user_id = $1) +
        (SELECT count(*)::int FROM app_records WHERE collection = 'alerts' AND id = $2) +
        (SELECT count(*)::int FROM app_records WHERE collection = 'userInterests' AND id = $1) +
        (SELECT count(*)::int FROM session WHERE "userId" = $1)
      ) AS n`,
      [user.id, alert.id],
    );
    return result.rows[0].n === 0;
  });
});
