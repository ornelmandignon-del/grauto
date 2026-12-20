import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Heart, ArrowRight } from 'lucide-react';
import { Vehicle, Currency } from '../types';
import { formatPrice } from '../utils/formatters';

interface HeroSliderProps {
  vehicles: Vehicle[];
  currency: Currency;
  onSelectVehicle: (vehicle: Vehicle) => void;
  favoritesSet?: Set<string>;
  onToggleFavorite?: (id: string, e?: React.MouseEvent) => void;
}

export const HeroSlider: React.FC<HeroSliderProps> = ({
  vehicles,
  currency,
  onSelectVehicle,
  favoritesSet,
  onToggleFavorite,
}) => {
  // Filter ONLY vehicles posted by admin
  const adminVehicles = vehicles.filter(
    (v) =>
      v.postedByRole === 'admin' ||
      v.postedByAdmin === true ||
      v.seller?.id === 'admin' ||
      v.seller?.name === 'Auto Prestige Paris',
  );
  const featured =
    adminVehicles.length > 0 ? adminVehicles.slice(0, 5) : vehicles.filter((v) => v.isPremium).slice(0, 4);
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    if (featured.length <= 1) return;
    const timer = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % featured.length);
    }, 7000);
    return () => clearInterval(timer);
  }, [featured.length]);

  if (featured.length === 0) return null;

  const current = featured[currentIndex];
  if (!current) return null;

  const currentImages =
    current.images && current.images.length > 0
      ? current.images
      : ['https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=1200&q=80'];

  const isFavorite = favoritesSet?.has(current.id) ?? false;

  const specs = [
    current.specs?.year,
    `${(current.specs?.mileage ?? 0).toLocaleString('fr-FR')} km`,
    current.specs?.fuel,
  ].filter(Boolean);

  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
      className="relative w-full md:mb-8"
    >
      <div className="relative mx-3.5 my-1 overflow-hidden rounded-[26px] bg-slate-900 text-white shadow-[0_18px_40px_rgba(15,23,42,0.22)] md:mx-0 md:my-0 md:rounded-none md:shadow-none">
        {/* Image de fond + overlay adapté mobile / desktop */}
        <AnimatePresence mode="wait">
          <motion.div
            key={current.id + '-bg'}
            initial={{ opacity: 0, scale: 1.15 }}
            animate={{ opacity: 1, scale: 1.05 }}
            exit={{ opacity: 0, scale: 1 }}
            transition={{ duration: 1.2, ease: [0.25, 1, 0.5, 1] }}
            className="absolute inset-0 z-0"
          >
            <img
              src={currentImages[0]}
              alt={current.title}
              className="h-full w-full object-cover object-[55%_58%] brightness-[0.78] md:object-[56%_60%] md:brightness-[0.96]"
              referrerPolicy="no-referrer"
            />
            {/* Mobile : assombrissement du bas vers le haut */}
            <div
              className="absolute inset-0 md:hidden"
              style={{
                background:
                  'linear-gradient(to top, rgba(2,6,23,.94) 0%, rgba(2,6,23,.72) 28%, rgba(2,6,23,.34) 58%, rgba(2,6,23,.06) 82%, rgba(2,6,23,0) 100%)',
              }}
            />
            {/* Desktop : moitié gauche sombre, fondu vers la droite pour laisser voir la voiture */}
            <div
              className="absolute inset-0 hidden md:block"
              style={{
                background:
                  'linear-gradient(90deg, rgba(2,6,23,.95) 0%, rgba(2,6,23,.90) 30%, rgba(2,6,23,.72) 43%, rgba(2,6,23,.42) 52%, rgba(2,6,23,.12) 63%, rgba(2,6,23,0) 73%)',
              }}
            />
          </motion.div>
        </AnimatePresence>

        {/* Barre supérieure : badge + favori (mobile), favori seul (desktop) */}
        <div className="absolute top-3.5 left-4 right-4 z-20 flex items-center justify-between md:top-[22px] md:left-auto md:right-8 md:justify-end">
          <span className="flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1.5 text-[10.5px] font-bold text-slate-900 backdrop-blur md:hidden">
            <span className="h-1.5 w-1.5 rounded-full bg-blue-600" />
            À la une
          </span>
          {onToggleFavorite && (
            <button
              type="button"
              onClick={(e) => onToggleFavorite(current.id, e)}
              aria-label={isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-900/40 text-white backdrop-blur transition active:scale-95"
            >
              <Heart
                className={`h-[17px] w-[17px] ${isFavorite ? 'fill-rose-500 text-rose-500' : ''}`}
                strokeWidth={2}
              />
            </button>
          )}
        </div>

        {/* Points de navigation (mobile) */}
        {featured.length > 1 && (
          <div className="absolute top-[58px] right-4 z-20 flex gap-1.5 md:hidden">
            {featured.map((v, idx) => (
              <button
                key={v.id}
                type="button"
                aria-label={`Voir l'annonce ${idx + 1}`}
                onClick={() => setCurrentIndex(idx)}
                className={`h-1.5 rounded-full transition-all ${
                  idx === currentIndex ? 'w-[18px] bg-white' : 'w-1.5 bg-white/40'
                }`}
              />
            ))}
          </div>
        )}

        {/* Contenu */}
        <div className="relative z-10 mx-auto flex min-h-[372px] max-w-[1280px] flex-col justify-end px-4 pb-[30px] pt-16 md:min-h-[460px] md:flex-row md:items-center md:justify-start md:px-10 md:py-[54px]">
          <div className="w-full min-w-0 md:w-[52%] md:max-w-[600px]">
            <h2 className="m-0 line-clamp-2 text-[21px] font-semibold leading-[1.15] tracking-[-0.03em] [text-shadow:0_2px_10px_rgba(0,0,0,0.35)] md:text-[32px] md:leading-[1.12] md:[text-shadow:0_2px_14px_rgba(0,0,0,0.45)]">
              {current.title}
            </h2>

            <p className="mt-[11px] max-w-full overflow-hidden text-ellipsis whitespace-nowrap text-[11px] font-medium leading-[1.2] tracking-[0.01em] text-white/[0.86] md:mt-3.5 md:text-[13px] md:tracking-[0.015em]">
              {specs.map((spec, idx) => (
                <React.Fragment key={idx}>
                  {idx > 0 && <span className="mx-[5px] text-white/45 md:mx-2">•</span>}
                  {spec}
                </React.Fragment>
              ))}
            </p>

            <div className="mt-[14px] flex items-end justify-between gap-2.5 md:mt-[22px] md:items-center md:justify-start md:gap-5">
              <span className="whitespace-nowrap text-[27px] font-bold leading-none tracking-[-0.04em] md:text-[31px]">
                {formatPrice(current.price, currency)}
              </span>
              <button
                type="button"
                onClick={() => onSelectVehicle(current)}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[14px] bg-white px-3.5 py-2.5 text-xs font-bold text-slate-900 shadow-[0_10px_24px_rgba(0,0,0,0.25)] transition active:scale-95 md:rounded-xl md:px-5 md:py-[11px] md:text-[13px]"
              >
                <span className="md:hidden">Voir l'annonce</span>
                <span className="hidden md:inline">Découvrir le véhicule</span>
                <ArrowRight className="h-3.5 w-3.5 md:h-[15px] md:w-[15px]" strokeWidth={2.4} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
};
