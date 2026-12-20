import { Reservation } from '../types';
import { COMPANY_DETAILS, isCompanyConfigured } from '../config/company';
import { CHECKOUT_DISABLED_MESSAGE, CHECKOUT_ENABLED } from '../config/features';
import {
  fetchReservationsFromServer,
  createReservationOnServer,
  updateReservationOnServer,
  deleteReservationOnServer,
} from '../services/clientState';

const RESERVATIONS_KEY = 'grautomobile_reservations_v1';

export function getAllReservations(): Reservation[] {
  try {
    const stored = localStorage.getItem(RESERVATIONS_KEY);
    if (stored) {
      return JSON.parse(stored);
    }
  } catch (err) {
    console.error('Error reading reservations:', err);
  }
  return [];
}

function persistReservationLocally(reservation: Reservation): void {
  try {
    const reservations = getAllReservations();
    // Prevent duplicates
    const filtered = reservations.filter((r) => r.id !== reservation.id);
    filtered.unshift(reservation);
    localStorage.setItem(RESERVATIONS_KEY, JSON.stringify(filtered));
  } catch (err) {
    console.error('Error saving reservation:', err);
  }
}

/** Mise à jour admin : cache local + serveur. */
export function saveReservation(reservation: Reservation): void {
  persistReservationLocally(reservation);
  void updateReservationOnServer(reservation).catch(() => {});
}

/** Création côté client (assistant) : cache local + serveur. */
export function createReservation(reservation: Reservation): void {
  persistReservationLocally(reservation);
  void createReservationOnServer(reservation).catch(() => {});
}

/** Charge les réservations depuis le serveur (admin) et met à jour le cache local. */
export async function loadReservationsFromServer(): Promise<Reservation[] | null> {
  const remote = await fetchReservationsFromServer();
  if (!remote) return null;
  try {
    localStorage.setItem(RESERVATIONS_KEY, JSON.stringify(remote));
  } catch {}
  return remote;
}

export function deleteReservation(id: string): void {
  try {
    const reservations = getAllReservations();
    const filtered = reservations.filter((r) => r.id !== id);
    localStorage.setItem(RESERVATIONS_KEY, JSON.stringify(filtered));
  } catch (err) {
    console.error('Error deleting reservation:', err);
  }
  void deleteReservationOnServer(id).catch(() => {});
}

