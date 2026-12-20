/**
 * Rôles (client / administrateur) et suppression complète d'un compte.
 *
 * Ces tests utilisent une vraie base PostgreSQL (Neon) car les sessions et la
 * suppression de compte passent par Better Auth. Chaque exécution crée des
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
    if (match) {
      entries[match[1]] = match[2].replace(/^"(.*)"$/, '$1');
    }
  }
  return entries;
}

const envFile = readDotEnv();
const databaseUrl = envFile.DATABASE_URL || process.env.DATABASE_URL || '';
const authSecret = envFile.BETTER_AUTH_SECRET || process.env.BETTER_AUTH_SECRET || '';
const dbReady = Boolean(databaseUrl && authSecret.length >= 32);
const skipReason = dbReady ? false : 'DATABASE_URL ou BETTER_AUTH_SECRET absent (.env) : test de compte ignoré.';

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
const userIds = new Set();
const createdAlertIds = [];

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
    try {
      fs.rmSync(workDir, { recursive: true, force: true });
    } catch {
      /* nettoyage best-effort */
    }
  });

  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) break;
    try {
      const response = await fetch(`${origin}/api/health`, { signal: AbortSignal.timeout(1500) });
      if (response.ok) return { origin, child, log: () => log };
    } catch {
      /* pas encore prêt */
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  child.kill();
  throw new Error(`Le serveur de test n'a pas démarré.\n${log}`);
}

function cookiesFrom(response) {
  const raw = typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : [];
  return raw.map((cookie) => cookie.split(';')[0]).filter(Boolean).join('; ');
}

function headersFor(cookie, extra = {}) {
  return {
    origin: server.origin,
    ...(cookie ? { cookie } : {}),
    ...extra,
  };
}

async function signUp(email, name) {
  const response = await fetch(`${server.origin}/api/auth/sign-up/email`, {
    method: 'POST',
    headers: headersFor('', { 'content-type': 'application/json' }),
    body: JSON.stringify({ email, password, name }),
  });
  assert.equal(response.status, 200, `inscription de ${email} (HTTP ${response.status})`);
  const cookie = cookiesFrom(response);
  assert.ok(cookie, `cookie de session émis pour ${email}`);
  const session = await (
    await fetch(`${server.origin}/api/auth/get-session`, { headers: headersFor(cookie) })
  ).json();
  assert.equal(session?.user?.email, email);
  userIds.add(session.user.id);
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
  const ids = Array.from(new Set([...users.rows.map((row) => row.id), ...userIds]));
  for (const id of ids) {
    await pool.query('DELETE FROM session WHERE "userId" = $1', [id]).catch(() => {});
    await pool.query('DELETE FROM account WHERE "userId" = $1', [id]).catch(() => {});
    await pool.query('DELETE FROM account_favorites WHERE user_id = $1', [id]).catch(() => {});
    await pool.query(`DELETE FROM app_records WHERE collection = 'alerts' AND data->>'ownerId' = $1`, [`user:${id}`]).catch(() => {});
    await pool.query(`DELETE FROM app_records WHERE collection = 'userInterests' AND id = $1`, [id]).catch(() => {});
    await pool.query(`DELETE FROM app_records WHERE collection = 'clientState' AND (id = $1 OR data->>'userId' = $2)`, [id, id]).catch(() => {});
    await pool.query('DELETE FROM "user" WHERE id = $1', [id]).catch(() => {});
  }
  if (createdAlertIds.length > 0) {
    await pool.query(`DELETE FROM app_records WHERE collection = 'alerts' AND id = ANY($1::text[])`, [createdAlertIds]).catch(() => {});
  }
}

