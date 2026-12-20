async function loadJsPdf(): Promise<typeof import('jspdf')> {
  return import('jspdf');
}

import { Vehicle, Currency } from '../types';
import { COMPANY_DETAILS, companyLabel } from '../config/company';
import { CHECKOUT_ENABLED } from '../config/features';

export interface InvoiceBuyerDetails {
  fullName?: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  paymentMethod?: 'cash_transfer' | 'installment_4x';
  depositAmount?: number;
  referenceCode?: string;
}

export async function generateVehicleInvoice(
  vehicle: Vehicle,
  _currency: Currency = 'EUR',
  buyerDetails?: InvoiceBuyerDetails,
) {
  // Phase 0 : le parcours de commande est désactivé. Aucune facture ne doit être
  // produite, quel que soit l'écran appelant (y compris l'administration).
  if (!CHECKOUT_ENABLED) return;

  const { default: jsPDF } = await loadJsPdf();
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const brand = vehicle.specs?.brand || 'Véhicule';
  const model = vehicle.specs?.model || 'Prestige';
  const warranty = vehicle.specs?.warrantyMonths || 12;

  const buyerName = buyerDetails?.fullName || 'Acheteur non renseigné';
  const buyerEmail = buyerDetails?.email || '-';
  const buyerPhone = buyerDetails?.phone || '-';
  const buyerAddress = buyerDetails?.address || '-';
  const is4x = buyerDetails?.paymentMethod === 'installment_4x';

  const invoiceNo = buyerDetails?.referenceCode
    ? `FACT-${buyerDetails.referenceCode}`
    : `FACT-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;

  const dateStr = new Date().toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  // Top Dark Header Banner - GRAUTOMOBILE
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, 210, 34, 'F');

  // Blue Accent Divider Line
  doc.setFillColor(37, 99, 235); // blue-600
  doc.rect(0, 33, 210, 1.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('GRAUTOMOBILE', 15, 16);

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(148, 163, 184);
  doc.text('PLATEFORME AUTOMOBILE OFFICIELLE & VÉHICULES CERTIFIÉS', 15, 23);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(`FACTURE N° : ${invoiceNo}`, 138, 16);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(`Date d'émission : ${dateStr}`, 138, 23);

  // Seller & Buyer Section
  // Seller Box (GRAUTOMOBILE Platform)
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(15, 41, 86, 40, 3, 3, 'FD');

  doc.setTextColor(30, 41, 59);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('ÉMETTEUR / PLATEFORME :', 20, 48);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(37, 99, 235);
  doc.text(companyLabel(COMPANY_DETAILS.name), 20, 54);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(companyLabel(COMPANY_DETAILS.address), 20, 59);
  doc.text(`SIRET : ${companyLabel(COMPANY_DETAILS.siret)} | TVA : ${companyLabel(COMPANY_DETAILS.vat)}`, 20, 64);
  doc.text(`Support Client : ${companyLabel(COMPANY_DETAILS.phone)}`, 20, 69);
  doc.text(`Email Officiel : ${companyLabel(COMPANY_DETAILS.email)}`, 20, 74);

  // Buyer Box
  doc.roundedRect(109, 41, 86, 40, 3, 3, 'FD');
  doc.setTextColor(30, 41, 59);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('CLIENT / ACHETEUR :', 114, 48);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(buyerName, 114, 54);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(buyerAddress, 114, 59);
  doc.text(`Email : ${buyerEmail}`, 114, 64);
  doc.text(`Tél : ${buyerPhone}`, 114, 69);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(16, 185, 129); // emerald
  doc.text(`Formule : ${is4x ? 'Paiement 4X Sans Frais (Virement)' : 'Virement Comptant 100%'}`, 114, 74);

  // Title Banner
  doc.setFillColor(37, 99, 235);
  doc.roundedRect(15, 87, 180, 8, 2, 2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('DÉTAILS DU VÉHICULE & DÉSIGNATION DE LA COMMANDE', 20, 92.5);

  // Table Header
  doc.setFillColor(241, 245, 249);
  doc.rect(15, 98, 180, 7, 'F');
  doc.setTextColor(71, 85, 105);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.text('CARACTÉRISTIQUE', 20, 103);
  doc.text('DÉTAILS TECHNIQUES & VALEUR', 110, 103);

  // Vehicle Specs Table
  let y = 111;
  const addSpecRow = (label: string, val: string) => {
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text(label, 20, y);
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.text(val, 110, y);
    doc.setDrawColor(241, 245, 249);
    doc.line(15, y + 2, 195, y + 2);
    y += 7;
  };

  addSpecRow('Désignation Modèle', `${brand} ${model}`);
  addSpecRow('Intitulé Annonce', vehicle.title);
  addSpecRow('Année & Immatriculation', `${vehicle.specs?.year || 2023}`);
  addSpecRow('Kilométrage Garanti', `${(vehicle.specs?.mileage || 0).toLocaleString('fr-FR')} km`);
  addSpecRow('Énergie & Motorisation', `${vehicle.specs?.fuel || 'Essence'} - ${vehicle.specs?.powerHP || 300} ch`);
  addSpecRow('Boîte de Vitesses', `${vehicle.specs?.transmission || 'Automatique'}`);
  addSpecRow('Vendeur Partenaire', vehicle.seller?.companyName || 'Auto Prestige Certified');
  addSpecRow('Garantie Légale & Contractuelle', `${warranty} Mois - Garantie Intégrale GRAUTOMOBILE`);

  // Financial Summary Box & RIB
  y += 4;

  // Left: Official RIB Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(15, y, 86, 45, 3, 3, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('RIB COORDONNÉES BANCAIRES POUR VIREMENT :', 20, y + 7);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Titulaire : ${companyLabel(COMPANY_DETAILS.accountHolder)}`, 20, y + 13);
  doc.text(`Banque : ${companyLabel(COMPANY_DETAILS.bankName)}`, 20, y + 18);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(37, 99, 235);
  doc.text(`IBAN : ${companyLabel(COMPANY_DETAILS.iban)}`, 20, y + 24);
  doc.text(`BIC / SWIFT : ${companyLabel(COMPANY_DETAILS.bic)}`, 20, y + 29);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`Motif Virement Obligatoire : ${invoiceNo}`, 20, y + 36);

  // Right: Financial Totals Box
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(109, y, 86, 45, 3, 3, 'F');

  const basePrice = vehicle.price;
  const deposit =
    buyerDetails?.depositAmount || (is4x ? Math.round(basePrice * 0.25) + 600 : Math.round(basePrice * 0.25));
  const remaining = is4x ? basePrice - (deposit - 600) : basePrice - deposit;

  doc.setTextColor(203, 213, 225);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text('Prix Total du Véhicule TTC :', 114, y + 8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(255, 255, 255);
  doc.text(`${basePrice.toLocaleString('fr-FR')} €`, 188, y + 8, { align: 'right' });

  if (is4x) {
    doc.setTextColor(52, 211, 153); // emerald-400
    doc.text('1ère Tranche (25%) :', 114, y + 16);
    doc.text(`${deposit.toLocaleString('fr-FR')} €`, 188, y + 16, { align: 'right' });

    doc.setTextColor(203, 213, 225);
    doc.text('Solde Restant en 3 x :', 114, y + 24);
    doc.text(`${Math.round(remaining / 3).toLocaleString('fr-FR')} € / mois`, 188, y + 24, { align: 'right' });
  } else {
    doc.setTextColor(203, 213, 225);
    doc.text('Frais de dossier & transfert :', 114, y + 16);
    doc.setTextColor(52, 211, 153);
    doc.text('Offerts (0 €)', 188, y + 16, { align: 'right' });
  }

  doc.setDrawColor(255, 255, 255);
  doc.line(114, y + 28, 188, y + 28);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text(is4x ? 'ACOMPTE À REGLER :' : 'TOTAL NET À PAYER :', 114, y + 37);
  doc.setTextColor(96, 165, 250); // blue-400
  doc.setFontSize(11);
  doc.text(`${(is4x ? deposit : basePrice).toLocaleString('fr-FR')} €`, 188, y + 37, { align: 'right' });

  // Official Stamp / Validation Badge
  const stampY = y + 51;
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(167, 243, 208);
  doc.roundedRect(15, stampY, 180, 16, 2, 2, 'FD');

  doc.setTextColor(5, 150, 105);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('✓ DOSSIER ET FACTURE VALIDÉS - GRAUTOMOBILE GUARANTEE', 20, stampY + 7);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(15, 118, 110);
  doc.text(
    `Réservation enregistrée pour ${buyerName}. Virement à effectuer sous 48h en mentionnant le motif"${invoiceNo}".`,
    20,
    stampY + 12,
  );

  // Legal & Signatures
  const sigY = stampY + 21;
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(15, sigY, 86, 22, 2, 2, 'FD');
  doc.roundedRect(109, sigY, 86, 22, 2, 2, 'FD');

  doc.setTextColor(30, 41, 59);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('Cachet Officiel GRAUTOMOBILE SAS', 20, sigY + 6);
  doc.text('Signature Acheteur ("Lu et Accepté")', 114, sigY + 6);

  // Footer
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 282, 210, 15, 'F');
  doc.setTextColor(148, 163, 184);
  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `${companyLabel(COMPANY_DETAILS.name)} - ${companyLabel(COMPANY_DETAILS.legalForm)} - RCS : ${companyLabel(COMPANY_DETAILS.rcs)}`,
    15,
    288,
  );
  doc.text("Document juridique valant bon de commande et facture officielle d'acompte ou de vente.", 15, 292);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.text('Page 1 / 1', 195, 290, { align: 'right' });

  // Download trigger
  const filename = `Facture_GRAUTOMOBILE_${invoiceNo}.pdf`;
  doc.save(filename);
}
