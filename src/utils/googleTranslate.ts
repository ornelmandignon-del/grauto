import { Language } from '../types';

export interface LanguageOption {
  code: Language;
  label: string;
  name: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'fr', label: 'FR', name: 'Français' },
  { code: 'en', label: 'EN', name: 'English' },
  { code: 'de', label: 'DE', name: 'Deutsch' },
  { code: 'es', label: 'ES', name: 'Español' },
  { code: 'pt', label: 'PT', name: 'Português' },
  { code: 'nl', label: 'NL', name: 'Nederlands' },
];

const GOOGLE_COOKIE_NAME = 'googtrans';

/**
 * Ensures Google Translate script is injected and ready in DOM
 */
export function ensureGoogleTranslateScriptLoaded(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') {
      resolve(false);
      return;
    }

    // Define global callback if not yet defined
    if (!(window as any).googleTranslateElementInit) {
      (window as any).googleTranslateElementInit = () => {
        try {
          const w = window as any;
          if (w.google && w.google.translate && w.google.translate.TranslateElement) {
            new w.google.translate.TranslateElement(
              {
                pageLanguage: 'fr',
                includedLanguages: 'fr,en,de,es,pt,nl',
                autoDisplay: false,
              },
              'google_translate_element',
            );
          }
        } catch (err) {
          console.warn('Google Translate initialization:', err);
        }
      };
    }

    // Check if script already exists
    const existingScript = document.querySelector('script[src*="translate.google.com"]');
    if (existingScript) {
      resolve(true);
      return;
    }

    // Create container element if missing
    if (!document.getElementById('google_translate_element')) {
      const div = document.createElement('div');
      div.id = 'google_translate_element';
      document.body.appendChild(div);
    }

    const script = document.createElement('script');
    script.type = 'text/javascript';
    script.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
}

function setGoogleTranslateCookie(langCode: string) {
  try {
    const host = window.location.hostname;
    const cookieValue = langCode === 'fr' ? '/fr/fr' : `/fr/${langCode}`;

    // Set for root path
    document.cookie = `${GOOGLE_COOKIE_NAME}=${cookieValue}; path=/;`;

    // Set for current domain
    if (host && host !== 'localhost') {
      document.cookie = `${GOOGLE_COOKIE_NAME}=${cookieValue}; path=/; domain=${host};`;
      const parts = host.split('.');
      if (parts.length > 2) {
        const rootDomain = '.' + parts.slice(-2).join('.');
        document.cookie = `${GOOGLE_COOKIE_NAME}=${cookieValue}; path=/; domain=${rootDomain};`;
      }
    }
  } catch {
    // Ignore cookie write errors in restrictive environments
  }
}

/**
 * Automatically detect user's browser language from navigator
 */
export function detectBrowserLanguage(): Language {
  try {
    const navLanguages: readonly string[] =
      navigator.languages && navigator.languages.length > 0
        ? navigator.languages
        : [navigator.language || (navigator as { userLanguage?: string }).userLanguage || 'fr'];

    for (const rawLang of navLanguages) {
      if (!rawLang) continue;
      const normalized = rawLang.toLowerCase().trim();

      if (normalized.startsWith('fr')) return 'fr';
      if (normalized.startsWith('en')) return 'en';
      if (normalized.startsWith('de')) return 'de';
      if (normalized.startsWith('es')) return 'es';
      if (normalized.startsWith('pt')) return 'pt';
      if (normalized.startsWith('nl')) return 'nl';
    }
  } catch (err) {
    console.warn('Browser language detection error:', err);
  }

  return 'fr';
}

/**
 * Trigger Google Translate translation to the target language across the entire DOM
 */
export function applyGoogleTranslation(targetLang: Language): Promise<boolean> {
  return new Promise((resolve) => {
    // Save to localStorage
    try {
      localStorage.setItem('grauto_selected_language', targetLang);
    } catch {
      // Ignore
    }

    // Set document metadata
    document.documentElement.lang = targetLang;
    document.documentElement.dir = 'ltr';

    // Set Google Translate cookie
    setGoogleTranslateCookie(targetLang);

    // Make sure Google Translate is loaded
    ensureGoogleTranslateScriptLoaded().then(() => {
      // If target is French (original page language) and no translate was active
      if (targetLang === 'fr') {
        const select = document.querySelector<HTMLSelectElement>('.goog-te-combo');
        if (select) {
          select.value = '';
          select.dispatchEvent(new Event('change', { bubbles: true }));
        }
        resolve(true);
        return;
      }

      let attempts = 0;
      const maxAttempts = 40; // 40 * 150ms = 6.0s max wait

      const tryApply = () => {
        attempts++;
        const select = document.querySelector<HTMLSelectElement>('.goog-te-combo');

        if (select) {
          // Set value and trigger change event on Google Translate combo
          select.value = targetLang;
          select.dispatchEvent(new Event('change', { bubbles: true }));
          select.dispatchEvent(new Event('input', { bubbles: true }));
          resolve(true);
          return;
        }

        if (attempts < maxAttempts) {
          setTimeout(tryApply, 150);
        } else {
          resolve(false);
        }
      };

      tryApply();
    });
  });
}

/**
 * Get initial language:
 * 1. Saved preference in localStorage
 * 2. Automatically detected browser language
 * 3. Default 'fr'
 */
export function getSavedOrDetectedLanguage(): Language {
  try {
    const saved = localStorage.getItem('grauto_selected_language');
    if (saved && SUPPORTED_LANGUAGES.some((l) => l.code === saved)) {
      return saved as Language;
    }
  } catch {
    // Fallback to detection
  }

  // Automatic browser language detection
  const detected = detectBrowserLanguage();
  return detected;
}
