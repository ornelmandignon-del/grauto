export type Role = 'buyer' | 'admin';

export type Language = 'fr' | 'en' | 'de' | 'es' | 'pt' | 'nl';

export type Currency = 'EUR' | 'USD' | 'XOF' | 'MAD' | 'DZD';

export type FuelType = 'Essence' | 'Diesel' | 'Hybride' | 'Électrique' | 'GPL' | 'Ethanol';

export type TransmissionType = 'Manuelle' | 'Automatique' | 'Séquentielle';

export type CategoryType = 'SUV' | 'Berline' | 'Coupé' | 'Cabriolet' | 'Break' | 'Citadine' | 'Utilitaire' | 'Supercar';

export interface CategoryItem {
  id: string;
  name: string;
  icon?: string;
  bgImg: string;
  count?: number;
  description?: string;
}

export type VehicleCondition = 'Neuf' | 'Occasion' | 'Certifié / Garantie';

export interface VehicleSpecs {
  brand: string;
  model: string;
  year: number;
  mileage: number; // in km
  fuel: FuelType;
  transmission: TransmissionType;
  powerHP: number;
  engineSize?: string;
  color: string;
  doors: number;
  seats: number;
  vin?: string;
  firstRegistrationDate?: string;
  warrantyMonths?: number;
  technicalInspectionDate?: string;
  co2Emissions?: number; // g/km
  fuelConsumption?: string; // e.g. "6.5 L/100km"
  previousOwners?: number;
}

export interface SellerProfile {
  id: string;
  name: string;
  type: 'particular' | 'professional';
  companyName?: string;
  avatar: string;
  rating: number; // 0 to 5
  reviewCount: number;
  phone: string;
  whatsapp?: string;
  email: string;
  verified: boolean;
  memberSince: string;
  location: {
    city: string;
    region: string;
    address?: string;
    lat?: number;
    lng?: number;
  };
  responseTimeMinutes: number;
}

export interface Vehicle {
  id: string;
  title: string;
  slug: string;
  price: number; // Base price in EUR
  originalPrice?: number; // For discount badge
  negotiable: boolean;
  condition: VehicleCondition;
  category: CategoryType;
  specs: VehicleSpecs;
  description: string;
  features: string[];
  images: string[];
  videoUrl?: string; // YouTube or MP4
  documents: {
    title: string;
    url: string;
    verified: boolean;
  }[];
  seller: SellerProfile;
  location: {
    city: string;
    region: string;
    country: string;
    zipCode?: string;
  };
  isPremium: boolean;
  isVerified: boolean;
  isExpertInspected?: boolean;
  expertInspectionDate?: string;
  certificationBadges?: string[];
  postedByRole?: Role;
  postedByAdmin?: boolean;
  status: 'active' | 'sold' | 'pending' | 'suspended';
  viewsCount: number;
  favoritesCount: number;
  createdAt: string;
  updatedAt: string;
  priceHistory?: {
    date: string;
    price: number;
  }[];
}

export interface VehicleFilter {
  searchQuery?: string;
  category?: CategoryType | 'All';
  brand?: string;
  model?: string;
  minPrice?: number;
  maxPrice?: number;
  minYear?: number;
  maxYear?: number;
  maxMileage?: number;
  fuel?: FuelType | 'All';
  transmission?: TransmissionType | 'All';
  condition?: VehicleCondition | 'All';
  sellerType?: 'all' | 'particular' | 'professional';
  city?: string;
  isPremiumOnly?: boolean;
  isVerifiedOnly?: boolean;
  sortBy?: 'recent' | 'price_asc' | 'price_desc' | 'views' | 'mileage_asc';
}

export interface MessageAttachment {
  id: string;
  type: 'image' | 'document' | 'location';
  url?: string;
  name?: string;
  size?: string;
  lat?: number;
  lng?: number;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderAvatar: string;
  text: string;
  timestamp: string;
  read: boolean;
  attachments?: MessageAttachment[];
  priceOffer?: {
    amount: number;
    status: 'pending' | 'accepted' | 'declined';
  };
}

