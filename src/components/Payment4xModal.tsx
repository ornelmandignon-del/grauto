import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  CreditCard,
  Building2,
  CheckCircle2,
  Copy,
  Check,
  ShieldCheck,
  ArrowRight,
  User,
  Mail,
  Phone,
  MapPin,
  Upload,
  FileCheck,
} from 'lucide-react';
import { Vehicle, Currency, Language } from '../types';
import { formatPrice, localizeCondition } from '../utils/formatters';
import { calculate4xSchedule, getAdminBankDetails, save4xOrder, Order4x, BankDetails } from '../utils/payment4x';
import { fetchActiveUser4x, pushActiveUser4x } from '../services/clientState';
import { CHECKOUT_DISABLED_MESSAGE, CHECKOUT_DISABLED_TITLE, CHECKOUT_ENABLED } from '../config/features';
import { ModalActions } from './ModalActions';
// Payment4xModal.types (définition inline, les imports externes lisent cette interface)
export interface Payment4xModalProps {
  vehicle: Vehicle | null;
  currency: Currency;
  language?: Language;
  isOpen: boolean;
  onClose: () => void;
  onOrderCreated?: (order: Order4x) => void;
}

// wrapper nommé pour le lazy import
export const Payment4xModal: React.FC<Payment4xModalProps> = (props) => (
  <Payment4xModalImpl {...props} />
)

