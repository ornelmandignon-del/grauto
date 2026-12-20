import { getOrCreateDeviceId } from './deviceId';
import { getDeviceHeaders } from './clientState';
import { UserInterestRecord, SearchPreferenceEntry, CollaborativeRecommendationResult, Vehicle } from '../types';
import {
  buildUserInterestRecord,
  mergeRemoteUserInterests,
  INTERESTS_UPDATED_EVENT,
} from '../utils/userBehaviorTracker';
import { computeCollaborativeFallback } from '../utils/aiRecommendationEngine';

let syncDebounceTimer: ReturnType<typeof setTimeout> | null = null;
let trackingListenerAttached = false;
let lastSyncedSignature = '';

let activeAccountUserId: string | null = null;

/** Renseigné par App à chaque changement de session Better Auth. */
export function setActiveAccountUserId(userId: string | null): void {
  activeAccountUserId = userId;
}

export function getActiveInterestsUserId(): string {
  return activeAccountUserId || getOrCreateDeviceId();
}

export function sanitizeUserInterestPayload(record: UserInterestRecord): UserInterestRecord {
  const cleanSearchPrefs: SearchPreferenceEntry[] = (record.searchPreferences || []).slice(0, 30).map((s) => {
    const item: SearchPreferenceEntry = {
      timestamp: Math.round(Number(s.timestamp) || Date.now()),
    };
    if (s.query) item.query = String(s.query).slice(0, 100);
    if (s.brand) item.brand = String(s.brand).slice(0, 50);
    if (s.category) item.category = String(s.category).slice(0, 40);
    if (s.fuel) item.fuel = String(s.fuel).slice(0, 30);
    if (typeof s.maxPrice === 'number' && s.maxPrice > 0) {
      item.maxPrice = Math.min(Math.round(s.maxPrice), 50000000);
    }
    return item;
  });

  return {
    userId: String(record.userId).slice(0, 128),
    clickedVehicleIds: Array.from(new Set(record.clickedVehicleIds || []))
      .map((id) => String(id).slice(0, 64))
      .slice(0, 50),
    searchPreferences: cleanSearchPrefs,
    preferredBrands: Array.from(new Set(record.preferredBrands || []))
      .map((b) => String(b).slice(0, 50))
      .slice(0, 30),
    preferredCategories: Array.from(new Set(record.preferredCategories || []))
      .map((c) => String(c).slice(0, 40))
      .slice(0, 30),
    preferredFuels: Array.from(new Set(record.preferredFuels || []))
      .map((f) => String(f).slice(0, 30))
      .slice(0, 20),
    avgPriceSeen: Math.max(0, Math.min(Number(record.avgPriceSeen) || 0, 50000000)),
    avgPowerSeen: Math.max(0, Math.min(Number(record.avgPowerSeen) || 0, 5000)),
    totalInteractions: Math.max(0, Math.min(Math.round(Number(record.totalInteractions) || 0), 100000)),
    updatedAt: (record.updatedAt || new Date().toISOString()).slice(0, 64),
  };
}

/**
 * Persists user search preferences and clicks to both Firestore (`user_interests`)
 * and the backend collaborative filtering store (`/api/user-interests`).
 */
export async function syncUserInterests(explicitUserId?: string): Promise<UserInterestRecord> {
  const userId = explicitUserId || getActiveInterestsUserId();
  const payload = sanitizeUserInterestPayload(buildUserInterestRecord(userId));

  const signature = JSON.stringify({
    u: payload.userId,
    c: payload.clickedVehicleIds,
    s: payload.searchPreferences.length,
    b: payload.preferredBrands,
    cat: payload.preferredCategories,
  });

  if (signature === lastSyncedSignature) {
    return payload;
  }
  lastSyncedSignature = signature;

  // 1. Sync to backend database (`userInterestsStore`) for server-side collaborative filtering
  fetch('/api/user-interests', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...getDeviceHeaders() },
    body: JSON.stringify(payload),
  }).catch((err) => {
    console.warn('Backend user_interests sync error:', err);
  });

  return payload;
}

/**
 * Loads persisted user_interests from Firestore and merges with local activity.
 */
export async function loadUserInterestsFromServer(
  userId: string,
  catalog: Vehicle[] = [],
): Promise<UserInterestRecord | null> {
  if (!userId) return null;

  try {
    const response = await fetch(`/api/user-interests/${encodeURIComponent(userId)}`, {
      credentials: 'include',
      headers: { ...getDeviceHeaders() },
    });
    if (!response.ok) return null;

    const payload = await response.json();
    const remoteData = (payload?.record ?? payload?.userInterests ?? payload) as Partial<UserInterestRecord> | null;

    if (!remoteData || typeof remoteData !== 'object') return null;

    mergeRemoteUserInterests(remoteData, catalog);
    const mergedPayload = sanitizeUserInterestPayload(buildUserInterestRecord(userId));
    fetch('/api/user-interests', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...getDeviceHeaders() },
      body: JSON.stringify(mergedPayload),
    }).catch(() => {});
    return mergedPayload;
  } catch {
    return null;
  }
}

/**
 * Attaches a global debounced tracker that syncs clicks & searches to `user_interests`.
 */
export function initUserInterestsTracking(): () => void {
  if (typeof window === 'undefined' || trackingListenerAttached) {
    return () => {};
  }

  const onInterestsUpdated = (ev: Event) => {
    const detail = (ev as CustomEvent)?.detail;
    const delayMs = detail?.source === 'search' ? 1200 : 350;

    if (syncDebounceTimer) {
      clearTimeout(syncDebounceTimer);
    }
    syncDebounceTimer = setTimeout(() => {
      syncUserInterests().catch(() => {});
    }, delayMs);
  };

  window.addEventListener(INTERESTS_UPDATED_EVENT, onInterestsUpdated);
  trackingListenerAttached = true;

  // Perform initial sync if any local activity already exists
  const initialRecord = buildUserInterestRecord(getActiveInterestsUserId());
  if (initialRecord.totalInteractions > 0) {
    syncUserInterests().catch(() => {});
  }

  return () => {
    window.removeEventListener(INTERESTS_UPDATED_EVENT, onInterestsUpdated);
    trackingListenerAttached = false;
    if (syncDebounceTimer) clearTimeout(syncDebounceTimer);
  };
}

/**
 * Fetches collaborative filtering recommendations from backend API,
 * falling back cleanly to local content-based scoring if offline.
 */
export async function fetchCollaborativeRecommendations(
  userId: string,
  vehicles: Vehicle[],
  limit: number = 4,
): Promise<CollaborativeRecommendationResult> {
  const localInterest = sanitizeUserInterestPayload(buildUserInterestRecord(userId));

  try {
    const res = await fetch('/api/recommendations/collaborative', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...getDeviceHeaders() },
      body: JSON.stringify({
        userId,
        userInterests: localInterest,
        limit,
      }),
    });

    if (res.ok) {
      const data = await res.json();
      if (data && Array.isArray(data.recommendations) && data.recommendations.length > 0) {
        return data as CollaborativeRecommendationResult;
      }
    }
  } catch (err) {
    console.warn('Collaborative recommendation API fallback:', err);
  }

  return computeCollaborativeFallback(vehicles, limit);
}
