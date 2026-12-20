/**
 * URL dédiée de la FAQ : #/faq
 * Permet de partager le lien et de revenir en arrière avec le bouton du navigateur.
 */

export const FAQ_HASH = '#/faq';

export function isFaqHash(location: Pick<Location, 'hash'> = window.location): boolean {
  return (location.hash || '').toLowerCase() === FAQ_HASH;
}

/** Chemin de la page avec le fragment FAQ. */
export function faqLink(location: Pick<Location, 'pathname' | 'search'> = window.location): string {
  const { pathname, search } = location;
  return `${pathname}${search}${FAQ_HASH}`;
}

/** Chemin de la page sans le fragment FAQ. */
export function pathWithoutFaqHash(location: Pick<Location, 'pathname' | 'search'> = window.location): string {
  const { pathname, search } = location;
  return `${pathname || '/'}${search}`;
}

type FaqHistory = Pick<History, 'state' | 'pushState' | 'replaceState' | 'back'>;

/** Ajoute #/faq à l'adresse, avec une entrée d'historique pour le bouton Retour. */
export function openFaqUrl(
  history: FaqHistory = window.history,
  location: Pick<Location, 'hash' | 'pathname' | 'search'> = window.location,
): void {
  if (!isFaqHash(location)) {
    history.pushState({ grautoFaq: true }, '', faqLink(location));
  }
}

/**
 * Retire #/faq de l'adresse.
 * Renvoie true si un retour arrière du navigateur a été lancé (l'affichage
 * change alors avec l'événement popstate).
 */
export function leaveFaqUrl(
  history: FaqHistory = window.history,
  location: Pick<Location, 'hash' | 'pathname' | 'search'> = window.location,
): boolean {
  if (!isFaqHash(location)) return false;
  const state = history.state as { grautoFaq?: boolean } | null;
  if (state?.grautoFaq) {
    history.back();
    return true;
  }
  history.replaceState(history.state, '', pathWithoutFaqHash(location));
  return false;
}
