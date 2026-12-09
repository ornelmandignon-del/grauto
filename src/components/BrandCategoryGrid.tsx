import React, { useState, useEffect } from 'react';
import { Car, Zap, Shield, Award, Gauge, Compass, Truck, Wind, Sun, Flame, Check } from 'lucide-react';
import { CategoryType, CategoryItem } from '../types';

interface BrandCategoryGridProps {
  selectedCategory?: CategoryType | 'All';
  selectedBrand?: string;
  onSelectCategory: (cat: CategoryType | 'All') => void;
  onSelectBrand: (brand: string) => void;
}

// Map category names strictly to clean Lucide React icons
export const getCategoryLucideIcon = (name: string) => {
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

const DEFAULT_CATEGORY_LIST = [
  { name: 'SUV', count: 540 },
  { name: 'Berline', count: 290 },
  { name: 'Coupé', count: 380 },
  { name: 'Cabriolet', count: 120 },
  { name: 'Break', count: 140 },
  { name: 'Citadine', count: 210 },
  { name: 'Utilitaire', count: 95 },
  { name: 'Supercar', count: 45 },
];

const BRANDS = [
  { name: 'Porsche', count: 85 },
  { name: 'BMW', count: 142 },
  { name: 'Tesla', count: 96 },
  { name: 'Mercedes-Benz', count: 168 },
  { name: 'Audi', count: 130 },
  { name: 'Peugeot', count: 110 },
  { name: 'Land Rover', count: 64 },
];

export const BrandCategoryGrid: React.FC<BrandCategoryGridProps> = ({
  selectedCategory,
  selectedBrand,
  onSelectCategory,
  onSelectBrand,
}) => {
  const [categoriesList, setCategoriesList] = useState<{ name: string; count: number }[]>(DEFAULT_CATEGORY_LIST);

  useEffect(() => {
    fetch('/api/categories')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && data.categories && data.categories.length > 0) {
          setCategoriesList(
            data.categories.map((c: CategoryItem) => ({
              name: c.name,
              count: c.count ?? 0,
            })),
          );
        }
      })
      .catch((err) => console.error('Error fetching categories in grid:', err));
  }, []);

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 my-6 space-y-6">
      {/* Categories Row (Icons with labels, no cards) */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-medium text-slate-600 uppercase tracking-wider">Catégories de véhicules</h2>
          </div>
          {selectedCategory && selectedCategory !== 'All' && (
            <button
              onClick={() => onSelectCategory('All')}
              className="text-xs font-normal text-slate-700 hover:underline"
            >
              Toutes les catégories
            </button>
          )}
        </div>

        {/* Pure Icon + Label Selector (Horizontal scrollable & wrap) */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
          <button
            onClick={() => onSelectCategory('All')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-normal transition shrink-0 ${
              !selectedCategory || selectedCategory === 'All'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-white text-slate-700 hover:bg-slate-50 '
            }`}
          >
            <Car className="w-3.5 h-3.5" />
            <span>Toutes</span>
          </button>

          {categoriesList.map((cat) => {
            const isSelected = selectedCategory === cat.name;
            const IconComponent = getCategoryLucideIcon(cat.name);

            return (
              <button
                key={cat.name}
                onClick={() => onSelectCategory(isSelected ? 'All' : (cat.name as CategoryType))}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-normal transition shrink-0 ${
                  isSelected ? 'bg-slate-900 text-white shadow-xs' : 'bg-white text-slate-700 hover:bg-slate-50 '
                }`}
              >
                <IconComponent className={`w-3.5 h-3.5 ${isSelected ? 'text-white' : 'text-slate-600'}`} />
                <span>{cat.name}</span>
                {cat.count > 0 && (
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-md ${
                      isSelected ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {cat.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Popular Brands Chips */}
      <div>
        <h3 className="text-xs font-medium text-slate-600 uppercase tracking-wider mb-2.5">
          Marques les plus recherchées
        </h3>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => onSelectBrand('All')}
            className={`px-3 py-1.5 rounded-xl text-xs font-normal transition ${
              !selectedBrand || selectedBrand === 'All'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            Toutes les marques
          </button>
          {BRANDS.map((b) => {
            const isSelected = selectedBrand === b.name;
            return (
              <button
                key={b.name}
                onClick={() => onSelectBrand(isSelected ? 'All' : b.name)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-normal transition ${
                  isSelected ? 'bg-slate-900 text-white shadow-xs' : 'bg-white text-slate-700 '
                }`}
              >
                <span>{b.name}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-md ${
                    isSelected ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {b.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
