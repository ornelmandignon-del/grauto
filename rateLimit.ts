/**
 * Limite de débit en mémoire, pour freiner le spam et le devinage de mots de
 * passe. Le compteur vit dans le processus : deux instances auraient chacune le
 * sien. C'est un frein, pas une barrière absolue.
 */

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

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();
// Garde-fou mémoire : au-delà, les compteurs expirés sont supprimés.
const MAX_BUCKETS = 20_000;

/** Compte une action pour `key`. Renvoie si elle est autorisée. */
export function consumeRateLimit(
  key: string,
  rule: RateLimitRule,
  now: number = Date.now()
): RateLimitDecision {
  if (buckets.size > MAX_BUCKETS) {
    for (const [bucketKey, bucket] of buckets) {
      if (now >= bucket.resetAt) buckets.delete(bucketKey);
    }
  }

  const bucket = buckets.get(key);
  if (!bucket || now >= bucket.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + rule.windowMs });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (bucket.count >= rule.max) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
    };
  }

  bucket.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}
