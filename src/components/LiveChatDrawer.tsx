import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Send, Smile, DollarSign, CheckCheck, ShieldCheck, ArrowLeft, Flag, Ban, Lock, CheckCircle2, AlertTriangle, Bell } from 'lucide-react';
import { ChatConversation, ChatMessage, Currency } from '../types';
import { formatPrice } from '../utils/formatters';

/** Émoticônes proposées dans la barre de saisie. */
const EMOJIS = ['😀', '😊', '👍', '🙏', '🚗', '🔥', '✅', '❌', '💰', '📸', '🕒', '👋'];

/** Motifs proposés pour signaler une conversation. */
const REPORT_REASONS = [
  'Arnaque ou tentative de fraude',
  'Harcèlement ou menaces',
  'Spam ou publicité',
  'Contenu inapproprié',
  'Autre',
];

interface LiveChatDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  conversations: ChatConversation[];
  activeConversationId: string | null;
  setActiveConversationId: (id: string) => void;
  currency: Currency;
  onSendMessage: (conversationId: string, text: string, offerAmount?: number) => void;
  onConversationUpdated: (conversation: ChatConversation) => void;
}

export const LiveChatDrawer: React.FC<LiveChatDrawerProps> = ({
  isOpen,
  onClose,
  conversations,
  activeConversationId,
  setActiveConversationId,
  currency,
  onSendMessage,
  onConversationUpdated,
}) => {
  const [messageText, setMessageText] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [offerInputOpen, setOfferInputOpen] = useState(false);
  // Sur petit écran, on affiche la liste puis la conversation, jamais les deux.
  const [showChatOnMobile, setShowChatOnMobile] = useState(false);
  const [offerValue, setOfferValue] = useState<number>(0);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [blockBusy, setBlockBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const [reportBusy, setReportBusy] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [reportSuccess, setReportSuccess] = useState<string | null>(null);
  const [notifyPanelOpen, setNotifyPanelOpen] = useState(false);
  const [notifyMethod, setNotifyMethod] = useState<NonNullable<ChatConversation['notifyMethod']>>('both');
  const [notifyFrequency, setNotifyFrequency] =
    useState<NonNullable<ChatConversation['notifyFrequency']>>('instant');
  const [notifyBusy, setNotifyBusy] = useState(false);
  const [notifyError, setNotifyError] = useState<string | null>(null);
  const [notifyMessage, setNotifyMessage] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messageInputRef = useRef<HTMLInputElement>(null);

  const insertEmoji = (emoji: string) => {
    setMessageText((prev) => (prev && !prev.endsWith(' ') ? `${prev} ${emoji}` : `${prev}${emoji}`));
    setEmojiPickerOpen(false);
    messageInputRef.current?.focus();
  };

  const activeConv = conversations.find((c) => c.id === activeConversationId) || conversations[0];
  const activeConvId = activeConv?.id;
  // Change quand le vendeur répond : la liste des conversations est rafraîchie
  // toutes les 4 s par App.tsx, donc la réponse arrive ici sans rechargement.
  const activeConvLastMessageAt = activeConv?.lastMessageTimestamp;

  const loadMessages = async (conversationId: string) => {
    try {
      const res = await fetch(`/api/chat/conversations/${conversationId}/messages`);
      const data = await res.json();
      // Une erreur serveur ne doit pas casser le rendu de la messagerie.
      if (Array.isArray(data)) setMessages(data);
      else console.error('Error loading chat messages:', data);
    } catch (err) {
      console.error('Error loading chat messages:', err);
    }
  };

  // Chargement à l'ouverture, puis à chaque nouveau message de la conversation.
  useEffect(() => {
    if (activeConvId) loadMessages(activeConvId);
  }, [activeConvId, activeConvLastMessageAt]);

  // État de signalement, de notifications et d'erreur remis à zéro quand on change de conversation.
  useEffect(() => {
    setReportOpen(false);
    setReportReason(REPORT_REASONS[0]);
    setReportDetails('');
    setReportError(null);
    setReportSuccess(null);
    setActionError(null);
    setNotifyPanelOpen(false);
    setNotifyError(null);
    setNotifyMessage(null);
    setNotifyMethod(activeConv?.notifyMethod || 'both');
    setNotifyFrequency(activeConv?.notifyFrequency || 'instant');
  }, [activeConvId]);

  // Filet de sécurité : la conversation ouverte se rafraîchit toute seule.
  useEffect(() => {
    if (!isOpen || !activeConvId) return;
    const timer = window.setInterval(() => loadMessages(activeConvId), 3000);
    return () => window.clearInterval(timer);
  }, [isOpen, activeConvId]);

  // Scroll to bottom on new message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleToggleBlock = async () => {
    if (!activeConv || blockBusy) return;
    setBlockBusy(true);
    setActionError(null);
    try {
      const res = await fetch(
        `/api/chat/conversations/${activeConv.id}/${activeConv.blockedAt ? 'unblock' : 'block'}`,
        { method: 'POST' },
      );
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.id) {
        setActionError(data?.error || 'Action impossible. Réessayez.');
        return;
      }
      onConversationUpdated(data);
      if (data.blockedAt) {
        setOfferInputOpen(false);
        setReportOpen(false);
      }
    } catch {
      setActionError('Action impossible. Vérifiez votre réseau et réessayez.');
    } finally {
      setBlockBusy(false);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || reportBusy) return;
    setReportBusy(true);
    setReportError(null);
    setReportSuccess(null);
    try {
      const res = await fetch(`/api/chat/conversations/${activeConv.id}/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: reportReason, details: reportDetails }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setReportError(data?.error || 'Signalement impossible. Réessayez.');
        return;
      }
      setReportSuccess("Signalement transmis à l'équipe de modération. Merci.");
      setReportOpen(false);
      setReportDetails('');
      setReportReason(REPORT_REASONS[0]);
    } catch {
      setReportError('Signalement impossible. Vérifiez votre réseau et réessayez.');
    } finally {
      setReportBusy(false);
    }
  };

  const handleSaveNotifications = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || notifyBusy) return;
    setNotifyBusy(true);
    setNotifyError(null);
    setNotifyMessage(null);
    try {
      const res = await fetch(`/api/chat/conversations/${activeConv.id}/notifications`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notifyMethod, notifyFrequency }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.id) {
        setNotifyError(data?.error || 'Enregistrement impossible. Réessayez.');
        return;
      }
      onConversationUpdated(data);
      setNotifyMessage('Préférences de notification enregistrées.');
    } catch {
      setNotifyError('Enregistrement impossible. Vérifiez votre réseau et réessayez.');
    } finally {
      setNotifyBusy(false);
    }
  };

  const handleSend = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!messageText.trim() && !offerValue) return;
    if (activeConv?.blockedAt) return;

    if (activeConv) {
      onSendMessage(activeConv.id, messageText, offerValue > 0 ? offerValue : undefined);

      // Optimistic update
      const newMsg: ChatMessage = {
        id: `msg-opt-${Date.now()}`,
        conversationId: activeConv.id,
        // Valeur locale : le serveur remplace l'expéditeur par l'id du compte.
        senderId: 'session-user',
        senderName: activeConv.buyerName,
        senderAvatar: activeConv.buyerAvatar,
        text: messageText,
        timestamp: new Date().toISOString(),
        read: true,
        priceOffer: offerValue > 0 ? { amount: offerValue, status: 'pending' } : undefined,
      };

      setMessages((prev) => [...prev, newMsg]);
      setMessageText('');
      setOfferValue(0);
      setOfferInputOpen(false);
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
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-stretch sm:items-center justify-center p-0 sm:p-4 [@media(max-height:480px)]:p-0 overflow-hidden sm:overflow-y-auto"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 16 }}
            transition={{ type: 'spring', damping: 26, stiffness: 320 }}
            className="bg-white sm:rounded-3xl shadow-2xl w-full max-w-5xl h-full sm:h-[88vh] [@media(max-height:480px)]:h-full [@media(max-height:480px)]:rounded-none flex overflow-hidden my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Left Sidebar: Conversations List */}
            <div className={`${showChatOnMobile ? 'hidden md:flex' : 'flex'} w-full md:w-72 lg:w-80 shrink-0 flex-col bg-slate-50`}>
              {/* Sidebar Header */}
              <div className="p-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
                  <h2 className="font-extrabold text-slate-900 text-base">Messagerie</h2>
                </div>
                <button
                  onClick={onClose}
                  aria-label="Fermer la messagerie"
                  className="p-1.5 md:hidden text-slate-500 hover:text-slate-800"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Conversations Scroll List */}
              <div className="flex-1 overflow-y-auto">
                {conversations.map((conv) => {
                  const isSelected = conv.id === activeConv?.id;
                  return (
                    <button
                      key={conv.id}
                      onClick={() => {
                        setActiveConversationId(conv.id);
                        setShowChatOnMobile(true);
                      }}
                      className={`w-full p-3.5 text-left flex gap-3 transition ${
                        isSelected ? 'bg-white shadow-sm' : 'hover:bg-slate-100'
                      }`}
                    >
                      <div className="relative shrink-0">
                        <img
                          src={conv.vehicleImage}
                          alt=""
                          className="w-12 h-12 rounded-xl object-cover ring-1 ring-slate-300"
                        />
                        {conv.isOnline && (
                          <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 bg-emerald-500 ring-2 ring-white" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex justify-between items-baseline">
                          <h4 className="font-bold text-xs text-slate-900 truncate">{conv.sellerName}</h4>
                          <span className="text-[10px] text-slate-400">
                            {new Date(conv.lastMessageTimestamp).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>

                        <p className="text-[11px] font-medium text-slate-500 truncate mt-0.5">{conv.vehicleTitle}</p>

                        <p className="text-xs text-slate-600 truncate mt-1">
                          {conv.blockedAt && (
                            <span className="inline-block mr-1 text-[9px] font-bold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded">
                              Bloqué
                            </span>
                          )}
                          {conv.lastMessage}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right Active Chat Pane */}
            {activeConv ? (
              <div className={`${showChatOnMobile ? 'flex' : 'hidden md:flex'} flex-1 flex-col bg-white min-w-0`}>
                {/* Chat Header */}
                <div className="shrink-0 p-3 sm:p-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4 bg-slate-50/50 border-b border-slate-100 [@media(max-height:480px)]:flex-row [@media(max-height:480px)]:items-center [@media(max-height:480px)]:justify-between [@media(max-height:480px)]:gap-3 [@media(max-height:480px)]:p-2.5">
                  <div className="flex items-center gap-3 min-w-0 sm:flex-1">
                    <button
                      onClick={() => setShowChatOnMobile(false)}
                      className="md:hidden p-1.5 -ml-1 shrink-0 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100"
                      aria-label="Retour aux conversations"
                    >
                      <ArrowLeft className="w-5 h-5" />
                    </button>
                    <img
                      src={activeConv.sellerAvatar}
                      alt={activeConv.sellerName}
                      className="w-9 h-9 sm:w-10 sm:h-10 shrink-0 rounded-xl object-cover ring-1 ring-slate-200"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <h3 className="font-extrabold text-sm text-slate-900 truncate">{activeConv.sellerName}</h3>
                        <ShieldCheck className="w-4 h-4 shrink-0 text-slate-400" />
                      </div>
                      <p className="text-xs text-slate-500 truncate">
                        Annonce : <span className="font-semibold text-slate-800">{activeConv.vehicleTitle}</span> (
                        {formatPrice(activeConv.vehiclePrice, currency)})
                      </p>
                    </div>
                    <button
                      onClick={onClose}
                      className="sm:hidden p-2 shrink-0 text-slate-500 hover:text-slate-800 rounded-xl hover:bg-slate-100"
                      aria-label="Fermer la messagerie"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setNotifyPanelOpen((open) => !open);
                        setReportOpen(false);
                        setNotifyError(null);
                        setNotifyMessage(null);
                      }}
                      aria-label="Notifications de la conversation"
                      aria-expanded={notifyPanelOpen}
                      title="Notifications de nouveaux messages"
                      className={`p-2 shrink-0 rounded-xl border transition flex items-center gap-1 text-xs font-bold ${
                        notifyPanelOpen
                          ? 'border-sky-200 bg-sky-50 text-sky-700'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <Bell className="w-4 h-4 shrink-0" />
                      <span className="hidden xl:inline">Notifications</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setReportOpen((open) => !open);
                        setNotifyPanelOpen(false);
                        setReportError(null);
                      }}
                      aria-label="Signaler la conversation"
                      aria-expanded={reportOpen}
                      title="Signaler la conversation"
                      className={`p-2 shrink-0 rounded-xl border transition flex items-center gap-1 text-xs font-bold ${
                        reportOpen
                          ? 'border-rose-200 bg-rose-50 text-rose-700'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <Flag className="w-4 h-4 shrink-0" />
                      <span className="hidden lg:inline">Signaler</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleToggleBlock}
                      disabled={blockBusy}
                      aria-label={activeConv.blockedAt ? 'Débloquer le contact' : 'Bloquer le contact'}
                      title={activeConv.blockedAt ? 'Débloquer le contact' : 'Bloquer le contact'}
                      className={`p-2 shrink-0 rounded-xl border transition flex items-center gap-1 text-xs font-bold disabled:opacity-60 ${
                        activeConv.blockedAt
                          ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {activeConv.blockedAt ? (
                        <Lock className="w-4 h-4 shrink-0" />
                      ) : (
                        <Ban className="w-4 h-4 shrink-0" />
                      )}
                      <span className="hidden lg:inline">
                        {blockBusy ? '…' : activeConv.blockedAt ? 'Débloquer' : 'Bloquer'}
                      </span>
                    </button>

                    <button
                      onClick={() => setOfferInputOpen(!offerInputOpen)}
                      disabled={Boolean(activeConv.blockedAt)}
                      className="flex-1 sm:flex-initial whitespace-nowrap bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs px-3 py-2 sm:py-1.5 rounded-xl shadow flex items-center justify-center gap-1 transition disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <DollarSign className="w-3.5 h-3.5 shrink-0" />
                      Proposer un prix
                    </button>

                    <button
                      onClick={onClose}
                      className="hidden sm:flex p-2 shrink-0 text-slate-500 hover:text-slate-800 rounded-xl hover:bg-slate-100"
                      aria-label="Fermer la messagerie"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {/* Réglages de notification des nouveaux messages */}
                {notifyPanelOpen && (
                  <form
                    onSubmit={handleSaveNotifications}
                    className="shrink-0 bg-sky-50 border-b border-sky-100 p-3 sm:p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="flex items-center gap-1.5 text-xs font-bold text-sky-900">
                        <Bell className="w-4 h-4 shrink-0" />
                        Notifications de nouveaux messages
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setNotifyPanelOpen(false);
                          setNotifyError(null);
                          setNotifyMessage(null);
                        }}
                        aria-label="Fermer les notifications"
                        className="p-1 text-sky-700 hover:text-sky-900"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-[11px] text-sky-800">
                      Choisissez comment et quand être prévenu des nouveaux messages de {activeConv.sellerName}.
                      L'e-mail est envoyé à {activeConv.buyerEmail || 'l\'adresse de votre compte'}.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <label className="flex flex-col gap-1 text-[10px] font-bold uppercase tracking-wider text-sky-800">
                        Canal
                        <select
                          aria-label="Canal de notification"
                          value={notifyMethod}
                          onChange={(e) =>
                            setNotifyMethod(e.target.value as NonNullable<ChatConversation['notifyMethod']>)
                          }
                          disabled={notifyBusy}
                          className="px-3 py-2 bg-white rounded-xl text-xs font-semibold text-slate-800 normal-case tracking-normal outline-none border border-sky-100 disabled:opacity-60"
                        >
                          <option value="email">E-mail</option>
                          <option value="app">Application uniquement</option>
                          <option value="both">Les deux (E-mail & Application)</option>
                        </select>
                      </label>
                      <label className="flex flex-col gap-1 text-[10px] font-bold uppercase tracking-wider text-sky-800">
                        Fréquence
                        <select
                          aria-label="Fréquence des notifications"
                          value={notifyFrequency}
                          onChange={(e) =>
                            setNotifyFrequency(
                              e.target.value as NonNullable<ChatConversation['notifyFrequency']>,
                            )
                          }
                          disabled={notifyBusy || notifyMethod === 'app'}
                          className="px-3 py-2 bg-white rounded-xl text-xs font-semibold text-slate-800 normal-case tracking-normal outline-none border border-sky-100 disabled:opacity-60"
                        >
                          <option value="instant">Immédiat</option>
                          <option value="daily">Quotidien (18h)</option>
                          <option value="weekly">Hebdomadaire (lundi 9h)</option>
                        </select>
                      </label>
                    </div>
                    {notifyMethod === 'app' && (
                      <p className="text-[11px] text-sky-800">
                        Application uniquement : aucun e-mail ne sera envoyé pour les nouveaux messages.
                      </p>
                    )}
                    {notifyError && (
                      <p role="alert" className="flex items-start gap-2 text-xs text-red-700 bg-red-50 rounded-xl p-2.5">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        {notifyError}
                      </p>
                    )}
                    {notifyMessage && (
                      <p
                        role="status"
                        className="flex items-center gap-2 text-xs text-emerald-700 bg-emerald-50 rounded-xl p-2.5"
                      >
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        {notifyMessage}
                      </p>
                    )}
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setNotifyPanelOpen(false);
                          setNotifyError(null);
                          setNotifyMessage(null);
                        }}
                        disabled={notifyBusy}
                        className="px-3 py-2 rounded-xl bg-white text-slate-700 text-xs font-bold hover:bg-slate-100 disabled:opacity-60"
                      >
                        Fermer
                      </button>
                      <button
                        type="submit"
                        disabled={notifyBusy}
                        className="px-3 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold hover:bg-sky-700 disabled:opacity-60"
                      >
                        {notifyBusy ? 'Enregistrement…' : 'Enregistrer'}
                      </button>
                    </div>
                  </form>
                )}

                {/* Formulaire de signalement de la conversation */}
                {reportOpen && (
                  <form
                    onSubmit={handleSubmitReport}
                    className="shrink-0 bg-rose-50 border-b border-rose-100 p-3 sm:p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="flex items-center gap-1.5 text-xs font-bold text-rose-900">
                        <Flag className="w-4 h-4 shrink-0" />
                        Signaler cette conversation
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setReportOpen(false);
                          setReportError(null);
                        }}
                        aria-label="Fermer le signalement"
                        className="p-1 text-rose-700 hover:text-rose-900"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-[11px] text-rose-800">
                      Contact concerné : <span className="font-bold">{activeConv.sellerName}</span> — annonce{' '}
                      <span className="font-bold">{activeConv.vehicleTitle}</span>
                    </p>
                    <select
                      aria-label="Motif du signalement"
                      value={reportReason}
                      onChange={(e) => setReportReason(e.target.value)}
                      className="w-full px-3 py-2 bg-white rounded-xl text-xs font-medium text-slate-800 outline-none border border-rose-100"
                    >
                      {REPORT_REASONS.map((reason) => (
                        <option key={reason} value={reason}>
                          {reason}
                        </option>
                      ))}
                    </select>
                    <textarea
                      aria-label="Détails du signalement"
                      rows={2}
                      maxLength={1000}
                      value={reportDetails}
                      onChange={(e) => setReportDetails(e.target.value)}
                      placeholder="Détails complémentaires (optionnel)"
                      className="w-full p-3 bg-white rounded-xl text-xs font-medium text-slate-800 outline-none border border-rose-100 resize-none"
                    />
                    {reportError && (
                      <p role="alert" className="flex items-start gap-2 text-xs text-red-700 bg-red-50 rounded-xl p-2.5">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        {reportError}
                      </p>
                    )}
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setReportOpen(false);
                          setReportError(null);
                        }}
                        disabled={reportBusy}
                        className="px-3 py-2 rounded-xl bg-white text-slate-700 text-xs font-bold hover:bg-slate-100 disabled:opacity-60"
                      >
                        Annuler
                      </button>
                      <button
                        type="submit"
                        disabled={reportBusy}
                        className="px-3 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 disabled:opacity-60"
                      >
                        {reportBusy ? 'Envoi…' : 'Envoyer le signalement'}
                      </button>
                    </div>
                  </form>
                )}

                {reportSuccess && (
                  <p
                    role="status"
                    className="shrink-0 flex items-center gap-2 bg-emerald-50 border-b border-emerald-100 px-4 py-2 text-[11px] font-semibold text-emerald-800"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    {reportSuccess}
                  </p>
                )}

                {activeConv.blockedAt && (
                  <div className="shrink-0 flex flex-col sm:flex-row sm:items-center gap-2 justify-between bg-amber-50 border-b border-amber-100 px-4 py-2.5">
                    <p className="flex items-start gap-2 text-xs text-amber-900">
                      <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                      Vous avez bloqué ce contact. Vous ne pouvez plus lui envoyer de message.
                    </p>
                    <button
                      type="button"
                      onClick={handleToggleBlock}
                      disabled={blockBusy}
                      className="shrink-0 px-3 py-1.5 rounded-xl bg-amber-600 text-white text-[11px] font-bold hover:bg-amber-700 disabled:opacity-60"
                    >
                      {blockBusy ? 'Déblocage…' : 'Débloquer le contact'}
                    </button>
                  </div>
                )}

                {actionError && (
                  <p role="alert" className="shrink-0 text-xs text-red-700 bg-red-50 px-4 py-2.5">
                    {actionError}
                  </p>
                )}

                {/* Offer Input Box Dropdown */}
                {offerInputOpen && !activeConv.blockedAt && (
                  <div className="shrink-0 bg-amber-50 p-4 [@media(max-height:480px)]:p-2.5 flex flex-wrap items-center justify-between gap-3 animate-in slide-in-from-top duration-150">
                    <div className="[@media(max-height:480px)]:hidden">
                      <h4 className="text-xs font-bold text-amber-900">Faire une offre d'achat fermée</h4>
                      <p className="text-[11px] text-amber-700">
                        Prix de l'annonce : {formatPrice(activeConv.vehiclePrice, currency)}
                      </p>
                    </div>

                    <div className="flex w-full sm:w-auto items-center gap-2">
                      <input
                        type="number"
                        value={offerValue || ''}
                        onChange={(e) => setOfferValue(Number(e.target.value))}
                        placeholder="Votre offre (€)"
                        className="flex-1 sm:flex-initial min-w-0 w-full sm:w-32 px-3 py-2 sm:py-1.5 bg-white rounded-xl text-xs font-bold text-slate-900 outline-none"
                      />
                      <button
                        onClick={handleSend}
                        className="shrink-0 whitespace-nowrap bg-amber-600 text-white text-xs font-bold px-4 py-2 sm:py-1.5 rounded-xl shadow"
                      >
                        Envoyer l'offre
                      </button>
                    </div>
                  </div>
                )}

                {/* Messages Stream */}
                <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 space-y-4 bg-slate-50/30">
                  {messages.map((msg) => {
                    // Mes messages : tout ce qui ne vient pas du vendeur de cette annonce.
                    const isMe = msg.senderId !== activeConv.sellerId;
                    return (
                      <div key={msg.id} className={`flex gap-2.5 ${isMe ? 'flex-row-reverse' : 'flex-row'}`}>
                        <img src={msg.senderAvatar} alt="" className="w-8 h-8 rounded-full object-cover mt-1" />

                        <div className={`max-w-[78%] sm:max-w-[75%] min-w-0 space-y-1 ${isMe ? 'items-end' : 'items-start'}`}>
                          {/* Price Offer Card inside message if present */}
                          {msg.priceOffer && (
                            <div className="bg-gradient-to-r from-amber-500 to-orange-500 text-white p-3 rounded-2xl shadow-md text-xs space-y-1 mb-1">
                              <span className="font-extrabold uppercase tracking-wider text-[10px] block opacity-90">
                                Offre de prix transmise
                              </span>
                              <div className="text-base font-black">{formatPrice(msg.priceOffer.amount, currency)}</div>
                            </div>
                          )}

                          {/* Main Message Bubble (absente si le message n'est qu'une offre) */}
                          {msg.text && (
                            <div
                              className={`p-3.5 rounded-2xl text-xs leading-relaxed break-words [overflow-wrap:anywhere] ${
                                isMe
                                  ? 'bg-slate-900 text-white rounded-tr-none shadow-md shadow-slate-900/10'
                                  : 'bg-white text-slate-800 rounded-tl-none shadow-sm'
                              }`}
                            >
                              {msg.text}
                            </div>
                          )}

                          {/* Timestamp & Status */}
                          <div
                            className={`flex items-center gap-1 text-[10px] text-slate-400 ${isMe ? 'justify-end' : 'justify-start'}`}
                          >
                            <span>
                              {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                            {isMe && <CheckCheck className="w-3 h-3 text-slate-400" />}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </div>

                {/* Input Message Footer */}
                {activeConv.blockedAt ? (
                  <div className="shrink-0 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-4 bg-amber-50/60 border-t border-amber-100 text-center">
                    <p className="flex items-center justify-center gap-2 text-xs font-semibold text-amber-900">
                      <Lock className="w-4 h-4 shrink-0" />
                      Contact bloqué — débloquez-le pour reprendre la conversation.
                    </p>
                  </div>
                ) : (
                <form onSubmit={handleSend} className="shrink-0 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-3 [@media(max-height:480px)]:py-2 bg-white flex items-center gap-2 border-t border-slate-100">
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() => setEmojiPickerOpen((open) => !open)}
                      aria-label="Insérer un émoticône"
                      aria-expanded={emojiPickerOpen}
                      className={`p-2.5 rounded-xl transition hover:bg-slate-100 ${emojiPickerOpen ? 'text-slate-900 bg-slate-100' : 'text-slate-500 hover:text-slate-900'}`}
                    >
                      <Smile className="w-4 h-4" />
                    </button>

                    {emojiPickerOpen && (
                      <div className="absolute bottom-full left-0 mb-2 w-52 p-2 bg-white rounded-2xl shadow-xl grid grid-cols-6 gap-1 z-20">
                        {EMOJIS.map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => insertEmoji(emoji)}
                            aria-label={`Émoticône ${emoji}`}
                            className="text-lg leading-none p-1.5 rounded-lg hover:bg-slate-100 transition"
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <input
                    ref={messageInputRef}
                    type="text"
                    placeholder="Rédiger votre message au vendeur..."
                    value={messageText}
                    onChange={(e) => setMessageText(e.target.value)}
                    className="flex-1 min-w-0 bg-slate-100 rounded-2xl px-4 py-3 text-xs font-medium text-slate-900 outline-none focus:ring-2 focus:ring-slate-900"
                  />

                  <button
                    type="submit"
                    className="bg-slate-900 hover:bg-slate-800 text-white p-3 rounded-2xl shadow-md shadow-slate-900/20 transition hover:scale-105 active:scale-95"
                  >
                    <Send className="w-4 h-4 stroke-[2.5]" />
                  </button>
                </form>
                )}
              </div>
            ) : (
              <div className="hidden md:flex flex-1 items-center justify-center text-slate-400 text-xs">
                Sélectionnez une conversation
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
