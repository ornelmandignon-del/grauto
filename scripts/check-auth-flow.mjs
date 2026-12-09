/**
 * Vérification de bout en bout : Better Auth + favoris sur Neon.
 *
 * Démarre le vrai serveur (compilé), puis déroule :
 *   inscription -> session -> PUT favoris -> GET favoris -> accès anonyme refusé
 *   -> demande de réinitialisation -> jeton relu en base -> nouveau mot de passe
 *   -> connexion avec le nouveau mot de passe -> ancien mot de passe refusé
 *   -> jeton déjà consommé refusé -> déconnexion.
 *
 * La réinitialisation n'utilise pas l'envoi d'e-mails : le serveur écrit le
 * jeton dans la table `verification`, et le script le relit directement.
 *
 * Le compte de test est supprimé à la fin ; aucun secret n'est affiché.
 * Usage : node scripts/check-auth-flow.mjs
 */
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

const envFile = readDotEnv();
if (!envFile.DATABASE_URL || !envFile.BETTER_AUTH_SECRET) {
  console.error('.env incomplet : lancez npm run setup:neon.');
  process.exit(1);
}

const port = await freePort();
const origin = `http://127.0.0.1:${port}`;
const buildDir = path.join(projectRoot, '.check-build');
const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'grauto-auth-'));
const email = `test-${Date.now()}@grautomobile.test`;
const password = 'MotDePasse-Test-2026';
const newPassword = 'Nouveau-MotDePasse-Test-2026!';

let failures = 0;
const ok = (label) => console.log(`[OK]   ${label}`);
const ko = (label, detail) => {
  failures += 1;
  console.error(`[KO]   ${label}${detail ? ` — ${detail}` : ''}`);
};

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
    '--outfile=.check-build/server.cjs',
  ],
  { cwd: projectRoot, stdio: 'inherit' }
);

