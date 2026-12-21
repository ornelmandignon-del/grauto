import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { LayoutGrid, List, X, SearchX, Plus, Heart, Cloud, Car, ArrowRight } from 'lucide-react';
import { Vehicle, Currency, Language, VehicleFilter } from '../types';
import { VehicleCard } from './VehicleCard';
import { getCategoryLucideIcon } from './BrandCategoryGrid';
import {
  DICTIONARY,
  localizeConditionField,
  formatPrice,
  localizeCategory,
  localizeCondition,
  localizeFuel,
  localizeTransmission,
} from '../utils/formatters';

interface VehicleGridProps {
  vehicles: Vehicle[];
  /** Catalogue complet (sans filtre) : sert à afficher toutes les catégories et leurs compteurs. */
  allVehicles?: Vehicle[];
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

/** Ordre d'affichage des catégories de véhicules. */
const CATEGORY_ORDER = ['SUV', 'Berline', 'Citadine', 'Break', 'Coupé', 'Cabriolet', 'Utilitaire', 'Supercar'];

function categoryRank(name: string): number {
  const index = CATEGORY_ORDER.indexOf(name);
  return index === -1 ? CATEGORY_ORDER.length : index;
}

interface BrandGroup {
  brand: string;
  vehicles: Vehicle[];
}

interface CategoryGroup {
  category: string;
  count: number;
  brands: BrandGroup[];
}

export const VehicleGrid: React.FC<VehicleGridProps> = ({
  vehicles,
  allVehicles,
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

  const catalogue = allVehicles && allVehicles.length > 0 ? allVehicles : vehicles;

  // Catégories cochées dans le filtre (une ou plusieurs, séparées par des virgules).
  const selectedCategories = useMemo(() => {
    if (!filters.category || filters.category === 'All') return [];
    return String(filters.category)
      .split(',')
      .map((name) => name.trim())
      .filter(Boolean);
  }, [filters.category]);
  const singleCategory = selectedCategories.length === 1 ? selectedCategories[0] : null;

  // Compteur réel par catégorie, dans l'ordre d'affichage.
  const categoryStats = useMemo(() => {
    const counts = new Map<string, number>();
    for (const v of catalogue) {
      if (!v.category) continue;
      counts.set(v.category, (counts.get(v.category) || 0) + 1);
    }
    return Array.from(counts.entries()).sort(
      (a, b) => categoryRank(a[0]) - categoryRank(b[0]) || a[0].localeCompare(b[0]),
    );
  }, [catalogue]);

  // Annonces affichées, classées par catégorie puis par marque.
  const groups = useMemo<CategoryGroup[]>(() => {
    const byCategory = new Map<string, Map<string, Vehicle[]>>();
    for (const v of vehicles) {
      const category = v.category || 'Autres';
      if (!byCategory.has(category)) byCategory.set(category, new Map());
      const brands = byCategory.get(category)!;
      const brand = v.specs?.brand || 'Autre';
      if (!brands.has(brand)) brands.set(brand, []);
      brands.get(brand)!.push(v);
    }
    return Array.from(byCategory.entries())
      .sort((a, b) => categoryRank(a[0]) - categoryRank(b[0]) || a[0].localeCompare(b[0]))
      .map(([category, brands]) => ({
        category,
        count: Array.from(brands.values()).reduce((total, list) => total + list.length, 0),
        brands: Array.from(brands.entries())
          .sort((a, b) => a[0].localeCompare(b[0], 'fr'))
          .map(([brand, list]) => ({ brand, vehicles: list })),
      }));
  }, [vehicles]);

  const selectCategory = (category: string) => {
    setFilters((prev) => {
      const active = !prev.category || prev.category === 'All'
        ? []
        : String(prev.category)
            .split(',')
            .map((name) => name.trim())
            .filter(Boolean);
      const next = active.includes(category) ? active.filter((name) => name !== category) : [category];
      return { ...prev, category: next.length > 0 ? (next.join(',') as VehicleFilter['category']) : 'All' };
    });
  };

  const clearCategory = () => setFilters((prev) => ({ ...prev, category: 'All' }));

  const toggleBrand = (brand: string) => {
    setFilters((prev) => ({
      ...prev,
      brand: prev.brand && prev.brand !== 'All' && prev.brand.toLowerCase() === brand.toLowerCase() ? 'All' : brand,
      // Un modèle appartient à une marque : on l'efface quand la marque change.
      model: undefined,
    }));
  };

  // Libellé localisé et non retraduit par Google Translate.
  const fixedLabel = (value: string) => (
    <span translate="no" className="notranslate">
      {value}
    </span>
  );

  // Count active filter pills
  const activePills: { key: keyof VehicleFilter; label: React.ReactNode }[] = [];
  if (filters.brand && filters.brand !== 'All') activePills.push({ key: 'brand', label: `Marque: ${filters.brand}` });
  if (filters.category && filters.category !== 'All')
    activePills.push({
      key: 'category',
      label: (
        <>
          Catégorie:{' '}
          {fixedLabel(
            String(filters.category)
              .split(',')
              .map((name) => localizeCategory(name.trim(), language))
              .join(', '),
          )}
        </>
      ),
    });
  if (filters.condition && filters.condition !== 'All')
    activePills.push({
      key: 'condition',
      label: (
        <>
          {fixedLabel(localizeConditionField(language))}:{' '}
          {fixedLabel(localizeCondition(String(filters.condition), language))}
        </>
      ),
    });
  if (filters.fuel && filters.fuel !== 'All')
    activePills.push({
      key: 'fuel',
      label: (
        <>
          Carburant: {fixedLabel(localizeFuel(String(filters.fuel), language))}
        </>
      ),
    });
  if (filters.transmission && filters.transmission !== 'All')
    activePills.push({
      key: 'transmission',
      label: (
        <>
          Boîte: {fixedLabel(localizeTransmission(String(filters.transmission), language))}
        </>
      ),
    });
  if (filters.maxPrice) activePills.push({ key: 'maxPrice', label: `Max: ${formatPrice(filters.maxPrice, currency)}` });
  if (filters.city && filters.city !== 'All') activePills.push({ key: 'city', label: `Ville: ${filters.city}` });

  const removePill = (key: keyof VehicleFilter) => {
    setFilters((prev) => ({ ...prev, [key]: undefined }));
  };

  const renderVehicles = (list: Vehicle[], offset = 0) => (
    <div
      className={
        viewMode === 'grid' ? 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-5' : 'space-y-3'
      }
    >
      <AnimatePresence>
        {list.map((v, index) => (
          <motion.div
            key={v.id}
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95 }}
            whileHover={viewMode === 'grid' ? { y: -4, scale: 1.015 } : { y: -2 }}
            transition={{
              duration: 0.25,
              delay: Math.min((index + offset) * 0.03, 0.2),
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
              language={language}
              onToggleFavorite={onToggleFavorite}
              onToggleCompare={onToggleCompare}
              onSelectVehicle={onSelectVehicle}
              onStartChat={onStartChat}
            />
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );

  return (
    <section id="vehicle-results" className="w-full bg-white text-slate-900 py-6 my-4 transition-colors scroll-mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-5">
        {/* Header Bar: Results Count, Active Pills, View Mode & Sort Dropdown */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-4 sm:p-5 rounded-2xl shadow-xs">
          <div>
            <h2 className="text-lg sm:text-xl font-medium text-slate-900 flex items-center gap-2.5">
              {singleCategory ? (
                <>
                  Catégorie : {fixedLabel(localizeCategory(singleCategory, language))}
                </>
              ) : (
                'Annonces Disponibles'
              )}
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
                <List className="w-4 sm:w-3.5 h-4 sm:h-3.5" />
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

        {/* Vehicle Cards: classés par catégorie puis par marque */}
        {vehicles.length > 0 ? (
          <div className="space-y-8">
            {groups.map((group) => {
              const CategoryIcon = getCategoryLucideIcon(group.category);
              let offset = 0;
              return (
                <section
                  key={group.category}
                  id={`category-section-${group.category}`}
                  className="space-y-4"
                  aria-label={`Catégorie ${group.category}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <h3 className="flex items-center gap-2.5 text-base sm:text-lg font-medium text-slate-900">
                      <span className="w-8 h-8 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                        <CategoryIcon className="w-4 h-4" />
                      </span>
                      <span translate="no" className="notranslate">
                        {localizeCategory(group.category, language)}
                      </span>
                      <span className="text-xs text-slate-500 font-normal">
                        {group.count} annonce{group.count > 1 ? 's' : ''}
                      </span>
                    </h3>
                    {!singleCategory && (
                      <button
                        type="button"
                        onClick={() => setFilters((prev) => ({ ...prev, category: group.category as any }))}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900 hover:underline"
                      >
                        Voir la catégorie
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="space-y-5">
                    {group.brands.map((brandGroup) => {
                      const isBrandActive =
                        !!filters.brand &&
                        filters.brand !== 'All' &&
                        filters.brand.toLowerCase() === brandGroup.brand.toLowerCase();
                      const brandOffset = offset;
                      offset += brandGroup.vehicles.length;
                      return (
                        <div key={brandGroup.brand} className="space-y-3">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => toggleBrand(brandGroup.brand)}
                              title={`Voir la gamme ${brandGroup.brand}`}
                              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-medium transition ${
                                isBrandActive
                                  ? 'bg-slate-900 text-white'
                                  : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                              }`}
                            >
                              <span>{brandGroup.brand}</span>
                              <span
                                className={`text-[10px] px-1.5 rounded-md ${
                                  isBrandActive ? 'bg-white/20 text-white' : 'bg-white text-slate-500'
                                }`}
                              >
                                {brandGroup.vehicles.length}
                              </span>
                            </button>
                          </div>
                          {renderVehicles(brandGroup.vehicles, brandOffset)}
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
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
