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

const FALLBACK_LANGUAGE: Language = 'fr';
const GOOGLE_COOKIE_NAME = 'googtrans';
const MAX_ATTEMPTS = 40; // 40 × 150 ms = 6 s d'attente au maximum.

function isSupportedLanguage(value: string | null | undefined): value is Language {
  return !!value && SUPPORTED_LANGUAGES.some((lang) => lang.code === value);
}

/** Langue du navigateur (ex. « en-GB » → « en »), français par défaut. */
export function detectBrowserLanguage(): Language {
  if (typeof navigator === 'undefined') return FALLBACK_LANGUAGE;
  const tags = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const tag of tags) {
    const code = (tag || '').toLowerCase().split('-')[0];
    if (isSupportedLanguage(code)) return code;
  }
  return FALLBACK_LANGUAGE;
}

/** Enregistre le choix explicite de l'utilisateur (sélecteur de langue). */
export function saveSelectedLanguage(targetLang: Language): void {
  try {
    localStorage.setItem('grauto_selected_language', targetLang);
  } catch {
    // Stockage indisponible : le choix vaut pour la session en cours.
  }
}

/** Langue au démarrage : choix enregistré, sinon langue du navigateur, sinon français. */
export function getSavedOrDetectedLanguage(): Language {
  try {
    const saved = localStorage.getItem('grauto_selected_language');
    if (isSupportedLanguage(saved)) return saved;
  } catch {
    // Stockage indisponible : on passe à la détection du navigateur.
  }
  return detectBrowserLanguage();
}

// Empêche deux applications rapides de se croiser (ex. EN puis FR).
let applySequence = 0;

/**
 * Applique la langue choisie à toute la page avec Google Translate.
 * Le menu caché du widget (.goog-te-combo) est la seule commande fiable :
 * on lui donne la langue voulue puis on déclenche « change ».
 */
export function applyGoogleTranslation(targetLang: Language): Promise<boolean> {
  const sequence = ++applySequence;

  document.documentElement.lang = targetLang;
  setGoogleTranslateCookie(targetLang);

  return ensureGoogleTranslateScriptLoaded().then(
    (loaded) =>
      new Promise<boolean>((resolve) => {
        if (!loaded) {
          resolve(false);
          return;
        }

        let attempts = 0;
        const tryApply = () => {
          // Une demande plus récente a pris le dessus : on abandonne celle-ci.
          if (sequence !== applySequence) {
            resolve(false);
            return;
          }

          attempts++;
          const select = document.querySelector<HTMLSelectElement>('.goog-te-combo');
          if (select && select.querySelector(`option[value="${targetLang}"]`)) {
            select.value = targetLang;
            select.dispatchEvent(new Event('change', { bubbles: true }));
            resolve(true);
            return;
          }

          // Le français est la langue d'origine : sans menu, la page est déjà correcte.
          if (targetLang === 'fr' && attempts >= 8) {
            resolve(true);
            return;
          }

          if (attempts < MAX_ATTEMPTS) setTimeout(tryApply, 150);
          else resolve(false);
        };

        tryApply();
      }),
  );
}

/** Cookie lu par Google Translate au chargement : évite un retour au français au rechargement. */
function setGoogleTranslateCookie(langCode: Language): void {
  try {
    const value = langCode === 'fr' ? '/fr/fr' : `/fr/${langCode}`;
    document.cookie = `${GOOGLE_COOKIE_NAME}=${value}; path=/; max-age=31536000; SameSite=Lax`;
  } catch {
    // Écriture de cookie refusée : la traduction reste appliquée pour la page en cours.
  }
}

/** Charge le script Google Translate et crée le widget caché une seule fois. */
export function ensureGoogleTranslateScriptLoaded(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') {
      resolve(false);
      return;
    }

    if (document.querySelector('script[src*="translate.google.com"]')) {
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
        if (w.google?.translate?.TranslateElement) {
          new w.google.translate.TranslateElement(
            {
              pageLanguage: 'fr',
              includedLanguages: SUPPORTED_LANGUAGES.map((lang) => lang.code).join(','),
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
    script.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
}
