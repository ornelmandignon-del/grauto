import React, { useState, useEffect, useCallback } from 'react';
import { Compass, RefreshCw } from 'lucide-react';
import { Vehicle, Currency, Language, CollaborativeRecommendationResult } from '../types';
import { fetchCollaborativeRecommendations, getActiveInterestsUserId } from '../services/userInterestsService';
import { INTERESTS_UPDATED_EVENT } from '../utils/userBehaviorTracker';
import { MiniVehicleCard } from './MiniVehicleCard';

interface AIRecommendationsSectionProps {
  vehicles: Vehicle[];
  currency: Currency;
  language?: Language;
  favoritesSet: Set<string>;
  compareSet: Set<string>;
  accountUserId?: string;
  onToggleFavorite: (id: string, e: React.MouseEvent) => void;
  onToggleCompare: (id: string, e: React.MouseEvent) => void;
  onSelectVehicle: (vehicle: Vehicle) => void;
  onStartChat: (vehicle: Vehicle, e: React.MouseEvent) => void;
}

export const AIRecommendationsSection: React.FC<AIRecommendationsSectionProps> = ({
  vehicles,
  currency,
  language = 'fr',
  favoritesSet,
  compareSet,
  accountUserId,
  onToggleFavorite,
  onToggleCompare,
  onSelectVehicle,
  onStartChat,
}) => {
  const [data, setData] = useState<CollaborativeRecommendationResult | null>(null);
  const [loading, setLoading] = useState(false);

  const loadRecommendations = useCallback(async () => {
    // Rien à recommander s'il n'y a aucun résultat ou un seul véhicule : on masque la section.
    if (vehicles.length <= 1) {
      setData(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const userId = accountUserId || getActiveInterestsUserId();
      const result = await fetchCollaborativeRecommendations(userId, vehicles, 4);
      setData(result);
    } finally {
      setLoading(false);
    }
  }, [vehicles, accountUserId]);

  useEffect(() => {
    loadRecommendations();
  }, [loadRecommendations]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onInterestsUpdated = () => {
      loadRecommendations();
    };
    window.addEventListener(INTERESTS_UPDATED_EVENT, onInterestsUpdated);
    return () => {
      window.removeEventListener(INTERESTS_UPDATED_EVENT, onInterestsUpdated);
    };
  }, [loadRecommendations]);

  if (vehicles.length <= 1 || !data || data.recommendations.length === 0) return null;

  const { recommendations, insights, matchedPeerCount, totalProfilesAnalyzed } = data;

  return (
    <section className="w-full py-6 my-4 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-5">
        {/* Header Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-50/70 p-4 sm:p-5 rounded-2xl">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="p-2.5 bg-slate-900 rounded-xl text-white shrink-0">
              <Compass className="w-5 h-5 text-slate-400" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">Recommandé pour Vous</h2>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{insights.aiPersonaSummary}</p>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-500 mt-1 tabular-nums">
                <span>
                  Préférence : <strong className="text-slate-800 font-medium">{insights.primaryPreference}</strong>
                </span>
                <span className="text-slate-300">·</span>
                <span>
                  Budget : <strong className="text-slate-800 font-medium">{insights.budgetPreference}</strong>
                </span>
                <span className="text-slate-300">·</span>
                <span>
                  {matchedPeerCount > 0
                    ? `${matchedPeerCount} profils similaires / ${totalProfilesAnalyzed}`
                    : `${totalProfilesAnalyzed} profils analysés`}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start md:self-auto shrink-0">
            <button
              type="button"
              onClick={loadRecommendations}
              disabled={loading}
              className="flex items-center gap-1.5 text-slate-600 font-medium text-xs transition min-h-[38px] disabled:opacity-60"
              title="Actualiser les recommandations collaboratives"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Actualiser</span>
            </button>
          </div>
        </div>

        {/* Recommended Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {recommendations.map((item) => (
            <MiniVehicleCard
              key={item.vehicle.id}
              vehicle={item.vehicle}
              currency={currency}
              language={language}
              isFavorite={favoritesSet.has(item.vehicle.id)}
              isCompared={compareSet.has(item.vehicle.id)}
              aiMatchScore={item.matchScore}
              aiRationale={item.aiRationale}
              onToggleFavorite={onToggleFavorite}
              onToggleCompare={onToggleCompare}
              onSelectVehicle={onSelectVehicle}
              onStartChat={onStartChat}
            />
          ))}
        </div>
      </div>
    </section>
  );
};
