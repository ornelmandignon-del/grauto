import { Vehicle, Currency } from '../types';
import { formatPrice } from './formatters';
import { fetchFavoritePriceState, pushFavoritePriceState } from '../services/clientState';

export interface PriceDropLog {
  id: string;
  vehicleId: string;
  title: string;
  oldPrice: number;
  newPrice: number;
  dropAmount: number;
  dropPercentage: number;
  timestamp: number;
  image?: string;
  read?: boolean;
}

export interface FavoritePriceRecord {
  vehicleId: string;
  title: string;
  price: number;
  lastUpdated: number;
}

const FAV_PRICES_KEY = 'grautomobile_fav_vehicle_prices_v1';
const FAV_DROP_LOGS_KEY = 'grautomobile_fav_price_drop_logs_v1';
const FAVORITES_SET_KEY = 'grautomobile_favorites_ids_v1';

function readFavoritePriceRecords(): Record<string, FavoritePriceRecord> {
  try {
    const raw = localStorage.getItem(FAV_PRICES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.error('Failed to parse favorite price records:', err);
  }
  return {};
}

let priceStatePushTimer: ReturnType<typeof setTimeout> | null = null;

function schedulePriceStatePush(
  prices?: Record<string, FavoritePriceRecord>,
  logs?: PriceDropLog[],
): void {
  if (typeof window === 'undefined') return;
  if (priceStatePushTimer) clearTimeout(priceStatePushTimer);
  priceStatePushTimer = setTimeout(() => {
    priceStatePushTimer = null;
    pushFavoritePriceState({
      prices: prices ?? readFavoritePriceRecords(),
      logs: logs ?? getStoredPriceDropLogs(),
    }).catch(() => {});
  }, 500);
}

/**
 * Loads persisted favorite vehicle IDs from localStorage
 */
export function getStoredFavoritesSet(): Set<string> {
  try {
    const raw = localStorage.getItem(FAVORITES_SET_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        return new Set(arr);
      }
    }
  } catch (err) {
    console.error('Failed to parse favorites from localStorage:', err);
  }
  return new Set(['veh-porsche-911-gt3', 'veh-bmw-m4-competition']);
}

/**
 * Saves favorite vehicle IDs into localStorage
 */
export function saveStoredFavoritesSet(favSet: Set<string>): void {
  try {
    const arr = Array.from(favSet);
    localStorage.setItem(FAVORITES_SET_KEY, JSON.stringify(arr));
  } catch (err) {
    console.error('Failed to save favorites to localStorage:', err);
  }
}

/**
 * Retrieves the history of favorite price drop logs from localStorage
 */
export function getStoredPriceDropLogs(): PriceDropLog[] {
  try {
    const raw = localStorage.getItem(FAV_DROP_LOGS_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return arr;
    }
  } catch (err) {
    console.error('Failed to parse price drop logs from localStorage:', err);
  }
  return [];
}

/**
 * Saves price drop logs array into localStorage
 */
export function saveStoredPriceDropLogs(logs: PriceDropLog[]): void {
  try {
    localStorage.setItem(FAV_DROP_LOGS_KEY, JSON.stringify(logs));
  } catch (err) {
    console.error('Failed to save price drop logs to localStorage:', err);
  }
  schedulePriceStatePush(undefined, logs);
}

/**
 * Clears stored price drop logs
 */
export function clearStoredPriceDropLogs(): void {
  try {
    localStorage.removeItem(FAV_DROP_LOGS_KEY);
  } catch (err) {
    console.error('Failed to clear price drop logs:', err);
  }
  schedulePriceStatePush(undefined, []);
}

/**
 * Marks a specific price drop log as read
 */
export function markPriceDropLogRead(logId: string): PriceDropLog[] {
  const current = getStoredPriceDropLogs();
  const updated = current.map((item) => (item.id === logId ? { ...item, read: true } : item));
  saveStoredPriceDropLogs(updated);
  return updated;
}

/**
 * Request permission for native browser notifications if supported
 */
export async function requestBrowserNotificationPermission(): Promise<boolean> {
  if (typeof window !== 'undefined' && 'Notification' in window) {
    if (Notification.permission === 'granted') {
      return true;
    }
    if (Notification.permission !== 'denied') {
      const permission = await Notification.requestPermission();
      return permission === 'granted';
    }
  }
  return false;
}

/**
 * Helper to display native browser desktop notification
 */
export function sendNativeBrowserNotification(title: string, body: string, iconUrl?: string) {
  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, {
        body,
        icon: iconUrl || '/favicon.ico',
        tag: `price-drop-${Date.now()}`,
      });
    } catch (err) {
      console.error('Error triggering browser Notification:', err);
    }
  }
}

