import React, { useEffect, useState } from 'react';
import { Calculator, TrendingUp, TrendingDown, CheckCircle2, AlertCircle, BarChart3, ArrowRight } from 'lucide-react';
import { Currency, PriceEstimateResult } from '../types';
import { formatPrice } from '../utils/formatters';

interface VehiclePriceEstimatorCardProps {
  mode: 'form' | 'detail';
  make: string;
  model: string;
  year: number | '';
  mileage: number | '';
  fuel?: string;
  transmission?: string;
  powerHP?: number | '';
  category?: string;
  currentPrice?: number | '';
  excludeVehicleId?: string;
  currency?: Currency;
  onApplyPrice?: (recommendedPrice: number) => void;
}

export const VehiclePriceEstimatorCard: React.FC<VehiclePriceEstimatorCardProps> = ({
  mode,
  make,
  model,
  year,
  mileage,
  fuel,
  transmission,
  powerHP,
  category,
  currentPrice,
  excludeVehicleId,
  currency = 'EUR',
  onApplyPrice,
}) => {
  const [estimate, setEstimate] = useState<PriceEstimateResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const numericYear = year === '' ? NaN : Number(year);
  const numericMileage = mileage === '' ? NaN : Number(mileage);
  const numericPower = powerHP === '' || powerHP === undefined ? undefined : Number(powerHP);
  const numericCurrentPrice = currentPrice === '' || currentPrice === undefined ? undefined : Number(currentPrice);

  const hasRequiredFields =
    make.trim().length >= 2 &&
    Number.isFinite(numericYear) &&
    numericYear >= 1960 &&
    Number.isFinite(numericMileage) &&
    numericMileage >= 0;

  useEffect(() => {
    if (!hasRequiredFields) {
      setEstimate(null);
      setErrorMsg(null);
      return;
    }

    let cancelled = false;
    const delayMs = mode === 'form' ? 350 : 0;

    const timer = setTimeout(async () => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await fetch('/api/vehicles/estimate-price', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            make: make.trim(),
            model: model.trim(),
            year: numericYear,
            mileage: numericMileage,
            fuel,
            transmission,
            powerHP: numericPower,
            category,
            currentPrice: numericCurrentPrice,
            excludeVehicleId,
          }),
        });

        const data = await res.json();
        if (!cancelled) {
          if (res.ok && data && typeof data.recommendedPrice === 'number') {
            setEstimate(data);
          } else {
            setErrorMsg(data?.error || 'Impossible de calculer la cote marché.');
          }
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Price estimate fetch error:', err);
          setErrorMsg("Service d'estimation temporairement indisponible.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }, delayMs);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    mode,
    make,
    model,
    numericYear,
    numericMileage,
    fuel,
    transmission,
    numericPower,
    category,
    numericCurrentPrice,
    excludeVehicleId,
    hasRequiredFields,
  ]);

  if (!hasRequiredFields) {
    return (
      <div className="bg-slate-50 rounded-2xl p-4 text-xs text-slate-600 flex items-center gap-2.5">
        <Calculator className="w-4 h-4 text-slate-500 shrink-0" />
        <span>
          Saisissez la marque, l'année et le kilométrage pour obtenir une estimation de prix juste basée sur le
          catalogue.
        </span>
      </div>
    );
  }

  // Calculate marker position along fair range slider bar
  const getMarkerPercentage = () => {
    if (!estimate || !numericCurrentPrice || numericCurrentPrice <= 0) return 50;
    const spanMin = estimate.minFairPrice * 0.85;
    const spanMax = estimate.maxFairPrice * 1.15;
    if (spanMax <= spanMin) return 50;
    const pct = ((numericCurrentPrice - spanMin) / (spanMax - spanMin)) * 100;
    return Math.max(4, Math.min(96, pct));
  };

  const getFairBandPosition = () => {
    if (!estimate) return { left: '25%', width: '50%' };
    const spanMin = estimate.minFairPrice * 0.85;
    const spanMax = estimate.maxFairPrice * 1.15;
    if (spanMax <= spanMin) return { left: '25%', width: '50%' };
    const leftPct = Math.max(0, ((estimate.minFairPrice - spanMin) / (spanMax - spanMin)) * 100);
    const rightPct = Math.min(100, ((estimate.maxFairPrice - spanMin) / (spanMax - spanMin)) * 100);
    return {
      left: `${leftPct}%`,
      width: `${Math.max(8, rightPct - leftPct)}%`,
    };
  };

  const marketPositionLabel = () => {
    if (!estimate || !estimate.marketPosition) return null;
    const delta = estimate.deltaFromRecommendedPercent ?? 0;
    const formattedDelta = `${delta > 0 ? '+' : ''}${delta}%`;

    if (estimate.marketPosition === 'good_deal') {
      return {
        text: `Sous la cote marché (${formattedDelta})`,
        colorClass: 'text-emerald-700',
        bgClass: 'bg-emerald-50 ',
        icon: TrendingDown,
      };
    }
    if (estimate.marketPosition === 'fair_price') {
      return {
        text: `Prix juste marché (${formattedDelta} vs médiane)`,
        colorClass: 'text-slate-800',
        bgClass: 'bg-slate-100 ',
        icon: CheckCircle2,
      };
    }
    return {
      text: `Au-dessus du marché (${formattedDelta})`,
      colorClass: 'text-amber-800',
      bgClass: 'bg-amber-50 ',
      icon: TrendingUp,
    };
  };

  const posInfo = marketPositionLabel();
  const bandStyle = getFairBandPosition();

  return (
    <div className="bg-white rounded-2xl p-4 sm:p-5 space-y-4 shadow-2xs">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-2 rounded-xl bg-slate-900 text-white shrink-0">
            <Calculator className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h4 className="text-sm font-bold text-slate-900 truncate">Estimateur de Valeur Marché</h4>
            <p className="text-[11px] text-slate-500">
              {estimate
                ? `${estimate.confidenceLabel} (${estimate.confidenceScore}%) · ${estimate.totalDatabaseScanned} annonces analysées`
                : 'Analyse comparative en cours...'}
            </p>
          </div>
        </div>

        {mode === 'form' && estimate && onApplyPrice && (
          <button
            type="button"
            onClick={() => onApplyPrice(estimate.recommendedPrice)}
            className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium px-3.5 py-2 rounded-xl transition flex items-center justify-center gap-1.5 shrink-0 min-h-[38px]"
          >
            <span>Appliquer {formatPrice(estimate.recommendedPrice, currency)}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {loading && !estimate ? (
        <div className="py-5 text-center text-xs text-slate-500">Calcul de la fourchette juste en cours...</div>
      ) : errorMsg ? (
        <div className="flex items-center gap-2 text-xs text-rose-700 bg-rose-50 rounded-xl p-3">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      ) : estimate ? (
        <div className="space-y-4">
          {/* Price Range Summary Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="bg-slate-50 rounded-xl p-3">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 block">
                Fourchette Basse
              </span>
              <span className="text-sm sm:text-base font-bold text-slate-800 tabular-nums mt-0.5 block">
                {formatPrice(estimate.minFairPrice, currency)}
              </span>
            </div>

            <div className="bg-slate-900 text-white rounded-xl p-3">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-300 block">
                Prix Juste Recommandé
              </span>
              <span className="text-base sm:text-lg font-extrabold text-white tabular-nums mt-0.5 block">
                {formatPrice(estimate.recommendedPrice, currency)}
              </span>
            </div>

            <div className="bg-slate-50 rounded-xl p-3">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 block">
                Fourchette Haute
              </span>
              <span className="text-sm sm:text-base font-bold text-slate-800 tabular-nums mt-0.5 block">
                {formatPrice(estimate.maxFairPrice, currency)}
              </span>
            </div>
          </div>

          {/* Fair Price Position Indicator */}
          {numericCurrentPrice && numericCurrentPrice > 0 && (
            <div className="space-y-2 bg-slate-50 rounded-xl p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-600 font-medium">
                  Prix saisi / affiché :{' '}
                  <strong className="text-slate-900 tabular-nums">{formatPrice(numericCurrentPrice, currency)}</strong>
                </span>
                {posInfo && (
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-lg ${posInfo.bgClass}${posInfo.colorClass}`}
                  >
                    <posInfo.icon className="w-3.5 h-3.5" />
                    <span>{posInfo.text}</span>
                  </span>
                )}
              </div>

              {/* Range Bar */}
              <div className="relative h-2.5 bg-slate-200 rounded-full overflow-visible my-1">
                <div className="absolute top-0 bottom-0 bg-emerald-500/75" style={bandStyle} />
                <div
                  className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 bg-slate-950 shadow-sm"
                  style={{ left: `${getMarkerPercentage()}%` }}
                  title={`Prix actuel : ${formatPrice(numericCurrentPrice, currency)}`}
                />
              </div>

              <div className="flex justify-between text-[10px] text-slate-500 tabular-nums">
                <span>Sous la cote</span>
                <span>
                  Zone juste : {formatPrice(estimate.minFairPrice, currency)} –{' '}
                  {formatPrice(estimate.maxFairPrice, currency)}
                </span>
                <span>Au-dessus</span>
              </div>
            </div>
          )}

          {/* Adjustment Factors & Summary */}
          <div className="text-xs text-slate-600 space-y-1.5">
            <p className="leading-relaxed">{estimate.summaryText}</p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 tabular-nums">
              <span>
                Impact année ({year}) :{' '}
                <strong className="text-slate-800">
                  {estimate.factors.yearImpactPercent > 0 ? '+' : ''}
                  {estimate.factors.yearImpactPercent}%
                </strong>
              </span>
              <span>·</span>
              <span>
                Impact kilométrage ({Number(numericMileage).toLocaleString('fr-FR')} km) :{' '}
                <strong className="text-slate-800">
                  {estimate.factors.mileageImpactPercent > 0 ? '+' : ''}
                  {estimate.factors.mileageImpactPercent}%
                </strong>
              </span>
            </div>
          </div>

          {/* Comparable Vehicles from DB */}
          {estimate.comparables.length > 0 && (
            <div className="pt-2 space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                <BarChart3 className="w-3.5 h-3.5 text-slate-500" />
                <span>Références comparables dans la base ({estimate.comparables.length})</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {estimate.comparables.map((comp) => (
                  <div key={comp.id} className="bg-slate-50 rounded-xl p-2.5 text-[11px] min-w-0">
                    <p className="font-semibold text-slate-900 truncate">
                      {comp.brand} {comp.model}
                    </p>
                    <p className="text-slate-500 tabular-nums mt-0.5">
                      {comp.year} · {comp.mileage.toLocaleString('fr-FR')} km
                    </p>
                    <div className="flex items-center justify-between mt-1 pt-1 tabular-nums">
                      <span className="font-bold text-slate-900">{formatPrice(comp.price, currency)}</span>
                      <span className="text-emerald-700 font-medium">{comp.similarityPercent}% sim.</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
};
