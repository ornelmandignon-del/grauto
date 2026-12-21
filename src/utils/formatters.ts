import { Currency, Language } from '../types';

export const CURRENCY_RATES: Record<Currency, { rate: number; symbol: string; label: string }> = {
  EUR: { rate: 1.0, symbol: '€', label: 'EUR (€)' },
  USD: { rate: 1.08, symbol: '$', label: 'USD ($)' },
  XOF: { rate: 655.957, symbol: 'FCFA', label: 'XOF (CFA)' },
  MAD: { rate: 10.85, symbol: 'DH', label: 'MAD (DH)' },
  DZD: { rate: 145.2, symbol: 'DA', label: 'DZD (DA)' },
};

/**
 * Libellés d'état traduits dans l'application (sans Google Translate).
 * « Neuf » seul est mal traduit par Google (ex. « Nine » en anglais) : ces
 * libellés courts sont donc localisés ici et marqués « notranslate ».
 */
const CONDITION_LABELS: Record<Language, Record<string, string>> = {
  fr: { All: 'Tous les états', Occasion: 'Occasion', Neuf: 'Neuf', 'Certifié / Garantie': 'Certifié / Garantie' },
  en: { All: 'All conditions', Occasion: 'Used', Neuf: 'New', 'Certifié / Garantie': 'Certified / Warranty' },
  de: { All: 'Alle Zustände', Occasion: 'Gebrauchtwagen', Neuf: 'Neufahrzeug', 'Certifié / Garantie': 'Zertifiziert / Garantie' },
  es: { All: 'Todos los estados', Occasion: 'Ocasión', Neuf: 'Nuevo', 'Certifié / Garantie': 'Certificado / Garantía' },
  pt: { All: 'Todos os estados', Occasion: 'Usado', Neuf: 'Novo', 'Certifié / Garantie': 'Certificado / Garantia' },
  nl: { All: 'Alle voorwaarden', Occasion: 'Tweedehands', Neuf: 'Nieuw', 'Certifié / Garantie': 'Gecertificeerd / Garantie' },
};

/** Libellé du filtre « État » (champ de recherche). */
const CONDITION_FIELD_LABELS: Record<Language, string> = {
  fr: 'État',
  en: 'Condition',
  de: 'Zustand',
  es: 'Estado',
  pt: 'Estado',
  nl: 'Voorwaarde',
};

export function localizeConditionField(lang: Language = 'fr'): string {
  return CONDITION_FIELD_LABELS[lang] ?? CONDITION_FIELD_LABELS.fr;
}

export function localizeCondition(condition: string, lang: Language = 'fr'): string {
  return CONDITION_LABELS[lang]?.[condition] ?? condition;
}

/**
 * Catégories, carburants et boîtes : mêmes raisons que les états.
 * Google Translate rend « Coupé » par « Cut » / « Snee », « Break » par « Pauze »
 * et laisse « Essence » tel quel. Ces libellés sont localisés ici et marqués
 * « notranslate » à l'affichage.
 */
