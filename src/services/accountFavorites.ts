/**
 * Synchronisation des favoris avec le compte utilisateur (Neon / PostgreSQL).
 *
 * Remplace `firebaseFavorites.ts`. Toutes les requêtes passent par des routes
 * serveur protégées par la session Better Auth : le navigateur n'a jamais accès
 * à la base, et ne peut pas désigner un autre utilisateur que lui-même.
 */
export type SyncResult<T> =
  | { status: 'ok'; data: T }
  | { status: 'unauthenticated' }
  | { status: 'unavailable'; message: string };

const UNAVAILABLE = 'Service de synchronisation indisponible.';

/** Message à montrer quand la synchronisation des favoris échoue. */
export interface FavoriteSyncFailureNotice {
  title: string;
  message: string;
  /** Libellé du bouton de la notification. */
  actionLabel: 'Se reconnecter' | 'Réessayer';
}

/**
 * Traduit un échec de synchronisation en notification lisible.
 * Renvoie null si la synchronisation a réussi : il n'y a rien à signaler.
 */
export function describeFavoriteSyncFailure(result: SyncResult<unknown>): FavoriteSyncFailureNotice | null {
  if (result.status === 'ok') return null;

  if (result.status === 'unauthenticated') {
    return {
      title: 'Favoris non synchronisés',
      message: 'Votre session a expiré. Reconnectez-vous pour enregistrer vos favoris sur votre compte.',
      actionLabel: 'Se reconnecter',
    };
  }

  return {
    title: 'Synchronisation impossible',
    message: `${result.message} Vos favoris restent enregistrés sur cet appareil.`,
    actionLabel: 'Réessayer',
  };
}

/** Lit les favoris enregistrés pour le compte connecté. */
export async function fetchAccountFavorites(): Promise<SyncResult<string[]>> {
  try {
    const response = await fetch('/api/account/favorites', {
      credentials: 'include',
      headers: { accept: 'application/json' },
    });

    if (response.status === 401) return { status: 'unauthenticated' };
    if (!response.ok) {
      return { status: 'unavailable', message: UNAVAILABLE };
    }

    const payload = await response.json();
    const ids = Array.isArray(payload?.favoriteIds)
      ? payload.favoriteIds.filter((id: unknown): id is string => typeof id === 'string')
      : [];

    return { status: 'ok', data: ids };
  } catch {
    return { status: 'unavailable', message: UNAVAILABLE };
  }
}

/** Enregistre les favoris du compte connecté. */
export async function pushAccountFavorites(favoriteIds: string[]): Promise<SyncResult<null>> {
  try {
    const response = await fetch('/api/account/favorites', {
      method: 'PUT',
      credentials: 'include',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ favoriteIds: favoriteIds.slice(0, 100) }),
    });

    if (response.status === 401) return { status: 'unauthenticated' };
    if (!response.ok) return { status: 'unavailable', message: UNAVAILABLE };

    return { status: 'ok', data: null };
  } catch {
    return { status: 'unavailable', message: UNAVAILABLE };
  }
}