export function generateDefaultDocuments(
  reservation: Reservation,
  companyDetails = {
    name: COMPANY_DETAILS.name || 'Éditeur non configuré',
    address: COMPANY_DETAILS.address || 'Adresse non configurée',
    email: COMPANY_DETAILS.email || 'Contact non configuré',
    phone: COMPANY_DETAILS.phone || 'Téléphone non configuré',
    siret: COMPANY_DETAILS.siret || 'SIRET non configuré',
  },
) {
  // Phase 0 : le parcours de commande est désactivé. Aucun bon de commande,
  // contrat ou e-mail contractuel ne peut être produit, quel que soit l'écran
  // appelant (y compris les écrans d'administration).
  if (!CHECKOUT_ENABLED) {
    const blocked = `DOCUMENT DÉSACTIVÉ\n\n${CHECKOUT_DISABLED_MESSAGE}`;
    return {
      orderForm: blocked,
      salesContract: blocked,
      emailSubject: blocked,
      emailBody: blocked,
    };
  }

  // Aucun document ne doit être présenté comme contractuel tant que
  // l'identité légale réelle de l'entreprise n'est pas configurée.
  const legalWarning = isCompanyConfigured()
    ? ''
    : "AVERTISSEMENT - DOCUMENT NON CONTRACTUEL\nLes informations légales de l'entreprise (raison sociale, SIRET, adresse) ne sont pas configurées.\nCe document n'a aucune valeur contractuelle et ne doit pas être transmis à un client.\n\n";
  const dateStr = new Date(reservation.createdAt).toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  const orderForm = `${legalWarning}BON DE COMMANDE N° BC-${reservation.referenceCode}

Date : ${dateStr}
Vendeur :
 ${companyDetails.name}
 Adresse : ${companyDetails.address}
 Email : ${companyDetails.email}
 SIRET : ${companyDetails.siret}

Acheteur :
 Nom / Raison Sociale : ${reservation.buyerName}
 Adresse de Livraison : ${reservation.buyerAddress}
 Adresse Carte Grise : ${reservation.carteGriseAddress}
 Téléphone : ${reservation.buyerPhone}
 Email : ${reservation.buyerEmail}

Désignation du Véhicule :
 Marque et Modèle : ${reservation.vehicleTitle}
 Prix d'achat TTC : ${reservation.vehiclePrice.toLocaleString('fr-FR')} €

Modalités Financières & Livraison :
 Frais de transport / livraison : 600 €
 Acompte requis (30 %) : ${Math.round(reservation.vehiclePrice * 0.3).toLocaleString('fr-FR')} €
 TOTAL À RÉGLER À LA COMMANDE : ${(Math.round(reservation.vehiclePrice * 0.3) + 600).toLocaleString('fr-FR')} €
 SOLDE À PAYER À LA LIVRAISON : ${Math.round(reservation.vehiclePrice * 0.7).toLocaleString('fr-FR')} €

Le paiement de l'acompte initial et des frais de transport se fait par virement bancaire. La signature du présent document vaut acceptation des conditions générales de vente de GRAUTOMOBILE SAS.`;

  const salesContract = `${legalWarning}CONTRAT DE VENTE AUTOMOBILE (SOUS SEING PRIVÉ)

Entre les soussignés :

La société ${companyDetails.name}, domiciliée au ${companyDetails.address}, représentée par ses dirigeants, ci-après dénommée"Le Vendeur",

Et :

M./Mme ${reservation.buyerName}, résidant au ${reservation.buyerAddress}, ci-après dénommé"L'Acquéreur",

Il a été convenu et arrêté ce qui suit :

Article 1 : Objet du contrat
Le Vendeur vend à l'Acquéreur, sous réserve du paiement des sommes dues, le véhicule désigné ci-après :
 Modèle : ${reservation.vehicleTitle}
 Prix convenu : ${reservation.vehiclePrice.toLocaleString('fr-FR')} €

Article 2 : Conditions financières et acompte
La vente est conclue moyennant le prix de ${reservation.vehiclePrice.toLocaleString('fr-FR')} € TTC auquel s'ajoute un forfait de livraison de 600 €.
Un acompte obligatoire de 30 % soit ${Math.round(reservation.vehiclePrice * 0.3).toLocaleString('fr-FR')} € doit être versé par virement bancaire à la commande.
Le solde de ${Math.round(reservation.vehiclePrice * 0.7).toLocaleString('fr-FR')} € est payable comptant à la livraison effective à domicile.

Article 3 : Livraison et formalités administratives
Le Vendeur s'engage à livrer le véhicule à l'adresse indiquée sous un délai de 4 à 7 jours ouvrés après encaissement de l'acompte. Ce montant couvre la prise en charge complète des formalités administratives, de la légalisation des documents et de l'immatriculation du véhicule au nom de l'Acquéreur.

Fait en double exemplaire à Paris, le ${dateStr}.

Signatures précédées de la mention manuscrite"Lu et approuvé :

Pour le Vendeur Pour l'Acquéreur`;

  const emailSubject = `Confirmation de commande - Votre dossier de réservation ${reservation.referenceCode}`;

  const emailBody = `Bonjour M./Mme ${reservation.buyerName},

Nous avons le plaisir de vous informer que votre dossier de réservation pour le véhicule ${reservation.vehicleTitle} a été validé avec succès par notre équipe administrative.

Vous trouverez ci-joint votre Bon de Commande officiel n° BC-${reservation.referenceCode} ainsi que votre Contrat de Vente sous seing privé.

Pour finaliser définitivement votre réservation et lancer les formalités administratives (légalisation, immatriculation et organisation du transport), veuillez procéder au virement bancaire de l'acompte et des frais de transport d'un montant total de ${(Math.round(reservation.vehiclePrice * 0.3) + 600).toLocaleString('fr-FR')} € sur notre compte officiel.

Le solde restant de ${Math.round(reservation.vehiclePrice * 0.7).toLocaleString('fr-FR')} € sera réglé directement lors de la livraison à votre domicile.

Nous vous remercions de votre confiance.

Cordialement,
Le service Administration GRAUTOMOBILE`;

  return {
    orderForm,
    salesContract,
    emailSubject,
    emailBody,
  };
}
