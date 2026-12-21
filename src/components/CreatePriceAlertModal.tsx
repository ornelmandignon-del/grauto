import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Bell, X, Mail, CheckCircle, Filter, TrendingDown, Info } from 'lucide-react';
import { Vehicle, VehicleFilter, PriceAlert, Currency, Language } from '../types';
import { formatPrice, localizeCategory, localizeFuel } from '../utils/formatters';
import { getDeviceHeaders } from '../services/clientState';

interface CreatePriceAlertModalProps {
  isOpen: boolean;
  onClose: () => void;
  vehicle?: Vehicle | null;
  searchFilter?: VehicleFilter | null;
  currency: Currency;
  language?: Language;
  /** Adresse du compte connecté : préremplie dans le champ e-mail. */
  accountEmail?: string | null;
  onAlertCreated: (alert: PriceAlert) => void;
}

export const CreatePriceAlertModal: React.FC<CreatePriceAlertModalProps> = ({
  isOpen,
  onClose,
  vehicle,
  searchFilter,
  currency,
  language = 'fr',
  accountEmail,
  onAlertCreated,
}) => {
  const mode = vehicle ? 'vehicle_price_drop' : 'saved_search';

  // Form State
  const [targetPrice, setTargetPrice] = useState<string>(vehicle ? String(Math.round(vehicle.price * 0.95)) : '');
  const [searchTitle, setSearchTitle] = useState<string>(
    searchFilter?.searchQuery?.trim()
      ? `Alerte « ${searchFilter.searchQuery.trim()} »`
      : searchFilter?.brand && searchFilter.brand !== 'All'
        ? `Alerte ${searchFilter.brand} ${searchFilter.category && searchFilter.category !== 'All' ? searchFilter.category : ''}`.trim()
        : 'Ma recherche personnalisée',
  );
  const [email, setEmail] = useState<string>(accountEmail || '');
  const [frequency, setFrequency] = useState<'instant' | 'daily' | 'weekly'>('instant');
  const [notifyMethod, setNotifyMethod] = useState<'email' | 'app' | 'both'>('both');
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Préremplit l'adresse du compte connecté à l'ouverture, sans valeur fictive.
  useEffect(() => {
    if (isOpen) setEmail(accountEmail || '');
  }, [isOpen, accountEmail]);

  // À chaque ouverture, propose un nom d'alerte qui reprend les critères en cours.
  useEffect(() => {
    if (!isOpen || vehicle) return;
    const f = searchFilter;
    if (f?.searchQuery?.trim()) {
      setSearchTitle(`Alerte « ${f.searchQuery.trim()} »`);
    } else if (f?.brand && f.brand !== 'All') {
      setSearchTitle(`Alerte ${f.brand} ${f.category && f.category !== 'All' ? f.category : ''}`.trim());
    } else {
      setSearchTitle('Ma recherche personnalisée');
    }
    // Volontairement limité à l'ouverture : ne pas écraser le nom pendant la saisie.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, vehicle]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const payload = {
        type: mode,
        vehicleId: vehicle?.id,
        vehicleTitle: vehicle?.title,
        vehicleImage: vehicle?.images[0],
        currentPrice: vehicle?.price,
        targetPrice: targetPrice ? Number(targetPrice) : undefined,
        searchTitle,
        searchCriteria: searchFilter || undefined,
        email,
        frequency,
        notifyMethod,
      };

      const res = await fetch('/api/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getDeviceHeaders() },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (res.ok && data) {
        setSuccess(true);
        onAlertCreated(data);
        setTimeout(() => {
          setSuccess(false);
          onClose();
        }, 1200);
      } else {
        setError(data.error || "Erreur lors de la création de l'alerte");
      }
    } catch (err) {
      console.error('Error creating alert:', err);
      setError('Impossible de vous abonner aux alertes. Veuillez réessayer.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 16 }}
            transition={{ type: 'spring', damping: 26, stiffness: 320 }}
            className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="bg-gradient-to-r from-slate-900 via-slate-700 to-slate-800 p-6 text-white relative">
              <button
                onClick={onClose}
                className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-white/15 backdrop-blur-md flex items-center justify-center shadow-inner">
                  <Bell className="w-6 h-6 text-slate-400 animate-bounce" />
                </div>
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    {mode === 'vehicle_price_drop' ? 'Alerte Baisse de Prix' : 'Alerte Recherche Enregistrée'}
                  </span>
                  <h2 className="text-xl font-black">
                    {mode === 'vehicle_price_drop' ? 'Suivre ce véhicule' : 'Nouveautés en direct'}
                  </h2>
                </div>
              </div>
            </div>

            {/* Form Body */}
            {success ? (
              <div className="p-8 text-center space-y-3">
                <CheckCircle className="w-16 h-16 text-slate-400 mx-auto animate-bounce" />
                <h3 className="text-xl font-extrabold text-slate-900">Alerte activée avec succès !</h3>
                <p className="text-sm text-slate-500">
                  {(() => {
                    const emailWhen =
                      frequency === 'daily'
                        ? 'par e-mail dans un résumé quotidien à 18h'
                        : frequency === 'weekly'
                          ? 'par e-mail dans un résumé hebdomadaire le lundi'
                          : "par e-mail dès qu'une opportunité se présente";
                    if (notifyMethod === 'email') return `Vous recevrez les alertes ${emailWhen}.`;
                    if (notifyMethod === 'app')
                      return "Vous recevrez une notification dans l'application dès qu'une opportunité se présente.";
                    return `Vous recevrez une notification dans l'application dès qu'une opportunité se présente, et les alertes ${emailWhen}.`;
                  })()}
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="p-6 space-y-5">
                {error && (
                  <div className="bg-red-500/10 text-red-600 text-xs font-bold p-3 rounded-xl flex items-center gap-2">
                    <Info className="w-4 h-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                {/* Target Item Summary */}
                {vehicle ? (
                  <div className="flex items-center gap-3 bg-slate-50 p-3.5 rounded-2xl">
                    <img
                      src={
                        vehicle.images?.[0] ||
                        'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=1200&q=80'
                      }
                      alt={vehicle.title}
                      className="w-16 h-12 rounded-xl object-cover shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <h4 className="font-bold text-sm text-slate-900 truncate">{vehicle.title}</h4>
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                        <span>Prix actuel :</span>
                        <span className="text-slate-900 font-extrabold">{formatPrice(vehicle.price, currency)}</span>
                      </div>
                    </div>
                  </div>
                ) : searchFilter ? (
                  <div className="bg-slate-50 p-4 rounded-2xl space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                      <span className="flex items-center gap-1">
                        <Filter className="w-3.5 h-3.5 text-slate-400" /> Critères de recherche enregistrés
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-xs font-semibold">
                      {searchFilter.searchQuery?.trim() && (
                        <span className="bg-slate-100 text-slate-800 px-2 py-0.5 rounded-md">
                          Mot-clé : « {searchFilter.searchQuery.trim()} »
                        </span>
                      )}
                      {searchFilter.brand && searchFilter.brand !== 'All' && (
                        <span className="bg-slate-100 text-slate-800 px-2 py-0.5 rounded-md">
                          Marque : {searchFilter.brand}
                        </span>
                      )}
                      {searchFilter.category && searchFilter.category !== 'All' && (
                        <span className="bg-slate-100 text-slate-800 px-2 py-0.5 rounded-md">
                          Catégorie :{' '}
                          <span translate="no" className="notranslate">
                            {String(searchFilter.category)
                              .split(',')
                              .map((name) => localizeCategory(name.trim(), language))
                              .join(', ')}
                          </span>
                        </span>
                      )}
                      {searchFilter.maxPrice && (
                        <span className="bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-md">
                          Max {formatPrice(searchFilter.maxPrice, currency)}
                        </span>
                      )}
                      {searchFilter.fuel && searchFilter.fuel !== 'All' && (
                        <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md">
                          Carburant :{' '}
                          <span translate="no" className="notranslate">
                            {localizeFuel(String(searchFilter.fuel), language)}
                          </span>
                        </span>
                      )}
                      {(!searchFilter.searchQuery || searchFilter.searchQuery.trim() === '') &&
                        (!searchFilter.brand || searchFilter.brand === 'All') &&
                        (!searchFilter.category || searchFilter.category === 'All') &&
                        !searchFilter.maxPrice && (
                          <span className="bg-slate-200 text-slate-700 px-2 py-0.5 rounded-md">
                            Tous les véhicules du catalogue
                          </span>
                        )}
                    </div>
                  </div>
                ) : null}

                {/* Target Price Field for Vehicle Mode */}
                {mode === 'vehicle_price_drop' && vehicle && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center justify-between">
                      <span>Prix cible souhaité (€)</span>
                      <span className="text-slate-900 font-semibold text-[11px] normal-case">
                        Laissez vide pour toute baisse de prix
                      </span>
                    </label>
                    <div className="relative">
                      <TrendingDown className="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400" />
                      <input
                        type="number"
                        value={targetPrice}
                        onChange={(e) => setTargetPrice(e.target.value)}
                        placeholder={`Ex: ${Math.round(vehicle.price * 0.9)}`}
                        className="w-full pl-10 pr-4 py-2.5 bg-slate-50 rounded-xl text-sm font-bold text-slate-900 focus:ring-2 focus:ring-slate-900 outline-none"
                      />
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Nous vous avertirons dès que le prix descend sous ce seuil (actuellement{' '}
                      {formatPrice(vehicle.price, currency)}).
                    </p>
                  </div>
                )}

                {/* Search Alert Title Field */}
                {mode === 'saved_search' && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">Nom de l'alerte</label>
                    <input
                      type="text"
                      value={searchTitle}
                      onChange={(e) => setSearchTitle(e.target.value)}
                      required
                      placeholder="Ex: SUV Hybride sous 40k"
                      className="w-full px-4 py-2.5 bg-slate-50 rounded-xl text-sm font-bold text-slate-900 focus:ring-2 focus:ring-slate-900 outline-none"
                    />
                  </div>
                )}

                {/* Email Address */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Adresse e-mail pour recevoir les alertes
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="votre.email@exemple.com"
                      className="w-full pl-10 pr-4 py-2.5 bg-slate-50 rounded-xl text-sm font-medium text-slate-900 focus:ring-2 focus:ring-slate-900 outline-none"
                    />
                  </div>
                </div>

                {/* Frequency Options */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Fréquence des notifications
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'instant', label: 'Immédiat', desc: 'En direct' },
                      { id: 'daily', label: 'Quotidien', desc: 'Résumé à 18h' },
                      { id: 'weekly', label: 'Hebdo', desc: 'Le lundi' },
                    ].map((freq) => (
                      <button
                        key={freq.id}
                        type="button"
                        onClick={() => setFrequency(freq.id as any)}
                        className={`p-2.5 rounded-xl text-center transition ${
                          frequency === freq.id
                            ? 'bg-slate-50 text-slate-700 font-bold shadow-sm'
                            : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <span className="block text-xs font-extrabold">{freq.label}</span>
                        <span className="block text-[10px] opacity-75">{freq.desc}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {frequency !== 'instant' && notifyMethod !== 'app' && (
                  <p className="text-[11px] text-slate-500">
                    {frequency === 'daily'
                      ? 'Les e-mails sont regroupés en un seul résumé envoyé chaque jour à 18h.'
                      : 'Les e-mails sont regroupés en un seul résumé envoyé chaque lundi à 9h.'}
                    {notifyMethod === 'both' && " Les notifications dans l'application restent immédiates."}
                  </p>
                )}

                {/* Notification Channel */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Canal de notification
                  </label>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {[
                      { id: 'both', label: 'E-mail & In-App' },
                      { id: 'email', label: 'E-mail seul' },
                      { id: 'app', label: 'In-App seul' },
                    ].map((method) => (
                      <button
                        key={method.id}
                        type="button"
                        onClick={() => setNotifyMethod(method.id as any)}
                        className={`p-2 rounded-xl text-xs font-bold text-center transition ${
                          notifyMethod === method.id
                            ? 'bg-slate-50 text-slate-700 shadow-sm'
                            : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {method.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Submit CTA */}
                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full bg-gradient-to-r from-slate-900 to-slate-700 hover:from-slate-800 hover:to-slate-700 text-white font-bold py-3 px-4 rounded-xl shadow-lg shadow-slate-900/20 flex items-center justify-center gap-2 transition hover:scale-[1.01] active:scale-95 disabled:opacity-50"
                  >
                    <Bell className="w-4 h-4" />
                    <span>{submitting ? 'Activation en cours...' : 'Activer mon alerte gratuite'}</span>
                  </button>
                </div>
              </form>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
