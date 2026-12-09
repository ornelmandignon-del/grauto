import React from 'react';

interface BrandLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  variant?: 'dark' | 'light' | 'adaptive';
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ className = '', size = 'md', variant = 'adaptive' }) => {
  const sizeMap = {
    sm: 'w-7 h-7 sm:w-8 sm:h-8',
    md: 'w-8 h-8 sm:w-9 sm:h-9',
    lg: 'w-10 h-10 sm:w-12 sm:h-12',
  };

  const isLight = variant === 'light';
  const primaryColor = isLight ? '#FFFFFF' : '#0F172A'; // Slate 900 or White
  const secondaryColor = '#2563EB'; // Vibrant Royal Blue Accent
  const tertiaryColor = isLight ? '#94A3B8' : '#64748B'; // Slate 400 or 500

  return (
    <div
      id="brand-logo-custom"
      className={`relative flex items-center justify-center shrink-0 select-none ${sizeMap[size]}${className}`}
    >
      <svg
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full drop-shadow-xs transition-transform duration-300 group-hover:scale-105"
        aria-label="GRAUTOMOBILE Logo"
      >
        <defs>
          <linearGradient id="grSpeedGrad" x1="4" y1="24" x2="44" y2="24" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#3B82F6" />
            <stop offset="60%" stopColor="#2563EB" />
            <stop offset="100%" stopColor="#1D4ED8" />
          </linearGradient>
          <linearGradient id="grMetalGrad" x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={primaryColor} />
            <stop offset="100%" stopColor={tertiaryColor} />
          </linearGradient>
        </defs>

        {/* Dynamic Aerodynamic Silhouette of Grand Tourer / GT Car */}
        {/* Upper Streamlined Roofline */}
        <path
          d="M6 31.5C9 31.5 12 30.5 15.5 28C19.5 25 24 16 29 15.5C35 15 39 19.5 42.5 24.5C44.5 27 45.5 29 46 31.5"
          stroke="url(#grMetalGrad)"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Sleek Aerodynamic Hood & Front Splitter Flow */}
        <path
          d="M2 32.5C4.5 32.5 8 32 12.5 32C15.5 32 18 29.5 21 29.5H35.5C39.5 29.5 42 32.5 46 32.5"
          stroke="url(#grSpeedGrad)"
          strokeWidth="2.4"
          strokeLinecap="round"
        />

        {/* Dynamic"GR Racing Winglet / Turbo Aero Flow */}
        <path
          d="M17 22.5C21 21 25.5 19.5 31 20C34.5 20.5 36.5 22.5 38 25"
          stroke="url(#grSpeedGrad)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray="0.5 0"
        />

        {/* Stylized Aero Wheel Arches / Velocity Circles */}
        <circle cx="13" cy="33" r="3.2" fill="none" stroke="url(#grMetalGrad)" strokeWidth="2.2" />
        <circle cx="36" cy="33" r="3.2" fill="none" stroke="url(#grMetalGrad)" strokeWidth="2.2" />

        {/* Hub Centers */}
        <circle cx="13" cy="33" r="1.2" fill={secondaryColor} />
        <circle cx="36" cy="33" r="1.2" fill={secondaryColor} />

        {/* Speed Flash Accent on Hood */}
        <path d="M38 18L43 14" stroke={secondaryColor} strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    </div>
  );
};
