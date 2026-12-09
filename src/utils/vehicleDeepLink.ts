/**
 * Liens profonds vers une annonce véhicule.
 *
 * Format canonique : #/vehicule/:id
 * Formats hérités encore acceptés à la lecture : #/vehicle/:id, /vehicle/:id, ?v=:id
 * (anciens QR codes, sitemap et liens déjà partagés).
 */

export const VEHICLE_DEEP_LINK_PREFIX = '#/vehicule/';

function normalizeId(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let value = raw.trim();
  if (!value) return null;
  try {
    value = decodeURIComponent(value);
  } catch {
    // identifiant déjà décodé
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Lit l'identifiant du véhicule ciblé par l'URL courante, quel que soit le format.
 */
export function getDeepLinkedVehicleId(location: Location = window.location): string | null {
  const hashMatch = (location.hash || '').match(/^#\/?(?:vehicule|vehicle)\/([^/?#]+)/i);
  if (hashMatch) return normalizeId(hashMatch[1]);

  const legacyQueryId = new URLSearchParams(location.search || '').get('v');
  if (legacyQueryId) return normalizeId(legacyQueryId);

  const pathMatch = (location.pathname || '').match(/\/vehicle\/([^/?#]+)\/?$/i);
  if (pathMatch) return normalizeId(pathMatch[1]);

  return null;
}

/**
 * Fragment d'URL canonique d'une annonce : #/vehicule/:id
 */
export function vehicleDeepLinkHash(vehicleId: string): string {
  return `${VEHICLE_DEEP_LINK_PREFIX}${encodeURIComponent(vehicleId)}`;
}

/**
 * URL absolue partageable (partage natif, copie, QR code).
 */
export function buildVehicleDeepLink(
  vehicleId: string,
  base: Pick<Location, 'origin' | 'pathname' | 'search'> = window.location,
): string {
  return `${base.origin}${base.pathname}${base.search}${vehicleDeepLinkHash(vehicleId)}`;
}

/**
 * Retire le lien profond de l'URL (fermeture du modal) sans recharger la page.
 */
export function clearVehicleDeepLink(): void {
  if (typeof window === 'undefined') return;
  const { pathname, search } = window.location;
  const cleanPath = /\/vehicle\/[^/]+\/?$/i.test(pathname) ? '/' : pathname || '/';

  // Retire aussi le paramètre hérité ?v=: sinon le lien se ré-ouvrirait à la fermeture.
  const params = new URLSearchParams(search || '');
  params.delete('v');
  const remaining = params.toString();
  const cleanSearch = remaining ? `?${remaining}` : '';

  window.history.replaceState(window.history.state, '', `${cleanPath}${cleanSearch}`);
}
