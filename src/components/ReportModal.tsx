import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, AlertTriangle, ShieldAlert, CheckCircle } from 'lucide-react';
import { Vehicle } from '../types';

interface ReportModalProps {
  vehicle: Vehicle | null;
  onClose: () => void;
}

export const ReportModal: React.FC<ReportModalProps> = ({ vehicle, onClose }) => {
  const [reason, setReason] = useState('Prix suspect / arnaque potentielle');
  const [details, setDetails] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vehicleId: vehicle.id,
          vehicleTitle: vehicle.title,
          reason,
          details,
        }),
      });
    } catch (err) {
      console.error('Error submitting report:', err);
    }
    setSubmitted(true);
    setTimeout(() => {
      setSubmitted(false);
      onClose();
    }, 2000);
  };

  return (
    <AnimatePresence>
      {vehicle && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 16 }}
            transition={{ type: 'spring', damping: 26, stiffness: 320 }}
            className="bg-white rounded-3xl shadow-2xl w-full max-w-md p-6 relative my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <button onClick={onClose} className="absolute top-4 right-4 p-1.5 text-slate-500 hover:text-slate-800">
              <X className="w-5 h-5" />
            </button>

            {submitted ? (
              <div className="text-center py-8 space-y-3">
                <CheckCircle className="w-12 h-12 text-slate-400 mx-auto" />
                <h3 className="font-extrabold text-base text-slate-900">Signalement bien enregistré</h3>
                <p className="text-xs text-slate-500">
                  Nos équipes de modération et sécurité vont examiner cette annonce dans les plus brefs délais.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="flex items-center gap-2 text-rose-500">
                  <ShieldAlert className="w-6 h-6" />
                  <h3 className="font-extrabold text-base text-slate-900">Signaler une annonce</h3>
                </div>

                <p className="text-xs text-slate-500">
                  Annonce concernée : <span className="font-bold text-slate-800">{vehicle.title}</span>
                </p>

                <div className="space-y-1 text-xs font-bold">
                  <label className="text-slate-700">Motif du signalement</label>
                  <select
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 rounded-xl outline-none"
                  >
                    <option value="Prix suspect / arnaque potentielle">Prix suspect / arnaque potentielle</option>
                    <option value="Photos volées / trompeuses">Photos volées / trompeuses</option>
                    <option value="Vendeur injoignable">Vendeur injoignable</option>
                    <option value="Véhicule déjà vendu">Véhicule déjà vendu</option>
                    <option value="Informations ou kilométrage erroné">Informations ou kilométrage erroné</option>
                  </select>
                </div>

                <div className="space-y-1 text-xs font-bold">
                  <label className="text-slate-700">Détails complémentaires (optionnel)</label>
                  <textarea
                    rows={3}
                    value={details}
                    onChange={(e) => setDetails(e.target.value)}
                    placeholder="Décrivez le problème constaté..."
                    className="w-full p-3 bg-slate-50 rounded-xl outline-none font-normal"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs py-3 rounded-xl shadow transition"
                >
                  Envoyer le signalement
                </button>
              </form>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
