import React, { useMemo, useState } from 'react';
import { Search, RotateCcw, Car, Tag, Wallet, ShieldCheck, SlidersHorizontal, Bell, X, MapPin, FileText } from 'lucide-react';
import { Vehicle, VehicleFilter, VehicleCondition, Language } from '../types';
import { DICTIONARY, localizeCondition, localizeConditionField } from '../utils/formatters';

interface HomeSearchPanelProps {
  filters: VehicleFilter;
  setFilters: React.Dispatch<React.SetStateAction<VehicleFilter>>;
  vehicles: Vehicle[];
  language?: Language;
  totalResults: number;
  onSearch: () => void;
  onReset: () => void;
  onOpenFilters: () => void;
  /** Ouvre la fenêtre d'alerte pour enregistrer la recherche en cours. */
  onSaveSearch?: () => void;
  /** Défile jusqu'aux résultats sans relancer la recherche (elle démarre seule). */
  onRevealResults?: () => void;
}

interface KeywordSuggestion {
  value: string;
  kind: 'Marque' | 'Modèle' | 'Ville' | 'Annonce';
}

/** Minuscules sans accents, pour comparer « électrique » et « electrique ». */
const normalizeText = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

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
  onSaveSearch,
  onRevealResults,
}) => {
  const dict = DICTIONARY[language];
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);

  const keyword = filters.searchQuery ?? '';

  // Suggestions tirées du catalogue : marques, modèles, villes et titres d'annonces.
  const suggestions = useMemo<KeywordSuggestion[]>(() => {
    const raw = keyword.trim();
    if (!raw) return [];
    const q = normalizeText(raw);
    const seen = new Set<string>();
    const list: KeywordSuggestion[] = [];
    const add = (value: string | undefined, kind: KeywordSuggestion['kind']) => {
      const text = (value || '').trim();
      if (!text) return;
      const key = normalizeText(text);
      if (seen.has(key) || !key.includes(q)) return;
      seen.add(key);
      list.push({ value: text, kind });
    };
    for (const v of vehicles) {
      add(v.specs?.brand, 'Marque');
      add(v.specs?.model, 'Modèle');
      add(v.location?.city, 'Ville');
      add(v.title, 'Annonce');
    }
    // Les suggestions qui commencent par le texte saisi passent en premier.
    return list
      .sort((a, b) => Number(!normalizeText(a.value).startsWith(q)) - Number(!normalizeText(b.value).startsWith(q)))
      .slice(0, 7);
  }, [vehicles, keyword]);

  const pickSuggestion = (value: string) => {
    setShowSuggestions(false);
    setActiveSuggestion(-1);
    setFilters((prev) => ({ ...prev, searchQuery: value }));
    if (onRevealResults) onRevealResults();
    else onSearch();
  };

  const handleKeywordKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setShowSuggestions(true);
      setActiveSuggestion((i) => Math.min(i + 1, suggestions.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveSuggestion((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && showSuggestions && activeSuggestion >= 0 && suggestions[activeSuggestion]) {
      e.preventDefault();
      pickSuggestion(suggestions[activeSuggestion].value);
    } else if (e.key === 'Escape') {
      setShowSuggestions(false);
      setActiveSuggestion(-1);
    }
  };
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
          <p translate="no" className="notranslate text-[11px] font-medium uppercase tracking-[0.22em] text-white/70">
            GRAUTOMOBILE
          </p>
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
          {/* Recherche par mot-clé avec suggestions */}
          <div className="relative mb-2.5 sm:mb-3">
            <div className={fieldBox}>
              <label htmlFor="home-search-keyword" className={fieldLabel}>
                <Search className="w-3.5 h-3.5" />
                Mot-clé
              </label>
              <div className="flex items-center gap-1">
                <input
                  id="home-search-keyword"
                  type="text"
                  role="combobox"
                  aria-autocomplete="list"
                  aria-expanded={showSuggestions && suggestions.length > 0}
                  aria-controls="home-search-suggestions"
                  aria-activedescendant={
                    activeSuggestion >= 0 ? `home-search-suggestion-${activeSuggestion}` : undefined
                  }
                  autoComplete="off"
                  value={keyword}
                  onChange={(e) => {
                    setActiveSuggestion(-1);
                    setShowSuggestions(true);
                    setFilters((prev) => ({ ...prev, searchQuery: e.target.value || undefined }));
                  }}
                  onFocus={() => setShowSuggestions(true)}
                  onBlur={() => {
                    setShowSuggestions(false);
                    setActiveSuggestion(-1);
                  }}
                  onKeyDown={handleKeywordKeyDown}
                  placeholder="Marque, modèle, ville, équipement…"
                  className="min-w-0 flex-1 h-8 bg-transparent border-0 text-[13px] sm:text-sm text-slate-900 font-medium outline-none placeholder:text-slate-400 placeholder:font-normal"
                />
                {keyword && (
                  <button
                    type="button"
                    aria-label="Effacer le mot-clé"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setActiveSuggestion(-1);
                      setFilters((prev) => ({ ...prev, searchQuery: undefined }));
                    }}
                    className="shrink-0 rounded-full p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
            {showSuggestions && keyword.trim() !== '' && suggestions.length > 0 && (
              <ul
                id="home-search-suggestions"
                role="listbox"
                className="absolute left-0 right-0 top-full z-30 mt-2 max-h-72 overflow-y-auto rounded-2xl bg-white py-1.5 shadow-[0_18px_40px_rgba(15,23,42,0.18)]"
              >
                {suggestions.map((suggestion, index) => {
                  const Icon =
                    suggestion.kind === 'Marque'
                      ? Car
                      : suggestion.kind === 'Modèle'
                        ? Tag
                        : suggestion.kind === 'Ville'
                          ? MapPin
                          : FileText;
                  return (
                    <li
                      key={`${suggestion.kind}-${suggestion.value}`}
                      id={`home-search-suggestion-${index}`}
                      role="option"
                      aria-selected={index === activeSuggestion}
                    >
                      <button
                        type="button"
                        tabIndex={-1}
                        onMouseDown={(e) => e.preventDefault()}
                        onMouseEnter={() => setActiveSuggestion(index)}
                        onClick={() => pickSuggestion(suggestion.value)}
                        className={`flex w-full items-center gap-2.5 px-4 py-2 text-left text-[13px] transition ${
                          index === activeSuggestion ? 'bg-slate-100' : 'hover:bg-slate-50'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                        <span className="truncate text-slate-800">{suggestion.value}</span>
                        <span className="ml-auto shrink-0 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          {suggestion.kind}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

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
                <span translate="no" className="notranslate">
                  {localizeConditionField(language)}
                </span>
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
                <span translate="no" className="notranslate">
                  {dict?.searchBtn ?? 'Rechercher'}
                </span>
              </button>
            </div>
          </div>

          <div className="mt-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <span className="hidden sm:inline text-xs text-slate-500">Affinez par mot-clé, marque, modèle, prix et état.</span>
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

          {onSaveSearch && (
            <button
              type="button"
              id="home-save-search-btn"
              onClick={onSaveSearch}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-900/[0.05] hover:bg-slate-900/[0.09] px-4 py-2.5 text-xs font-medium text-slate-800 transition"
            >
              <Bell className="w-3.5 h-3.5" />
              Enregistrer ma recherche et recevoir une alerte
            </button>
          )}
        </form>
      </div>
    </section>
  );
};
