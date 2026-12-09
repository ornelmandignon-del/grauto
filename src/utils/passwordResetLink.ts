/**
 * Lecture et nettoyage du lien de réinitialisation de mot de passe.
 *
 * Better Auth redirige vers `<callbackURL>?token=...`. L'application utilise
 * le chemin `/reset-password` (servi par la page unique) mais accepte aussi
 * le jeton dans le fragment, au cas où le lien serait réécrit.
 */

export const PASSWORD_RESET_PATH = '/reset-password';

/** URL de retour envoyée à Better Auth lors de la demande d'e-mail. */
export function passwordResetRedirectUrl(origin: string): string {
  return `${origin.replace(/\/$/, '')}${PASSWORD_RESET_PATH}`;
}

/** Jeton de réinitialisation présent dans l'URL, ou null. */
export function getPasswordResetToken(location: Location = window.location): string | null {
  const fromSearch = new URLSearchParams(location.search || '').get('token');
  if (fromSearch && fromSearch.trim()) return fromSearch.trim();

  const hash = location.hash || '';
  const queryIndex = hash.indexOf('?');
  if (queryIndex >= 0) {
    const fromHash = new URLSearchParams(hash.slice(queryIndex + 1)).get('token');
    if (fromHash && fromHash.trim()) return fromHash.trim();
  }

  const hashPath = hash.match(/^#\/?reset-password\/([^/?#]+)/i);
  if (hashPath) {
    try {
      return decodeURIComponent(hashPath[1]);
    } catch {
      return hashPath[1];
    }
  }

  return null;
}

/** Retire le jeton de l'URL et revient à l'accueil. */
export function clearPasswordResetLink(): void {
  if (typeof window === 'undefined') return;
  window.history.replaceState(window.history.state, '', '/');
}
