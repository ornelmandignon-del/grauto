/**
 * Administration et annonces, portées depuis le serveur Express sur PostgreSQL.
 *
 * Routes :
 *   GET    /api/vehicles/:id/history
 *   POST   /api/vehicles/images
 *   POST   /api/vehicles
 *   PUT    /api/vehicles/:id
 *   POST   /api/vehicles/:id/simulate-price-drop
 *   DELETE /api/vehicles/:id
 *   GET    /api/admin/chat-reports
 *   GET    /api/admin/chat-reports/:id
 *   PATCH  /api/admin/chat-reports/:id
 */
import { Buffer } from 'node:buffer';
import { getAccountUser, requireAdmin } from './auth';
import { listRecords, readRecord, resolveClientOwner, writeRecord } from './client';
import { json, jsonBodyError, readJsonBody } from './http';
import { triggerPriceDropAlerts, triggerSavedSearchAlerts } from './social';
import type { Env } from './index';

type Row = Record<string, any>;

const MEDIA_URL_PREFIX = '/api/media/';
const MAX_MEDIA_BYTES = 6 * 1024 * 1024;
const DATA_URL_PATTERN = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/;
const SMALL_BODY = 64 * 1024;
const LARGE_BODY = 512 * 1024;
const IMAGE_BODY = 9 * 1024 * 1024;

function newId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

function optionalNumber(value: unknown): number | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

/** Vendeur affiché : le compte qui publie, ou la plateforme sans session. */
function sellerProfileFor(
  user: { id: string; name?: string | null; email: string; image?: string | null; createdAt?: Date | string } | null
): Row {
  const name = user?.name?.trim() || user?.email?.split('@')[0] || 'GRAUTOMOBILE';
  const memberSince = user?.createdAt
    ? String(new Date(user.createdAt).getFullYear())
    : String(new Date().getFullYear());

  return {
    id: user ? `seller-${user.id}` : 'seller-pro-01',
    name,
    type: 'professional',
    companyName: name,
    avatar: user?.image || 'https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=300&q=80',
    rating: 0,
    reviewCount: 0,
    phone: '',
    email: user?.email || 'contact@grautomobile.fr',
    verified: true,
    memberSince,
    location: { city: 'Paris', region: 'Île-de-France' },
    responseTimeMinutes: 15,
  };
}

async function readJson(request: Request, maxBytes: number): Promise<Row | Response> {
  const parsed = await readJsonBody(request, maxBytes);
  if (parsed.ok === false) return jsonBodyError(parsed.reason);
  return parsed.body as Row;
}

async function readVehicle(db: Env['DB'], id: string): Promise<Row | null> {
  const row = await db
    .prepare('SELECT data FROM app_vehicles WHERE id = ?')
    .bind(id)
    .first<{ data: string }>();
  if (!row) return null;
  try {
    return JSON.parse(row.data) as Row;
  } catch {
    return null;
  }
}

async function saveVehicle(db: Env['DB'], vehicle: Row): Promise<void> {
  const now = new Date().toISOString();
  await db
    .prepare('UPDATE app_vehicles SET data = ?, updated_at = ? WHERE id = ?')
    .bind(JSON.stringify(vehicle), now, vehicle.id)
    .run();
}

async function listVehicleImages(db: Env['DB']): Promise<string[]> {
  const { results } = await db.prepare('SELECT data FROM app_vehicles ORDER BY position').all<{ data: string }>();
  const images: string[] = [];
  for (const row of results) {
    try {
      const vehicle = JSON.parse(row.data) as Row;
      for (const url of vehicle.images || []) {
        if (typeof url === 'string' && url.startsWith(MEDIA_URL_PREFIX)) images.push(url);
      }
    } catch {
      /* ligne illisible ignorée */
    }
  }
  return images;
}

/** Supprime les photos d'une annonce supprimée que plus aucune autre n'utilise. */
async function deleteOrphanVehicleMedia(db: Env['DB'], images: string[]): Promise<void> {
  const stillUsed = new Set(await listVehicleImages(db));
  const ids = [...new Set(images)]
    .filter((url) => typeof url === 'string' && url.startsWith(MEDIA_URL_PREFIX) && !stillUsed.has(url))
    .map((url) => url.slice(MEDIA_URL_PREFIX.length))
    .filter(Boolean);
  for (const id of ids) {
    try {
      await db.prepare('DELETE FROM app_media WHERE id = ?').bind(id).run();
    } catch (error) {
      console.error('[Media] Suppression des photos impossible :', error);
    }
  }
}

