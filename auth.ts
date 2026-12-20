/**
 * Configuration Better Auth + PostgreSQL (Neon).
 *
 * Variables d'environnement attendues (fichier `.env`, jamais commité) :
 *   DATABASE_URL        chaîne de connexion Neon (poolée, sslmode=require)
 *   BETTER_AUTH_SECRET  secret de signature des sessions (32 caractères min.)
 *   BETTER_AUTH_URL     origine publique de l'application
 *
 * Tant que DATABASE_URL ou BETTER_AUTH_SECRET manquent, `auth` vaut `null` :
 * les routes de compte répondent alors 503 au lieu de laisser passer une
 * session non vérifiable. Le catalogue reste consultable.
 */
import 'dotenv/config';
import { betterAuth } from 'better-auth';
import { Pool } from '@neondatabase/serverless';
import {
  sendMail,
  mailConfigured,
  mailConfigurationIssue,
  renderPasswordResetEmail,
  renderVerifyEmail,
} from './mailer.js';
import {
  createMemoryRateLimitStore,
  createPostgresRateLimitStore,
  toAuthRateLimitStorage,
  type RateLimitStore,
} from './rateLimit.js';

const connectionString = (process.env.DATABASE_URL || '').trim();
const secret = (process.env.BETTER_AUTH_SECRET || '').trim();
const configuredBaseUrl = (process.env.BETTER_AUTH_URL || '').trim();
const port = Number(process.env.PORT) || 3000;

/** Pool partagé : utilisé par Better Auth et par les routes de l'application. */
export const pool = connectionString ? new Pool({ connectionString }) : null;

/** Compteur de débit unique du processus, partagé par la connexion et la messagerie. */
export const rateLimitStore: RateLimitStore = pool
  ? createPostgresRateLimitStore(pool)
  : createMemoryRateLimitStore();

// Sans écouteur 'error', une connexion perdue fait planter tout le serveur.
if (pool) {
  pool.on('error', (error) => {
    console.error('[Neon] Connexion perdue ou refusée :', error instanceof Error ? error.message : error);
  });
}

/** Origines autorisées pour les requêtes d'authentification (CSRF). */
const vercelOrigin = (process.env.VERCEL_URL || '').trim()
  ? `https://${(process.env.VERCEL_URL || '').trim()}`
  : '';
const trustedOrigins = Array.from(
  new Set(
    [
      configuredBaseUrl,
      vercelOrigin,
      `http://localhost:${port}`,
      `http://127.0.0.1:${port}`,
    ].filter(Boolean)
  )
);

const isProduction = process.env.NODE_ENV === 'production';

/**
 * Blocage de la connexion tant que l'adresse n'est pas confirmée.
 * Désactivé par défaut : à activer (REQUIRE_EMAIL_VERIFICATION=true) quand le
 * domaine d'envoi est vérifié, sinon un nouvel inscrit resterait bloqué.
 */
const requireEmailVerificationEnabled = /^(1|true|yes)$/i.test(
  (process.env.REQUIRE_EMAIL_VERIFICATION || '').trim()
);

export const auth =
  pool && secret.length >= 32
    ? betterAuth({
        appName: 'GRAUTOMOBILE',
        secret,
        baseURL: configuredBaseUrl || `http://localhost:${port}`,
        basePath: '/api/auth',
        database: pool,
        trustedOrigins,
        emailAndPassword: {
          enabled: true,
          minPasswordLength: 8,
          requireEmailVerification: requireEmailVerificationEnabled,
          // Lien de réinitialisation valable 1 heure.
          resetPasswordTokenExpiresIn: 60 * 60,
          // Un mot de passe volé ne doit pas laisser les autres appareils ouverts :
          // la réinitialisation coupe toutes les sessions du compte.
          revokeSessionsOnPasswordReset: true,
          sendResetPassword: async ({ user, url }) => {
            if (!mailConfigured) {
              console.error(
                `[Auth] Réinitialisation demandée pour ${user.email}, mais l'envoi d'e-mails n'est pas configuré : ${mailConfigurationIssue()}`
              );
              return;
            }
            const email = renderPasswordResetEmail({
              name: user.name,
              url,
              expiresInMinutes: 60,
            });
            try {
              await sendMail({ to: user.email, subject: email.subject, html: email.html, text: email.text });
            } catch (error) {
              // Un échec d'envoi ne doit jamais faire tomber le serveur.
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
            if (!mailConfigured) {
              console.error(
                `[Auth] Vérification demandée pour ${user.email}, mais l'envoi d'e-mails n'est pas configuré : ${mailConfigurationIssue()}`
              );
              return;
            }
            const email = renderVerifyEmail({ name: user.name, url, expiresInMinutes: 60 });
            try {
              await sendMail({ to: user.email, subject: email.subject, html: email.html, text: email.text });
              console.log(`[Auth] E-mail de confirmation envoyé à ${user.email}.`);
            } catch (error) {
              console.error(`[Auth] E-mail de confirmation non envoyé à ${user.email} :`, error);
            }
          },
        },
        user: {
          deleteUser: {
            // Suppression du compte par le client depuis la fenêtre Compte (mot de passe demandé).
            enabled: true,
          },
        },
        session: {
          expiresIn: 60 * 60 * 24 * 7,
          updateAge: 60 * 60 * 24,
        },
        advanced: {
          useSecureCookies: isProduction,
          defaultCookieAttributes: {
            httpOnly: true,
            sameSite: 'lax',
          },
        },
        rateLimit: {
          enabled: true,
          window: 60,
          max: 20,
          // Freine le devinage de mots de passe : 10 essais de connexion par
          // adresse IP et par quart d'heure. La règle par défaut de Better Auth
          // ne dure que 10 s, ce qui laisse 18 essais par minute.
          customRules: {
            '/sign-in/*': { window: 900, max: 10 },
          },
          // Compteur partagé : deux instances appliquent la même limite, et un
          // redémarrage ne remet pas les essais de connexion à zéro.
          customStorage: toAuthRateLimitStorage(rateLimitStore),
        },
      })
    : null;

/** Vrai si la configuration permet réellement d'authentifier un utilisateur. */
export const authConfigured = auth !== null;

export function authConfigurationIssue(): string | null {
  if (!pool) return "DATABASE_URL n'est pas configuré : comptes et synchronisation indisponibles.";
  if (secret.length < 32) return "BETTER_AUTH_SECRET est absent ou trop court (32 caractères minimum).";
  return null;
}
