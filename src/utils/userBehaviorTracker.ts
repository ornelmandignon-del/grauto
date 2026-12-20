import { Vehicle, VehicleFilter, UserInterestRecord, SearchPreferenceEntry } from '../types';
import { pushClientBehavior, fetchClientBehavior } from '../services/clientState';

export interface ViewedVehicleRecord {
  id: string;
  brand: string;
  category: string;
  fuel: string;
  transmission?: string;
  price: number;
  powerHP: number;
  city?: string;
  timestamp: number;
}

export interface SearchRecord {
  query?: string;
  brand?: string;
  category?: string;
  fuel?: string;
  maxPrice?: number;
  timestamp: number;
}

export interface UserBehaviorProfile {
  viewedVehicles: ViewedVehicleRecord[];
  searches: SearchRecord[];
  favoriteIds: string[];
  comparedIds: string[];
  topBrands: { brand: string; count: number }[];
  topCategories: { category: string; count: number }[];
  topFuels: { fuel: string; count: number }[];
  averagePriceSeen: number;
  averagePowerSeen: number;
  lastActiveTimestamp: number;
}

const STORAGE_KEY = 'grautomobile_user_activity_v1';
export const INTERESTS_UPDATED_EVENT = 'grautomobile:interests-updated';

let lastSearchFingerprint = '';
let lastSearchTrackedAt = 0;

function emitInterestsUpdated(source: 'click' | 'search' | 'favorite' | 'merge') {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(INTERESTS_UPDATED_EVENT, { detail: { source, timestamp: Date.now() } }));
  }
}

export function getStoredUserBehavior(): {
  viewedVehicles: ViewedVehicleRecord[];
  searches: SearchRecord[];
  favoriteIds: string[];
  comparedIds: string[];
} {
  try {
    if (typeof window === 'undefined') {
      return { viewedVehicles: [], searches: [], favoriteIds: [], comparedIds: [] };
    }
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { viewedVehicles: [], searches: [], favoriteIds: [], comparedIds: [] };
    }
    const parsed = JSON.parse(raw);
    return {
      viewedVehicles: Array.isArray(parsed.viewedVehicles) ? parsed.viewedVehicles : [],
      searches: Array.isArray(parsed.searches) ? parsed.searches : [],
      favoriteIds: Array.isArray(parsed.favoriteIds) ? parsed.favoriteIds : [],
      comparedIds: Array.isArray(parsed.comparedIds) ? parsed.comparedIds : [],
    };
  } catch (err) {
    console.error('Failed to parse user behavior:', err);
    return { viewedVehicles: [], searches: [], favoriteIds: [], comparedIds: [] };
  }
}

let behaviorPushTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleBehaviorPush(data: {
  viewedVehicles: ViewedVehicleRecord[];
  searches: SearchRecord[];
  favoriteIds: string[];
  comparedIds: string[];
}) {
  if (typeof window === 'undefined') return;
  if (behaviorPushTimer) clearTimeout(behaviorPushTimer);
  behaviorPushTimer = setTimeout(() => {
    behaviorPushTimer = null;
    pushClientBehavior(data).catch(() => {});
  }, 500);
}

function saveUserBehavior(data: {
  viewedVehicles: ViewedVehicleRecord[];
  searches: SearchRecord[];
  favoriteIds: string[];
  comparedIds: string[];
}) {
  try {
    if (typeof window === 'undefined') return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    scheduleBehaviorPush(data);
  } catch (err) {
    console.error('Failed to save user behavior:', err);
  }
}

/** Fusionne le suivi comportemental stocké côté serveur avec le suivi local. */
export async function hydrateUserBehaviorFromServer(): Promise<boolean> {
  const remote = await fetchClientBehavior();
  if (!remote) return false;
  const current = getStoredUserBehavior();
  let changed = false;

  const viewsById = new Map(current.viewedVehicles.map((item) => [item.id, item]));
  for (const item of remote.viewedVehicles || []) {
    if (!item || typeof item.id !== 'string') continue;
    const existing = viewsById.get(item.id);
    if (!existing || (item.timestamp || 0) > (existing.timestamp || 0)) {
      viewsById.set(item.id, item);
      changed = true;
    }
  }
  current.viewedVehicles = Array.from(viewsById.values())
    .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))
    .slice(0, 50);

  const searchesByTimestamp = new Map(current.searches.map((item) => [item.timestamp, item]));
  for (const item of remote.searches || []) {
    if (!item || typeof item.timestamp !== 'number' || searchesByTimestamp.has(item.timestamp)) continue;
    searchesByTimestamp.set(item.timestamp, item);
    changed = true;
  }
  current.searches = Array.from(searchesByTimestamp.values())
    .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))
    .slice(0, 30);

  const favoriteIds = Array.from(new Set([...current.favoriteIds, ...(remote.favoriteIds || [])])).slice(0, 100);
  if (favoriteIds.length !== current.favoriteIds.length) {
    current.favoriteIds = favoriteIds;
    changed = true;
  }
  const comparedIds = Array.from(new Set([...current.comparedIds, ...(remote.comparedIds || [])])).slice(0, 20);
  if (comparedIds.length !== current.comparedIds.length) {
    current.comparedIds = comparedIds;
    changed = true;
  }

  if (changed) {
    saveUserBehavior(current);
    emitInterestsUpdated('merge');
  }
  return changed;
}

