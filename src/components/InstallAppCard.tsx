import React, { useEffect, useRef, useState } from 'react';
import { Download, Smartphone, Share, MoreVertical, Monitor } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { canInstallPwa, isPwaInstalled, promptPwaInstall, subscribePwaInstall } from '../utils/pwa';

export type Platform = 'ios' | 'android' | 'desktop';
export type Mode = 'native' | 'guide' | 'hidden';

export function detectPlatform(): Platform {
  const ua = navigator.userAgent;
  if (/iPad|iPhone|iPod/.test(ua) || (ua.includes('Mac') && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
}

export function currentMode(): Mode {
  if (isPwaInstalled()) return 'hidden';
  return canInstallPwa() ? 'native' : 'guide';
}

export const GUIDES: Record<Platform, { title: string; icon: LucideIcon; steps: [string, string] }> = {
  ios: {
    title: 'Sur iPhone / iPad (Safari)',
    icon: Share,
    steps: [
      "1. Appuyez sur l'icône Partager en bas de l'écran.",
      '2. Choisissez « Sur l\'écran d\'accueil », puis « Ajouter ».',
    ],
  },
  android: {
    title: 'Sur Android (Chrome)',
    icon: MoreVertical,
    steps: [
      '1. Ouvrez le menu du navigateur (les trois points).',
      '2. Appuyez sur « Installer l\'application » ou « Ajouter à l\'écran d\'accueil ».',
    ],
  },
  desktop: {
    title: 'Sur ordinateur (Chrome, Edge)',
    icon: Monitor,
    steps: [
      "1. Cliquez sur l'icône d'installation dans la barre d'adresse.",
      '2. Confirmez avec « Installer ». Sur Safari ou Firefox, utilisez le menu Partager ou Fichier.',
    ],
  },
};

/**
 * Carte « Installer l'application » affichée sous la barre de recherche.
 * Le bouton ouvre la boîte d'installation native quand le navigateur la propose.
 * Sinon (iPhone, Safari, Firefox…), il affiche un guide dans la carte.
 */
export const InstallAppCard: React.FC = () => {
  const [mode, setMode] = useState<Mode>(currentMode);
  const [platform] = useState<Platform>(detectPlatform);
  const [installing, setInstalling] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const busyRef = useRef(false);
  const lastGuideToggleRef = useRef(0);

  useEffect(() => {
    const refresh = () => setMode(currentMode());
    refresh();
    return subscribePwaInstall(refresh);
  }, []);

  if (mode === 'hidden') return null;

  const guide = GUIDES[platform];
  const GuideIcon = guide.icon;

  const handleDownload = async () => {
    // Bloque un second clic tant que la boîte native est ouverte.
    if (busyRef.current) return;
    if (mode === 'guide') {
      // Ignore le second clic d'un double-clic rapide : le guide reste ouvert.
      const now = Date.now();
      if (now - lastGuideToggleRef.current < 400) return;
      lastGuideToggleRef.current = now;
      setShowGuide((v) => !v);
      return;
    }
    busyRef.current = true;
    setInstalling(true);
    try {
      await promptPwaInstall();
    } finally {
      busyRef.current = false;
      setInstalling(false);
    }
  };

  return (
    <div
      className="max-w-4xl mx-4 sm:mx-auto mb-8 rounded-3xl bg-slate-900 text-white shadow-xl p-5 sm:p-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6">
        <div className="flex items-start gap-3 sm:gap-4 flex-1 min-w-0">
          <div className="shrink-0 w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-white/15 flex items-center justify-center">
            <Smartphone className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-white/70">
              <Download className="w-3.5 h-3.5" />
              Application mobile
            </p>
            <h2 className="mt-1 text-base sm:text-lg font-bold tracking-tight">Installer l'application</h2>
            <p className="mt-1 text-xs sm:text-[13px] leading-relaxed text-white/80">
              Téléchargez GRAUTOMOBILE sur votre téléphone ou votre ordinateur.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleDownload}
          disabled={installing}
          className="shrink-0 inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-4 py-3 text-sm font-bold text-slate-900 shadow-md transition hover:bg-slate-100 active:scale-95 disabled:opacity-60"
        >
          <Download className="w-4 h-4" />
          {installing ? 'Ouverture…' : 'Télécharger l’application'}
        </button>
      </div>

      {showGuide && mode === 'guide' && (
        <div className="mt-4 rounded-2xl bg-white/10 p-4 text-xs sm:text-[13px] leading-relaxed text-white/90 space-y-2">
          <p className="font-bold text-white">{guide.title}</p>
          <p className="flex items-center gap-2">
            <GuideIcon className="w-4 h-4 shrink-0" /> {guide.steps[0]}
          </p>
          <p>{guide.steps[1]}</p>
        </div>
      )}
    </div>
  );
};
