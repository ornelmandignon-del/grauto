import React, { useState, useRef, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Search,
  MapPin,
  SlidersHorizontal,
  RotateCcw,
  X,
  Check,
  Car,
  ChevronRight,
  Filter,
  TrendingUp,
  Clock,
  ArrowUpRight,
  Wind,
  Compass,
  Sun,
  Flame,
  Truck,
  Zap,
} from 'lucide-react';
import { VehicleFilter, Language, FuelType, TransmissionType, VehicleCondition, Vehicle, Currency } from '../types';
import { DICTIONARY, formatPrice } from '../utils/formatters';
import { fetchClientPreferences, pushClientPreferences } from '../services/clientState';

interface QuickSearchBoxProps {
  filters: VehicleFilter;
  setFilters: React.Dispatch<React.SetStateAction<VehicleFilter>>;
  language: Language;
  vehicles?: Vehicle[];
  currency?: Currency;
  onSearch: () => void;
  onReset: () => void;
  onSelectVehicle?: (vehicle: Vehicle) => void;
  totalResults: number;
}

const BRANDS = [
  'All',
  'Porsche',
  'BMW',
  'Tesla',
  'Mercedes-Benz',
  'Audi',
  'Peugeot',
  'Land Rover',
  'Volkswagen',
  'Toyota',
];
const CATEGORIES = ['SUV', 'Berline', 'Coupé', 'Cabriolet', 'Break', 'Citadine', 'Utilitaire', 'Supercar'];
const FUELS: (FuelType | 'All')[] = ['All', 'Essence', 'Diesel', 'Hybride', 'Électrique'];
const TRANSMISSIONS: (TransmissionType | 'All')[] = ['All', 'Automatique', 'Manuelle'];
const CITIES = ['All', 'Paris', 'Lyon', 'Nice', 'Bordeaux', 'Genève', 'Marseille', 'Casablanca', 'Alger', 'Bruxelles'];

interface SuggestedModel {
  brand: string;
  model: string;
  fullName: string;
  count: number;
  minPrice: number;
  category: string;
  fuelTypes: string[];
  sampleImage: string;
}

const getCategorySidebarIcon = (name: string) => {
  const lower = (name || '').toLowerCase();
  if (lower.includes('coupé') || lower.includes('coupe')) return Wind;
  if (lower.includes('suv') || lower.includes('4x4')) return Compass;
  if (lower.includes('berline') || lower.includes('sedan')) return Car;
  if (lower.includes('break') || lower.includes('wagon')) return Car;
  if (lower.includes('citadine') || lower.includes('compact')) return Zap;
  if (lower.includes('cabriolet') || lower.includes('convertible')) return Sun;
  if (lower.includes('supercar') || lower.includes('sport')) return Flame;
  if (lower.includes('utilitaire') || lower.includes('van')) return Truck;
  return Car;
};

