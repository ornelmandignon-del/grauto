/**
 * Authentification Better Auth sur D1 + favoris du compte, pour le Worker.
 *
 * Better Auth détecte le binding D1 (prepare + batch + exec) et utilise son
 * dialecte SQLite intégré : mêmes tables que la version Neon (`user`,
 * `session`, `account`, `verification`), plus `account_favorites` et
 * `app_rate_limits` (voir migrations/0001_init.sql).
 *
 * Variables attendues en secrets/vars du Worker :
 *   BETTER_AUTH_SECRET   secret de signature des sessions (32 caractères min.)
 *   BETTER_AUTH_URL      origine publique de l'application
 *   RESEND_API_KEY       clé Resend (e-mails de confirmation et de réinitialisation)
 *   MAIL_FROM            expéditeur des e-mails
 *   REQUIRE_EMAIL_VERIFICATION  bloque la connexion tant que l'adresse n'est pas confirmée
 *
 * Sans BETTER_AUTH_SECRET valide, les routes de compte répondent 503.
 */
import { betterAuth } from 'better-auth';
import { renderPasswordResetEmail, renderVerifyEmail } from '../mailer';
import type { Env } from './index';

interface RateLimitRule {
  windowMs: number;
  max: number;
}

interface RateLimitDecision {
  allowed: boolean;
  retryAfterSeconds: number;
}

interface RateLimitStore {
  consume(key: string, rule: RateLimitRule): Promise<RateLimitDecision>;
}

const jsonHeaders = { 'content-type': 'application/json; charset=utf-8' };

function json(data: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), { status, headers: { ...jsonHeaders, ...extraHeaders } });
}

// ==================== E-MAILS (RESEND) ====================

interface WorkerMail {
  configured: boolean;
  issue: string | null;
}

function mailStatus(env: Env): WorkerMail {
  const apiKey = (env.RESEND_API_KEY || '').trim();
  const mailFrom = (env.MAIL_FROM || '').trim();
  if (!apiKey) return { configured: false, issue: "RESEND_API_KEY n'est pas configuré : aucun e-mail ne peut partir." };
  if (!mailFrom) return { configured: false, issue: "MAIL_FROM n'est pas configuré : l'adresse d'expédition est inconnue." };
  return { configured: true, issue: null };
}

async function sendMail(
  env: Env,
  message: { to: string; subject: string; html: string; text: string }
): Promise<void> {
  const apiKey = (env.RESEND_API_KEY || '').trim();
  const mailFrom = (env.MAIL_FROM || '').trim();
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      from: mailFrom,
      to: [message.to],
      subject: message.subject,
      html: message.html,
      text: message.text,
    }),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(
      `Envoi refusé par le fournisseur (HTTP ${response.status}). ${detail.slice(0, 300)}`.trim()
    );
  }
}

// ==================== LIMITE DE DÉBIT (D1) ====================

/** Repli en mémoire si D1 ne répond pas : un comptage impossible ne bloque pas la connexion. */
function createMemoryRateLimitStore(): RateLimitStore {
  const buckets = new Map<string, { count: number; resetAt: number }>();
  return {
    async consume(key, rule) {
      const current = Date.now();
      const bucket = buckets.get(key);
      if (!bucket || current >= bucket.resetAt) {
        buckets.set(key, { count: 1, resetAt: current + rule.windowMs });
        return { allowed: true, retryAfterSeconds: 0 };
      }
      if (bucket.count >= rule.max) {
        return {
          allowed: false,
          retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - current) / 1000)),
        };
      }
      bucket.count += 1;
      return { allowed: true, retryAfterSeconds: 0 };
    },
  };
}

// Une seule écriture : deux requêtes simultanées ne lisent pas le même compteur.
const CONSUME_SQL = `
  INSERT INTO app_rate_limits (key, count, reset_at)
  VALUES (?1, 1, ?2)
  ON CONFLICT (key) DO UPDATE SET
    count = CASE WHEN app_rate_limits.reset_at <= ?3 THEN 1 ELSE app_rate_limits.count + 1 END,
    reset_at = CASE WHEN app_rate_limits.reset_at <= ?3 THEN ?2 ELSE app_rate_limits.reset_at END
  RETURNING count, reset_at
`;

function createD1RateLimitStore(env: Env): RateLimitStore {
  const fallback = createMemoryRateLimitStore();
  return {
    async consume(key, rule) {
      try {
        const now = Date.now();
        const { results } = await env.DB.prepare(CONSUME_SQL)
          .bind(key, new Date(now + rule.windowMs).toISOString(), new Date(now).toISOString())
          .all<{ count: number; reset_at: string }>();
        const row = results[0];
        if (!row) throw new Error('Compteur vide');
        const allowed = Number(row.count) <= rule.max;
        const secondsLeft = Math.ceil((Date.parse(row.reset_at) - now) / 1000);
        return { allowed, retryAfterSeconds: allowed ? 0 : Math.max(1, secondsLeft) };
      } catch (error) {
        console.error(
          '[RateLimit] Comptage D1 impossible, repli en mémoire :',
          error instanceof Error ? error.message : error
        );
        return fallback.consume(key, rule);
      }
    },
  };
}

