import React, { useState, useEffect, useRef } from 'react';
import { CHECKOUT_ENABLED } from '../config/features';
import { buildVehicleDeepLink } from '../utils/vehicleDeepLink';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Heart,
  MessageSquare,
  Phone,
  Share2,
  Printer,
  QrCode,
  ShieldCheck,
  Award,
  BadgeCheck,
  CheckCircle2,
  Zap,
  ChevronLeft,
  ChevronRight,
  Calculator,
  CheckCircle,
  Bot,
  Star,
  TrendingDown,
  Bell,
  Trash2,
  Activity,
  Eye,
  ArrowRight,
  Download,
  MapPin,
  Calendar,
  FileText,
  AlertTriangle,
} from 'lucide-react';
import { Vehicle, Currency, Language } from '../types';
import {
  formatPrice,
  formatMileage,
  calculateMonthlyPayment,
  localizeCategory,
  localizeFuel,
  localizeTransmission,
} from '../utils/formatters';
import { VehicleHistoryTracker } from './VehicleHistoryTracker';
import { generateVehicleSummaryPDF } from '../utils/generateVehicleSummaryPDF';
import { VehiclePriceEstimatorCard } from './VehiclePriceEstimatorCard';

interface VehicleDetailModalProps {
  vehicle: Vehicle | null;
  currency: Currency;
  language: Language;
  isFavorite: boolean;
  onClose: () => void;
  onToggleFavorite: (id: string, e: React.MouseEvent) => void;
  onStartChat: (vehicle: Vehicle) => void;
  onOpenQRCode: (vehicle: Vehicle) => void;
  onOpenReport: (vehicle: Vehicle) => void;
  onOpenCreateAlert?: (vehicle: Vehicle) => void;
  onDeleteVehicle?: (vehicle: Vehicle) => void;
  isAdmin?: boolean;
  onOpenPayment4x?: (vehicle: Vehicle) => void;
  onOpenAIChat?: (vehicle: Vehicle) => void;
  similarVehicles: Vehicle[];
  onSelectVehicle: (vehicle: Vehicle) => void;
}

