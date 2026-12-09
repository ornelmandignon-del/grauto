import { Vehicle, PriceEstimateInput, PriceEstimateResult, PriceEstimateComparable } from '../types';

function roundMarketPrice(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (value >= 25000) return Math.round(value / 500) * 500;
  if (value >= 10000) return Math.round(value / 250) * 250;
  return Math.round(value / 100) * 100;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function normalizeText(value: string | undefined): string {
  return (value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function computeModelTokenSimilarity(a: string, b: string): number {
  const normA = normalizeText(a);
  const normB = normalizeText(b);
  if (!normA || !normB) return 0;
  if (normA === normB) return 1;
  if (normA.includes(normB) || normB.includes(normA)) return 0.85;

  const tokensA = new Set(normA.split(/[\s\-_/]+/).filter(Boolean));
  const tokensB = new Set(normB.split(/[\s\-_/]+/).filter(Boolean));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;

  let intersection = 0;
  tokensA.forEach((t) => {
    if (tokensB.has(t)) intersection++;
  });
  const union = new Set([...tokensA, ...tokensB]).size;
  return union > 0 ? intersection / union : 0;
}

const BRAND_SEGMENT_BASELINES: Record<string, number> = {
  porsche: 145000,
  ferrari: 245000,
  lamborghini: 265000,
  bmw: 62000,
  mercedes: 68000,
  'mercedes-benz': 68000,
  audi: 64000,
  tesla: 58000,
  'land rover': 88000,
  volkswagen: 32000,
  peugeot: 26000,
  renault: 22000,
  citroen: 21000,
  toyota: 29000,
  ford: 30000,
};

/**
 * Analyzes vehicle attributes (make, model, year, mileage, optional power/category/fuel)
 * against the existing database to suggest a fair market price range.
 */
export function estimateVehiclePrice(input: PriceEstimateInput, vehiclesDb: Vehicle[]): PriceEstimateResult {
  const currentYear = new Date().getFullYear();
  const make = (input.make || '').trim();
  const model = (input.model || '').trim();
  const year = clamp(Number(input.year) || currentYear - 2, 1960, currentYear + 1);
  const mileage = clamp(Number(input.mileage) || 0, 0, 1500000);
  const normMake = normalizeText(make);
  const normModel = normalizeText(model);
  const normCategory = normalizeText(input.category);
  const normFuel = normalizeText(input.fuel);
  const inputPower = Number(input.powerHP) || 0;

  const candidates = vehiclesDb.filter((v) => v && v.price > 0 && v.id !== input.excludeVehicleId);

  interface WeightedMatch {
    vehicle: Vehicle;
    weight: number;
    tier: 1 | 2 | 3;
    similarityPercent: number;
    adjustedPrice: number;
    yearImpactPct: number;
    mileageImpactPct: number;
  }

  const scoredMatches: WeightedMatch[] = [];

  for (const v of candidates) {
    const compMake = normalizeText(v.specs?.brand);
    const compModel = normalizeText(v.specs?.model);
    const compCat = normalizeText(v.category);
    const compFuel = normalizeText(v.specs?.fuel);
    const compYear = Number(v.specs?.year) || currentYear - 3;
    const compMileage = Number(v.specs?.mileage) || 25000;
    const compPower = Number(v.specs?.powerHP) || 0;

    const sameBrand =
      Boolean(normMake) && (compMake === normMake || compMake.includes(normMake) || normMake.includes(compMake));
    const modelSim = computeModelTokenSimilarity(normModel, compModel);
    const sameCategory = Boolean(normCategory) && compCat === normCategory;
    const sameFuel = Boolean(normFuel) && compFuel === normFuel;
    const powerClose =
      inputPower > 0 && compPower > 0
        ? Math.abs(inputPower - compPower) / Math.max(inputPower, compPower) <= 0.35
        : false;

    let tier: 1 | 2 | 3 | null = null;
    let weight = 0;

    if (sameBrand && modelSim >= 0.45) {
      tier = 1;
      weight = 0.75 + modelSim * 0.45;
    } else if (sameBrand) {
      tier = 2;
      weight = sameCategory ? 0.65 : 0.48;
    } else if (sameCategory || powerClose) {
      tier = 3;
      weight = (sameCategory ? 0.28 : 0.16) + (powerClose ? 0.16 : 0) + (sameFuel ? 0.08 : 0);
    }

    if (tier === null || weight <= 0) continue;

    if (sameFuel) weight += 0.08;

    // Proximity bonuses for year and mileage
    const yearDiff = year - compYear;
    const mileageDiffKm = compMileage - mileage; // positive => input has fewer km => worth more

    const yearImpactPct = clamp(yearDiff * 0.065, -0.35, 0.38);
    const mileageImpactPct = clamp((mileageDiffKm / 1000) * 0.0025, -0.32, 0.32);

    let powerAdjustPct = 0;
    if (inputPower > 0 && compPower > 0) {
      powerAdjustPct = clamp(((inputPower - compPower) / compPower) * 0.35, -0.25, 0.35);
    }

    const totalMultiplier = clamp(1 + yearImpactPct + mileageImpactPct + powerAdjustPct, 0.45, 1.85);
    const adjustedPrice = v.price * totalMultiplier;

    const similarityScore = clamp(
      Math.round(
        (tier === 1 ? 82 : tier === 2 ? 66 : 48) + modelSim * 12 + (sameFuel ? 4 : 0) - Math.abs(yearDiff) * 2,
      ),
      35,
      98,
    );

    scoredMatches.push({
      vehicle: v,
      weight,
      tier,
      similarityPercent: similarityScore,
      adjustedPrice,
      yearImpactPct: Math.round(yearImpactPct * 1000) / 10,
      mileageImpactPct: Math.round(mileageImpactPct * 1000) / 10,
    });
  }

  // Sort by tier ascending then weight descending
  scoredMatches.sort((a, b) => (a.tier !== b.tier ? a.tier - b.tier : b.weight - a.weight));

  const tier1Count = scoredMatches.filter((m) => m.tier === 1).length;
  const tier2Count = scoredMatches.filter((m) => m.tier === 2).length;
  const directMatchesCount = tier1Count + tier2Count;

  let matchBasis: PriceEstimateResult['matchBasis'] = 'market_baseline';
  if (tier1Count > 0) matchBasis = 'exact_model';
  else if (tier2Count > 0) matchBasis = 'brand_segment';
  else if (scoredMatches.length > 0) matchBasis = 'category_segment';

  let recommendedPrice = 0;
  let spreadRatio = 0.075;
  let avgYearImpact = 0;
  let avgMileageImpact = 0;
  let avgCompYear = year;
  let avgCompMileage = mileage;
  let segmentBaselinePrice = 0;
  let confidenceScore = 58;

  if (scoredMatches.length > 0) {
    // Focus on strongest tier matches if direct matches exist, else use top 5 weighted
    const activePool =
      tier1Count >= 1 ? scoredMatches.filter((m) => m.tier <= 2).slice(0, 5) : scoredMatches.slice(0, 5);

    const totalWeight = activePool.reduce((acc, m) => acc + m.weight, 0);
    const weightedAvgPrice = activePool.reduce((acc, m) => acc + m.adjustedPrice * m.weight, 0) / totalWeight;

    avgYearImpact =
      Math.round((activePool.reduce((acc, m) => acc + m.yearImpactPct * m.weight, 0) / totalWeight) * 10) / 10;
    avgMileageImpact =
      Math.round((activePool.reduce((acc, m) => acc + m.mileageImpactPct * m.weight, 0) / totalWeight) * 10) / 10;
    avgCompYear = Math.round(
      activePool.reduce((acc, m) => acc + (m.vehicle.specs?.year || currentYear) * m.weight, 0) / totalWeight,
    );
    avgCompMileage = Math.round(
      activePool.reduce((acc, m) => acc + (m.vehicle.specs?.mileage || 25000) * m.weight, 0) / totalWeight,
    );
    segmentBaselinePrice = roundMarketPrice(
      activePool.reduce((acc, m) => acc + m.vehicle.price * m.weight, 0) / totalWeight,
    );

    recommendedPrice = roundMarketPrice(weightedAvgPrice);

    // Compute price variance across pool to calibrate spread
    const meanRaw = weightedAvgPrice;
    const variance =
      activePool.reduce((acc, m) => acc + Math.pow((m.adjustedPrice - meanRaw) / Math.max(meanRaw, 1), 2), 0) /
      activePool.length;
    const stdDev = Math.sqrt(variance);
    spreadRatio = clamp(0.055 + stdDev * 0.45 + (tier1Count === 0 ? 0.025 : 0), 0.055, 0.14);

    confidenceScore = clamp(
      Math.round(
        (tier1Count >= 2 ? 88 : tier1Count === 1 ? 82 : tier2Count >= 1 ? 74 : 61) +
          Math.min(activePool.length * 2, 8) -
          stdDev * 25,
      ),
      45,
      96,
    );
  } else {
    // Complete fallback baseline when database has no brand/category overlap
    const brandBase = BRAND_SEGMENT_BASELINES[normMake] || 38000;
    const age = Math.max(0, currentYear - year);
    const yearFactor = Math.pow(0.93, Math.min(age, 15));
    const expectedKm = Math.max(10000, age * 15000 + 8000);
    const mileageFactor = clamp(1 - ((mileage - expectedKm) / 1000) * 0.0022, 0.55, 1.25);
    const powerBonus = inputPower > 200 ? 1 + clamp((inputPower - 200) / 900, 0, 0.85) : 1;

    segmentBaselinePrice = brandBase;
    recommendedPrice = roundMarketPrice(brandBase * yearFactor * mileageFactor * powerBonus);
    avgYearImpact = Math.round((yearFactor - 1) * 1000) / 10;
    avgMileageImpact = Math.round((mileageFactor - 1) * 1000) / 10;
    spreadRatio = 0.11;
    confidenceScore = 54;
  }

  const minFairPrice = roundMarketPrice(recommendedPrice * (1 - spreadRatio));
  const maxFairPrice = roundMarketPrice(recommendedPrice * (1 + spreadRatio));

  const confidenceLabel: PriceEstimateResult['confidenceLabel'] =
    confidenceScore >= 80 ? 'Haute précision' : confidenceScore >= 65 ? 'Confiance modérée' : 'Estimation indicative';

  let marketPosition: PriceEstimateResult['marketPosition'] | undefined;
  let deltaFromRecommendedPercent: number | undefined;
  if (input.currentPrice && input.currentPrice > 0 && recommendedPrice > 0) {
    const current = Number(input.currentPrice);
    deltaFromRecommendedPercent = Math.round(((current - recommendedPrice) / recommendedPrice) * 1000) / 10;
    if (current < minFairPrice) {
      marketPosition = 'good_deal';
    } else if (current <= maxFairPrice) {
      marketPosition = 'fair_price';
    } else {
      marketPosition = 'above_market';
    }
  }

  const comparables: PriceEstimateComparable[] = scoredMatches.slice(0, 3).map((m) => ({
    id: m.vehicle.id,
    title: m.vehicle.title,
    brand: m.vehicle.specs.brand,
    model: m.vehicle.specs.model,
    year: m.vehicle.specs.year,
    mileage: m.vehicle.specs.mileage,
    price: m.vehicle.price,
    similarityPercent: m.similarityPercent,
  }));

  const summaryText =
    matchBasis === 'exact_model'
      ? `Basé sur ${comparables.length} référence(s) directe(s) du catalogue (${make} ${model}) ajustée(s) selon l'année ${year} et ${mileage.toLocaleString('fr-FR')} km.`
      : matchBasis === 'brand_segment'
        ? `Basé sur des modèles ${make} comparables en catalogue, pondérés par année (${year}) et kilométrage (${mileage.toLocaleString('fr-FR')} km).`
        : matchBasis === 'category_segment'
          ? `Calculé par comparaison avec les véhicules de segment équivalent du catalogue (${candidates.length} annonces analysées).`
          : `Estimation de référence marché pour ${make || 'ce véhicule'} ${model} (${year}, ${mileage.toLocaleString('fr-FR')} km).`;

  return {
    minFairPrice,
    recommendedPrice,
    maxFairPrice,
    confidenceScore,
    confidenceLabel,
    directMatchesCount,
    totalDatabaseScanned: candidates.length,
    matchBasis,
    marketPosition,
    deltaFromRecommendedPercent,
    factors: {
      yearImpactPercent: avgYearImpact,
      mileageImpactPercent: avgMileageImpact,
      avgComparableYear: avgCompYear,
      avgComparableMileage: avgCompMileage,
      segmentBaselinePrice,
    },
    comparables,
    summaryText,
  };
}
