import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Star, MessageSquareHeart, Send, CheckCircle2 } from 'lucide-react';
import { Role, UserFeedback } from '../types';
import { submitFeedback } from '../services/clientState';
import { ModalActions } from './ModalActions';

interface FeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
  userRole?: Role;
  onFeedbackSubmitted?: (feedback: UserFeedback) => void;
}

const RATING_DESCRIPTIONS = ['', 'À améliorer 😕', 'Passable 😐', 'Bien 🙂', 'Très bien ! 😃', 'Exceptionnel ! 🤩'];

const PRESET_COMMENTS = [
  '⚡ Navigation très fluide et rapide',
  '🚗 Excellent choix de véhicules certifiés',
  '💎 Tarifs et options de financement clairs',
  '🔍 Filtres de recherche précis et intuitifs',
  '🤝 Expérience globale agréable et rassurante',
];

export const FeedbackModal: React.FC<FeedbackModalProps> = ({
  isOpen,
  onClose,
  userRole = 'buyer',
  onFeedbackSubmitted,
}) => {
  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [comment, setComment] = useState<string>('');
  const [selectedCategory] = useState<'general' | 'navigation' | 'catalog' | 'pricing' | 'speed'>(
    'general',
  );
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isSubmitted, setIsSubmitted] = useState<boolean>(false);

  // Remise à zéro de l'état à chaque ouverture.
  useEffect(() => {
    if (isOpen) {
      setIsSubmitted(false);
      setIsSubmitting(false);
    }
  }, [isOpen]);

  // Handle escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const currentDisplayRating = hoverRating || rating;

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (rating === 0) return;

    setIsSubmitting(true);

    const newFeedback: UserFeedback = {
      id: 'fb_' + Date.now(),
      rating,
      comment: comment.trim() || 'Avis positif sur la plateforme',
      role: userRole,
      category: selectedCategory,
      createdAt: new Date().toISOString(),
    };

    // Store in localStorage (cache local) et côté serveur
    try {
      const stored = localStorage.getItem('grauto_user_feedbacks');
      const list: UserFeedback[] = stored ? JSON.parse(stored) : [];
      list.unshift(newFeedback);
      localStorage.setItem('grauto_user_feedbacks', JSON.stringify(list.slice(0, 50)));
    } catch {
      // Ignore storage errors
    }
    void submitFeedback(newFeedback).catch(() => {});

    setTimeout(() => {
      setIsSubmitting(false);
      setIsSubmitted(true);
      if (onFeedbackSubmitted) {
        onFeedbackSubmitted(newFeedback);
      }
    }, 450);
  };

  const handlePresetClick = (preset: string) => {
    setComment(preset);
  };

  return (
    <AnimatePresence>
      <div
        id="feedback-modal-backdrop"
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <motion.div
          id="feedback-modal-container"
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          transition={{ duration: 0.2 }}
          className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden relative"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 bg-slate-50/70">
            <div className="flex items-center space-x-2.5 rtl:space-x-reverse">
              <div className="w-8 h-8 rounded-xl bg-slate-900 text-white flex items-center justify-center shadow-xs">
                <MessageSquareHeart className="w-4 h-4 text-slate-400" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Votre avis sur GRAUTOMOBILE</h3>
                <p className="text-[11px] text-slate-500 font-light">Aidez-nous à perfectionner votre expérience</p>
              </div>
            </div>

            <button
              id="close-feedback-modal-btn"
              onClick={onClose}
              className="w-8 h-8 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 flex items-center justify-center transition"
              title="Fermer "
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Body */}
          <div className="p-6">
            {!isSubmitted ? (
              <form onSubmit={handleSubmit} className="space-y-5">
                {/* Rating Stars Selection */}
                <div className="text-center space-y-2 py-1">
                  <span className="text-xs text-slate-500 font-medium block">
                    Comment évaluez-vous votre visite aujourd'hui ?
                  </span>

                  <div
                    id="feedback-star-rating-group"
                    className="flex items-center justify-center space-x-2 rtl:space-x-reverse py-1"
                    onMouseLeave={() => setHoverRating(0)}
                  >
                    {[1, 2, 3, 4, 5].map((starNum) => {
                      const isFilled = starNum <= currentDisplayRating;
                      return (
                        <button
                          key={starNum}
                          type="button"
                          id={`feedback-star-${starNum}`}
                          onClick={() => setRating(starNum)}
                          onMouseEnter={() => setHoverRating(starNum)}
                          className="p-1.5 focus:outline-none transition-transform hover:scale-115 active:scale-95"
                          title={`${starNum} étoile${starNum > 1 ? 's' : ''}`}
                        >
                          <Star
                            className={`w-7 h-7 sm:w-8 sm:h-8 transition-colors duration-150 ${
                              isFilled
                                ? 'text-amber-400 fill-amber-400 drop-shadow-xs'
                                : 'text-slate-200 fill-transparent'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>

                  <p className="text-xs font-semibold text-slate-700 min-h-[18px]">
                    {RATING_DESCRIPTIONS[currentDisplayRating] || 'Sélectionnez une note'}
                  </p>
                </div>

                {/* Quick Comment Input */}
                <div className="space-y-2">
                  <label htmlFor="feedback-comment-input" className="block text-xs font-medium text-slate-700">
                    Un commentaire ou suggestion en une ligne :
                  </label>
                  <div className="relative">
                    <input
                      id="feedback-comment-input"
                      type="text"
                      maxLength={180}
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder="Ex: Site très rapide, recherche simple et claire..."
                      className="w-full text-xs sm:text-sm px-3.5 py-2.5 bg-slate-50 rounded-xl focus:bg-white focus:ring-2 focus:ring-slate-900/10 outline-none transition"
                    />
                    {comment && (
                      <span className="absolute right-3 top-2.5 text-[10px] text-slate-400">{comment.length}/180</span>
                    )}
                  </div>
                </div>

                {/* Quick Suggestion Chips */}
                <div className="space-y-1.5">
                  <span className="text-[11px] text-slate-400 font-normal block">Suggestions rapides en 1 clic :</span>
                  <div className="flex flex-wrap gap-1.5">
                    {PRESET_COMMENTS.map((preset, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handlePresetClick(preset)}
                        className="text-[11px] bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1 rounded-lg transition text-left cursor-pointer active:scale-98"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Action Buttons */}
                <ModalActions
                  className="pt-2"
                  actions={[
                    {
                      key: 'cancel',
                      label: 'Annuler',
                      onClick: onClose,
                      variant: 'ghost',
                    },
                    {
                      key: 'submit',
                      label: isSubmitting ? 'Envoi en cours...' : 'Envoyer mon avis',
                      type: 'submit',
                      variant: 'primary',
                      icon: <Send className="h-3.5 w-3.5" />,
                      loading: isSubmitting,
                      disabled: rating === 0,
                    },
                  ]}
                />
              </form>
            ) : (
              /* Success State */
              <div className="text-center py-6 space-y-4">
                <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-xs">
                  <CheckCircle2 className="w-7 h-7" />
                </div>

                <div className="space-y-1">
                  <h4 className="text-base font-semibold text-slate-900">Merci pour votre retour !</h4>
                  <p className="text-xs text-slate-500 max-w-xs mx-auto">
                    Votre avis ({rating}/5 étoiles) a bien été pris en compte pour améliorer la plateforme.
                  </p>
                </div>

                <div className="pt-2">
                  <button
                    id="close-feedback-success-btn"
                    onClick={onClose}
                    className="px-6 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium rounded-xl transition shadow-xs"
                  >
                    Fermer
                  </button>
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
