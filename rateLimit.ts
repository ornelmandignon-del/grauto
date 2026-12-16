/**
 * Limites de débit (messagerie, connexion).
 *
 * Les compteurs vivent dans la table Postgres `app_rate_limits` : toutes les
 * instances qui partagent la même base appliquent la même limite. Sans base
 * configurée, ou si elle ne répond pas, un compteur en mémoire prend le relais :
 * un comptage impossible ne doit pas bloquer la connexion ni la messagerie.
 */
import type { Pool } from '@neondatabase/serverless';

export interface RateLimitRule {
  /** Durée de la fenêtre, en millisecondes. */
  windowMs: number;
  /** Nombre d'actions autorisées dans la fenêtre. */
  max: number;
}

export interface RateLimitDecision {
  allowed: boolean;
  /** Secondes à attendre avant de réessayer (0 si l'action est autorisée). */
  retryAfterSeconds: number;
}

export interface RateLimitStore {
  consume(key: string, rule: RateLimitRule): Promise<RateLimitDecision>;
}

const CREATE_TABLE = `CREATE TABLE IF NOT EXISTS app_rate_limits (
  key      TEXT PRIMARY KEY,
  count    INTEGER NOT NULL,
  reset_at TIMESTAMPTZ NOT NULL
)`;

// Le test et l'incrément tiennent dans une seule écriture : deux requêtes
// simultanées, même sur deux instances, ne peuvent pas lire le même compteur
// avant que l'autre ne l'ait augmenté.
const CONSUME_SQL = `
  INSERT INTO app_rate_limits AS limits (key, count, reset_at)
  VALUES ($1, 1, now() + make_interval(secs => $2))
  ON CONFLICT (key) DO UPDATE SET
    count = CASE WHEN limits.reset_at <= now() THEN 1 ELSE limits.count + 1 END,
    reset_at = CASE WHEN limits.reset_at <= now() THEN now() + make_interval(secs => $2) ELSE limits.reset_at END
  RETURNING count, EXTRACT(EPOCH FROM (reset_at - now())) AS seconds_left
`;

interface Bucket {
  count: number;
  resetAt: number;
}

/** Compteur en mémoire : une instance seule, ou repli quand la base ne répond pas. */
export function createMemoryRateLimitStore(): RateLimitStore {
  const buckets = new Map<string, Bucket>();

  return {
    async consume(key, rule) {
      const current = Date.now();

      // Garde-fou mémoire : au-delà de 20 000 clés, les compteurs expirés partent.
      if (buckets.size > 20_000) {
        for (const [bucketKey, bucket] of buckets) {
          if (current >= bucket.resetAt) buckets.delete(bucketKey);
        }
      }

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

/** Compteur partagé par toutes les instances qui utilisent la même base. */
export function createPostgresRateLimitStore(pool: Pool): RateLimitStore {
  const fallback = createMemoryRateLimitStore();
  let tableReady: Promise<void> | null = null;
  let lastFailureLogAt = 0;
  let lastCleanupAt = 0;

  const ensureTable = (): Promise<void> => {
    if (!tableReady) {
      tableReady = pool.query(CREATE_TABLE).then(
        () => undefined,
        (error) => {
          tableReady = null;
          throw error;
        }
      );
    }
    return tableReady;
  };

  return {
    async consume(key, rule) {
      try {
        await ensureTable();
        const result = await pool.query(CONSUME_SQL, [key, rule.windowMs / 1000]);
        const row = result.rows[0] as { count: number; seconds_left: string | number };
        const allowed = Number(row.count) <= rule.max;

        // Les compteurs expirés restent sinon indéfiniment dans la table : un
        // balayage par heure et par instance suffit.
        const now = Date.now();
        if (now - lastCleanupAt > 3_600_000) {
          lastCleanupAt = now;
          void pool.query('DELETE FROM app_rate_limits WHERE reset_at <= now()').catch(() => undefined);
        }

        return {
          allowed,
          retryAfterSeconds: allowed ? 0 : Math.max(1, Math.ceil(Number(row.seconds_left))),
        };
      } catch (error) {
        // Un comptage impossible ne doit pas bloquer la connexion ou la
        // messagerie : on retombe sur le compteur local, et on ne remplit pas
        // les journaux à chaque requête.
        const now = Date.now();
        if (now - lastFailureLogAt > 60_000) {
          lastFailureLogAt = now;
          console.error(
            '[RateLimit] Comptage Postgres impossible, repli en mémoire :',
            error instanceof Error ? error.message : error
          );
        }
        return fallback.consume(key, rule);
      }
    },
  };
}

/**
 * Adaptateur pour Better Auth (connexion) : fenêtre en secondes et
 * `retryAfter` en secondes, comme l'attend son option `customStorage`.
 */
export function toAuthRateLimitStorage(target: RateLimitStore) {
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
