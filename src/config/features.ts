/**
 * Drapeaux de fonctionnalité.
 *
 * CHECKOUT_ENABLED reste à false tant qu'aucun prestataire de paiement agréé
 * (séquestre, KYC) et aucune conformité légale ne sont en place.
 *
 * Le repasser à true sans avoir reconstruit le parcours de commande réactive
 * un tunnel de paiement qui encaisse des acomptes par virement : ne pas le faire
 * avant la Phase 2 du plan de correction.
 */
export const CHECKOUT_ENABLED = false;

export const CHECKOUT_DISABLED_TITLE = 'Parcours de commande désactivé';

export const CHECKOUT_DISABLED_MESSAGE =
  "La réservation, le paiement en 4x et l'édition de documents contractuels sont désactivés sur la plateforme. Aucun paiement n'est encaissé et aucun document contractuel n'est émis. Contactez un conseiller pour connaître les modalités d'achat disponibles.";

/** Actions du tunnel d'achat qui ne doivent plus être exécutées. */
export const CHECKOUT_ACTIONS: ReadonlySet<string> = new Set([
  'start_order',
  'accept_terms',
  'select_4x',
  'select_cash',
  'download_invoice',
]);
