import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Send,
  Cpu,
  Bot,
  User,
  ChevronRight,
  ShieldCheck,
  Search,
  Truck,
} from 'lucide-react';
import { Currency, Vehicle } from '../types';
import { formatPrice } from '../utils/formatters';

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
}

const FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=1200&q=80';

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
  const [focusVehicle, setFocusVehicle] = useState<Vehicle | null>(selectedVehicle || null);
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

  // Message d'accueil : assistant d'information uniquement (aucune vente, aucun paiement).
  useEffect(() => {
    const target = selectedVehicle || focusVehicle || vehicles[0];
    setFocusVehicle(target || null);

    const initMsgText = target
      ? `Bonjour. Je suis l'assistant d'information GRAUTOMOBILE.\n\nJe peux vous renseigner sur la ${target.title} (${formatPrice(target.price, currency)}) : caractéristiques, équipements, garantie indiquée dans l'annonce, historique du prix ou mise en relation avec le vendeur.\n\nJe ne réalise aucune vente, aucun encaissement et n'émets aucun document contractuel. Que souhaitez-vous savoir ?`
      : `Bonjour. Je suis l'assistant d'information GRAUTOMOBILE.\n\nJe réponds à vos questions sur les véhicules du catalogue et je vous mets en relation avec les vendeurs. Je ne réalise aucune vente, aucun encaissement et n'émets aucun document contractuel. Que recherchez-vous aujourd'hui ?`;

    setMessages([
      {
        id: getMsgId('ai'),
        sender: 'ai',
        text: initMsgText,
      },
    ]);
  }, [selectedVehicle?.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const handleSendText = async (customText?: string) => {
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
        }),
      });

      const data = await res.json();

      const aiMsg: ChatbotMsg = {
        id: getMsgId('ai'),
        sender: 'ai',
        text:
          cleanText(data.reply) ||
          "Je reste à votre disposition pour répondre à vos questions sur les véhicules du catalogue.",
        suggestedVehicles: data.suggestedVehicles,
      };

      setMessages((prev) => [...prev, aiMsg]);
    } catch (err) {
      console.error('Chatbot error:', err);
      setMessages((prev) => [
        ...prev,
        {
          id: getMsgId('ai'),
          sender: 'ai',
          text: "L'assistant est momentanément indisponible. Réessayez dans quelques instants.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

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
                      <h3 className="font-extrabold text-sm text-white">Alexandre - Assistant GRAUTOMOBILE</h3>
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
                    </div>
                    <span className="text-[10px] text-slate-400 flex items-center gap-1">
                      <Cpu className="w-3 h-3 text-slate-400" />
                      Assistant d'information — véhicules, garanties et vendeurs
                    </span>
                  </div>
                </div>

                <button
                  onClick={onClose}
                  aria-label="Fermer l'assistant"
                  className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-white/10 transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Focus Vehicle Header Card if present */}
            {focusVehicle && (
              <div className="bg-slate-50 p-3 flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={focusVehicle.images?.[0] || FALLBACK_IMAGE}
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

                  <div className="space-y-2 max-w-[85%] min-w-0">
                    <div
                      className={`p-3.5 rounded-2xl leading-relaxed font-medium whitespace-pre-line break-words [overflow-wrap:anywhere] ${
                        msg.sender === 'user'
                          ? 'bg-slate-900 text-white rounded-tr-none shadow-md'
                          : 'bg-slate-100 text-slate-800 rounded-tl-none shadow-sm'
                      }`}
                    >
                      {cleanText(msg.text)}
                    </div>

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
                              src={v.images?.[0] || FALLBACK_IMAGE}
                              alt=""
                              className="w-10 h-10 rounded-lg object-cover shrink-0"
                            />
                            <div className="flex-1 min-w-0">
                              <h5 className="font-bold text-slate-900 truncate text-[11px]">{v.title}</h5>
                              <p className="text-slate-900 font-extrabold text-[10px]">
                                {formatPrice(v.price, currency)}
                              </p>
                            </div>
                            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {loading && (
                <div className="flex items-center gap-2 text-slate-400 text-xs font-medium p-2 bg-slate-100 rounded-xl w-fit">
                  <Cpu className="w-4 h-4 animate-spin text-slate-400" />
                  <span>Alexandre rédige sa réponse...</span>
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
                onClick={() => handleSendText('Comment contacter le vendeur du véhicule ?')}
                className="flex items-center gap-1.5 whitespace-nowrap text-slate-600 hover:text-slate-900 underline decoration-slate-300 underline-offset-2"
              >
                <Truck className="w-3.5 h-3.5 text-slate-400" />
                <span>Contact vendeur</span>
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
                placeholder="Posez une question sur un véhicule..."
                className="flex-1 min-w-0 bg-slate-100 rounded-xl px-3.5 py-2.5 text-xs font-medium text-slate-900 outline-none focus:ring-2 focus:ring-slate-900"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                aria-label="Envoyer le message"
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
