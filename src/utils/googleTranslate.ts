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

const LANG_MAP: Record<string, Language> = {
  fr: 'fr',
  en: 'en',
  de: 'de',
  es: 'es',
  pt: 'pt',
  nl: 'nl',
};

export function detectBrowserLanguage(): Language {
  try {
    if (typeof navigator === 'undefined') return 'fr';

    const codes: string[] = [];

    // Build a flat list of BCP-47 language subtags the browser offers.
    const rawList: (string | undefined)[] = navigator.languages
      ? navigator.languages.flatMap((l) => [l, navigator.language])
      : [navigator.language, navigator.userLanguage ?? navigator.browserLanguage ?? 'fr'];


    for (const raw of rawList ?? []) {
      if (!raw) continue;
      const tag = raw.toLowerCase().trim();
      if (!tag) continue;

      // Split into subtags; treat the string as a whole too.
      const parts = tag.split('-');
      const seen = new Set<string>();
      seen.add(tag);
      seen.add(parts[0]);
      for (const p of parts) {
        seen.add(p);
      }

      for (const subtag of seen) {
        const mapped = LANG_MAP[subtag];
        if (mapped && !codes.includes(mapped)) {
          codes.push(mapped);
        }
      }

      // Non-normalized full tag such as "fr-CA" without subtag match — map directly.
      for (const [key, value] of Object.entries(LANG_MAP)) {
        if (tag.startsWith(key + '-') && !codes.includes(value)) {
          codes.push(value);
        }
      }
    }

    return Array.from(new Set(codes))[0] ?? 'fr';
  } catch (err) {
    console.warn('Browser language detection error:', err);
    return 'fr';
  }
}

/** Enregistre le choix explicite de l'utilisateur (change le sélecteur de langue). */
export function saveSelectedLanguage(targetLang: Language): void {
  try {
    localStorage.setItem('grauto_selected_language', targetLang);
  } catch {
    // Stockage indisponible : le choix vaut pour la session en cours.
  }
}

// Empêche deux applications rapides de se croiser (ex. EN puis FR).
let applySequence = 0;

/** Langue au démarrage :
 * 1. la langue choisie par l'utilisateur (sélecteur de langue) ;
 * 2. sinon la langue du navigateur, détectée automatiquement ;
 * 3. sinon le français.
 */
export function getSavedOrDetectedLanguage(): Language {
  try {
    const saved = localStorage.getItem('grauto_selected_language');
    if (saved && SUPPORTED_LANGUAGES.some((l) => l.code === saved)) {
      return saved as Language;
    }
  } catch {
    // Stockage indisponible : on passe à la détection du navigateur.
  }

  return detectBrowserLanguage();
}

/**
 * Applique la langue choisie à toute la page avec Google Translate.
 *
 * Le menu caché de Google Translate (.goog-te-combo) est la seule commande
 * fiable : on sélectionne la langue voulue puis on déclenche « change ».
 * Pour le français (langue d'origine), il faut aussi sélectionner « fr » :
 * remettre la valeur à vide ne rétablit pas le texte d'origine.
 */
export function applyGoogleTranslation(targetLang: Language): Promise<boolean> {
  return new Promise((resolve) => {
    const sequence = ++applySequence;

    // Set document metadata
    document.documentElement.lang = targetLang;
    document.documentElement.dir = 'ltr';

    // Set Google Translate cookie
    setGoogleTranslateCookie(targetLang);

    // Make sure Google Translate is loaded
    ensureGoogleTranslateScriptLoaded().then(() => {
      let attempts = 0;
      const maxAttempts = 40; // 40 * 150ms = 6.0s max wait

      const tryApply = () => {
        // Une demande plus récente a pris le dessus : on abandonne celle-ci.
        if (sequence !== applySequence) {
          resolve(false);
          return;
        }

        attempts++;
        const select = document.querySelector<HTMLSelectElement>('.goog-te-combo');
        const hasOption = !!select?.querySelector(`option[value="${targetLang}"]`);

        if (select && hasOption) {
          // Le widget doit voir un changement : on repasse par une autre valeur si besoin.
          if (select.value === targetLang) {
            select.value = 'de';
          }
          select.value = targetLang;
          select.dispatchEvent(new Event('change', { bubbles: true }));
          select.dispatchEvent(new Event('input', { bubbles: true }));
          resolve(true);
          return;
        }

        // Pour le français, pas de menu disponible : la page est déjà en français.
        if (targetLang === 'fr' && attempts >= 8) {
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
}



































);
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

/** S'assure que l'élément Google Translate (.goog-te-combo) est présent dans le DOM. */
function ensureGoogleTranslateCombo(): Promise<HTMLSelectElement | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') {
      resolve(null);
      return;
    }

    const existing = document.querySelector<HTMLSelectElement>('.goog-te-combo');
    if (existing) {
      resolve(existing);
      return;
    }

    if (!document.getElementById('google_translate_element')) {
      const div = document.createElement('div');
      div.id = 'google_translate_element';
      document.body.appendChild(div);
    }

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

        setTimeout(() => {
          const select = document.querySelector<HTMLSelectElement>('.goog-te-combo');
          resolve(select ?? null);
        }, 200);
      };
    }

    const existingScript = document.querySelector('script[src*="translate.google.com"]');
    if (!existingScript) {
      const div = document.createElement('div');
      div.id = 'google_translate_element';
      document.body.appendChild(div);
    }
  });
}

export function ensureGoogleTranslateScriptLoaded(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') {
      resolve(false);
      return;
    }

    const existingScript = document.querySelector('script[src*="translate.google.com"]');
    if (existingScript) {
      resolve(true);
      return;
    }

    if (!document.getElementById('google_translate_element')) {
      const div = document.createElement('div');
      div.id = 'google_translate_element';
      document.body.appendChild(div);
    }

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

    const script = document.createElement('script');
    script.type = 'text/javascript';
    script.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
}


  return new Promise((resolve) => {
    if (typeof window === 'undefined') {
      resolve(false);
      return;
    }

    const existingScript = document.querySelector('script[src*="translate.google.com"]');
    if (existingScript) {
      resolve(true);
      return;
    }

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

/** Vérifie que Google Translate est chargé et que le sélecteur de langue est prêt. */
export function isTranslationReady(targetLang: Language): Promise<boolean> {
  return new Promise((resolve) => {
    const w = window as any;
    if (!(w.google && w.google.translate && w.google.translate.TranslateElement)) {
      resolve(false);
      return;
    }

    ensureGoogleTranslateCombo().then((select) => {
      if (!select) {
        resolve(false);
        return;
      }

      const hasOption = !!select.querySelector(`option[value="${targetLang}"]`);
      resolve(hasOption);
        });
}



































);
}
