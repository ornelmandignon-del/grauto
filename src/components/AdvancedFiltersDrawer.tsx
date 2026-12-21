import React, { useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Search, MapPin, SlidersHorizontal, X, Check, Car, ChevronRight } from 'lucide-react';
import { Vehicle, VehicleFilter, Language, FuelType, TransmissionType } from '../types';
import { DICTIONARY, localizeCategory, localizeFuel, localizeTransmission } from '../utils/formatters';
import { getCategoryLucideIcon } from './BrandCategoryGrid';

interface AdvancedFiltersDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  filters: VehicleFilter;
  setFilters: React.Dispatch<React.SetStateAction<VehicleFilter>>;
  vehicles: Vehicle[];
  language: Language;
  totalResults: number;
  onSearch: () => void;
  onReset: () => void;
}

const CATEGORIES = ['SUV', 'Berline', 'Coupé', 'Cabriolet', 'Break', 'Citadine', 'Utilitaire', 'Supercar'];
const FUELS: (FuelType | 'All')[] = ['All', 'Essence', 'Diesel', 'Hybride', 'Électrique'];
const TRANSMISSIONS: (TransmissionType | 'All')[] = ['All', 'Automatique', 'Manuelle'];

/** Tiroir des filtres avancés : catégories, marque, budget, carburant, boîte, ville. */
export const AdvancedFiltersDrawer: React.FC<AdvancedFiltersDrawerProps> = ({
  isOpen,
  onClose,
  filters,
  setFilters,
  vehicles,
  language,
  totalResults,
  onSearch,
  onReset,
}) => {
  const dict = DICTIONARY[language];

  // Marques et villes réelles du catalogue.
  const brands = useMemo(() => {
    const counts = new Map<string, number>();
    for (const v of vehicles) {
      const brand = v.specs?.brand?.trim();
      if (brand) counts.set(brand, (counts.get(brand) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr'));
  }, [vehicles]);

  const cities = useMemo(() => {
    const set = new Set<string>();
    for (const v of vehicles) {
      const city = v.location?.city?.trim();
      if (city) set.add(city);
    }
    if (filters.city && filters.city !== 'All') set.add(filters.city);
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'fr'));
  }, [vehicles, filters.city]);

  const selectedCategoriesArray = useMemo(() => {
    if (!filters.category || filters.category === 'All') return [];
    return String(filters.category)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }, [filters.category]);

  const activeFiltersCount = [
    filters.searchQuery && filters.searchQuery.trim() !== '',
    filters.brand && filters.brand !== 'All',
    filters.model && filters.model.trim() !== '',
    filters.category && filters.category !== 'All',
    filters.fuel && filters.fuel !== 'All',
    filters.transmission && filters.transmission !== 'All',
    filters.condition && filters.condition !== 'All',
    filters.city && filters.city !== 'All',
    filters.minPrice !== undefined || filters.maxPrice !== undefined,
  ].filter(Boolean).length;

  // Empêche le défilement de la page derrière le tiroir ouvert.
  useEffect(() => {
    if (!isOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen]);

  // Fermeture avec la touche Échap.
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const getCategoryCount = (categoryName: string) =>
    vehicles.filter((v) => v.category && v.category.toLowerCase() === categoryName.toLowerCase()).length;

  const handleCategoryToggle = (cat: string) => {
    const next = selectedCategoriesArray.includes(cat)
      ? selectedCategoriesArray.filter((c) => c !== cat)
      : [...selectedCategoriesArray, cat];
    setFilters((prev) => ({
      ...prev,
      category: next.length > 0 ? (next.join(',') as VehicleFilter['category']) : 'All',
    }));
  };

  const handleApplyAndClose = () => {
    onSearch();
    onClose();
  };

  if (!isOpen) return null;

  return createPortal(
    <>
      <div onClick={onClose} className="fixed inset-0 bg-slate-950/40 backdrop-blur-xs z-50" />

      <div
        id="advanced-filters-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Tous les filtres"
        className="fixed inset-y-0 right-0 z-50 flex h-[100dvh] max-h-[100dvh] w-full max-w-full flex-col overflow-hidden bg-white shadow-xl animate-in slide-in-from-right duration-300 sm:w-[440px]"
      >
        {/* En-tête */}
        <div className="flex shrink-0 items-center justify-between gap-4 bg-slate-50/70 px-5 py-4 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-slate-100 text-slate-900 rounded-xl">
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-medium text-slate-900 flex items-center gap-2">Tous les filtres</h2>
              <p className="text-xs text-slate-500 font-light">
                {activeFiltersCount > 0 ? `${activeFiltersCount} filtre(s) sélectionné(s)` : 'Ajustez votre recherche'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {activeFiltersCount > 0 && (
              <button onClick={onReset} className="text-xs font-normal text-slate-500 hover:text-red-600 transition">
                Réinitialiser
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer les filtres"
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Contenu défilant */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 space-y-6">
          {/* Catégories */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <Car className="w-3.5 h-3.5 text-slate-600" />
                Catégories de Véhicules
              </label>
              {selectedCategoriesArray.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setFilters((prev) => ({ ...prev, category: 'All' }))}
                  className="text-xs font-normal text-slate-700 hover:underline"
                >
                  Toutes les catégories
                </button>
              ) : (
                <span className="text-[11px] text-slate-400 font-light">Toutes sélectionnées</span>
              )}
            </div>
            <div className="grid grid-cols-1 gap-1.5 pt-1">
              {CATEGORIES.map((cat) => {
                const count = getCategoryCount(cat);
                const IconComponent = getCategoryLucideIcon(cat);
                const isSelected = selectedCategoriesArray.includes(cat);
                return (
                  <label
                    key={cat}
                    onClick={() => handleCategoryToggle(cat)}
                    className={`flex items-center justify-between p-2.5 rounded-xl cursor-pointer transition duration-150 select-none ${
                      isSelected ? 'bg-slate-100/80' : 'bg-slate-50/50 hover:bg-slate-100/50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`w-4 h-4 rounded-md flex items-center justify-center transition ${
                          isSelected ? 'bg-slate-900 text-white' : 'bg-white text-transparent ring-1 ring-slate-200'
                        }`}
                      >
                        <Check className="w-3 h-3 stroke-[2.5]" />
                      </div>
                      <div className="flex items-center gap-2">
                        <IconComponent className={`w-3.5 h-3.5 ${isSelected ? 'text-slate-900' : 'text-slate-500'}`} />
                        <span
                          translate="no"
                          className={`notranslate text-xs ${isSelected ? 'text-slate-900 font-medium' : 'text-slate-700 font-normal'}`}
                        >
                          {localizeCategory(cat, language)}
                        </span>
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-normal px-2 py-0.5 rounded-md transition ${
                        isSelected ? 'bg-slate-900 text-white' : 'bg-slate-200/70 text-slate-600'
                      }`}
                    >
                      {count}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Marque */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-slate-700 uppercase tracking-wider">Marque</label>
              {filters.brand && filters.brand !== 'All' && (
                <button
                  type="button"
                  onClick={() => setFilters((prev) => ({ ...prev, brand: 'All', model: undefined }))}
                  className="text-xs font-normal text-slate-700 hover:underline"
                >
                  Toutes
                </button>
              )}
            </div>
            <select
              value={filters.brand || 'All'}
              onChange={(e) => setFilters((prev) => ({ ...prev, brand: e.target.value, model: undefined }))}
              className="w-full px-3 py-2.5 bg-slate-50 rounded-xl text-xs font-normal text-slate-900 focus:ring-2 focus:ring-slate-900/10 outline-none transition"
            >
              <option value="All">Toutes les marques</option>
              {brands.map(([name, count]) => (
                <option key={name} value={name}>
                  {name} ({count})
                </option>
              ))}
            </select>
          </div>

          {/* Budget max */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700 uppercase tracking-wider">{dict.filterMaxPrice} (€)</label>
            <select
              value={filters.maxPrice || ''}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, maxPrice: e.target.value ? Number(e.target.value) : undefined }))
              }
              className="w-full px-3 py-2.5 bg-slate-50 rounded-xl text-xs font-normal text-slate-900 focus:ring-2 focus:ring-slate-900/10 outline-none transition"
            >
              <option value="">Tous les budgets</option>
              <option value="20000">Jusqu'à 20 000 €</option>
              <option value="40000">Jusqu'à 40 000 €</option>
              <option value="60000">Jusqu'à 60 000 €</option>
              <option value="100000">Jusqu'à 100 000 €</option>
              <option value="150000">Jusqu'à 150 000 €</option>
            </select>
          </div>

          {/* Carburant */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700 uppercase tracking-wider">{dict.filterFuel}</label>
            <div className="grid grid-cols-2 gap-1.5">
              {FUELS.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilters((prev) => ({ ...prev, fuel: f }))}
                  translate={f === 'All' ? undefined : 'no'}
                  className={`py-2 px-2.5 rounded-lg text-xs font-normal transition ${
                    f === 'All' ? '' : 'notranslate'
                  } ${
                    filters.fuel === f || (f === 'All' && !filters.fuel)
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {localizeFuel(f, language)}
                </button>
              ))}
            </div>
          </div>

          {/* Boîte de vitesse */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700 uppercase tracking-wider">{dict.filterTransmission}</label>
            <div className="grid grid-cols-3 gap-1.5">
              {TRANSMISSIONS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setFilters((prev) => ({ ...prev, transmission: t }))}
                  translate={t === 'All' ? undefined : 'no'}
                  className={`py-2 px-2 rounded-lg text-xs font-normal transition ${
                    t === 'All' ? '' : 'notranslate'
                  } ${
                    filters.transmission === t || (t === 'All' && !filters.transmission)
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {localizeTransmission(t, language)}
                </button>
              ))}
            </div>
          </div>

          {/* Ville */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-slate-600" />
              {dict.filterCity}
            </label>
            <select
              value={filters.city || 'All'}
              onChange={(e) => setFilters((prev) => ({ ...prev, city: e.target.value }))}
              className="w-full px-3 py-2.5 bg-slate-50 rounded-xl text-xs font-normal text-slate-900 focus:ring-2 focus:ring-slate-900/10 outline-none transition"
            >
              <option value="All">Toutes les villes</option>
              {cities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Pied */}
        <div className="shrink-0 bg-white p-4 space-y-2 border-t border-slate-100">
          <button
            type="button"
            id="advanced-filters-apply-btn"
            onClick={handleApplyAndClose}
            className="w-full bg-slate-900 hover:bg-slate-800 text-white font-normal py-3 px-4 rounded-xl shadow-xs flex items-center justify-center gap-2 transition active:scale-98 text-xs"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Voir les {totalResults} véhicules</span>
            <ChevronRight className="w-3.5 h-3.5 ml-auto" />
          </button>
        </div>
      </div>
    </>,
    document.body,
  );
};