const CATEGORY_LABELS: Record<Language, Record<string, string>> = {
  fr: { All: 'Toutes', SUV: 'SUV', Berline: 'Berline', Coupé: 'Coupé', Cabriolet: 'Cabriolet', Break: 'Break', Citadine: 'Citadine', Utilitaire: 'Utilitaire', Supercar: 'Supercar' },
  en: { All: 'All', SUV: 'SUV', Berline: 'Sedan', Coupé: 'Coupé', Cabriolet: 'Convertible', Break: 'Estate', Citadine: 'City car', Utilitaire: 'Van', Supercar: 'Supercar' },
  de: { All: 'Alle', SUV: 'SUV', Berline: 'Limousine', Coupé: 'Coupé', Cabriolet: 'Cabriolet', Break: 'Kombi', Citadine: 'Kleinwagen', Utilitaire: 'Transporter', Supercar: 'Supersportwagen' },
  es: { All: 'Todas', SUV: 'SUV', Berline: 'Berlina', Coupé: 'Cupé', Cabriolet: 'Descapotable', Break: 'Familiar', Citadine: 'Urbano', Utilitaire: 'Furgoneta', Supercar: 'Superdeportivo' },
  pt: { All: 'Todas', SUV: 'SUV', Berline: 'Berlina', Coupé: 'Coupé', Cabriolet: 'Conversível', Break: 'Station wagon', Citadine: 'Citadino', Utilitaire: 'Furgão', Supercar: 'Superesportivo' },
  nl: { All: 'Alle', SUV: 'SUV', Berline: 'Sedan', Coupé: 'Coupé', Cabriolet: 'Cabriolet', Break: 'Stationwagen', Citadine: 'Stadsauto', Utilitaire: 'Bestelwagen', Supercar: 'Supercar' },
};

const FUEL_LABELS: Record<Language, Record<string, string>> = {
  fr: { All: 'Tous les carburants', Essence: 'Essence', Diesel: 'Diesel', Hybride: 'Hybride', Électrique: 'Électrique', GPL: 'GPL', Ethanol: 'Éthanol' },
  en: { All: 'All fuels', Essence: 'Petrol', Diesel: 'Diesel', Hybride: 'Hybrid', Électrique: 'Electric', GPL: 'LPG', Ethanol: 'Ethanol' },
  de: { All: 'Alle Kraftstoffe', Essence: 'Benzin', Diesel: 'Diesel', Hybride: 'Hybrid', Électrique: 'Elektro', GPL: 'Autogas', Ethanol: 'Ethanol' },
  es: { All: 'Todos los carburantes', Essence: 'Gasolina', Diesel: 'Diésel', Hybride: 'Híbrido', Électrique: 'Eléctrico', GPL: 'GLP', Ethanol: 'Etanol' },
  pt: { All: 'Todos os combustíveis', Essence: 'Gasolina', Diesel: 'Diesel', Hybride: 'Híbrido', Électrique: 'Elétrico', GPL: 'GPL', Ethanol: 'Etanol' },
  nl: { All: 'Alle brandstoffen', Essence: 'Benzine', Diesel: 'Diesel', Hybride: 'Hybride', Électrique: 'Elektrisch', GPL: 'LPG', Ethanol: 'Ethanol' },
};

const TRANSMISSION_LABELS: Record<Language, Record<string, string>> = {
  fr: { All: 'Toutes', Manuelle: 'Manuelle', Automatique: 'Automatique', Séquentielle: 'Séquentielle' },
  en: { All: 'All', Manuelle: 'Manual', Automatique: 'Automatic', Séquentielle: 'Sequential' },
  de: { All: 'Alle', Manuelle: 'Schaltgetriebe', Automatique: 'Automatik', Séquentielle: 'Sequenziell' },
  es: { All: 'Todas', Manuelle: 'Manual', Automatique: 'Automático', Séquentielle: 'Secuencial' },
  pt: { All: 'Todas', Manuelle: 'Manual', Automatique: 'Automática', Séquentielle: 'Sequencial' },
  nl: { All: 'Alle', Manuelle: 'Handgeschakeld', Automatique: 'Automatisch', Séquentielle: 'Sequentieel' },
};

export function localizeCategory(category: string, lang: Language = 'fr'): string {
  return CATEGORY_LABELS[lang]?.[category] ?? category;
}

export function localizeFuel(fuel: string, lang: Language = 'fr'): string {
  return FUEL_LABELS[lang]?.[fuel] ?? fuel;
}

export function localizeTransmission(transmission: string, lang: Language = 'fr'): string {
  return TRANSMISSION_LABELS[lang]?.[transmission] ?? transmission;
}