export function trackVehicleView(vehicle: Vehicle): void {
  if (!vehicle || !vehicle.id) return;
  const current = getStoredUserBehavior();

  const filteredViews = current.viewedVehicles.filter((v) => v.id !== vehicle.id);
  const newRecord: ViewedVehicleRecord = {
    id: vehicle.id,
    brand: vehicle.specs?.brand || vehicle.title.split(' ')[0] || 'Autre',
    category: vehicle.category || 'Berline',
    fuel: vehicle.specs?.fuel || 'Essence',
    transmission: vehicle.specs?.transmission,
    price: vehicle.price || 0,
    powerHP: vehicle.specs?.powerHP || 0,
    city: vehicle.location?.city,
    timestamp: Date.now(),
  };

  current.viewedVehicles = [newRecord, ...filteredViews].slice(0, 50);
  saveUserBehavior(current);
  emitInterestsUpdated('click');
}

export function trackSearch(filters: VehicleFilter): void {
  if (!filters) return;
  const hasSearchIntent =
    Boolean(filters.searchQuery?.trim()) ||
    Boolean(filters.brand && filters.brand !== 'All') ||
    Boolean(filters.category && filters.category !== 'All') ||
    Boolean(filters.fuel && filters.fuel !== 'All') ||
    Boolean(filters.maxPrice && filters.maxPrice > 0);

  if (!hasSearchIntent) return;

  const fingerprint = JSON.stringify({
    q: filters.searchQuery?.trim() || '',
    b: filters.brand !== 'All' ? filters.brand : '',
    c: filters.category !== 'All' ? filters.category : '',
    f: filters.fuel !== 'All' ? filters.fuel : '',
    p: filters.maxPrice || 0,
  });

  const now = Date.now();
  if (fingerprint === lastSearchFingerprint && now - lastSearchTrackedAt < 10000) {
    return;
  }
  lastSearchFingerprint = fingerprint;
  lastSearchTrackedAt = now;

  const current = getStoredUserBehavior();
  const searchRecord: SearchRecord = {
    ...(filters.searchQuery?.trim() ? { query: filters.searchQuery.trim().slice(0, 100) } : {}),
    ...(filters.brand && filters.brand !== 'All' ? { brand: filters.brand.slice(0, 50) } : {}),
    ...(filters.category && filters.category !== 'All' ? { category: filters.category.slice(0, 40) } : {}),
    ...(filters.fuel && filters.fuel !== 'All' ? { fuel: filters.fuel.slice(0, 30) } : {}),
    ...(filters.maxPrice && filters.maxPrice > 0 ? { maxPrice: Number(filters.maxPrice) } : {}),
    timestamp: now,
  };

  current.searches = [searchRecord, ...current.searches].slice(0, 30);
  saveUserBehavior(current);
  emitInterestsUpdated('search');
}

export function trackFavoriteIds(ids: Set<string> | string[]): void {
  const current = getStoredUserBehavior();
  const nextFavs = Array.from(ids).slice(0, 100);
  const changed =
    nextFavs.length !== current.favoriteIds.length || nextFavs.some((id, idx) => current.favoriteIds[idx] !== id);
  if (!changed) return;

  current.favoriteIds = nextFavs;
  saveUserBehavior(current);
  emitInterestsUpdated('favorite');
}

export function trackCompareIds(ids: Set<string> | string[]): void {
  const current = getStoredUserBehavior();
  current.comparedIds = Array.from(ids).slice(0, 20);
  saveUserBehavior(current);
}

