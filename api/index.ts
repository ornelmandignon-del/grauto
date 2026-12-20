/**
 * Point d'entrée Vercel : expose le serveur Express existant comme fonction
 * serverless. Toutes les routes /api passent par ici (voir vercel.json).
 * Le serveur local (npm run dev / npm start) n'utilise pas ce fichier.
 */
import type { IncomingMessage, ServerResponse } from 'http';
import { app, ensureServerReady, refreshAppDataIfStale } from '../server';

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
  // Express gère le corps, les cookies, les sessions et les routes /api.
  app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
}
