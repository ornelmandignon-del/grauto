import React, { useState } from 'react';
import {
  Car,
  MessageSquare,
  MessageSquareHeart,
  Heart,
  PlusCircle,
  ShieldCheck,
  User,
  Globe,
  DollarSign,
  Menu,
  X,
  Bot,
  Calculator,
  Scale,
  Bell,
  Cloud,
  HelpCircle,
} from 'lucide-react';
import { Currency, Language, Role } from '../types';
import { CURRENCY_RATES, DICTIONARY } from '../utils/formatters';
import { SUPPORTED_LANGUAGES } from '../utils/googleTranslate';
import { BrandLogo } from './BrandLogo';

interface HeaderProps {
  activeRole: Role;
  language: Language;
  setLanguage: (lang: Language) => void;
  currency: Currency;
  setCurrency: (curr: Currency) => void;
  favoritesCount: number;
  unreadChatCount: number;
  compareCount: number;
  unreadAlertsCount?: number;
  // La messagerie exige une session : un visiteur ne voit pas l'entrée.
  canUseChat: boolean;
  onOpenChat: () => void;
  onOpenFavorites: () => void;
  onOpenCompare: () => void;
  onOpenLoanCalc: () => void;
  onOpenCreateListing: () => void;
  onOpenAIChatbot: () => void;
  onOpenAlertsManager?: () => void;
  onOpenFeedback?: () => void;
  onOpenAccount?: () => void;
  onNavigateHome: () => void;
  onOpenFAQ?: () => void;
  onOpenDashboard?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeRole,
  language,
  setLanguage,
  currency,
  setCurrency,
  favoritesCount,
  unreadChatCount,
  compareCount,
  unreadAlertsCount,
  canUseChat,
  onOpenChat,
  onOpenFavorites,
  onOpenCompare,
  onOpenLoanCalc,
  onOpenCreateListing,
  onOpenAIChatbot,
  onOpenAlertsManager,
  onOpenFeedback,
  onOpenAccount,
  onNavigateHome,
  onOpenFAQ,
  onOpenDashboard,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const dict = DICTIONARY[language];

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
      {/* Top Banner Bar - Clean Minimalist Light */}
      <div className="hidden sm:block bg-slate-50/90 text-slate-600 text-xs py-1.5 px-3 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-center sm:justify-end gap-1.5 sm:gap-2.5 text-xs">
          {/* Language Picker with Google Translate */}
          <div className="flex items-center gap-1 bg-white px-2 py-0.5 rounded-md text-slate-700 text-[11px] shadow-xs notranslate">
            <Globe className="w-3 h-3 text-slate-400 shrink-0" />
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as Language)}
              className="bg-transparent text-[11px] focus:ring-0 cursor-pointer outline-none font-normal text-slate-700 notranslate"
              title="Langue / Traduction automatique "
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code} className="notranslate text-slate-800">
                  {lang.label} ({lang.name})
                </option>
              ))}
            </select>
          </div>

          {/* Currency Picker */}
          <div className="flex items-center gap-1 bg-white px-2 py-0.5 rounded-md text-slate-700 text-[11px] shadow-xs">
            <DollarSign className="w-3 h-3 text-slate-400 shrink-0" />
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as Currency)}
              className="bg-transparent text-[11px] focus:ring-0 cursor-pointer outline-none font-normal text-slate-700"
            >
              {Object.keys(CURRENCY_RATES).map((c) => (
                <option key={c} value={c}>
                  {CURRENCY_RATES[c as Currency].label}
                </option>
              ))}
            </select>
          </div>

          {/* Indicateur d'espace : visible uniquement par l'administrateur */}
          {activeRole === 'admin' && (
            <div className="flex items-center gap-1.5 bg-white px-2.5 py-0.5 rounded-md text-slate-700 text-[11px] font-normal shadow-xs">
              <ShieldCheck className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span className="hidden sm:inline text-slate-400 font-light">Espace :</span>
              <span className="font-medium text-slate-900 capitalize">{dict.adminRole}</span>
            </div>
          )}

          {/* Quick Feedback Button in Header */}
          {onOpenFeedback && (
            <button
              id="header-open-feedback-btn"
              type="button"
              onClick={onOpenFeedback}
              className="flex items-center gap-1 bg-white hover:bg-slate-50 active:scale-95 px-2 py-0.5 rounded-md text-slate-700 text-[11px] font-normal shadow-xs transition"
              title="Donner votre avis sur la plateforme "
            >
              <MessageSquareHeart className="w-3 h-3 text-slate-400 shrink-0" />
              <span className="hidden sm:inline">Avis</span>
            </button>
          )}

          {/* Account / cloud sync button */}
          {onOpenAccount && (
            <button
              id="header-open-account-btn"
              type="button"
              onClick={onOpenAccount}
              className="flex items-center gap-1 bg-white hover:bg-slate-50 active:scale-95 px-2 py-0.5 rounded-md text-slate-800 text-[11px] font-medium shadow-xs transition"
              title="Synchronisation multi-appareils de vos favoris "
            >
              <Cloud className="w-3 h-3 text-slate-400 shrink-0" />
              <span className="hidden sm:inline">Synchro Cloud</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Header Container */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 sm:py-3">
        <div className="flex items-center justify-between gap-2 sm:gap-4">
          {/* Brand Logo */}
          <button
            onClick={onNavigateHome}
            className="flex items-center gap-2.5 group text-left focus:outline-none shrink min-w-0"
          >
            <BrandLogo size="md" variant="adaptive" />
            <div className="min-w-0">
              <div className="flex items-center gap-1 sm:gap-1.5 flex-nowrap min-w-0">
                <span
                  translate="no"
                  className="notranslate text-base xs:text-lg sm:text-xl font-semibold tracking-tight text-slate-900 font-sans truncate"
                >
                  GRAUTOMOBILE
                </span>
                <span className="hidden sm:inline-block bg-slate-100 text-slate-700 text-[9px] font-medium px-1.5 py-0.2 rounded uppercase shrink-0">
                  AUTO
                </span>
              </div>
              <p className="text-[9px] sm:text-[10px] text-slate-400 font-light -mt-0.5 truncate hidden sm:block">
                Marketplace Automobile Certifiée
              </p>
            </div>
          </button>

          {/* Nav Center Actions (Desktop only >= 1280px / xl) */}
          <nav className="hidden xl:flex items-center space-x-1 rtl:space-x-reverse text-xs font-normal">
            <button
              onClick={onNavigateHome}
              className="px-3 py-1.5 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-50 transition whitespace-nowrap"
            >
              {dict.allVehicles}
            </button>

            {onOpenFAQ && (
              <button
                onClick={onOpenFAQ}
                className="flex items-center gap-1.5 px-3 py-1.5 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-50 transition whitespace-nowrap"
              >
                <HelpCircle className="w-3.5 h-3.5 text-slate-500" />
                <span>FAQ</span>
              </button>
            )}

            <button
              onClick={onOpenLoanCalc}
              className="flex items-center gap-1.5 px-3 py-1.5 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-50 transition whitespace-nowrap"
            >
              <Calculator className="w-3.5 h-3.5 text-slate-500" />
              <span>{dict.loanCalculator}</span>
            </button>

            <button
              onClick={onOpenCompare}
              className="relative flex items-center gap-1.5 px-3 py-1.5 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-50 transition whitespace-nowrap"
            >
              <Scale className="w-3.5 h-3.5 text-slate-500" />
              <span>{dict.compare}</span>
              {compareCount > 0 && <span className="text-[9px] font-medium text-slate-900">{compareCount}</span>}
            </button>

            <button
              onClick={onOpenAIChatbot}
              className="flex items-center gap-1.5 px-3 py-1.5 text-slate-800 bg-slate-100/80 hover:bg-slate-200/60 rounded-xl transition font-medium whitespace-nowrap"
            >
              <Bot className="w-3.5 h-3.5 text-slate-400" />
              <span>Conseiller AutoBot</span>
            </button>
          </nav>

          {/* Right Controls */}
          <div className="flex items-center space-x-1 sm:space-x-2 rtl:space-x-reverse shrink-0">
            {/* Favorites Button */}
            <button
              onClick={onOpenFavorites}
              className="relative hidden sm:inline-flex p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition items-center justify-center"
              title={dict.favorites}
            >
              <Heart className="w-4.5 h-4.5 hover:text-slate-900 transition" />
              {favoritesCount > 0 && (
                <span className="absolute top-1 right-1 bg-rose-500 text-white text-[9px] font-medium w-4 h-4 flex items-center justify-center ring-2 ring-white">
                  {favoritesCount}
                </span>
              )}
            </button>

            {/* Price Alerts Manager Button */}
            {onOpenAlertsManager && (
              <button
                onClick={onOpenAlertsManager}
                className="relative hidden sm:inline-flex p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition items-center justify-center"
                title="Alertes prix & recherches "
              >
                <Bell className="w-4.5 h-4.5 hover:scale-105 transition-transform" />
                {(unreadAlertsCount ?? 0) > 0 && (
                  <span className="absolute top-1 right-1 bg-slate-900 text-white text-[9px] font-medium w-4 h-4 flex items-center justify-center ring-2 ring-white">
                    {unreadAlertsCount}
                  </span>
                )}
              </button>
            )}

            {/* Live Chat Drawer Trigger (comptes connectés seulement) */}
            {canUseChat && (
              <button
                onClick={onOpenChat}
                className="relative hidden sm:inline-flex p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition items-center justify-center"
                title={dict.liveChat}
              >
                <MessageSquare className="w-4.5 h-4.5" />
                {unreadChatCount > 0 && (
                  <span className="absolute top-1 right-1 bg-slate-900 text-white text-[9px] font-medium w-4 h-4 flex items-center justify-center ring-2 ring-white">
                    {unreadChatCount}
                  </span>
                )}
              </button>
            )}

            {/* Dashboard Shortcut (administrateur uniquement) */}
            {onOpenDashboard && activeRole === 'admin' && (
              <button
                onClick={onOpenDashboard}
                className="hidden sm:inline-flex p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition items-center justify-center"
                title={dict.dashboard}
              >
                <User className="w-4.5 h-4.5" />
              </button>
            )}

            {/* Create listing button (Only accessible to Admin) */}
            {activeRole === 'admin' && (
              <button
                onClick={onOpenCreateListing}
                className="hidden md:inline-flex items-center gap-1.5 text-slate-600 text-xs font-medium transition shadow-xs"
                title="Console Admin - Publier une nouvelle fiche véhicule "
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>+ Publier (Admin)</span>
              </button>
            )}

            {/* Sélecteur de langue compact sur téléphone */}
            <div className="sm:hidden relative flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 notranslate">
              <Globe className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="uppercase">{language}</span>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as Language)}
                aria-label="Langue du site"
                title="Langue du site"
                className="absolute inset-0 opacity-0 cursor-pointer notranslate"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.label} ({lang.name})
                  </option>
                ))}
              </select>
            </div>

            {/* Mobile Hamburger Toggle (téléphone et tablette) */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="flex xl:hidden p-2 text-slate-700 hover:bg-slate-100 rounded-lg items-center justify-center shrink-0"
              aria-label="Menu "
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile & Tablet Drawer Navigation (< 1280px / xl) */}
      {mobileMenuOpen && (
        <div className="xl:hidden bg-white px-4 py-4 space-y-4 shadow-sm max-h-[85vh] overflow-y-auto">
          {/* Main Navigation links */}
          <div className="space-y-1">
            <div className="text-[10px] font-medium text-slate-400 uppercase tracking-wider px-3 mb-1">Navigation</div>
            <button
              onClick={() => {
                onNavigateHome();
                setMobileMenuOpen(false);
              }}
              className="w-full text-left py-2 px-3 text-slate-700 font-normal hover:bg-slate-50 rounded-xl flex items-center gap-2.5 transition text-xs"
            >
              <Car className="w-4 h-4 text-slate-400" />
              <span>{dict.allVehicles}</span>
            </button>

            {onOpenFAQ && (
              <button
                onClick={() => {
                  onOpenFAQ();
                  setMobileMenuOpen(false);
                }}
                className="w-full text-left py-2 px-3 text-slate-700 font-normal hover:bg-slate-50 rounded-xl flex items-center gap-2.5 transition text-xs"
              >
                <HelpCircle className="w-4 h-4 text-slate-400" />
                <span>FAQ — Questions fréquentes</span>
              </button>
            )}

            <button
              onClick={() => {
                onOpenLoanCalc();
                setMobileMenuOpen(false);
              }}
              className="w-full text-left py-2 px-3 text-slate-700 font-normal hover:bg-slate-50 rounded-xl flex items-center gap-2.5 transition text-xs"
            >
              <Calculator className="w-4 h-4 text-slate-400" />
              <span>{dict.loanCalculator}</span>
            </button>

            <button
              onClick={() => {
                onOpenCompare();
                setMobileMenuOpen(false);
              }}
              className="w-full text-left py-2 px-3 text-slate-700 font-normal hover:bg-slate-50 rounded-xl flex items-center justify-between gap-2.5 transition text-xs"
            >
              <div className="flex items-center gap-2.5">
                <Scale className="w-4 h-4 text-slate-400" />
                <span>{dict.compare}</span>
              </div>
              {compareCount > 0 && <span className="text-[9px] font-medium text-slate-900">{compareCount}</span>}
            </button>

            <button
              onClick={() => {
                onOpenAIChatbot();
                setMobileMenuOpen(false);
              }}
              className="w-full text-left py-2 px-3 bg-slate-50 text-slate-800 font-medium hover:bg-slate-100 rounded-xl flex items-center gap-2.5 transition text-xs"
            >
              <Bot className="w-4 h-4 text-slate-400" />
              <span>Conseiller AutoBot</span>
            </button>
          </div>

          {/* User Spaces & Lists */}
          <div className="space-y-1 pt-3">
            <div className="text-[10px] font-medium text-slate-400 uppercase tracking-wider px-3 mb-1">
              Mon Espace Personnel
            </div>

            {/* Favorites (Visible on mobile only) */}
            <button
              onClick={() => {
                onOpenFavorites();
                setMobileMenuOpen(false);
              }}
              className="w-full text-left py-2 px-3 text-slate-700 font-normal hover:bg-slate-50 rounded-xl flex items-center justify-between gap-2.5 transition sm:hidden text-xs"
            >
              <div className="flex items-center gap-2.5">
                <Heart className="w-4 h-4 text-slate-400" />
                <span>{dict.favorites}</span>
              </div>
              {favoritesCount > 0 && <span className="text-[9px] font-medium text-rose-600">{favoritesCount}</span>}
            </button>

            {/* Cloud Sync (Visible on mobile) */}
            {onOpenAccount && (
              <button
                onClick={() => {
                  onOpenAccount();
                  setMobileMenuOpen(false);
                }}
                className="w-full text-left py-2 px-3 text-slate-700 font-normal hover:bg-slate-50 rounded-xl flex items-center justify-between gap-2.5 transition text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <Cloud className="w-4 h-4 text-slate-400" />
                  <span>Synchro Favoris Cloud</span>
                </div>
                <span className="text-[9px] font-medium text-slate-600">Multi-Appareils</span>
              </button>
            )}

            {/* Price Alerts (Visible on mobile only) */}
            {onOpenAlertsManager && (
              <button
                onClick={() => {
                  onOpenAlertsManager();
                  setMobileMenuOpen(false);
                }}
                className="w-full text-left py-2 px-3 text-slate-700 font-normal hover:bg-slate-50 rounded-xl flex items-center justify-between gap-2.5 transition sm:hidden text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <Bell className="w-4 h-4 text-slate-700" />
                  <span>Alertes Prix</span>
                </div>
                {(unreadAlertsCount ?? 0) > 0 && (
                  <span className="text-[9px] font-medium text-slate-900">{unreadAlertsCount}</span>
                )}
              </button>
            )}

            {/* Live Chat (mobile, comptes connectés seulement) */}
            {canUseChat && (
              <button
                onClick={() => {
                  onOpenChat();
                  setMobileMenuOpen(false);
                }}
                className="w-full text-left py-2 px-3 text-slate-700 font-normal hover:bg-slate-50 rounded-xl flex items-center justify-between gap-2.5 transition sm:hidden text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <MessageSquare className="w-4 h-4 text-slate-400" />
                  <span>{dict.liveChat}</span>
                </div>
                {unreadChatCount > 0 && <span className="text-[9px] font-medium text-slate-900">{unreadChatCount}</span>}
              </button>
            )}

            {onOpenDashboard && activeRole === 'admin' && (
              <button
                onClick={() => {
                  onOpenDashboard();
                  setMobileMenuOpen(false);
                }}
                className="w-full text-left py-2 px-3 text-slate-700 font-normal hover:bg-slate-50 rounded-xl flex items-center justify-between gap-2.5 transition text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <User className="w-4 h-4 text-slate-400" />
                  <span>{dict.dashboard}</span>
                </div>
                <span className="bg-slate-100 text-slate-600 text-[10px] font-medium px-2 py-0.5 rounded-md uppercase">
                  {activeRole}
                </span>
              </button>
            )}

            {onOpenFeedback && (
              <button
                type="button"
                onClick={() => {
                  onOpenFeedback();
                  setMobileMenuOpen(false);
                }}
                className="w-full text-left py-2 px-3 text-slate-700 font-normal hover:bg-slate-50 rounded-xl flex items-center gap-2.5 transition text-xs"
              >
                <MessageSquareHeart className="w-4 h-4 text-slate-400" />
                <span>Donner mon avis sur le site</span>
              </button>
            )}

            {/* Mobile Language & Currency Pickers */}
            <div className="grid grid-cols-2 gap-2 pt-2 px-1">
              <div className="flex items-center gap-1.5 text-xs">
                <Globe className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as Language)}
                  className="bg-transparent text-xs focus:ring-0 cursor-pointer outline-none w-full text-slate-700 font-normal"
                >
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code} className="text-slate-800">
                      {lang.label} ({lang.name})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5 text-xs">
                <DollarSign className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as Currency)}
                  className="bg-transparent text-xs focus:ring-0 cursor-pointer outline-none w-full text-slate-700 font-normal"
                >
                  {Object.keys(CURRENCY_RATES).map((c) => (
                    <option key={c} value={c} className="text-slate-800">
                      {CURRENCY_RATES[c as Currency].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Quick Action Button for Admin Only */}
          {activeRole === 'admin' && (
            <div className="pt-3">
              <button
                onClick={() => {
                  onOpenCreateListing();
                  setMobileMenuOpen(false);
                }}
                className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-900 text-white font-medium text-xs rounded-xl flex items-center justify-center gap-2 shadow-xs transition duration-200"
              >
                <PlusCircle className="w-4 h-4 text-slate-400" />
                <span>+ Publier une annonce (Admin)</span>
              </button>
            </div>
          )}
        </div>
      )}
    </header>
  );
};