export function buildUserBehaviorProfile(): UserBehaviorProfile {
  const { viewedVehicles, searches, favoriteIds, comparedIds } = getStoredUserBehavior();

  const brandCounts: Record<string, number> = {};
  const categoryCounts: Record<string, number> = {};
  const fuelCounts: Record<string, number> = {};

  let totalPrice = 0;
  let totalPower = 0;
  let priceCount = 0;
  let powerCount = 0;

  viewedVehicles.forEach((v) => {
    if (v.brand) brandCounts[v.brand] = (brandCounts[v.brand] || 0) + 3;
    if (v.category) categoryCounts[v.category] = (categoryCounts[v.category] || 0) + 3;
    if (v.fuel) fuelCounts[v.fuel] = (fuelCounts[v.fuel] || 0) + 3;

    if (v.price > 0) {
      totalPrice += v.price;
      priceCount++;
    }
    if (v.powerHP > 0) {
      totalPower += v.powerHP;
      powerCount++;
    }
  });

  searches.forEach((s) => {
    if (s.brand) brandCounts[s.brand] = (brandCounts[s.brand] || 0) + 2;
    if (s.category) categoryCounts[s.category] = (categoryCounts[s.category] || 0) + 2;
    if (s.fuel) fuelCounts[s.fuel] = (fuelCounts[s.fuel] || 0) + 2;
  });

  const topBrands = Object.entries(brandCounts)
    .map(([brand, count]) => ({ brand, count }))
    .sort((a, b) => b.count - a.count);

  const topCategories = Object.entries(categoryCounts)
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count);

  const topFuels = Object.entries(fuelCounts)
    .map(([fuel, count]) => ({ fuel, count }))
    .sort((a, b) => b.count - a.count);

  const averagePriceSeen = priceCount > 0 ? Math.round(totalPrice / priceCount) : 0;
  const averagePowerSeen = powerCount > 0 ? Math.round(totalPower / powerCount) : 0;

  const lastActiveTimestamp = Math.max(viewedVehicles[0]?.timestamp || 0, searches[0]?.timestamp || 0, Date.now());

  return {
    viewedVehicles,
    searches,
    favoriteIds,
    comparedIds,
    topBrands,
    topCategories,
    topFuels,
    averagePriceSeen,
    averagePowerSeen,
    lastActiveTimestamp,
  };
}

export function buildUserInterestRecord(userId: string): UserInterestRecord {
  const profile = buildUserBehaviorProfile();
  const clickedVehicleIds = Array.from(new Set([...profile.viewedVehicles.map((v) => v.id), ...profile.favoriteIds]))
    .filter((id) => typeof id === 'string' && id.trim().length > 0)
    .map((id) => id.slice(0, 64))
    .slice(0, 50);

  const searchPreferences: SearchPreferenceEntry[] = profile.searches.slice(0, 30).map((s) => {
    const clean: SearchPreferenceEntry = { timestamp: Number(s.timestamp) || Date.now() };
    if (s.query) clean.query = String(s.query).slice(0, 100);
    if (s.brand) clean.brand = String(s.brand).slice(0, 50);
    if (s.category) clean.category = String(s.category).slice(0, 40);
    if (s.fuel) clean.fuel = String(s.fuel).slice(0, 30);
    if (typeof s.maxPrice === 'number' && s.maxPrice > 0) clean.maxPrice = Math.min(s.maxPrice, 50000000);
    return clean;
  });

  return {
    userId: userId.slice(0, 128),
    clickedVehicleIds,
    searchPreferences,
    preferredBrands: profile.topBrands.map((b) => b.brand.slice(0, 50)).slice(0, 30),
    preferredCategories: profile.topCategories.map((c) => c.category.slice(0, 40)).slice(0, 30),
    preferredFuels: profile.topFuels.map((f) => f.fuel.slice(0, 30)).slice(0, 20),
    avgPriceSeen: Math.max(0, Math.min(profile.averagePriceSeen, 50000000)),
    avgPowerSeen: Math.max(0, Math.min(profile.averagePowerSeen, 5000)),
    totalInteractions: Math.min(
      profile.viewedVehicles.length + profile.searches.length + profile.favoriteIds.length,
      100000,
    ),
    updatedAt: new Date().toISOString(),
  };
}

export function mergeRemoteUserInterests(remote: Partial<UserInterestRecord>, catalog: Vehicle[] = []): boolean {
  if (!remote) return false;
  const current = getStoredUserBehavior();
  let changed = false;

  if (Array.isArray(remote.clickedVehicleIds)) {
    const existingIds = new Set(current.viewedVehicles.map((v) => v.id));
    for (const id of remote.clickedVehicleIds) {
      if (typeof id === 'string' && !existingIds.has(id)) {
        const matchedVehicle = catalog.find((v) => v.id === id);
        if (matchedVehicle) {
          current.viewedVehicles.push({
            id: matchedVehicle.id,
            brand: matchedVehicle.specs?.brand || 'Autre',
            category: matchedVehicle.category || 'Berline',
            fuel: matchedVehicle.specs?.fuel || 'Essence',
            price: matchedVehicle.price || 0,
            powerHP: matchedVehicle.specs?.powerHP || 0,
            timestamp: Date.now() - 60000,
          });
          existingIds.add(id);
          changed = true;
        }
      }
    }
    current.viewedVehicles = current.viewedVehicles.slice(0, 50);
  }

  if (Array.isArray(remote.searchPreferences)) {
    const existingTimestamps = new Set(current.searches.map((s) => s.timestamp));
    for (const entry of remote.searchPreferences) {
      if (entry && entry.timestamp && !existingTimestamps.has(entry.timestamp)) {
        current.searches.push(entry);
        existingTimestamps.add(entry.timestamp);
        changed = true;
      }
    }
    current.searches.sort((a, b) => b.timestamp - a.timestamp);
    current.searches = current.searches.slice(0, 30);
  }

  if (changed) {
    saveUserBehavior(current);
    emitInterestsUpdated('merge');
  }
  return changed;
}
