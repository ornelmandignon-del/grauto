import React from 'react';
import { ArrowRight } from 'lucide-react';
import { Vehicle, Currency } from '../types';
import { VehicleCard } from './VehicleCard';

interface HomeFeaturedSectionProps {
  id?: string;
  title: string;
  subtitle?: string;
  seeAllLabel?: string;
  vehicles: Vehicle[];
  currency: Currency;
  favoritesSet: Set<string>;
  compareSet: Set<string>;
  onToggleFavorite: (id: string, e: React.MouseEvent) => void;
  onToggleCompare: (id: string, e: React.MouseEvent) => void;
  onSelectVehicle: (vehicle: Vehicle) => void;
  onStartChat: (vehicle: Vehicle, e: React.MouseEvent) => void;
  onSeeAll?: () => void;
}

export const HomeFeaturedSection: React.FC<HomeFeaturedSectionProps> = ({
  id,
  title,
  subtitle,
  seeAllLabel = 'Afficher plus',
  vehicles,
  currency,
  favoritesSet,
  compareSet,
  onToggleFavorite,
  onToggleCompare,
  onSelectVehicle,
  onStartChat,
  onSeeAll,
}) => {
  if (vehicles.length === 0) return null;

  return (
    <section id={id} className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 w-full">
      <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-end sm:justify-between sm:gap-3 mb-4">
        <div>
          <h2 className="text-lg sm:text-xl font-semibold tracking-tight text-slate-900">{title}</h2>
          {subtitle && <p className="text-xs sm:text-sm text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        {onSeeAll && (
          <button
            type="button"
            onClick={onSeeAll}
            className="shrink-0 inline-flex items-center gap-1 text-xs sm:text-sm font-medium text-blue-700 hover:underline"
          >
            {seeAllLabel}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5">
        {vehicles.slice(0, 4).map((vehicle) => (
          <VehicleCard
            key={vehicle.id}
            vehicle={vehicle}
            currency={currency}
            isFavorite={favoritesSet.has(vehicle.id)}
            isCompared={compareSet.has(vehicle.id)}
            onToggleFavorite={onToggleFavorite}
            onToggleCompare={onToggleCompare}
            onSelectVehicle={onSelectVehicle}
            onStartChat={onStartChat}
          />
        ))}
      </div>
    </section>
  );
};
