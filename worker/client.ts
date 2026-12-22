/**
 * Routes de données client, petites routes et administration légère, portées
 * depuis le serveur Express sur PostgreSQL (via Hyperdrive).
 *
 * Les enregistrements vivent dans la collection `clientState` de `app_records`
 * (préférences, comportement, 4x, réservations, avis, appareils) ou dans les
 * collections simples (`favorites`, `reports`, `subscribers`, `categories`).
 */
import { getAccountUser, getMailStatus, isAdminSession, requireAdmin } from './auth';
import { json, jsonBodyError, readJsonBody } from './http';
import type { Env } from './index';

type Row = Record<string, any>;

const DEVICE_ID_PATTERN = /^[A-Za-z0-9._:-]{3,128}$/;
const SUPPORTED_LANGS = new Set(['fr', 'en', 'de', 'es', 'pt', 'nl']);
const ORDER_4X_STATUSES = new Set(['pending_deposit', 'deposit_validated', 'completed', 'cancelled']);
const RESERVATION_STATUSES = new Set(['pending', 'validated', 'cancelled']);
const FEEDBACK_CATEGORIES = new Set(['general', 'navigation', 'catalog', 'pricing', 'speed']);

const SMALL_BODY = 64 * 1024;
const LARGE_BODY = 512 * 1024;

// ==================== OUTILS ====================

function newId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

