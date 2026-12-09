import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  HelpCircle,
  ChevronDown,
  Search,
  CheckCircle2,
  ThumbsUp,
  ThumbsDown,
  Bot,
  MessageSquare,
  ShieldCheck,
  Tag,
  CreditCard,
  Car,
  Award,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';

export interface FAQItem {
  id: string;
  question: string;
  answer: string;
  category: 'achat' | 'vente' | 'garantie' | 'financement' | 'grautomobile_plus';
  order: number;
  status: 'published' | 'draft';
  updatedAt?: string;
}

interface FAQSectionProps {
  className?: string;
  onOpenChat?: () => void;
  onOpenAIChatbot?: () => void;
}

export const FAQSection: React.FC<FAQSectionProps> = ({ className = '', onOpenChat, onOpenAIChatbot }) => {
  const [faqs, setFaqs] = useState<FAQItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [openIds, setOpenIds] = useState<string[]>(['faq-001']);
  const [feedback, setFeedback] = useState<Record<string, 'up' | 'down'>>({});

  const fetchFaqs = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/faqs');
      if (!res.ok) throw new Error('Erreur lors de la récupération des questions FAQ');
      const data = await res.json();
      setFaqs(data.faqs || []);
    } catch (err: any) {
      console.warn('FAQ fetch error, using local fallback:', err);
      // Dynamic client fallback
      setFaqs([
        {
          id: 'faq-001',
          question: "Comment fonctionne la garantie de livraison et d'inspection GRAUTOMOBILE ?",
          answer:
            "Chaque véhicule vérifié sur GRAUTOMOBILE bénéficie d'une inspection mécanique sur 110 points de contrôle effectuée par nos experts indépendants. Vous profitez d'un essai de 14 jours ou 1 000 km satisfait ou 100% remboursé.",
          category: 'achat',
          order: 1,
          status: 'published',
        },
        {
          id: 'faq-002',
          question: 'Quels sont les documents nécessaires pour vendre mon véhicule sur GRAUTOMOBILE ?',
          answer:
            "Pour mettre votre voiture en vente, munissez-vous de la carte grise (certificat d'immatriculation), du contrôle technique de moins de 6 mois, du carnet d'entretien et du certificat de non-gage.",
          category: 'vente',
          order: 2,
          status: 'published',
        },
        {
          id: 'faq-003',
          question: 'Puis-je simuler et souscrire un financement ou un crédit auto directement en ligne ?',
          answer:
            "Oui ! Notre simulateur intégré vous permet de calculer immédiatement vos mensualités et d'obtenir un accord de principe personnalisé en moins de 3 minutes avec nos partenaires bancaires GRAUTOMOBILE Finance.",
          category: 'financement',
          order: 3,
          status: 'published',
        },
        {
          id: 'faq-004',
          question: 'Que couvre la garantie mécanique GRAUTOMOBILE de 6 à 24 mois ?',
          answer:
            'La garantie GRAUTOMOBILE couvre les pannes mécaniques, électriques et électroniques principales (moteur, boîte de vitesses, pont, turbocompresseur, circuit de freinage) sans franchise.',
          category: 'garantie',
          order: 4,
          status: 'published',
        },
        {
          id: 'faq-005',
          question: "Qu'est-ce que le service Vente Express GRAUTOMOBILE Pro ?",
          answer:
            "Le service Vente Express permet à GRAUTOMOBILE de prendre en charge l'intégralité de la vente de votre véhicule : photos professionnelles, publication multicanale, visites et paiement garanti sous 48h.",
          category: 'grautomobile_plus',
          order: 5,
          status: 'published',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFaqs();
  }, []);

  const toggleAccordion = (id: string) => {
    setOpenIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const handleFeedback = (id: string, type: 'up' | 'down') => {
    setFeedback((prev) => ({ ...prev, [id]: type }));
  };

  // Categories config
  const categories = [
    { id: 'all', label: 'Toutes les questions', icon: HelpCircle },
    { id: 'achat', label: 'Acheter un véhicule', icon: Car },
    { id: 'vente', label: 'Vendre mon auto', icon: Tag },
    { id: 'garantie', label: 'Garanties & Inspections', icon: ShieldCheck },
    { id: 'financement', label: 'Crédit & Financement', icon: CreditCard },
    { id: 'grautomobile_plus', label: 'Services GRAUTOMOBILE Plus', icon: Award },
  ];

  // Filtered FAQs
  const filteredFaqs = faqs.filter((faq) => {
    const matchesCategory = selectedCategory === 'all' || faq.category === selectedCategory;
    const matchesSearch =
      faq.question.toLowerCase().includes(searchQuery.toLowerCase()) ||
      faq.answer.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  return (
    <section id="faq-section" className={`w-full py-12 bg-white transition-colors ${className}`}>
      <div className="max-w-5xl mx-auto px-4 space-y-8">
        {/* Header Section */}
        <div className="text-center space-y-3 max-w-2xl mx-auto">
          <span className="inline-flex items-center gap-1.5 text-slate-700 text-xs font-medium uppercase tracking-wider">
            <HelpCircle className="w-3.5 h-3.5 text-slate-600" />
            Foire Aux Questions
          </span>
          <h2 className="text-2xl sm:text-3xl font-medium text-slate-900 tracking-tight">
            Toutes vos questions sur GRAUTOMOBILE
          </h2>
          <p className="text-sm text-slate-600 font-light">
            Retrouvez rapidement des réponses claires sur le processus d'achat, de vente, les garanties et le
            financement.
          </p>
        </div>

        {/* Search Bar & Category Filters */}
        <div className="space-y-4">
          {/* Search Input */}
          <div className="relative max-w-md mx-auto">
            <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher une question (ex: garantie, financement, carte grise...)"
              className="w-full bg-slate-50 text-slate-900 text-sm font-normal pl-11 pr-4 py-3 rounded-2xl shadow-xs focus:ring-2 focus:ring-slate-900/10 focus:bg-white outline-none transition placeholder-slate-400"
            />
          </div>

          {/* Category Tabs */}
          <div className="flex items-center justify-center flex-wrap gap-2 pt-2">
            {categories.map((cat) => {
              const Icon = cat.icon;
              const isActive = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-normal transition ${
                    isActive ? 'bg-slate-900 text-white shadow-xs' : 'bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-slate-500'}`} />
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Accordion FAQ List */}
        {loading ? (
          <div className="p-8 text-center space-y-3">
            <RefreshCw className="w-6 h-6 text-slate-600 animate-spin mx-auto" />
            <p className="text-xs font-normal text-slate-500">Chargement des questions fréquentes...</p>
          </div>
        ) : filteredFaqs.length === 0 ? (
          <div className="bg-white p-8 rounded-2xl text-center space-y-3 max-w-md mx-auto">
            <AlertCircle className="w-8 h-8 text-slate-400 mx-auto" />
            <h3 className="text-sm font-medium text-slate-900">Aucune question trouvée</h3>
            <p className="text-xs text-slate-500 font-light">
              Essayez de modifier votre recherche ou sélectionnez une autre catégorie.
            </p>
            <button
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('all');
              }}
              className="text-xs font-normal text-slate-800 hover:underline"
            >
              Réinitialiser les filtres
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredFaqs.map((faq) => {
              const isOpen = openIds.includes(faq.id);
              const isHelpful = feedback[faq.id];

              return (
                <div
                  key={faq.id}
                  className={`bg-white rounded-2xl overflow-hidden shadow-xs transition-all ${
                    isOpen ? 'ring-1 ring-slate-900/5 shadow-sm' : ''
                  }`}
                >
                  {/* Accordion Header Trigger */}
                  <button
                    onClick={() => toggleAccordion(faq.id)}
                    className="w-full text-left p-4 sm:p-5 flex items-center justify-between gap-4 font-semibold text-slate-950 text-sm sm:text-base focus:outline-none hover:bg-slate-50/70 transition-colors"
                  >
                    <span className="flex items-start gap-3">
                      <span className="text-slate-900 font-bold text-[11px] px-2.5 py-1 rounded-lg bg-slate-100 uppercase tracking-wider shrink-0 mt-0.5">
                        {faq.category}
                      </span>
                      <span className="leading-snug text-slate-950 font-semibold">{faq.question}</span>
                    </span>

                    <motion.span
                      animate={{ rotate: isOpen ? 180 : 0 }}
                      transition={{ duration: 0.2 }}
                      className="p-2 rounded-full bg-slate-100 text-slate-900 shrink-0"
                    >
                      <ChevronDown className="w-4 h-4" />
                    </motion.span>
                  </button>

                  {/* Accordion Body */}
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        key={`faq-body-${faq.id}`}
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.25, ease: 'easeInOut' }}
                      >
                        <div className="px-5 pb-5 pt-3 text-sm text-slate-800 leading-relaxed space-y-4 font-normal bg-slate-50/40">
                          <p className="text-slate-800 text-sm leading-relaxed">{faq.answer}</p>

                          {/* Helpfulness Feedback Row */}
                          <div className="flex items-center justify-between pt-3 text-xs text-slate-600 font-medium">
                            <span>Cette réponse vous a-t-elle été utile ?</span>
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => handleFeedback(faq.id, 'up')}
                                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold text-xs transition ${
                                  isHelpful === 'up'
                                    ? 'bg-emerald-600 text-white shadow-xs'
                                    : 'bg-white hover:bg-slate-100 text-slate-800 shadow-2xs'
                                }`}
                              >
                                <ThumbsUp className="w-3.5 h-3.5" />
                                <span>Oui</span>
                              </button>
                              <button
                                onClick={() => handleFeedback(faq.id, 'down')}
                                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold text-xs transition ${
                                  isHelpful === 'down'
                                    ? 'bg-rose-600 text-white shadow-xs'
                                    : 'bg-white hover:bg-slate-100 text-slate-800 shadow-2xs'
                                }`}
                              >
                                <ThumbsDown className="w-3.5 h-3.5" />
                                <span>Non</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        )}

        {/* Contact Prompt Footer Box */}
        <div className="bg-gradient-to-r from-slate-900 to-slate-800 text-white p-6 rounded-3xl shadow-xl flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="space-y-1 text-center sm:text-left">
            <h4 className="text-base font-extrabold flex items-center justify-center sm:justify-start gap-2">
              <HelpCircle className="w-4 h-4 text-slate-400" />
              Vous ne trouvez pas la réponse à votre question ?
            </h4>
            <p className="text-xs text-slate-300">
              Posez directement vos questions à notre conseiller virtuel AutoBot ou échangez en direct avec notre
              équipe.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {onOpenAIChatbot && (
              <button
                onClick={onOpenAIChatbot}
                className="bg-zinc-800 hover:bg-zinc-700 text-white font-bold text-xs px-4 py-2.5 rounded-xl transition flex items-center gap-1.5 shadow"
              >
                <Bot className="w-4 h-4 text-slate-400" />
                <span>Conseiller AutoBot</span>
              </button>
            )}

            {onOpenChat && (
              <button
                onClick={onOpenChat}
                className="bg-slate-700 hover:bg-slate-600 text-white font-bold text-xs px-4 py-2.5 rounded-xl transition flex items-center gap-1.5"
              >
                <MessageSquare className="w-4 h-4" />
                <span>Chattez avec un conseiller</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

export default FAQSection;
