/**
 * Point d'entrée Vercel : expose le serveur Express existant comme fonction
 * serverless. Toutes les routes /api passent par ici (voir vercel.json).
 * Le serveur local (npm run dev / npm start) n'utilise pas ce fichier.
 */
import type { IncomingMessage, ServerResponse } from 'http';
import { app, ensureServerReady, refreshAppDataIfStale } from '../server.js';

/**
 * Vercel réécrit `/api/health` vers `/api?path=health` (voir la config générée
 * dans .vercel/output/config.json). Express a besoin du vrai chemin : on le
 * reconstruit avant de lui passer la requête. Si le chemin est déjà intact
 * (ex. `/api/health`), la fonction ne fait rien.
 */
function restoreApiUrl(req: IncomingMessage): void {
  const raw = req.url || '/';
  const queryIndex = raw.indexOf('?');
  const pathname = queryIndex === -1 ? raw : raw.slice(0, queryIndex);
  if (pathname !== '/api' && pathname !== '/api/') return;

  const params = new URLSearchParams(queryIndex === -1 ? '' : raw.slice(queryIndex + 1));
  if (!params.has('path')) return;

  const subPath = (params.get('path') || '').replace(/^\/+/, '');
  params.delete('path');
  const query = params.toString();
  const targetPath = subPath ? `/api/${subPath}` : '/api';
  req.url = query ? `${targetPath}?${query}` : targetPath;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    await ensureServerReady();
    await refreshAppDataIfStale();
  } catch (err) {
    console.error('[Vercel] Initialisation du serveur impossible :', err);
    res.statusCode = 500;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Serveur temporairement indisponible.' }));
    return;
  }
  restoreApiUrl(req);
  // Express gère le corps, les cookies, les sessions et les routes /api.
  app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
}