const Payment4xModalImpl: React.FC<Payment4xModalProps> = ({
  vehicle,
  currency,
  language = 'fr',
  isOpen,
  onClose,
  onOrderCreated,
}) => {
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [step, setStep] = useState<'details' | 'register' | 'form' | 'success'>('details');

  // Terms agreement state
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  // Success message for user registration
  const [regSuccessMsg, setRegSuccessMsg] = useState<string | null>(null);

  // User Registration State (if not logged in)
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regAddress, setRegAddress] = useState('');
  const [regPassword, setRegPassword] = useState('');

  // Buyer Form state
  const [buyerName, setBuyerName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [buyerAddress, setBuyerAddress] = useState('');

  // Document upload simulation state
  const [idCardName, setIdCardName] = useState<string>('');
  const [idCardUploading, setIdCardUploading] = useState(false);
  const [idCardProgress, setIdCardProgress] = useState(0);

  const [addressName, setAddressName] = useState<string>('');
  const [addressUploading, setAddressUploading] = useState(false);
  const [addressProgress, setAddressProgress] = useState(0);

  const [ribName, setRibName] = useState<string>('');
  const [ribUploading, setRibUploading] = useState(false);
  const [ribProgress, setRibProgress] = useState(0);

  const [incomeName, setIncomeName] = useState<string>('');
  const [incomeUploading, setIncomeUploading] = useState(false);
  const [incomeProgress, setIncomeProgress] = useState(0);

  // Created order ref
  const [createdOrder, setCreatedOrder] = useState<Order4x | null>(null);

  // Check if active user already exists on mount/open (cache local + serveur)
  useEffect(() => {
    // Parcours 4x désactivé : aucune donnée d'inscription n'est lue ni envoyée.
    if (!isOpen || !CHECKOUT_ENABLED) return;
    let cancelled = false;
    const applyUser = (user: { name?: string; email?: string; phone?: string; address?: string }) => {
      setBuyerName(user.name || '');
      setBuyerEmail(user.email || '');
      setBuyerPhone(user.phone || '');
      setBuyerAddress(user.address || '');
    };
    const storedUser = localStorage.getItem('grautomobile_active_user');
    if (storedUser) {
      try {
        applyUser(JSON.parse(storedUser));
      } catch (e) {
        console.error('Error parsing active user', e);
      }
    }
    fetchActiveUser4x()
      .then((remote) => {
        if (cancelled || !remote) return;
        const userObj = {
          name: remote.name || '',
          email: remote.email || '',
          phone: remote.phone || '',
          address: remote.address || '',
        };
        try {
          localStorage.setItem('grautomobile_active_user', JSON.stringify(userObj));
        } catch {}
        applyUser(userObj);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  if (!vehicle) return null;

  // Phase 0 : le tunnel d'achat est désactivé (aucun encaissement, aucun document).
  if (!CHECKOUT_ENABLED) {
    if (!isOpen) return null;
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
        <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
          <div className="flex items-start justify-between gap-4">
            <h3 className="text-base font-bold text-slate-900">{CHECKOUT_DISABLED_TITLE}</h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">{CHECKOUT_DISABLED_MESSAGE}</p>
        </div>
      </div>
    );
  }

  // The schedule now includes the delivery fee mathematically
  const schedule = calculate4xSchedule(vehicle.price);
  const bankDetails: BankDetails = getAdminBankDetails();

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(label);
    setTimeout(() => setCopiedField(null), 2500);
  };

  // Determine dynamic proof of income label based on vehicle price
  const getIncomeDocumentLabel = () => {
    if (vehicle.price >= 30000) {
      return "3 derniers bulletins de salaire + Avis d'imposition";
    } else if (vehicle.price >= 15000) {
      return '3 derniers bulletins de salaire obligatoire';
    } else {
      return "Dernier bulletin de salaire ou justificatif d'activité";
    }
  };

  // Simulated upload process
  const simulateFileUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    setName: (name: string) => void,
    setUploading: (u: boolean) => void,
    setProgress: (p: number) => void,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setProgress(0);

    let currentProgress = 0;
    const interval = setInterval(() => {
      currentProgress += 25;
      if (currentProgress >= 100) {
        clearInterval(interval);
        setProgress(100);
        setUploading(false);
        setName(file.name);
      } else {
        setProgress(currentProgress);
      }
    }, 150);
  };

  // Validate terms and direct user to account registration or form
  const handleConfirmSchedule = () => {
    if (!acceptedTerms) {
      alert('Veuillez accepter les conditions de règlement en 4x pour continuer.');
      return;
    }

    const storedUser = localStorage.getItem('grautomobile_active_user');
    if (storedUser) {
      setStep('form');
    } else {
      setStep('register');
    }
  };

  // Handle Account Registration
  const handleRegisterAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!regName || !regEmail || !regPhone || !regAddress || !regPassword) {
      alert("Veuillez remplir tous les champs d'inscription.");
      return;
    }

    const userObj = {
      name: regName,
      email: regEmail,
      phone: regPhone,
      address: regAddress,
    };

    localStorage.setItem('grautomobile_active_user', JSON.stringify(userObj));
    void pushActiveUser4x(userObj).catch(() => {});

    // Autofill form inputs
    setBuyerName(regName);
    setBuyerEmail(regEmail);
    setBuyerPhone(regPhone);
    setBuyerAddress(regAddress);

    setRegSuccessMsg('Votre compte GRAUTOMOBILE a été créé avec succès ! Redirection vers la commande...');
    setTimeout(() => {
      setRegSuccessMsg(null);
      setStep('form');
    }, 2500);
  };

  // Submit Final 4x Order
  const handleConfirmOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!buyerName || !buyerEmail || !buyerPhone || !buyerAddress) {
      alert('Veuillez renseigner toutes vos coordonnées.');
      return;
    }

    if (!idCardName || !addressName || !ribName || !incomeName) {
      alert("Veuillez télécharger l'ensemble des 4 justificatifs requis pour valider votre dossier.");
      return;
    }

    const randomRefNum = Math.floor(1000 + Math.random() * 9000);
    const referenceCode = `VIR-4X-${new Date().getFullYear()}-${randomRefNum}`;
    const orderId = `ORD-4X-${Date.now()}`;

    const newOrder: Order4x = {
      id: orderId,
      referenceCode,
      vehicleId: vehicle.id,
      vehicleTitle: vehicle.title,
      vehicleImage:
        vehicle.images?.[0] ||
        'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=1200&q=80',
      totalPriceEUR: vehicle.price,
      depositAmountEUR: schedule.deposit30PercentEUR, // Represents Tranche 1 (25% + 600€ Delivery)
      buyerName,
      buyerEmail,
      buyerPhone,
      buyerAddress,
      status: 'pending_deposit',
      createdAt: new Date().toISOString(),
      bankDetails,
      tranches: schedule.tranches,

      // Uploaded documents
      identityCardUrl: idCardName,
      proofOfAddressUrl: addressName,
      ribUrl: ribName,
      proofOfIncomeUrl: incomeName,
      isDocumentsValidated: false,
      isContractGenerated: false,
      isContractSent: false,
    };

    save4xOrder(newOrder);
    setCreatedOrder(newOrder);
    if (onOrderCreated) {
      onOrderCreated(newOrder);
    }
    setStep('success');
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="payment-4x-modal"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 15 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl overflow-hidden relative my-auto max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-slate-900 p-4 sm:p-5 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center">
                  <CreditCard className="w-5 h-5 text-slate-400" />
                </div>
                <div>
                  <h2 className="font-bold text-sm sm:text-base leading-tight text-white">
                    Réglez votre véhicule en 4 mensualités
                  </h2>
                  <p className="text-xs text-slate-300 font-medium">
                    Option 4X sans frais - Expédition et livraison incluses
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition text-white"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Content area - scrollable */}
            <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1">
              {/* Vehicle info card */}
              <div className="flex items-center gap-3 bg-slate-50 p-3.5 rounded-2xl">
                <img
                  src={vehicle.images?.[0]}
                  alt={vehicle.title}
                  className="w-16 h-12 object-cover rounded-xl shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <span
                    translate="no"
                    className="notranslate text-[10px] bg-slate-100 text-slate-900 font-black px-2 py-0.5 rounded uppercase"
                  >
                    {localizeCondition(vehicle.condition, language)}
                  </span>
                  <h4 className="text-xs sm:text-sm font-black text-slate-900 truncate mt-1">{vehicle.title}</h4>
                  <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-500 font-bold">
                    <span>{vehicle.specs.year}</span>
                    <span>•</span>
                    <span>{vehicle.specs.mileage.toLocaleString()} km</span>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <span className="text-[10px] font-bold text-slate-400 block uppercase">Prix du véhicule</span>
                  <span className="text-sm sm:text-base font-black text-slate-900">
                    {formatPrice(vehicle.price, currency)}
                  </span>
                </div>
              </div>

              {/* STEP 1: Details and Terms Acceptance */}
              {step === 'details' && (
                <>
                  {/* 4 Tranches Visual Schedule */}
                  <div className="space-y-3">
                    <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider flex items-center justify-between">
                      <span>Échéancier de remboursement détaillé (Livraison incluse)</span>
                      <span className="text-emerald-600 text-[11px] font-black">Livraison Auto : Incluse</span>
                    </h4>

                    <div className="space-y-2">
                      {schedule.tranches.map((t) => (
                        <div
                          key={t.number}
                          className={`p-3.5 rounded-2xl transition flex items-center justify-between gap-3 ${
                            t.isMandatoryDeposit ? 'bg-emerald-500/10' : 'bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <div
                              className={`w-9 h-9 rounded-xl flex items-center justify-center font-black text-xs shrink-0 ${
                                t.isMandatoryDeposit
                                  ? 'bg-emerald-600 text-white shadow-sm'
                                  : 'bg-slate-200 text-slate-800'
                              }`}
                            >
                              T{t.number}
                            </div>

                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-extrabold text-xs text-slate-900">
                                  {t.isMandatoryDeposit
                                    ? 'Tranche 1 : 1ère mensualité (25%) + Livraison'
                                    : `Tranche ${t.number} : Échéance mensuelle (${t.percentageLabel})`}
                                </span>
                                {t.isMandatoryDeposit && (
                                  <span className="text-emerald-600 text-[9px] font-black uppercase">
                                    Réservation + Livraison
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] text-slate-500 block font-medium mt-0.5">
                                {t.isMandatoryDeposit
                                  ? 'Comprend la 1ère mensualité et les frais de livraison (600 €) pour expédition immédiate.'
                                  : `Échéance : ${t.dueDate}`}
                              </span>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <span
                              className={`text-sm sm:text-base font-black ${t.isMandatoryDeposit ? 'text-emerald-600' : 'text-slate-900'}`}
                            >
                              {formatPrice(t.amountEUR, currency)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Conditions de règlement */}
                  <div className="bg-slate-50 p-4 rounded-2xl space-y-3">
                    <h5 className="font-extrabold text-xs text-slate-900 flex items-center gap-1.5 uppercase tracking-wider">
                      <ShieldCheck className="w-4 h-4 text-slate-400" />
                      Conditions de l'accord de paiement 4X
                    </h5>
                    <ul className="text-xs text-slate-600 space-y-2 list-disc pl-4 leading-relaxed">
                      <li>
                        Le paiement de la 1ère tranche (25% du véhicule + 600 € de frais de transport) fait preuve de{' '}
                        <strong>réservation définitive et déclenche l'expédition automatique</strong> du véhicule à
                        votre adresse.
                      </li>
                      <li>
                        Vous vous engagez à fournir des pièces justificatives complètes et véridiques pour valider votre
                        dossier de financement.
                      </li>
                      <li>
                        Les 3 mensualités restantes de{' '}
                        <strong>{formatPrice(schedule.monthlyTrancheEUR, currency)}</strong> seront prélevées ou réglées
                        par virement bancaire tous les 30 jours.
                      </li>
                      <li>
                        Le défaut de paiement d'une échéance peut entraîner la résiliation de l'accord et le rappel du
                        véhicule conformément à notre politique générale de vente.
                      </li>
                    </ul>

                    {/* Checkbox */}
                    <div className="pt-2">
                      <label className="flex items-start gap-3 cursor-pointer group">
                        <input
                          type="checkbox"
                          checked={acceptedTerms}
                          onChange={(e) => setAcceptedTerms(e.target.checked)}
                          className="w-4 h-4 text-slate-700 bg-slate-100 rounded focus:ring-slate-900 mt-0.5"
                        />
                        <span className="text-xs text-slate-700 font-extrabold select-none group-hover:text-slate-900 transition">
                          Je confirme avoir pris connaissance de la grille de tranches et j'accepte les conditions
                          générales du paiement en 4X.
                        </span>
                      </label>
                    </div>
                  </div>

                  <div className="pt-2">
                    <button
                      onClick={handleConfirmSchedule}
                      disabled={!acceptedTerms}
                      className={`w-full text-white font-bold text-sm py-3.5 rounded-xl shadow-xs flex items-center justify-center gap-2 transition ${
                        acceptedTerms
                          ? 'bg-slate-900 hover:bg-slate-800'
                          : 'bg-slate-300 cursor-not-allowed shadow-none'
                      }`}
                    >
                      <span>Confirmer la grille et signer l'accord 4X</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </>
              )}

              {/* STEP 2: USER REGISTRATION MODAL/SCREEN */}
              {step === 'register' && (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
                  <div className="text-center space-y-1.5 pb-2">
                    <h3 className="font-extrabold text-base text-slate-900 flex items-center justify-center gap-2">
                      <User className="w-5 h-5 text-slate-400" />
                      Créer votre Compte Client GRAUTOMOBILE
                    </h3>
                    <p className="text-xs text-slate-500">
                      Veuillez créer un compte pour continuer la constitution de votre dossier de réservation 4X.
                    </p>
                  </div>

                  {regSuccessMsg && (
                    <div className="p-3 bg-emerald-600 text-white rounded-xl text-xs font-bold text-center animate-pulse">
                      {regSuccessMsg}
                    </div>
                  )}

                  <form onSubmit={handleRegisterAccount} className="space-y-4 max-w-md mx-auto">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 block">Nom complet *</label>
                      <input
                        type="text required"
                        placeholder="ex: Jean Dupont"
                        value={regName}
                        onChange={(e) => setRegName(e.target.value)}
                        className="w-full bg-slate-50 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 outline-none focus:ring-2 focus:ring-slate-900"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 block">Adresse Email *</label>
                      <input
                        type="email required"
                        placeholder="ex: jean.dupont@email.com"
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        className="w-full bg-slate-50 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 outline-none focus:ring-2 focus:ring-slate-900"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <label className="text-xs font-bold text-slate-700 block">Téléphone portable *</label>
                        <input
                          type="tel required"
                          placeholder="ex: +33 6 12 34 56 78"
                          value={regPhone}
                          onChange={(e) => setRegPhone(e.target.value)}
                          className="w-full bg-slate-50 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 outline-none focus:ring-2 focus:ring-slate-900"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-bold text-slate-700 block">Mot de passe *</label>
                        <input
                          type="password required"
                          placeholder="••••••••"
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          className="w-full bg-slate-50 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 outline-none focus:ring-2 focus:ring-slate-900"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-700 block">Adresse de résidence complète *</label>
                      <input
                        type="text required"
                        placeholder="ex: 15 Rue des Fleurs, 75001 Paris"
                        value={regAddress}
                        onChange={(e) => setRegAddress(e.target.value)}
                        className="w-full bg-slate-50 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 outline-none focus:ring-2 focus:ring-slate-900"
                      />
                    </div>

                    <ModalActions
                      className="pt-2"
                      actions={[
                        {
                          key: 'back',
                          label: 'Retour',
                          onClick: () => setStep('details'),
                          variant: 'secondary',
                        },
                        {
                          key: 'register',
                          label: "S'inscrire et continuer",
                          type: 'submit',
                          variant: 'primary',
                          icon: <ShieldCheck className="h-4 w-4" />,
                        },
                      ]}
                    />
                  </form>
                </motion.div>
              )}

              {/* STEP 3: SUBMIT INFO & REQUIRED DOCUMENTS UPLOAD */}
              {step === 'form' && (
                <form onSubmit={handleConfirmOrder} className="space-y-5">
                  <div className="flex items-center justify-between pb-2">
                    <h4 className="font-extrabold text-xs sm:text-sm text-slate-900 flex items-center gap-2 uppercase tracking-wider">
                      <User className="w-4 h-4 text-slate-400" />
                      Vos Informations & Pièces justificatives
                    </h4>
                    <button
                      type="button"
                      onClick={() => setStep('details')}
                      className="text-xs text-slate-700 font-bold hover:underline"
                    >
                      ← Revenir à l'échéancier
                    </button>
                  </div>

                  {/* Personal info form fields */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                        <User className="w-3.5 h-3.5 text-slate-400" />
                        Nom et prénom *
                      </label>
                      <input
                        type="text required"
                        placeholder="ex: Alexandre Dupont"
                        value={buyerName}
                        onChange={(e) => setBuyerName(e.target.value)}
                        className="w-full bg-slate-50 rounded-xl px-3 py-2 text-xs text-slate-900 font-medium focus:ring-2 focus:ring-slate-900 outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                        <Phone className="w-3.5 h-3.5 text-slate-400" />
                        Numéro de téléphone *
                      </label>
                      <input
                        type="tel required"
                        placeholder="ex: +33 6 12 34 56 78"
                        value={buyerPhone}
                        onChange={(e) => setBuyerPhone(e.target.value)}
                        className="w-full bg-slate-50 rounded-xl px-3 py-2 text-xs text-slate-900 font-medium focus:ring-2 focus:ring-slate-900 outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                        <Mail className="w-3.5 h-3.5 text-slate-400" />
                        Adresse Email *
                      </label>
                      <input
                        type="email required"
                        placeholder="ex: alexandre@exemple.com"
                        value={buyerEmail}
                        onChange={(e) => setBuyerEmail(e.target.value)}
                        className="w-full bg-slate-50 rounded-xl px-3 py-2 text-xs text-slate-900 font-medium focus:ring-2 focus:ring-slate-900 outline-none"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" />
                      Adresse complète de livraison *
                    </label>
                    <input
                      type="text required"
                      placeholder="ex: 12 Rue de la Paix, 75002 Paris, France"
                      value={buyerAddress}
                      onChange={(e) => setBuyerAddress(e.target.value)}
                      className="w-full bg-slate-50 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 font-medium focus:ring-2 focus:ring-slate-900 outline-none"
                    />
                  </div>

                  {/* 4 Required Documents Area */}
                  <div className="space-y-3 pt-2">
                    <h5 className="font-extrabold text-xs text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                      <FileCheck className="w-4 h-4 text-slate-400" />
                      Justificatifs obligatoires requis
                    </h5>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Document 1: Valid ID */}
                      <div className="bg-slate-50 p-3.5 rounded-2xl space-y-2 relative">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-black text-slate-900 block uppercase">
                            1. Pièce d'identité *
                          </span>
                          <span className="text-[9px] bg-slate-100 text-slate-900 font-extrabold px-1.5 py-0.5 rounded">
                            ID / Passeport
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-400">
                          Une pièce d'identité en cours de validité (recto/verso).
                        </p>

                        <div className="relative">
                          {idCardName ? (
                            <div className="flex items-center gap-2 text-xs bg-emerald-500/10 text-emerald-600 p-2 rounded-xl">
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                              <span className="truncate font-bold text-[11px]">{idCardName}</span>
                              <button
                                type="button"
                                onClick={() => setIdCardName('')}
                                className="ml-auto text-slate-400 hover:text-red-500 text-[10px] font-bold"
                              >
                                Effacer
                              </button>
                            </div>
                          ) : idCardUploading ? (
                            <div className="space-y-1">
                              <div className="flex justify-between text-[10px] text-slate-400">
                                <span>Téléversement...</span>
                                <span>{idCardProgress}%</span>
                              </div>
                              <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                                <div
                                  className="bg-slate-900 h-full transition-all duration-150"
                                  style={{ width: `${idCardProgress}%` }}
                                ></div>
                              </div>
                            </div>
                          ) : (
                            <label className="flex items-center justify-center gap-1.5 rounded-xl p-2.5 cursor-pointer hover:bg-slate-100 transition text-[11px] font-bold text-slate-600">
                              <Upload className="w-3.5 h-3.5" />
                              <span>Sélectionner ou Glisser</span>
                              <input
                                type="file"
                                accept=".pdf,.png,.jpg,.jpeg"
                                className="bg-slate-100 hidden"
                                onChange={(e) =>
                                  simulateFileUpload(e, setIdCardName, setIdCardUploading, setIdCardProgress)
                                }
                              />
                            </label>
                          )}
                        </div>
                      </div>

                      {/* Document 2: Proof of Address */}
                      <div className="bg-slate-50 p-3.5 rounded-2xl space-y-2 relative">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-black text-slate-900 block uppercase">
                            2. Justificatif de domicile *
                          </span>
                          <span className="text-[9px] bg-slate-100 text-slate-900 font-extrabold px-1.5 py-0.5 rounded">
                            &lt; 3 mois
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-400">
                          Facture EDF, eau, internet, ou attestation d'hébergement.
                        </p>

                        <div className="relative">
                          {addressName ? (
                            <div className="flex items-center gap-2 text-xs bg-emerald-500/10 text-emerald-600 p-2 rounded-xl">
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                              <span className="truncate font-bold text-[11px]">{addressName}</span>
                              <button
                                type="button"
                                onClick={() => setAddressName('')}
                                className="ml-auto text-slate-400 hover:text-red-500 text-[10px] font-bold"
                              >
                                Effacer
                              </button>
                            </div>
                          ) : addressUploading ? (
                            <div className="space-y-1">
                              <div className="flex justify-between text-[10px] text-slate-400">
                                <span>Téléversement...</span>
                                <span>{addressProgress}%</span>
                              </div>
                              <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                                <div
                                  className="bg-slate-900 h-full transition-all duration-150"
                                  style={{ width: `${addressProgress}%` }}
                                ></div>
                              </div>
                            </div>
                          ) : (
                            <label className="flex items-center justify-center gap-1.5 rounded-xl p-2.5 cursor-pointer hover:bg-slate-100 transition text-[11px] font-bold text-slate-600">
                              <Upload className="w-3.5 h-3.5" />
                              <span>Sélectionner ou Glisser</span>
                              <input
                                type="file"
                                accept=".pdf,.png,.jpg,.jpeg"
                                className="bg-slate-100 hidden"
                                onChange={(e) =>
                                  simulateFileUpload(e, setAddressName, setAddressUploading, setAddressProgress)
                                }
                              />
                            </label>
                          )}
                        </div>
                      </div>

                      {/* Document 3: RIB */}
                      <div className="bg-slate-50 p-3.5 rounded-2xl space-y-2 relative">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-black text-slate-900 block uppercase">
                            3. Relevé d'identité bancaire *
                          </span>
                          <span className="text-[9px] bg-slate-100 text-slate-900 font-extrabold px-1.5 py-0.5 rounded">
                            RIB / IBAN
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-400">
                          Pour la mise en place des futures échéances de prélèvement.
                        </p>

                        <div className="relative">
                          {ribName ? (
                            <div className="flex items-center gap-2 text-xs bg-emerald-500/10 text-emerald-600 p-2 rounded-xl">
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                              <span className="truncate font-bold text-[11px]">{ribName}</span>
                              <button
                                type="button"
                                onClick={() => setRibName('')}
                                className="ml-auto text-slate-400 hover:text-red-500 text-[10px] font-bold"
                              >
                                Effacer
                              </button>
                            </div>
                          ) : ribUploading ? (
                            <div className="space-y-1">
                              <div className="flex justify-between text-[10px] text-slate-400">
                                <span>Téléversement...</span>
                                <span>{ribProgress}%</span>
                              </div>
                              <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                                <div
                                  className="bg-slate-900 h-full transition-all duration-150"
                                  style={{ width: `${ribProgress}%` }}
                                ></div>
                              </div>
                            </div>
                          ) : (
                            <label className="flex items-center justify-center gap-1.5 rounded-xl p-2.5 cursor-pointer hover:bg-slate-100 transition text-[11px] font-bold text-slate-600">
                              <Upload className="w-3.5 h-3.5" />
                              <span>Sélectionner ou Glisser</span>
                              <input
                                type="file"
                                accept=".pdf,.png,.jpg,.jpeg"
                                className="bg-slate-100 hidden"
                                onChange={(e) => simulateFileUpload(e, setRibName, setRibUploading, setRibProgress)}
                              />
                            </label>
                          )}
                        </div>
                      </div>

                      {/* Document 4: Proof of Income */}
                      <div className="bg-slate-50 p-3.5 rounded-2xl space-y-2 relative">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-black text-slate-900 block uppercase">
                            4. Justificatif de revenus *
                          </span>
                          <span className="text-[9px] bg-amber-100 text-amber-700 font-extrabold px-1.5 py-0.5 rounded uppercase">
                            Selon prix
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-400 leading-tight">
                          Requis : <span className="font-extrabold text-slate-900">{getIncomeDocumentLabel()}</span>.
                        </p>

                        <div className="relative">
                          {incomeName ? (
                            <div className="flex items-center gap-2 text-xs bg-emerald-500/10 text-emerald-600 p-2 rounded-xl">
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                              <span className="truncate font-bold text-[11px]">{incomeName}</span>
                              <button
                                type="button"
                                onClick={() => setIncomeName('')}
                                className="ml-auto text-slate-400 hover:text-red-500 text-[10px] font-bold"
                              >
                                Effacer
                              </button>
                            </div>
                          ) : incomeUploading ? (
                            <div className="space-y-1">
                              <div className="flex justify-between text-[10px] text-slate-400">
                                <span>Téléversement...</span>
                                <span>{incomeProgress}%</span>
                              </div>
                              <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                                <div
                                  className="bg-slate-900 h-full transition-all duration-150"
                                  style={{ width: `${incomeProgress}%` }}
                                ></div>
                              </div>
                            </div>
                          ) : (
                            <label className="flex items-center justify-center gap-1.5 rounded-xl p-2.5 cursor-pointer hover:bg-slate-100 transition text-[11px] font-bold text-slate-600">
                              <Upload className="w-3.5 h-3.5" />
                              <span>Sélectionner ou Glisser</span>
                              <input
                                type="file"
                                accept=".pdf,.png,.jpg,.jpeg"
                                className="bg-slate-100 hidden"
                                onChange={(e) =>
                                  simulateFileUpload(e, setIncomeName, setIncomeUploading, setIncomeProgress)
                                }
                              />
                            </label>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Pricing recap including delivery */}
                  <div className="bg-slate-50 p-4 rounded-2xl space-y-2 text-xs">
                    <h5 className="font-extrabold text-slate-900 uppercase tracking-wider">
                      Récapitulatif financier du dossier :
                    </h5>
                    <div className="flex justify-between text-slate-600">
                      <span>Prix d'achat du véhicule :</span>
                      <span className="font-bold">{formatPrice(vehicle.price, currency)}</span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Frais d'expédition & livraison automatique :</span>
                      <span className="text-emerald-600 font-bold">+ 600,00 €</span>
                    </div>
                    <div className="flex justify-between text-slate-600 pt-2 font-black text-slate-900">
                      <span>Montant global de la commande :</span>
                      <span>{formatPrice(vehicle.price + 600, currency)}</span>
                    </div>
                    <div className="bg-emerald-500/10 p-2.5 rounded-xl mt-1 flex justify-between items-center text-[11px] text-emerald-800 font-extrabold">
                      <span>Montant de la 1ère Tranche à régler :</span>
                      <span>{formatPrice(schedule.deposit30PercentEUR, currency)}</span>
                    </div>
                  </div>

                  {/* Submission buttons */}
                  <ModalActions
                    className="pt-2"
                    actions={[
                      {
                        key: 'back',
                        label: 'Retour',
                        onClick: () => setStep('details'),
                        variant: 'secondary',
                      },
                      {
                        key: 'submit',
                        label: 'Valider mon Dossier 4X',
                        type: 'submit',
                        variant: 'primary',
                        icon: <CheckCircle2 className="h-4 w-4" />,
                      },
                    ]}
                  />
                </form>
              )}

              {/* STEP 4: SUCCESS WITH DETAILED MANDATED MESSAGES */}
              {step === 'success' && createdOrder && (
                <div className="space-y-5 text-center py-2 animate-in fade-in zoom-in-95 duration-300">
                  <div className="w-16 h-16 bg-emerald-500/20 text-emerald-500 rounded-full flex items-center justify-center mx-auto ring-8 ring-emerald-500/10">
                    <CheckCircle2 className="w-10 h-10" />
                  </div>

                  {/* MANDATED SUCCESS MESSAGE FROM THE USER */}
                  <div className="bg-emerald-50/80 p-5 rounded-3xl space-y-3.5 text-left max-w-xl mx-auto shadow-sm">
                    <div className="flex items-center gap-2 text-emerald-800">
                      <ShieldCheck className="w-5 h-5 shrink-0" />
                      <span className="font-extrabold text-sm uppercase tracking-wider">Validation de la saisie</span>
                    </div>
                    <div className="text-xs text-slate-700 leading-relaxed space-y-3 font-medium">
                      <p className="font-bold text-slate-900">
                        Vos coordonnées ont bien été enregistrées dans notre système GRAUTOMOBILE.
                      </p>
                      <p>
                        Après vérification de votre dossier, nous vous transmettrons dans les plus brefs délais votre
                        bon de commande (contrat d'achat) accompagné du RIB de la société.
                      </p>
                      <p className="bg-emerald-600 text-white p-3 rounded-xl font-bold text-[11px] shadow-sm leading-normal">
                        Le paiement de la première tranche + les frais de livraison fait preuve de réservation
                        définitive et d'expédition conformément à notre politique de vente.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                      Effectuez dès maintenant le virement de la 1ère tranche obligatoire pour lancer l'expédition.
                    </p>
                  </div>

                  {/* Reference Box */}
                  <div className="bg-slate-900 text-white p-4 rounded-2xl max-w-md mx-auto space-y-2">
                    <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">
                      Référence de Virement Obligatoire
                    </span>
                    <div className="flex items-center justify-center gap-3">
                      <span className="font-mono text-lg font-black text-amber-400">{createdOrder.referenceCode}</span>
                      <button
                        onClick={() => handleCopy(createdOrder.referenceCode, 'REF')}
                        className="p-1.5 bg-slate-800 hover:bg-slate-700 rounded-lg text-xs font-bold text-white transition flex items-center gap-1"
                      >
                        {copiedField === 'REF' ? (
                          <Check className="w-3.5 h-3.5 text-slate-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-300">
                      Montant de la 1ère tranche (25% + Livraison) :{' '}
                      <strong className="text-emerald-400 font-extrabold">
                        {formatPrice(createdOrder.depositAmountEUR, currency)}
                      </strong>
                    </p>
                  </div>

                  {/* IBAN recap */}
                  <div className="bg-slate-50 p-4 rounded-2xl text-left text-xs space-y-2">
                    <div className="font-extrabold text-slate-900 flex items-center gap-1.5">
                      <Building2 className="w-4 h-4 text-slate-400" />
                      <span>RIB de virement ({bankDetails.bankName})</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] font-medium text-slate-600">
                      <div>
                        <span className="text-slate-400 block">Titulaire :</span>
                        <strong>{bankDetails.accountHolder}</strong>
                      </div>
                      <div>
                        <span className="text-slate-400 block">IBAN :</span>
                        <strong className="font-mono">{bankDetails.iban}</strong>
                      </div>
                      <div>
                        <span className="text-slate-400 block">BIC :</span>
                        <strong className="font-mono">{bankDetails.bic}</strong>
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 flex flex-col sm:flex-row gap-3">
                    <button
                      onClick={onClose}
                      className="w-full bg-slate-900 text-white font-extrabold text-xs py-3.5 rounded-xl transition hover:opacity-90"
                    >
                      Fermer et voir mes commandes
                    </button>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
