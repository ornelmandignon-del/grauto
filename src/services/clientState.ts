/**
 * Persistance serveur des données auparavant gardées seulement dans le
 * navigateur (localStorage). Le serveur reconnaît le compte connecté par la
 * session, ou l'appareil par l'en-tête `x-device-id`.
 *
 * Le localStorage reste un cache local : si le réseau échoue, l'application
 * continue de fonctionner avec ses données locales.
 */
import { getOrCreateDeviceId } from './deviceId';
import type { Reservation, UserFeedback } from '../types';
import type { BankDetails, Order4x } from '../utils/payment4x';
import type { PriceDropLog, FavoritePriceRecord } from '../utils/favoritePriceDropNotifier';
import type { ViewedVehicleRecord, SearchRecord } from '../utils/userBehaviorTracker';

export interface ClientPreferences {
  language?: string | null;
  recentSearches?: string[];
  updatedAt?: string | null;
}

export interface ClientBehaviorState {
  viewedVehicles: ViewedVehicleRecord[];
  searches: SearchRecord[];
  favoriteIds: string[];
  comparedIds: string[];
}

export interface ClientFavoritePriceState {
  prices: Record<string, FavoritePriceRecord>;
  logs: PriceDropLog[];
  updatedAt?: string | null;
}

export interface ActiveUser4x {
  name: string;
  email: string;
  phone: string;
  address: string;
}

export function getDeviceHeaders(): Record<string, string> {
  try {
    return { 'x-device-id': getOrCreateDeviceId() };
  } catch {
    return {};
  }
}

async function apiRequest<T>(
  url: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T | null> {
  try {
    const headers: Record<string, string> = {
      accept: 'application/json',
      ...getDeviceHeaders(),
    };
    let body: string | undefined;
    if (options.body !== undefined) {
      headers['content-type'] = 'application/json';
      body = JSON.stringify(options.body);
    }
    const response = await fetch(url, {
      method: options.method || 'GET',
      credentials: 'include',
      headers,
      body,
    });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

/** Enregistre l'identifiant de l'appareil côté serveur. */
export async function registerDevice(): Promise<void> {
  await apiRequest('/api/devices', {
    method: 'POST',
    body: { deviceId: getOrCreateDeviceId() },
  });
}

export async function fetchClientPreferences(): Promise<ClientPreferences | null> {
  return apiRequest<ClientPreferences>('/api/client/preferences');
}

export async function pushClientPreferences(patch: ClientPreferences): Promise<void> {
  await apiRequest('/api/client/preferences', { method: 'PUT', body: patch });
}

export async function fetchClientBehavior(): Promise<ClientBehaviorState | null> {
  const data = await apiRequest<{ state?: ClientBehaviorState }>('/api/client/behavior');
  return data?.state ?? null;
}

export async function pushClientBehavior(state: ClientBehaviorState): Promise<void> {
  await apiRequest('/api/client/behavior', { method: 'PUT', body: state });
}

export async function fetchFavoritePriceState(): Promise<ClientFavoritePriceState | null> {
  if (typeof window === 'undefined') return null;
  return apiRequest<ClientFavoritePriceState>('/api/client/favorite-price-drops');
}

export async function pushFavoritePriceState(state: {
  prices: Record<string, FavoritePriceRecord>;
  logs: PriceDropLog[];
}): Promise<void> {
  await apiRequest('/api/client/favorite-price-drops', { method: 'PUT', body: state });
}

export async function fetchActiveUser4x(): Promise<ActiveUser4x | null> {
  const data = await apiRequest<{ user?: ActiveUser4x | null }>('/api/4x/active-user');
  return data?.user ?? null;
}

export async function pushActiveUser4x(user: ActiveUser4x): Promise<void> {
  await apiRequest('/api/4x/active-user', { method: 'PUT', body: user });
}

export async function submitFeedback(feedback: UserFeedback): Promise<void> {
  await apiRequest('/api/feedback', { method: 'POST', body: feedback });
}

export async function fetchBankDetailsFromServer(): Promise<BankDetails | null> {
  const data = await apiRequest<{ bankDetails?: BankDetails | null }>('/api/4x/bank-details');
  return data?.bankDetails ?? null;
}

export async function saveBankDetailsToServer(details: BankDetails): Promise<void> {
  await apiRequest('/api/4x/bank-details', { method: 'PUT', body: details });
}

export async function fetch4xOrdersFromServer(): Promise<Order4x[] | null> {
  const data = await apiRequest<Order4x[]>('/api/4x/orders');
  return Array.isArray(data) ? data : null;
}

export async function create4xOrderOnServer(order: Order4x): Promise<void> {
  await apiRequest('/api/4x/orders', { method: 'POST', body: order });
}

export async function patch4xOrderOnServer(id: string, patch: Partial<Order4x>): Promise<void> {
  await apiRequest(`/api/4x/orders/${encodeURIComponent(id)}`, { method: 'PATCH', body: patch });
}

export async function fetchReservationsFromServer(): Promise<Reservation[] | null> {
  const data = await apiRequest<Reservation[]>('/api/reservations');
  return Array.isArray(data) ? data : null;
}

export async function createReservationOnServer(reservation: Reservation): Promise<void> {
  await apiRequest('/api/reservations', { method: 'POST', body: reservation });
}

export async function updateReservationOnServer(reservation: Reservation): Promise<void> {
  await apiRequest(`/api/reservations/${encodeURIComponent(reservation.id)}`, {
    method: 'PUT',
    body: reservation,
  });
}

export async function deleteReservationOnServer(id: string): Promise<void> {
  await apiRequest(`/api/reservations/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
