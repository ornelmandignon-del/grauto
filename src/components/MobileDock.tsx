import React from 'react';
import { Home, Search, Bell, Heart, User } from 'lucide-react';

export type MobileTab = 'home' | 'explore' | 'alerts' | 'favorites' | 'account';

interface MobileDockProps {
  activeTab: MobileTab;
  favoritesCount: number;
  unreadAlertsCount: number;
  onHome: () => void;
  onExplore: () => void;
  onAlerts: () => void;
  onFavorites: () => void;
  onAccount: () => void;
}

export const MobileDock: React.FC<MobileDockProps> = ({
  activeTab,
  favoritesCount,
  unreadAlertsCount,
  onHome,
  onExplore,
  onAlerts,
  onFavorites,
  onAccount,
}) => {
  const items: { key: MobileTab; label: string; icon: React.ReactNode; onClick: () => void; badge?: number }[] = [
    { key: 'home', label: 'Accueil', icon: <Home className="w-[18px] h-[18px]" />, onClick: onHome },
    { key: 'explore', label: 'Explorer', icon: <Search className="w-[18px] h-[18px]" />, onClick: onExplore },
    {
      key: 'alerts',
      label: 'Alertes',
      icon: <Bell className="w-[18px] h-[18px]" />,
      onClick: onAlerts,
      badge: unreadAlertsCount,
    },
    {
      key: 'favorites',
      label: 'Favoris',
      icon: <Heart className="w-[18px] h-[18px]" />,
      onClick: onFavorites,
      badge: favoritesCount,
    },
    { key: 'account', label: 'Compte', icon: <User className="w-[18px] h-[18px]" />, onClick: onAccount },
  ];

  return (
    <nav
      aria-label="Navigation mobile"
      className="md:hidden fixed left-3 right-3 z-40 rounded-[26px] border border-slate-200/90 bg-white/90 backdrop-blur-xl shadow-[0_14px_34px_rgba(15,23,42,0.18)] grid grid-cols-5 items-center px-1.5 pt-2 pb-1.5"
      style={{ bottom: 'max(12px, env(safe-area-inset-bottom))' }}
    >
      {items.map((item) => {
        const active = activeTab === item.key;
        return (
          <button
            key={item.key}
            type="button"
            onClick={item.onClick}
            aria-current={active ? 'page' : undefined}
            className={`flex flex-col items-center gap-[3px] text-[9.5px] font-semibold pt-1 pb-0.5 transition ${
              active ? 'text-slate-900' : 'text-slate-400'
            }`}
          >
            <span
              className={`relative w-[38px] h-[30px] rounded-xl flex items-center justify-center transition ${
                active ? 'bg-slate-900 text-white' : 'text-slate-500'
              }`}
            >
              {item.icon}
              {item.badge && item.badge > 0 ? (
                <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-rose-500 text-white text-[8px] font-bold flex items-center justify-center ring-2 ring-white">
                  {item.badge > 9 ? '9+' : item.badge}
                </span>
              ) : null}
            </span>
            {item.label}
          </button>
        );
      })}
    </nav>
  );
};