function toAuthRateLimitStorage(target: RateLimitStore) {
  return {
    consume: async (key: string, rule: { window: number; max: number }) => {
      const decision = await target.consume(key, { windowMs: rule.window * 1000, max: rule.max });
      return {
        allowed: decision.allowed,
        retryAfter: decision.allowed ? null : decision.retryAfterSeconds,
      };
    },
  };
}

// ==================== INSTANCE BETTER AUTH ====================

interface WorkerAuth {
  api: {
    getSession(args: {
      headers: Headers;
    }): Promise<{ user: { id: string; email: string; name: string } } | null>;
  };
  handler(request: Request): Promise<Response>;
}

interface CachedAuth {
  key: string;
  auth: WorkerAuth;
}

// Un seul binding D1 par isolate : on garde l'instance tant que la config ne change pas.
const authCache = new WeakMap<object, CachedAuth>();

function authIssue(env: Env): string | null {
  if (!env.DB) return 'Base D1 non configurée : comptes et synchronisation indisponibles.';
  const secret = (env.BETTER_AUTH_SECRET || '').trim();
  if (secret.length < 32) return 'BETTER_AUTH_SECRET est absent ou trop court (32 caractères minimum).';
  return null;
}

function getWorkerAuth(env: Env): WorkerAuth | null {
  if (authIssue(env)) return null;

  const secret = (env.BETTER_AUTH_SECRET || '').trim();
  const configuredBaseUrl = (env.BETTER_AUTH_URL || '').trim();
  const apiKey = (env.RESEND_API_KEY || '').trim();
  const mailFrom = (env.MAIL_FROM || '').trim();
  const requireVerification = (env.REQUIRE_EMAIL_VERIFICATION || '').trim();
  const cacheKey = [secret, configuredBaseUrl, apiKey, mailFrom, requireVerification].join('|');

  const cached = authCache.get(env.DB);
  if (cached && cached.key === cacheKey) return cached.auth;

  const baseURL = configuredBaseUrl || 'http://localhost:8787';
  const trustedOrigins = Array.from(
    new Set(
      [
        configuredBaseUrl,
        'http://localhost:8787',
        'http://127.0.0.1:8787',
        'http://localhost:3000',
        'http://127.0.0.1:3000',
      ].filter(Boolean)
    )
  );
  const requireEmailVerification = /^(1|true|yes)$/i.test(requireVerification);
  const isProduction = baseURL.startsWith('https://');

  const auth = betterAuth({
    appName: 'GRAUTOMOBILE',
    secret,
    baseURL,
    basePath: '/api/auth',
    database: env.DB as never,
    trustedOrigins,
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      requireEmailVerification,
      resetPasswordTokenExpiresIn: 60 * 60,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        const status = mailStatus(env);
        if (!status.configured) {
          console.error(
            `[Auth] Réinitialisation demandée pour ${user.email}, mais l'envoi d'e-mails n'est pas configuré : ${status.issue}`
          );
          return;
        }
        const email = renderPasswordResetEmail({ name: user.name, url, expiresInMinutes: 60 });
        try {
          await sendMail(env, { to: user.email, subject: email.subject, html: email.html, text: email.text });
        } catch (error) {
          console.error(`[Auth] E-mail de réinitialisation non envoyé à ${user.email} :`, error);
        }
      },
      onPasswordReset: async ({ user }) => {
        console.log(`[Auth] Mot de passe réinitialisé pour ${user.email}.`);
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      expiresIn: 60 * 60,
      sendVerificationEmail: async ({ user, url }) => {
        const status = mailStatus(env);
        if (!status.configured) {
          console.error(
            `[Auth] Vérification demandée pour ${user.email}, mais l'envoi d'e-mails n'est pas configuré : ${status.issue}`
          );
          return;
        }
        const email = renderVerifyEmail({ name: user.name, url, expiresInMinutes: 60 });
        try {
          await sendMail(env, { to: user.email, subject: email.subject, html: email.html, text: email.text });
          console.log(`[Auth] E-mail de confirmation envoyé à ${user.email}.`);
        } catch (error) {
          console.error(`[Auth] E-mail de confirmation non envoyé à ${user.email} :`, error);
        }
      },
    },
    user: {
      deleteUser: { enabled: true },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
    },
    advanced: {
      useSecureCookies: isProduction,
      defaultCookieAttributes: { httpOnly: true, sameSite: 'lax' },
    },
    rateLimit: {
      enabled: true,
      window: 60,
      max: 20,
      customRules: {
        '/sign-in/*': { window: 900, max: 10 },
      },
      customStorage: toAuthRateLimitStorage(createD1RateLimitStore(env)),
    },
  }) as unknown as WorkerAuth;

  authCache.set(env.DB, { key: cacheKey, auth });
  return auth;
}