function historyFor(vehicle: Row): Row {
  const now = new Date();
  const createdDate = new Date(vehicle.createdAt || Date.now() - 30 * 86400000);
  const daysOnMarket = Math.max(1, Math.floor((now.getTime() - createdDate.getTime()) / (1000 * 60 * 60 * 24)));

  const originalP = vehicle.originalPrice || Math.round(vehicle.price * 1.06);
  const currentP = vehicle.price;
  const marketAvg = Math.round(currentP * 1.05);
  const priceDiff = Math.round(((currentP - marketAvg) / marketAvg) * 100);
  const events: Row[] = [];

  events.push({
    id: `ev-pub-${vehicle.id}`,
    date: createdDate.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }),
    timestamp: createdDate.toISOString(),
    type: 'publication',
    title: "Mise en ligne de l'annonce",
    description: `Annonce publiée par ${vehicle.seller?.name ?? ''} au prix de ${originalP.toLocaleString()} €.`,
    price: originalP,
    badge: { text: 'Nouveau', variant: 'blue' },
  });

  if (vehicle.isVerified) {
    const inspDate = new Date(createdDate.getTime() + 2 * 86400000);
    events.push({
      id: `ev-insp-${vehicle.id}`,
      date: inspDate.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }),
      timestamp: inspDate.toISOString(),
      type: 'inspection_verified',
      title: 'Certification 110 points de contrôle',
      description: 'Validation de la conformité administrative, kilométrique et mécanique.',
      badge: { text: '100% Certifié', variant: 'green' },
    });
  }

  if (vehicle.priceHistory && vehicle.priceHistory.length > 0) {
    vehicle.priceHistory.forEach((ph: Row, idx: number) => {
      const prevPrice = idx === 0 ? originalP : vehicle.priceHistory[idx - 1].price;
      if (ph.price !== prevPrice) {
        const drop = prevPrice - ph.price;
        const dropPercent = Math.round((drop / prevPrice) * 100);
        events.push({
          id: `ev-price-${idx}-${vehicle.id}`,
          date: new Date(ph.date).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }),
          timestamp: new Date(ph.date).toISOString(),
          type: drop > 0 ? 'price_drop' : 'price_increase',
          title: drop > 0 ? `Baisse de prix (-${dropPercent}%)` : `Ajustement du prix`,
          description:
            drop > 0 ? `Ajustement à la baisse pour accélérer la vente.` : `Mise à jour du prix du véhicule.`,
          price: ph.price,
          previousPrice: prevPrice,
          badge: drop > 0 ? { text: 'Baisse', variant: 'amber' } : undefined,
        });
      }
    });
  } else if (originalP > currentP) {
    const dropDate = new Date(createdDate.getTime() + Math.min(10, Math.floor(daysOnMarket / 2)) * 86400000);
    events.push({
      id: `ev-drop-auto-${vehicle.id}`,
      date: dropDate.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }),
      timestamp: dropDate.toISOString(),
      type: 'price_drop',
      title: 'Ajustement du prix par le vendeur',
      description: `Prix réduit de ${originalP.toLocaleString()} € à ${currentP.toLocaleString()} €.`,
      price: currentP,
      previousPrice: originalP,
      badge: { text: 'Baisse de prix', variant: 'amber' },
    });
  }

  events.push({
    id: `ev-status-${vehicle.id}`,
    date: 'En ce moment',
    timestamp: new Date().toISOString(),
    type: 'status_change',
    title: `Statut de l'annonce : ${vehicle.status === 'active' ? 'Disponible' : vehicle.status}`,
    description: `Garantie ${vehicle.specs?.warrantyMonths || 6} mois incluse. ${vehicle.viewsCount} vues enregistrées.`,
    badge: { text: 'Actif', variant: 'green' },
  });

  events.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  const prices = [originalP, currentP, ...(vehicle.priceHistory || []).map((p: Row) => p.price)];
  return {
    vehicleId: vehicle.id,
    vehicleTitle: vehicle.title,
    currentPrice: currentP,
    originalPrice: originalP,
    status: vehicle.status,
    marketAveragePrice: marketAvg,
    priceDifferencePercent: priceDiff,
    daysOnMarket,
    demandIndex: daysOnMarket < 15 ? 'Exceptionnelle' : daysOnMarket < 30 ? 'Trés Forte' : 'Elevée',
    highestHistoricalPrice: Math.max(...prices),
    lowestHistoricalPrice: Math.min(...prices),
    totalPriceChanges: events.filter((e) => e.type === 'price_drop' || e.type === 'price_increase').length,
    createdAt: vehicle.createdAt,
    events,
  };
}

