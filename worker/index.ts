/**
 * Worker Cloudflare GRAUTOMOBILE.
 *
 * Routes :
 *   GET /api/health
 *   GET /api/vehicles            (filtres et tri, mêmes paramètres que le serveur Express)
 *   GET /api/vehicles/:id        (identifiant ou slug)
 *   GET /api/faqs                (FAQ publiées)
 *   GET /api/media/:id           (photo lue dans app_media.data, blocs en repli)
 *   /api/auth/*                  (Better Auth sur PostgreSQL, voir worker/auth.ts)
 *   GET, PUT /api/account/favorites  (favoris du compte connecté)
 *   GET /api/account/role        (rôle du compte connecté)
 *   GET /api/account/export      (export JSON des données du compte)
 *   DELETE /api/account          (suppression du compte, mot de passe requis)
 *   /api/faqs (écriture), /api/categories, /api/devices, /api/client/*,
 *   /api/4x/*, /api/reservations, /api/feedback, /api/favorites, /api/reports,
 *   /api/newsletter/subscribe, /api/stats/*, /api/account/mail-status
 *                                (données client et petites routes, voir worker/client.ts)
 *   /api/chat/*, /api/alerts/*, /api/user-interests/*, /api/recommendations/collaborative,
 *   /api/cron/alert-digests     (messagerie, alertes, centres d'intérêt, résumés, voir worker/social.ts)
 *   /api/ai/pitch, /api/ai/recommendations, /api/ai/chatbot,
 *   /api/vehicles/estimate-price, /api/vehicles/:id/price-estimate, /api/sitemap
 *                                (IA, estimateur de prix et sitemap, voir worker/ai.ts)
 *
 * Tâche planifiée : le handler scheduled envoie les résumés d'alertes et de messagerie
 * arrivés à échéance (déclencheur cron défini dans wrangler.toml).
 *
 * Toute autre route /api répond 404. Les fichiers statiques et le repli SPA
 * viennent du binding ASSETS (dossier dist/).
 */
import {
  handleAuth,
  handleAccountFavorites,
  handleAccountRole,
  handleAccountExport,
  handleAccountDelete,
  isAdminSession,
} from './auth';
import { handleAdminRoute } from './admin';
import { handleAiRoute } from './ai';
import { handleClientRoute } from './client';
import {
  handleSocialRoute,
  flushDueAlertDigests,
  flushDueMessageDigests,
  type WorkerContext,
} from './social';
import { createPgDatabase, type PgDatabase } from './db';
import { json } from './http';

interface AssetsBinding {
  fetch(request: Request): Promise<Response>;
}

interface HyperdriveBinding {
  connectionString: string;
}

export interface Env {
  DB: PgDatabase;
  HYPERDRIVE?: HyperdriveBinding;
  ASSETS: AssetsBinding;
  // Secrets et variables du Worker (voir worker/auth.ts).
  BETTER_AUTH_SECRET?: string;
  BETTER_AUTH_URL?: string;
  RESEND_API_KEY?: string;
  MAIL_FROM?: string;
  REQUIRE_EMAIL_VERIFICATION?: string;
  ADMIN_EMAILS?: string;
  ADMIN_TOKEN?: string;
  CRON_SECRET?: string;
  GEMINI_API_KEY?: string;
  /** Mode d'envoi des e-mails : « dry-run » (ou test, noop) simule sans appel réseau. */
  MAIL_MODE?: string;
}

/** Contenu d'une colonne BLOB D1, quel que soit le type reçu. */
function toBytes(value: unknown): Uint8Array {
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (ArrayBuffer.isView(value)) {
    return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  }
  if (Array.isArray(value)) return new Uint8Array(value as number[]);
  return new Uint8Array(0);
}

interface Vehicle {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  condition: string;
  price: number;
  isPremium: boolean;
  isVerified: boolean;
  viewsCount: number;
  createdAt: string;
  specs: {
    brand: string;
    model: string;
    year: number;
    mileage: number;
    fuel: string;
    transmission: string;
  };
  seller: { type: string };
  location: { city: string };
}