function cleanString(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function cleanNumber(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function validIsoDate(value: unknown, fallback: string): string {
  if (typeof value === 'string' && !Number.isNaN(Date.parse(value))) return new Date(value).toISOString();
  return fallback;
}

function sanitizeDeviceId(value: unknown): string {
  const raw = typeof value === 'string' ? value.trim() : '';
  return DEVICE_ID_PATTERN.test(raw) ? raw : '';
}

function sanitizeRecentSearches(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const list: string[] = [];
  for (const entry of value) {
    if (typeof entry !== 'string') continue;
    const text = entry.trim().replace(/\s+/g, ' ').slice(0, 100);
    if (!text || list.some((existing) => existing.toLowerCase() === text.toLowerCase())) continue;
    list.push(text);
    if (list.length >= 5) break;
  }
  return list;
}

function sanitizeBehaviorState(raw: unknown): Row {
  const source = raw && typeof raw === 'object' ? (raw as Row) : {};
  const viewedVehicles = Array.isArray(source.viewedVehicles)
    ? source.viewedVehicles
        .slice(0, 50)
        .map((item: any) => {
          if (!item || typeof item !== 'object' || typeof item.id !== 'string' || !item.id.trim()) return null;
          return {
            id: cleanString(item.id, 80),
            brand: cleanString(item.brand, 50),
            category: cleanString(item.category, 40),
            fuel: cleanString(item.fuel, 30),
            ...(typeof item.transmission === 'string' ? { transmission: cleanString(item.transmission, 30) } : {}),
            price: Math.max(0, cleanNumber(item.price, 0)),
            powerHP: Math.max(0, cleanNumber(item.powerHP, 0)),
            ...(typeof item.city === 'string' && item.city.trim() ? { city: cleanString(item.city, 80) } : {}),
            timestamp: Math.max(0, cleanNumber(item.timestamp, Date.now())),
          };
        })
        .filter(Boolean)
    : [];

  const searches = Array.isArray(source.searches)
    ? source.searches
        .slice(0, 30)
        .map((item: any) => {
          if (!item || typeof item !== 'object') return null;
          const entry: Row = { timestamp: Math.max(0, cleanNumber(item.timestamp, Date.now())) };
          if (typeof item.query === 'string' && item.query.trim()) entry.query = cleanString(item.query, 100);
          if (typeof item.brand === 'string' && item.brand.trim()) entry.brand = cleanString(item.brand, 50);
          if (typeof item.category === 'string' && item.category.trim()) entry.category = cleanString(item.category, 40);
          if (typeof item.fuel === 'string' && item.fuel.trim()) entry.fuel = cleanString(item.fuel, 30);
          if (typeof item.maxPrice === 'number' && item.maxPrice > 0) {
            entry.maxPrice = Math.min(Math.round(item.maxPrice), 50000000);
          }
          return entry;
        })
        .filter(Boolean)
    : [];

  const uniqueIds = (value: unknown, maxItems: number): string[] =>
    Array.isArray(value)
      ? Array.from(
          new Set(
            value
              .filter((id: unknown): id is string => typeof id === 'string' && id.trim().length > 0)
              .map((id) => id.slice(0, 64))
          )
        ).slice(0, maxItems)
      : [];

  return {
    viewedVehicles,
    searches,
    favoriteIds: uniqueIds(source.favoriteIds, 100),
    comparedIds: uniqueIds(source.comparedIds, 20),
  };
}

function sanitizePriceDropState(raw: unknown): { prices: Record<string, any>; logs: Row[] } {
  const source = raw && typeof raw === 'object' ? (raw as Row) : {};
  const prices: Record<string, any> = {};
  if (source.prices && typeof source.prices === 'object' && !Array.isArray(source.prices)) {
    for (const [vehicleId, entry] of Object.entries(source.prices as Record<string, any>).slice(0, 200)) {
      if (!entry || typeof entry !== 'object') continue;
      const id = cleanString(entry.vehicleId || vehicleId, 80);
      if (!id) continue;
      prices[id] = {
        vehicleId: id,
        title: cleanString(entry.title, 200),
        price: Math.max(0, cleanNumber(entry.price, 0)),
        lastUpdated: Math.max(0, cleanNumber(entry.lastUpdated, Date.now())),
      };
    }
  }
  const logs = Array.isArray(source.logs)
    ? source.logs
        .slice(0, 50)
        .map((item: any) => {
          if (!item || typeof item !== 'object' || typeof item.id !== 'string' || !item.id.trim()) return null;
          return {
            id: cleanString(item.id, 120),
            vehicleId: cleanString(item.vehicleId, 80),
            title: cleanString(item.title, 200),
            oldPrice: Math.max(0, cleanNumber(item.oldPrice, 0)),
            newPrice: Math.max(0, cleanNumber(item.newPrice, 0)),
            dropAmount: Math.max(0, cleanNumber(item.dropAmount, 0)),
            dropPercentage: Math.max(0, cleanNumber(item.dropPercentage, 0)),
            timestamp: Math.max(0, cleanNumber(item.timestamp, Date.now())),
            ...(typeof item.image === 'string' ? { image: cleanString(item.image, 1000) } : {}),
            read: Boolean(item.read),
          };
        })
        .filter(Boolean)
    : [];
  return { prices, logs };
}

function sanitizeBankDetailsPayload(raw: unknown): Record<string, string> {
  const source = raw && typeof raw === 'object' ? (raw as Row) : {};
  return {
    accountHolder: cleanString(source.accountHolder, 160),
    iban: cleanString(source.iban, 64),
    bic: cleanString(source.bic, 32),
    bankName: cleanString(source.bankName, 120),
    bankAddress: cleanString(source.bankAddress, 240),
    instructions: cleanString(source.instructions, 500),
  };
}

function sanitizeOrder4x(raw: unknown, idOverride?: string): Row {
  const source = raw && typeof raw === 'object' ? (raw as Row) : {};
  const now = new Date().toISOString();
  const id = idOverride || cleanString(source.id, 80) || newId('order4x');
  const status = ORDER_4X_STATUSES.has(source.status) ? source.status : 'pending_deposit';
  const tranches = Array.isArray(source.tranches)
    ? source.tranches.slice(0, 12).map((t: any) => ({
        number: cleanNumber(t?.number, 0),
        percentageLabel: cleanString(t?.percentageLabel, 20),
        percentageValue: cleanNumber(t?.percentageValue, 0),
        amountEUR: cleanNumber(t?.amountEUR, 0),
        dueDate: cleanString(t?.dueDate, 80),
        isMandatoryDeposit: Boolean(t?.isMandatoryDeposit),
        status: t?.status === 'paid' ? 'paid' : 'pending',
        description: cleanString(t?.description, 240),
      }))
    : [];
  const order: Row = {
    id,
    referenceCode: cleanString(source.referenceCode, 80),
    vehicleId: cleanString(source.vehicleId, 80),
    vehicleTitle: cleanString(source.vehicleTitle, 200),
    vehicleImage: cleanString(source.vehicleImage, 1000),
    totalPriceEUR: Math.max(0, cleanNumber(source.totalPriceEUR, 0)),
    depositAmountEUR: Math.max(0, cleanNumber(source.depositAmountEUR, 0)),
    buyerName: cleanString(source.buyerName, 160),
    buyerEmail: cleanString(source.buyerEmail, 200),
    buyerPhone: cleanString(source.buyerPhone, 60),
    buyerAddress: cleanString(source.buyerAddress, 300),
    status,
    createdAt: validIsoDate(source.createdAt, now),
    bankDetails: sanitizeBankDetailsPayload(source.bankDetails),
    tranches,
    isDocumentsValidated: Boolean(source.isDocumentsValidated),
    isContractGenerated: Boolean(source.isContractGenerated),
    isContractSent: Boolean(source.isContractSent),
  };
  for (const key of ['identityCardUrl', 'proofOfAddressUrl', 'ribUrl', 'proofOfIncomeUrl', 'contractPdfUrl']) {
    if (typeof source[key] === 'string') order[key] = cleanString(source[key], 500);
  }
  return order;
}

function sanitizeReservation(raw: unknown, idOverride?: string): Row {
  const source = raw && typeof raw === 'object' ? (raw as Row) : {};
  const now = new Date().toISOString();
  const rawId = idOverride || cleanString(source.id, 80);
  const id = rawId && /^[A-Za-z0-9._:-]{3,100}$/.test(rawId) ? rawId : newId('res');
  const reservation: Row = {
    id,
    referenceCode: cleanString(source.referenceCode, 80),
    vehicleId: cleanString(source.vehicleId, 80),
    vehicleTitle: cleanString(source.vehicleTitle, 200),
    vehicleImage: cleanString(source.vehicleImage, 1000),
    vehiclePrice: Math.max(0, cleanNumber(source.vehiclePrice, 0)),
    buyerName: cleanString(source.buyerName, 160),
    buyerEmail: cleanString(source.buyerEmail, 200),
    buyerPhone: cleanString(source.buyerPhone, 60),
    buyerAddress: cleanString(source.buyerAddress, 300),
    carteGriseAddress: cleanString(source.carteGriseAddress, 300),
    status: RESERVATION_STATUSES.has(source.status) ? source.status : 'pending',
    createdAt: validIsoDate(source.createdAt, now),
  };
  if (typeof source.orderFormContent === 'string') reservation.orderFormContent = source.orderFormContent.slice(0, 20000);
  if (typeof source.salesContractContent === 'string') {
    reservation.salesContractContent = source.salesContractContent.slice(0, 20000);
  }
  if (typeof source.emailSubject === 'string') reservation.emailSubject = cleanString(source.emailSubject, 200);
  if (typeof source.emailBody === 'string') reservation.emailBody = source.emailBody.slice(0, 20000);
  if (typeof source.emailSent === 'boolean') reservation.emailSent = source.emailSent;
  return reservation;
}

function sanitizeFeedback(raw: unknown): Row | null {
  const source = raw && typeof raw === 'object' ? (raw as Row) : {};
  const rating = Math.round(cleanNumber(source.rating, 0));
  if (rating < 1 || rating > 5) return null;
  const rawId = cleanString(source.id, 80);
  const id = rawId && /^[A-Za-z0-9._:-]{3,100}$/.test(rawId) ? rawId : newId('fb');
  return {
    id,
    rating,
    comment: cleanString(source.comment, 500) || 'Avis positif sur la plateforme',
    role: source.role === 'admin' ? 'admin' : 'buyer',
    category: FEEDBACK_CATEGORIES.has(source.category) ? source.category : 'general',
    createdAt: validIsoDate(source.createdAt, new Date().toISOString()),
  };
}

// ==================== ACCÈS BASE (app_records, app_vehicles) ====================

export async function readRecord(db: Env['DB'], collection: string, id: string): Promise<Row | null> {
  const row = await db
    .prepare('SELECT data FROM app_records WHERE collection = ? AND id = ?')
    .bind(collection, id)
    .first<{ data: string }>();
  if (!row) return null;
  try {
    return JSON.parse(row.data) as Row;
  } catch {
    return null;
  }
}

export async function listRecords(db: Env['DB'], collection: string): Promise<Row[]> {
  const { results } = await db
    .prepare('SELECT data FROM app_records WHERE collection = ? ORDER BY position')
    .bind(collection)
    .all<{ data: string }>();
  return results
    .map((row) => {
      try {
        return JSON.parse(row.data) as Row;
      } catch {
        return null;
      }
    })
    .filter((row): row is Row => row !== null);
}

export async function writeRecord(db: Env['DB'], collection: string, id: string, data: Row): Promise<void> {
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO app_records (collection, id, position, data, updated_at)
       VALUES (?1, ?2, COALESCE((SELECT position FROM app_records WHERE collection = ?1 AND id = ?2),
         COALESCE((SELECT MAX(position) + 1 FROM app_records WHERE collection = ?1), 0)), ?3, ?4)
       ON CONFLICT (collection, id) DO UPDATE SET
         data = excluded.data,
         updated_at = excluded.updated_at`
    )
    .bind(collection, id, JSON.stringify(data), now)
    .run();
}

export async function deleteRecord(db: Env['DB'], collection: string, id: string): Promise<void> {
  await db.prepare('DELETE FROM app_records WHERE collection = ? AND id = ?').bind(collection, id).run();
}

/** Enregistre une ligne `clientState` avec sa date de mise à jour, comme Express. */
async function saveClientState(db: Env['DB'], record: Row): Promise<Row> {
  const saved: Row = { ...record, updatedAt: new Date().toISOString() };
  await writeRecord(db, 'clientState', saved.id, saved);
  return saved;
}

async function listClientState(db: Env['DB']): Promise<Row[]> {
  return listRecords(db, 'clientState');
}

async function listVehicles(db: Env['DB']): Promise<Row[]> {
  const { results } = await db.prepare('SELECT data FROM app_vehicles ORDER BY position').all<{ data: string }>();
  return results.map((row) => JSON.parse(row.data) as Row);
}

interface ClientOwner {
  ownerId: string;
  userId: string | null;
  deviceId: string | null;
}

/** Propriétaire : le compte connecté, sinon l'identifiant d'appareil. */
export async function resolveClientOwner(
  request: Request,
  env: Env,
  url: URL,
  body?: Row
): Promise<ClientOwner | null> {
  const user = await getAccountUser(request, env);
  const queryDevice = url.searchParams.get('deviceId') ?? undefined;
  const deviceId =
    sanitizeDeviceId(request.headers.get('x-device-id')) ||
    sanitizeDeviceId(body?.deviceId) ||
    sanitizeDeviceId(queryDevice);
  if (user) return { ownerId: `user:${user.id}`, userId: user.id, deviceId: deviceId || null };
  if (deviceId) return { ownerId: `device:${deviceId}`, userId: null, deviceId };
  return null;
}

/** Lit le corps JSON, renvoie le corps ou une réponse d'erreur prête à renvoyer. */
async function jsonBody(request: Request, maxBytes: number): Promise<Row | Response> {
  const parsed = await readJsonBody(request, maxBytes);
  if (parsed.ok === false) return jsonBodyError(parsed.reason);
  return parsed.body as Row;
}

// ==================== ROUTES ====================

const OWNER_REQUIRED = { error: "Session ou identifiant d'appareil requis." };

/** Renvoie null si la route ne correspond à aucune route de ce module. */
export async function handleClientRoute(request: Request, env: Env, url: URL): Promise<Response | null> {
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const method = request.method;
  const db = env.DB;

  // ---- État de l'envoi d'e-mails ----
  if (method === 'GET' && path === '/api/account/mail-status') {
    const status = getMailStatus(env);
    return json({ configured: status.configured, issue: status.issue });
  }

  // ---- Appareils ----
  if (path === '/api/devices') {
    if (method === 'GET') {
      const denied = await requireAdmin(request, env);
      if (denied) return denied;
      const devices = (await listClientState(db))
        .filter((record) => String(record.id || '').startsWith('device:'))
        .sort((a, b) => String(b.lastSeenAt || '').localeCompare(String(a.lastSeenAt || '')));
      return json(devices);
    }
    if (method === 'POST') {
      const body = await jsonBody(request, SMALL_BODY);
      if (body instanceof Response) return body;
      const deviceId =
        sanitizeDeviceId(request.headers.get('x-device-id')) || sanitizeDeviceId(body.deviceId);
      if (!deviceId) return json({ error: "Identifiant d'appareil invalide." }, 400);
      const user = await getAccountUser(request, env);
      const key = `device:${deviceId}`;
      const existing = await readRecord(db, 'clientState', key);
      const now = new Date().toISOString();
      await saveClientState(db, {
        ...(existing || {}),
        id: key,
        deviceId,
        firstSeenAt: existing?.firstSeenAt || now,
        lastSeenAt: now,
        userId: user?.id || existing?.userId || null,
        userAgent: cleanString(request.headers.get('user-agent'), 300),
      });
      return json({ ok: true, deviceId });
    }
  }

  // ---- Préférences client ----
  if (path === '/api/client/preferences') {
    if (method === 'GET') {
      const owner = await resolveClientOwner(request, env, url);
      if (!owner) return json(OWNER_REQUIRED, 400);
      const record = await readRecord(db, 'clientState', `pref:${owner.ownerId}`);
      return json(
        {
          language: record?.language ?? null,
          recentSearches: Array.isArray(record?.recentSearches) ? record.recentSearches : [],
          updatedAt: record?.updatedAt ?? null,
        },
        200,
        { 'Cache-Control': 'no-store' }
      );
    }
    if (method === 'PUT') {
      const body = await jsonBody(request, SMALL_BODY);
      if (body instanceof Response) return body;
      const owner = await resolveClientOwner(request, env, url, body);
      if (!owner) return json(OWNER_REQUIRED, 400);
      const key = `pref:${owner.ownerId}`;
      const existing = await readRecord(db, 'clientState', key);
      const next: Row = { ...(existing || {}), id: key, ownerId: owner.ownerId };
      let changed = false;
      if ('language' in body) {
        if (typeof body.language === 'string' && SUPPORTED_LANGS.has(body.language)) {
          next.language = body.language;
          changed = true;
        } else if (body.language === null) {
          delete next.language;
          changed = true;
        }
      }
      if ('recentSearches' in body) {
        if (!Array.isArray(body.recentSearches)) {
          return json({ error: 'recentSearches doit être un tableau.' }, 400);
        }
        next.recentSearches = sanitizeRecentSearches(body.recentSearches);
        changed = true;
      }
      if (!changed) return json({ error: 'Aucune préférence valide fournie.' }, 400);
      const saved = await saveClientState(db, next);
      return json({
        language: saved.language ?? null,
        recentSearches: Array.isArray(saved.recentSearches) ? saved.recentSearches : [],
        updatedAt: saved.updatedAt,
      });
    }
  }

  // ---- Suivi comportemental ----
  if (path === '/api/client/behavior') {
    if (method === 'GET') {
      const owner = await resolveClientOwner(request, env, url);
      if (!owner) return json(OWNER_REQUIRED, 400);
      const record = await readRecord(db, 'clientState', `behavior:${owner.ownerId}`);
      return json(
        { state: sanitizeBehaviorState(record), updatedAt: record?.updatedAt ?? null },
        200,
        { 'Cache-Control': 'no-store' }
      );
    }
    if (method === 'PUT') {
      const body = await jsonBody(request, SMALL_BODY);
      if (body instanceof Response) return body;
      const owner = await resolveClientOwner(request, env, url, body);
      if (!owner) return json(OWNER_REQUIRED, 400);
      const state = sanitizeBehaviorState(body);
      const saved = await saveClientState(db, {
        id: `behavior:${owner.ownerId}`,
        ownerId: owner.ownerId,
        ...state,
      });
      return json({ ok: true, state, updatedAt: saved.updatedAt });
    }
  }

  // ---- Baisses de prix des favoris ----
  if (path === '/api/client/favorite-price-drops') {
    if (method === 'GET') {
      const owner = await resolveClientOwner(request, env, url);
      if (!owner) return json(OWNER_REQUIRED, 400);
      const record = await readRecord(db, 'clientState', `priceDrops:${owner.ownerId}`);
      return json(
        { ...sanitizePriceDropState(record), updatedAt: record?.updatedAt ?? null },
        200,
        { 'Cache-Control': 'no-store' }
      );
    }
    if (method === 'PUT') {
      const body = await jsonBody(request, SMALL_BODY);
      if (body instanceof Response) return body;
      const owner = await resolveClientOwner(request, env, url, body);
      if (!owner) return json(OWNER_REQUIRED, 400);
      const state = sanitizePriceDropState(body);
      const saved = await saveClientState(db, {
        id: `priceDrops:${owner.ownerId}`,
        ownerId: owner.ownerId,
        ...state,
      });
      return json({ ok: true, ...state, updatedAt: saved.updatedAt });
    }
  }

  // ---- Parcours 4x : inscription ----
  if (path === '/api/4x/active-user') {
    if (method === 'GET') {
      const owner = await resolveClientOwner(request, env, url);
      if (!owner) return json(OWNER_REQUIRED, 400);
      const record = await readRecord(db, 'clientState', `active4x:${owner.ownerId}`);
      return json(
        {
          user: record
            ? {
                name: record.name || '',
                email: record.email || '',
                phone: record.phone || '',
                address: record.address || '',
              }
            : null,
        },
        200,
        { 'Cache-Control': 'no-store' }
      );
    }
    if (method === 'PUT') {
      const body = await jsonBody(request, SMALL_BODY);
      if (body instanceof Response) return body;
      const owner = await resolveClientOwner(request, env, url, body);
      if (!owner) return json(OWNER_REQUIRED, 400);
      const user = {
        name: cleanString(body.name, 160),
        email: cleanString(body.email, 200),
        phone: cleanString(body.phone, 60),
        address: cleanString(body.address, 300),
      };
      if (!user.name || !user.email || !user.phone || !user.address) {
        return json({ error: "Champs d'inscription incomplets." }, 400);
      }
      await saveClientState(db, { id: `active4x:${owner.ownerId}`, ownerId: owner.ownerId, ...user });
      return json({ ok: true, user });
    }
  }

  // ---- Parcours 4x : coordonnées bancaires (admin) ----
  if (path === '/api/4x/bank-details') {
    if (method === 'GET') {
      const denied = await requireAdmin(request, env);
      if (denied) return denied;
      const record = await readRecord(db, 'clientState', 'bankDetails:admin');
      return json({ bankDetails: record ? sanitizeBankDetailsPayload(record) : null }, 200, {
        'Cache-Control': 'no-store',
      });
    }
    if (method === 'PUT') {
      const denied = await requireAdmin(request, env);
      if (denied) return denied;
      const body = await jsonBody(request, SMALL_BODY);
      if (body instanceof Response) return body;
      const bankDetails = sanitizeBankDetailsPayload(body);
      await saveClientState(db, { id: 'bankDetails:admin', ...bankDetails });
      return json({ ok: true, bankDetails });
    }
  }

  // ---- Parcours 4x : commandes ----
  if (path === '/api/4x/orders') {
    if (method === 'GET') {
      const denied = await requireAdmin(request, env);
      if (denied) return denied;
      const orders = (await listClientState(db))
        .filter((record) => String(record.id || '').startsWith('order4x:'))
        .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
        .map((record) => {
          const { orderId, ...rest } = record;
          return { ...rest, id: orderId || String(record.id).replace(/^order4x:/, '') };
        });
      return json(orders, 200, { 'Cache-Control': 'no-store' });
    }
    if (method === 'POST') {
      const body = await jsonBody(request, LARGE_BODY);
      if (body instanceof Response) return body;
      const order = sanitizeOrder4x(body);
      if (!order.vehicleId && !order.vehicleTitle) {
        return json({ error: 'Commande 4x incomplète.' }, 400);
      }
      await saveClientState(db, { ...order, id: `order4x:${order.id}`, orderId: order.id });
      return json(order, 201);
    }
  }

  const orderMatch = path.match(/^\/api\/4x\/orders\/([^/]+)$/);
  if (method === 'PATCH' && orderMatch) {
    const denied = await requireAdmin(request, env);
    if (denied) return denied;
    const orderId = cleanString(decodeURIComponent(orderMatch[1]), 80);
    const key = `order4x:${orderId}`;
    const existing = await readRecord(db, 'clientState', key);
    if (!existing) return json({ error: 'Commande 4x introuvable.' }, 404);
    const body = await jsonBody(request, SMALL_BODY);
    if (body instanceof Response) return body;
    const next: Row = { ...existing };
    if (ORDER_4X_STATUSES.has(body.status)) {
      next.status = body.status;
      const tranches = Array.isArray(next.tranches) ? [...next.tranches] : [];
      if (body.status === 'deposit_validated' || body.status === 'completed') {
        if (tranches[0]) tranches[0] = { ...tranches[0], status: 'paid' };
      }
      if (body.status === 'completed') {
        for (let i = 0; i < tranches.length; i += 1) tranches[i] = { ...tranches[i], status: 'paid' };
      }
      next.tranches = tranches;
    }
    for (const flag of ['isDocumentsValidated', 'isContractGenerated', 'isContractSent']) {
      if (typeof body[flag] === 'boolean') next[flag] = body[flag];
    }
    if (typeof body.contractPdfUrl === 'string') next.contractPdfUrl = cleanString(body.contractPdfUrl, 500);
    const saved = await saveClientState(db, { ...next, id: key, orderId });
    const response: Row = { ...saved };
    delete response.updatedAt;
    response.id = orderId;
    return json(response);
  }

  // ---- Réservations ----
  if (path === '/api/reservations') {
    if (method === 'GET') {
      const denied = await requireAdmin(request, env);
      if (denied) return denied;
      const reservations = (await listClientState(db))
        .filter((record) => String(record.id || '').startsWith('reservation:'))
        .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
        .map((record) => {
          const { reservationId, ...rest } = record;
          return { ...rest, id: reservationId || String(record.id).replace(/^reservation:/, '') };
        });
      return json(reservations, 200, { 'Cache-Control': 'no-store' });
    }
    if (method === 'POST') {
      const body = await jsonBody(request, LARGE_BODY);
      if (body instanceof Response) return body;
      const reservation = sanitizeReservation(body);
      if (!reservation.vehicleId || !reservation.buyerName || !reservation.buyerEmail) {
        return json({ error: 'Réservation incomplète.' }, 400);
      }
      await saveClientState(db, {
        ...reservation,
        id: `reservation:${reservation.id}`,
        reservationId: reservation.id,
      });
      return json(reservation, 201);
    }
  }

  const reservationMatch = path.match(/^\/api\/reservations\/([^/]+)$/);
  if (reservationMatch && (method === 'PUT' || method === 'DELETE')) {
    const denied = await requireAdmin(request, env);
    if (denied) return denied;
    const id = cleanString(decodeURIComponent(reservationMatch[1]), 80);
    if (method === 'DELETE') {
      await deleteRecord(db, 'clientState', `reservation:${id}`);
      return json({ success: true });
    }
    const body = await jsonBody(request, LARGE_BODY);
    if (body instanceof Response) return body;
    const reservation = sanitizeReservation(body, id);
    await saveClientState(db, {
      ...reservation,
      id: `reservation:${reservation.id}`,
      reservationId: reservation.id,
    });
    return json(reservation);
  }

  // ---- Avis (feedback) ----
  if (path === '/api/feedback') {
    if (method === 'POST') {
      const body = await jsonBody(request, SMALL_BODY);
      if (body instanceof Response) return body;
      const feedback = sanitizeFeedback(body);
      if (!feedback) return json({ error: 'Note invalide (1 à 5 requis).' }, 400);
      await saveClientState(db, {
        ...feedback,
        id: `feedback:${feedback.id}`,
        feedbackId: feedback.id,
      });
      return json({ ok: true, feedback }, 201);
    }
    if (method === 'GET') {
      const denied = await requireAdmin(request, env);
      if (denied) return denied;
      const feedbacks = (await listClientState(db))
        .filter((record) => String(record.id || '').startsWith('feedback:'))
        .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
        .map((record) => ({
          id: record.feedbackId || String(record.id).replace(/^feedback:/, ''),
          rating: record.rating,
          comment: record.comment,
          role: record.role,
          category: record.category,
          createdAt: record.createdAt,
        }));
      return json(feedbacks, 200, { 'Cache-Control': 'no-store' });
    }
  }

  // ---- Favoris sans compte (ancienne collection) ----
  if (path === '/api/favorites' && method === 'GET') {
    const ids = new Set((await listRecords(db, 'favorites')).map((record) => String(record.id)));
    const list = (await listVehicles(db)).filter((vehicle) => ids.has(vehicle.id));
    return json(list);
  }

  const favoriteMatch = path.match(/^\/api\/favorites\/([^/]+)$/);
  if (favoriteMatch && (method === 'POST' || method === 'DELETE')) {
    const id = decodeURIComponent(favoriteMatch[1]);
    if (method === 'POST') {
      await writeRecord(db, 'favorites', id, { id });
    } else {
      await deleteRecord(db, 'favorites', id);
    }
    const count = (await listRecords(db, 'favorites')).length;
    return json({ success: true, isFavorite: method === 'POST', count });
  }

  // ---- Signalement d'annonce ----
  if (path === '/api/reports' && method === 'POST') {
    const body = await jsonBody(request, SMALL_BODY);
    if (body instanceof Response) return body;
    const report: Row = {
      id: newId('report'),
      vehicleId: body.vehicleId,
      reason: body.reason || 'Contenu suspect ou frauduleux',
      userEmail: body.userEmail,
      timestamp: new Date().toISOString(),
    };
    await writeRecord(db, 'reports', report.id, report);
    return json({ success: true, message: "Signalement transmis à l'équipe de modération" });
  }

  // ---- Newsletter ----
  if (path === '/api/newsletter/subscribe' && method === 'POST') {
    const body = await jsonBody(request, SMALL_BODY);
    if (body instanceof Response) return body;
    const email = body.email;
    if (!email || typeof email !== 'string' || !email.includes('@')) {
      return json({ error: 'Adresse e-mail invalide' }, 400);
    }
    const normalizedEmail = email.trim().toLowerCase();
    const subscribers = await listRecords(db, 'subscribers');
    const existing = subscribers.find((s) => String(s.email || '').toLowerCase() === normalizedEmail);
    const activeCount = () =>
      subscribers.filter((s) => s.status === 'active').length;

    if (existing) {
      if (existing.status === 'unsubscribed') {
        const updated: Row = {
          ...existing,
          status: 'active',
          subscribedAt: new Date().toISOString(),
          ...(body.preferences ? { preferences: body.preferences } : {}),
        };
        await writeRecord(db, 'subscribers', String(existing.id), updated);
        const total = subscribers.filter((s) => String(s.id) !== String(existing.id)).filter((s) => s.status === 'active').length + 1;
        return json({
          success: true,
          message: 'Abonnement réactivé avec succès aux offres promotionnelles GRAUTOMOBILE !',
          alreadySubscribed: false,
          totalSubscribers: total,
        });
      }
      return json({
        success: true,
        message: 'Vous êtes déjà inscrit(e) aux promotions GRAUTOMOBILE !',
        alreadySubscribed: true,
        totalSubscribers: activeCount(),
      });
    }

    const newSubscriber: Row = {
      id: newId('sub'),
      email: normalizedEmail,
      subscribedAt: new Date().toISOString(),
      source: body.source || 'grautomobile_footer',
      preferences: body.preferences || ['promotions', 'ventes_privees', 'alertes_prix'],
      status: 'active',
    };
    await writeRecord(db, 'subscribers', newSubscriber.id, newSubscriber);
    return json(
      {
        success: true,
        message: 'Merci ! Votre inscription aux promotions GRAUTOMOBILE a été enregistrée avec succès.',
        alreadySubscribed: false,
        totalSubscribers: subscribers.filter((s) => s.status === 'active').length + 1,
      },
      201
    );
  }

  // ---- FAQ (écriture, administration) ----
  if (path === '/api/faqs' && method === 'POST') {
    const denied = await requireAdmin(request, env);
    if (denied) return denied;
    const body = await jsonBody(request, SMALL_BODY);
    if (body instanceof Response) return body;
    if (!body.question || !body.answer) {
      return json({ error: 'La question et la réponse sont obligatoires.' }, 400);
    }
    const { results } = await env.DB.prepare('SELECT id, data FROM app_faqs ORDER BY position').all<{
      id: string;
      data: string;
    }>();
    const newFaq: Row = {
      id: newId('faq'),
      question: String(body.question).trim(),
      answer: String(body.answer).trim(),
      category: body.category || 'achat',
      order: results.length + 1,
      status: body.status === 'draft' ? 'draft' : 'published',
      updatedAt: new Date().toISOString(),
    };
    await env.DB.prepare(
      'INSERT INTO app_faqs (id, position, data, updated_at) VALUES (?, ?, ?, ?)'
    )
      .bind(newFaq.id, results.length, JSON.stringify(newFaq), newFaq.updatedAt)
      .run();
    return json(
      { success: true, message: 'Question/Réponse ajoutée avec succès à la FAQ.', faq: newFaq },
      201
    );
  }

  const faqMatch = path.match(/^\/api\/faqs\/([^/]+)$/);
  if (faqMatch && (method === 'PUT' || method === 'DELETE')) {
    const denied = await requireAdmin(request, env);
    if (denied) return denied;
    const id = decodeURIComponent(faqMatch[1]);
    const row = await env.DB.prepare('SELECT data FROM app_faqs WHERE id = ?')
      .bind(id)
      .first<{ data: string }>();
    if (!row) return json({ error: 'Question FAQ non trouvée.' }, 404);
    if (method === 'DELETE') {
      await env.DB.prepare('DELETE FROM app_faqs WHERE id = ?').bind(id).run();
      return json({ success: true, message: 'Question supprimée de la FAQ.' });
    }
    const body = await jsonBody(request, SMALL_BODY);
    if (body instanceof Response) return body;
    const existing = JSON.parse(row.data) as Row;
    const faq: Row = {
      ...existing,
      question: body.question !== undefined ? String(body.question).trim() : existing.question,
      answer: body.answer !== undefined ? String(body.answer).trim() : existing.answer,
      category: body.category !== undefined ? body.category : existing.category,
      order: body.order !== undefined ? Number(body.order) : existing.order,
      status: body.status !== undefined ? body.status : existing.status,
      updatedAt: new Date().toISOString(),
    };
    await env.DB.prepare('UPDATE app_faqs SET data = ?, updated_at = ? WHERE id = ?')
      .bind(JSON.stringify(faq), faq.updatedAt, id)
      .run();
    return json({ success: true, message: 'FAQ mise à jour avec succès.', faq });
  }

  // ---- Catégories ----
  if (path === '/api/categories') {
    if (method === 'GET') {
      const categories = await listRecords(db, 'categories');
      const vehicles = await listVehicles(db);
      const withCount = categories.map((cat) => ({
        ...cat,
        count:
          vehicles.filter((v) => String(v.category).toLowerCase() === String(cat.name).toLowerCase()).length || 120,
      }));
      return json({ count: withCount.length, categories: withCount });
    }
    if (method === 'POST') {
      const denied = await requireAdmin(request, env);
      if (denied) return denied;
      const body = await jsonBody(request, SMALL_BODY);
      if (body instanceof Response) return body;
      if (!body.name || !body.bgImg) {
        return json({ error: "Le nom et l'image de la catégorie sont obligatoires." }, 400);
      }
      const trimmedName = String(body.name).trim();
      const categories = await listRecords(db, 'categories');
      const existing = categories.find(
        (c) => String(c.name).toLowerCase() === trimmedName.toLowerCase()
      );
      if (existing) {
        const category: Row = {
          ...existing,
          bgImg: String(body.bgImg).trim(),
          icon: body.icon || existing.icon,
          description: body.description !== undefined ? body.description : existing.description,
        };
        await writeRecord(db, 'categories', String(existing.id), category);
        return json({
          success: true,
          message: 'Catégorie mise à jour avec la nouvelle image.',
          category,
        });
      }
      const category: Row = {
        id: newId('cat'),
        name: trimmedName,
        icon: body.icon || '🚗',
        bgImg: String(body.bgImg).trim(),
        description: body.description || '',
      };
      await writeRecord(db, 'categories', category.id, category);
      return json({ success: true, message: 'Nouvelle catégorie créée avec succès.', category }, 201);
    }
  }

  const categoryMatch = path.match(/^\/api\/categories\/([^/]+)$/);
  if (categoryMatch && (method === 'PUT' || method === 'DELETE')) {
    const denied = await requireAdmin(request, env);
    if (denied) return denied;
    const id = decodeURIComponent(categoryMatch[1]);
    const existing = await readRecord(db, 'categories', id);
    if (!existing) return json({ error: 'Catégorie non trouvée.' }, 404);
    if (method === 'DELETE') {
      await deleteRecord(db, 'categories', id);
      return json({ success: true, message: 'Catégorie supprimée.' });
    }
    const body = await jsonBody(request, SMALL_BODY);
    if (body instanceof Response) return body;
    const category: Row = {
      ...existing,
      name: body.name !== undefined ? String(body.name).trim() : existing.name,
      bgImg: body.bgImg !== undefined ? String(body.bgImg).trim() : existing.bgImg,
      icon: body.icon !== undefined ? body.icon : existing.icon,
      description: body.description !== undefined ? body.description : existing.description,
    };
    await writeRecord(db, 'categories', id, category);
    return json({ success: true, message: 'Catégorie mise à jour avec succès.', category });
  }

  // ---- Statistiques ----
  if (path === '/api/stats/seller' && method === 'GET') {
    const denied = await requireAdmin(request, env);
    if (denied) return denied;
    const vehicles = await listVehicles(db);
    const totalViews = vehicles.reduce((acc, v) => acc + (Number(v.viewsCount) || 0), 0);
    return json({
      totalListings: vehicles.length,
      activeListings: vehicles.filter((v) => v.status === 'active').length,
      soldListings: 3,
      totalViews,
      totalLeads: 28,
      revenueEstimated: 245000,
      monthlyViewsData: [
        { month: 'Jan', views: 820, inquiries: 12 },
        { month: 'Fév', views: 1100, inquiries: 19 },
        { month: 'Mar', views: 1450, inquiries: 24 },
        { month: 'Avr', views: 2100, inquiries: 35 },
        { month: 'Mai', views: 2900, inquiries: 48 },
        { month: 'Juin', views: 3800, inquiries: 62 },
        { month: 'Juil', views: totalViews, inquiries: 84 },
      ],
      categoryDistribution: [
        { name: 'Coupé', value: 35 },
        { name: 'SUV', value: 30 },
        { name: 'Berline', value: 20 },
        { name: 'Électrique', value: 15 },
      ],
    });
  }

  if (path === '/api/stats/admin' && method === 'GET') {
    const denied = await requireAdmin(request, env);
    if (denied) return denied;
    const vehicles = await listVehicles(db);
    const reports = await listRecords(db, 'reports');
    return json({
      totalUsers: 1480,
      activeSellers: 184,
      totalVehicles: vehicles.length,
      pendingVehicles: 2,
      totalSalesVolume: 1850000,
      reportedListings: reports.length,
      recentActivity: [
        { id: 'act-1', user: 'Auto Prestige Paris', action: 'Nouvelle annonce : Porsche 911', time: 'Il y a 10 min' },
        { id: 'act-2', user: 'Alexandre D.', action: 'Offre acceptée sur Tesla Model S', time: 'Il y a 1 heure' },
        { id: 'act-3', user: 'Bavaria Motors', action: 'Validation compte Vendeur Pro', time: 'Il y a 3 heures' },
      ],
    });
  }

  return null;
}