before(async () => {
  if (!dbReady) return;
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

test('rôles : client et administrateur sont séparés et décidés côté serveur', { skip: skipReason }, async () => {
  const anonymousRole = await (await fetch(`${server.origin}/api/account/role`)).json();
  assert.equal(anonymousRole.role, 'buyer', 'sans session, le rôle par défaut est client');

  const buyerRoleResponse = await fetch(`${server.origin}/api/account/role`, {
    headers: headersFor(buyer.cookie, { 'x-admin-token': 'jeton-invente', 'x-role': 'admin' }),
  });
  assert.equal(buyerRoleResponse.status, 200);
  assert.equal((await buyerRoleResponse.json()).role, 'buyer', 'un client ne peut pas se déclarer admin');

  const adminRoleResponse = await fetch(`${server.origin}/api/account/role`, {
    headers: headersFor(admin.cookie),
  });
  assert.equal(adminRoleResponse.status, 200);
  assert.equal((await adminRoleResponse.json()).role, 'admin', 'l’e-mail de ADMIN_EMAILS donne le rôle admin');

  const buyerOnAdminRoute = await fetch(`${server.origin}/api/admin/chat-reports`, {
    headers: headersFor(buyer.cookie, { 'x-admin-token': 'jeton-invente' }),
  });
  assert.equal(buyerOnAdminRoute.status, 401, 'une session client ne donne pas accès à l’administration');

  const anonymousOnAdminRoute = await fetch(`${server.origin}/api/stats/admin`);
  assert.equal(anonymousOnAdminRoute.status, 401, 'sans session ni jeton, l’administration est refusée');

  const adminOnAdminRoute = await fetch(`${server.origin}/api/admin/chat-reports`, {
    headers: headersFor(admin.cookie),
  });
  assert.equal(adminOnAdminRoute.status, 200, 'une session admin accède à l’administration');
  assert.ok(Array.isArray(await adminOnAdminRoute.json()));

  const adminByToken = await fetch(`${server.origin}/api/stats/admin`, {
    headers: { 'x-admin-token': ADMIN_TOKEN },
  });
  assert.equal(adminByToken.status, 200, 'le jeton admin reste une voie de secours valide');

  const adminWithWrongToken = await fetch(`${server.origin}/api/stats/admin`, {
    headers: { 'x-admin-token': `${ADMIN_TOKEN}-faux` },
  });
  assert.equal(adminWithWrongToken.status, 401, 'un mauvais jeton admin est refusé');
});

test('suppression de compte : mot de passe exigé, session coupée et données effacées', { skip: skipReason }, async () => {
  const user = buyer;

  // Données rattachées au compte avant suppression.
  const favoriteWrite = await fetch(`${server.origin}/api/account/favorites`, {
    method: 'PUT',
    headers: headersFor(user.cookie, { 'content-type': 'application/json' }),
    body: JSON.stringify({ favoriteIds: ['veh-suppression-test'] }),
  });
  assert.equal(favoriteWrite.status, 200);

  const alertCreate = await fetch(`${server.origin}/api/alerts`, {
    method: 'POST',
    headers: headersFor(user.cookie, { 'content-type': 'application/json' }),
    body: JSON.stringify({
      type: 'saved_search',
      searchTitle: 'Alerte du compte à supprimer',
      searchCriteria: { brand: 'Audi' },
      email: user.email,
      frequency: 'app',
      notifyMethod: 'app',
    }),
  });
  assert.equal(alertCreate.status, 201);
  const alert = await alertCreate.json();
  createdAlertIds.push(alert.id);
  assert.equal(alert.ownerId, `user:${user.id}`);

  const interestsWrite = await fetch(`${server.origin}/api/user-interests`, {
    method: 'POST',
    headers: headersFor(user.cookie, { 'content-type': 'application/json' }),
    body: JSON.stringify({
      userId: user.id,
      clickedVehicleIds: ['veh-interet-test'],
      preferredBrands: ['Audi'],
      totalInteractions: 2,
    }),
  });
  assert.equal(interestsWrite.status, 200);

  // Sans mot de passe ou avec un mauvais mot de passe : refus, compte conservé.
  const noPassword = await fetch(`${server.origin}/api/account`, {
    method: 'DELETE',
    headers: headersFor(user.cookie, { 'content-type': 'application/json' }),
    body: JSON.stringify({}),
  });
  assert.equal(noPassword.status, 400);

  const wrongPassword = await fetch(`${server.origin}/api/account`, {
    method: 'DELETE',
    headers: headersFor(user.cookie, { 'content-type': 'application/json' }),
    body: JSON.stringify({ password: 'Mauvais-Mot-De-Passe-2026' }),
  });
  assert.equal(wrongPassword.status, 400, 'un mauvais mot de passe refuse la suppression');

  const stillThere = await pool.query('SELECT count(*)::int AS n FROM "user" WHERE id = $1', [user.id]);
  assert.equal(stillThere.rows[0].n, 1, 'le compte existe toujours après un refus');

  const stillSession = await (
    await fetch(`${server.origin}/api/auth/get-session`, { headers: headersFor(user.cookie) })
  ).json();
  assert.equal(stillSession?.user?.id, user.id, 'la session reste valide après un refus');

  // Suppression réelle avec le bon mot de passe.
  const deleted = await fetch(`${server.origin}/api/account`, {
    method: 'DELETE',
    headers: headersFor(user.cookie, { 'content-type': 'application/json' }),
    body: JSON.stringify({ password }),
  });
  assert.equal(deleted.status, 200, 'la suppression avec le bon mot de passe réussit');
  assert.deepEqual(await deleted.json(), { success: true });

  // La session est coupée et l'ancien cookie ne donne plus accès aux routes protégées.
  const sessionAfter = await (
    await fetch(`${server.origin}/api/auth/get-session`, { headers: headersFor(user.cookie) })
  ).json();
  assert.equal(sessionAfter?.user ?? null, null, 'la session est supprimée avec le compte');

  const favoritesAfter = await fetch(`${server.origin}/api/account/favorites`, {
    headers: headersFor(user.cookie),
  });
  assert.equal(favoritesAfter.status, 401);

  const relogin = await fetch(`${server.origin}/api/auth/sign-in/email`, {
    method: 'POST',
    headers: headersFor('', { 'content-type': 'application/json' }),
    body: JSON.stringify({ email: user.email, password }),
  });
  assert.ok(relogin.status >= 400 && relogin.status < 500, 'la connexion est refusée après suppression');

  // Vérification en base : compte, favoris, alerte et centres d'intérêt ont disparu.
  await waitForDb('compte supprimé', async () => {
    const result = await pool.query('SELECT count(*)::int AS n FROM "user" WHERE id = $1', [user.id]);
    return result.rows[0].n === 0;
  });
  await waitForDb('favoris supprimés', async () => {
    const result = await pool.query('SELECT count(*)::int AS n FROM account_favorites WHERE user_id = $1', [user.id]);
    return result.rows[0].n === 0;
  });
  await waitForDb('alerte supprimée', async () => {
    const result = await pool.query(
      `SELECT count(*)::int AS n FROM app_records WHERE collection = 'alerts' AND id = $1`,
      [alert.id],
    );
    return result.rows[0].n === 0;
  });
  await waitForDb('centres d’intérêt supprimés', async () => {
    const result = await pool.query(
      `SELECT count(*)::int AS n FROM app_records WHERE collection = 'userInterests' AND id = $1`,
      [user.id],
    );
    return result.rows[0].n === 0;
  });
  await waitForDb('aucune session restante', async () => {
    const result = await pool.query('SELECT count(*)::int AS n FROM session WHERE "userId" = $1', [user.id]);
    return result.rows[0].n === 0;
  });
});
