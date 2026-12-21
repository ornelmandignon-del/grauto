import React, { useMemo } from 'react';
import { Check } from 'lucide-react';
import { Language, Vehicle, VehicleFilter } from '../types';
import { localizeCategory } from '../utils/formatters';

interface CategoryShowcaseProps {
  vehicles: Vehicle[];
  activeCategory?: VehicleFilter['category'];
  language?: Language;
  onSelect: (category: string | 'All') => void;
}

const CATEGORY_ORDER = ['SUV', 'Berline', 'Citadine', 'Break', 'Coupé', 'Cabriolet', 'Utilitaire', 'Supercar'];

/** Images d'illustration des catégories (dossier public/categories). */
const CATEGORY_IMAGES: Record<string, string> = {
  All: '/hero-car.jpg',
  SUV: '/categories/suv.jpg',
  Berline: '/categories/berline.jpg',
  Citadine: '/categories/citadine.jpg',
  Break: '/categories/break.jpg',
  Coupé: '/categories/coupe.jpg',
  Cabriolet: '/categories/cabriolet.jpg',
  Utilitaire: '/categories/utilitaire.jpg',
  Supercar: '/categories/supercar.jpg',
};

function rank(name: string): number {
  const index = CATEGORY_ORDER.indexOf(name);
  return index === -1 ? CATEGORY_ORDER.length : index;
}

export const CategoryShowcase: React.FC<CategoryShowcaseProps> = ({ vehicles, activeCategory, language = 'fr', onSelect }) => {
  const active = !activeCategory || activeCategory === 'All' ? 'All' : String(activeCategory);

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const v of vehicles) {
      if (!v.category) continue;
      counts.set(v.category, (counts.get(v.category) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0], 'fr'))
      .map(([name, count]) => ({ name, count }));
  }, [vehicles]);

  if (categories.length === 0) return null;

  // La tuile « Toutes » est ajoutée en tête pour partager le même rendu.
  const tiles = [
    { name: 'All', label: localizeCategory('All', language), count: vehicles.length },
    ...categories.map((c) => ({ ...c, label: localizeCategory(c.name, language) })),
  ];
  // Nombre impair de catégories : la dernière tuile occupe les deux colonnes sur téléphone.
  const lastTileSpansWide = categories.length % 2 === 1;

  return (
    <section aria-label="Catégories de véhicules" className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 pb-2 w-full">
      <div className="flex items-end justify-between gap-3 mb-3">
        <div>
          <h2 className="text-lg sm:text-xl font-semibold tracking-tight text-slate-900">Catégories de véhicules</h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">Choisissez un type de véhicule pour affiner votre recherche.</p>
        </div>
        {active !== 'All' && (
          <button
            type="button"
            onClick={() => onSelect('All')}
            className="shrink-0 text-xs font-medium text-slate-900 hover:underline"
          >
            Toutes les catégories
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-2.5 sm:gap-3">
        {tiles.map(({ name, label, count }, index) => {
          const isActive = active === name;
          const image = CATEGORY_IMAGES[name];
          const spansTwoColumns = name === 'All' || (lastTileSpansWide && index === tiles.length - 1);
          return (
            <button
              key={name}
              type="button"
              id={name === 'All' ? 'category-tile-all' : `category-tile-${name}`}
              onClick={() => onSelect(isActive && name !== 'All' ? 'All' : name)}
              aria-pressed={isActive}
              className={`group relative h-28 sm:h-36 overflow-hidden rounded-2xl text-left transition-all ${
                spansTwoColumns ? 'col-span-2 sm:col-span-1' : ''
              } ${image ? 'bg-slate-900' : 'bg-slate-800'} ${
                isActive
                  ? 'ring-2 ring-slate-900 ring-offset-2 ring-offset-white'
                  : 'hover:ring-2 hover:ring-slate-900/25 hover:ring-offset-2 hover:ring-offset-white'
              }`}
            >
              {image && (
                <img
                  src={image}
                  alt=""
                  aria-hidden="true"
                  loading="lazy"
                  className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
              )}
              {/* Voile sombre uni pour garder le texte lisible */}
              <span
                aria-hidden="true"
                className={`absolute inset-0 transition-colors ${isActive ? 'bg-black/55' : 'bg-black/40 group-hover:bg-black/25'}`}
              />

              {isActive && (
                <span className="absolute top-2 left-2 z-10 w-5 h-5 rounded-full bg-white text-slate-900 flex items-center justify-center shadow-sm">
                  <Check className="w-3 h-3 stroke-[3]" />
                </span>
              )}

              <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-2.5 sm:p-3">
                <span translate="no" className="notranslate text-sm sm:text-[15px] font-semibold text-white drop-shadow-sm">
                  {label}
                </span>
                <span className="shrink-0 text-[11px] font-medium px-2 py-0.5 rounded-full bg-white/90 text-slate-900">
                  {count}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
};
