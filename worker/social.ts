/**
 * Routes de messagerie, d'alertes et de centres d'intérêt, portées depuis le
 * serveur Express (stockage PostgreSQL via Hyperdrive).
 *
 * Alertes : /api/alerts, /api/alerts/:id, /api/alerts/:id/toggle,
 *   /api/alerts/notifications, /api/alerts/unsubscribe
 * Centres d'intérêt : /api/user-interests, /api/user-interests/:userId
 * Messagerie : /api/chat/conversations (liste, création, messages, lecture,
 *   notifications, blocage, signalement)
 *
 * Les e-mails (alertes, résumés, messages, réponse du vendeur) sont envoyés
 * via Resend. Avec MAIL_MODE=dry-run (ou test, noop), aucun appel réseau n'est
 * fait : l'envoi est seulement journalisé et considéré comme réussi.
 */
import {
  renderAlertDigestEmail,
  renderMessageDigestEmail,
  renderNewMessageEmail,
  renderPriceDropAlertEmail,
  renderSavedSearchAlertEmail,
} from '../mailer';
import { getAccountUser } from './auth';
import { deleteRecord, listRecords, readRecord, resolveClientOwner, writeRecord } from './client';
import { createPgDatabase } from './db';
import { json, jsonBodyError, readJsonBody } from './http';
import type { Env } from './index';

type Row = Record<string, any>;

/** Contexte d'exécution du Worker (waitUntil). */
export interface WorkerContext {
  waitUntil(promise: Promise<unknown>): void;
}

const SMALL_BODY = 64 * 1024;
const CHAT_UNAUTHENTICATED = 'Connexion requise pour la messagerie.';
const CHAT_NOT_FOUND = 'Conversation non trouvée.';
const OWNER_REQUIRED = { error: "Session ou identifiant d'appareil requis." };
const CHAT_MESSAGE_RATE_LIMIT = { window: 60, max: 20 };
const CHAT_CONVERSATION_RATE_LIMIT = { window: 600, max: 5 };
const CHAT_REPORT_RATE_LIMIT = { window: 600, max: 5 };

const EMAIL_PATTERN = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

function newId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

async function readBody(request: Request): Promise<Row | Response> {
  const parsed = await readJsonBody(request, SMALL_BODY);
  if (parsed.ok === false) return jsonBodyError(parsed.reason);
  return parsed.body as Row;
}

// ==================== LIMITES DE DÉBIT ====================

const CONSUME_SQL = `
  INSERT INTO app_rate_limits (key, count, reset_at)
  VALUES (?1, 1, ?2)
  ON CONFLICT (key) DO UPDATE SET
    count = CASE WHEN app_rate_limits.reset_at <= ?3 THEN 1 ELSE app_rate_limits.count + 1 END,
    reset_at = CASE WHEN app_rate_limits.reset_at <= ?3 THEN ?2 ELSE app_rate_limits.reset_at END
  RETURNING count, reset_at
`;

/** Répond 429 si la limite est atteinte, sinon null. */
async function chatLimitReached(
  db: Env['DB'],
  key: string,
  rule: { window: number; max: number },
  message: string
): Promise<Response | null> {
  try {
    const now = Date.now();
    const { results } = await db
      .prepare(CONSUME_SQL)
      .bind(key, new Date(now + rule.window * 1000).toISOString(), new Date(now).toISOString())
      .all<{ count: number; reset_at: string }>();
    const row = results[0];
    if (!row) return null;
    if (Number(row.count) <= rule.max) return null;
    const resetAt = Date.parse(String(row.reset_at));
    const seconds = Math.max(1, Math.ceil((resetAt - now) / 1000));
    return json(
      { error: `${message} Réessayez dans ${seconds} s.` },
      429,
      { 'Retry-After': String(Math.ceil(seconds / 60) * 60 || 1) }
    );
  } catch {
    return null;
  }
}

// ==================== ALERTES ====================

function getAlertChannels(alert: Row): { inApp: boolean; email: boolean } {
  const method = alert.notifyMethod === 'email' || alert.notifyMethod === 'app' ? alert.notifyMethod : 'both';
  return { inApp: method !== 'email', email: method !== 'app' };
}

/** Prochaine échéance d'un résumé : quotidien à 18h, hebdomadaire le lundi à 9h. */
function nextDigestDueAt(frequency: 'daily' | 'weekly', from: Date): string {
  const due = new Date(from);
  if (frequency === 'weekly') {
    const addDays = (1 - due.getDay() + 7) % 7;
    due.setDate(due.getDate() + addDays);
    due.setHours(9, 0, 0, 0);
    if (due.getTime() <= from.getTime()) due.setDate(due.getDate() + 7);
  } else {
    due.setHours(18, 0, 0, 0);
    if (due.getTime() <= from.getTime()) due.setDate(due.getDate() + 1);
  }
  return due.toISOString();
}

