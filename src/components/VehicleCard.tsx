import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Heart,
  Scale,
  Target,
  MapPin,
  Calendar,
  Gauge,
  Fuel,
  Cog,
  Zap,
  ArrowUpRight,
  MessageCircle,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { Vehicle, Currency, Language } from '../types';
import { formatPrice, localizeCategory, localizeCondition, localizeFuel, localizeTransmission } from '../utils/formatters';

interface VehicleCardProps {
  vehicle: Vehicle;
  currency: Currency;
  isFavorite: boolean;
  isCompared: boolean;
  viewMode?: 'grid' | 'list';
  language?: Language;
  aiMatchScore?: number;
  aiRationale?: string;
  onToggleFavorite: (id: string, e: React.MouseEvent) => void;
  onToggleCompare: (id: string, e: React.MouseEvent) => void;
  onSelectVehicle: (vehicle: Vehicle) => void;
  onStartChat: (vehicle: Vehicle, e: React.MouseEvent) => void;
}

export const VehicleCard: React.FC<VehicleCardProps> = ({
  vehicle,
  currency,
  isFavorite,
  isCompared,
  viewMode = 'grid',
  language = 'fr',
  aiMatchScore,
  aiRationale,
  onToggleFavorite,
  onToggleCompare,
  onSelectVehicle,
  onStartChat,
}) => {
  const [currentImgIndex, setCurrentImgIndex] = useState(0);
  const [isHeartBeating, setIsHeartBeating] = useState(false);

  const images =
    vehicle?.images && vehicle.images.length > 0
      ? vehicle.images
      : ['https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=1200&q=80'];

  const handleNextImg = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCurrentImgIndex((prev) => (prev + 1) % images.length);
  };

  const handlePrevImg = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCurrentImgIndex((prev) => (prev - 1 + images.length) % images.length);
  };

  const handleFavoriteClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsHeartBeating(true);
    setTimeout(() => setIsHeartBeating(false), 700);
    onToggleFavorite(vehicle.id, e);
  };

  if (viewMode === 'list') {
    return (
      <div
        onClick={() => onSelectVehicle(vehicle)}
        className="group relative bg-white rounded-2xl border border-slate-200 shadow-2xs hover:shadow-md hover:border-slate-300 transition-all duration-200 overflow-hidden cursor-pointer flex flex-row items-stretch gap-3 sm:gap-4 p-2.5 sm:p-3.5"
      >
        {/* Left Image Container with Carousel — format compact sur téléphone */}
        <div className="relative w-28 h-24 sm:w-52 sm:h-auto sm:aspect-[4/3] shrink-0 rounded-xl overflow-hidden bg-slate-900">
          <img
            src={images[currentImgIndex] || images[0]}
            alt={vehicle.title}
            className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-300"
            referrerPolicy="no-referrer"
          />
          {/* Carousel Prev/Next Buttons */}
          {images.length > 1 && (
            <div className="absolute inset-0 hidden sm:flex items-center justify-between px-2 opacity-0 group-hover:opacity-100 transition-opacity duration-150 pointer-events-none z-20">
              <button
                onClick={handlePrevImg}
                className="pointer-events-auto w-6 h-6 rounded-full bg-black/60 hover:bg-black text-white flex items-center justify-center backdrop-blur shadow-xs"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={handleNextImg}
                className="pointer-events-auto w-6 h-6 rounded-full bg-black/60 hover:bg-black text-white flex items-center justify-center backdrop-blur shadow-xs"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Carousel dots indicators (bureau uniquement : sur téléphone, pas de flèches) */}
          {images.length > 1 && (
            <div className="absolute bottom-2 left-0 right-0 hidden sm:flex justify-center space-x-1 z-20 pointer-events-none">
              {images.slice(0, 5).map((_, idx) => (
                <span
                  key={idx}
                  className={`h-1 rounded-full transition-all ${
                    idx === currentImgIndex ? 'w-3 bg-white' : 'w-1 bg-white/50'
                  }`}
                />
              ))}
            </div>
          )}

          {/* AI Match Badge */}
          {aiMatchScore && (
            <div className="absolute top-2 left-2 z-10 bg-white/95 backdrop-blur-md text-slate-800 text-[10px] font-medium px-2 py-0.5 rounded-lg flex items-center gap-1 shadow-xs">
              <Target className="w-3 h-3 text-slate-400" />
              <span>{aiMatchScore}% Match</span>
            </div>
          )}

          {/* Condition / Verified */}
          <div className="absolute top-2 right-2 z-10 flex items-center gap-1">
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

          {/* Boutons favori et comparer (bureau : sur la photo ; téléphone : rangée dédiée sous le texte) */}
          <div className="absolute bottom-2 right-2 z-10 hidden sm:flex items-center gap-1">
            <button
              type="button"
              onClick={(e) => onToggleFavorite(vehicle.id, e)}
              className={`p-1.5 rounded-lg backdrop-blur transition-colors duration-200 active:scale-90 ${
                isFavorite ? 'bg-rose-500 text-white shadow-sm' : 'bg-black/50 text-white hover:bg-black/80'
              }`}
              title={isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
            >
              <Heart className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`} />
            </button>
            <button
              type="button"
              onClick={(e) => onToggleCompare(vehicle.id, e)}
              className={`p-1.5 rounded-lg backdrop-blur transition-all active:scale-90 ${
                isCompared ? 'bg-amber-500 text-white shadow-xs' : 'bg-black/50 text-white hover:bg-black/80'
              }`}
              title="Comparer"
            >
              <Scale className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Right Content Details */}
        <div className="flex-1 flex flex-col justify-between py-0.5 min-w-0">
          <div className="space-y-1.5 sm:space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 sm:gap-3">
              <h4 className="min-w-0 font-semibold text-sm sm:text-base text-slate-900 group-hover:text-emerald-600 transition-colors line-clamp-2">
                {vehicle.title}
              </h4>
              <span className="text-base sm:text-lg font-bold text-slate-900 shrink-0">
                {formatPrice(vehicle.price, currency)}
              </span>
            </div>

            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="leading-snug">
                <span translate="no" className="notranslate">
                  {localizeCategory(vehicle.category, language)}
                </span>{' '}
                ·{' '}
                <span translate="no" className="notranslate">
                  {vehicle.location?.city || 'France'}
                </span>
                {vehicle.location?.zipCode ? ` (${vehicle.location.zipCode})` : ''}
              </span>
            </div>

            {/* Key Specs — icône + valeur, sans boîte */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 font-normal">
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                {vehicle.specs.year}
              </span>
              <span className="inline-flex items-center gap-1">
                <Gauge className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                {(vehicle.specs?.mileage ?? 0).toLocaleString()} km
              </span>
              <span className="inline-flex items-center gap-1">
                <Fuel className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span translate="no" className="notranslate">
                  {localizeFuel(vehicle.specs.fuel, language)}
                </span>
              </span>
              <span className="inline-flex items-center gap-1">
                <Cog className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span translate="no" className="notranslate">
                  {localizeTransmission(vehicle.specs.transmission, language)}
                </span>
              </span>
              <span className="inline-flex items-center gap-1">
                <Zap className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                {vehicle.specs.powerHP} ch
              </span>
            </div>

            {/* AI Rationale mini tag */}
            {aiRationale && (
              <div className="bg-slate-50 p-2 rounded-lg text-[11px] text-slate-800 font-normal flex items-start gap-1.5">
                <Target className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                <p className="line-clamp-2 leading-relaxed">{aiRationale}</p>
              </div>
            )}
          </div>

          {/* Footer Price & Action */}
          <div className="hidden sm:flex pt-2 sm:pt-3 mt-2 items-center justify-between gap-3">
            <span className="text-xs text-slate-500 font-medium">
              {vehicle.specs?.warrantyMonths ? `Garantie ${vehicle.specs.warrantyMonths} mois` : 'Véhicule certifié'}
            </span>

            <div className="flex items-center gap-1.5">
              {onStartChat && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onStartChat(vehicle, e);
                  }}
                  className="p-1.5 sm:px-3 sm:py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium transition flex items-center gap-1.5"
                  title="Contacter le vendeur"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Message</span>
                </button>
              )}
              <button
                onClick={() => onSelectVehicle(vehicle)}
                className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs rounded-lg shadow-xs transition flex items-center gap-1.5"
              >
                <span>Voir le véhicule</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Téléphone : boutons dédiés, 40 × 40 px, hors de la photo */}
          <div className="flex sm:hidden items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={(e) => onToggleFavorite(vehicle.id, e)}
              aria-label={isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
              aria-pressed={isFavorite}
              className={`w-10 h-10 rounded-xl border flex items-center justify-center transition active:scale-95 ${
                isFavorite
                  ? 'bg-rose-500 border-rose-500 text-white'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
            </button>
            <button
              type="button"
              onClick={(e) => onToggleCompare(vehicle.id, e)}
              aria-label={isCompared ? 'Retirer de la comparaison' : 'Comparer'}
              aria-pressed={isCompared}
              className={`w-10 h-10 rounded-xl border flex items-center justify-center transition active:scale-95 ${
                isCompared
                  ? 'bg-amber-500 border-amber-500 text-white'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Scale className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      onClick={() => onSelectVehicle(vehicle)}
      className="group relative bg-white rounded-2xl shadow-[0_2px_8px_rgba(0,0,0,0.04)] hover:shadow-xl hover:shadow-slate-900/10 transition-all duration-300 ease-out overflow-hidden cursor-pointer flex flex-col justify-between h-full"
    >
      {/* Top Image Container with Carousel */}
      <div className="relative w-full aspect-[16/10] overflow-hidden bg-slate-900">
        <img
          src={images[currentImgIndex] || images[0]}
          alt={vehicle.title}
          className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-300"
          referrerPolicy="no-referrer"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/20" />

        {/* Carousel Prev/Next Buttons */}
        {images.length > 1 && (
          <div className="absolute inset-0 flex items-center justify-between px-2 opacity-0 group-hover:opacity-100 transition-opacity duration-150 pointer-events-none z-20">
            <button
              onClick={handlePrevImg}
              className="pointer-events-auto w-6 h-6 rounded-full bg-black/60 hover:bg-black text-white flex items-center justify-center backdrop-blur shadow-xs"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={handleNextImg}
              className="pointer-events-auto w-6 h-6 rounded-full bg-black/60 hover:bg-black text-white flex items-center justify-center backdrop-blur shadow-xs"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Carousel dots indicators */}
        {images.length > 1 && (
          <div className="absolute bottom-2 left-0 right-0 flex justify-center space-x-1 z-20 pointer-events-none">
            {images.slice(0, 5).map((_, idx) => (
              <span
                key={idx}
                className={`h-1 rounded-full transition-all ${
                  idx === currentImgIndex ? 'w-3.5 bg-white' : 'w-1 bg-white/50'
                }`}
              />
            ))}
          </div>
        )}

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
            <h4 className="font-medium text-sm text-slate-900 line-clamp-2 group-hover:text-emerald-600 transition-colors">
              {vehicle.title}
            </h4>
          </div>

          {/* Key Specs — icône + valeur, sans boîte */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-2 text-[10px] text-slate-600 font-normal">
            <span className="inline-flex items-center gap-1">
              <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
              {vehicle.specs.year}
            </span>
            <span className="inline-flex items-center gap-1">
              <Gauge className="w-3 h-3 text-slate-400 shrink-0" />
              {(vehicle.specs?.mileage ?? 0).toLocaleString()} km
            </span>
            <span className="inline-flex items-center gap-1">
              <Fuel className="w-3 h-3 text-slate-400 shrink-0" />
              <span translate="no" className="notranslate">
                {localizeFuel(vehicle.specs.fuel, language)}
              </span>
            </span>
            <span className="inline-flex items-center gap-1">
              <Zap className="w-3 h-3 text-slate-400 shrink-0" />
              {vehicle.specs.powerHP} ch
            </span>
          </div>

          {/* AI Rationale mini tag */}
          {aiRationale && (
            <div className="mt-2.5 bg-slate-50 p-2 rounded-lg text-[10px] text-slate-800 font-normal flex items-start gap-1.5">
              <Target className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
              <p className="line-clamp-2 leading-relaxed">{aiRationale}</p>
            </div>
          )}
        </div>

        {/* Footer Price & Action */}
        <div className="pt-2.5 flex items-center justify-between gap-2">
          <div>
            <span className="text-sm font-semibold text-slate-900">{formatPrice(vehicle.price, currency)}</span>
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
              className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-white font-normal text-[11px] rounded-lg shadow-xs transition flex items-center gap-1"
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
