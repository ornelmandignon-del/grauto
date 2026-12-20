import React, { useMemo } from 'react';
import { Search, RotateCcw, Car, Tag, Wallet, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { Vehicle, VehicleFilter, Currency, VehicleCondition } from '../types';
import { formatPrice } from '../utils/formatters';

interface HomeSearchPanelProps {
  filters: VehicleFilter;
  setFilters: React.Dispatch<React.SetStateAction<VehicleFilter>>;
  vehicles: Vehicle[];
  currency: Currency;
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
  { id: '10000-20000', label: '10 000 € – 20 000 €', min: 10000, max: 20000 },
  { id: '20000-35000', label: '20 000 € – 35 000 €', min: 20000, max: 35000 },
  { id: '35000-50000', label: '35 000 € – 50 000 €', min: 35000, max: 50000 },
  { id: '50000-75000', label: '50 000 € – 75 000 €', min: 50000, max: 75000 },
  { id: '75000+', label: 'Plus de 75 000 €', min: 75000 },
];

const CONDITIONS: (VehicleCondition | 'All')[] = ['All', 'Occasion', 'Neuf', 'Certifié / Garantie'];

export const HomeSearchPanel: React.FC<HomeSearchPanelProps> = ({
  filters,
  setFilters,
  vehicles,
  currency,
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

  const priceRangeId = useMemo(() => {
    const found = PRICE_RANGES.find(
      (range) => (range.min ?? undefined) === (filters.minPrice ?? undefined) && (range.max ?? undefined) === (filters.maxPrice ?? undefined),
    );
    return found ? found.id : 'all';
  }, [filters.minPrice, filters.maxPrice]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearch();
    window.setTimeout(() => {
      document.getElementById('vehicle-results')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  };

  const handleBrandChange = (brand: string) => {
    setFilters((prev) => ({ ...prev, brand: brand === 'All' ? 'All' : brand, model: undefined }));
  };

  const handlePriceChange = (id: string) => {
    const range = PRICE_RANGES.find((item) => item.id === id);
    setFilters((prev) => ({
      ...prev,
      minPrice: range?.min,
      maxPrice: range?.max,
    }));
  };

  const fieldLabel = 'flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-500 mb-1.5';
  const fieldSelect =
    'w-full h-11 px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 font-medium outline-none focus:border-slate-900 focus:bg-white transition cursor-pointer';

  return (
    <section id="quick-search-box" className="bg-white border-b border-slate-200 scroll-mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 pb-5 sm:pt-8 sm:pb-6">
        <div className="mb-4 sm:mb-5">
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-blue-600">GRAUTOMOBILE</p>
          <h1 className="mt-1 text-2xl sm:text-[32px] font-semibold tracking-tight text-slate-900">
            Trouvez votre prochaine voiture
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Voitures neuves et d'occasion — <span className="font-medium text-slate-700">{totalResults} véhicules</span> disponibles
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-white border border-slate-200 rounded-2xl shadow-[0_6px_24px_rgba(15,23,42,0.06)] p-3 sm:p-4"
        >
          <div className="grid grid-cols-2 lg:grid-cols-[1.25fr_1.25fr_1.1fr_1fr_auto] gap-2.5 sm:gap-3">
            {/* Marque */}
            <div className="col-span-2 sm:col-span-1">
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
            <div className="col-span-2 sm:col-span-1">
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
            <div>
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
            <div>
              <label htmlFor="home-search-condition" className={fieldLabel}>
                <ShieldCheck className="w-3.5 h-3.5" />
                État
              </label>
              <select
                id="home-search-condition"
                value={filters.condition || 'All'}
                onChange={(e) => setFilters((prev) => ({ ...prev, condition: e.target.value as VehicleCondition | 'All' }))}
                className={fieldSelect}
              >
                {CONDITIONS.map((cond) => (
                  <option key={cond} value={cond}>
                    {cond === 'All' ? 'Tous les états' : cond}
                  </option>
                ))}
              </select>
            </div>

            {/* Bouton Rechercher */}
            <div className="col-span-2 lg:col-span-1 flex items-end">
              <button
                type="submit"
                id="home-search-submit"
                className="w-full h-11 px-5 rounded-xl bg-slate-900 hover:bg-blue-700 text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition active:scale-[0.99]"
              >
                <Search className="w-4 h-4" />
                <span>Rechercher</span>
              </button>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-slate-500">
              Affinez par marque, modèle, prix et état.
              {filters.maxPrice ? ` Budget max : ${formatPrice(filters.maxPrice, currency)}.` : ''}
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                id="home-open-filters-btn"
                onClick={onOpenFilters}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-800 transition"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Tous les filtres
              </button>
              <button
                type="button"
                onClick={onReset}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 transition"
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
