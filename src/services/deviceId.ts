const DEVICE_ID_KEY = 'grautomobile_device_id_v1';

/**
 * Identifiant d'appareil local, utilisé quand aucun compte n'est connecté.
 * Remplace le « code de synchronisation » Firebase : il n'est plus partagé
 * entre appareils, la synchronisation passant désormais par le compte.
 */
export function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return 'device-server';

  try {
    const existing = localStorage.getItem(DEVICE_ID_KEY);
    if (existing && existing.trim().length > 0) return existing.trim();

    const id =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `device-${crypto.randomUUID()}`
        : `device-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;

    localStorage.setItem(DEVICE_ID_KEY, id);
    return id;
  } catch {
    return 'device-ephemeral';
  }
}