/** Renvoie null si la route ne correspond à aucune route de ce module. */
export async function handleAdminRoute(request: Request, env: Env, url: URL): Promise<Response | null> {
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const method = request.method;
  const db = env.DB;

  // ---- Historique d'une annonce ----
  const historyMatch = path.match(/^\/api\/vehicles\/([^/]+)\/history$/);
  if (method === 'GET' && historyMatch) {
    const id = decodeURIComponent(historyMatch[1]);
    let vehicle = await readVehicle(db, id);
    if (!vehicle) {
      const row = await db
        .prepare("SELECT data FROM app_vehicles WHERE data->>'slug' = ? LIMIT 1")
        .bind(id)
        .first<{ data: string }>();
      if (row) {
        try {
          vehicle = JSON.parse(row.data) as Row;
        } catch {
          vehicle = null;
        }
      }
    }
    if (!vehicle) return json({ error: 'Véhicule non trouvé' }, 404);
    return json(historyFor(vehicle));
  }

  // ---- Photos ----
  if (path === '/api/vehicles/images' && method === 'POST') {
    const denied = await requireAdmin(request, env);
    if (denied) return denied;
    const body = await readJson(request, IMAGE_BODY);
    if (body instanceof Response) return body;
    const dataUrl = typeof body.dataUrl === 'string' ? body.dataUrl.trim() : '';
    const match = DATA_URL_PATTERN.exec(dataUrl);
    if (!match) return json({ error: 'Image attendue au format JPEG, PNG ou WebP.' }, 400);
    const mime = match[1];
    const bytes = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
    if (bytes.length === 0) return json({ error: 'Image vide.' }, 400);
    if (bytes.length > MAX_MEDIA_BYTES) {
      return json(
        {
          error: `Image trop lourde : ${(bytes.length / 1024 / 1024).toFixed(1)} Mo (maximum ${
            MAX_MEDIA_BYTES / 1024 / 1024
          } Mo).`,
        },
        413
      );
    }
    try {
      const id = `img-${crypto.randomUUID()}`;
      await db
        .prepare('INSERT INTO app_media (id, mime, byte_size, data) VALUES (?, ?, ?, ?)')
        .bind(id, mime, bytes.length, bytes)
        .run();
      return json({ id, url: `${MEDIA_URL_PREFIX}${id}` }, 201);
    } catch (err) {
      console.error('[Media] Enregistrement impossible :', err);
      return json({ error: "Impossible d'enregistrer la photo." }, 500);
    }
  }

  // ---- Création d'annonce ----
  if (path === '/api/vehicles' && method === 'POST') {
    const denied = await requireAdmin(request, env);
    if (denied) return denied;
    const data = await readJson(request, LARGE_BODY);
    if (data instanceof Response) return data;
    const publisher = await getAccountUser(request, env);
    const now = new Date().toISOString();
    const title = data.title || `${data.specs?.brand} ${data.specs?.model} ${data.specs?.year}`;
    const price = Number(data.price) || 0;
    const newVehicle: Row = {
      id: `veh-${crypto.randomUUID()}`,
      title,
      slug: String(data.title || `${data.specs?.brand}-${data.specs?.model}`)
        .toLowerCase()
        .replace(/\s+/g, '-'),
      price,
      originalPrice: optionalNumber(data.originalPrice),
      negotiable: Boolean(data.negotiable),
      condition: data.condition || 'Occasion',
      category: data.category || 'Berline',
      specs: {
        brand: data.specs?.brand || 'Autre',
        model: data.specs?.model || 'Modèle',
        year: Number(data.specs?.year) || new Date().getFullYear(),
        mileage: Number(data.specs?.mileage) || 0,
        fuel: data.specs?.fuel || 'Essence',
        transmission: data.specs?.transmission || 'Manuelle',
        powerHP: Number(data.specs?.powerHP) || 120,
        engineSize: data.specs?.engineSize || '2.0L',
        color: data.specs?.color || 'Gris',
        doors: Number(data.specs?.doors) || 5,
        seats: Number(data.specs?.seats) || 5,
        vin: data.specs?.vin || `VIN${crypto.randomUUID().replace(/-/g, '').slice(0, 9).toUpperCase()}`,
        warrantyMonths: data.specs?.warrantyMonths !== undefined ? Number(data.specs.warrantyMonths) : 6,
        technicalInspectionDate: data.specs?.technicalInspectionDate || undefined,
        firstRegistrationDate: data.specs?.firstRegistrationDate || undefined,
        co2Emissions: optionalNumber(data.specs?.co2Emissions),
        fuelConsumption: data.specs?.fuelConsumption || undefined,
        previousOwners: optionalNumber(data.specs?.previousOwners),
      },
      description: data.description || "Véhicule en excellent état, carnet d'entretien suivi.",
      features: data.features || ['Climatisation', 'Bluetooth', 'Radar de recul', 'Jantes alu'],
      images:
        data.images && data.images.length > 0
          ? data.images
          : ['https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=1200&q=80'],
      videoUrl: data.videoUrl || '',
      documents: data.documents || [{ title: 'Carte Grise Validée', url: '#', verified: true }],
      seller: sellerProfileFor(publisher),
      location: {
        city: data.location?.city || 'Paris',
        region: data.location?.region || 'Île-de-France',
        country: data.location?.country || 'France',
        zipCode: data.location?.zipCode || undefined,
      },
      isPremium: Boolean(data.isPremium),
      isVerified: data.isVerified !== undefined ? Boolean(data.isVerified) : true,
      isExpertInspected: Boolean(data.isExpertInspected),
      expertInspectionDate: data.expertInspectionDate || undefined,
      certificationBadges: Array.isArray(data.certificationBadges) ? data.certificationBadges : undefined,
      postedByRole: data.postedByRole || 'admin',
      postedByAdmin:
        data.postedByAdmin !== undefined ? Boolean(data.postedByAdmin) : data.postedByRole === 'admin' || !data.postedByRole,
      status: 'active',
      viewsCount: 1,
      favoritesCount: 0,
      createdAt: now,
      updatedAt: now,
      priceHistory: [{ date: now.split('T')[0], price }],
    };
    // Nouvelle annonce en tête de liste : position plus petite que toutes les autres.
    await db
      .prepare(
        `INSERT INTO app_vehicles (id, position, data, updated_at)
         VALUES (?, COALESCE((SELECT MIN(position) FROM app_vehicles), 0) - 1, ?, ?)`
      )
      .bind(newVehicle.id, JSON.stringify(newVehicle), now)
      .run();
    await triggerSavedSearchAlerts(db, env, newVehicle);
    return json(newVehicle, 201);
  }

  // ---- Modification d'annonce ----
  const vehicleMatch = path.match(/^\/api\/vehicles\/([^/]+)$/);
  if (vehicleMatch && method === 'PUT') {
    const denied = await requireAdmin(request, env);
    if (denied) return denied;
    const id = decodeURIComponent(vehicleMatch[1]);
    const oldVehicle = await readVehicle(db, id);
    if (!oldVehicle) return json({ error: 'Véhicule non trouvé' }, 404);
    const body = await readJson(request, LARGE_BODY);
    if (body instanceof Response) return body;
    const oldPrice = oldVehicle.price;
    const newPrice = body.price !== undefined ? Number(body.price) : oldPrice;
    const updated: Row = {
      ...oldVehicle,
      ...body,
      seller: oldVehicle.seller,
      price: newPrice,
      updatedAt: new Date().toISOString(),
    };
    if (newPrice < oldPrice) {
      if (!updated.priceHistory) updated.priceHistory = [];
      updated.priceHistory.push({ date: new Date().toISOString().split('T')[0], price: newPrice });
    }
    await saveVehicle(db, updated);
    if (newPrice < oldPrice) await triggerPriceDropAlerts(db, env, updated, oldPrice, newPrice);
    return json(updated);
  }

  // ---- Simulation de baisse de prix ----
  const simulateMatch = path.match(/^\/api\/vehicles\/([^/]+)\/simulate-price-drop$/);
  if (simulateMatch && method === 'POST') {
    const denied = await requireAdmin(request, env);
    if (denied) return denied;
    const id = decodeURIComponent(simulateMatch[1]);
    const body = await readJson(request, SMALL_BODY);
    if (body instanceof Response) return body;
    const vehicle = await readVehicle(db, id);
    if (!vehicle) return json({ error: 'Véhicule introuvable' }, 404);
    const amount = Number(body.dropAmount) || 5000;
    const oldPrice = vehicle.price;
    const newPrice = Math.max(1000, oldPrice - amount);
    vehicle.originalPrice = oldPrice;
    vehicle.price = newPrice;
    if (!vehicle.priceHistory) vehicle.priceHistory = [];
    vehicle.priceHistory.push({ date: new Date().toISOString().split('T')[0], price: newPrice });

    const owner = await resolveClientOwner(request, env, url, body);
    const alerts = await listRecords(db, 'alerts');
    const existing = alerts.find(
      (a) => a.vehicleId === vehicle.id && a.type === 'vehicle_price_drop' && a.ownerId === owner?.ownerId
    );
    if (!existing && owner) {
      const alert: Row = {
        id: newId('alert-auto'),
        ownerId: owner.ownerId,
        type: 'vehicle_price_drop',
        vehicleId: vehicle.id,
        vehicleTitle: vehicle.title,
        vehicleImage: vehicle.images?.[0],
        currentPrice: oldPrice,
        email: '',
        frequency: 'instant',
        notifyMethod: 'app',
        createdAt: new Date().toISOString(),
        active: true,
      };
      await writeRecord(db, 'alerts', alert.id, alert);
    }
    await saveVehicle(db, vehicle);
    await triggerPriceDropAlerts(db, env, vehicle, oldPrice, newPrice);
    return json({
      success: true,
      message: `Baisse de prix de ${amount.toLocaleString('fr-FR')} € simulée pour ${vehicle.title} !`,
      oldPrice,
      newPrice,
      vehicle,
    });
  }

  // ---- Suppression d'annonce ----
  if (vehicleMatch && method === 'DELETE') {
    const denied = await requireAdmin(request, env);
    if (denied) return denied;
    const id = decodeURIComponent(vehicleMatch[1]);
    const vehicle = await readVehicle(db, id);
    await db.prepare('DELETE FROM app_vehicles WHERE id = ?').bind(id).run();
    if (vehicle) await deleteOrphanVehicleMedia(db, vehicle.images || []);
    return json({ success: true, message: 'Annonce supprimée' });
  }

  // ---- Modération de la messagerie ----
  if (path === '/api/admin/chat-reports' && method === 'GET') {
    const denied = await requireAdmin(request, env);
    if (denied) return denied;
    const reports = (await listRecords(db, 'chatReports')).sort((a, b) =>
      String(b.createdAt).localeCompare(String(a.createdAt))
    );
    return json(reports);
  }

  const chatReportMatch = path.match(/^\/api\/admin\/chat-reports\/([^/]+)$/);
  if (chatReportMatch && (method === 'GET' || method === 'PATCH')) {
    const denied = await requireAdmin(request, env);
    if (denied) return denied;
    const id = decodeURIComponent(chatReportMatch[1]);
    const report = await readRecord(db, 'chatReports', id);
    if (!report) return json({ error: 'Signalement introuvable.' }, 404);

    if (method === 'GET') {
      let conversation: Row | null = null;
      if (report.conversationId) {
        const row = await db
          .prepare('SELECT data FROM app_conversations WHERE id = ?')
          .bind(String(report.conversationId))
          .first<{ data: string }>();
        if (row) {
          try {
            conversation = JSON.parse(row.data) as Row;
          } catch {
            conversation = null;
          }
        }
      }
      let messages: Row[] = [];
      if (conversation) {
        const { results } = await db
          .prepare('SELECT data FROM app_messages WHERE conversation_id = ? ORDER BY position')
          .bind(String(conversation.id))
          .all<{ data: string }>();
        messages = results.map((row) => JSON.parse(row.data) as Row);
      }
      return json({ report, conversation, messages });
    }

    const body = await readJson(request, SMALL_BODY);
    if (body instanceof Response) return body;
    const status = body.status;
    if (status !== 'open' && status !== 'resolved' && status !== 'dismissed') {
      return json({ error: 'Statut de signalement invalide.' }, 400);
    }
    const next: Row = { ...report, status };
    if (status === 'open') {
      delete next.reviewedAt;
      delete next.reviewedBy;
    } else {
      const adminUser = await getAccountUser(request, env);
      next.reviewedAt = new Date().toISOString();
      next.reviewedBy = adminUser?.email || 'admin';
    }
    await writeRecord(db, 'chatReports', String(report.id || id), next);
    return json(next);
  }

  return null;
}
