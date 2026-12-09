import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { LayoutGrid, List, SlidersHorizontal, X, SearchX, Plus, Heart, Cloud } from 'lucide-react';
import { Vehicle, Currency, Language, VehicleFilter } from '../types';
import { VehicleCard } from './VehicleCard';
import { DICTIONARY, formatPrice } from '../utils/formatters';

interface VehicleGridProps {
  vehicles: Vehicle[];
  currency: Currency;
  language: Language;
  filters: VehicleFilter;
  setFilters: React.Dispatch<React.SetStateAction<VehicleFilter>>;
  favoritesSet: Set<string>;
  compareSet: Set<string>;
  onToggleFavorite: (id: string, e: React.MouseEvent) => void;
  onToggleCompare: (id: string, e: React.MouseEvent) => void;
  onSelectVehicle: (vehicle: Vehicle) => void;
  onStartChat: (vehicle: Vehicle, e: React.MouseEvent) => void;
  onOpenCreateListing: () => void;
  isAdmin: boolean;
  showFavoritesOnly?: boolean;
  onResetFavorites?: () => void;
  onOpenAccount?: () => void;
}

export const VehicleGrid: React.FC<VehicleGridProps> = ({
  vehicles,
  currency,
  language,
  filters,
  setFilters,
  favoritesSet,
  compareSet,
  onToggleFavorite,
  onToggleCompare,
  onSelectVehicle,
  onStartChat,
  onOpenCreateListing,
  isAdmin,
  showFavoritesOnly,
  onResetFavorites,
  onOpenAccount,
}) => {
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth < 640 ? 'list' : 'grid';
    }
    return 'grid';
  });
  const dict = DICTIONARY[language];

  // Count active filter pills
  const activePills: { key: keyof VehicleFilter; label: string }[] = [];
  if (filters.brand && filters.brand !== 'All') activePills.push({ key: 'brand', label: `Marque: ${filters.brand}` });
  if (filters.category && filters.category !== 'All')
    activePills.push({ key: 'category', label: `Catégorie: ${filters.category}` });
  if (filters.condition && filters.condition !== 'All')
    activePills.push({ key: 'condition', label: `État: ${filters.condition}` });
  if (filters.fuel && filters.fuel !== 'All') activePills.push({ key: 'fuel', label: `Carburant: ${filters.fuel}` });
  if (filters.transmission && filters.transmission !== 'All')
    activePills.push({ key: 'transmission', label: `Boîte: ${filters.transmission}` });
  if (filters.maxPrice) activePills.push({ key: 'maxPrice', label: `Max: ${formatPrice(filters.maxPrice, currency)}` });
  if (filters.city && filters.city !== 'All') activePills.push({ key: 'city', label: `Ville: ${filters.city}` });

  const removePill = (key: keyof VehicleFilter) => {
    setFilters((prev) => ({ ...prev, [key]: undefined }));
  };

  return (
    <section className="w-full bg-white text-slate-900 py-6 my-4 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-5">
        {/* Header Bar: Results Count, Active Pills, View Mode & Sort Dropdown */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-4 sm:p-5 rounded-2xl shadow-xs">
          <div>
            <h2 className="text-lg sm:text-xl font-medium text-slate-900 flex items-center gap-2.5">
              Annonces Disponibles
              <span className="text-xs text-slate-600 font-normal">{vehicles.length}</span>
              {showFavoritesOnly && (
                <div className="inline-flex items-center gap-2 ml-2">
                  <span className="flex items-center gap-1.5 text-slate-600 text-xs font-normal shadow-xs">
                    <Heart className="w-3 h-3 fill-current" />
                    <span>Mes Favoris</span>
                    {onResetFavorites && (
                      <button
                        onClick={onResetFavorites}
                        className="ml-1 hover:bg-rose-600 p-0.5 rounded-full transition"
                        title="Afficher tous les véhicules "
                      >
                        <X className="w-3 h-3 stroke-[2.5]" />
                      </button>
                    )}
                  </span>

                  {onOpenAccount && (
                    <button
                      type="button"
                      onClick={onOpenAccount}
                      className="hidden sm:inline-flex items-center gap-1 text-slate-800 text-xs font-medium transition active:scale-95"
                      title="Gérer la synchronisation de vos favoris "
                    >
                      <Cloud className="w-3 h-3 text-slate-400" />
                      <span>Synchro favoris</span>
                    </button>
                  )}
                </div>
              )}
            </h2>
            <p className="text-xs text-slate-500 font-light mt-0.5">
              Véhicules révisés et disponibles à l'achat direct avec garantie vendeur.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Sorting Dropdown */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-normal text-slate-500">{dict.sortBy}:</span>
              <select
                value={filters.sortBy || 'recent'}
                onChange={(e) => setFilters((prev) => ({ ...prev, sortBy: e.target.value as any }))}
                className="bg-slate-50 text-xs font-normal text-slate-800 px-3 py-1.5 rounded-xl focus:ring-2 focus:ring-slate-900/10 outline-none"
              >
                <option value="recent">{dict.sortRecent}</option>
                <option value="price_asc">{dict.sortPriceAsc}</option>
                <option value="price_desc">{dict.sortPriceDesc}</option>
                <option value="views">{dict.sortViews}</option>
                <option value="mileage_asc">Kilométrage croissant</option>
              </select>
            </div>

            {/* Grid/List View Switcher */}
            <div id="view-mode-toggle-group" className="flex items-center bg-slate-50 p-1 rounded-xl">
              <button
                id="toggle-view-grid-btn"
                type="button"
                onClick={() => setViewMode('grid')}
                className={`p-2 sm:p-1.5 rounded-lg transition-all ${
                  viewMode === 'grid'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-900 hover:bg-slate-200/60'
                }`}
                title="Vue grille"
                aria-label="Afficher en vue grille "
              >
                <LayoutGrid className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              </button>
              <button
                id="toggle-view-list-btn"
                type="button"
                onClick={() => setViewMode('list')}
                className={`p-2 sm:p-1.5 rounded-lg transition-all ${
                  viewMode === 'list'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-900 hover:bg-slate-200/60'
                }`}
                title="Vue liste"
                aria-label="Afficher en vue liste "
              >
                <List className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Active Filter Pills */}
        {activePills.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-normal text-slate-400">Filtres actifs :</span>
            <AnimatePresence>
              {activePills.map((pill) => (
                <motion.span
                  key={pill.key}
                  initial={{ opacity: 0, scale: 0.8, y: -4 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.8, y: -4 }}
                  transition={{ duration: 0.2 }}
                  className="inline-flex items-center gap-1.5 bg-slate-100 text-slate-800 text-xs font-normal px-2.5 py-1 rounded-lg"
                >
                  {pill.label}
                  <button onClick={() => removePill(pill.key)} className="hover:text-rose-500 transition">
                    <X className="w-3 h-3" />
                  </button>
                </motion.span>
              ))}
            </AnimatePresence>
          </div>
        )}

        {/* Vehicle Cards Grid */}
        {vehicles.length > 0 ? (
          <div
            className={
              viewMode === 'grid' ? 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-5' : 'space-y-4'
            }
          >
            <AnimatePresence>
              {vehicles.map((v, index) => (
                <motion.div
                  key={v.id}
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  whileHover={{ y: -4, scale: 1.015 }}
                  transition={{
                    duration: 0.25,
                    delay: Math.min(index * 0.03, 0.2),
                    ease: [0.2, 0.8, 0.2, 1],
                  }}
                  className="h-full"
                >
                  <VehicleCard
                    vehicle={v}
                    currency={currency}
                    isFavorite={favoritesSet.has(v.id)}
                    isCompared={compareSet.has(v.id)}
                    viewMode={viewMode}
                    onToggleFavorite={onToggleFavorite}
                    onToggleCompare={onToggleCompare}
                    onSelectVehicle={onSelectVehicle}
                    onStartChat={onStartChat}
                  />
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        ) : (
          /* Empty Search Results State */
          <div className="bg-white rounded-2xl p-10 text-center space-y-3.5 max-w-md mx-auto shadow-xs">
            <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
              <SearchX className="w-6 h-6" />
            </div>
            <h3 className="text-base font-medium text-slate-900">Aucun véhicule ne correspond à vos critères</h3>
            <p className="text-xs text-slate-500 font-light">
              Essayez d'élargir vos filtres de recherche ou réinitialisez la marque et le prix.
            </p>
            <div className="flex justify-center gap-2 pt-2">
              <button
                onClick={() => setFilters({ condition: 'All' })}
                className="bg-slate-900 hover:bg-slate-800 text-white font-normal text-xs px-4 py-2 rounded-xl shadow-xs transition"
              >
                Réinitialiser tous les filtres
              </button>
              {isAdmin && (
                <button
                  onClick={onOpenCreateListing}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-800 font-normal text-xs px-4 py-2 rounded-xl transition flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Publier une annonce
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
