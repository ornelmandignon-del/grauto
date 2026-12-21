import React from 'react';
import { ArrowRight } from 'lucide-react';
import { Vehicle, Currency, Language } from '../types';
import { VehicleCard } from './VehicleCard';

interface HomeFeaturedSectionProps {
  id?: string;
  title: string;
  subtitle?: string;
  seeAllLabel?: string;
  vehicles: Vehicle[];
  currency: Currency;
  language?: Language;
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
  language = 'fr',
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
    <section id={id} className="w-full h-full flex flex-col rounded-[28px] bg-slate-50 p-4 sm:p-5">
      <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-end sm:justify-between sm:gap-3 mb-4">
        <div className="min-w-0">
          <h2 className="text-lg sm:text-xl font-semibold tracking-tight text-slate-900">{title}</h2>
          {subtitle && (
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5 sm:min-h-[2.5rem]">{subtitle}</p>
          )}
        </div>
        {onSeeAll && (
          <button
            type="button"
            onClick={onSeeAll}
            className="shrink-0 inline-flex items-center gap-1 text-xs sm:text-sm font-medium text-slate-900 hover:underline sm:mb-1"
          >
            {seeAllLabel}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 auto-rows-fr gap-3 sm:gap-4">
        {vehicles.slice(0, 4).map((vehicle, index) => (
          // Sur téléphone, deux annonces suffisent : les suivantes n'apparaissent qu'à partir de sm.
          <div key={vehicle.id} className={index >= 2 ? 'hidden sm:block' : ''}>
            <VehicleCard
              vehicle={vehicle}
              currency={currency}
              language={language}
              isFavorite={favoritesSet.has(vehicle.id)}
              isCompared={compareSet.has(vehicle.id)}
              onToggleFavorite={onToggleFavorite}
              onToggleCompare={onToggleCompare}
              onSelectVehicle={onSelectVehicle}
              onStartChat={onStartChat}
            />
          </div>
        ))}
      </div>
    </section>
  );
};