/** Même filtrage et même tri que GET /api/vehicles du serveur Express. */
function filterVehicles(list: Vehicle[], query: Record<string, string>): Vehicle[] {
  let result = [...list];
  const {
    search,
    category,
    brand,
    model,
    minPrice,
    maxPrice,
    minYear,
    maxYear,
    maxMileage,
    fuel,
    transmission,
    condition,
    sellerType,
    city,
    isPremiumOnly,
    isVerifiedOnly,
    sortBy,
  } = query;

  const rawSearch = search || query.q;
  if (rawSearch) {
    const q = String(rawSearch).toLowerCase();
    result = result.filter(
      (v) =>
        v.title.toLowerCase().includes(q) ||
        v.specs.brand.toLowerCase().includes(q) ||
        v.specs.model.toLowerCase().includes(q) ||
        v.description.toLowerCase().includes(q) ||
        v.location.city.toLowerCase().includes(q)
    );
  }

  if (category && category !== 'All') {
    const cats = String(category)
      .split(',')
      .map((c) => c.trim().toLowerCase())
      .filter(Boolean);
    if (cats.length > 0) {
      result = result.filter((v) => cats.includes(v.category.toLowerCase()));
    }
  }

  if (brand && brand !== 'All') {
    result = result.filter((v) => v.specs.brand.toLowerCase() === String(brand).toLowerCase());
  }
  if (model && model !== 'All') {
    result = result.filter((v) => v.specs.model.toLowerCase().includes(String(model).toLowerCase()));
  }
  if (minPrice) result = result.filter((v) => v.price >= Number(minPrice));
  if (maxPrice) result = result.filter((v) => v.price <= Number(maxPrice));
  if (minYear) result = result.filter((v) => v.specs.year >= Number(minYear));
  if (maxYear) result = result.filter((v) => v.specs.year <= Number(maxYear));
  if (maxMileage) result = result.filter((v) => v.specs.mileage <= Number(maxMileage));
  if (fuel && fuel !== 'All') {
    result = result.filter((v) => v.specs.fuel.toLowerCase() === String(fuel).toLowerCase());
  }
  if (transmission && transmission !== 'All') {
    result = result.filter((v) => v.specs.transmission.toLowerCase() === String(transmission).toLowerCase());
  }
  if (condition && condition !== 'All') {
    result = result.filter((v) => v.condition.toLowerCase() === String(condition).toLowerCase());
  }
  if (sellerType && sellerType !== 'all') {
    result = result.filter((v) => v.seller.type === sellerType);
  }
  if (city && city !== 'All') {
    result = result.filter((v) => v.location.city.toLowerCase() === String(city).toLowerCase());
  }
  if (isPremiumOnly === 'true') result = result.filter((v) => v.isPremium);
  if (isVerifiedOnly === 'true') result = result.filter((v) => v.isVerified);

  if (sortBy === 'price_asc') {
    result.sort((a, b) => a.price - b.price);
  } else if (sortBy === 'price_desc') {
    result.sort((a, b) => b.price - a.price);
  } else if (sortBy === 'views') {
    result.sort((a, b) => b.viewsCount - a.viewsCount);
  } else if (sortBy === 'mileage_asc') {
    result.sort((a, b) => a.specs.mileage - b.specs.mileage);
  } else {
    result.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  return result;
}

async function readVehicles(db: PgDatabase): Promise<Vehicle[]> {
  const { results } = await db.prepare('SELECT data FROM app_vehicles ORDER BY position').all<{ data: string }>();
  return results.map((row) => JSON.parse(row.data) as Vehicle);
}

export async function handleApi(request: Request, env: Env, url: URL, ctx?: WorkerContext): Promise<Response> {
  const path = url.pathname.replace(/\/+$/, '') || '/';

  // Authentification Better Auth (toutes méthodes) et favoris du compte.
  if (path === '/api/auth' || path.startsWith('/api/auth/')) {
    return handleAuth(request, env, url);
  }
  if (path === '/api/account/favorites') {
    return handleAccountFavorites(request, env);
  }
  if (path === '/api/account/role') {
    return handleAccountRole(request, env);
  }
  if (path === '/api/account/export') {
    return handleAccountExport(request, env);
  }
  if (path === '/api/account' && request.method === 'DELETE') {
    return handleAccountDelete(request, env);
  }

  // Administration et annonces (worker/admin.ts).
  const adminResponse = await handleAdminRoute(request, env, url);
  if (adminResponse) return adminResponse;

  // Messagerie, alertes et centres d'intérêt (worker/social.ts).
  const socialResponse = await handleSocialRoute(request, env, url, ctx);
  if (socialResponse) return socialResponse;

  // Données client, petites routes et administration légère (worker/client.ts).
  const clientResponse = await handleClientRoute(request, env, url);
  if (clientResponse) return clientResponse;

  // IA, estimateur de prix et sitemap (worker/ai.ts).
  const aiResponse = await handleAiRoute(request, env, url);
  if (aiResponse) return aiResponse;

  if (request.method === 'GET' && path === '/api/health') {
    let database: 'ok' | 'error' = 'ok';
    try {
      await env.DB.prepare('SELECT 1 AS ok').first();
    } catch {
      database = 'error';
    }
    return json(
      {
        status: database === 'ok' ? 'ok' : 'degraded',
        timestamp: new Date().toISOString(),
        database,
      },
      database === 'ok' ? 200 : 503
    );
  }

  if (request.method === 'GET' && path === '/api/vehicles') {
    const vehicles = await readVehicles(env.DB);
    const query: Record<string, string> = {};
    for (const [key, value] of url.searchParams.entries()) query[key] = value;
    return json(filterVehicles(vehicles, query));
  }

  const vehicleMatch = path.match(/^\/api\/vehicles\/([^/]+)$/);
  if (request.method === 'GET' && vehicleMatch) {
    const id = decodeURIComponent(vehicleMatch[1]);
    const vehicles = await readVehicles(env.DB);
    const vehicle = vehicles.find((v) => v.id === id || v.slug === id);
    if (!vehicle) return json({ error: 'Véhicule non trouvé' }, 404);
    return json(vehicle);
  }

  if (request.method === 'GET' && path === '/api/faqs') {
    const includeDrafts = url.searchParams.get('includeDrafts') === 'true' && (await isAdminSession(request, env));
    const category = url.searchParams.get('category');
    const { results } = await env.DB.prepare('SELECT data FROM app_faqs ORDER BY position').all<{ data: string }>();
    let faqs = results
      .map((row) => JSON.parse(row.data))
      .filter((f: any) => includeDrafts || f.status === 'published');
    if (category && category !== 'all') {
      faqs = faqs.filter((f: any) => f.category === category);
    }
    faqs.sort((a: any, b: any) => a.order - b.order);
    return json({ count: faqs.length, faqs });
  }

  const mediaMatch = path.match(/^\/api\/media\/([^/]+)$/);
  if (request.method === 'GET' && mediaMatch) {
    const id = decodeURIComponent(mediaMatch[1]);
    const meta = await env.DB.prepare('SELECT mime, data FROM app_media WHERE id = ?')
      .bind(id)
      .first<{ mime: string; data: ArrayBuffer | number[] | Uint8Array }>();
    if (!meta) return json({ error: 'Image introuvable.' }, 404);

    // PostgreSQL garde la photo entière dans app_media.data ; si elle est vide
    // (anciennes lignes D1), on reconstitue l'image depuis les blocs.
    let bytes = toBytes(meta.data);
    if (bytes.byteLength === 0) {
      const { results } = await env.DB.prepare(
        'SELECT data FROM app_media_chunks WHERE id = ? ORDER BY chunk_index'
      )
        .bind(id)
        .all<{ data: ArrayBuffer | number[] }>();
      const total = results.reduce((sum, row) => sum + toBytes(row.data).byteLength, 0);
      bytes = new Uint8Array(total);
      let offset = 0;
      for (const row of results) {
        const chunk = toBytes(row.data);
        bytes.set(chunk, offset);
        offset += chunk.byteLength;
      }
    }
    if (bytes.byteLength === 0) return json({ error: 'Image illisible.' }, 500);

    return new Response(bytes, {
      headers: {
        'Content-Type': meta.mime,
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  }

  return json({ error: 'Route inconnue.' }, 404);
}

async function serveStatic(request: Request, env: Env, url: URL): Promise<Response> {
  const asset = await env.ASSETS.fetch(request);
  if (asset.status !== 404) return asset;
  if (request.method !== 'GET' && request.method !== 'HEAD') return asset;
  // Repli SPA : une page du site (sans extension) renvoie index.html.
  const lastSegment = url.pathname.split('/').pop() || '';
  if (lastSegment.includes('.')) return asset;
  const index = await env.ASSETS.fetch(new Request(new URL('/index.html', url.origin).toString(), { method: 'GET' }));
  return new Response(index.body, { status: 200, headers: index.headers });
}

export default {
  async fetch(request: Request, env: Env, ctx: WorkerContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      // Une connexion PostgreSQL par requête : Hyperdrive gère le regroupement.
      const connectionString = env.HYPERDRIVE?.connectionString || '';
      if (!connectionString) {
        console.error('[worker] Binding HYPERDRIVE absent ou sans chaîne de connexion.');
        return json({ error: 'Base de données non configurée.' }, 503);
      }
      const db = createPgDatabase(connectionString);
      const requestEnv: Env = { ...env, DB: db };
      try {
        return await handleApi(request, requestEnv, url, ctx);
      } catch (err) {
        console.error('[worker] Erreur API :', err);
        return json({ error: 'Erreur interne.' }, 500);
      } finally {
        await db.close();
      }
    }
    return serveStatic(request, env, url);
  },

  // Tâche planifiée (Cloudflare Cron Triggers) : envoie les résumés arrivés à échéance.
  async scheduled(_controller: unknown, env: Env, _ctx: WorkerContext): Promise<void> {
    const connectionString = env.HYPERDRIVE?.connectionString || '';
    if (!connectionString) {
      console.error('[worker] Tâche planifiée : binding HYPERDRIVE absent ou sans chaîne de connexion.');
      return;
    }
    const db = createPgDatabase(connectionString);
    const requestEnv: Env = { ...env, DB: db };
    try {
      await flushDueAlertDigests(db, requestEnv);
      await flushDueMessageDigests(db, requestEnv);
    } catch (err) {
      console.error('[worker] Tâche planifiée : envoi des résumés impossible.', err);
      throw err;
    } finally {
      await db.close();
    }
  },
};
