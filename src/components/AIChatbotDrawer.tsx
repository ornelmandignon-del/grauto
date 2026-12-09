import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Send,
  Cpu,
  Bot,
  User,
  Car,
  ChevronRight,
  Download,
  CheckCircle2,
  FileText,
  CreditCard,
  ShieldCheck,
  Building2,
  Phone,
  Mail,
  MapPin,
  RefreshCw,
  HelpCircle,
  Search,
  Truck,
} from 'lucide-react';
import { Currency, Vehicle, Reservation } from '../types';
import { formatPrice } from '../utils/formatters';
import { generateVehicleInvoice, InvoiceBuyerDetails } from '../utils/generateInvoicePDF';
import { saveReservation } from '../utils/reservations';
import { CHECKOUT_ACTIONS, CHECKOUT_DISABLED_MESSAGE, CHECKOUT_ENABLED } from '../config/features';

interface AIChatbotDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  currency: Currency;
  onSelectVehicle: (vehicle: Vehicle) => void;
  selectedVehicle?: Vehicle | null;
  vehicles?: Vehicle[];
}

interface ChatbotMsg {
  id: string;
  sender: 'ai' | 'user';
  text: string;
  suggestedVehicles?: Vehicle[];
  vehicleFocus?: Vehicle;
  actions?: {
    label: string;
    action: string;
    variant?: 'primary' | 'secondary' | 'accent' | 'emerald';
    icon?: any;
  }[];
  invoiceData?: {
    vehicle: Vehicle;
    buyer: InvoiceBuyerDetails;
  };
}

