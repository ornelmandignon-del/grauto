import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Heart,
  Scale,
  Target,
  ArrowUpRight,
  MessageCircle,
  ShieldCheck,
} from 'lucide-react';
import { Vehicle, Currency, Language } from '../types';
import { formatPrice, localizeCategory, localizeCondition, localizeFuel } from '../utils/formatters';

interface MiniVehicleCardProps {
  vehicle: Vehicle;
  currency: Currency;
  isFavorite: boolean;
  isCompared: boolean;
  language?: Language;
  aiMatchScore?: number;
  aiRationale?: string;
  onToggleFavorite: (id: string, e: React.MouseEvent) => void;
  onToggleCompare: (id: string, e: React.MouseEvent) => void;
  onSelectVehicle: (vehicle: Vehicle) => void;
  onStartChat?: (vehicle: Vehicle, e: React.MouseEvent) => void;
}

export const MiniVehicleCard: React.FC<MiniVehicleCardProps> = ({
  vehicle,
  currency,
  isFavorite,
  isCompared,
  language = 'fr',
  aiMatchScore,
  aiRationale,
  onToggleFavorite,
  onToggleCompare,
  onSelectVehicle,
  onStartChat,
}) => {
  const [isHeartBeating, setIsHeartBeating] = useState(false);

  const handleFavoriteClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsHeartBeating(true);
    setTimeout(() => setIsHeartBeating(false), 700);
    onToggleFavorite(vehicle.id, e);
  };
  return (
    <div
      onClick={() => onSelectVehicle(vehicle)}
      className="group relative bg-white rounded-2xl shadow-[0_2px_8px_rgba(0,0,0,0.04)] hover:shadow-xl hover:shadow-slate-900/10 transition-all duration-300 ease-out overflow-hidden cursor-pointer flex flex-col justify-between"
    >
      {/* Top Image Container */}
      <div className="relative w-full h-36 overflow-hidden bg-slate-900">
        <img
          src={
            vehicle.images?.[0] ||
            'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=800&q=80'
          }
          alt={vehicle.title}
          className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-300"
          referrerPolicy="no-referrer"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/20" />

        {/* AI Match Badge */}
        {aiMatchScore && (
          <div className="absolute top-2.5 left-2.5 z-10 bg-white/95 backdrop-blur-md text-slate-800 text-[10px] font-medium px-2 py-0.5 rounded-lg flex items-center gap-1 shadow-xs">
            <Target className="w-3 h-3 text-slate-400" />
            <span>{aiMatchScore}% Match</span>
          </div>
        )}

        {/* Condition / Verified Pill */}
        <div className="absolute top-2.5 right-2.5 z-10 flex items-center gap-1">
          {vehicle.isVerified && (
            <span className="bg-emerald-600 text-white text-[9px] font-medium px-1.5 py-0.5 rounded backdrop-blur flex items-center gap-0.5 shadow-xs">
              <ShieldCheck className="w-3 h-3" />
            </span>
          )}
          <span
            translate="no"
            className="notranslate bg-black/60 text-white text-[9px] font-normal px-1.5 py-0.5 rounded backdrop-blur"
          >
            {localizeCondition(vehicle.condition, language)}
          </span>
        </div>

        {/* Floating Quick Action Buttons */}
        <div className="absolute bottom-2.5 right-2.5 z-10 flex items-center gap-1">
          <motion.button
            whileTap={{ scale: 0.82 }}
            onClick={handleFavoriteClick}
            className={`relative p-1.5 rounded-lg backdrop-blur transition-colors duration-200 ${
              isFavorite ? 'bg-rose-500 text-white shadow-sm' : 'bg-black/50 text-white hover:bg-black/80'
            }`}
            title={isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
          >
            <motion.div
              animate={
                isHeartBeating
                  ? {
                      scale: [1, 1.45, 0.88, 1.3, 0.95, 1],
                      rotate: [0, -10, 10, -5, 5, 0],
                    }
                  : { scale: 1, rotate: 0 }
              }
              transition={{
                duration: 0.55,
                ease: 'easeInOut',
              }}
              className="flex items-center justify-center"
            >
              <Heart className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`} />
            </motion.div>

            {/* Pulsing ring during heartbeat */}
            <AnimatePresence>
              {isHeartBeating && (
                <motion.span
                  initial={{ scale: 0.8, opacity: 0.9 }}
                  animate={{ scale: 2.1, opacity: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.55, ease: 'easeOut' }}
                  className={`absolute inset-0 rounded-lg pointer-events-none ${isFavorite ? '' : ''}`}
                />
              )}
            </AnimatePresence>
          </motion.button>
          <button
            onClick={(e) => onToggleCompare(vehicle.id, e)}
            className={`p-1.5 rounded-lg backdrop-blur transition-all ${
              isCompared ? 'bg-amber-500 text-white shadow-xs' : 'bg-black/50 text-white hover:bg-black/80'
            }`}
            title="Comparer"
          >
            <Scale className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Category overlay */}
        <div className="absolute bottom-2 left-2.5 right-12 z-10">
          <p translate="no" className="notranslate text-[10px] font-normal text-white/80 uppercase tracking-wider">
            {localizeCategory(vehicle.category, language)}
          </p>
        </div>
      </div>

      {/* Card Content Details */}
      <div className="p-3.5 space-y-2.5 flex-1 flex flex-col justify-between">
        <div>
          <div className="flex items-start justify-between gap-2">
            <h4 className="font-medium text-xs text-slate-900 line-clamp-1 group-hover:text-emerald-600 transition-colors">
              {vehicle.title}
            </h4>
          </div>

          {/* Key Specs Row */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-2 text-[11px] text-slate-600 font-normal tabular-nums">
            <span>{vehicle.specs.year}</span>
            <span className="text-slate-300">·</span>
            <span>{(vehicle.specs?.mileage ?? 0).toLocaleString()} km</span>
            <span className="text-slate-300">·</span>
            <span translate="no" className="notranslate">
              {localizeFuel(vehicle.specs.fuel, language)}
            </span>
            <span className="text-slate-300">·</span>
            <span className="text-slate-800 font-medium">{vehicle.specs.powerHP} ch</span>
          </div>

          {/* Collaborative Rationale */}
          {aiRationale && (
            <div className="mt-2.5 bg-slate-50 p-2 rounded-lg text-[10px] text-slate-700 font-normal flex items-start gap-1.5">
              <Target className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
              <p className="line-clamp-2 leading-relaxed">{aiRationale}</p>
            </div>
          )}
        </div>

        {/* Footer Price & Action */}
        <div className="pt-2.5 flex items-center justify-between gap-2">
          <div>
            <span className="text-xs font-semibold text-slate-900 tabular-nums">
              {formatPrice(vehicle.price, currency)}
            </span>
          </div>

          <div className="flex items-center gap-1">
            {onStartChat && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onStartChat(vehicle, e);
                }}
                className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition"
                title="Contacter le vendeur"
              >
                <MessageCircle className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              onClick={() => onSelectVehicle(vehicle)}
              className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-white font-normal text-[10px] rounded-lg shadow-xs transition flex items-center gap-0.5"
            >
              <span>Voir</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