export function formatPrice(amountInEUR: number, currency: Currency = 'EUR'): string {
  const info = CURRENCY_RATES[currency] || CURRENCY_RATES.EUR;
  const num = typeof amountInEUR === 'number' && !isNaN(amountInEUR) ? amountInEUR : 0;
  const converted = num * info.rate;

  if (currency === 'XOF' || currency === 'DZD') {
    return `${Math.round(converted).toLocaleString('fr-FR')} ${info.symbol}`;
  }
  return `${Math.round(converted).toLocaleString('fr-FR')} ${info.symbol}`;
}

export function formatMileage(km: number, lang: Language = 'fr'): string {
  const val = typeof km === 'number' && !isNaN(km) ? km : 0;
  if (lang === 'en') {
    return `${val.toLocaleString('en-US')} km`;
  }
  return `${val.toLocaleString('fr-FR')} km`;
}

export function calculateMonthlyPayment(
  principalEUR: number,
  downPaymentEUR: number,
  interestRateAnnualPercent: number,
  months: number,
): number {
  const loanAmount = Math.max(0, principalEUR - downPaymentEUR);
  if (loanAmount <= 0) return 0;
  const monthlyRate = interestRateAnnualPercent / 100 / 12;
  if (monthlyRate <= 0) return loanAmount / months;

  const monthlyPayment =
    (loanAmount * monthlyRate * Math.pow(1 + monthlyRate, months)) / (Math.pow(1 + monthlyRate, months) - 1);
  return monthlyPayment;
}