export const AIChatbotDrawer: React.FC<AIChatbotDrawerProps> = ({
  isOpen,
  onClose,
  currency,
  onSelectVehicle,
  selectedVehicle,
  vehicles = [],
}) => {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [activeStep, setActiveStep] = useState<'intro' | 'terms' | 'contact' | 'payment' | 'confirmed'>('intro');
  const [focusVehicle, setFocusVehicle] = useState<Vehicle | null>(selectedVehicle || null);

  // Buyer Info Form State
  const [buyerData, setBuyerData] = useState<InvoiceBuyerDetails>({
    fullName: '',
    phone: '',
    email: '',
    address: '18 Rue de la Paix',
    city: '75002 Paris',
    paymentMethod: 'installment_4x',
    referenceCode: `AD-${Math.floor(100000 + Math.random() * 900000)}`,
  });

  const [zipCity, setZipCity] = useState('75002 Paris');
  const [carteGriseAddress, setCarteGriseAddress] = useState('');
  const [sameAddressForCarteGrise, setSameAddressForCarteGrise] = useState(true);
  const [idProvided, setIdProvided] = useState(true);

  const [showContactForm, setShowContactForm] = useState(false);
  const [isGeneratingInvoice, setIsGeneratingInvoice] = useState(false);
  const [contactFormError, setContactFormError] = useState<string | null>(null);

  const [messages, setMessages] = useState<ChatbotMsg[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const getMsgId = (prefix: 'user' | 'ai') => `${prefix}-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;

  const cleanText = (str: string) => {
    if (!str) return '';
    return str
      .replace(
        /[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{1F900}-\u{1F9FF}]/gu,
        '',
      )
      .replace(/\*+/g, '')
      .replace(/•/g, '-');
  };

  // Initialize greeting messages
  useEffect(() => {
    const target = selectedVehicle || focusVehicle || vehicles[0];
    setFocusVehicle(target || null);

    const initMsgText = target
      ? `Bonjour. Je suis l'assistant d'information GRAUTOMOBILE.\n\nJe peux vous renseigner sur la ${target.title} (${formatPrice(target.price, currency)}) : caractéristiques, équipements, garantie indiquée dans l'annonce, historique du prix ou mise en relation avec le vendeur.\n\nJe ne réalise aucune vente, aucun encaissement et n'émets aucun document contractuel. Que souhaitez-vous savoir ?`
      : `Bonjour. Je suis l'assistant d'information GRAUTOMOBILE.\n\nJe réponds à vos questions sur les véhicules du catalogue et je vous mets en relation avec les vendeurs. Je ne réalise aucune vente, aucun encaissement et n'émets aucun document contractuel. Que recherchez-vous aujourd'hui ?`;

    const initActions = target
      ? [{ label: 'Poser une question', action: 'ask_question', variant: 'primary' as const }]
      : [{ label: 'Proposer des véhicules selon mon budget', action: 'find_budget', variant: 'secondary' as const }];

    setMessages([
      {
        id: getMsgId('ai'),
        sender: 'ai',
        text: initMsgText,
        vehicleFocus: target || undefined,
        actions: initActions,
      },
    ]);
  }, [selectedVehicle?.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const handleSendText = async (customText?: string, nextCheckoutStep?: string) => {
    const userText = cleanText(customText || input.trim());
    if (!userText || loading) return;

    if (!customText) setInput('');

    const userMsg: ChatbotMsg = {
      id: getMsgId('user'),
      sender: 'user',
      text: userText,
    };

    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);

    try {
      const res = await fetch('/api/ai/chatbot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userText,
          selectedVehicleId: focusVehicle?.id,
          checkoutStep: nextCheckoutStep || activeStep,
          buyerData,
        }),
      });

      const data = await res.json();

      let actionsForAi: any[] = [];
      if (CHECKOUT_ENABLED && data.nextStep === 'payment_choice') {
        setActiveStep('payment');
        actionsForAi = [
          { label: 'Choisir Paiement 4X Sans Frais', action: 'select_4x', variant: 'emerald' },
          { label: 'Choisir Virement Comptant 100%', action: 'select_cash', variant: 'primary' },
        ];
      } else if (CHECKOUT_ENABLED && (data.nextStep === 'confirmed' || data.invoiceReady)) {
        setActiveStep('confirmed');
        actionsForAi = [
          {
            label: 'Télécharger la Facture Officielle GRAUTOMOBILE (PDF)',
            action: 'download_invoice',
            variant: 'emerald',
          },
        ];
      }

      const aiMsg: ChatbotMsg = {
        id: getMsgId('ai'),
        sender: 'ai',
        text: cleanText(data.reply) || 'Je reste à votre disposition pour concrétiser votre achat.',
        suggestedVehicles: data.suggestedVehicles,
        actions: actionsForAi.length > 0 ? actionsForAi : undefined,
      };

      setMessages((prev) => [...prev, aiMsg]);
    } catch (err) {
      console.error('Chatbot error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleActionClick = (actionKey: string) => {
    // Phase 0 : aucune étape du tunnel d'achat ne peut être exécutée.
    if (!CHECKOUT_ENABLED && CHECKOUT_ACTIONS.has(actionKey)) {
      setMessages((prev) => [
        ...prev,
        {
          id: getMsgId('ai'),
          sender: 'ai',
          text: CHECKOUT_DISABLED_MESSAGE,
        },
      ]);
      return;
    }

    if (actionKey === 'start_order') {
      // Phase 0 : le tunnel de commande est désactivé (voir src/config/features.ts).
      setMessages((prev) => [...prev, { id: getMsgId('ai'), sender: 'ai', text: CHECKOUT_DISABLED_MESSAGE }]);
    } else if (actionKey === 'accept_terms') {
      setActiveStep('contact');
      setShowContactForm(true);

      setMessages((prev) => [
        ...prev,
        {
          id: getMsgId('user'),
          sender: 'user',
          text: "J'ai lu et j'accepte l'ensemble des Conditions Générales de Commande GRAUTOMOBILE.",
        },
        {
          id: getMsgId('ai'),
          sender: 'ai',
          text: `Merci d'avoir validé nos Conditions Générales de Commande.\n\nVeuillez maintenant compléter le formulaire ci-dessous avec les éléments requis (Nom/Raison sociale, Adresse de livraison, Code postal et ville, Email, Téléphone, Pièce d'identité et Adresse carte grise) pour que je puisse établir votre dossier de réservation et votre bon de commande officiel.`,
        },
      ]);
    } else if (actionKey === 'ask_terms') {
      handleSendText("Quelles sont les conditions d'achat actuellement proposées par la plateforme ?");
    } else if (actionKey === 'ask_4x') {
      setActiveStep('payment');
      handleSendText(
        'Comment fonctionne le paiement en 4X Sans Frais par virement pour ce véhicule ?',
        'payment_choice',
      );
    } else if (actionKey === 'select_4x') {
      setBuyerData((prev) => ({ ...prev, paymentMethod: 'installment_4x' }));
      setActiveStep('confirmed');
      finalizeOrderAndGenerateInvoice('installment_4x');
    } else if (actionKey === 'select_cash') {
      setBuyerData((prev) => ({ ...prev, paymentMethod: 'cash_transfer' }));
      setActiveStep('confirmed');
      finalizeOrderAndGenerateInvoice('cash_transfer');
    } else if (actionKey === 'download_invoice') {
      if (focusVehicle) {
        generateVehicleInvoice(focusVehicle, currency, buyerData);
      }
    } else if (actionKey === 'close_chatbot') {
      onClose();
    } else if (actionKey === 'ask_question') {
      setInput('Quelles sont les garanties incluses avec la livraison GRAUTOMOBILE ?');
    } else {
      handleSendText(actionKey);
    }
  };

  const handleSaveContactForm = (e: React.FormEvent) => {
    // Phase 0 : plus aucune réservation ni facture ne peut être créée.
    if (!CHECKOUT_ENABLED) {
      e.preventDefault();
      setContactFormError(CHECKOUT_DISABLED_MESSAGE);
      return;
    }

    e.preventDefault();
    if (!buyerData.fullName || !buyerData.phone || !buyerData.email || !buyerData.address) {
      setContactFormError(
        "Veuillez remplir l'ensemble des champs obligatoires (Nom, Téléphone, Email, Adresse, Code Postal).",
      );
      return;
    }
    setContactFormError(null);

    const fullAddr = `${buyerData.address}, ${zipCity}`;
    const cgAddress = sameAddressForCarteGrise ? fullAddr : carteGriseAddress || fullAddr;

    const updatedBuyer = {
      ...buyerData,
      address: fullAddr,
      city: zipCity,
    };
    setBuyerData(updatedBuyer);

    setShowContactForm(false);
    setActiveStep('confirmed');

    const target = focusVehicle || vehicles[0];
    const targetPrice = target?.price || 128000;
    const refCode = `RES-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    // Create reservation entry for the admin dashboard
    const newReservation: Reservation = {
      id: `res-${Date.now()}`,
      referenceCode: refCode,
      vehicleId: target?.id || 'unknown',
      vehicleTitle: target?.title || 'Véhicule',
      vehicleImage:
        target?.images?.[0] ||
        'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=1200&q=80',
      vehiclePrice: targetPrice,
      buyerName: buyerData.fullName,
      buyerEmail: buyerData.email,
      buyerPhone: buyerData.phone,
      buyerAddress: fullAddr,
      carteGriseAddress: cgAddress,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };

    saveReservation(newReservation);

    const confirmText = `Coordonnées de commande enregistrées :\n- Nom / Raison sociale : ${buyerData.fullName}\n- Tél : ${buyerData.phone}\n- Email : ${buyerData.email}\n- Adresse de livraison : ${fullAddr}\n- Adresse carte grise : ${cgAddress}\n- Pièce d'identité : ${idProvided ? 'Document officiel confirmé' : 'À fournir'}`;

    setMessages((prev) => [
      ...prev,
      {
        id: getMsgId('user'),
        sender: 'user',
        text: confirmText,
      },
      {
        id: getMsgId('ai'),
        sender: 'ai',
        text: `Merci M./Mme ${buyerData.fullName} Vos coordonnées ont bien été enregistrées dans notre système.\n\nAprès vérification de votre dossier, nous vous transmettrons dans les plus brefs délais votre bon de commande (contrat d'achat) accompagné du RIB de la société.\nIl vous suffira alors de régler l'acompte ainsi que les frais de livraison pour valider définitivement votre réservation.\nMerci de votre confiance.`,
        actions: [{ label: "Fermer l'assistant", action: 'close_chatbot', variant: 'primary' }],
      },
    ]);
  };

  const finalizeOrderAndGenerateInvoice = (method: 'cash_transfer' | 'installment_4x') => {
    const target = focusVehicle || vehicles[0];
    if (!target) return;

    setIsGeneratingInvoice(true);
    const updatedBuyer = {
      ...buyerData,
      paymentMethod: method,
      depositAmount: Math.round(target.price * 0.3) + 600,
    };
    setBuyerData(updatedBuyer);

    setTimeout(() => {
      setIsGeneratingInvoice(false);

      // Generate Invoice PDF
      generateVehicleInvoice(target, currency, updatedBuyer);

      const methodLabel = method === 'installment_4x' ? 'Paiement 4X Sans Frais' : 'Virement Comptant 100%';

      setMessages((prev) => [
        ...prev,
        {
          id: getMsgId('user'),
          sender: 'user',
          text: `Je confirme le choix du mode de paiement : ${methodLabel}.`,
        },
        {
          id: getMsgId('ai'),
          sender: 'ai',
          text: `Félicitations M./Mme ${updatedBuyer.fullName || 'Client Privilégié'} ! Votre réservation ${updatedBuyer.referenceCode} pour la ${target.title} a été validée avec succès !\n\nVotre Facture Officielle GRAUTOMOBILE a été générée et téléchargée sur votre appareil. Vous pouvez également la re-télécharger à tout moment via le bouton ci-dessous.`,
          actions: [
            { label: 'Re-télécharger la Facture Officielle PDF', action: 'download_invoice', variant: 'emerald' },
          ],
        },
      ]);
    }, 1200);
  };

  const stepsList = [
    { id: 'intro', label: '1. Véhicule' },
    { id: 'terms', label: '2. Conditions' },
    { id: 'contact', label: '3. Coordonnées' },
    { id: 'payment', label: '4. Règlement' },
    { id: 'confirmed', label: '5. Facture' },
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm"
            onClick={onClose}
          />
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 300 }}
            className="fixed inset-y-0 right-0 z-50 w-full sm:w-[480px] bg-white shadow-2xl flex flex-col"
          >
            {/* Header */}
            <div className="p-4 bg-gradient-to-r from-slate-900 via-slate-900 to-slate-900 text-white flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-2xl bg-slate-900/30 flex items-center justify-center shrink-0">
                    <Bot className="w-5 h-5 text-slate-400" />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <h3 className="font-extrabold text-sm text-white">Alexandre - Conseiller GRAUTOMOBILE</h3>
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
                    </div>
                    <span className="text-[10px] text-slate-400 flex items-center gap-1">
                      <Cpu className="w-3 h-3 text-slate-400" />
                      Assistant Vente & Facturation Directe
                    </span>
                  </div>
                </div>

                <button
                  onClick={onClose}
                  className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-white/10 transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Step Progress Bar */}
              <div className="grid grid-cols-5 gap-1 pt-1">
                {stepsList.map((st, i) => {
                  const stepOrder = ['intro', 'terms', 'contact', 'payment', 'confirmed'];
                  const isDone = stepOrder.indexOf(activeStep) >= i;
                  const isCurrent = activeStep === st.id;

                  return (
                    <div key={st.id} className="space-y-1 text-center">
                      <div
                        className={`h-1.5 rounded-full transition-all ${
                          isCurrent
                            ? 'bg-slate-900 shadow-sm shadow-slate-900/50'
                            : isDone
                              ? 'bg-emerald-500'
                              : 'bg-slate-800'
                        }`}
                      />
                      <span
                        className={`text-[9px] font-bold block truncate ${
                          isCurrent ? 'text-slate-400' : isDone ? 'text-emerald-400' : 'text-slate-500'
                        }`}
                      >
                        {st.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Focus Vehicle Header Card if present */}
            {focusVehicle && (
              <div className="bg-slate-50 p-3 flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={
                      focusVehicle.images?.[0] ||
                      'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=1200&q=80'
                    }
                    alt=""
                    className="w-12 h-10 rounded-xl object-cover ring-1 ring-slate-300 shrink-0"
                  />
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase text-slate-900 block truncate">
                      Véhicule sélectionné
                    </span>
                    <h4 className="font-extrabold text-slate-900 truncate text-xs">{focusVehicle.title}</h4>
                    <p className="text-emerald-600 font-extrabold text-[11px]">
                      {formatPrice(focusVehicle.price, currency)}
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => onSelectVehicle(focusVehicle)}
                  className="px-2.5 py-1.5 bg-slate-900/10 text-slate-700 font-bold text-[10px] rounded-lg hover:bg-slate-900 hover:text-white transition shrink-0"
                >
                  Voir Fiche
                </button>
              </div>
            )}

            {/* Messages Stream */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
              {messages.map((msg) => (
                <div key={msg.id} className={`flex gap-2.5 ${msg.sender === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                      msg.sender === 'user' ? 'bg-slate-900 text-white' : 'bg-slate-900 text-slate-400'
                    }`}
                  >
                    {msg.sender === 'user' ? (
                      <User className="w-3.5 h-3.5" />
                    ) : (
                      <Bot className="w-3.5 h-3.5 text-slate-400" />
                    )}
                  </div>

                  <div className="space-y-2 max-w-[85%]">
                    <div
                      className={`p-3.5 rounded-2xl leading-relaxed font-medium whitespace-pre-line ${
                        msg.sender === 'user'
                          ? 'bg-slate-900 text-white rounded-tr-none shadow-md'
                          : 'bg-slate-100 text-slate-800 rounded-tl-none shadow-sm'
                      }`}
                    >
                      {cleanText(msg.text)}
                    </div>

                    {/* Action Buttons generated by AI */}
                    {msg.actions && msg.actions.length > 0 && (
                      <div className="flex flex-col gap-2 pt-1">
                        {msg.actions.map((act, i) => (
                          <button
                            key={i}
                            onClick={() => handleActionClick(act.action)}
                            className={`w-full py-2.5 px-3.5 rounded-xl text-xs font-extrabold flex items-center justify-between gap-2 transition shadow-sm ${
                              act.variant === 'emerald'
                                ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                : act.variant === 'primary'
                                  ? 'bg-slate-900 hover:bg-slate-900 text-white'
                                  : act.variant === 'accent'
                                    ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                                    : 'bg-slate-200 text-slate-800 hover:bg-slate-300'
                            }`}
                          >
                            <span className="text-left">{act.label}</span>
                            <ChevronRight className="w-4 h-4 shrink-0" />
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Recommended vehicles chips */}
                    {msg.suggestedVehicles && msg.suggestedVehicles.length > 0 && (
                      <div className="space-y-2 pt-1">
                        <span className="font-bold text-[10px] text-slate-400 uppercase tracking-wider block">
                          Véhicules similaires en stock
                        </span>
                        {msg.suggestedVehicles.map((v) => (
                          <button
                            key={v.id}
                            onClick={() => {
                              setFocusVehicle(v);
                              handleSendText(`Renseigne-moi sur la ${v.title}`);
                            }}
                            className="w-full text-left bg-white p-2.5 rounded-xl transition flex items-center gap-2 shadow-sm"
                          >
                            <img
                              src={
                                v.images?.[0] ||
                                'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=1200&q=80'
                              }
                              alt=""
                              className="w-10 h-10 rounded-lg object-cover"
                            />
                            <div className="flex-1 min-w-0">
                              <h5 className="font-bold text-slate-900 truncate text-[11px]">{v.title}</h5>
                              <p className="text-slate-900 font-extrabold text-[10px]">
                                {formatPrice(v.price, currency)}
                              </p>
                            </div>
                            <ChevronRight className="w-4 h-4 text-slate-400" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {/* Inline Contact Form for Buyer Info */}
              {showContactForm && (
                <div className="bg-slate-900 text-white p-4 rounded-2xl shadow-xl space-y-3 animate-in fade-in duration-200">
                  <div className="flex items-center gap-2 text-slate-400 font-extrabold text-xs">
                    <FileText className="w-4 h-4" />
                    <span>Formulaire de Validation de Commande (7 Éléments Requis)</span>
                  </div>
                  <p className="text-[11px] text-slate-300">
                    Veuillez nous transmettre ces éléments pour établir votre bon de commande officiel et engager
                    l'immatriculation :
                  </p>

                  <form onSubmit={handleSaveContactForm} className="space-y-2.5 text-xs">
                    {contactFormError && (
                      <div className="bg-red-500/20 text-red-400 text-[11px] font-bold p-2.5 rounded-xl flex items-center gap-2">
                        <HelpCircle className="w-4 h-4 shrink-0" />
                        <span>{contactFormError}</span>
                      </div>
                    )}
                    {/* 1. Nom / Raison sociale */}
                    <div>
                      <label className="block text-[10px] font-bold text-slate-300 uppercase mb-1">
                        1. Nom, Prénoms et/ou Raison Sociale *
                      </label>
                      <input
                        type="text required"
                        placeholder="ex: Jean Dupont / Société Auto SAS"
                        value={buyerData.fullName}
                        onChange={(e) => setBuyerData({ ...buyerData, fullName: e.target.value })}
                        className="w-full bg-slate-800 rounded-xl p-2.5 text-white font-medium outline-none focus:ring-2 focus:ring-slate-900"
                      />
                    </div>

                    {/* 2 & 3. Phone & Email */}
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-300 uppercase mb-1">
                          2. Numéro de Téléphone *
                        </label>
                        <input
                          type="tel required"
                          placeholder="+33 6 12 34 56 78"
                          value={buyerData.phone}
                          onChange={(e) => setBuyerData({ ...buyerData, phone: e.target.value })}
                          className="w-full bg-slate-800 rounded-xl p-2.5 text-white font-medium outline-none focus:ring-2 focus:ring-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-300 uppercase mb-1">
                          3. Adresse Électronique Valide *
                        </label>
                        <input
                          type="email required"
                          placeholder="jean@example.com"
                          value={buyerData.email}
                          onChange={(e) => setBuyerData({ ...buyerData, email: e.target.value })}
                          className="w-full bg-slate-800 rounded-xl p-2.5 text-white font-medium outline-none focus:ring-2 focus:ring-slate-900"
                        />
                      </div>
                    </div>

                    {/* 4 & 5. Adresse & Code Postal */}
                    <div className="grid grid-cols-3 gap-2">
                      <div className="col-span-2">
                        <label className="block text-[10px] font-bold text-slate-300 uppercase mb-1">
                          4. Adresse Complète de Livraison *
                        </label>
                        <input
                          type="text required"
                          placeholder="18 Rue de la Paix"
                          value={buyerData.address}
                          onChange={(e) => setBuyerData({ ...buyerData, address: e.target.value })}
                          className="w-full bg-slate-800 rounded-xl p-2.5 text-white font-medium outline-none focus:ring-2 focus:ring-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-300 uppercase mb-1">
                          5. Code Postal & Ville *
                        </label>
                        <input
                          type="text required"
                          placeholder="75002 Paris"
                          value={zipCity}
                          onChange={(e) => setZipCity(e.target.value)}
                          className="w-full bg-slate-800 rounded-xl p-2.5 text-white font-medium outline-none focus:ring-2 focus:ring-slate-900"
                        />
                      </div>
                    </div>

                    {/* 6. Adresse Carte Grise */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[10px] font-bold text-slate-300 uppercase">
                          6. Adresse pour Carte Grise
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer text-[10px] text-slate-400 font-semibold">
                          <input
                            type="checkbox"
                            checked={sameAddressForCarteGrise}
                            onChange={(e) => setSameAddressForCarteGrise(e.target.checked)}
                            className="rounded bg-slate-800 text-slate-700 focus:ring-slate-900"
                          />
                          <span>Identique à la livraison</span>
                        </label>
                      </div>
                      {!sameAddressForCarteGrise && (
                        <input
                          type="text required"
                          placeholder="Adresse officielle pour la carte grise"
                          value={carteGriseAddress}
                          onChange={(e) => setCarteGriseAddress(e.target.value)}
                          className="w-full bg-slate-800 rounded-xl p-2.5 text-white font-medium outline-none focus:ring-2 focus:ring-slate-900 mt-1"
                        />
                      )}
                    </div>

                    {/* 7. Copie pièce d'identité */}
                    <div className="bg-slate-800/80 p-2.5 rounded-xl flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        id="idProvidedCheck"
                        checked={idProvided}
                        onChange={(e) => setIdProvided(e.target.checked)}
                        className="rounded bg-slate-700 text-emerald-500 focus:ring-emerald-500 w-4 h-4 shrink-0 cursor-pointer"
                      />
                      <label
                        htmlFor="idProvidedCheck"
                        className="text-[10px] font-semibold text-slate-200 cursor-pointer"
                      >
                        7. J'atteste fournir une copie conforme de ma pièce d'identité officielle (CNI ou Passeport)
                        pour l'immatriculation.
                      </label>
                    </div>

                    <button
                      type="submit"
                      className="w-full bg-slate-900 hover:bg-slate-900 text-white font-extrabold py-2.5 rounded-xl transition shadow-lg flex items-center justify-center gap-2 mt-2"
                    >
                      <CheckCircle2 className="w-4 h-4 text-slate-400" />
                      <span>Valider mes éléments de commande & passer au règlement</span>
                    </button>
                  </form>
                </div>
              )}

              {loading && (
                <div className="flex items-center gap-2 text-slate-400 text-xs font-medium p-2 bg-slate-100 rounded-xl w-fit">
                  <Cpu className="w-4 h-4 animate-spin text-slate-400" />
                  <span>Alexandre rédige sa réponse en langage naturel...</span>
                </div>
              )}

              {isGeneratingInvoice && (
                <div className="flex items-center gap-2 text-slate-900 text-xs font-bold p-3 bg-slate-50 rounded-xl animate-pulse">
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Génération de la Facture Officielle GRAUTOMOBILE PDF...</span>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Quick Prompts Suggestions */}
            <div className="px-3 py-2 flex gap-1.5 overflow-x-auto text-[10px] font-bold text-slate-500 shrink-0">
              <button
                onClick={() => handleSendText('Quels sont les détails de la garantie GRAUTOMOBILE ?')}
                className="flex items-center gap-1.5 whitespace-nowrap text-slate-600 hover:text-slate-900 underline decoration-slate-300 underline-offset-2"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
                <span>Garanties incluses</span>
              </button>
              <button
                onClick={() => handleSendText('Comment est effectué le contrôle technique du véhicule ?')}
                className="flex items-center gap-1.5 whitespace-nowrap text-slate-600 hover:text-slate-900 underline decoration-slate-300 underline-offset-2"
              >
                <Search className="w-3.5 h-3.5 text-slate-400" />
                <span>Inspection 110 points</span>
              </button>
              <button
                onClick={() => handleSendText('Puis-je me faire livrer la voiture à domicile ?')}
                className="flex items-center gap-1.5 whitespace-nowrap text-slate-600 hover:text-slate-900 underline decoration-slate-300 underline-offset-2"
              >
                <Truck className="w-3.5 h-3.5 text-slate-400" />
                <span>Livraison à domicile</span>
              </button>
            </div>

            {/* Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendText();
              }}
              className="p-3 flex gap-2 shrink-0 bg-white"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Répondez à Alexandre ou posez une question..."
                className="flex-1 bg-slate-100 rounded-xl px-3.5 py-2.5 text-xs font-medium text-slate-900 outline-none focus:ring-2 focus:ring-slate-900"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="bg-slate-900 hover:bg-slate-900 disabled:opacity-50 text-white p-2.5 rounded-xl shadow transition shrink-0 flex items-center justify-center"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};
