import React, { useMemo } from 'react';
import { Search, RotateCcw, Car, Tag, Wallet, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { Vehicle, VehicleFilter, VehicleCondition, Language } from '../types';
import { localizeCondition } from '../utils/formatters';

interface HomeSearchPanelProps {
  filters: VehicleFilter;
  setFilters: React.Dispatch<React.SetStateAction<VehicleFilter>>;
  vehicles: Vehicle[];
  language?: Language;
  totalResults: number;
  onSearch: () => void;
  onReset: () => void;
  onOpenFilters: () => void;
}

interface PriceRange {
  id: string;
  label: string;
  min?: number;
  max?: number;
}

const PRICE_RANGES: PriceRange[] = [
  { id: 'all', label: 'Tous les prix' },
  { id: '0-10000', label: 'Moins de 10 000 €', max: 10000 },
  { id: '10000-20000', label: '10 000 – 20 000 €', min: 10000, max: 20000 },
  { id: '20000-35000', label: '20 000 – 35 000 €', min: 20000, max: 35000 },
  { id: '35000-50000', label: '35 000 – 50 000 €', min: 35000, max: 50000 },
  { id: '50000-75000', label: '50 000 – 75 000 €', min: 50000, max: 75000 },
  { id: '75000+', label: 'Plus de 75 000 €', min: 75000 },
];

const CONDITIONS: (VehicleCondition | 'All')[] = ['All', 'Occasion', 'Neuf', 'Certifié / Garantie'];

export const HomeSearchPanel: React.FC<HomeSearchPanelProps> = ({
  filters,
  setFilters,
  vehicles,
  language = 'fr',
  totalResults,
  onSearch,
  onReset,
  onOpenFilters,
}) => {
  // Marques réelles du catalogue, triées par nombre d'annonces.
  const brands = useMemo(() => {
    const counts = new Map<string, number>();
    for (const v of vehicles) {
      const brand = v.specs?.brand?.trim();
      if (!brand) continue;
      counts.set(brand, (counts.get(brand) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr'))
      .map(([name, count]) => ({ name, count }));
  }, [vehicles]);

  // Modèles du catalogue : limités à la marque choisie quand elle est définie.
  const models = useMemo(() => {
    const selectedBrand = filters.brand && filters.brand !== 'All' ? filters.brand.toLowerCase() : null;
    const set = new Set<string>();
    for (const v of vehicles) {
      if (selectedBrand && (v.specs?.brand || '').toLowerCase() !== selectedBrand) continue;
      const model = v.specs?.model?.trim();
      if (model) set.add(model);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'fr'));
  }, [vehicles, filters.brand]);

  const priceRangeId =
    PRICE_RANGES.find((range) => range.min === filters.minPrice && range.max === filters.maxPrice)?.id ?? 'all';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearch();
  };

  const handleBrandChange = (brand: string) => {
    setFilters((prev) => ({ ...prev, brand, model: undefined }));
  };

  const handlePriceChange = (id: string) => {
    const range = PRICE_RANGES.find((item) => item.id === id);
    setFilters((prev) => ({
      ...prev,
      minPrice: range?.min,
      maxPrice: range?.max,
    }));
  };

  // Champs doux : fond clair, sans bordure.
  const fieldBox =
    'rounded-2xl bg-slate-100/80 hover:bg-slate-100 focus-within:bg-white focus-within:ring-2 focus-within:ring-slate-900/10 transition px-3.5 pt-2.5 pb-1.5';
  const fieldLabel = 'flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500';
  const fieldSelect =
    'mt-0.5 w-full h-7 bg-transparent border-0 text-[13px] sm:text-sm text-slate-900 font-medium outline-none cursor-pointer';

  return (
    <section id="quick-search-box" className="relative overflow-hidden bg-slate-950 scroll-mt-20">
      {/* Photo d'en-tête avec voile noir pour garder le texte et le filtre lisibles */}
      <img
        src="/hero-car.jpg"
        alt=""
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-cover object-[68%_center] sm:object-center"
      />
      <div className="absolute inset-0 bg-black/65" />
      <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/75 to-transparent" />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 pt-8 pb-6 sm:pt-14 sm:pb-10">
        <div className="mb-5 sm:mb-8 max-w-2xl">
          <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-white/70">GRAUTOMOBILE</p>
          <h1 className="mt-2 text-[28px] leading-tight sm:text-5xl font-semibold tracking-tight text-white">
            Trouvez votre prochaine voiture
          </h1>
          <p className="mt-2 text-sm sm:text-base text-white/75">
            Voitures neuves et d'occasion — <span className="font-medium text-white">{totalResults} véhicules</span> disponibles
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-white/95 backdrop-blur-md rounded-[28px] shadow-[0_20px_50px_rgba(0,0,0,0.28)] p-3 sm:p-4"
        >
          <div className="grid grid-cols-2 lg:grid-cols-[1.25fr_1.25fr_1.05fr_1fr_auto] gap-2.5 sm:gap-3">
            {/* Marque */}
            <div className={`col-span-2 sm:col-span-1 ${fieldBox}`}>
              <label htmlFor="home-search-brand" className={fieldLabel}>
                <Car className="w-3.5 h-3.5" />
                Marque
              </label>
              <select
                id="home-search-brand"
                value={filters.brand && filters.brand !== 'All' ? filters.brand : 'All'}
                onChange={(e) => handleBrandChange(e.target.value)}
                className={fieldSelect}
              >
                <option value="All">Toutes les marques</option>
                {brands.map((brand) => (
                  <option key={brand.name} value={brand.name}>
                    {brand.name} ({brand.count})
                  </option>
                ))}
              </select>
            </div>

            {/* Modèle */}
            <div className={`col-span-2 sm:col-span-1 ${fieldBox}`}>
              <label htmlFor="home-search-model" className={fieldLabel}>
                <Tag className="w-3.5 h-3.5" />
                Modèle
              </label>
              <select
                id="home-search-model"
                value={filters.model || ''}
                onChange={(e) => setFilters((prev) => ({ ...prev, model: e.target.value || undefined }))}
                className={fieldSelect}
              >
                <option value="">Tous les modèles</option>
                {models.map((model) => (
                  <option key={model} value={model}>
                    {model}
                  </option>
                ))}
              </select>
            </div>

            {/* Prix */}
            <div className={fieldBox}>
              <label htmlFor="home-search-price" className={fieldLabel}>
                <Wallet className="w-3.5 h-3.5" />
                Prix
              </label>
              <select
                id="home-search-price"
                value={priceRangeId}
                onChange={(e) => handlePriceChange(e.target.value)}
                className={fieldSelect}
              >
                {PRICE_RANGES.map((range) => (
                  <option key={range.id} value={range.id}>
                    {range.label}
                  </option>
                ))}
              </select>
            </div>

            {/* État */}
            <div className={fieldBox}>
              <label htmlFor="home-search-condition" className={fieldLabel}>
                <ShieldCheck className="w-3.5 h-3.5" />
                État
              </label>
              <select
                id="home-search-condition"
                translate="no"
                value={filters.condition || 'All'}
                onChange={(e) => setFilters((prev) => ({ ...prev, condition: e.target.value as VehicleCondition | 'All' }))}
                className={`${fieldSelect} notranslate`}
              >
                {CONDITIONS.map((cond) => (
                  <option key={cond} value={cond}>
                    {localizeCondition(cond, language)}
                  </option>
                ))}
              </select>
            </div>

            {/* Bouton Rechercher */}
            <div className="col-span-2 lg:col-span-1 flex">
              <button
                type="submit"
                id="home-search-submit"
                className="w-full min-h-[56px] lg:min-h-0 lg:h-full px-6 rounded-2xl bg-slate-900 hover:bg-black text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition active:scale-[0.99] shadow-[0_8px_20px_rgba(15,23,42,0.18)]"
              >
                <Search className="w-4 h-4" />
                <span>Rechercher</span>
              </button>
            </div>
          </div>

          <div className="mt-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <span className="hidden sm:inline text-xs text-slate-500">Affinez par marque, modèle, prix et état.</span>
            <div className="flex items-center gap-2 sm:gap-3">
              <button
                type="button"
                id="home-open-filters-btn"
                onClick={onOpenFilters}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-2xl bg-slate-100 hover:bg-slate-200 px-4 py-2.5 sm:py-2 text-xs font-medium text-slate-800 transition"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Tous les filtres
              </button>
              <button
                type="button"
                onClick={onReset}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-2xl bg-slate-100 hover:bg-slate-200 px-4 py-2.5 sm:py-2 text-xs font-medium text-slate-700 transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Effacer les critères
              </button>
            </div>
          </div>
        </form>
      </div>
    </section>
  );
};
