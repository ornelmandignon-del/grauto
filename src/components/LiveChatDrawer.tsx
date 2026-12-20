import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Send, Smile, DollarSign, CheckCheck, ShieldCheck, ArrowLeft } from 'lucide-react';
import { ChatConversation, ChatMessage, Currency } from '../types';
import { formatPrice } from '../utils/formatters';

/** Émoticônes proposées dans la barre de saisie. */
const EMOJIS = ['😀', '😊', '👍', '🙏', '🚗', '🔥', '✅', '❌', '💰', '📸', '🕒', '👋'];

interface LiveChatDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  conversations: ChatConversation[];
  activeConversationId: string | null;
  setActiveConversationId: (id: string) => void;
  currency: Currency;
  onSendMessage: (conversationId: string, text: string, offerAmount?: number) => void;
}

export const LiveChatDrawer: React.FC<LiveChatDrawerProps> = ({
  isOpen,
  onClose,
  conversations,
  activeConversationId,
  setActiveConversationId,
  currency,
  onSendMessage,
}) => {
  const [messageText, setMessageText] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [offerInputOpen, setOfferInputOpen] = useState(false);
  // Sur petit écran, on affiche la liste puis la conversation, jamais les deux.
  const [showChatOnMobile, setShowChatOnMobile] = useState(false);
  const [offerValue, setOfferValue] = useState<number>(0);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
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

  const handleSend = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!messageText.trim() && !offerValue) return;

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

                        <p className="text-xs text-slate-600 truncate mt-1">{conv.lastMessage}</p>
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
                      onClick={() => setOfferInputOpen(!offerInputOpen)}
                      className="flex-1 sm:flex-initial whitespace-nowrap bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs px-3 py-2 sm:py-1.5 rounded-xl shadow flex items-center justify-center gap-1 transition"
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

                {/* Offer Input Box Dropdown */}
                {offerInputOpen && (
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