const child = spawn(process.execPath, [path.join(buildDir, 'server.cjs')], {
  cwd: workDir,
  env: {
    ...process.env,
    NODE_ENV: 'production',
    PORT: String(port),
    HOST: '127.0.0.1',
    DATABASE_URL: envFile.DATABASE_URL,
    BETTER_AUTH_SECRET: envFile.BETTER_AUTH_SECRET,
    BETTER_AUTH_URL: origin,
    // Pas d'e-mail pendant le test : le jeton est relu en base.
    RESEND_API_KEY: '',
    MAIL_FROM: '',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});

let serverLog = '';
child.stdout.on('data', (chunk) => {
  serverLog += chunk;
});
child.stderr.on('data', (chunk) => {
  serverLog += chunk;
});

async function waitForServer() {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) break;
    try {
      const response = await fetch(`${origin}/api/health`, { signal: AbortSignal.timeout(1500) });
      if (response.ok) return true;
    } catch {
      /* pas prêt */
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  return false;
}

function jsonHeaders(cookie) {
  return {
    'content-type': 'application/json',
    origin,
    ...(cookie ? { cookie } : {}),
  };
}

let cookie = '';
let resetIdentifier = '';
const pool = new Pool({ connectionString: envFile.DATABASE_URL });

try {
  if (!(await waitForServer())) {
    console.error(`Le serveur n'a pas démarré.\n${serverLog.slice(-800)}`);
    process.exit(1);
  }
  ok('Serveur démarré avec Better Auth et Neon.');

  const signUp = await fetch(`${origin}/api/auth/sign-up/email`, {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify({ email, password, name: 'Compte de test' }),
  });
  cookie = cookiesFrom(signUp);

  if (signUp.ok && cookie) {
    ok(`Inscription : compte créé (HTTP ${signUp.status}) et cookie de session émis.`);
  } else {
    const body = await signUp.text().catch(() => '');
    ko(`Inscription échouée (HTTP ${signUp.status})`, body.slice(0, 200));
  }

  const session = await fetch(`${origin}/api/auth/get-session`, { headers: jsonHeaders(cookie) });
  const sessionBody = await session.json().catch(() => null);
  if (sessionBody?.user?.email === email) {
    ok('Session : utilisateur relu depuis le cookie.');
  } else {
    ko('Session absente après inscription.', JSON.stringify(sessionBody)?.slice(0, 200));
  }

  const anonymousRead = await fetch(`${origin}/api/account/favorites`, { headers: jsonHeaders() });
  if (anonymousRead.status === 401) {
    ok('Favoris : accès anonyme refusé (401).');
  } else {
    ko(`Favoris : accès anonyme non refusé (HTTP ${anonymousRead.status}).`);
  }

  const write = await fetch(`${origin}/api/account/favorites`, {
    method: 'PUT',
    headers: jsonHeaders(cookie),
    body: JSON.stringify({ favoriteIds: ['v-test-1', 'v-test-2'] }),
  });
  if (write.ok) {
    ok('Favoris : écriture acceptée pour un utilisateur connecté.');
  } else {
    ko(`Favoris : écriture refusée (HTTP ${write.status}).`, (await write.text()).slice(0, 200));
  }

  const read = await fetch(`${origin}/api/account/favorites`, { headers: jsonHeaders(cookie) });
  const readBody = await read.json().catch(() => null);
  if (Array.isArray(readBody?.favoriteIds) && readBody.favoriteIds.includes('v-test-1')) {
    ok(`Favoris : relecture depuis PostgreSQL (${readBody.favoriteIds.length} identifiants).`);
  } else {
    ko('Favoris : relecture incohérente.', JSON.stringify(readBody)?.slice(0, 200));
  }

  const signOut = await fetch(`${origin}/api/auth/sign-out`, {
    method: 'POST',
    headers: jsonHeaders(cookie),
    body: '{}',
  });
  if (signOut.ok) {
    ok('Déconnexion acceptée.');
  } else {
    ko(`Déconnexion refusée (HTTP ${signOut.status}).`);
  }

  // --- Réinitialisation du mot de passe, sans envoi d'e-mail ---
  const account = await pool.query('select id from "user" where email = $1', [email]);  const userId = account.rows[0]?.id || '';

  // Session encore ouverte sur un autre appareil, avec l'ancien mot de passe.
  const otherLogin = await fetch(`${origin}/api/auth/sign-in/email`, {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify({ email, password }),
  });
  const staleCookie = cookiesFrom(otherLogin);
  if (otherLogin.ok && staleCookie) {
    ok('Session parallèle : ouverte avec l\'ancien mot de passe.');
  } else {
    ko(`Session parallèle non ouverte (HTTP ${otherLogin.status}).`);
  }

  const requestReset = await fetch(`${origin}/api/auth/request-password-reset`, {
    method: 'POST',
    headers: jsonHeaders(),
    body: JSON.stringify({ email }),
  });
  if (requestReset.ok) {
    ok(`Réinitialisation : demande acceptée (HTTP ${requestReset.status}).`);
  } else {
    ko(`Réinitialisation : demande refusée (HTTP ${requestReset.status}).`, (await requestReset.text()).slice(0, 200));
  }

  // Le serveur a écrit le jeton dans `verification` ; on le relit ici.
  let resetToken = '';
  let resetIdentifier = '';
  for (let attempt = 0; attempt < 40 && !resetToken; attempt += 1) {
    const rows = await pool.query(
      `select identifier, "expiresAt" from verification
        where value = $1 and identifier like 'reset-password:%'`,
      [userId]
    );
    if (rows.rowCount > 0) {
      resetIdentifier = rows.rows[0].identifier;
      resetToken = resetIdentifier.slice('reset-password:'.length);
      if (new Date(rows.rows[0].expiresAt) > new Date()) {
        ok(`Jeton de réinitialisation créé côté serveur (${resetToken.length} caractères, valide 1 h).`);
      } else {
        ko('Jeton de réinitialisation déjà expiré.');
      }
    } else {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  if (!resetToken) ko('Jeton de réinitialisation absent de la table verification.');

  if (resetToken) {
    const reset = await fetch(`${origin}/api/auth/reset-password`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({ newPassword, token: resetToken }),
    });
    if (reset.ok) {
      ok('Réinitialisation : nouveau mot de passe accepté.');
    } else {
      ko(`Réinitialisation refusée (HTTP ${reset.status}).`, (await reset.text()).slice(0, 200));
    }

    // Les sessions déjà ouvertes doivent être coupées par la réinitialisation.
    if (staleCookie) {
      const staleSession = await fetch(`${origin}/api/auth/get-session`, {
        headers: jsonHeaders(staleCookie),
      });
      const staleBody = await staleSession.json().catch(() => null);
      const staleFavorites = await fetch(`${origin}/api/account/favorites`, {
        headers: jsonHeaders(staleCookie),
      });
      if (!staleBody?.user && staleFavorites.status === 401) {
        ok('Sessions coupées : l\'ancienne session est refusée (401) après la réinitialisation.');
      } else {
        ko(
          'Sessions non coupées : la session ouverte avant la réinitialisation fonctionne encore.',
          `get-session=${staleBody?.user ? 'utilisateur' : 'vide'}, favoris=${staleFavorites.status}`
        );
      }
    }

    const newLogin = await fetch(`${origin}/api/auth/sign-in/email`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({ email, password: newPassword }),
    });
    const newCookie = cookiesFrom(newLogin);
    if (newLogin.ok && newCookie) {
      ok('Connexion : le nouveau mot de passe ouvre une session.');
      const newSession = await fetch(`${origin}/api/auth/get-session`, { headers: jsonHeaders(newCookie) });
      const newSessionBody = await newSession.json().catch(() => null);
      if (newSessionBody?.user?.email === email) {
        ok('Session : utilisateur relu avec le nouveau mot de passe.');
      } else {
        ko('Session absente après connexion avec le nouveau mot de passe.');
      }
    } else {
      ko(`Connexion avec le nouveau mot de passe refusée (HTTP ${newLogin.status}).`, (await newLogin.text()).slice(0, 200));
    }

    const oldLogin = await fetch(`${origin}/api/auth/sign-in/email`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({ email, password }),
    });
    if (!oldLogin.ok) {
      ok(`Connexion : l'ancien mot de passe est refusé (HTTP ${oldLogin.status}).`);
    } else {
      ko('Connexion : l\'ancien mot de passe fonctionne encore, la réinitialisation est incomplète.');
    }

    // Un jeton de réinitialisation ne sert qu'une fois.
    const reuse = await fetch(`${origin}/api/auth/reset-password`, {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({ newPassword: password, token: resetToken }),
    });
    if (!reuse.ok) {
      ok(`Réinitialisation : jeton déjà consommé refusé (HTTP ${reuse.status}).`);
    } else {
      ko('Réinitialisation : le jeton a servi deux fois.');
    }
  }
} catch (error) {
  const cause = error?.cause?.code || error?.cause?.message || '';
  ko(`Exception pendant le parcours : ${error.message}${cause ? ` (${cause})` : ''}`);
  ko('Dernières lignes du serveur :', '\n' + serverLog.slice(-1200));
} finally {
  child.kill();
  fs.rmSync(buildDir, { recursive: true, force: true });

  try {
    if (resetIdentifier) {
      await pool.query('delete from verification where identifier = $1', [resetIdentifier]);
    }
    await pool.query('delete from "user" where email = $1', [email]);
    ok('Compte de test supprimé de la base.');
  } catch (error) {
    console.warn('Nettoyage du compte de test impossible :', error.message);
  }

  await pool.end();
  try {
    fs.rmSync(workDir, { recursive: true, force: true });
  } catch {
    /* best-effort */
  }
}

console.log('');
console.log(failures === 0 ? 'Résultat : la chaîne Better Auth + Neon fonctionne.' : `${failures} point(s) à corriger.`);
process.exitCode = failures === 0 ? 0 : 1;
