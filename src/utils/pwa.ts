/**
 * PWA GRAUTOMOBILE : enregistrement du service worker et invitation d'installation
 * (Android / Chrome via l'événement « beforeinstallprompt »).
 */

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const INSTALLED_KEY = 'grauto:pwa-installed';

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let started = false;
const listeners = new Set<() => void>();
const updateListeners = new Set<() => void>();
let updateWaiting = false;
let updateAccepted = false;
let reloading = false;

function notify() {
  listeners.forEach((listener) => listener());
}

export function isPwaStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as { standalone?: boolean }).standalone === true
  );
}

/** L'application a été installée (mode autonome ou souvenir laissé dans le navigateur). */
export function isPwaInstalled(): boolean {
  if (isPwaStandalone()) return true;
  try {
    return localStorage.getItem(INSTALLED_KEY) === '1';
  } catch {
    return false;
  }
}

function rememberInstalled(): void {
  try {
    localStorage.setItem(INSTALLED_KEY, '1');
  } catch {
    // Stockage indisponible (navigation privée, etc.) : on ignore.
  }
}

/** Oublie l'installation (application désinstallée) : la carte d'installation revient. */
export function forgetPwaInstalled(): void {
  try {
    localStorage.removeItem(INSTALLED_KEY);
  } catch {
    // Stockage indisponible (navigation privée, etc.) : on ignore.
  }
  notify();
}

/** L'installation est proposable tout de suite par le navigateur. */
export function canInstallPwa(): boolean {
  return deferredPrompt !== null;
}

/** Déclenche la boîte de dialogue d'installation native si elle est disponible. */
export async function promptPwaInstall(): Promise<boolean> {
  if (!deferredPrompt) return false;
  const event = deferredPrompt;
  deferredPrompt = null;
  notify();
  try {
    await event.prompt();
    const choice = await event.userChoice;
    return choice.outcome === 'accepted';
  } catch {
    return false;
  }
}

/** S'abonner aux changements de disponibilité de l'installation. */
export function subscribePwaInstall(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Un nouveau service worker attend pour prendre le relais. */
export function isPwaUpdateWaiting(): boolean {
  return updateWaiting;
}

/** S'abonner à l'arrivée d'une nouvelle version. */
export function subscribePwaUpdate(listener: () => void): () => void {
  updateListeners.add(listener);
  return () => updateListeners.delete(listener);
}

function notifyUpdate() {
  updateListeners.forEach((listener) => listener());
}

function reloadForUpdate(): void {
  if (reloading) return;
  reloading = true;
  window.location.reload();
}

/** Demande au nouveau service worker de prendre le relais, puis recharge la page. */
export function applyPwaUpdate(): void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    window.location.reload();
    return;
  }
  navigator.serviceWorker.ready
    .then((registration) => {
      const waiting = registration.waiting;
      if (!waiting) {
        reloadForUpdate();
        return;
      }
      updateAccepted = true;
      waiting.postMessage({ type: 'SKIP_WAITING' });
      // Filet de sécurité : recharge la page si « controllerchange » ne vient pas.
      window.setTimeout(() => {
        if (updateAccepted) reloadForUpdate();
      }, 3000);
    })
    .catch(() => reloadForUpdate());
}

/** À appeler une seule fois au démarrage de l'application. */
export function setupPwa(): void {
  if (started || typeof window === 'undefined') return;
  started = true;

  window.addEventListener('beforeinstallprompt', (event) => {
    // Empêche la mini-infobar du navigateur : on affiche notre propre bouton.
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    notify();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    rememberInstalled();
    notify();
  });

  // Application déjà installée : on garde le souvenir pour les onglets normaux.
  if (isPwaStandalone()) rememberInstalled();

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('/sw.js')
        .then((registration) => {
          const markWaiting = (worker: ServiceWorker | null | undefined) => {
            if (worker && worker.state === 'installed' && navigator.serviceWorker.controller) {
              updateWaiting = true;
              notifyUpdate();
            }
          };
          markWaiting(registration.waiting);
          registration.addEventListener('updatefound', () => {
            const newWorker = registration.installing;
            if (!newWorker) return;
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed') markWaiting(newWorker);
            });
          });
        })
        .catch((error) => {
          console.warn('Service worker non enregistré :', error);
        });

      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (updateAccepted) reloadForUpdate();
      });
    });
  }
}
