/** Petits utilitaires HTTP communs au Worker. */

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8' };

/** Limite des corps JSON des routes du compte : ces requêtes sont très petites. */
const MAX_JSON_BODY_BYTES = 16 * 1024;

export function json(data: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), { status, headers: { ...JSON_HEADERS, ...extraHeaders } });
}

export type JsonBodyResult =
  | { ok: true; body: Record<string, unknown> }
  | { ok: false; reason: 'invalid' | 'too_large' };

/**
 * Lit un objet JSON dans la limite de `maxBytes`.
 * Sans type JSON, renvoie un objet vide (comme le corps non fourni).
 */
export async function readJsonBody(request: Request, maxBytes = MAX_JSON_BODY_BYTES): Promise<JsonBodyResult> {
  const contentType = (request.headers.get('content-type') || '').toLowerCase();
  if (!contentType.includes('application/json')) return { ok: true, body: {} };

  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) return { ok: false, reason: 'too_large' };

  if (!request.body) return { ok: false, reason: 'invalid' };
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return { ok: false, reason: 'too_large' };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, reason: 'invalid' };
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { ok: false, reason: 'invalid' };
    return { ok: true, body: parsed as Record<string, unknown> };
  } catch {
    return { ok: false, reason: 'invalid' };
  }
}

export function jsonBodyError(reason: 'invalid' | 'too_large'): Response {
  return reason === 'too_large'
    ? json({ error: 'Corps de la requête trop volumineux.' }, 413)
    : json({ error: 'Corps JSON invalide.' }, 400);
}
