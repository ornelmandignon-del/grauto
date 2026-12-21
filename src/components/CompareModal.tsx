import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Check,
  Scale,
  Plus,
  ShieldCheck,
  Award,
  MapPin,
  ExternalLink,
  Search,
  CheckCircle2,
  FileText,
} from 'lucide-react';
import { Vehicle, Currency, Language } from '../types';
import {
  formatPrice,
  localizeCategory,
  localizeCondition,
  localizeFuel,
  localizeTransmission,
} from '../utils/formatters';
import { generateVehicleSummaryPDF } from '../utils/generateVehicleSummaryPDF';

interface CompareModalProps {
  isOpen: boolean;
  onClose: () => void;
  vehicles: Vehicle[];
  allAvailableVehicles: Vehicle[];
  currency: Currency;
  language?: Language;
  onSelectVehicle: (vehicle: Vehicle) => void;
  onRemoveVehicle: (id: string) => void;
  onAddVehicleToCompare: (vehicle: Vehicle) => void;
  onStartChatWithSeller?: (vehicle: Vehicle) => void;
}

export const CompareModal: React.FC<CompareModalProps> = ({
  isOpen,
  onClose,
  vehicles,
  allAvailableVehicles,
  currency,
  language = 'fr',
  onSelectVehicle,
  onRemoveVehicle,
  onAddVehicleToCompare,
  onStartChatWithSeller,
}) => {
  const [highlightDifferences, setHighlightDifferences] = useState(true);
  const [showAddPicker, setShowAddPicker] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');
  const [pdfGeneratingId, setPdfGeneratingId] = useState<string | null>(null);

  // Filter available vehicles not yet in comparison
  const availableToAdd = allAvailableVehicles.filter(
    (av) =>
      !vehicles.some((v) => v.id === av.id) &&
      (pickerSearch === '' ||
        av.title.toLowerCase().includes(pickerSearch.toLowerCase()) ||
        av.category.toLowerCase().includes(pickerSearch.toLowerCase()) ||
        av.specs.brand.toLowerCase().includes(pickerSearch.toLowerCase())),
  );

  // Best metrics calculations for highlighting
  const bestPrice = vehicles.length > 0 ? Math.min(...vehicles.map((v) => v.price)) : 0;
  const bestMileage = vehicles.length > 0 ? Math.min(...vehicles.map((v) => v.specs.mileage ?? 0)) : 0;
  const bestYear = vehicles.length > 0 ? Math.max(...vehicles.map((v) => v.specs.year)) : 0;
  const bestPower = vehicles.length > 0 ? Math.max(...vehicles.map((v) => v.specs.powerHP ?? 0)) : 0;
  const bestWarranty = vehicles.length > 0 ? Math.max(...vehicles.map((v) => v.specs.warrantyMonths || 12)) : 0;

  // Best price per HP ratio (lowest € per HP)
  const getRatio = (v: Vehicle) => (v.specs.powerHP ? Math.round(v.price / v.specs.powerHP) : 999999);
  const bestRatio = vehicles.length > 0 ? Math.min(...vehicles.map((v) => getRatio(v))) : 0;

  const handleDownloadPDF = async (v: Vehicle, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      setPdfGeneratingId(v.id);
      await generateVehicleSummaryPDF(v, currency);
    } catch (err) {
      console.error('Error generating PDF:', err);
    } finally {
      setPdfGeneratingId(null);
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
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className="bg-white rounded-3xl shadow-2xl w-full max-w-7xl max-h-[92vh] flex flex-col overflow-hidden my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header Bar */}
            <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-50/50">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-amber-500/10 text-amber-500 rounded-2xl">
                  <Scale className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base sm:text-lg font-black text-slate-900">Matrice de Comparaison</h2>
                    <span className="text-slate-600 font-extrabold text-xs shadow-sm">
                      {vehicles.length}/4 Véhicules
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 font-medium">
                    Analyse comparative côte à côte des spécifications clés et du rapport qualité/prix.
                  </p>
                </div>
              </div>

              <div className="flex w-full flex-wrap items-center justify-end gap-2 self-end sm:w-auto sm:gap-3 sm:self-auto">
                {/* Highlight Differences Toggle */}
                <button
                  onClick={() => setHighlightDifferences(!highlightDifferences)}
                  className={`flex items-center gap-2 whitespace-nowrap px-3.5 py-2 rounded-xl text-xs font-medium transition ${
                    highlightDifferences ? 'bg-emerald-500/10 text-emerald-600' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 text-slate-400" />
                  Surligner le meilleur score
                </button>

                {/* Add Vehicle Slot Trigger */}
                {vehicles.length < 4 && (
                  <button
                    onClick={() => setShowAddPicker(true)}
                    className="flex items-center gap-1.5 whitespace-nowrap bg-slate-900 hover:bg-slate-900 text-white text-xs font-medium px-3.5 py-2 rounded-xl shadow-md transition"
                  >
                    <Plus className="w-4 h-4" />
                    Ajouter (1 à 4)
                  </button>
                )}

                <button
                  onClick={onClose}
                  className="p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Content Matrix Body */}
            {vehicles.length > 0 ? (
              <div className="flex-1 overflow-x-auto p-4 sm:p-6">
                <div
                  className="grid gap-4 min-w-[720px] text-xs font-medium"
                  style={{
                    gridTemplateColumns: `180px repeat(${vehicles.length + (vehicles.length < 4 ? 1 : 0)}, minmax(200px, 1fr))`,
                  }}
                >
                  {/* Labels Column */}
                  <div className="space-y-4 pt-44 font-bold text-slate-500">
                    <div className="h-10 flex items-center">Prix & Mensualité</div>
                    <div className="h-10 flex items-center">Année & Kilométrage</div>
                    <div className="h-10 flex items-center">Puissance & Ratio €/ch</div>
                    <div className="h-10 flex items-center">Motorisation / Carburant</div>
                    <div className="h-10 flex items-center">Transmission & Boîte</div>
                    <div className="h-10 flex items-center">Carrosserie & Catégorie</div>
                    <div className="h-10 flex items-center">Garantie Vendeur</div>
                    <div className="h-10 flex items-center">Localisation</div>
                    <div className="h-10 flex items-center">Certification GRAUTOMOBILE</div>
                    <div className="py-2">Équipements phares</div>
                  </div>

                  {/* Vehicle Columns */}
                  {vehicles.map((v) => {
                    const ratio = getRatio(v);
                    const isBestPrice = highlightDifferences && v.price === bestPrice;
                    const isBestMileage = highlightDifferences && (v.specs.mileage ?? 0) === bestMileage;
                    const isBestYear = highlightDifferences && v.specs.year === bestYear;
                    const isBestPower = highlightDifferences && (v.specs.powerHP ?? 0) === bestPower;
                    const isBestRatio = highlightDifferences && ratio === bestRatio;
                    const isBestWarranty = highlightDifferences && (v.specs.warrantyMonths || 12) === bestWarranty;

                    return (
                      <div
                        key={v.id}
                        className="bg-slate-50/70 p-4 rounded-2xl space-y-4 relative flex flex-col justify-between"
                      >
                        {/* Remove button */}
                        <button
                          onClick={() => onRemoveVehicle(v.id)}
                          className="absolute top-2 right-2 p-1.5 bg-rose-500/10 hover:bg-rose-500 text-rose-600 hover:text-white rounded-full transition z-10"
                          title="Retirer de la comparaison"
                        >
                          <X className="w-4 h-4" />
                        </button>

                        {/* Top Image & Title Box */}
                        <div className="h-36 flex flex-col items-center justify-between text-center space-y-2">
                          <div className="relative w-full h-20 rounded-xl overflow-hidden bg-slate-900 group">
                            <img
                              src={
                                v.images?.[0] ||
                                'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=1200&q=80'
                              }
                              alt={v.title}
                              className="w-full h-full object-cover group-hover:scale-105 transition"
                            />
                            <span
                              translate="no"
                              className="notranslate absolute bottom-1 left-1 bg-slate-900/80 text-white text-[9px] font-bold px-1.5 py-0.5 rounded backdrop-blur"
                            >
                              {localizeCondition(v.condition, language)}
                            </span>
                          </div>
                          <h4 className="font-extrabold text-slate-900 text-xs line-clamp-2 px-1">{v.title}</h4>
                        </div>

                        {/* Price & Monthly */}
                        <div
                          className={`h-10 flex flex-col justify-center items-center text-center rounded-xl p-1 transition ${
                            isBestPrice ? 'bg-emerald-500/15 text-emerald-700 font-black' : 'bg-white'
                          }`}
                        >
                          <span className="font-black text-sm text-slate-900">{formatPrice(v.price, currency)}</span>
                          {isBestPrice && (
                            <span className="text-[10px] font-bold text-emerald-600 flex items-center gap-0.5">
                              <CheckCircle2 className="w-3 h-3" /> Meilleur Prix
                            </span>
                          )}
                        </div>

                        {/* Year & Mileage */}
                        <div
                          className={`h-10 flex items-center justify-center text-center rounded-xl px-2 transition font-semibold text-slate-800 ${
                            isBestMileage || isBestYear
                              ? 'bg-emerald-500/15 text-emerald-700 font-extrabold'
                              : 'bg-white'
                          }`}
                        >
                          <span>
                            {v.specs.year} • {(v.specs?.mileage ?? 0).toLocaleString()} km
                          </span>
                        </div>

                        {/* Power & Ratio */}
                        <div
                          className={`h-10 flex flex-col justify-center items-center text-center rounded-xl p-1 transition font-bold ${
                            isBestPower || isBestRatio
                              ? 'bg-emerald-500/15 text-emerald-700'
                              : 'bg-white text-amber-500'
                          }`}
                        >
                          <span>{v.specs.powerHP} ch</span>
                          <span className="text-[10px] font-normal text-slate-400">{ratio} € / ch</span>
                        </div>

                        {/* Fuel */}
                        <div
                          translate="no"
                          className="notranslate h-10 flex items-center justify-center text-center rounded-xl px-2 bg-white font-semibold text-slate-800"
                        >
                          {localizeFuel(v.specs.fuel, language)}
                        </div>

                        {/* Transmission */}
                        <div
                          translate="no"
                          className="notranslate h-10 flex items-center justify-center text-center rounded-xl px-2 bg-white font-semibold text-slate-800"
                        >
                          {localizeTransmission(v.specs.transmission, language)}
                        </div>

                        {/* Category */}
                        <div
                          translate="no"
                          className="notranslate h-10 flex items-center justify-center text-center rounded-xl px-2 bg-white font-semibold text-slate-800"
                        >
                          {localizeCategory(v.category, language)}
                        </div>

                        {/* Warranty */}
                        <div
                          className={`h-10 flex items-center justify-center text-center rounded-xl px-2 transition font-semibold ${
                            isBestWarranty
                              ? 'bg-emerald-500/15 text-emerald-700 font-extrabold'
                              : 'bg-white text-slate-800'
                          }`}
                        >
                          {v.specs.warrantyMonths || 12} Mois
                        </div>

                        {/* Location */}
                        <div className="h-10 flex items-center justify-center text-center rounded-xl px-2 bg-white text-slate-700">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 mr-1 shrink-0" />
                          <span className="truncate">{v.location?.city || 'Paris'}</span>
                        </div>

                        {/* Certifications */}
                        <div className="h-10 flex items-center justify-center gap-1 bg-white rounded-xl px-2">
                          {v.isVerified && (
                            <span className="bg-emerald-500/10 text-emerald-600 text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1">
                              <ShieldCheck className="w-3 h-3" /> Vérifié
                            </span>
                          )}
                          {v.isExpertInspected && (
                            <span className="bg-slate-900/10 text-slate-900 text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1">
                              <Award className="w-3 h-3" /> Inspecté
                            </span>
                          )}
                        </div>

                        {/* Features list */}
                        <div className="min-h-[100px] bg-white rounded-xl p-2.5 space-y-1.5 text-[11px]">
                          {v.features && v.features.length > 0 ? (
                            v.features.slice(0, 4).map((feat, idx) => (
                              <div key={idx} className="flex items-center gap-1.5 text-slate-700">
                                <Check className="w-3 h-3 text-slate-400 shrink-0" />
                                <span className="truncate">{feat}</span>
                              </div>
                            ))
                          ) : (
                            <div className="text-slate-400 italic text-center py-4">Équipements standards</div>
                          )}
                        </div>

                        {/* Bottom Actions */}
                        <div className="pt-2 space-y-2">
                          <button
                            onClick={() => {
                              onSelectVehicle(v);
                              onClose();
                            }}
                            className="w-full bg-slate-900 hover:bg-slate-900 text-white font-bold py-2.5 rounded-xl transition shadow flex items-center justify-center gap-1.5"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            Voir Fiche
                          </button>

                          {onStartChatWithSeller && (
                            <button
                              onClick={() => {
                                onStartChatWithSeller(v);
                                onClose();
                              }}
                              className="w-full bg-slate-200 hover:bg-slate-300 text-slate-900 font-bold py-2 rounded-xl transition text-xs"
                            >
                              Contacter
                            </button>
                          )}

                          <button
                            onClick={(e) => handleDownloadPDF(v, e)}
                            disabled={pdfGeneratingId === v.id}
                            className="w-full text-slate-500 hover:text-slate-900 font-semibold py-1 flex items-center justify-center gap-1 text-[11px] transition"
                          >
                            <FileText className="w-3 h-3" />
                            {pdfGeneratingId === v.id ? 'Génération...' : 'Télécharger PDF'}
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {/* Empty slot placeholder to add vehicle if < 4 */}
                  {vehicles.length < 4 && (
                    <div
                      onClick={() => setShowAddPicker(true)}
                      className=" rounded-2xl p-6 flex flex-col items-center justify-center text-center space-y-3 cursor-pointer bg-slate-50/50 hover:bg-slate-50 transition group min-h-[500px]"
                    >
                      <div className="w-12 h-12 rounded-2xl bg-slate-900/10 text-slate-900 flex items-center justify-center group-hover:scale-110 transition-transform">
                        <Plus className="w-6 h-6" />
                      </div>
                      <div>
                        <h4 className="font-extrabold text-slate-800 text-xs">Ajouter un véhicule</h4>
                        <p className="text-[11px] text-slate-500 mt-1">Comparez jusqu'à 4 modèles simultanément</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="p-12 text-center text-slate-400 text-xs space-y-3">
                <Scale className="w-10 h-10 text-slate-300 mx-auto" />
                <p className="font-bold text-slate-700">Aucun véhicule sélectionné pour la comparaison.</p>
                <p>Parcourez le catalogue et cliquez sur l'icône de comparaison sur une annonce pour l'ajouter.</p>
              </div>
            )}
          </motion.div>

          {/* Inline Picker Modal to add vehicle directly to comparison */}
          {showAddPicker && (
            <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="bg-white rounded-3xl max-w-lg w-full p-5 space-y-4 shadow-2xl">
                <div className="flex items-center justify-between">
                  <h3 className="font-black text-sm text-slate-900 flex items-center gap-2">
                    <Plus className="w-4 h-4 text-slate-400" />
                    Choisir un véhicule à comparer
                  </h3>
                  <button
                    onClick={() => setShowAddPicker(false)}
                    className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Search Input */}
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                  <input
                    type="text"
                    value={pickerSearch}
                    onChange={(e) => setPickerSearch(e.target.value)}
                    placeholder="Rechercher par marque, modèle ou catégorie..."
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>

                {/* List */}
                <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
                  {availableToAdd.length > 0 ? (
                    availableToAdd.map((car) => (
                      <div
                        key={car.id}
                        onClick={() => {
                          onAddVehicleToCompare(car);
                          setShowAddPicker(false);
                        }}
                        className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 hover:bg-slate-50 cursor-pointer transition group"
                      >
                        <div className="flex items-center gap-3">
                          <img src={car.images?.[0]} alt="" className="w-12 h-10 object-cover rounded-lg" />
                          <div>
                            <h5 className="font-extrabold text-xs text-slate-900 group-hover:text-slate-900">
                              {car.title}
                            </h5>
                            <p className="text-[11px] text-slate-500 font-medium">
                              {car.specs.year} •{' '}
                              <span translate="no" className="notranslate">
                                {localizeFuel(car.specs.fuel, language)}
                              </span>{' '}
                              • {car.specs.powerHP} ch
                            </p>
                          </div>
                        </div>
                        <span className="font-extrabold text-xs text-slate-900">
                          {formatPrice(car.price, currency)}
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="p-6 text-center text-xs text-slate-400">
                      Aucun autre véhicule disponible à ajouter.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
};