export const DICTIONARY: Record<string, Record<string, string>> = {
  fr: {
    heroTitle: 'Trouvez la voiture de vos rêves au meilleur prix',
    heroSubtitle:
      'La plateforme de référence pour acheter, vendre et échanger vos véhicules neuf et occasion en toute sécurité.',
    searchPlaceholder: 'Marque, modèle, ou mot-clé...',
    searchBtn: 'Rechercher',
    allVehicles: 'Tous les véhicules',
    featured: 'Annonces Premium',
    newVehicles: 'Véhicules Neufs',
    usedVehicles: 'Occasion',
    categories: 'Catégories',
    brands: 'Marques populaires',
    filterBrand: 'Toutes les marques',
    filterCategory: 'Toutes les catégories',
    filterFuel: 'Carburant',
    filterTransmission: 'Boîte de vitesse',
    filterMaxPrice: 'Prix maximum',
    filterYear: 'Année min',
    filterCity: 'Ville / Région',
    filterSellerType: 'Type de vendeur',
    proSeller: 'Professionnel',
    privateSeller: 'Particulier',
    verifiedOnly: 'Annonces vérifiées uniquement',
    sortBy: 'Trier par',
    sortRecent: 'Plus récents',
    sortPriceAsc: 'Prix croissant',
    sortPriceDesc: 'Prix décroissant',
    sortViews: 'Plus consultés',
    contactSeller: 'Contacter le vendeur',
    liveChat: 'Chatter en direct',
    makeOffer: 'Faire une offre',
    call: 'Appeler',
    whatsapp: 'WhatsApp',
    loanCalculator: 'Calculateur de crédit',
    compare: 'Comparer',
    favorites: 'Favoris',
    dashboard: 'Tableau de bord',
    createListing: 'Publier une annonce',
    buyerRole: 'Acheteur',
    sellerRole: 'Vendeur Pro',
    adminRole: 'Administrateur',
    specs: 'Caractéristiques techniques',
    description: 'Description du véhicule',
    equipment: 'Équipements & Options',
    sellerInfo: 'À propos du vendeur',
    similarVehicles: 'Véhicules similaires',
    guarantee: 'Garantie & Contrôle',
    vinCode: 'Code VIN',
    views: 'vues',
    negotiable: 'Négociable',
    firmPrice: 'Prix ferme',
    verifiedListing: 'Annonce Vérifiée',
    premiumBadge: 'Sponsorisé Premium',
  },
  en: {
    heroTitle: 'Find your dream vehicle at the best price',
    heroSubtitle: 'The premier platform to buy, sell, and trade new and used cars with complete safety.',
    searchPlaceholder: 'Make, model, or keyword...',
    searchBtn: 'Search',
    allVehicles: 'All Vehicles',
    featured: 'Featured Listings',
    newVehicles: 'New Cars',
    usedVehicles: 'Used Cars',
    categories: 'Categories',
    brands: 'Popular Brands',
    filterBrand: 'All Makes',
    filterCategory: 'All Categories',
    filterFuel: 'Fuel Type',
    filterTransmission: 'Transmission',
    filterMaxPrice: 'Max Price',
    filterYear: 'Min Year',
    filterCity: 'City / Region',
    filterSellerType: 'Seller Type',
    proSeller: 'Dealer / Pro',
    privateSeller: 'Private Seller',
    verifiedOnly: 'Verified Only',
    sortBy: 'Sort by',
    sortRecent: 'Most Recent',
    sortPriceAsc: 'Price: Low to High',
    sortPriceDesc: 'Price: High to Low',
    sortViews: 'Most Viewed',
    contactSeller: 'Contact Seller',
    liveChat: 'Live Chat',
    makeOffer: 'Make an Offer',
    call: 'Call',
    whatsapp: 'WhatsApp',
    loanCalculator: 'Finance Calculator',
    compare: 'Compare',
    favorites: 'Favorites',
    dashboard: 'Dashboard',
    createListing: 'Post an Ad',
    buyerRole: 'Buyer',
    sellerRole: 'Pro Seller',
    adminRole: 'Admin',
    specs: 'Technical Specs',
    description: 'Vehicle Description',
    equipment: 'Features & Equipment',
    sellerInfo: 'About Seller',
    similarVehicles: 'Similar Cars',
    guarantee: 'Warranty & Inspection',
    vinCode: 'VIN Code',
    views: 'views',
    negotiable: 'Negotiable',
    firmPrice: 'Firm Price',
    verifiedListing: 'Verified Listing',
    premiumBadge: 'Featured Premium',
  },
  de: {
    heroTitle: 'Finden Sie Ihr Traumauto zum besten Preis',
    heroSubtitle: 'Die führende Plattform für den sicheren Kauf, Verkauf und Tausch von Neu- und Gebrauchtwagen.',
    searchPlaceholder: 'Marke, Modell oder Suchbegriff...',
    searchBtn: 'Suchen',
    allVehicles: 'Alle Fahrzeuge',
    featured: 'Premium-Angebote',
    newVehicles: 'Neuwagen',
    usedVehicles: 'Gebrauchtwagen',
    categories: 'Kategorien',
    brands: 'Beliebte Marken',
    filterBrand: 'Alle Marken',
    filterCategory: 'Alle Kategorien',
    filterFuel: 'Kraftstoff',
    filterTransmission: 'Getriebe',
    filterMaxPrice: 'Höchstpreis',
    filterYear: 'Mindestjahr',
    filterCity: 'Stadt / Region',
    filterSellerType: 'Verkäufertyp',
    proSeller: 'Händler / Gewerblich',
    privateSeller: 'Privatverkäufer',
    verifiedOnly: 'Nur geprüfte Angebote',
    sortBy: 'Sortieren nach',
    sortRecent: 'Neueste zuerst',
    sortPriceAsc: 'Preis aufsteigend',
    sortPriceDesc: 'Preis absteigend',
    sortViews: 'Meistgesehen',
    contactSeller: 'Verkäufer kontaktieren',
    liveChat: 'Live-Chat',
    makeOffer: 'Angebot machen',
    call: 'Anrufen',
    whatsapp: 'WhatsApp',
    loanCalculator: 'Finanzierungsrechner',
    compare: 'Vergleichen',
    favorites: 'Favoriten',
    dashboard: 'Dashboard',
    createListing: 'Anzeige aufgeben',
    buyerRole: 'Käufer',
    sellerRole: 'Händler',
    adminRole: 'Administrator',
    specs: 'Technische Daten',
    description: 'Fahrzeugbeschreibung',
    equipment: 'Ausstattung',
    sellerInfo: 'Über den Verkäufer',
    similarVehicles: 'Ähnliche Fahrzeuge',
    guarantee: 'Garantie & Prüfung',
    vinCode: 'Fahrgestellnummer (VIN)',
    views: 'Aufrufe',
    negotiable: 'Verhandelbar',
    firmPrice: 'Festpreis',
    verifiedListing: 'Geprüftes Inserat',
    premiumBadge: 'Premium',
  },
  es: {
    heroTitle: 'Encuentre el coche de sus sueños al mejor precio',
    heroSubtitle:
      'La plataforma líder para comprar, vender e intercambiar vehículos nuevos y de ocasión con total seguridad.',
    searchPlaceholder: 'Marca, modelo o palabra clave...',
    searchBtn: 'Buscar',
    allVehicles: 'Todos los vehículos',
    featured: 'Anuncios destacados',
    newVehicles: 'Vehículos nuevos',
    usedVehicles: 'De ocasión',
    categories: 'Categorías',
    brands: 'Marcas populares',
    filterBrand: 'Todas las marcas',
    filterCategory: 'Todas las categorías',
    filterFuel: 'Combustible',
    filterTransmission: 'Caja de cambios',
    filterMaxPrice: 'Precio máximo',
    filterYear: 'Año mín.',
    filterCity: 'Ciudad / Región',
    filterSellerType: 'Tipo de vendedor',
    proSeller: 'Profesional',
    privateSeller: 'Particular',
    verifiedOnly: 'Solo verificados',
    sortBy: 'Ordenar por',
    sortRecent: 'Más recientes',
    sortPriceAsc: 'Precio ascendente',
    sortPriceDesc: 'Precio descendente',
    sortViews: 'Más vistos',
    contactSeller: 'Contactar al vendedor',
    liveChat: 'Chat en vivo',
    makeOffer: 'Hacer una oferta',
    call: 'Llamar',
    whatsapp: 'WhatsApp',
    loanCalculator: 'Calculadora de financiación',
    compare: 'Comparar',
    favorites: 'Favoritos',
    dashboard: 'Panel de control',
    createListing: 'Publicar anuncio',
    buyerRole: 'Comprador',
    sellerRole: 'Vendedor',
    adminRole: 'Admin',
    specs: 'Ficha técnica',
    description: 'Descripción del vehículo',
    equipment: 'Equipamiento',
    sellerInfo: 'Sobre el vendedor',
    similarVehicles: 'Vehículos similares',
    guarantee: 'Garantía e inspección',
    vinCode: 'Código VIN',
    views: 'visitas',
    negotiable: 'Negociable',
    firmPrice: 'Precio fijo',
    verifiedListing: 'Anuncio verificado',
    premiumBadge: 'Destacado',
  },
  pt: {
    heroTitle: 'Encontre o carro dos seus sonhos ao melhor preço',
    heroSubtitle:
      'A plataforma de referência para comprar, vender e trocar veículos novos e usados com total segurança.',
    searchPlaceholder: 'Marca, modelo ou palavra-chave...',
    searchBtn: 'Pesquisar',
    allVehicles: 'Todos os veículos',
    featured: 'Anúncios em destaque',
    newVehicles: 'Veículos novos',
    usedVehicles: 'Usados',
    categories: 'Categorias',
    brands: 'Marcas populares',
    filterBrand: 'Todas as marcas',
    filterCategory: 'Todas as categorias',
    filterFuel: 'Combustível',
    filterTransmission: 'Caixa de velocidades',
    filterMaxPrice: 'Preço máximo',
    filterYear: 'Ano mín.',
    filterCity: 'Cidade / Região',
    filterSellerType: 'Tipo de vendedor',
    proSeller: 'Profissional',
    privateSeller: 'Particular',
    verifiedOnly: 'Apenas verificados',
    sortBy: 'Ordenar por',
    sortRecent: 'Mais recentes',
    sortPriceAsc: 'Preço crescente',
    sortPriceDesc: 'Preço decrescente',
    sortViews: 'Mais vistos',
    contactSeller: 'Contactar vendedor',
    liveChat: 'Chat ao vivo',
    makeOffer: 'Fazer uma proposta',
    call: 'Ligar',
    whatsapp: 'WhatsApp',
    loanCalculator: 'Simulador de financiamento',
    compare: 'Comparar',
    favorites: 'Favoritos',
    dashboard: 'Painel',
    createListing: 'Criar anúncio',
    buyerRole: 'Comprador',
    sellerRole: 'Vendedor',
    adminRole: 'Admin',
    specs: 'Ficha técnica',
    description: 'Descrição do veículo',
    equipment: 'Equipamentos',
    sellerInfo: 'Sobre o vendedor',
    similarVehicles: 'Veículos similares',
    guarantee: 'Garantia e inspeção',
    vinCode: 'Código VIN',
    views: 'visualizações',
    negotiable: 'Negociável',
    firmPrice: 'Preço fixo',
    verifiedListing: 'Anúncio verificado',
    premiumBadge: 'Destaque',
  },
  nl: {
    heroTitle: 'Vind uw droomauto tegen de beste prijs',
    heroSubtitle: "Het toonaangevende platform om veilig nieuwe en tweedehands auto's te kopen, verkopen en inruilen.",
    searchPlaceholder: 'Merk, model of trefwoord...',
    searchBtn: 'Zoeken',
    allVehicles: 'Alle voertuigen',
    featured: 'Premium advertenties',
    newVehicles: "Nieuwe auto's",
    usedVehicles: 'Tweedehands',
    categories: 'Categorieën',
    brands: 'Populaire merken',
    filterBrand: 'Alle merken',
    filterCategory: 'Alle categorieën',
    filterFuel: 'Brandstof',
    filterTransmission: 'Transmissie',
    filterMaxPrice: 'Maximumprijs',
    filterYear: 'Min. bouwjaar',
    filterCity: 'Stad / Regio',
    filterSellerType: 'Type verkoper',
    proSeller: 'Professioneel',
    privateSeller: 'Particulier',
    verifiedOnly: 'Alleen geverifieerd',
    sortBy: 'Sorteren op',
    sortRecent: 'Nieuwste eerst',
    sortPriceAsc: 'Prijs oplopend',
    sortPriceDesc: 'Prijs aflopend',
    sortViews: 'Meest bekeken',
    contactSeller: 'Contact opnemen',
    liveChat: 'Live chat',
    makeOffer: 'Bod uitbrengen',
    call: 'Bellen',
    whatsapp: 'WhatsApp',
    loanCalculator: 'Financieringscalculator',
    compare: 'Vergelijken',
    favorites: 'Favorieten',
    dashboard: 'Dashboard',
    createListing: 'Advertentie plaatsen',
    buyerRole: 'Koper',
    sellerRole: 'Verkoper',
    adminRole: 'Beheerder',
    specs: 'Specificaties',
    description: 'Voertuigomschrijving',
    equipment: 'Opties & Accessoires',
    sellerInfo: 'Over de verkoper',
    similarVehicles: 'Vergelijkbare voertuigen',
    guarantee: 'Garantie & Inspectie',
    vinCode: 'Chassisnummer (VIN)',
    views: 'weergaven',
    negotiable: 'Onderhandelbaar',
    firmPrice: 'Vaste prijs',
    verifiedListing: 'Geverifieerde advertentie',
    premiumBadge: 'Premium',
  },
};