export const VehicleDetailModal: React.FC<VehicleDetailModalProps> = ({
  vehicle,
  currency,
  language,
  isFavorite,
  onClose,
  onToggleFavorite,
  onStartChat,
  onOpenQRCode,
  onOpenReport,
  onOpenCreateAlert,
  onDeleteVehicle,
  isAdmin = false,
  onOpenPayment4x,
  onOpenAIChat,
  similarVehicles,
  onSelectVehicle,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const [activeTab, setActiveTab] = useState<'photos' | 'specs' | 'financing' | 'docs' | 'history'>('photos');
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);
  const [shareSuccess, setShareSuccess] = useState(false);

  // Loan calculator local state
  const [downPayment, setDownPayment] = useState(0);
  const [loanMonths, setLoanMonths] = useState(48);
  const [interestRate, setInterestRate] = useState(4.9);
  const [isHeartBeating, setIsHeartBeating] = useState(false);

  const handleFavoriteClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsHeartBeating(true);
    setTimeout(() => setIsHeartBeating(false), 700);
    if (vehicle) {
      onToggleFavorite(vehicle.id, e);
    }
  };

  useEffect(() => {
    if (vehicle) {
      setDownPayment(Math.round(vehicle.price * 0.2));
      setActivePhotoIndex(0);
      setActiveTab('photos');
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  }, [vehicle]);

  const images =
    vehicle?.images && vehicle.images.length > 0
      ? vehicle.images
      : ['https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=1200&q=80'];

  const monthlyPayment = vehicle ? calculateMonthlyPayment(vehicle.price, downPayment, interestRate, loanMonths) : 0;

  const handleDownloadPDF = async () => {
    if (!vehicle || isGeneratingPDF) return;
    setIsGeneratingPDF(true);
    try {
      await generateVehicleSummaryPDF(vehicle, currency);
    } catch (err) {
      console.error('Erreur lors de la génération du PDF récapitulatif :', err);
    } finally {
      setIsGeneratingPDF(false);
    }
  };

  const handlePrint = () => {
    handleDownloadPDF();
  };

  const handleShare = () => {
    if (!vehicle) return;
    const shareUrl = buildVehicleDeepLink(vehicle.id);
    if (navigator.share) {
      navigator.share({
        title: vehicle.title,
        text: `Découvrez cette ${vehicle.title} sur GRAUTOMOBILE : ${formatPrice(vehicle.price, currency)}`,
        url: shareUrl,
      });
    } else {
      navigator.clipboard.writeText(shareUrl);
      setShareSuccess(true);
      setTimeout(() => setShareSuccess(false), 3000);
    }
  };

  const handleSelectSimilar = (v: Vehicle) => {
    onSelectVehicle(v);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <AnimatePresence>
      {vehicle && (
        <motion.div
          key={vehicle.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto overflow-x-hidden"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 14 }}
            transition={{ type: 'spring', damping: 28, stiffness: 340 }}
            className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Sticky Header Bar */}
            <div className="sticky top-0 z-20 bg-white/95 backdrop-blur-md px-4 sm:px-6 py-3 sm:py-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 relative">
              {shareSuccess && (
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-slate-900 text-white text-xs font-bold px-4 py-2 rounded-xl shadow-xl flex items-center gap-2 animate-in fade-in duration-200 z-50">
                  <CheckCircle2 className="w-4 h-4 text-slate-400" />
                  Lien de l'annonce copié !
                </div>
              )}

              <div className="min-w-0 flex-1 basis-full sm:basis-auto">
                <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                  <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                    {vehicle.specs.brand} •{' '}
                    <span translate="no" className="notranslate">
                      {localizeCategory(vehicle.category, language)}
                    </span>
                  </span>
                  {vehicle.isVerified && (
                    <span className="hidden sm:flex bg-emerald-50 text-emerald-700 text-[10px] font-bold px-2 py-0.5 rounded-md items-center gap-1">
                      <ShieldCheck className="w-3 h-3 text-slate-400" />
                      Vérifié
                    </span>
                  )}
                  {(vehicle.isExpertInspected || vehicle.certificationBadges?.includes('Expert inspecté')) && (
                    <span className="hidden sm:flex bg-slate-100 text-slate-800 text-[10px] font-bold px-2 py-0.5 rounded-md items-center gap-1">
                      <Award className="w-3 h-3 text-slate-700" />
                      Expert inspecté
                    </span>
                  )}
                  {vehicle.certificationBadges
                    ?.filter((b) => b !== 'Vérifié' && b !== 'Expert inspecté')
                    .map((badge, idx) => (
                      <span
                        key={idx}
                        className="hidden sm:flex bg-amber-50 text-amber-800 text-[10px] font-bold px-2 py-0.5 rounded-md items-center gap-1"
                      >
                        <BadgeCheck className="w-3 h-3 text-slate-400" />
                        {badge}
                      </span>
                    ))}
                </div>
                <h2 className="text-base sm:text-xl font-bold text-slate-950 line-clamp-2 leading-snug mt-0.5">{vehicle.title}</h2>
              </div>

              {/* Action Buttons Right Header */}
              <div className="ml-auto flex items-center space-x-1.5 sm:space-x-2 rtl:space-x-reverse shrink-0">
                {onOpenCreateAlert && (
                  <button
                    onClick={() => onOpenCreateAlert(vehicle)}
                    className="p-2 sm:px-3 sm:py-2 rounded-xl bg-slate-100 text-slate-800 hover:bg-slate-200 transition flex items-center gap-1.5 font-bold text-xs"
                    title="S'abonner aux baisses de prix"
                    aria-label="Alerte baisse de prix"
                  >
                    <Bell className="w-3.5 h-3.5 text-amber-600 fill-amber-500/20" />
                    <span className="hidden md:inline">Alerte Baisse</span>
                  </button>
                )}

                <motion.button
                  whileTap={{ scale: 0.88 }}
                  onClick={handleFavoriteClick}
                  className={`relative p-2 sm:p-2.5 rounded-xl transition-colors duration-200 ${
                    isFavorite ? 'bg-rose-500 text-white shadow-xs' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                  title={isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                  aria-label="Favoris"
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
                    <Heart className={`w-4 h-4 sm:w-4.5 sm:h-4.5 ${isFavorite ? 'fill-current' : ''}`} />
                  </motion.div>

                  <AnimatePresence>
                    {isHeartBeating && (
                      <motion.span
                        initial={{ scale: 0.8, opacity: 0.9 }}
                        animate={{ scale: 2.1, opacity: 0 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.55, ease: 'easeOut' }}
                        className={`absolute inset-0 rounded-xl pointer-events-none ${isFavorite ? '' : ''}`}
                      />
                    )}
                  </AnimatePresence>
                </motion.button>

                <button
                  onClick={handleShare}
                  className="p-2 sm:p-2.5 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 transition"
                  title="Partager l'annonce"
                  aria-label="Partager"
                >
                  <Share2 className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
                </button>

                <button
                  onClick={handlePrint}
                  className="hidden sm:flex p-2 sm:p-2.5 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 transition items-center justify-center"
                  title="Télécharger la fiche PDF"
                  aria-label="PDF"
                >
                  <Printer className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
                </button>

                <button
                  onClick={() => onOpenQRCode(vehicle)}
                  className="p-2 sm:p-2.5 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 transition"
                  title="QR Code véhicule"
                  aria-label="QR Code"
                >
                  <QrCode className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
                </button>

                <button
                  onClick={onClose}
                  className="p-2 sm:p-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white transition ml-1"
                  title="Fermer"
                  aria-label="Fermer"
                >
                  <X className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
                </button>
              </div>
            </div>

            {/* Modal Scrollable Body */}
            <div ref={scrollContainerRef} className="flex-1 overflow-y-auto scroll-smooth max-w-full">
              <div className="p-3.5 sm:p-6 lg:p-7">
                <div className="lg:grid lg:grid-cols-12 lg:gap-7 lg:items-start">
                  {/* Colonne principale : galerie + contenu détaillé */}
                  <div className="lg:col-span-8 space-y-6">
                    {/* Top Section: Photo Gallery Showcase */}
                    <div className="space-y-3">
                      <div className="relative aspect-[16/10] sm:aspect-[21/9] bg-slate-900 rounded-2xl overflow-hidden group shadow-sm">
                        <img
                          src={images[activePhotoIndex] || images[0]}
                          alt={vehicle.title}
                          className="w-full h-full object-cover transition-transform duration-300"
                          referrerPolicy="no-referrer"
                        />

                        {images.length > 1 && (
                          <>
                            <button
                              onClick={() =>
                                setActivePhotoIndex((activePhotoIndex - 1 + images.length) % images.length)
                              }
                              className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-black/60 hover:bg-black text-white flex items-center justify-center backdrop-blur shadow-xs transition"
                              aria-label="Photo précédente"
                            >
                              <ChevronLeft className="w-5 h-5" />
                            </button>
                            <button
                              onClick={() => setActivePhotoIndex((activePhotoIndex + 1) % images.length)}
                              className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-black/60 hover:bg-black text-white flex items-center justify-center backdrop-blur shadow-xs transition"
                              aria-label="Photo suivante"
                            >
                              <ChevronRight className="w-5 h-5" />
                            </button>
                          </>
                        )}

                        <div className="absolute bottom-3 right-3 bg-black/70 text-white text-[11px] font-bold px-3 py-1 backdrop-blur">
                          Photo {activePhotoIndex + 1} / {images.length}
                        </div>
                      </div>

                      {/* Thumbnail Selector */}
                      {images.length > 1 && (
                        <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none snap-x">
                          {images.map((img, idx) => (
                            <button
                              key={idx}
                              onClick={() => setActivePhotoIndex(idx)}
                              className={`relative shrink-0 w-16 sm:w-20 h-12 sm:h-14 rounded-xl overflow-hidden transition snap-start ${
                                idx === activePhotoIndex ? 'shadow-xs' : 'opacity-60 hover:opacity-100'
                              }`}
                            >
                              <img
                                src={img}
                                alt=""
                                className="w-full h-full object-cover"
                                referrerPolicy="no-referrer"
                              />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Colonne de décision : prix + actions, collée en haut sur desktop */}
                  <aside className="lg:col-span-4 lg:sticky lg:top-0 mt-6 lg:mt-0 space-y-3">
                    {/* Pricing & Key Quick Action Panel */}
                    <div className="bg-slate-50 p-4 sm:p-5 rounded-2xl grid grid-cols-1 gap-5 items-start">
                      <div className="lg:col-span-6 space-y-2.5">
                        <div className="flex items-baseline gap-3 flex-wrap">
                          <span className="text-2xl sm:text-4xl font-black text-slate-950 tracking-tight">
                            {formatPrice(vehicle.price, currency)}
                          </span>
                          {vehicle.originalPrice && (
                            <span className="text-base sm:text-lg line-through text-slate-400 font-semibold">
                              {formatPrice(vehicle.originalPrice, currency)}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs font-semibold">
                          {vehicle.negotiable ? (
                            <span className="text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg">
                              Prix négociable
                            </span>
                          ) : (
                            <span className="text-slate-700 bg-slate-200/80 px-2.5 py-1 rounded-lg">Prix ferme</span>
                          )}

                          <span className="text-slate-600 flex items-center gap-1">
                            <TrendingDown className="w-3.5 h-3.5 text-slate-400" />
                            Estimé 4% sous la cote du marché
                          </span>
                        </div>
                      </div>

                      <div className="lg:col-span-6 flex flex-col gap-2">
                        {onOpenAIChat && (
                          <button
                            onClick={() => {
                              onClose();
                              onOpenAIChat(vehicle);
                            }}
                            className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs sm:text-sm py-3 px-4 rounded-xl shadow-xs flex items-center justify-center gap-2 transition active:scale-98"
                          >
                            <Bot className="w-4 h-4 text-slate-400" />
                            <span>Commander &amp; Négocier avec l'Assistant</span>
                          </button>
                        )}

                        {CHECKOUT_ENABLED && onOpenPayment4x && (
                          <button
                            onClick={() => onOpenPayment4x(vehicle)}
                            className="w-full bg-white hover:bg-slate-100 text-slate-900 font-bold text-xs sm:text-sm py-3 px-4 rounded-xl shadow-2xs flex items-center justify-center gap-2 transition active:scale-98"
                          >
                            <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                            <span>Payer en 4X Sans Frais</span>
                          </button>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <button
                            onClick={() => onStartChat(vehicle)}
                            className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs sm:text-sm py-3 px-4 rounded-xl shadow-xs flex items-center justify-center gap-2 transition active:scale-98"
                          >
                            <MessageSquare className="w-4 h-4" />
                            <span>Chatter en direct</span>
                          </button>

                          {vehicle.seller.phone && (
                            <a
                              href={`tel:${vehicle.seller.phone}`}
                              className="w-full bg-white hover:bg-slate-100 text-slate-900 font-bold text-xs sm:text-sm py-3 px-4 rounded-xl shadow-2xs flex items-center justify-center gap-2 transition"
                            >
                              <Phone className="w-4 h-4 text-slate-900" />
                              <span>Appeler le vendeur</span>
                            </a>
                          )}
                        </div>

                        <div className="bg-white rounded-xl p-3">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                            Mensualité estimée
                          </span>
                          <strong className="block text-lg font-black text-slate-950 mt-0.5">
                            {formatPrice(Math.round(monthlyPayment), currency)} / mois
                          </strong>
                          <span className="text-[10.5px] text-slate-500">
                            Apport {formatPrice(downPayment, currency)} · {loanMonths} mois · TAEG {interestRate} %
                          </span>
                        </div>

                        <button
                          onClick={handleDownloadPDF}
                          disabled={isGeneratingPDF}
                          className="w-full text-slate-900 font-bold text-xs flex items-center justify-center gap-2 transition disabled:opacity-50"
                        >
                          <Download className="w-3.5 h-3.5 text-slate-900" />
                          <span>
                            {isGeneratingPDF ? 'Génération du PDF...' : 'Télécharger la Fiche PDF Récapitulative'}
                          </span>
                        </button>

                        {onDeleteVehicle && (
                          <button
                            onClick={() => onDeleteVehicle(vehicle)}
                            className="w-full bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs py-2 px-3 rounded-xl flex items-center justify-center gap-1.5 transition"
                          >
                            <Trash2 className="w-3.5 h-3.5 text-slate-400" />
                            <span>Supprimer cette annonce</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </aside>

                  {/* Colonne principale : le reste du contenu détaillé */}
                  <div className="lg:col-span-8 space-y-6 mt-6 lg:mt-0">
                    {/* Fair Market Price Estimator Module */}
                    <VehiclePriceEstimatorCard
                      mode="detail"
                      make={vehicle.specs.brand}
                      model={vehicle.specs.model}
                      year={vehicle.specs.year}
                      mileage={vehicle.specs.mileage}
                      fuel={vehicle.specs.fuel}
                      transmission={vehicle.specs.transmission}
                      powerHP={vehicle.specs.powerHP}
                      category={vehicle.category}
                      currentPrice={vehicle.price}
                      excludeVehicleId={vehicle.id}
                      currency={currency}
                    />

                    {/* Technical Specs & Equipment Tabs */}
                    <div className="space-y-4">
                      <div className="flex space-x-4 rtl:space-x-reverse overflow-x-auto text-xs sm:text-sm font-bold scrollbar-none">
                        <button
                          onClick={() => setActiveTab('photos')}
                          className={`pb-3 whitespace-nowrap transition-colors ${
                            activeTab === 'photos' ? 'text-slate-950' : 'text-slate-500 hover:text-slate-900'
                          }`}
                        >
                          Fiche Technique &amp; Options
                        </button>
                        <button
                          onClick={() => setActiveTab('financing')}
                          className={`pb-3 whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                            activeTab === 'financing' ? 'text-slate-950' : 'text-slate-500 hover:text-slate-900'
                          }`}
                        >
                          <Calculator className="w-4 h-4" />
                          Calculateur de Financement
                        </button>
                        <button
                          onClick={() => setActiveTab('docs')}
                          className={`pb-3 whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                            activeTab === 'docs' ? 'text-slate-950' : 'text-slate-500 hover:text-slate-900'
                          }`}
                        >
                          <FileText className="w-4 h-4" />
                          Documents Officiels ({vehicle.documents.length})
                        </button>
                        <button
                          onClick={() => setActiveTab('history')}
                          className={`pb-3 whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                            activeTab === 'history' ? 'text-slate-950' : 'text-slate-500 hover:text-slate-900'
                          }`}
                        >
                          <Activity className="w-4 h-4 text-slate-400" />
                          Historique &amp; Cote Prix
                        </button>
                      </div>

                      {/* Tab: Fiche Technique */}
                      {activeTab === 'photos' && (
                        <div className="space-y-6">
                          {/* Certifications & Badges Section */}
                          {(vehicle.isVerified ||
                            vehicle.isExpertInspected ||
                            (vehicle.certificationBadges && vehicle.certificationBadges.length > 0)) && (
                            <div className="bg-slate-50 p-4 sm:p-5 rounded-2xl space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
                                <div className="flex items-center gap-2">
                                  <ShieldCheck className="w-5 h-5 text-slate-400" />
                                  <h3 className="font-bold text-sm sm:text-base text-slate-900">
                                    Garanties &amp; Certifications du Véhicule
                                  </h3>
                                </div>
                                {vehicle.expertInspectionDate && (
                                  <span className="text-[11px] text-slate-600 bg-white px-2.5 py-1 rounded-md flex items-center gap-1">
                                    <Calendar className="w-3 h-3 text-slate-500" />
                                    Rapport d'expertise du {vehicle.expertInspectionDate}
                                  </span>
                                )}
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 pt-1">
                                {vehicle.isVerified && (
                                  <div className="flex items-start gap-2.5 bg-white p-3 rounded-xl shadow-2xs">
                                    <ShieldCheck className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                                    <div>
                                      <div className="text-xs font-bold text-slate-900">
                                        Vendeur &amp; Annonce Vérifiés
                                      </div>
                                      <p className="text-[11px] text-slate-600 mt-0.5">
                                        Identité vérifiée et documents administratifs contrôlés.
                                      </p>
                                    </div>
                                  </div>
                                )}

                                {(vehicle.isExpertInspected ||
                                  vehicle.certificationBadges?.includes('Expert inspecté')) && (
                                  <div className="flex items-start gap-2.5 bg-white p-3 rounded-xl shadow-2xs">
                                    <Award className="w-5 h-5 text-slate-900 shrink-0 mt-0.5" />
                                    <div>
                                      <div className="text-xs font-bold text-slate-900">Expert Inspecté</div>
                                      <p className="text-[11px] text-slate-600 mt-0.5">
                                        Véhicule soumis à 110 points de contrôle qualité.
                                      </p>
                                    </div>
                                  </div>
                                )}

                                {vehicle.certificationBadges
                                  ?.filter((b) => b !== 'Vérifié' && b !== 'Expert inspecté')
                                  .map((badge, idx) => (
                                    <div
                                      key={idx}
                                      className="flex items-start gap-2.5 bg-white p-3 rounded-xl shadow-2xs"
                                    >
                                      <CheckCircle2 className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                                      <div>
                                        <div className="text-xs font-bold text-slate-900">{badge}</div>
                                        <p className="text-[11px] text-slate-600 mt-0.5">
                                          Certification certifiée conforme par l'expert.
                                        </p>
                                      </div>
                                    </div>
                                  ))}
                              </div>
                            </div>
                          )}

                          {/* Tech Specs Grid */}
                          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3 text-xs">
                            <div className="bg-slate-50 p-3 sm:p-3.5 rounded-xl">
                              <span className="text-slate-500 font-medium uppercase block text-[10px]">Année</span>
                              <span className="font-bold text-slate-950 text-sm mt-0.5 block">
                                {vehicle.specs.year}
                              </span>
                            </div>
                            <div className="bg-slate-50 p-3 sm:p-3.5 rounded-xl">
                              <span className="text-slate-500 font-medium uppercase block text-[10px]">
                                Kilométrage
                              </span>
                              <span className="font-bold text-slate-950 text-sm mt-0.5 block">
                                {formatMileage(vehicle.specs.mileage, language)}
                              </span>
                            </div>
                            <div className="bg-slate-50 p-3 sm:p-3.5 rounded-xl">
                              <span className="text-slate-500 font-medium uppercase block text-[10px]">Puissance</span>
                              <span className="font-bold text-slate-950 text-sm mt-0.5 block">
                                {vehicle.specs.powerHP} ch
                              </span>
                            </div>
                            <div className="bg-slate-50 p-3 sm:p-3.5 rounded-xl">
                              <span className="text-slate-500 font-medium uppercase block text-[10px]">Carburant</span>
                              <span
                                translate="no"
                                className="notranslate font-bold text-slate-950 text-sm mt-0.5 block"
                              >
                                {localizeFuel(vehicle.specs.fuel, language)}
                              </span>
                            </div>
                            <div className="bg-slate-50 p-3 sm:p-3.5 rounded-xl">
                              <span className="text-slate-500 font-medium uppercase block text-[10px]">Boîte</span>
                              <span
                                translate="no"
                                className="notranslate font-bold text-slate-950 text-sm mt-0.5 block"
                              >
                                {localizeTransmission(vehicle.specs.transmission, language)}
                              </span>
                            </div>
                            <div className="bg-slate-50 p-3 sm:p-3.5 rounded-xl">
                              <span className="text-slate-500 font-medium uppercase block text-[10px]">Couleur</span>
                              <span className="font-bold text-slate-950 text-sm mt-0.5 block">
                                {vehicle.specs.color}
                              </span>
                            </div>
                            <div className="bg-slate-50 p-3 sm:p-3.5 rounded-xl">
                              <span className="text-slate-500 font-medium uppercase block text-[10px]">Code VIN</span>
                              <span className="font-bold text-slate-950 text-sm font-mono mt-0.5 block">
                                {vehicle.specs.vin || 'Masqué'}
                              </span>
                            </div>
                            <div className="bg-slate-50 p-3 sm:p-3.5 rounded-xl">
                              <span className="text-slate-500 font-medium uppercase block text-[10px]">Garantie</span>
                              <span className="font-bold text-slate-950 text-sm mt-0.5 block">
                                {vehicle.specs.warrantyMonths ? `${vehicle.specs.warrantyMonths} mois` : 'Sans garantie'}
                              </span>
                            </div>
                            {vehicle.specs.firstRegistrationDate && (
                              <div className="bg-slate-50 p-3 sm:p-3.5 rounded-xl">
                                <span className="text-slate-500 font-medium uppercase block text-[10px]">Mise en circulation</span>
                                <span className="font-bold text-slate-950 text-sm mt-0.5 block">
                                  {vehicle.specs.firstRegistrationDate}
                                </span>
                              </div>
                            )}
                            {vehicle.specs.engineSize && (
                              <div className="bg-slate-50 p-3 sm:p-3.5 rounded-xl">
                                <span className="text-slate-500 font-medium uppercase block text-[10px]">Cylindrée</span>
                                <span className="font-bold text-slate-950 text-sm mt-0.5 block">
                                  {vehicle.specs.engineSize}
                                </span>
                              </div>
                            )}
                            <div className="bg-slate-50 p-3 sm:p-3.5 rounded-xl">
                              <span className="text-slate-500 font-medium uppercase block text-[10px]">Portes</span>
                              <span className="font-bold text-slate-950 text-sm mt-0.5 block">
                                {vehicle.specs.doors}
                              </span>
                            </div>
                            <div className="bg-slate-50 p-3 sm:p-3.5 rounded-xl">
                              <span className="text-slate-500 font-medium uppercase block text-[10px]">Places</span>
                              <span className="font-bold text-slate-950 text-sm mt-0.5 block">
                                {vehicle.specs.seats}
                              </span>
                            </div>
                            {vehicle.specs.co2Emissions !== undefined && (
                              <div className="bg-slate-50 p-3 sm:p-3.5 rounded-xl">
                                <span className="text-slate-500 font-medium uppercase block text-[10px]">CO₂</span>
                                <span className="font-bold text-slate-950 text-sm mt-0.5 block">
                                  {vehicle.specs.co2Emissions} g/km
                                </span>
                              </div>
                            )}
                            {vehicle.specs.fuelConsumption && (
                              <div className="bg-slate-50 p-3 sm:p-3.5 rounded-xl">
                                <span className="text-slate-500 font-medium uppercase block text-[10px]">Consommation</span>
                                <span className="font-bold text-slate-950 text-sm mt-0.5 block">
                                  {vehicle.specs.fuelConsumption}
                                </span>
                              </div>
                            )}
                            {vehicle.specs.previousOwners !== undefined && (
                              <div className="bg-slate-50 p-3 sm:p-3.5 rounded-xl">
                                <span className="text-slate-500 font-medium uppercase block text-[10px]">Propriétaires</span>
                                <span className="font-bold text-slate-950 text-sm mt-0.5 block">
                                  {vehicle.specs.previousOwners}
                                </span>
                              </div>
                            )}
                          </div>

                          {/* Description */}
                          <div className="space-y-2">
                            <h3 className="font-bold text-slate-950 text-sm sm:text-base">Description de l'annonce</h3>
                            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line bg-slate-50 p-4 rounded-xl">
                              {vehicle.description}
                            </p>
                          </div>

                          {/* Equipment & Features List */}
                          <div className="space-y-2">
                            <h3 className="font-bold text-slate-950 text-sm sm:text-base">
                              Équipements &amp; Options phares
                            </h3>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {vehicle.features.map((feat, i) => (
                                <div
                                  key={i}
                                  className="flex items-center gap-2 text-xs font-medium text-slate-800 bg-slate-50 p-2.5 rounded-xl"
                                >
                                  <CheckCircle className="w-4 h-4 text-slate-400 shrink-0" />
                                  <span>{feat}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Tab: Calculator & 4x Payment */}
                      {activeTab === 'financing' && (
                        <div className="space-y-6">
                          {/* Option 1: 4X Sans Frais */}
                          <div className="bg-slate-50 p-5 sm:p-6 rounded-2xl sm:rounded-3xl space-y-4">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4">
                              <div className="space-y-1">
                                <div className="inline-flex items-center gap-1.5 bg-emerald-50 text-emerald-700 text-[10px] font-bold px-2.5 py-0.5 rounded-md uppercase">
                                  <Zap className="w-3 h-3 text-slate-400" />
                                  Offre Spéciale Plateforme
                                </div>
                                <h3 className="text-base sm:text-lg font-bold text-slate-950">
                                  Paiement en 4 Fois Sans Frais par Virement
                                </h3>
                                <p className="text-xs text-slate-600">
                                  Divisez le montant total en 4 mensualités égales de 25%. La première est due
                                  immédiatement pour valider la réservation.
                                </p>
                              </div>

                              {CHECKOUT_ENABLED && onOpenPayment4x && (
                                <button
                                  onClick={() => onOpenPayment4x(vehicle)}
                                  className="bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs px-5 py-3 rounded-xl shadow-xs transition shrink-0 flex items-center justify-center gap-2"
                                >
                                  <span>Réserver en 4X</span>
                                  <ArrowRight className="w-4 h-4" />
                                </button>
                              )}
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                              <div className="bg-white p-3.5 rounded-xl shadow-2xs">
                                <span className="text-[10px] text-slate-500 uppercase font-bold block">
                                  1ère Tranche (25%)
                                </span>
                                <strong className="text-sm font-black text-slate-900 block mt-0.5">
                                  {formatPrice(Math.round(vehicle.price / 4), currency)}
                                </strong>
                                <span className="text-[9px] text-slate-500">À la commande</span>
                              </div>

                              <div className="bg-white p-3.5 rounded-xl shadow-2xs">
                                <span className="text-[10px] text-slate-500 uppercase font-bold block">
                                  2ème Tranche
                                </span>
                                <strong className="text-sm font-black text-slate-900 block mt-0.5">
                                  {formatPrice(Math.round(vehicle.price / 4), currency)}
                                </strong>
                                <span className="text-[9px] text-slate-500">À 30 jours</span>
                              </div>

                              <div className="bg-white p-3.5 rounded-xl shadow-2xs">
                                <span className="text-[10px] text-slate-500 uppercase font-bold block">
                                  3ème Tranche
                                </span>
                                <strong className="text-sm font-black text-slate-900 block mt-0.5">
                                  {formatPrice(Math.round(vehicle.price / 4), currency)}
                                </strong>
                                <span className="text-[9px] text-slate-500">À 60 jours</span>
                              </div>

                              <div className="bg-white p-3.5 rounded-xl shadow-2xs">
                                <span className="text-[10px] text-slate-500 uppercase font-bold block">
                                  4ème Tranche
                                </span>
                                <strong className="text-sm font-black text-slate-900 block mt-0.5">
                                  {formatPrice(vehicle.price - Math.round(vehicle.price / 4) * 3, currency)}
                                </strong>
                                <span className="text-[9px] text-slate-500">À 90 jours</span>
                              </div>
                            </div>
                          </div>

                          {/* Option 2: Loan Simulator */}
                          <div className="bg-slate-50 p-5 sm:p-6 rounded-2xl sm:rounded-3xl space-y-5">
                            <div>
                              <h3 className="text-base font-bold text-slate-950 flex items-center gap-2">
                                <Calculator className="w-5 h-5 text-slate-900" />
                                Simulateur de Crédit Auto Classique
                              </h3>
                              <p className="text-xs text-slate-600 mt-0.5">
                                Ajustez votre apport et la durée pour estimer votre mensualité personnalisée.
                              </p>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
                              <div className="space-y-4 md:col-span-2">
                                <div>
                                  <div className="flex justify-between text-xs font-bold text-slate-700 mb-1">
                                    <span>Apport personnel (€)</span>
                                    <span>{formatPrice(downPayment, currency)}</span>
                                  </div>
                                  <input
                                    type="range"
                                    min="0"
                                    max={vehicle.price}
                                    step="1000"
                                    value={downPayment}
                                    onChange={(e) => setDownPayment(Number(e.target.value))}
                                    className="w-full accent-slate-900"
                                  />
                                </div>

                                <div>
                                  <div className="flex justify-between text-xs font-bold text-slate-700 mb-1">
                                    <span>Durée du remboursement</span>
                                    <span>
                                      {loanMonths} mois ({loanMonths / 12} ans)
                                    </span>
                                  </div>
                                  <input
                                    type="range"
                                    min="12"
                                    max="84"
                                    step="12"
                                    value={loanMonths}
                                    onChange={(e) => setLoanMonths(Number(e.target.value))}
                                    className="w-full accent-slate-900"
                                  />
                                </div>

                                <div>
                                  <div className="flex justify-between text-xs font-bold text-slate-700 mb-1">
                                    <span>Taux d'intérêt annuel (TAEG)</span>
                                    <span>{interestRate} %</span>
                                  </div>
                                  <input
                                    type="range"
                                    min="1.9"
                                    max="9.9"
                                    step="0.1"
                                    value={interestRate}
                                    onChange={(e) => setInterestRate(Number(e.target.value))}
                                    className="w-full accent-slate-900"
                                  />
                                </div>
                              </div>

                              <div className="bg-slate-900 text-white p-5 sm:p-6 rounded-2xl text-center space-y-1.5 shadow-xs">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                  Mensualité estimée
                                </span>
                                <div className="text-2xl sm:text-3xl font-black">
                                  {formatPrice(Math.round(monthlyPayment), currency)} / mois
                                </div>
                                <p className="text-[11px] text-slate-400">
                                  Montant emprunté : {formatPrice(vehicle.price - downPayment, currency)}
                                </p>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Tab: Docs */}
                      {activeTab === 'docs' && (
                        <div className="space-y-4">
                          {/* Official PDF Summary Card */}
                          <div className="bg-slate-50 p-4 sm:p-5 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                            <div className="flex items-center gap-3">
                              <div className="p-3 bg-white text-slate-900 rounded-xl shrink-0">
                                <FileText className="w-6 h-6" />
                              </div>
                              <div className="space-y-0.5">
                                <div className="inline-flex items-center gap-1 text-[10px] font-bold uppercase text-slate-800 bg-slate-200 px-2 py-0.5 rounded">
                                  <CheckCircle className="w-3 h-3 text-slate-400" />
                                  Document Officiel Généré
                                </div>
                                <h4 className="font-bold text-sm sm:text-base text-slate-900">
                                  Fiche Technique &amp; Récapitulatif PDF
                                </h4>
                                <p className="text-xs text-slate-600 max-w-lg">
                                  Téléchargez le document PDF A4 imprimable avec photos, caractéristiques techniques et
                                  garanties.
                                </p>
                              </div>
                            </div>

                            <button
                              onClick={handleDownloadPDF}
                              disabled={isGeneratingPDF}
                              className="bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs px-5 py-3 rounded-xl shadow-xs transition shrink-0 flex items-center justify-center gap-2 disabled:opacity-50"
                            >
                              <Download className="w-4 h-4" />
                              <span>{isGeneratingPDF ? 'Génération...' : 'Télécharger PDF'}</span>
                            </button>
                          </div>

                          {vehicle.documents.map((doc, idx) => (
                            <div
                              key={idx}
                              className="flex items-center justify-between bg-slate-50 p-3.5 sm:p-4 rounded-xl"
                            >
                              <div className="flex items-center gap-3">
                                <FileText className="w-5 h-5 text-slate-900" />
                                <div>
                                  <h4 className="font-bold text-xs sm:text-sm text-slate-900">{doc.title}</h4>
                                  <span className="text-[11px] text-emerald-700 font-semibold flex items-center gap-1">
                                    <CheckCircle className="w-3 h-3 text-slate-400" /> Document contrôlé et validé
                                  </span>
                                </div>
                              </div>
                              {doc.url && doc.url !== '#' ? (
                                <a
                                  href={doc.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className=" text-slate-900 font-bold text-xs shadow-2xs transition flex items-center gap-1.5"
                                >
                                  <Download className="w-3.5 h-3.5 text-slate-900" />
                                  <span>Ouvrir</span>
                                </a>
                              ) : (
                                <button
                                  onClick={handleDownloadPDF}
                                  className=" text-slate-900 font-bold text-xs shadow-2xs transition flex items-center gap-1.5"
                                >
                                  <Download className="w-3.5 h-3.5 text-slate-900" />
                                  <span>Télécharger</span>
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Tab: Vehicle History Tracker */}
                      {activeTab === 'history' && (
                        <VehicleHistoryTracker
                          vehicleId={vehicle.id}
                          vehicleTitle={vehicle.title}
                          currentPrice={vehicle.price}
                          currency={currency}
                          isAdmin={isAdmin}
                        />
                      )}
                    </div>

                    {/* Seller Profile Card & Location Map */}
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-5 pt-4">
                      <div className="md:col-span-6 bg-slate-50 p-4 sm:p-5 rounded-2xl space-y-3">
                        <h3 className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                          Profil du Vendeur
                        </h3>

                        <div className="flex items-center gap-3.5">
                          <img
                            src={vehicle.seller.avatar}
                            alt={vehicle.seller.name}
                            className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl object-cover ring-1 ring-slate-300"
                            referrerPolicy="no-referrer"
                          />
                          <div>
                            <div className="flex items-center gap-1.5">
                              <h4 className="font-bold text-slate-950 text-sm sm:text-base">{vehicle.seller.name}</h4>
                              {vehicle.seller.verified && <ShieldCheck className="w-4 h-4 text-slate-400" />}
                            </div>
                            <p className="text-xs text-slate-500">
                              Membre depuis {vehicle.seller.memberSince} • Répond en ~
                              {vehicle.seller.responseTimeMinutes} min
                            </p>
                            <div className="flex items-center gap-1 text-amber-600 font-bold text-xs mt-1">
                              <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                              <span>
                                {vehicle.seller.rating} ({vehicle.seller.reviewCount} avis vérifiés)
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="md:col-span-6 bg-slate-50 p-4 sm:p-5 rounded-2xl space-y-3">
                        <h3 className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center justify-between">
                          <span>Localisation du Véhicule</span>
                          <span className="text-slate-900 font-bold flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-slate-900" /> {vehicle.location.city}
                            {vehicle.location.zipCode ? ` (${vehicle.location.zipCode})` : ''}
                          </span>
                        </h3>

                        <div className="relative aspect-[16/8] bg-slate-200 rounded-xl overflow-hidden flex items-center justify-center text-slate-700 text-xs font-bold">
                          <div
                            className="absolute inset-0 bg-cover bg-center filter brightness-90"
                            style={{
                              backgroundImage: `url('https://images.unsplash.com/photo-1526778548025-fa2f459cd5c1?auto=format&fit=crop&w=600&q=80')`,
                            }}
                          ></div>
                          <div className="relative z-10 text-slate-600 backdrop-blur shadow flex items-center gap-1.5 text-xs font-medium">
                            <MapPin className="w-3.5 h-3.5 text-slate-400" />
                            <span>
                              {vehicle.location.city}, {vehicle.location.region}
                              {vehicle.location.zipCode ? ` (${vehicle.location.zipCode})` : ''}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Similar Vehicles Suggestions */}
                    {similarVehicles && similarVehicles.length > 0 && (
                      <div className="pt-5 space-y-3.5">
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm sm:text-base font-bold text-slate-950 flex items-center gap-2">
                            <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                            Véhicules similaires suggérés
                          </h3>
                          <span className="text-xs text-slate-500 hidden sm:inline">
                            Modèles équivalents sélectionnés
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                          {similarVehicles.map((simVeh) => (
                            <div
                              key={simVeh.id}
                              onClick={() => handleSelectSimilar(simVeh)}
                              className="group bg-white rounded-2xl p-3 hover:shadow-sm transition cursor-pointer flex flex-col justify-between space-y-2.5 shadow-2xs"
                            >
                              <div className="aspect-[16/10] bg-slate-900 rounded-xl overflow-hidden relative">
                                <img
                                  src={
                                    simVeh.images?.[0] ||
                                    'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=600&q=80'
                                  }
                                  alt={simVeh.title}
                                  className="w-full h-full object-cover group-hover:scale-103 transition duration-300"
                                  referrerPolicy="no-referrer"
                                />
                                <div
                                  translate="no"
                                  className="notranslate absolute top-2 right-2 bg-black/70 text-white text-[10px] font-bold px-2 py-0.5 rounded backdrop-blur"
                                >
                                  {localizeCategory(simVeh.category, language)}
                                </div>
                              </div>

                              <div className="space-y-1">
                                <h4 className="font-bold text-xs sm:text-sm text-slate-900 line-clamp-1 group-hover:text-emerald-600 transition">
                                  {simVeh.title}
                                </h4>
                                <div className="flex items-center justify-between pt-1">
                                  <span className="text-sm font-bold text-slate-950">
                                    {formatPrice(simVeh.price, currency)}
                                  </span>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleSelectSimilar(simVeh);
                                    }}
                                    className="bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] px-3 py-1.5 rounded-lg flex items-center gap-1 shadow-xs transition"
                                  >
                                    <Eye className="w-3 h-3" />
                                    <span>Détails</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Report Listing Trigger */}
                    <div className="pt-2 pb-1 text-center">
                      <button
                        onClick={() => onOpenReport(vehicle)}
                        className="text-xs text-slate-500 hover:text-rose-600 font-medium transition inline-flex items-center gap-1"
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Signaler cette annonce ou contenu suspect
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Barre d'action mobile : le prix et le contact restent visibles */}
            <div className="lg:hidden shrink-0 bg-white/95 backdrop-blur px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">Prix</span>
                <span className="block text-base font-black text-slate-950 truncate">
                  {formatPrice(vehicle.price, currency)}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {vehicle.seller.phone && (
                  <a
                    href={`tel:${vehicle.seller.phone}`}
                    aria-label="Appeler le vendeur"
                    className="p-2.5 rounded-xl text-slate-800 hover:bg-slate-50 transition"
                  >
                    <Phone className="w-4 h-4" />
                  </a>
                )}
                <button
                  onClick={() => onStartChat(vehicle)}
                  className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold px-4 py-2.5 rounded-xl flex items-center gap-1.5 transition active:scale-95"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  Contacter
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
