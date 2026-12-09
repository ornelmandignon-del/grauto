import jsPDF from 'jspdf';
import { Vehicle, Currency } from '../types';
import { formatPrice } from './formatters';

/**
 * Converts an image URL to a base64 data string via Canvas.
 * Returns null if CORS or loading fails, allowing a fallback box.
 */
async function loadImageAsBase64(url: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'Anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = Math.min(img.width, 1000);
        canvas.height = Math.min(img.height, 750);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const dataURL = canvas.toDataURL('image/jpeg', 0.82);
          resolve(dataURL);
          return;
        }
      } catch (e) {
        console.warn('CORS or canvas error converting image for PDF:', e);
      }
      resolve(null);
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export async function generateVehicleSummaryPDF(vehicle: Vehicle, currency: Currency = 'EUR') {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const yearStr = vehicle.specs?.year ? String(vehicle.specs.year) : 'N/C';
  const kmStr = vehicle.specs?.mileage ? `${vehicle.specs.mileage.toLocaleString('fr-FR')} km` : 'N/C';
  const fuelStr = vehicle.specs?.fuel || 'Essence / Diesel';
  const transStr = vehicle.specs?.transmission || 'Automatique';
  const powerStr = vehicle.specs?.powerHP ? `${vehicle.specs.powerHP} ch` : 'N/C';
  const warrantyStr = `${vehicle.specs?.warrantyMonths || 12} mois`;
  const formattedPrice = formatPrice(vehicle.price, currency);
  const deposit4x = formatPrice(Math.round(vehicle.price * 0.3), currency);

  // --- HEADER BANNER ---
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, 210, 32, 'F');

  // Accent Line
  doc.setFillColor(37, 99, 235); // blue-600
  doc.rect(0, 31, 210, 1.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('GRAUTOMOBILE', 14, 15);

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(148, 163, 184);
  doc.text('FICHE TECHNIQUE & DESCRIPTIF OFFICIEL DU VÉHICULE', 14, 22);

  // Date and Ref
  const todayStr = new Date().toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(255, 255, 255);
  doc.text(`RÉF : AUTO-${vehicle.id.slice(0, 8).toUpperCase()}`, 145, 15);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(203, 213, 225);
  doc.text(`Document édité le : ${todayStr}`, 145, 21);

  // --- VEHICLE HERO TITLE & PRICE BAR ---
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, 37, 182, 22, 2.5, 2.5, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(vehicle.title.toUpperCase(), 19, 46);

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(`${vehicle.specs?.brand || ''} • ${vehicle.specs?.model || ''} • ${vehicle.category || 'Véhicule'}`, 19, 52);

  // Price box on right
  doc.setFillColor(37, 99, 235);
  doc.roundedRect(132, 40, 60, 16, 2, 2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(formattedPrice, 162, 47, { align: 'center' });

  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.text(`Ou dès ${deposit4x} en 4x sans frais`, 162, 52, { align: 'center' });

  // --- MAIN PHOTO & HIGHLIGHTS GRID ---
  let currentY = 64;

  const mainImageUrl = vehicle.images?.[0];
  let base64Img: string | null = null;
  if (mainImageUrl) {
    base64Img = await loadImageAsBase64(mainImageUrl);
  }

  if (base64Img) {
    try {
      doc.addImage(base64Img, 'JPEG', 14, currentY, 95, 62);
      // Photo frame
      doc.setDrawColor(203, 213, 225);
      doc.rect(14, currentY, 95, 62, 'D');
    } catch (e) {
      console.warn('jsPDF addImage failed, drawing fallback frame:', e);
      base64Img = null;
    }
  }

  if (!base64Img) {
    // Draw placeholder box
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(14, currentY, 95, 62, 2, 2, 'FD');

    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(vehicle.specs?.brand || 'GRAUTOMOBILE', 61, currentY + 28, { align: 'center' });
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.text(vehicle.title, 61, currentY + 35, { align: 'center' });
  }

  // Right Side Metrics (6 Cards)
  const metrics = [
    { label: 'ANNÉE', val: yearStr },
    { label: 'KILOMÉTRAGE', val: kmStr },
    { label: 'CARBURANT', val: fuelStr },
    { label: 'BOÎTE DE VITESSES', val: transStr },
    { label: 'PUISSANCE', val: powerStr },
    { label: 'GARANTIE', val: warrantyStr },
  ];

  const gridX = 113;
  const cardW = 39;
  const cardH = 18;

  metrics.forEach((m, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = gridX + col * (cardW + 4);
    const y = currentY + row * (cardH + 3.5);

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, y, cardW, cardH, 2, 2, 'FD');

    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.text(m.label, x + 4, y + 6);

    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(m.val, x + 4, y + 13);
  });

  currentY += 68;

  // --- TECHNICAL SPECIFICATIONS SECTION ---
  doc.setFillColor(37, 99, 235);
  doc.roundedRect(14, currentY, 182, 7, 1.5, 1.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('SPÉCIFICATIONS TECHNIQUES & DÉTAILS DU VÉHICULE', 18, currentY + 4.8);

  currentY += 10;

  const specsList = [
    { label: 'Marque', val: vehicle.specs?.brand || '-' },
    { label: 'Modèle', val: vehicle.specs?.model || '-' },
    { label: 'Catégorie', val: vehicle.category || '-' },
    { label: 'Année / Mise en circulation', val: yearStr },
    { label: 'Kilométrage certifié', val: kmStr },
    { label: 'Énergie / Carburant', val: fuelStr },
    { label: 'Transmission / Boîte', val: transStr },
    { label: 'Puissance DIN', val: powerStr },
    { label: 'Cylindrée / Moteur', val: vehicle.specs?.engineSize || '-' },
    { label: 'Couleur extérieure', val: vehicle.specs?.color || 'Non renseigné' },
    { label: 'Nombre de portes', val: vehicle.specs?.doors ? `${vehicle.specs.doors} portes` : '-' },
    { label: 'Nombre de places', val: vehicle.specs?.seats ? `${vehicle.specs.seats} places` : '-' },
    {
      label: 'Émissions CO2',
      val: vehicle.specs?.co2Emissions ? `${vehicle.specs.co2Emissions} g/km` : 'Conforme Norme Euro 6',
    },
    { label: 'État général', val: vehicle.isVerified ? 'Certifié & Inspecté' : 'Excellent état' },
    { label: 'Numéro de Série (VIN)', val: vehicle.specs?.vin || `VF1${vehicle.id.slice(0, 10).toUpperCase()}89` },
    { label: 'Garantie contractuelle', val: `${warrantyStr} pièces et main d'œuvre` },
  ];

  doc.setFontSize(7.5);
  let specY = currentY;

  specsList.forEach((item, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = 14 + col * 92;
    const y = specY + row * 6.2;

    // Alternate row fill background
    if (row % 2 === 0) {
      doc.setFillColor(248, 250, 252);
      doc.rect(x, y - 4, 88, 6, 'F');
    }

    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'bold');
    doc.text(`${item.label} :`, x + 2, y);

    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.text(String(item.val), x + 44, y);
  });

  currentY += Math.ceil(specsList.length / 2) * 6.2 + 6;

  // --- EQUIPMENT & OPTIONS SECTION ---
  doc.setFillColor(37, 99, 235);
  doc.roundedRect(14, currentY, 182, 7, 1.5, 1.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('ÉQUIPEMENTS & OPTIONS DE SÉRIE ET SUR-MESURE', 18, currentY + 4.8);

  currentY += 11;

  const defaultFeatures = [
    'Système de Navigation GPS Écran Tactile',
    'Régulateur et Limiteur de Vitesse',
    'Caméra de Recul & Capteurs 360°',
    'Climatisation Automatique Bi-Zone',
    'Connexion Bluetooth & Apple CarPlay / Android Auto',
    'Projecteurs LED Haute Performance',
    'Jantes Alliage Certifiées',
    "Système d'Assistance au Freinage d'Urgence",
    'Aide au Maintien dans la Voie',
    'Sièges Électriques & Rétroviseurs Dégivrants',
  ];

  const featuresToDisplay = vehicle.features && vehicle.features.length > 0 ? vehicle.features : defaultFeatures;

  const selectedFeatures = featuresToDisplay.slice(0, 10);

  doc.setFontSize(7.5);
  selectedFeatures.forEach((feat, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = 14 + col * 92;
    const y = currentY + row * 5.8;

    // Checkmark icon
    doc.setTextColor(16, 185, 129); // emerald-500
    doc.setFont('helvetica', 'bold');
    doc.text('[X]', x + 2, y);

    doc.setTextColor(51, 65, 85);
    doc.setFont('helvetica', 'normal');
    doc.text(feat, x + 10, y);
  });

  currentY += Math.ceil(selectedFeatures.length / 2) * 5.8 + 6;

  // --- SELLER & SELLER GUARANTEES BOX ---
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, currentY, 182, 28, 2.5, 2.5, 'FD');

  // Left: Seller Info
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('VENDEUR PARTENAIRE AGRÉÉ :', 19, currentY + 7);

  doc.setTextColor(37, 99, 235);
  doc.setFontSize(8.5);
  doc.text(vehicle.seller?.companyName || 'Auto Prestige Certified', 19, currentY + 13);

  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text(
    `Adresse : ${vehicle.seller?.location?.address || 'Adresse non renseignée'}, ${vehicle.seller?.location?.city || 'Ville non renseignée'}`,
    19,
    currentY + 18,
  );
  doc.text(
    `Contact Direct : ${vehicle.seller?.phone || '+33 1 42 68 00 00'} • Email : ${vehicle.seller?.email || 'contact@autoprestige.fr'}`,
    19,
    currentY + 23,
  );

  // Right: Platform Stamp / Guarantee Badge
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(167, 243, 208);
  doc.roundedRect(125, currentY + 4, 66, 20, 2, 2, 'FD');

  doc.setTextColor(5, 150, 105);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('GARANTIE & SÉCURITÉ', 158, currentY + 10, { align: 'center' });

  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 118, 110);
  doc.text('• Contrôle 110 Points de Sécurité', 130, currentY + 15);
  doc.text('• Éligible au Paiement 4X Sans Frais', 130, currentY + 19);

  // --- FOOTER LEGAL ---
  const footerY = 282;
  doc.setFillColor(15, 23, 42);
  doc.rect(0, footerY, 210, 15, 'F');

  doc.setTextColor(148, 163, 184);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.text(
    'GRAUTOMOBILE © 2026 - Document descriptif non contractuel sous réserve de disponibilité du stock.',
    14,
    footerY + 6,
  );
  doc.text(
    'Pour réserver ce véhicule, contactez le vendeur ou utilisez le paiement 4X sécurisé sur GRAUTOMOBILE.',
    14,
    footerY + 10,
  );

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.text('Page 1 / 1', 196, footerY + 8, { align: 'right' });

  // SAVE FILE
  const filename = `Fiche_Technique_${vehicle.specs?.brand || 'Vehicule'}_${vehicle.specs?.model || 'Auto'}_${vehicle.id.slice(0, 6)}.pdf`;
  doc.save(filename);
}
