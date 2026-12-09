import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Zap, Gauge, Fuel, Star } from 'lucide-react';
import { Vehicle, Currency } from '../types';
import { formatPrice } from '../utils/formatters';

interface HeroSliderProps {
  vehicles: Vehicle[];
  currency: Currency;
  onSelectVehicle: (vehicle: Vehicle) => void;
  onOpenCreateListing: () => void;
}

export const HeroSlider: React.FC<HeroSliderProps> = ({ vehicles, currency, onSelectVehicle, onOpenCreateListing }) => {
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

  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
      className="relative bg-slate-900 text-white overflow-hidden w-full mb-8"
    >
      {/* Background Image Container with Gradient Overlay */}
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
            className="w-full h-full object-cover object-center filter brightness-75"
            referrerPolicy="no-referrer"
          />
          <div className="absolute inset-0 bg-black/70"></div>
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent"></div>
        </motion.div>
      </AnimatePresence>

      {/* Content Inner Container */}
      <div className="relative z-10 max-w-7xl mx-auto px-5 sm:px-10 py-8 sm:py-12 grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-8 items-center min-h-[290px] sm:min-h-[350px] lg:min-h-[380px]">
        <div className="lg:col-span-8 space-y-3.5">
          {/* Title with Smooth Progressive Fade-In Animation */}
          <motion.h1
            initial={{ opacity: 0, y: 25 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.9, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
            className="text-lg sm:text-2xl lg:text-3xl font-medium text-white tracking-tight leading-tight drop-shadow-md max-w-[68%] sm:max-w-xl lg:max-w-[50%]"
          >
            {current.title}
          </motion.h1>

          {/* Specs Highlights */}
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.85, delay: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-1 text-xs sm:text-sm font-normal text-white"
          >
            <div className="flex items-center gap-1.5 text-white">
              <Zap className="w-4 h-4 text-white" />
              <span>{current.specs.powerHP} ch</span>
            </div>
            <span className="text-white/60 font-light">•</span>
            <div className="flex items-center gap-1.5 text-white">
              <Gauge className="w-4 h-4 text-white" />
              <span>{(current.specs?.mileage ?? 0).toLocaleString()} km</span>
            </div>
            <span className="text-white/60 font-light">•</span>
            <div className="flex items-center gap-1.5 text-white">
              <Fuel className="w-4 h-4 text-white" />
              <span>{current.specs.fuel}</span>
            </div>
            <span className="hidden sm:inline text-white/60 font-light">•</span>
            <div className="hidden sm:flex items-center text-white/90 font-light">
              <span>{current.specs.transmission}</span>
            </div>
          </motion.div>

          {/* Price & Action CTA with Delays */}
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.85, delay: 0.85, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-wrap items-center gap-3 pt-1"
          >
            <div className="flex items-baseline gap-2.5 pt-1">
              <span className="text-2xl sm:text-3xl font-semibold text-white tracking-tight drop-shadow-lg">
                {formatPrice(current.price, currency)}
              </span>
              {current.originalPrice && (
                <span className="text-base sm:text-lg line-through text-zinc-400 font-light">
                  {formatPrice(current.originalPrice, currency)}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                onClick={() => onSelectVehicle(current)}
                className="bg-black hover:bg-zinc-900 text-white font-medium text-xs sm:text-sm px-5 py-2.5 rounded-xl shadow-md flex items-center gap-2 transition-all hover:scale-102 active:scale-98"
              >
                <span>Découvrir le véhicule</span>
              </button>
            </div>
          </motion.div>
        </div>

        {/* Thumbnail Preview Side Box with Delay */}
        <motion.div
          initial={{ opacity: 0, x: 40 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.85, delay: 1.1, ease: [0.22, 1, 0.36, 1] }}
          className="hidden lg:block lg:col-span-4"
        >
          <div className="bg-black/80 backdrop-blur-xl rounded-2xl p-4 space-y-3 shadow-xl">
            <h3 className="text-[10px] font-medium text-zinc-400 uppercase tracking-wider">Détails du vendeur</h3>
            <div className="flex items-center gap-3">
              <img
                src={current.seller.avatar}
                alt={current.seller.name}
                className="w-11 h-11 rounded-xl object-cover ring-1 ring-white/20"
                referrerPolicy="no-referrer"
              />
              <div>
                <h4 className="font-medium text-sm text-white">{current.seller.name}</h4>
                <p className="text-xs text-zinc-400 font-light">
                  {current.seller.location.city}, {current.seller.location.region}
                </p>
                <div className="flex items-center gap-1 text-amber-400 text-xs font-normal mt-0.5">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                  <span>
                    {current.seller.rating} ({current.seller.reviewCount} avis)
                  </span>
                </div>
              </div>
            </div>
            <button
              onClick={() => onSelectVehicle(current)}
              className="w-full bg-black hover:bg-zinc-900 text-white font-normal text-xs py-2 rounded-xl transition"
            >
              Contact direct & WhatsApp
            </button>
          </div>
        </motion.div>
      </div>
    </motion.div>
  );
};
