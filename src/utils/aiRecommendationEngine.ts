import { Vehicle, CollaborativeRecommendationResult, CollaborativeRecommendationItem } from '../types';
import { buildUserBehaviorProfile } from './userBehaviorTracker';

export interface RecommendedVehicleItem {
  vehicle: Vehicle;
  matchScore: number;
  aiRationale: string;
  badgeText: string;
  matchFactors: {
    brandMatch: boolean;
    categoryMatch: boolean;
    priceMatch: boolean;
    powerMatch: boolean;
    fuelMatch: boolean;
  };
}

export interface AIUserInsights {
  primaryPreference: string;
  budgetPreference: string;
  powerPreference: string;
  recommendedCount: number;
  aiPersonaSummary: string;
}

export function computeVehicleRecommendations(
  vehicles: Vehicle[],
  limit: number = 8,
): {
  recommendations: RecommendedVehicleItem[];
  insights: AIUserInsights;
} {
  const profile = buildUserBehaviorProfile();
  const {
    viewedVehicles,
    searches,
    favoriteIds,
    topBrands,
    topCategories,
    topFuels,
    averagePriceSeen,
    averagePowerSeen,
  } = profile;

  const topBrandName = topBrands[0]?.brand;
  const topCategoryName = topCategories[0]?.category;
  const topFuelName = topFuels[0]?.fuel;

  const scoredList: RecommendedVehicleItem[] = vehicles.map((vehicle) => {
    let score = 50;

    const brand = vehicle.specs?.brand || vehicle.title.split(' ')[0];
    const category = vehicle.category;
    const fuel = vehicle.specs?.fuel;
    const price = vehicle.price;
    const power = vehicle.specs?.powerHP || 0;

    let brandMatch = false;
    let categoryMatch = false;
    let priceMatch = false;
    let powerMatch = false;
    let fuelMatch = false;

    if (topBrandName && brand.toLowerCase().includes(topBrandName.toLowerCase())) {
      score += 22;
      brandMatch = true;
    } else if (topBrands.some((b) => brand.toLowerCase().includes(b.brand.toLowerCase()))) {
      score += 12;
      brandMatch = true;
    }

    if (topCategoryName && category.toLowerCase() === topCategoryName.toLowerCase()) {
      score += 20;
      categoryMatch = true;
    } else if (topCategories.some((c) => category.toLowerCase() === c.category.toLowerCase())) {
      score += 10;
      categoryMatch = true;
    }

    if (averagePriceSeen > 0 && price > 0) {
      const diffRatio = Math.abs(price - averagePriceSeen) / averagePriceSeen;
      if (diffRatio <= 0.15) {
        score += 18;
        priceMatch = true;
      } else if (diffRatio <= 0.35) {
        score += 10;
        priceMatch = true;
      }
    } else if (price > 0 && price <= 150000) {
      score += 5;
    }

    if (averagePowerSeen > 0 && power > 0) {
      const diffPower = Math.abs(power - averagePowerSeen) / averagePowerSeen;
      if (diffPower <= 0.2) {
        score += 15;
        powerMatch = true;
      }
    } else if (power >= 350) {
      score += 5;
    }

    if (topFuelName && fuel && fuel.toLowerCase() === topFuelName.toLowerCase()) {
      score += 10;
      fuelMatch = true;
    }

    if (favoriteIds.includes(vehicle.id)) {
      score += 10;
    }
    if (vehicle.isVerified || vehicle.isExpertInspected) {
      score += 5;
    }

    const finalScore = Math.min(99, Math.max(55, Math.round(score)));

    let aiRationale = '';
    let badgeText = `${finalScore}% Match`;

    if (brandMatch && categoryMatch) {
      aiRationale = `Basé sur votre intérêt marqué pour les ${category}s ${brand}.`;
      badgeText = `Haute Affinité (${finalScore}%)`;
    } else if (brandMatch && priceMatch) {
      aiRationale = `Correspond à votre budget moyen (~${price.toLocaleString()} €) et votre marque préférée ${brand}.`;
    } else if (categoryMatch && powerMatch) {
      aiRationale = `Puissance (${power} ch) et carrosserie ${category} adaptées à votre profil.`;
    } else if (priceMatch) {
      aiRationale = `Aligné sur votre gamme de prix moyenne de consultation.`;
    } else if (fuelMatch) {
      aiRationale = `Motorisation ${fuel} correspondant à vos filtres récents.`;
    } else {
      aiRationale = `Suggéré selon les tendances du catalogue et vos intérêts récents.`;
    }

    return {
      vehicle,
      matchScore: finalScore,
      aiRationale,
      badgeText,
      matchFactors: {
        brandMatch,
        categoryMatch,
        priceMatch,
        powerMatch,
        fuelMatch,
      },
    };
  });

  scoredList.sort((a, b) => b.matchScore - a.matchScore);
  const topRecs = scoredList.slice(0, limit);

  let primaryPref = topCategoryName || topBrandName || 'Polyvalent';
  if (topBrandName && topCategoryName) {
    primaryPref = `${topBrandName} (${topCategoryName})`;
  } else if (topBrandName) {
    primaryPref = topBrandName;
  }

  const budgetPref = averagePriceSeen > 0 ? `~${averagePriceSeen.toLocaleString()} €` : 'Tous budgets';
  const powerPref = averagePowerSeen > 0 ? `~${averagePowerSeen} ch` : 'Standard';

  let personaText = 'Basé sur les véhicules populaires et vos préférences détectées';
  if (viewedVehicles.length > 0 || searches.length > 0) {
    if (averagePowerSeen >= 400) {
      personaText = `Profil orienté Prestige & Haute Performance (${primaryPref})`;
    } else if (topCategoryName === 'SUV') {
      personaText = `Recherche orientée SUV & véhicules familiaux confort`;
    } else if (topCategoryName === 'Coupé' || topCategoryName === 'Cabriolet') {
      personaText = `Recherche axée GT, Coupé & plaisir de conduite`;
    } else {
      personaText = `Intérêt ciblé pour ${primaryPref} (${budgetPref})`;
    }
  }

  const insights: AIUserInsights = {
    primaryPreference: primaryPref,
    budgetPreference: budgetPref,
    powerPreference: powerPref,
    recommendedCount: topRecs.length,
    aiPersonaSummary: personaText,
  };

  return {
    recommendations: topRecs,
    insights,
  };
}

export function computeCollaborativeFallback(
  vehicles: Vehicle[],
  limit: number = 4,
): CollaborativeRecommendationResult {
  const base = computeVehicleRecommendations(vehicles, limit);
  const recommendations: CollaborativeRecommendationItem[] = base.recommendations.map((item) => ({
    vehicle: item.vehicle,
    matchScore: item.matchScore,
    aiRationale: item.aiRationale,
    badgeText: item.badgeText,
    peerMatchCount: 0,
    collaborativeScore: 0,
    contentScore: item.matchScore,
    matchFactors: {
      ...item.matchFactors,
      peerClicked: false,
    },
  }));

  return {
    recommendations,
    insights: base.insights,
    algorithm: 'content_fallback',
    totalProfilesAnalyzed: 1,
    matchedPeerCount: 0,
  };
}