// ==================== REQUÊTES ====================

/** Utilisateur de la session Better Auth, ou null si non connecté. */
async function getSessionUser(auth: WorkerAuth, request: Request) {
  try {
    const session = await auth.api.getSession({ headers: request.headers });
    return session?.user ?? null;
  } catch {
    return null;
  }
}

/**
 * Routes /api/auth/*. Better Auth reçoit la requête brute.
 * L'adresse du client vient de `cf-connecting-ip` (posée par Cloudflare) :
 * on l'écrit dans `x-forwarded-for` pour que le compteur par IP ne puisse pas
 * être choisi par le client.
 */
export async function handleAuth(request: Request, env: Env, url: URL): Promise<Response> {
  const path = url.pathname.replace(/\/+$/, '');

  if (request.method === 'POST' && path === '/api/auth/request-password-reset') {
    const status = mailStatus(env);
    if (!status.configured) {
      return json(
        {
          code: 'MAIL_NOT_CONFIGURED',
          message:
            "Envoi d'e-mails non configuré : la réinitialisation par e-mail est indisponible. Contactez le support pour retrouver votre compte.",
          issue: status.issue,
        },
        503
      );
    }
  }

  const auth = getWorkerAuth(env);
  if (!auth) return json({ error: `Authentification indisponible : ${authIssue(env)}` }, 503);

  const clientIp = request.headers.get('cf-connecting-ip');
  let authRequest = request;
  if (clientIp) {
    const headers = new Headers(request.headers);
    headers.set('x-forwarded-for', clientIp);
    authRequest = new Request(request, { headers });
  }
  return auth.handler(authRequest);
}

// ==================== FAVORIS DU COMPTE ====================

function accountUnavailable(env: Env): Response {
  return json({ error: `Synchronisation indisponible : ${authIssue(env)}` }, 503);
}

/** Routes /api/account/favorites (GET et PUT), mêmes réponses que le serveur Express. */
export async function handleAccountFavorites(request: Request, env: Env): Promise<Response> {
  const auth = getWorkerAuth(env);
  if (!auth) return accountUnavailable(env);

  if (request.method !== 'GET' && request.method !== 'PUT') {
    return json({ error: 'Route inconnue.' }, 404);
  }

  const user = await getSessionUser(auth, request);
  if (!user) return json({ error: 'Session requise.' }, 401);

  if (request.method === 'GET') {
    try {
      const row = await env.DB.prepare(
        'SELECT favorite_ids, updated_at FROM account_favorites WHERE user_id = ?'
      )
        .bind(user.id)
        .first<{ favorite_ids: string | null; updated_at: string | null }>();
      let favoriteIds: string[] = [];
      if (row?.favorite_ids) {
        try {
          const parsed = JSON.parse(row.favorite_ids);
          if (Array.isArray(parsed)) favoriteIds = parsed.filter((id): id is string => typeof id === 'string');
        } catch {
          /* contenu illisible : liste vide */
        }
      }
      return json({ favoriteIds, updatedAt: row?.updated_at ?? null }, 200, { 'Cache-Control': 'no-store' });
    } catch (err) {
      console.error('Account favorites read error:', err);
      return json({ error: 'Lecture des favoris impossible.' }, 500);
    }
  }

  // PUT
  const contentType = request.headers.get('content-type') || '';
  let body: { favoriteIds?: unknown } | undefined;
  if (contentType.includes('application/json')) {
    try {
      body = (await request.json()) as { favoriteIds?: unknown };
    } catch {
      body = undefined;
    }
  }
  const raw = body?.favoriteIds;
  if (!Array.isArray(raw)) {
    return json({ error: 'favoriteIds doit être un tableau.' }, 400);
  }
  const favoriteIds = Array.from(
    new Set(raw.filter((id): id is string => typeof id === 'string').map((id) => id.slice(0, 64)))
  ).slice(0, 100);

  try {
    await env.DB.prepare(
      `INSERT INTO account_favorites (user_id, favorite_ids, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT (user_id) DO UPDATE SET
         favorite_ids = excluded.favorite_ids,
         updated_at = excluded.updated_at`
    )
      .bind(user.id, JSON.stringify(favoriteIds), new Date().toISOString())
      .run();
    return json({ ok: true, favoriteIds });
  } catch (err) {
    console.error('Account favorites write error:', err);
    return json({ error: 'Enregistrement des favoris impossible.' }, 500);
  }
}