export const QuickSearchBox: React.FC<QuickSearchBoxProps> = ({
  filters,
  setFilters,
  language,
  vehicles = [],
  currency = 'EUR',
  onSearch,
  onReset,
  onSelectVehicle,
  totalResults,
}) => {
  const dict = DICTIONARY[language];
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('grauto_recent_searches');
      return saved ? JSON.parse(saved) : ['Porsche 911', 'BMW M4', 'Tesla Model 3'];
    } catch {
      return ['Porsche 911', 'BMW M4', 'Tesla Model 3'];
    }
  });

  const searchContainerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Empêche le défilement de la page derrière le tiroir ouvert.
  useEffect(() => {
    if (!isSidebarOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isSidebarOpen]);

  // Historique des recherches : le serveur fait foi s'il a déjà un enregistrement.
  useEffect(() => {
    let cancelled = false;
    fetchClientPreferences()
      .then((remote) => {
        if (cancelled || !remote) return;
        if (remote.updatedAt) {
          const remoteSearches = Array.isArray(remote.recentSearches) ? remote.recentSearches.slice(0, 5) : [];
          setRecentSearches(remoteSearches);
          try {
            if (remoteSearches.length > 0) {
              localStorage.setItem('grauto_recent_searches', JSON.stringify(remoteSearches));
            } else {
              localStorage.removeItem('grauto_recent_searches');
            }
          } catch {}
          return;
        }
        try {
          const saved = localStorage.getItem('grauto_recent_searches');
          if (saved) {
            const parsed = JSON.parse(saved);
            if (Array.isArray(parsed) && parsed.length > 0) {
              void pushClientPreferences({ recentSearches: parsed.slice(0, 5) }).catch(() => {});
            }
          }
        } catch {}
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
        setHighlightedIndex(-1);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const saveRecentSearch = (query: string) => {
    if (!query || query.trim().length === 0) return;
    const trimmed = query.trim();
    setRecentSearches((prev) => {
      const filtered = prev.filter((s) => s.toLowerCase() !== trimmed.toLowerCase());
      const updated = [trimmed, ...filtered].slice(0, 5);
      try {
        localStorage.setItem('grauto_recent_searches', JSON.stringify(updated));
      } catch (err) {
        console.error('Error saving recent searches:', err);
      }
      void pushClientPreferences({ recentSearches: updated }).catch(() => {});
      return updated;
    });
  };

  const removeRecentSearch = (e: React.MouseEvent, item: string) => {
    e.stopPropagation();
    setRecentSearches((prev) => {
      const updated = prev.filter((s) => s !== item);
      try {
        localStorage.setItem('grauto_recent_searches', JSON.stringify(updated));
      } catch (err) {
        console.error('Error updating recent searches:', err);
      }
      void pushClientPreferences({ recentSearches: updated }).catch(() => {});
      return updated;
    });
  };

  const clearAllRecentSearches = (e: React.MouseEvent) => {
    e.stopPropagation();
    setRecentSearches([]);
    try {
      localStorage.removeItem('grauto_recent_searches');
    } catch {}
    void pushClientPreferences({ recentSearches: [] }).catch(() => {});
  };

  const cleanQuery = (filters.searchQuery || '').trim().toLowerCase();

  // Compute Model Suggestions from available vehicles data
  const { suggestedModels, matchedVehicles, matchedBrands, popularModels } = useMemo(() => {
    const modelMap = new Map<
      string,
      {
        brand: string;
        model: string;
        vehicles: Vehicle[];
      }
    >();

    vehicles.forEach((v) => {
      const brand = v.specs?.brand || '';
      const model = v.specs?.model || v.title.replace(brand, '').trim();
      const key = `${brand.toLowerCase()}___${model.toLowerCase()}`;

      if (!modelMap.has(key)) {
        modelMap.set(key, { brand, model, vehicles: [] });
      }
      modelMap.get(key)!.vehicles.push(v);
    });

    const allModelsList: SuggestedModel[] = Array.from(modelMap.values()).map((item) => {
      const prices = item.vehicles.map((v) => v.price).filter(Boolean);
      const minPrice = prices.length > 0 ? Math.min(...prices) : 0;
      const fuels = Array.from(new Set(item.vehicles.map((v) => v.specs?.fuel).filter(Boolean))) as string[];
      const category = item.vehicles[0]?.category || 'Véhicule';
      const sampleImage =
        item.vehicles[0]?.images?.[0] ||
        'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=1200&q=80';

      return {
        brand: item.brand,
        model: item.model,
        fullName: `${item.brand} ${item.model}`,
        count: item.vehicles.length,
        minPrice,
        category,
        fuelTypes: fuels,
        sampleImage,
      };
    });

    // Sort popular models by count / price
    const popular = [...allModelsList].sort((a, b) => b.count - a.count).slice(0, 4);

    if (!cleanQuery) {
      return {
        suggestedModels: [],
        matchedVehicles: [],
        matchedBrands: [],
        popularModels: popular,
      };
    }

    // Filter models matching query
    const filteredModels = allModelsList
      .filter((m) => {
        const queryInModel = m.model.toLowerCase().includes(cleanQuery);
        const queryInBrand = m.brand.toLowerCase().includes(cleanQuery);
        const queryInFullName = m.fullName.toLowerCase().includes(cleanQuery);
        return queryInModel || queryInBrand || queryInFullName;
      })
      .slice(0, 5);

    // Filter direct vehicle cards matching query
    const filteredVehicles = vehicles
      .filter((v) => {
        const titleMatch = v.title.toLowerCase().includes(cleanQuery);
        const brandMatch = v.specs?.brand?.toLowerCase().includes(cleanQuery);
        const modelMatch = v.specs?.model?.toLowerCase().includes(cleanQuery);
        const cityMatch = v.location?.city?.toLowerCase().includes(cleanQuery);
        return titleMatch || brandMatch || modelMatch || cityMatch;
      })
      .slice(0, 3);

    // Filter brands matching query
    const uniqueBrands = Array.from(new Set(vehicles.map((v) => v.specs?.brand).filter(Boolean))) as string[];
    const filteredBrands = uniqueBrands.filter((b) => b.toLowerCase().includes(cleanQuery)).slice(0, 3);

    return {
      suggestedModels: filteredModels,
      matchedVehicles: filteredVehicles,
      matchedBrands: filteredBrands,
      popularModels: popular,
    };
  }, [vehicles, cleanQuery]);

  // Total selectable items in autocomplete for keyboard navigation
  const selectableItems = useMemo(() => {
    if (!cleanQuery) {
      return [
        ...recentSearches.map((s) => ({ type: 'recent' as const, value: s })),
        ...popularModels.map((m) => ({ type: 'popular_model' as const, model: m })),
      ];
    }
    return [
      ...suggestedModels.map((m) => ({ type: 'model' as const, model: m })),
      ...matchedVehicles.map((v) => ({ type: 'vehicle' as const, vehicle: v })),
      ...matchedBrands.map((b) => ({ type: 'brand' as const, brand: b })),
    ];
  }, [cleanQuery, recentSearches, popularModels, suggestedModels, matchedVehicles, matchedBrands]);

  // Handle Selection of a Model Suggestion
  const handleSelectModel = (modelItem: SuggestedModel) => {
    setFilters((prev) => ({
      ...prev,
      searchQuery: modelItem.fullName,
      brand: modelItem.brand || 'All',
    }));
    saveRecentSearch(modelItem.fullName);
    setIsDropdownOpen(false);
    setHighlightedIndex(-1);
    onSearch();
  };

  // Handle Selection of Direct Vehicle
  const handleSelectDirectVehicle = (v: Vehicle) => {
    saveRecentSearch(v.title);
    setIsDropdownOpen(false);
    setHighlightedIndex(-1);
    if (onSelectVehicle) {
      onSelectVehicle(v);
    } else {
      setFilters((prev) => ({ ...prev, searchQuery: v.title }));
      onSearch();
    }
  };

  // Handle Selection of a Brand
  const handleSelectBrand = (brandName: string) => {
    setFilters((prev) => ({
      ...prev,
      brand: brandName,
      searchQuery: '',
    }));
    saveRecentSearch(brandName);
    setIsDropdownOpen(false);
    setHighlightedIndex(-1);
    onSearch();
  };

  // Handle Selection of a Recent Search
  const handleSelectRecent = (term: string) => {
    setFilters((prev) => ({ ...prev, searchQuery: term }));
    saveRecentSearch(term);
    setIsDropdownOpen(false);
    setHighlightedIndex(-1);
    onSearch();
  };

  // Keyboard navigation inside Autocomplete
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isDropdownOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setIsDropdownOpen(true);
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev < selectableItems.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev > 0 ? prev - 1 : selectableItems.length - 1));
    } else if (e.key === 'Enter') {
      if (highlightedIndex >= 0 && selectableItems[highlightedIndex]) {
        e.preventDefault();
        const selected = selectableItems[highlightedIndex];
        if (selected.type === 'model' || selected.type === 'popular_model') {
          handleSelectModel(selected.model);
        } else if (selected.type === 'vehicle') {
          handleSelectDirectVehicle(selected.vehicle);
        } else if (selected.type === 'brand') {
          handleSelectBrand(selected.brand);
        } else if (selected.type === 'recent') {
          handleSelectRecent(selected.value);
        }
      } else {
        saveRecentSearch(filters.searchQuery || '');
        setIsDropdownOpen(false);
        onSearch();
      }
    } else if (e.key === 'Escape') {
      setIsDropdownOpen(false);
      setHighlightedIndex(-1);
    }
  };

  // Text Highlighting Helper
  const highlightMatch = (text: string, query: string) => {
    if (!query || !text) return text;
    const parts = text.split(new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'));
    return (
      <span>
        {parts.map((part, i) =>
          part.toLowerCase() === query.toLowerCase() ? (
            <span key={i} className="font-extrabold text-slate-900 bg-slate-50 px-0.5 rounded">
              {part}
            </span>
          ) : (
            part
          ),
        )}
      </span>
    );
  };

  // Count active filters for badge
  const activeFiltersCount = [
    filters.searchQuery && filters.searchQuery.trim() !== '',
    filters.brand && filters.brand !== 'All',
    filters.category && filters.category !== 'All',
    filters.fuel && filters.fuel !== 'All',
    filters.transmission && filters.transmission !== 'All',
    filters.condition && filters.condition !== 'All',
    filters.city && filters.city !== 'All',
    filters.maxPrice !== undefined,
  ].filter(Boolean).length;

  // Selected categories parsed array
  const selectedCategoriesArray = React.useMemo(() => {
    if (!filters.category || filters.category === 'All') return [];
    return filters.category
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }, [filters.category]);

  // Calculate count per category dynamically from vehicles
  const getCategoryCount = (categoryName: string) => {
    if (!vehicles || vehicles.length === 0) return 0;
    return vehicles.filter((v) => v.category && v.category.toLowerCase() === categoryName.toLowerCase()).length;
  };

  // Toggle single category selection
  const handleCategoryToggle = (cat: string) => {
    let newSelected: string[];
    if (selectedCategoriesArray.includes(cat)) {
      newSelected = selectedCategoriesArray.filter((c) => c !== cat);
    } else {
      newSelected = [...selectedCategoriesArray, cat];
    }

    if (newSelected.length === 0) {
      setFilters((prev) => ({ ...prev, category: 'All' }));
    } else {
      setFilters((prev) => ({ ...prev, category: newSelected.join(',') as any }));
    }
  };

  const handleSelectAllCategories = () => {
    setFilters((prev) => ({ ...prev, category: 'All' }));
  };

  const handleConditionTab = (cond: VehicleCondition | 'All') => {
    setFilters((prev) => ({ ...prev, condition: cond }));
  };

  const handleApplyAndClose = () => {
    onSearch();
    setIsSidebarOpen(false);
  };

  return (
    <>
      {/* Main Search Bar Container */}
      <div
        id="quick-search-box"
        ref={searchContainerRef}
        className="relative z-30 scroll-mt-24 mt-4 md:-mt-20 mb-8 max-w-4xl mx-4 sm:mx-auto bg-white rounded-3xl shadow-[0_12px_36px_rgba(0,0,0,0.08)] p-4 sm:p-6 transition-colors"
      >
        {/* Top Search Input & Filter Button Row */}
        <div className="flex items-center gap-2 md:gap-3">
          {/* Main Search Keyword Field with Auto-Completion */}
          <div className="relative min-w-0 flex-1">
            <Search className="w-4 h-4 absolute left-3 md:left-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              ref={inputRef}
              type="text"
              placeholder={
                dict.searchPlaceholder || 'Rechercher une marque, un modèle (ex: Porsche 911, BMW M4, Tesla)...'
              }
              value={filters.searchQuery || ''}
              onFocus={() => setIsDropdownOpen(true)}
              onChange={(e) => {
                setFilters((prev) => ({ ...prev, searchQuery: e.target.value }));
                setIsDropdownOpen(true);
                setHighlightedIndex(-1);
              }}
              onKeyDown={handleKeyDown}
              className="w-full pl-9 pr-9 py-3 md:pl-11 md:pr-10 md:py-3.5 bg-slate-50 rounded-xl md:rounded-2xl text-[13px] md:text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:ring-2 focus:ring-slate-900 focus:bg-white outline-none transition"
              autoComplete="off"
            />
            {filters.searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setFilters((prev) => ({ ...prev, searchQuery: '' }));
                  inputRef.current?.focus();
                }}
                className="absolute right-2 md:right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 rounded-full hover:bg-slate-200/60 transition"
                title="Effacer la recherche"
              >
                <X className="w-4 h-4" />
              </button>
            )}

            {/* ========================================================= */}
            {/* REAL-TIME AUTOCOMPLETE DROPDOWN (MODELS & SEARCH SNOOPER) */}
            {/* ========================================================= */}
            {isDropdownOpen && (
              <div
                id="search-autocomplete-dropdown"
                className="absolute left-0 top-full mt-2 w-[calc(100vw-4rem)] max-w-[calc(100vw-4rem)] md:right-0 md:w-auto md:max-w-none bg-white rounded-2xl shadow-2xl z-50 overflow-hidden max-h-[460px] overflow-y-auto animate-in fade-in slide-in-from-top-2 duration-150"
              >
                {/* 1. STATE: USER HAS TYPED SOMETHING (cleanQuery > 0) */}
                {cleanQuery.length > 0 ? (
                  <>
                    {/* SECTION: SUGGESTED VEHICLE MODELS */}
                    {suggestedModels.length > 0 && (
                      <div className="p-2 space-y-1">
                        <div className="px-3 py-1.5 flex items-center justify-between text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                          <span className="flex items-center gap-1.5">
                            <Car className="w-3.5 h-3.5 text-slate-400" />
                            Modèles suggérés ({suggestedModels.length})
                          </span>
                          <span className="text-[10px] lowercase font-normal text-slate-400">Cliquez pour filtrer</span>
                        </div>

                        {suggestedModels.map((item, idx) => {
                          const itemIndex = idx;
                          const isHighlighted = highlightedIndex === itemIndex;

                          return (
                            <div
                              key={`model-${item.brand}-${item.model}`}
                              onClick={() => handleSelectModel(item)}
                              onMouseEnter={() => setHighlightedIndex(itemIndex)}
                              className={`group flex items-center justify-between p-2.5 rounded-xl cursor-pointer transition ${
                                isHighlighted ? 'bg-slate-50 text-slate-700' : 'hover:bg-slate-50 text-slate-800'
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <img
                                  src={item.sampleImage}
                                  alt={item.fullName}
                                  className="w-11 h-8 rounded-lg object-cover shrink-0"
                                />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs font-bold truncate">
                                      {highlightMatch(item.fullName, cleanQuery)}
                                    </span>
                                    <span className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 shrink-0">
                                      {item.category}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5 truncate">
                                    <span>
                                      {item.count} disponible{item.count > 1 ? 's' : ''}
                                    </span>
                                    <span>•</span>
                                    <span className="text-slate-700 font-semibold">
                                      Dès {formatPrice(item.minPrice, currency)}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <span className="hidden sm:inline text-[11px] font-semibold text-slate-900 opacity-0 group-hover:opacity-100 transition">
                                  Voir les annonces
                                </span>
                                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-900 transition group-hover:translate-x-0.5" />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* SECTION: MATCHING BRANDS SHORTCUT */}
                    {matchedBrands.length > 0 && (
                      <div className="p-3 bg-slate-50/60">
                        <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-2">
                          Marques correspondantes
                        </span>
                        <div className="flex flex-wrap gap-2">
                          {matchedBrands.map((brand) => (
                            <button
                              key={`brand-chip-${brand}`}
                              type="button"
                              onClick={() => handleSelectBrand(brand)}
                              className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-900 hover:text-white text-xs font-semibold text-slate-800 transition shadow-2xs flex items-center gap-1.5"
                            >
                              <span>{highlightMatch(brand, cleanQuery)}</span>
                              <span className="text-[10px] text-slate-500">
                                {vehicles.filter((v) => v.specs?.brand?.toLowerCase() === brand.toLowerCase()).length}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* SECTION: DIRECT MATCHING VEHICLES PREVIEW */}
                    {matchedVehicles.length > 0 && (
                      <div className="p-2 space-y-1 bg-slate-50/30">
                        <div className="px-3 py-1.5 flex items-center justify-between text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                          <span className="flex items-center gap-1.5">
                            <Zap className="w-3.5 h-3.5 text-slate-400" />
                            Véhicules en stock direct ({matchedVehicles.length})
                          </span>
                          <span className="text-[10px] text-slate-400 font-normal">Aperçu rapide</span>
                        </div>

                        {matchedVehicles.map((vehicle, vIdx) => {
                          const itemIndex = suggestedModels.length + vIdx;
                          const isHighlighted = highlightedIndex === itemIndex;

                          return (
                            <div
                              key={`veh-direct-${vehicle.id}`}
                              onClick={() => handleSelectDirectVehicle(vehicle)}
                              onMouseEnter={() => setHighlightedIndex(itemIndex)}
                              className={`group flex items-center justify-between p-2.5 rounded-xl cursor-pointer transition ${
                                isHighlighted ? 'bg-amber-50/80 text-amber-950' : 'hover:bg-slate-50 text-slate-800'
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <img
                                  src={
                                    vehicle.images?.[0] ||
                                    'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=1200&q=80'
                                  }
                                  alt={vehicle.title}
                                  className="w-11 h-8 rounded-lg object-cover shrink-0"
                                />
                                <div className="min-w-0">
                                  <h4 className="text-xs font-bold text-slate-900 truncate">
                                    {highlightMatch(vehicle.title, cleanQuery)}
                                  </h4>
                                  <div className="flex items-center gap-2 text-[10px] text-slate-500 mt-0.5 truncate">
                                    <span>{vehicle.specs?.year}</span>
                                    <span>•</span>
                                    <span>{(vehicle.specs?.mileage ?? 0).toLocaleString()} km</span>
                                    <span>•</span>
                                    <span>{vehicle.location?.city}</span>
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <span className="text-xs font-extrabold text-slate-900">
                                  {formatPrice(vehicle.price, currency)}
                                </span>
                                <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-slate-900 transition" />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* NO RESULTS AT ALL IN AUTOCOMPLETE */}
                    {suggestedModels.length === 0 && matchedVehicles.length === 0 && matchedBrands.length === 0 && (
                      <div className="p-6 text-center space-y-2">
                        <p className="text-xs text-slate-600 font-medium">
                          Aucun modèle précis trouvé pour «{' '}
                          <span className="font-bold text-slate-900">{cleanQuery}</span> »
                        </p>
                        <p className="text-[11px] text-slate-400">
                          Appuyez sur Entrée pour rechercher dans tout le catalogue ou créez une alerte personnalisée.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setIsDropdownOpen(false);
                            onSearch();
                          }}
                          className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-semibold hover:bg-slate-800 transition"
                        >
                          <Search className="w-3.5 h-3.5" />
                          <span>Lancer la recherche globale</span>
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  /* 2. STATE: USER FOCUSED BUT QUERY IS EMPTY (SHOW RECENT + POPULAR MODELS) */
                  <div className="p-3 space-y-4">
                    {/* RECENT SEARCHES */}
                    {recentSearches.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between px-1 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                          <span className="flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-slate-500" />
                            Recherches récentes
                          </span>
                          <button
                            type="button"
                            onClick={clearAllRecentSearches}
                            className="text-[10px] lowercase text-slate-400 hover:text-red-600 font-normal transition"
                          >
                            Effacer l'historique
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {recentSearches.map((term, rIdx) => (
                            <div
                              key={`recent-${term}-${rIdx}`}
                              onClick={() => handleSelectRecent(term)}
                              className="group inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-50 hover:text-slate-700 text-slate-700 rounded-xl text-xs font-medium cursor-pointer transition"
                            >
                              <Search className="w-3 h-3 text-slate-400 group-hover:text-slate-900" />
                              <span>{term}</span>
                              <button
                                type="button"
                                onClick={(e) => removeRecentSearch(e, term)}
                                className="text-slate-400 hover:text-red-500 p-0.5 rounded-full"
                                title="Supprimer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* POPULAR / TRENDING MODELS IN CATALOG */}
                    {popularModels.length > 0 && (
                      <div className="space-y-1.5 pt-2">
                        <div className="flex items-center justify-between px-1 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                          <span className="flex items-center gap-1.5">
                            <TrendingUp className="w-3.5 h-3.5 text-slate-400" />
                            Modèles tendances du catalogue
                          </span>
                          <span className="text-[10px] text-emerald-600 font-semibold">En direct</span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                          {popularModels.map((item, pIdx) => (
                            <div
                              key={`pop-model-${item.fullName}-${pIdx}`}
                              onClick={() => handleSelectModel(item)}
                              className="flex items-center gap-2.5 p-2 rounded-xl bg-white hover:bg-slate-50 cursor-pointer transition group"
                            >
                              <img
                                src={item.sampleImage}
                                alt={item.fullName}
                                className="w-10 h-8 rounded-lg object-cover shrink-0"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-bold text-slate-900 truncate group-hover:text-slate-800">
                                  {item.fullName}
                                </div>
                                <div className="text-[10px] text-slate-500 flex items-center justify-between">
                                  <span>{item.count} en stock</span>
                                  <span className="font-semibold text-slate-700">
                                    Dès {formatPrice(item.minPrice, currency)}
                                  </span>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* POPULAR BRANDS QUICK ROW */}
                    <div className="pt-2">
                      <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5 px-1">
                        Marques populaires
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {BRANDS.filter((b) => b !== 'All')
                          .slice(0, 6)
                          .map((b) => (
                            <button
                              key={`quick-brand-${b}`}
                              type="button"
                              onClick={() => handleSelectBrand(b)}
                              className="px-2.5 py-1 bg-slate-50 hover:bg-slate-900 hover:text-white rounded-lg text-xs font-medium text-slate-600 transition"
                            >
                              {b}
                            </button>
                          ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Action Buttons: Filter Sidebar Trigger & Search Button */}
          <div className="flex items-center gap-2 md:gap-2.5 shrink-0">
            {/* Filter Toggle Button (opens Right-to-Left Sidebar) */}
            <button
              type="button"
              onClick={() => setIsSidebarOpen(true)}
              aria-label="Filtrer"
              className="flex-none flex items-center justify-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-medium text-xs md:text-sm px-3 md:px-4 py-3 rounded-xl md:rounded-2xl transition active:scale-98 group whitespace-nowrap"
            >
              <SlidersHorizontal className="w-4 h-4 text-slate-700 group-hover:rotate-90 transition-transform duration-200" />
              <span>Filtrer</span>
              {activeFiltersCount > 0 && (
                <span className="text-slate-900 text-[11px] font-medium text-center">{activeFiltersCount}</span>
              )}
            </button>

            {/* Quick Submit Search Button */}
            <button
              type="button"
              onClick={() => {
                saveRecentSearch(filters.searchQuery || '');
                setIsDropdownOpen(false);
                onSearch();
              }}
              aria-label={dict.searchBtn}
              className="hidden md:flex bg-slate-900 hover:bg-slate-800 text-white font-medium text-sm px-6 py-3 rounded-2xl shadow-xs items-center justify-center gap-2 transition hover:scale-[1.01] active:scale-98"
            >
              <Search className="w-4 h-4 stroke-[2]" />
              <span>{dict.searchBtn}</span>
            </button>
          </div>
        </div>

        {/* Selected Categories Quick Chips (if any selected via sidebar) */}
        {selectedCategoriesArray.length > 0 && (
          <div className="hidden md:flex flex-wrap items-center gap-2 mt-4 pt-3">
            <span className="text-xs font-normal text-slate-500 flex items-center gap-1">
              <Filter className="w-3.5 h-3.5 text-slate-400" /> Catégories filtrées :
            </span>
            {selectedCategoriesArray.map((cat) => (
              <span key={cat} className="text-slate-800 text-xs font-medium flex items-center gap-1.5">
                {cat}
                <button
                  type="button"
                  onClick={() => handleCategoryToggle(cat)}
                  className="hover:text-red-600 transition"
                  title="Retirer la catégorie"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
            <button
              type="button"
              onClick={() => setFilters((prev) => ({ ...prev, category: 'All' }))}
              className="text-xs text-slate-500 hover:text-slate-800 underline ml-2 font-normal"
            >
              Tout effacer
            </button>
          </div>
        )}

        {/* Quick Tabs & Summary Bar */}
        <div className="hidden md:flex flex-wrap items-center justify-between gap-3 pt-3.5 mt-3.5">
          {/* Condition Pills */}
          <div className="flex items-center space-x-1 sm:space-x-1.5 rtl:space-x-reverse overflow-x-auto py-1">
            <button
              type="button"
              onClick={() => handleConditionTab('All')}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition ${
                filters.condition === 'All' || !filters.condition
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {dict.allVehicles}
            </button>
            <button
              type="button"
              onClick={() => handleConditionTab('Occasion')}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition ${
                filters.condition === 'Occasion'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {dict.usedVehicles}
            </button>
            <button
              type="button"
              onClick={() => handleConditionTab('Neuf')}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition ${
                filters.condition === 'Neuf'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {dict.newVehicles}
            </button>
          </div>

          {/* Results Stats & Reset Action */}
          <div className="flex flex-wrap items-center gap-2 text-xs font-normal text-slate-500">
            <button
              type="button"
              onClick={onReset}
              className="flex items-center gap-1 text-slate-500 hover:text-slate-900 transition font-normal"
              title="Réinitialiser les filtres"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Effacer
            </button>
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* RIGHT-TO-LEFT SIDEBAR DRAWER (Smooth Animation) */}
      {/* ========================================================= */}

      {/* Backdrop et tiroir rendus dans un portail : position fixe par rapport au viewport,
          même si un ancêtre possède un transform (animation de <main>). */}
      {createPortal(
        <>
          {/* Backdrop Overlay */}
          <div
            onClick={() => setIsSidebarOpen(false)}
            className={`fixed inset-0 bg-slate-950/40 backdrop-blur-xs z-50 transition-opacity duration-300 ${
              isSidebarOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
            }`}
          />

          {/* Right Slide-in Panel (rendered only when open so the closed drawer does not widen the page) */}
          {isSidebarOpen && (
            <div className="fixed inset-y-0 right-0 z-50 flex h-[100dvh] max-h-[100dvh] w-full max-w-full flex-col overflow-hidden bg-white shadow-xl animate-in slide-in-from-right duration-300 sm:w-[440px]">
              {/* Sidebar Header */}
              <div className="flex shrink-0 items-center justify-between gap-4 bg-slate-50/70 px-5 py-4 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-slate-100 text-slate-900 rounded-xl">
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-medium text-slate-900 flex items-center gap-2">Filtres & Catégories</h2>
              <p className="text-xs text-slate-500 font-light">
                {activeFiltersCount > 0 ? `${activeFiltersCount} filtre(s) sélectionné(s)` : 'Ajustez votre recherche'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {activeFiltersCount > 0 && (
              <button onClick={onReset} className="text-xs font-normal text-slate-500 hover:text-red-600 transition ">
                Réinitialiser
              </button>
            )}
            <button
              onClick={() => setIsSidebarOpen(false)}
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Sidebar Body (Scrollable Filters) */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 space-y-6">
          {/* SECTION: CATEGORIES LIST WITH CHECKBOXES AND COUNTS */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <Car className="w-3.5 h-3.5 text-slate-600" />
                Catégories de Véhicules
              </label>

              {selectedCategoriesArray.length > 0 ? (
                <button
                  type="button"
                  onClick={handleSelectAllCategories}
                  className="text-xs font-normal text-slate-700 hover:underline"
                >
                  Toutes les catégories
                </button>
              ) : (
                <span className="text-[11px] text-slate-400 font-light">Toutes sélectionnées</span>
              )}
            </div>

            {/* Categories Checklist */}
            <div className="grid grid-cols-1 gap-1.5 pt-1">
              {CATEGORIES.map((cat) => {
                const count = getCategoryCount(cat);
                const IconComponent = getCategorySidebarIcon(cat);

                return (
                  <label
                    key={cat}
                    onClick={() => handleCategoryToggle(cat)}
                    className={`flex items-center justify-between p-2.5 rounded-xl cursor-pointer transition duration-150 select-none ${
                      selectedCategoriesArray.includes(cat) ? 'bg-slate-100/80' : 'bg-slate-50/50 hover:bg-slate-100/50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      {/* Checkbox Icon UI */}
                      <div
                        className={`w-4 h-4 rounded-md flex items-center justify-center transition ${
                          selectedCategoriesArray.includes(cat)
                            ? 'bg-slate-900 text-white'
                            : 'bg-white text-transparent'
                        }`}
                      >
                        <Check className="w-3 h-3 stroke-[2.5]" />
                      </div>

                      <div className="flex items-center gap-2">
                        <IconComponent
                          className={`w-3.5 h-3.5 ${
                            selectedCategoriesArray.includes(cat) ? 'text-slate-900' : 'text-slate-500'
                          }`}
                        />
                        <span
                          className={`text-xs ${
                            selectedCategoriesArray.includes(cat)
                              ? 'text-slate-900 font-medium'
                              : 'text-slate-700 font-normal'
                          }`}
                        >
                          {cat}
                        </span>
                      </div>
                    </div>

                    {/* Count Badge */}
                    <span
                      className={`text-[11px] font-normal px-2 py-0.5 rounded-md transition ${
                        selectedCategoriesArray.includes(cat)
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-200/70 text-slate-600'
                      }`}
                    >
                      {count}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* SECTION: MARQUE */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-slate-700 uppercase tracking-wider">Marque</label>
              {filters.brand && filters.brand !== 'All' && (
                <button
                  type="button"
                  onClick={() => setFilters((prev) => ({ ...prev, brand: 'All' }))}
                  className="text-xs font-normal text-slate-700 hover:underline"
                >
                  Toutes
                </button>
              )}
            </div>

            {/* Popular Brand Chips */}
            <div className="flex flex-wrap gap-1.5 pb-1">
              {['Porsche', 'BMW', 'Tesla', 'Mercedes-Benz', 'Audi', 'Peugeot'].map((brandName) => {
                const isSelected = filters.brand === brandName;
                return (
                  <button
                    key={brandName}
                    type="button"
                    onClick={() => setFilters((prev) => ({ ...prev, brand: isSelected ? 'All' : brandName }))}
                    className={`px-2.5 py-1 rounded-lg text-xs transition ${
                      isSelected
                        ? 'bg-slate-900 text-white shadow-xs font-medium'
                        : 'bg-slate-50 text-slate-700 hover:bg-slate-100 font-normal'
                    }`}
                  >
                    {brandName}
                  </button>
                );
              })}
            </div>

            <select
              value={filters.brand || 'All'}
              onChange={(e) => setFilters((prev) => ({ ...prev, brand: e.target.value }))}
              className="w-full px-3 py-2.5 bg-slate-50 rounded-xl text-xs font-normal text-slate-900 focus:ring-2 focus:ring-slate-900/10 outline-none transition"
            >
              <option value="All">Toutes les marques</option>
              {BRANDS.filter((b) => b !== 'All').map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          {/* SECTION: BUDGET MAX */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700 uppercase tracking-wider">
              {dict.filterMaxPrice} (€)
            </label>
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

          {/* SECTION: CARBURANT */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700 uppercase tracking-wider">{dict.filterFuel}</label>
            <div className="grid grid-cols-2 gap-1.5">
              {FUELS.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilters((prev) => ({ ...prev, fuel: f }))}
                  className={`py-2 px-2.5 rounded-lg text-xs font-normal transition ${
                    filters.fuel === f || (f === 'All' && !filters.fuel)
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {f === 'All' ? 'Tous carburants' : f}
                </button>
              ))}
            </div>
          </div>

          {/* SECTION: BOÎTE DE VITESSE */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700 uppercase tracking-wider">
              {dict.filterTransmission}
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {TRANSMISSIONS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setFilters((prev) => ({ ...prev, transmission: t }))}
                  className={`py-2 px-2 rounded-lg text-xs font-normal transition ${
                    filters.transmission === t || (t === 'All' && !filters.transmission)
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {t === 'All' ? 'Toutes' : t}
                </button>
              ))}
            </div>
          </div>

          {/* SECTION: VILLE / VILLE & LOCALISATION */}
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
              {CITIES.filter((c) => c !== 'All').map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Sidebar Footer */}
        <div className="shrink-0 bg-white p-4 space-y-2">
          <button
            type="button"
            onClick={handleApplyAndClose}
            className="w-full bg-slate-900 hover:bg-slate-800 text-white font-normal py-3 px-4 rounded-xl shadow-xs flex items-center justify-center gap-2 transition active:scale-98 text-xs"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Voir les {totalResults} véhicules</span>
            <ChevronRight className="w-3.5 h-3.5 ml-auto" />
          </button>
        </div>
            </div>
          )}
        </>,
        document.body,
      )}
    </>
  );
};