/** Crée un enregistrement en tête de collection (comme un unshift Express). */
async function writeRecordFirst(db: Env['DB'], collection: string, id: string, data: Row): Promise<void> {
  await db
    .prepare(
      `INSERT INTO app_records (collection, id, position, data, updated_at)
       VALUES (?1, ?2, COALESCE((SELECT MIN(position) - 1 FROM app_records WHERE collection = ?1), 0), ?3, ?4)
       ON CONFLICT (collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`
    )
    .bind(collection, id, JSON.stringify(data), new Date().toISOString())
    .run();
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function unsubscribePageHtml(ok: boolean, message: string, publicAppUrl: string): string {
  const title = ok ? 'Désinscription confirmée' : 'Lien invalide';
  const accent = ok ? '#059669' : '#dc2626';
  return `<!DOCTYPE html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)} — GRAUTOMOBILE</title>
  </head>
  <body style="margin:0;padding:24px;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
    <main style="max-width:520px;margin:40px auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:28px;">
      <p style="margin:0 0 8px;font-size:12px;font-weight:bold;letter-spacing:1px;color:#64748b;">GRAUTOMOBILE</p>
      <h1 style="margin:0 0 12px;font-size:20px;color:${accent};">${escapeHtml(title)}</h1>
      <p style="margin:0 0 20px;font-size:14px;line-height:21px;color:#334155;">${escapeHtml(message)}</p>
      <a href="${escapeHtml(`${publicAppUrl}/#/alertes`)}" style="display:inline-block;background:#0f172a;color:#ffffff;text-decoration:none;font-size:13px;font-weight:bold;padding:11px 18px;border-radius:10px;">Gérer mes alertes</a>
    </main>
  </body>
</html>`;
}

function unsubscribeSecret(env: Env): string {
  return (env.BETTER_AUTH_SECRET || env.ADMIN_TOKEN || '').trim();
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(value: string): Uint8Array | null {
  try {
    const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

async function hmacBase64Url(secret: string, payload: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(payload));
  return bytesToBase64Url(new Uint8Array(signature));
}

/** Retrouve l'alerte désignée par un jeton de désinscription valide. */
async function findAlertFromUnsubscribeToken(db: Env['DB'], env: Env, token: string): Promise<Row | null> {
  const secret = unsubscribeSecret(env);
  if (!secret || !token) return null;
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return null;
  const expected = await hmacBase64Url(secret, payload);
  if (signature.length !== expected.length) return null;
  let diff = 0;
  for (let i = 0; i < signature.length; i++) diff |= signature.charCodeAt(i) ^ expected.charCodeAt(i);
  if (diff !== 0) return null;
  const bytes = base64UrlToBytes(payload);
  if (!bytes) return null;
  const decoded = new TextDecoder().decode(bytes);
  const separator = decoded.indexOf('|');
  if (separator <= 0) return null;
  const alertId = decoded.slice(0, separator);
  const ownerId = decoded.slice(separator + 1);
  const alert = await readRecord(db, 'alerts', alertId);
  if (!alert || alert.ownerId !== ownerId) return null;
  return alert;
}

async function unsubscribeAlert(db: Env['DB'], alert: Row): Promise<void> {
  let changed = false;
  if (alert.active) {
    alert.active = false;
    changed = true;
  }
  if (alert.pendingEmailEvents) {
    delete alert.pendingEmailEvents;
    changed = true;
  }
  if (alert.emailDigestDueAt) {
    delete alert.emailDigestDueAt;
    changed = true;
  }
  if (changed) await writeRecord(db, 'alerts', alert.id, alert);
}

// ==================== E-MAILS D'ALERTE ET DE MESSAGERIE ====================

function isMailDryRun(env: Env): boolean {
  return /^(dry-run|dry_run|test|noop)$/i.test((env.MAIL_MODE || '').trim());
}

function publicAppUrl(env: Env): string {
  return (env.BETTER_AUTH_URL || 'http://localhost:8787').replace(/\/+$/, '');
}

function vehiclePublicUrl(env: Env, vehicleId: string): string {
  return `${publicAppUrl(env)}/#/vehicule/${encodeURIComponent(vehicleId)}`;
}

function alertsManagerUrl(env: Env): string {
  return `${publicAppUrl(env)}/#/alertes`;
}

/** Jeton signé, sans état, qui autorise la désinscription d'une seule alerte. */
async function alertUnsubscribeToken(env: Env, alert: Row): Promise<string | null> {
  const secret = unsubscribeSecret(env);
  if (!secret || !alert.ownerId || !alert.id) return null;
  const payload = bytesToBase64Url(new TextEncoder().encode(`${alert.id}|${alert.ownerId}`));
  const signature = await hmacBase64Url(secret, payload);
  return `${payload}.${signature}`;
}

async function alertUnsubscribeUrl(env: Env, alert: Row): Promise<string | undefined> {
  const token = await alertUnsubscribeToken(env, alert);
  if (!token) return undefined;
  return `${publicAppUrl(env)}/api/alerts/unsubscribe?token=${encodeURIComponent(token)}`;
}

async function alertUnsubscribeHeaders(env: Env, alert: Row): Promise<Record<string, string> | undefined> {
  const url = await alertUnsubscribeUrl(env, alert);
  return url ? { 'List-Unsubscribe': `<${url}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } : undefined;
}

/**
 * Envoie un e-mail via Resend, ou le simule en mode dry-run.
 * Renvoie false (sans lever) si le destinataire ou la configuration manque.
 */
async function sendEmail(
  env: Env,
  toRaw: string | undefined,
  email: { subject: string; html: string; text: string },
  headers?: Record<string, string>
): Promise<boolean> {
  const to = (toRaw || '').trim();
  if (!to || !EMAIL_PATTERN.test(to)) {
    console.error(`[Mail] E-mail non envoyé (${email.subject}) : adresse destinataire absente ou invalide.`);
    return false;
  }
  if (isMailDryRun(env)) {
    console.log(`[Mail][dry-run] Envoi simulé : ${email.subject}`);
    return true;
  }
  const apiKey = (env.RESEND_API_KEY || '').trim();
  const mailFrom = (env.MAIL_FROM || '').trim();
  if (!apiKey || !mailFrom) {
    console.error(`[Mail] E-mail non envoyé (${email.subject}) : RESEND_API_KEY ou MAIL_FROM absent.`);
    return false;
  }
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: mailFrom,
        to: [to],
        subject: email.subject,
        html: email.html,
        text: email.text,
        ...(headers && Object.keys(headers).length > 0 ? { headers } : {}),
      }),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      console.error(`[Mail] Envoi refusé (${response.status}) : ${detail.slice(0, 200)}`);
      return false;
    }
    console.log(`[Mail] Envoyé : ${email.subject}`);
    return true;
  } catch (error) {
    console.error('[Mail] Envoi impossible :', error instanceof Error ? error.message : error);
    return false;
  }
}

function formatAlertEuro(value: number): string {
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(value)} €`;
}

/** Ajoute un événement au résumé e-mail en attente au lieu de l'envoyer tout de suite. */
function queueAlertEmailEvent(alert: Row, event: Row, now: Date): void {
  const pending: Row[] = Array.isArray(alert.pendingEmailEvents) ? alert.pendingEmailEvents : [];
  const index = pending.findIndex((item) => item.vehicleId === event.vehicleId);
  if (index === -1) pending.push(event);
  else pending[index] = event;
  alert.pendingEmailEvents = pending;
  if (!alert.emailDigestDueAt && (alert.frequency === 'daily' || alert.frequency === 'weekly')) {
    alert.emailDigestDueAt = nextDigestDueAt(alert.frequency, now);
  }
}

/** Envoie les résumés d'alertes arrivés à échéance (quotidien 18h, hebdomadaire lundi 9h). */
export async function flushDueAlertDigests(db: Env['DB'], env: Env, now: Date = new Date()): Promise<void> {
  const alerts = await listRecords(db, 'alerts');
  for (const alert of alerts) {
    const pending = alert.pendingEmailEvents;
    if (!Array.isArray(pending) || pending.length === 0) continue;
    if (!alert.active || !alert.ownerId) continue;

    const channels = getAlertChannels(alert);
    if (!channels.email) {
      delete alert.pendingEmailEvents;
      delete alert.emailDigestDueAt;
      await writeRecord(db, 'alerts', alert.id, alert);
      continue;
    }

    const frequency = alert.frequency === 'weekly' ? 'weekly' : alert.frequency === 'daily' ? 'daily' : 'instant';
    const dueAt = frequency === 'instant' ? 0 : alert.emailDigestDueAt ? Date.parse(alert.emailDigestDueAt) : 0;
    if (!Number.isFinite(dueAt) || dueAt > now.getTime()) continue;

    const items = pending.map((event: Row) => {
      if (event.type === 'new_search_match') {
        return {
          title: event.vehicleTitle,
          detail: `Nouveau véhicule correspondant à « ${event.searchTitle || 'Recherche enregistrée'} » : ${formatAlertEuro(event.newPrice ?? 0)}.`,
          url: event.vehicleUrl,
        };
      }
      const oldPrice = event.oldPrice ?? 0;
      const newPrice = event.newPrice ?? 0;
      const drop = Math.max(0, oldPrice - newPrice);
      return {
        title: event.vehicleTitle,
        detail:
          `Prix passé de ${formatAlertEuro(oldPrice)} à ${formatAlertEuro(newPrice)} (-${formatAlertEuro(drop)})` +
          (event.targetPrice ? ` ; seuil cible ${formatAlertEuro(event.targetPrice)} atteint.` : '.'),
        url: event.vehicleUrl,
      };
    });

    const email = renderAlertDigestEmail({
      frequency: frequency === 'weekly' ? 'weekly' : 'daily',
      items,
      appUrl: `${publicAppUrl(env)}/#/`,
      alertsUrl: alertsManagerUrl(env),
      unsubscribeUrl: await alertUnsubscribeUrl(env, alert),
    });
    const sent = await sendEmail(env, alert.email, email, await alertUnsubscribeHeaders(env, alert));
    if (sent) {
      delete alert.pendingEmailEvents;
      delete alert.emailDigestDueAt;
      alert.lastTriggeredAt = now.toISOString();
    } else {
      // Échec d'envoi : on réessaie plus tard sans perdre les événements.
      alert.emailDigestDueAt = new Date(now.getTime() + 15 * 60_000).toISOString();
    }
    await writeRecord(db, 'alerts', alert.id, alert);
  }
}

function messageTextExcerpt(text: string, maxLength = 240): string {
  const clean = (text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLength) return clean;
  return `${clean.slice(0, maxLength - 1)}…`;
}

/** Prévient l'acheteur d'un nouveau message selon le canal et la fréquence choisis. */
async function notifyBuyerOfNewMessage(env: Env, conv: Row, message: Row): Promise<void> {
  const channels = getConversationChannels(conv);
  if (!channels.email) return;
  const appUrl = `${publicAppUrl(env)}/#/`;
  const frequency =
    conv.notifyFrequency === 'weekly' ? 'weekly' : conv.notifyFrequency === 'daily' ? 'daily' : 'instant';

  if (frequency === 'instant') {
    await sendEmail(
      env,
      conv.buyerEmail,
      renderNewMessageEmail({
        senderName: message.senderName,
        vehicleTitle: conv.vehicleTitle,
        messageText: message.text,
        appUrl,
      })
    );
    return;
  }

  const now = new Date();
  const pending: Row[] = Array.isArray(conv.pendingMessageEvents) ? conv.pendingMessageEvents : [];
  const event: Row = {
    messageId: message.id,
    senderName: message.senderName,
    text: messageTextExcerpt(message.text),
    createdAt: message.timestamp,
  };
  const index = pending.findIndex((item) => item.messageId === event.messageId);
  if (index === -1) pending.push(event);
  else pending[index] = event;
  conv.pendingMessageEvents = pending.slice(-50);
  if (!conv.messageDigestDueAt) {
    conv.messageDigestDueAt = nextDigestDueAt(frequency, now);
  }
}

/** Envoie les résumés e-mail des nouveaux messages arrivés à échéance. */
export async function flushDueMessageDigests(db: Env['DB'], env: Env, now: Date = new Date()): Promise<void> {
  const conversations = await listConversations(db);
  for (const conv of conversations) {
    const pending = conv.pendingMessageEvents;
    if (!Array.isArray(pending) || pending.length === 0) continue;

    const channels = getConversationChannels(conv);
    if (!channels.email) {
      delete conv.pendingMessageEvents;
      delete conv.messageDigestDueAt;
      await saveConversation(db, conv);
      continue;
    }

    const frequency =
      conv.notifyFrequency === 'weekly' ? 'weekly' : conv.notifyFrequency === 'daily' ? 'daily' : 'instant';
    const dueAt =
      frequency === 'instant' ? 0 : conv.messageDigestDueAt ? Date.parse(conv.messageDigestDueAt) : 0;
    if (!Number.isFinite(dueAt) || dueAt > now.getTime()) continue;

    const email = renderMessageDigestEmail({
      frequency,
      items: pending.map((event: Row) => ({
        senderName: event.senderName,
        vehicleTitle: conv.vehicleTitle,
        messageText: event.text,
      })),
      appUrl: `${publicAppUrl(env)}/#/`,
    });
    const sent = await sendEmail(env, conv.buyerEmail, email);
    if (sent) {
      delete conv.pendingMessageEvents;
      delete conv.messageDigestDueAt;
    } else {
      // Échec d'envoi : on réessaie plus tard sans perdre les messages.
      conv.messageDigestDueAt = new Date(now.getTime() + 15 * 60_000).toISOString();
    }
    await saveConversation(db, conv);
  }
}

/** Prévient les alertes de baisse de prix (notification dans l'application et/ou e-mail). */
export async function triggerPriceDropAlerts(
  db: Env['DB'],
  env: Env,
  vehicle: Row,
  oldPrice: number,
  newPrice: number
): Promise<void> {
  if (newPrice >= oldPrice) return;
  const priceDrop = oldPrice - newPrice;
  const dropPercent = Math.round((priceDrop / oldPrice) * 100);
  const now = new Date();
  const alerts = await listRecords(db, 'alerts');

  for (const alert of alerts) {
    if (!alert.active || !alert.ownerId || alert.type !== 'vehicle_price_drop' || alert.vehicleId !== vehicle.id) continue;
    if (alert.targetPrice && newPrice > alert.targetPrice) continue;
    const channels = getAlertChannels(alert);

    if (channels.inApp) {
      const notif: Row = {
        id: newId('notif'),
        ownerId: alert.ownerId,
        alertId: alert.id,
        type: 'price_drop',
        title: `🔥 Baisse de prix sur ${vehicle.title}`,
        message: `Le prix a baissé de ${(oldPrice ?? 0).toLocaleString('fr-FR')} € à ${(newPrice ?? 0).toLocaleString('fr-FR')} € (-${(priceDrop ?? 0).toLocaleString('fr-FR')} €, -${dropPercent}%).`,
        vehicleId: vehicle.id,
        vehicleTitle: vehicle.title,
        vehicleImage: vehicle.images?.[0] || 'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=1200&q=80',
        oldPrice,
        newPrice,
        createdAt: now.toISOString(),
        read: false,
      };
      await writeRecordFirst(db, 'alertNotifications', notif.id, notif);
    }

    if (channels.email) {
      if (alert.frequency === 'daily' || alert.frequency === 'weekly') {
        queueAlertEmailEvent(
          alert,
          {
            type: 'price_drop',
            vehicleId: vehicle.id,
            vehicleTitle: vehicle.title,
            vehicleUrl: vehiclePublicUrl(env, vehicle.id),
            oldPrice,
            newPrice,
            targetPrice: alert.targetPrice,
            occurredAt: now.toISOString(),
          },
          now
        );
      } else {
        await sendEmail(
          env,
          alert.email,
          renderPriceDropAlertEmail({
            vehicleTitle: vehicle.title,
            oldPrice,
            newPrice,
            targetPrice: alert.targetPrice,
            vehicleUrl: vehiclePublicUrl(env, vehicle.id),
            alertsUrl: alertsManagerUrl(env),
            unsubscribeUrl: await alertUnsubscribeUrl(env, alert),
          }),
          await alertUnsubscribeHeaders(env, alert)
        );
      }
    }

    alert.lastTriggeredAt = now.toISOString();
    alert.currentPrice = newPrice;
    await writeRecord(db, 'alerts', alert.id, alert);
  }
}

/** Prévient les alertes de recherche enregistrée pour un nouveau véhicule. */
export async function triggerSavedSearchAlerts(db: Env['DB'], env: Env, vehicle: Row): Promise<void> {
  const now = new Date();
  const alerts = await listRecords(db, 'alerts');

  for (const alert of alerts) {
    if (!alert.active || !alert.ownerId || alert.type !== 'saved_search') continue;
    const c = alert.searchCriteria || {};
    const specs = vehicle.specs || {};
    const location = vehicle.location || {};
    const lower = (value: unknown) => String(value ?? '').toLowerCase();

    if (c.brand && c.brand !== 'All' && lower(specs.brand) !== lower(c.brand)) continue;
    if (c.category && c.category !== 'All' && lower(vehicle.category) !== lower(c.category)) continue;
    if (c.fuel && c.fuel !== 'All' && lower(specs.fuel) !== lower(c.fuel)) continue;
    if (c.transmission && c.transmission !== 'All' && lower(specs.transmission) !== lower(c.transmission)) continue;
    if (c.condition && c.condition !== 'All' && lower(vehicle.condition) !== lower(c.condition)) continue;
    if (c.maxPrice && vehicle.price > c.maxPrice) continue;
    if (c.minPrice && vehicle.price < c.minPrice) continue;
    if (c.maxMileage && specs.mileage > c.maxMileage) continue;
    if (c.minYear && specs.year < c.minYear) continue;
    if (c.maxYear && specs.year > c.maxYear) continue;
    if (c.city && c.city !== 'All' && lower(location.city) !== lower(c.city)) continue;
    if (c.searchQuery && String(c.searchQuery).trim()) {
      const q = String(c.searchQuery).trim().toLowerCase();
      const match =
        lower(vehicle.title).includes(q) ||
        lower(specs.brand).includes(q) ||
        lower(specs.model).includes(q) ||
        lower(vehicle.description).includes(q) ||
        lower(location.city).includes(q);
      if (!match) continue;
    }

    const channels = getAlertChannels(alert);

    if (channels.inApp) {
      const notif: Row = {
        id: newId('notif'),
        ownerId: alert.ownerId,
        alertId: alert.id,
        type: 'new_search_match',
        title: `✨ Nouveau véhicule : ${vehicle.title}`,
        message: `Un nouveau véhicule correspondant à votre alerte "${alert.searchTitle || 'Recherche enregistrée'}" est en ligne à ${(vehicle.price ?? 0).toLocaleString('fr-FR')} €.`,
        vehicleId: vehicle.id,
        vehicleTitle: vehicle.title,
        vehicleImage: vehicle.images?.[0] || 'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=1200&q=80',
        newPrice: vehicle.price,
        createdAt: now.toISOString(),
        read: false,
      };
      await writeRecordFirst(db, 'alertNotifications', notif.id, notif);
    }

    if (channels.email) {
      if (alert.frequency === 'daily' || alert.frequency === 'weekly') {
        queueAlertEmailEvent(
          alert,
          {
            type: 'new_search_match',
            vehicleId: vehicle.id,
            vehicleTitle: vehicle.title,
            vehicleUrl: vehiclePublicUrl(env, vehicle.id),
            newPrice: vehicle.price,
            searchTitle: alert.searchTitle || 'Recherche enregistrée',
            occurredAt: now.toISOString(),
          },
          now
        );
      } else {
        await sendEmail(
          env,
          alert.email,
          renderSavedSearchAlertEmail({
            searchTitle: alert.searchTitle || 'Recherche enregistrée',
            vehicleTitle: vehicle.title,
            price: vehicle.price,
            vehicleUrl: vehiclePublicUrl(env, vehicle.id),
            alertsUrl: alertsManagerUrl(env),
            unsubscribeUrl: await alertUnsubscribeUrl(env, alert),
          }),
          await alertUnsubscribeHeaders(env, alert)
        );
      }
    }

    alert.lastTriggeredAt = now.toISOString();
    await writeRecord(db, 'alerts', alert.id, alert);
  }
}

async function handleAlerts(request: Request, env: Env, url: URL): Promise<Response | null> {
  const db = env.DB;
  const method = request.method;
  const path = url.pathname.replace(/\/+$/, '') || '/';

  // Désinscription en un clic (sans session).
  if (path === '/api/alerts/unsubscribe' && (method === 'GET' || method === 'POST')) {
    const token = url.searchParams.get('token') || '';
    const alert = await findAlertFromUnsubscribeToken(db, env, token);
    const publicAppUrl = (env.BETTER_AUTH_URL || 'http://localhost:8787').replace(/\/+$/, '');
    if (method === 'GET') {
      if (!alert) {
        return new Response(
          unsubscribePageHtml(false, "Ce lien de désinscription est invalide ou expiré.", publicAppUrl),
          { status: 400, headers: { 'content-type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } }
        );
      }
      await unsubscribeAlert(db, alert);
      const title = alert.vehicleTitle || alert.searchTitle || 'votre alerte';
      return new Response(
        unsubscribePageHtml(
          true,
          `Vous ne recevrez plus d'e-mails pour l'alerte « ${title} ». Vous pouvez la réactiver à tout moment dans « Alertes Prix ».`,
          publicAppUrl
        ),
        { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } }
      );
    }
    if (!alert) return json({ error: 'Lien de désinscription invalide ou expiré.' }, 400, { 'Cache-Control': 'no-store' });
    await unsubscribeAlert(db, alert);
    return json({ ok: true, message: 'Vous êtes désinscrit de cette alerte.' }, 200, { 'Cache-Control': 'no-store' });
  }

  // Notifications : avant /api/alerts/:id pour les chemins « notifications ».
  if (path === '/api/alerts/notifications' && method === 'GET') {
    const owner = await resolveClientOwner(request, env, url);
    if (!owner) return json(OWNER_REQUIRED, 400);
    const notifications = (await listRecords(db, 'alertNotifications')).filter((n) => n.ownerId === owner.ownerId);
    return json(notifications, 200, { 'Cache-Control': 'no-store' });
  }
  if (path === '/api/alerts/notifications/read-all' && method === 'POST') {
    const owner = await resolveClientOwner(request, env, url);
    if (!owner) return json(OWNER_REQUIRED, 400);
    const notifications = (await listRecords(db, 'alertNotifications')).filter((n) => n.ownerId === owner.ownerId);
    for (const notif of notifications) {
      if (!notif.read) {
        notif.read = true;
        await writeRecord(db, 'alertNotifications', notif.id, notif);
      }
    }
    return json({ success: true });
  }
  const notifReadMatch = path.match(/^\/api\/alerts\/notifications\/([^/]+)\/read$/);
  if (notifReadMatch && method === 'POST') {
    const owner = await resolveClientOwner(request, env, url);
    if (!owner) return json(OWNER_REQUIRED, 400);
    const id = decodeURIComponent(notifReadMatch[1]);
    const notif = await readRecord(db, 'alertNotifications', id);
    if (!notif || notif.ownerId !== owner.ownerId) return json({ error: 'Notification introuvable' }, 404);
    notif.read = true;
    await writeRecord(db, 'alertNotifications', notif.id, notif);
    return json({ success: true, notif });
  }

  // GET /api/alerts - alertes du propriétaire courant.
  if (path === '/api/alerts' && method === 'GET') {
    const owner = await resolveClientOwner(request, env, url);
    if (!owner) return json(OWNER_REQUIRED, 400);
    const alerts = (await listRecords(db, 'alerts')).filter((a) => a.ownerId === owner.ownerId);
    return json(alerts, 200, { 'Cache-Control': 'no-store' });
  }

  // POST /api/alerts - crée ou met à jour une alerte.
  if (path === '/api/alerts' && method === 'POST') {
    const body = await readBody(request);
    if (body instanceof Response) return body;
    const owner = await resolveClientOwner(request, env, url, body);
    if (!owner) return json(OWNER_REQUIRED, 400);
    const user = await getAccountUser(request, env);
    const { type, vehicleId, vehicleTitle, vehicleImage, currentPrice, targetPrice, searchTitle, searchCriteria, email, frequency, notifyMethod } = body;
    if (!type || (type === 'vehicle_price_drop' && !vehicleId) || (type === 'saved_search' && !searchCriteria)) {
      return json({ error: "Champs d'alerte incomplets" }, 400);
    }
    if (type === 'vehicle_price_drop' && vehicleId) {
      const existing = (await listRecords(db, 'alerts')).find(
        (a) => a.type === 'vehicle_price_drop' && a.vehicleId === vehicleId && a.ownerId === owner.ownerId
      );
      if (existing) {
        const nextFrequency = frequency || existing.frequency;
        const nextNotifyMethod = notifyMethod || existing.notifyMethod;
        const updated: Row = {
          ...existing,
          targetPrice: targetPrice ? Number(targetPrice) : undefined,
          email: (typeof email === 'string' && email.trim()) || user?.email || existing.email,
          frequency: nextFrequency,
          notifyMethod: nextNotifyMethod,
          active: true,
        };
        if (getAlertChannels(updated).email && updated.pendingEmailEvents?.length) {
          if (nextFrequency === 'daily' || nextFrequency === 'weekly') {
            if (existing.frequency !== nextFrequency || !updated.emailDigestDueAt) {
              updated.emailDigestDueAt = nextDigestDueAt(nextFrequency, new Date());
            }
          } else {
            delete updated.emailDigestDueAt;
          }
        }
        if (!getAlertChannels(updated).email) {
          delete updated.pendingEmailEvents;
          delete updated.emailDigestDueAt;
        }
        await writeRecord(db, 'alerts', updated.id, updated);
        return json(updated);
      }
    }
    const newAlert: Row = {
      id: newId('alert'),
      ownerId: owner.ownerId,
      type,
      vehicleId,
      vehicleTitle,
      vehicleImage,
      currentPrice: currentPrice ? Number(currentPrice) : undefined,
      targetPrice: targetPrice ? Number(targetPrice) : undefined,
      searchTitle: searchTitle || 'Alerte recherche',
      searchCriteria,
      email: (typeof email === 'string' && email.trim()) || user?.email || '',
      frequency: frequency || 'instant',
      notifyMethod: notifyMethod || 'both',
      createdAt: new Date().toISOString(),
      active: true,
    };
    await writeRecordFirst(db, 'alerts', newAlert.id, newAlert);
    return json(newAlert, 201);
  }

  const toggleMatch = path.match(/^\/api\/alerts\/([^/]+)\/toggle$/);
  if (toggleMatch && method === 'PATCH') {
    const owner = await resolveClientOwner(request, env, url);
    if (!owner) return json(OWNER_REQUIRED, 400);
    const id = decodeURIComponent(toggleMatch[1]);
    const alert = await readRecord(db, 'alerts', id);
    if (!alert || alert.ownerId !== owner.ownerId) return json({ error: 'Alerte introuvable' }, 404);
    alert.active = !alert.active;
    if (!alert.active) {
      delete alert.pendingEmailEvents;
      delete alert.emailDigestDueAt;
    }
    await writeRecord(db, 'alerts', alert.id, alert);
    return json(alert);
  }

  const alertMatch = path.match(/^\/api\/alerts\/([^/]+)$/);
  if (alertMatch && method === 'DELETE') {
    const owner = await resolveClientOwner(request, env, url);
    if (!owner) return json(OWNER_REQUIRED, 400);
    const id = decodeURIComponent(alertMatch[1]);
    const alert = await readRecord(db, 'alerts', id);
    if (!alert || alert.ownerId !== owner.ownerId) return json({ error: 'Alerte introuvable' }, 404);
    await deleteRecord(db, 'alerts', id);
    return json({ success: true, message: 'Alerte supprimée avec succès' });
  }
  if (alertMatch && method === 'PATCH') {
    const body = await readBody(request);
    if (body instanceof Response) return body;
    const owner = await resolveClientOwner(request, env, url, body);
    if (!owner) return json(OWNER_REQUIRED, 400);
    const id = decodeURIComponent(alertMatch[1]);
    const alert = await readRecord(db, 'alerts', id);
    if (!alert || alert.ownerId !== owner.ownerId) return json({ error: 'Alerte introuvable' }, 404);
    const { frequency, notifyMethod } = body;
    const validFrequencies = new Set(['instant', 'daily', 'weekly']);
    const validMethods = new Set(['email', 'app', 'both']);
    if (frequency !== undefined && (typeof frequency !== 'string' || !validFrequencies.has(frequency))) {
      return json({ error: 'Fréquence invalide.' }, 400);
    }
    if (notifyMethod !== undefined && (typeof notifyMethod !== 'string' || !validMethods.has(notifyMethod))) {
      return json({ error: 'Canal de notification invalide.' }, 400);
    }
    if (frequency === undefined && notifyMethod === undefined) {
      return json({ error: 'Aucune modification demandée.' }, 400);
    }
    const previousFrequency = alert.frequency;
    if (typeof frequency === 'string') alert.frequency = frequency;
    if (typeof notifyMethod === 'string') alert.notifyMethod = notifyMethod;
    if (getAlertChannels(alert).email && alert.pendingEmailEvents?.length) {
      if (alert.frequency === 'daily' || alert.frequency === 'weekly') {
        if (previousFrequency !== alert.frequency || !alert.emailDigestDueAt) {
          alert.emailDigestDueAt = nextDigestDueAt(alert.frequency, new Date());
        }
      } else {
        delete alert.emailDigestDueAt;
      }
    }
    if (!getAlertChannels(alert).email) {
      delete alert.pendingEmailEvents;
      delete alert.emailDigestDueAt;
    }
    await writeRecord(db, 'alerts', alert.id, alert);
    return json(alert);
  }

  return null;
}

// ==================== CENTRES D'INTÉRÊT ====================

function sanitizeInterestRecord(raw: Row): Row | null {
  if (!raw || typeof raw !== 'object') return null;
  const userId = String(raw.userId || '').trim();
  if (!/^[a-zA-Z0-9_-]{3,128}$/.test(userId)) return null;

  const clickedVehicleIds: string[] = Array.isArray(raw.clickedVehicleIds)
    ? Array.from(
        new Set<string>(
          raw.clickedVehicleIds
            .filter((id: unknown): id is string => typeof id === 'string' && id.trim().length > 0)
            .map((id: string) => id.trim().slice(0, 64))
        )
      ).slice(0, 50)
    : [];

  const searchPreferences: Row[] = Array.isArray(raw.searchPreferences)
    ? raw.searchPreferences.slice(0, 30).map((s: any) => {
        const entry: Row = { timestamp: Number(s?.timestamp) || Date.now() };
        if (typeof s?.query === 'string' && s.query.trim()) entry.query = s.query.trim().slice(0, 100);
        if (typeof s?.brand === 'string' && s.brand.trim()) entry.brand = s.brand.trim().slice(0, 50);
        if (typeof s?.category === 'string' && s.category.trim()) entry.category = s.category.trim().slice(0, 40);
        if (typeof s?.fuel === 'string' && s.fuel.trim()) entry.fuel = s.fuel.trim().slice(0, 30);
        if (typeof s?.maxPrice === 'number' && Number.isFinite(s.maxPrice) && s.maxPrice > 0) {
          entry.maxPrice = Math.min(Math.round(s.maxPrice), 50000000);
        }
        return entry;
      })
    : [];

  const sanitizeList = (arr: unknown, maxItems: number, maxLen: number): string[] =>
    Array.isArray(arr)
      ? Array.from(
          new Set<string>(
            arr
              .filter((v: unknown): v is string => typeof v === 'string' && v.trim().length > 0)
              .map((v: string) => v.trim().slice(0, maxLen))
          )
        ).slice(0, maxItems)
      : [];

  return {
    userId,
    clickedVehicleIds,
    searchPreferences,
    preferredBrands: sanitizeList(raw.preferredBrands, 30, 50),
    preferredCategories: sanitizeList(raw.preferredCategories, 30, 40),
    preferredFuels: sanitizeList(raw.preferredFuels, 20, 30),
    avgPriceSeen: Math.max(0, Math.min(Number(raw.avgPriceSeen) || 0, 50000000)),
    avgPowerSeen: Math.max(0, Math.min(Number(raw.avgPowerSeen) || 0, 5000)),
    totalInteractions: Math.max(0, Math.min(Math.round(Number(raw.totalInteractions) || 0), 100000)),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt.slice(0, 64) : new Date().toISOString(),
  };
}

function canAccessInterestId(owner: { userId: string | null; deviceId: string | null }, userId: string): boolean {
  if (owner.userId) return userId === owner.userId;
  if (owner.deviceId) return userId === owner.deviceId;
  return false;
}

async function handleUserInterests(request: Request, env: Env, url: URL): Promise<Response | null> {
  const db = env.DB;
  const method = request.method;
  const path = url.pathname.replace(/\/+$/, '') || '/';

  if (path === '/api/user-interests' && method === 'POST') {
    const body = await readBody(request);
    if (body instanceof Response) return body;
    const owner = await resolveClientOwner(request, env, url, body);
    if (!owner) return json(OWNER_REQUIRED, 400);
    const sanitized = sanitizeInterestRecord(body);
    if (!sanitized) return json({ error: 'Identifiant utilisateur ou données user_interests invalides.' }, 400);
    if (!canAccessInterestId(owner, sanitized.userId)) {
      return json({ error: "Vous ne pouvez modifier que vos propres centres d'intérêt." }, 403);
    }
    const existing = await readRecord(db, 'userInterests', sanitized.userId);
    let record = sanitized;
    if (existing) {
      const mergedClicks = Array.from(
        new Set<string>([
          ...sanitized.clickedVehicleIds,
          ...(Array.isArray(existing.clickedVehicleIds) ? existing.clickedVehicleIds : []),
        ])
      ).slice(0, 50);
      const mergedSearches: Row[] = [...sanitized.searchPreferences];
      const seenTs = new Set(mergedSearches.map((s) => s.timestamp));
      for (const s of Array.isArray(existing.searchPreferences) ? existing.searchPreferences : []) {
        if (!seenTs.has(s.timestamp) && mergedSearches.length < 30) {
          mergedSearches.push(s);
          seenTs.add(s.timestamp);
        }
      }
      record = { ...sanitized, clickedVehicleIds: mergedClicks, searchPreferences: mergedSearches };
    }
    await writeRecord(db, 'userInterests', sanitized.userId, record);
    return json({ status: 'ok', record });
  }

  const interestMatch = path.match(/^\/api\/user-interests\/([^/]+)$/);
  if (interestMatch && method === 'GET') {
    const owner = await resolveClientOwner(request, env, url);
    if (!owner) return json(OWNER_REQUIRED, 400);
    const userId = decodeURIComponent(interestMatch[1]).trim();
    if (!/^[a-zA-Z0-9_-]{3,128}$/.test(userId)) return json({ error: 'Identifiant utilisateur invalide.' }, 400);
    if (!canAccessInterestId(owner, userId)) {
      return json({ error: 'Aucun historique trouvé pour cet utilisateur.' }, 404);
    }
    const record = await readRecord(db, 'userInterests', userId);
    if (!record) return json({ error: 'Aucun historique trouvé pour cet utilisateur.' }, 404);
    return json(record, 200, { 'Cache-Control': 'no-store' });
  }

  return null;
}

// ==================== RECOMMANDATIONS COLLABORATIVES ====================

function buildFeatureVector(profile: Row): Record<string, number> {
  const vec: Record<string, number> = {};
  (profile.clickedVehicleIds || []).forEach((id: string, idx: number) => {
    const recencyWeight = Math.max(1.2, 2.6 - idx * 0.12);
    vec[`veh:${id}`] = (vec[`veh:${id}`] || 0) + recencyWeight;
  });
  (profile.preferredBrands || []).forEach((b: string, idx: number) => {
    const key = `brand:${b.toLowerCase()}`;
    vec[key] = (vec[key] || 0) + Math.max(1.0, 2.0 - idx * 0.25);
  });
  (profile.preferredCategories || []).forEach((c: string, idx: number) => {
    const key = `cat:${c.toLowerCase()}`;
    vec[key] = (vec[key] || 0) + Math.max(0.9, 1.8 - idx * 0.25);
  });
  (profile.preferredFuels || []).forEach((f: string, idx: number) => {
    const key = `fuel:${f.toLowerCase()}`;
    vec[key] = (vec[key] || 0) + Math.max(0.7, 1.3 - idx * 0.2);
  });
  (profile.searchPreferences || []).forEach((sp: Row) => {
    if (sp.brand) vec[`brand:${String(sp.brand).toLowerCase()}`] = (vec[`brand:${String(sp.brand).toLowerCase()}`] || 0) + 1.2;
    if (sp.category) vec[`cat:${String(sp.category).toLowerCase()}`] = (vec[`cat:${String(sp.category).toLowerCase()}`] || 0) + 1.1;
    if (sp.fuel) vec[`fuel:${String(sp.fuel).toLowerCase()}`] = (vec[`fuel:${String(sp.fuel).toLowerCase()}`] || 0) + 0.9;
  });
  if (profile.avgPriceSeen > 0) {
    const bucket = profile.avgPriceSeen < 50000 ? 'budget_low' : profile.avgPriceSeen < 105000 ? 'budget_mid' : 'budget_high';
    vec[`price:${bucket}`] = 1.4;
  }
  return vec;
}

function cosineSimilarity(a: Record<string, number>, b: Record<string, number>): number {
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (const k of Object.keys(a)) {
    magA += a[k] * a[k];
    if (b[k]) dot += a[k] * b[k];
  }
  for (const k of Object.keys(b)) {
    magB += b[k] * b[k];
  }
  if (magA === 0 || magB === 0) return 0;
  return dot / (Math.sqrt(magA) * Math.sqrt(magB));
}

function asStringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

async function handleCollaborativeRecommendations(request: Request, env: Env, url: URL): Promise<Response | null> {
  const db = env.DB;
  const path = url.pathname.replace(/\/+$/, '') || '/';
  if (path !== '/api/recommendations/collaborative' || request.method !== 'POST') return null;

  try {
    const body = await readBody(request);
    if (body instanceof Response) return body;
    const owner = await resolveClientOwner(request, env, url, body);
    const ownInterestId = owner ? owner.userId || owner.deviceId : null;
    const { userId, userInterests: clientInterests, limit = 4 } = body || {};
    const requestedLimit = Math.max(1, Math.min(Number(limit) || 4, 12));

    let activeRecord: Row | null = null;
    if (clientInterests) {
      const sanitized = sanitizeInterestRecord({
        ...(typeof clientInterests === 'object' ? clientInterests : {}),
        userId: ownInterestId || clientInterests.userId || userId || 'guest-session',
      });
      if (sanitized) {
        activeRecord = sanitized;
        if (ownInterestId && sanitized.userId === ownInterestId && sanitized.totalInteractions > 0) {
          await writeRecord(db, 'userInterests', sanitized.userId, sanitized);
        }
      }
    } else if (typeof userId === 'string' && ownInterestId && userId === ownInterestId) {
      activeRecord = await readRecord(db, 'userInterests', userId);
    }

    const fallbackProfile: Row = activeRecord || {
      userId: 'guest-session',
      clickedVehicleIds: [],
      searchPreferences: [],
      preferredBrands: [],
      preferredCategories: [],
      preferredFuels: [],
      avgPriceSeen: 0,
      avgPowerSeen: 0,
      totalInteractions: 0,
      updatedAt: new Date().toISOString(),
    };
    const profile: Row = {
      ...fallbackProfile,
      clickedVehicleIds: asStringList(fallbackProfile.clickedVehicleIds),
      searchPreferences: Array.isArray(fallbackProfile.searchPreferences) ? fallbackProfile.searchPreferences : [],
      preferredBrands: asStringList(fallbackProfile.preferredBrands),
      preferredCategories: asStringList(fallbackProfile.preferredCategories),
      preferredFuels: asStringList(fallbackProfile.preferredFuels),
      avgPriceSeen: Number(fallbackProfile.avgPriceSeen) || 0,
      avgPowerSeen: Number(fallbackProfile.avgPowerSeen) || 0,
    };

    const peerEntries = (await listRecords(db, 'userInterests'))
      .filter((p) => p.userId !== profile.userId)
      .map((p) => ({
        ...p,
        clickedVehicleIds: asStringList(p.clickedVehicleIds),
        preferredBrands: asStringList(p.preferredBrands),
        preferredCategories: asStringList(p.preferredCategories),
        preferredFuels: asStringList(p.preferredFuels),
      }));

    const hasHistory =
      profile.clickedVehicleIds.length > 0 ||
      profile.searchPreferences.length > 0 ||
      profile.preferredBrands.length > 0;

    const targetVec = buildFeatureVector(profile);
    const peerSimilarities = peerEntries.map((peer) => {
      const sim = hasHistory ? cosineSimilarity(targetVec, buildFeatureVector(peer)) : 0.35;
      return { peer, similarity: sim };
    });
    peerSimilarities.sort((a, b) => b.similarity - a.similarity);
    const topPeers = peerSimilarities.filter((p) => p.similarity > 0.08);
    const activePeers = topPeers.length > 0 ? topPeers : peerSimilarities.slice(0, 4);

    const vehicleRows = await db.prepare('SELECT data FROM app_vehicles ORDER BY position').all<{ data: string }>();
    const vehicles = vehicleRows.results.map((row) => JSON.parse(row.data) as Row);

    const scoredVehicles = vehicles
      .filter((v) => v.status === 'active')
      .map((vehicle) => {
        const specs = vehicle.specs || {};
        const vBrand = String(specs.brand || '').toLowerCase();
        const vCategory = String(vehicle.category || '').toLowerCase();
        const vFuel = String(specs.fuel || '').toLowerCase();
        let collabRaw = 0;
        let peerMatchCount = 0;

        for (const { peer, similarity } of activePeers) {
          const clickIdx = peer.clickedVehicleIds.indexOf(vehicle.id);
          if (clickIdx !== -1) {
            const rankWeight = Math.max(0.5, 1.0 - clickIdx * 0.12);
            collabRaw += similarity * 35 * rankWeight;
            peerMatchCount++;
          } else {
            const peerLikesBrand = peer.preferredBrands.some((b) => b.toLowerCase() === vBrand);
            const peerLikesCat = peer.preferredCategories.some((c) => c.toLowerCase() === vCategory);
            if (peerLikesBrand && peerLikesCat) {
              collabRaw += similarity * 14;
            } else if (peerLikesBrand || peerLikesCat) {
              collabRaw += similarity * 7;
            }
          }
        }

        const brandMatch = profile.preferredBrands.some((b) => vBrand.includes(b.toLowerCase()));
        const categoryMatch = profile.preferredCategories.some((c) => vCategory === c.toLowerCase());
        const fuelMatch = profile.preferredFuels.some((f) => vFuel === f.toLowerCase());
        const priceMatch =
          profile.avgPriceSeen > 0 && Math.abs(vehicle.price - profile.avgPriceSeen) / profile.avgPriceSeen <= 0.3;
        const powerHP = Number(specs.powerHP) || 0;
        const powerMatch =
          profile.avgPowerSeen > 0 && Math.abs(powerHP - profile.avgPowerSeen) / profile.avgPowerSeen <= 0.25;

        let contentRaw = 0;
        if (brandMatch) contentRaw += 18;
        if (categoryMatch) contentRaw += 16;
        if (fuelMatch) contentRaw += 9;
        if (priceMatch) contentRaw += 12;
        if (powerMatch) contentRaw += 10;

        const alreadyClicked = profile.clickedVehicleIds.includes(vehicle.id);
        const discoveryBonus = hasHistory && !alreadyClicked ? 7 : 0;
        const popularityBonus = Math.min(8, Math.round((vehicle.viewsCount || 0) / 500));
        const totalScore = Math.min(99, Math.max(60, Math.round(48 + collabRaw * 0.72 + contentRaw * 0.65 + discoveryBonus + popularityBonus)));

        let aiRationale = '';
        if (peerMatchCount > 0 && (brandMatch || categoryMatch)) {
          aiRationale = `Recommandé par ${peerMatchCount} profil(s) aux recherches similaires (${specs.brand}, ${vehicle.category}).`;
        } else if (peerMatchCount > 0) {
          aiRationale = `Plébiscité par ${peerMatchCount} acheteur(s) partageant vos centres d'intérêt.`;
        } else if (brandMatch && categoryMatch) {
          aiRationale = `Correspond à votre intérêt marqué pour les ${vehicle.category}s ${specs.brand}.`;
        } else if (priceMatch) {
          aiRationale = `Cohérent avec votre budget moyen consulté et les tendances collaboratives.`;
        } else {
          aiRationale = `Sélection collaborative populaire auprès des utilisateurs au profil proche.`;
        }

        return {
          vehicle,
          matchScore: totalScore,
          aiRationale,
          badgeText: `${totalScore}% Affinité`,
          peerMatchCount,
          collaborativeScore: Math.round(collabRaw),
          contentScore: Math.round(contentRaw),
          matchFactors: {
            brandMatch,
            categoryMatch,
            priceMatch,
            powerMatch,
            fuelMatch,
            peerClicked: peerMatchCount > 0,
          },
        };
      });

    scoredVehicles.sort((a, b) =>
      b.matchScore !== a.matchScore
        ? b.matchScore - a.matchScore
        : (b.vehicle.viewsCount || 0) - (a.vehicle.viewsCount || 0)
    );

    const recommendations = scoredVehicles.slice(0, requestedLimit);
    const primaryPref =
      profile.preferredBrands[0] && profile.preferredCategories[0]
        ? `${profile.preferredBrands[0]} · ${profile.preferredCategories[0]}`
        : profile.preferredBrands[0] || profile.preferredCategories[0] || 'Catalogue Prestige';
    const budgetPref =
      profile.avgPriceSeen > 0 ? `~${profile.avgPriceSeen.toLocaleString('fr-FR')} €` : 'Tous budgets';
    const powerPref = profile.avgPowerSeen > 0 ? `~${profile.avgPowerSeen} ch` : 'Toutes puissances';
    const aiPersonaSummary = hasHistory
      ? `Filtrage collaboratif actif sur ${peerEntries.length + 1} profils · Intérêts détectés : ${primaryPref}`
      : `Recommandations collaboratives basées sur ${peerEntries.length} profils acheteurs actifs`;

    return json({
      recommendations,
      insights: {
        primaryPreference: primaryPref,
        budgetPreference: budgetPref,
        powerPreference: powerPref,
        recommendedCount: recommendations.length,
        aiPersonaSummary,
      },
      algorithm: 'collaborative_filtering',
      totalProfilesAnalyzed: peerEntries.length + 1,
      matchedPeerCount: activePeers.length,
    });
  } catch (err) {
    console.error('Error in collaborative recommendations:', err);
    return json({ error: 'Erreur lors du calcul des recommandations collaboratives.' }, 500);
  }
}

// ==================== MESSAGERIE ====================

interface ChatUser {
  id: string;
  email: string;
  name?: string | null;
  image?: string | null;
}

async function requireChatUser(request: Request, env: Env): Promise<ChatUser | null> {
  const user = await getAccountUser(request, env);
  if (!user) return null;
  return { id: user.id, email: user.email, name: user.name, image: user.image ?? null };
}

function isOwnConversation(conv: Row, user: ChatUser): boolean {
  return conv.buyerId === user.id || conv.buyerEmail?.toLowerCase() === user.email.toLowerCase();
}

function getConversationChannels(conv: Row): { inApp: boolean; email: boolean } {
  const method = conv.notifyMethod === 'email' || conv.notifyMethod === 'app' ? conv.notifyMethod : 'both';
  return { inApp: method !== 'email', email: method !== 'app' };
}

async function listConversations(db: Env['DB']): Promise<Row[]> {
  const { results } = await db.prepare('SELECT data FROM app_conversations ORDER BY position').all<{ data: string }>();
  return results.map((row) => JSON.parse(row.data) as Row);
}

async function readConversation(db: Env['DB'], id: string): Promise<Row | null> {
  const row = await db.prepare('SELECT data FROM app_conversations WHERE id = ?').bind(id).first<{ data: string }>();
  if (!row) return null;
  try {
    return JSON.parse(row.data) as Row;
  } catch {
    return null;
  }
}

async function saveConversation(db: Env['DB'], conv: Row): Promise<void> {
  await db
    .prepare('UPDATE app_conversations SET data = ?, updated_at = ? WHERE id = ?')
    .bind(JSON.stringify(conv), new Date().toISOString(), conv.id)
    .run();
}

async function listMessages(db: Env['DB'], conversationId: string): Promise<Row[]> {
  const { results } = await db
    .prepare('SELECT data FROM app_messages WHERE conversation_id = ? ORDER BY position')
    .bind(conversationId)
    .all<{ data: string }>();
  return results.map((row) => JSON.parse(row.data) as Row);
}

async function addMessage(db: Env['DB'], conversationId: string, message: Row): Promise<void> {
  await db
    .prepare(
      `INSERT INTO app_messages (id, conversation_id, position, data, updated_at)
       VALUES (?1, ?2, COALESCE((SELECT MAX(position) + 1 FROM app_messages WHERE conversation_id = ?2), 0), ?3, ?4)`
    )
    .bind(message.id, conversationId, JSON.stringify(message), new Date().toISOString())
    .run();
}

async function saveMessage(db: Env['DB'], message: Row): Promise<void> {
  await db
    .prepare('UPDATE app_messages SET data = ?, updated_at = ? WHERE id = ?')
    .bind(JSON.stringify(message), new Date().toISOString(), message.id)
    .run();
}

/** Réponse automatique du vendeur simulé, 1,5 s après l'envoi (via waitUntil). */
function scheduleSellerReply(env: Env, conversationId: string, offer: Row | undefined, ctx?: WorkerContext): void {
  const connectionString = env.HYPERDRIVE?.connectionString || '';
  if (!connectionString) return;
  const run = async () => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const db = createPgDatabase(connectionString);
    try {
      const conv = await readConversation(db, conversationId);
      if (!conv || conv.blockedAt) return;
      let replyText = `Merci pour votre message ! Je suis disponible pour répondre à vos questions sur la ${conv.vehicleTitle}.`;
      if (offer && typeof offer.amount === 'number') {
        const amountText = offer.amount.toLocaleString('fr-FR');
        if (offer.amount >= conv.vehiclePrice * 0.92) {
          replyText = `Votre offre de ${amountText} € m'intéresse ! Pouvons-nous convenir d'un rendez-vous pour finaliser la transaction ?`;
        } else {
          replyText = `Merci pour votre proposition de ${amountText} €. C'est un peu en dessous de mes attentes, mais je peux faire un effort à ${Math.round(conv.vehiclePrice * 0.96).toLocaleString('fr-FR')} € !`;
        }
      }
      const replyMsg: Row = {
        id: newId('msg-reply'),
        conversationId: conv.id,
        senderId: conv.sellerId,
        senderName: conv.sellerName,
        senderAvatar: conv.sellerAvatar,
        text: replyText,
        timestamp: new Date().toISOString(),
        read: false,
      };
      await addMessage(db, conv.id, replyMsg);
      conv.lastMessage = replyText;
      conv.lastMessageTimestamp = replyMsg.timestamp;
      conv.unreadCount = Number(conv.unreadCount || 0) + 1;
      await notifyBuyerOfNewMessage(env, conv, replyMsg);
      await saveConversation(db, conv);
    } catch (err) {
      console.error('[Messagerie] Réponse automatique impossible :', err);
    } finally {
      await db.close();
    }
  };
  if (ctx) ctx.waitUntil(run());
  else void run();
}

async function handleChat(request: Request, env: Env, url: URL, ctx?: WorkerContext): Promise<Response | null> {
  const db = env.DB;
  const method = request.method;
  const path = url.pathname.replace(/\/+$/, '') || '/';

  if (!path.startsWith('/api/chat/')) return null;

  const user = await requireChatUser(request, env);
  if (!user) return json({ error: CHAT_UNAUTHENTICATED }, 401);

  try {
    // GET /api/chat/conversations
    if (path === '/api/chat/conversations' && method === 'GET') {
      const owned = (await listConversations(db)).filter((c) => isOwnConversation(c, user));
      return json(owned);
    }

    // POST /api/chat/conversations
    if (path === '/api/chat/conversations' && method === 'POST') {
      const limited = await chatLimitReached(db, `chat-conversation:${user.id}`, CHAT_CONVERSATION_RATE_LIMIT, 'Trop de conversations ouvertes.');
      if (limited) return limited;
      const body = await readBody(request);
      if (body instanceof Response) return body;
      const vehicleId = body.vehicleId;
      const vehicleRow = await db
        .prepare('SELECT data FROM app_vehicles WHERE id = ?')
        .bind(vehicleId)
        .first<{ data: string }>();
      if (!vehicleRow) return json({ error: 'Véhicule introuvable.' }, 404);
      const vehicle = JSON.parse(vehicleRow.data) as Row;
      let conv = (await listConversations(db)).find((c) => c.vehicleId === vehicleId && isOwnConversation(c, user));
      if (!conv) {
        const vehicleImg =
          vehicle.images && vehicle.images.length > 0
            ? vehicle.images[0]
            : 'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=1200&q=80';
        conv = {
          id: newId('conv'),
          vehicleId: vehicle.id,
          vehicleTitle: vehicle.title,
          vehicleImage: vehicleImg,
          vehiclePrice: vehicle.price,
          buyerId: user.id,
          buyerEmail: user.email,
          buyerName: user.name || 'Moi (Acheteur)',
          buyerAvatar: user.image || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80',
          sellerId: vehicle.seller?.id || 'seller-01',
          sellerName: vehicle.seller?.name || 'Vendeur Pro',
          sellerAvatar: vehicle.seller?.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80',
          lastMessage: `Bonjour ! Je suis intéressé par votre ${vehicle.title}`,
          lastMessageTimestamp: new Date().toISOString(),
          unreadCount: 0,
          isOnline: true,
        };
        await db
          .prepare(
            `INSERT INTO app_conversations (id, position, data, updated_at)
             VALUES (?1, COALESCE((SELECT MIN(position) - 1 FROM app_conversations), 0), ?2, ?3)`
          )
          .bind(conv.id, JSON.stringify(conv), new Date().toISOString())
          .run();
        await addMessage(db, conv.id, {
          id: newId('msg'),
          conversationId: conv.id,
          senderId: user.id,
          senderName: conv.buyerName,
          senderAvatar: conv.buyerAvatar,
          text: `Bonjour ! Je suis intéressé par votre ${vehicle.title}. Est-il disponible ?`,
          timestamp: new Date().toISOString(),
          read: true,
        });
      }
      return json(conv);
    }

    const convMatch = path.match(/^\/api\/chat\/conversations\/([^/]+)(?:\/(messages|read|notifications|block|unblock|report))?$/);
    if (!convMatch) return json({ error: 'Route inconnue.' }, 404);
    const convId = decodeURIComponent(convMatch[1]);
    const action = convMatch[2] || '';
    const conv = await readConversation(db, convId);
    if (!conv || !isOwnConversation(conv, user)) return json({ error: CHAT_NOT_FOUND }, 404);

    // GET messages
    if (action === 'messages' && method === 'GET') {
      return json(await listMessages(db, conv.id));
    }

    // POST message
    if (action === 'messages' && method === 'POST') {
      if (conv.blockedAt) {
        return json({ error: 'Vous avez bloqué ce contact. Débloquez-le pour envoyer un message.' }, 403);
      }
      const limited = await chatLimitReached(db, `chat-message:${user.id}`, CHAT_MESSAGE_RATE_LIMIT, 'Trop de messages envoyés.');
      if (limited) return limited;
      const body = await readBody(request);
      if (body instanceof Response) return body;
      const { text, attachments, priceOffer } = body;
      const normalizedOffer =
        typeof priceOffer === 'number'
          ? { amount: priceOffer, status: 'pending' }
          : priceOffer && typeof priceOffer === 'object'
            ? (priceOffer as Row)
            : undefined;
      const timestamp = new Date().toISOString();
      const newMsg: Row = {
        id: newId('msg'),
        conversationId: conv.id,
        senderId: user.id,
        senderName: user.name || conv.buyerName,
        senderAvatar: user.image || conv.buyerAvatar,
        text: text || '',
        timestamp,
        read: true,
        attachments,
        priceOffer: normalizedOffer,
      };
      await addMessage(db, conv.id, newMsg);
      conv.lastMessage = normalizedOffer?.amount
        ? `Offre de prix : ${Number(normalizedOffer.amount).toLocaleString('fr-FR')} €`
        : text || 'Pièce jointe';
      conv.lastMessageTimestamp = timestamp;
      await saveConversation(db, conv);
      scheduleSellerReply(env, conv.id, normalizedOffer, ctx);
      return json(newMsg);
    }

    // POST read
    if (action === 'read' && method === 'POST') {
      conv.unreadCount = 0;
      await saveConversation(db, conv);
      const messages = await listMessages(db, conv.id);
      for (const msg of messages) {
        if (!msg.read) {
          msg.read = true;
          await saveMessage(db, msg);
        }
      }
      return json(conv);
    }

    // PATCH notifications
    if (action === 'notifications' && method === 'PATCH') {
      const body = await readBody(request);
      if (body instanceof Response) return body;
      const { notifyMethod, notifyFrequency } = body;
      const validMethods = new Set(['email', 'app', 'both']);
      const validFrequencies = new Set(['instant', 'daily', 'weekly']);
      if (notifyMethod !== undefined && (typeof notifyMethod !== 'string' || !validMethods.has(notifyMethod))) {
        return json({ error: 'Canal de notification invalide.' }, 400);
      }
      if (notifyFrequency !== undefined && (typeof notifyFrequency !== 'string' || !validFrequencies.has(notifyFrequency))) {
        return json({ error: 'Fréquence de notification invalide.' }, 400);
      }
      if (notifyMethod === undefined && notifyFrequency === undefined) {
        return json({ error: 'Aucune modification demandée.' }, 400);
      }
      const previousFrequency = conv.notifyFrequency || 'instant';
      if (typeof notifyMethod === 'string') conv.notifyMethod = notifyMethod;
      if (typeof notifyFrequency === 'string') conv.notifyFrequency = notifyFrequency;
      const channels = getConversationChannels(conv);
      if (!channels.email) {
        delete conv.pendingMessageEvents;
        delete conv.messageDigestDueAt;
      } else if (conv.pendingMessageEvents?.length) {
        if (conv.notifyFrequency === 'daily' || conv.notifyFrequency === 'weekly') {
          if (previousFrequency !== conv.notifyFrequency || !conv.messageDigestDueAt) {
            conv.messageDigestDueAt = nextDigestDueAt(conv.notifyFrequency, new Date());
          }
        } else {
          delete conv.messageDigestDueAt;
        }
      }
      await saveConversation(db, conv);
      // Passage en fréquence immédiate avec des messages en attente : on les envoie sans attendre le balayage.
      if (channels.email && conv.pendingMessageEvents?.length && conv.notifyFrequency !== 'daily' && conv.notifyFrequency !== 'weekly') {
        await flushDueMessageDigests(db, env);
      }
      return json(conv);
    }

    // POST block
    if (action === 'block' && method === 'POST') {
      if (!conv.blockedAt) {
        conv.blockedAt = new Date().toISOString();
        await saveConversation(db, conv);
      }
      return json(conv);
    }

    // POST unblock
    if (action === 'unblock' && method === 'POST') {
      if (conv.blockedAt) {
        delete conv.blockedAt;
        await saveConversation(db, conv);
      }
      return json(conv);
    }

    // POST report
    if (action === 'report' && method === 'POST') {
      const limited = await chatLimitReached(db, `chat-report:${user.id}`, CHAT_REPORT_RATE_LIMIT, 'Trop de signalements envoyés.');
      if (limited) return limited;
      const body = await readBody(request);
      if (body instanceof Response) return body;
      const rawReason = typeof body.reason === 'string' ? body.reason.trim() : '';
      const rawDetails = typeof body.details === 'string' ? body.details.trim() : '';
      if (!rawReason) return json({ error: 'Motif du signalement requis.' }, 400);
      if (rawReason.length > 120 || rawDetails.length > 1000) return json({ error: 'Signalement trop long.' }, 400);
      const existing = (await listRecords(db, 'chatReports')).find(
        (report) => report.conversationId === conv.id && report.buyerId === user.id && report.status === 'open'
      );
      if (existing) {
        return json({ error: 'Un signalement est déjà en cours pour cette conversation.' }, 409);
      }
      const report: Row = {
        id: newId('chat-report'),
        conversationId: conv.id,
        vehicleId: conv.vehicleId,
        vehicleTitle: conv.vehicleTitle,
        buyerId: user.id,
        buyerName: conv.buyerName,
        buyerEmail: user.email,
        sellerId: conv.sellerId,
        sellerName: conv.sellerName,
        reason: rawReason,
        details: rawDetails || undefined,
        status: 'open',
        createdAt: new Date().toISOString(),
      };
      await writeRecord(db, 'chatReports', report.id, report);
      return json(report, 201);
    }

    return json({ error: 'Route inconnue.' }, 404);
  } catch (err) {
    console.error('[Messagerie] Erreur :', err);
    return json({ error: 'Erreur messagerie.' }, 500);
  }
}

export async function handleSocialRoute(
  request: Request,
  env: Env,
  url: URL,
  ctx?: WorkerContext
): Promise<Response | null> {
  const path = url.pathname.replace(/\/+$/, '') || '/';
  // Tâche planifiée : envoie les résumés d'alertes et de messagerie arrivés à échéance.
  if (path === '/api/cron/alert-digests' && request.method === 'GET') {
    const secret = (env.CRON_SECRET || '').trim();
    if (!secret) return json({ error: 'CRON_SECRET non configuré.' }, 503);
    if ((request.headers.get('authorization') || '') !== `Bearer ${secret}`) {
      return json({ error: 'Accès refusé.' }, 401);
    }
    try {
      await flushDueAlertDigests(env.DB, env);
      await flushDueMessageDigests(env.DB, env);
      return json({ ok: true });
    } catch (err) {
      console.error('[Alertes] Tâche planifiée impossible :', err);
      return json({ error: 'Envoi des résumés impossible.' }, 500);
    }
  }
  if (path === '/api/alerts' || path.startsWith('/api/alerts/')) {
    return handleAlerts(request, env, url);
  }
  if (path === '/api/user-interests' || path.startsWith('/api/user-interests/')) {
    return handleUserInterests(request, env, url);
  }
  if (path === '/api/recommendations/collaborative') {
    return handleCollaborativeRecommendations(request, env, url);
  }
  if (path === '/api/chat' || path.startsWith('/api/chat/')) {
    return handleChat(request, env, url, ctx);
  }
  return null;
}
