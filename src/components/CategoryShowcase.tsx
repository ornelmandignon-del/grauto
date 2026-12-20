import React, { useMemo } from 'react';
import { Car } from 'lucide-react';
import { Vehicle, VehicleFilter } from '../types';
import { getCategoryLucideIcon } from './BrandCategoryGrid';

interface CategoryShowcaseProps {
  vehicles: Vehicle[];
  activeCategory?: VehicleFilter['category'];
  onSelect: (category: string | 'All') => void;
}

const CATEGORY_ORDER = ['SUV', 'Berline', 'Citadine', 'Break', 'Coupé', 'Cabriolet', 'Utilitaire', 'Supercar'];

function rank(name: string): number {
  const index = CATEGORY_ORDER.indexOf(name);
  return index === -1 ? CATEGORY_ORDER.length : index;
}

export const CategoryShowcase: React.FC<CategoryShowcaseProps> = ({ vehicles, activeCategory, onSelect }) => {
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
  const tiles = [{ name: 'All', label: 'Toutes', count: vehicles.length }, ...categories.map((c) => ({ ...c, label: c.name }))]
    .map((tile) => ({
      ...tile,
      Icon: tile.name === 'All' ? Car : getCategoryLucideIcon(tile.name),
    }));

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
            className="shrink-0 text-xs font-medium text-blue-700 hover:underline"
          >
            Toutes les catégories
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-2.5">
        {tiles.map(({ name, label, count, Icon }) => {
          const isActive = active === name;
          return (
            <button
              key={name}
              type="button"
              id={name === 'All' ? 'category-tile-all' : `category-tile-${name}`}
              onClick={() => onSelect(isActive && name !== 'All' ? 'All' : name)}
              aria-pressed={isActive}
              className={`group flex items-center gap-3 rounded-2xl border p-3 text-left transition ${
                name === 'All' ? 'col-span-2 sm:col-span-1' : ''
              } ${
                isActive
                  ? 'bg-slate-900 border-slate-900 text-white shadow-sm'
                  : 'bg-white border-slate-200 text-slate-900 hover:border-slate-400 hover:shadow-sm'
              }`}
            >
              <span
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  isActive
                    ? 'bg-white/15 text-white'
                    : 'bg-slate-100 text-slate-700 group-hover:bg-blue-50 group-hover:text-blue-700'
                }`}
              >
                <Icon className="w-4 h-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-medium truncate">{label}</span>
                <span className={`block text-[11px] ${isActive ? 'text-white/70' : 'text-slate-500'}`}>
                  {count} annonce{count > 1 ? 's' : ''}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
};
