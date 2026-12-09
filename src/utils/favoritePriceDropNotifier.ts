import { Vehicle, Currency } from '../types';
import { formatPrice } from './formatters';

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
  if (newDropLogs.length > 0) {
    const combinedLogs = [...newDropLogs, ...existingLogs].slice(0, 50); // Keep last 50
    saveStoredPriceDropLogs(combinedLogs);
  }

  return newDropLogs;
}
