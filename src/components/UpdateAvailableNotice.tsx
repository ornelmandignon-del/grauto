import React, { useEffect, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { applyPwaUpdate, isPwaUpdateWaiting, subscribePwaUpdate } from '../utils/pwa';

/**
 * Avis « Nouvelle version disponible » affiché quand un nouveau service worker attend.
 * Le bouton « Recharger » active la nouvelle version et recharge la page.
 */
export const UpdateAvailableNotice: React.FC = () => {
  const [waiting, setWaiting] = useState(isPwaUpdateWaiting);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const refresh = () => setWaiting(isPwaUpdateWaiting());
    refresh();
    return subscribePwaUpdate(refresh);
  }, []);

  if (!waiting || dismissed) return null;

  return (
    <div
      id="pwa-update-notice"
      role="status"
      aria-live="polite"
      className="fixed bottom-24 md:bottom-6 left-4 right-4 sm:left-auto sm:right-4 z-50 sm:max-w-sm bg-slate-900 text-white p-4 rounded-2xl shadow-2xl flex items-start gap-3"
    >
      <div className="p-2 rounded-xl bg-white/10 text-amber-400 shrink-0">
        <RefreshCw className="w-5 h-5" />
      </div>
      <div className="flex-1 min-w-0">
        <h4 className="font-extrabold text-sm">Nouvelle version disponible</h4>
        <p className="text-xs text-slate-300 mt-0.5">Rechargez la page pour passer à la dernière version.</p>
        <button
          type="button"
          id="pwa-update-reload-btn"
          onClick={applyPwaUpdate}
          className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-slate-900 transition hover:bg-slate-100 active:scale-95"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Recharger
        </button>
      </div>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        className="text-slate-400 hover:text-white p-1"
        aria-label="Plus tard"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};