export interface ChatConversation {
  id: string;
  vehicleId: string;
  vehicleTitle: string;
  vehicleImage: string;
  vehiclePrice: number;
  buyerId: string;
  // Rattachement de la conversation à un compte : survit à une recréation du compte.
  buyerEmail?: string;
  buyerName: string;
  buyerAvatar: string;
  sellerId: string;
  sellerName: string;
  sellerAvatar: string;
  lastMessage: string;
  lastMessageTimestamp: string;
  unreadCount: number;
  isOnline?: boolean;
  isTyping?: boolean;
  archived?: boolean;
  /** Date à laquelle l'acheteur a bloqué le contact (vendeur) de cette conversation. */
  blockedAt?: string;
  /** Canal choisi pour être prévenu des nouveaux messages (défaut : les deux). */
  notifyMethod?: 'email' | 'app' | 'both';
  /** Fréquence des notifications de nouveaux messages (défaut : immédiat). */
  notifyFrequency?: 'instant' | 'daily' | 'weekly';
  /** Nouveaux messages en attente pour un résumé e-mail quotidien ou hebdomadaire. */
  pendingMessageEvents?: MessageEmailEvent[];
  /** Date d'envoi prévue du résumé e-mail des nouveaux messages. */
  messageDigestDueAt?: string;
}

/** Nouveau message reçu en attente de résumé e-mail. */
export interface MessageEmailEvent {
  messageId: string;
  senderName: string;
  text: string;
  createdAt: string;
}

/** Signalement d'une conversation par son acheteur, traité par la modération admin. */
export interface ChatReport {
  id: string;
  conversationId: string;
  vehicleId: string;
  vehicleTitle: string;
  buyerId: string;
  buyerName: string;
  buyerEmail?: string;
  sellerId: string;
  sellerName: string;
  reason: string;
  details?: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
}

export interface Review {
  id: string;
  sellerId: string;
  authorName: string;
  authorAvatar: string;
  rating: number;
  comment: string;
  date: string;
  vehicleTitle?: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: 'message' | 'price_drop' | 'listing_approved' | 'offer' | 'system' | 'saved_search_match';
  timestamp: string;
  read: boolean;
  link?: string;
}

export interface AlertEmailEvent {
  type: 'price_drop' | 'new_search_match';
  vehicleId: string;
  vehicleTitle: string;
  vehicleUrl: string;
  oldPrice?: number;
  newPrice?: number;
  targetPrice?: number;
  searchTitle?: string;
  occurredAt: string;
}

export interface PriceAlert {
  id: string;
  /** Propriétaire : `user:<id>` (compte connecté) ou `device:<id>` (appareil). */
  ownerId?: string;
  type: 'vehicle_price_drop' | 'saved_search';
  vehicleId?: string;
  vehicleTitle?: string;
  vehicleImage?: string;
  currentPrice?: number;
  targetPrice?: number;
  searchTitle?: string;
  searchCriteria?: VehicleFilter;
  email: string;
  frequency: 'instant' | 'daily' | 'weekly';
  notifyMethod: 'email' | 'app' | 'both';
  createdAt: string;
  active: boolean;
  lastTriggeredAt?: string;
  /** Événements en attente pour le résumé e-mail quotidien ou hebdomadaire. */
  pendingEmailEvents?: AlertEmailEvent[];
  /** Date d'envoi prévue du résumé e-mail (fréquences daily/weekly). */
  emailDigestDueAt?: string;
}

export interface AlertNotification {
  id: string;
  /** Propriétaire de l'alerte à l'origine de la notification. */
  ownerId?: string;
  alertId: string;
  type: 'price_drop' | 'new_search_match';
  title: string;
  message: string;
  vehicleId: string;
  vehicleTitle: string;
  vehicleImage: string;
  oldPrice?: number;
  newPrice?: number;
  createdAt: string;
  read: boolean;
}