/**
 * Main Service: Checks prices of all favorite vehicles against recorded prices in localStorage.
 * Detects price drops, updates localStorage state, and triggers browser alerts.
 */
export function checkFavoritePriceDrops(
  vehicles: Vehicle[],
  favoritesSet: Set<string>,
  currency: Currency = 'EUR',
): PriceDropLog[] {
  if (!vehicles || vehicles.length === 0) return [];

  // Load existing price map from localStorage
  let priceRecords: Record<string, FavoritePriceRecord> = {};
  try {
    const raw = localStorage.getItem(FAV_PRICES_KEY);
    if (raw) {
      priceRecords = JSON.parse(raw);
    }
  } catch (err) {
    console.error('Failed to parse favorite price records:', err);
  }

  const newDropLogs: PriceDropLog[] = [];
  const existingLogs = getStoredPriceDropLogs();

  // Inspect all vehicles currently in favorites
  vehicles.forEach((v) => {
    if (favoritesSet.has(v.id)) {
      const record = priceRecords[v.id];
      const currentPrice = v.price;

      if (record && record.price > currentPrice) {
        // Price dropped!
        const oldPrice = record.price;
        const dropAmount = oldPrice - currentPrice;
        const dropPercentage = Math.round((dropAmount / oldPrice) * 100);

        const newLog: PriceDropLog = {
          id: `fav-drop-${v.id}-${Date.now()}`,
          vehicleId: v.id,
          title: v.title,
          oldPrice,
          newPrice: currentPrice,
          dropAmount,
          dropPercentage,
          timestamp: Date.now(),
          image: v.images?.[0],
          read: false,
        };

        newDropLogs.push(newLog);

        // Send Native Browser Notification
        const notifTitle = `Baisse de prix sur votre favori`;
        const notifBody = `${v.title} a baissé de ${formatPrice(dropAmount, currency)} (-${dropPercentage}%). Nouveau prix : ${formatPrice(currentPrice, currency)}`;
        sendNativeBrowserNotification(notifTitle, notifBody, v.images?.[0]);
      }

      // Record/Update the vehicle price in localStorage
      priceRecords[v.id] = {
        vehicleId: v.id,
        title: v.title,
        price: currentPrice,
        lastUpdated: Date.now(),
      };
    }
  });

  // Save updated price records map back to localStorage
  try {
    localStorage.setItem(FAV_PRICES_KEY, JSON.stringify(priceRecords));
  } catch (err) {
    console.error('Failed to save updated favorite price records:', err);
  }

  // If new price drops were detected, append them to localStorage price drop logs
  let combinedLogs = existingLogs;
  if (newDropLogs.length > 0) {
    combinedLogs = [...newDropLogs, ...existingLogs].slice(0, 50); // Keep last 50
    saveStoredPriceDropLogs(combinedLogs);
  }
  schedulePriceStatePush(priceRecords, combinedLogs);

  return newDropLogs;
}

/** Fusionne les prix suivis et journaux de baisse stockés côté serveur. */
export async function hydrateFavoritePriceStateFromServer(): Promise<void> {
  const remote = await fetchFavoritePriceState();
  if (!remote) return;
  const localPrices = readFavoritePriceRecords();
  const mergedPrices: Record<string, FavoritePriceRecord> = { ...localPrices };
  let pricesChanged = false;
  for (const [vehicleId, record] of Object.entries(remote.prices || {})) {
    if (!record || typeof record.vehicleId !== 'string' || typeof record.price !== 'number') continue;
    const current = mergedPrices[vehicleId];
    if (!current || (record.lastUpdated || 0) > (current.lastUpdated || 0)) {
      mergedPrices[vehicleId] = record;
      pricesChanged = true;
    }
  }
  if (pricesChanged) {
    try {
      localStorage.setItem(FAV_PRICES_KEY, JSON.stringify(mergedPrices));
    } catch {}
  }

  const localLogs = getStoredPriceDropLogs();
  const seenIds = new Set(localLogs.map((log) => log.id));
  const mergedLogs = [...localLogs];
  let logsChanged = false;
  for (const log of remote.logs || []) {
    if (!log || typeof log.id !== 'string' || seenIds.has(log.id)) continue;
    mergedLogs.push(log);
    seenIds.add(log.id);
    logsChanged = true;
  }
  mergedLogs.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
  if (mergedLogs.length > 50) mergedLogs.length = 50;
  if (logsChanged) {
    try {
      localStorage.setItem(FAV_DROP_LOGS_KEY, JSON.stringify(mergedLogs));
    } catch {}
  }

  if (pricesChanged || logsChanged) {
    schedulePriceStatePush(mergedPrices, mergedLogs);
  }
}