export interface DashboardStats {
  totalListings?: number;
  activeListings: number;
  soldListings?: number;
  totalViews: number;
  totalLeads?: number;
  leadsCount?: number;
  revenueEUR?: number;
  revenueEstimated?: number;
  inventoryValueEUR?: number;
  pendingVerifications?: number;
  monthlyViewsData?: { month: string; views: number; inquiries: number }[];
  categoryDistribution?: { name: string; value: number }[];
}

export interface SystemStats {
  totalUsers: number;
  activeSellers: number;
  totalVehicles: number;
  pendingVehicles: number;
  totalSalesVolume: number;
  reportedListings: number;
  recentActivity: { id: string; user: string; action: string; time: string }[];
}

export interface Reservation {
  id: string;
  referenceCode: string;
  vehicleId: string;
  vehicleTitle: string;
  vehicleImage: string;
  vehiclePrice: number;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  buyerAddress: string;
  carteGriseAddress: string;
  status: 'pending' | 'validated' | 'cancelled';
  createdAt: string;

  orderFormContent?: string;
  salesContractContent?: string;

  emailSubject?: string;
  emailBody?: string;
  emailSent?: boolean;
}

export interface UserFeedback {
  id: string;
  rating: number; // 1 to 5
  comment: string;
  role?: Role;
  category?: 'general' | 'navigation' | 'catalog' | 'pricing' | 'speed';
  createdAt: string;
}

export interface SearchPreferenceEntry {
  query?: string;
  brand?: string;
  category?: string;
  fuel?: string;
  maxPrice?: number;
  timestamp: number;
}

export interface UserInterestRecord {
  userId: string;
  clickedVehicleIds: string[];
  searchPreferences: SearchPreferenceEntry[];
  preferredBrands: string[];
  preferredCategories: string[];
  preferredFuels: string[];
  avgPriceSeen: number;
  avgPowerSeen: number;
  totalInteractions: number;
  updatedAt: string;
}

export interface CollaborativeRecommendationItem {
  vehicle: Vehicle;
  matchScore: number;
  aiRationale: string;
  badgeText: string;
  peerMatchCount: number;
  collaborativeScore: number;
  contentScore: number;
  matchFactors: {
    brandMatch: boolean;
    categoryMatch: boolean;
    priceMatch: boolean;
    powerMatch: boolean;
    fuelMatch: boolean;
    peerClicked: boolean;
  };
}

export interface CollaborativeRecommendationResult {
  recommendations: CollaborativeRecommendationItem[];
  insights: {
    primaryPreference: string;
    budgetPreference: string;
    powerPreference: string;
    recommendedCount: number;
    aiPersonaSummary: string;
  };
  algorithm: 'collaborative_filtering' | 'content_fallback';
  totalProfilesAnalyzed: number;
  matchedPeerCount: number;
}

export interface PriceEstimateInput {
  make: string;
  model: string;
  year: number;
  mileage: number;
  fuel?: string;
  transmission?: string;
  powerHP?: number;
  category?: string;
  currentPrice?: number;
  excludeVehicleId?: string;
}

export interface PriceEstimateComparable {
  id: string;
  title: string;
  brand: string;
  model: string;
  year: number;
  mileage: number;
  price: number;
  similarityPercent: number;
}

export interface PriceEstimateResult {
  minFairPrice: number;
  recommendedPrice: number;
  maxFairPrice: number;
  confidenceScore: number;
  confidenceLabel: 'Haute précision' | 'Confiance modérée' | 'Estimation indicative';
  directMatchesCount: number;
  totalDatabaseScanned: number;
  matchBasis: 'exact_model' | 'brand_segment' | 'category_segment' | 'market_baseline';
  marketPosition?: 'good_deal' | 'fair_price' | 'above_market';
  deltaFromRecommendedPercent?: number;
  factors: {
    yearImpactPercent: number;
    mileageImpactPercent: number;
    avgComparableYear: number;
    avgComparableMileage: number;
    segmentBaselinePrice: number;
  };
  comparables: PriceEstimateComparable[];
  summaryText: string;
}
