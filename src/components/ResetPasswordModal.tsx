import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Lock, KeyRound, CheckCircle2, AlertCircle, LogIn } from 'lucide-react';
import { resetPasswordWithToken } from '../lib/authClient';

interface ResetPasswordModalProps {
  /** Jeton lu dans l'URL, ou null si l'URL n'est pas un lien de réinitialisation. */
  token: string | null;
  onClose: () => void;
  /** Ouvre la fenêtre de connexion après un changement réussi. */
  onRequestSignIn?: () => void;
}

export const ResetPasswordModal: React.FC<ResetPasswordModalProps> = ({ token, onClose, onRequestSignIn }) => {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const reset = () => {
    setPassword('');
    setConfirmation('');
    setError(null);
    setDone(false);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!token) return;
    if (password.length < 8) {
      setError('Le mot de passe doit contenir au moins 8 caractères.');
      return;
    }
    if (password !== confirmation) {
      setError('Les deux mots de passe ne sont pas identiques.');
      return;
    }

    setError(null);
    setBusy(true);
    try {
      const result = await resetPasswordWithToken(token, password);
      if (result?.error) {
        setError(
          result.error.message
            ? `Changement impossible : ${result.error.message}`
            : 'Le lien est invalide ou expiré. Demandez un nouvel e-mail.',
        );
        return;
      }
      setDone(true);
      setPassword('');
      setConfirmation('');
    } catch {
      setError('Changement impossible. Vérifiez votre réseau et réessayez.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {token && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 p-5 bg-slate-50">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-slate-900 text-amber-400">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900">Nouveau mot de passe</h3>
                  <p className="text-xs text-slate-500">Choisissez un mot de passe de 8 caractères minimum</p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg"
                aria-label="Fermer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5">
              {done ? (
                <div className="space-y-4">
                  <p className="flex items-start gap-2 text-sm text-emerald-700 bg-emerald-50 rounded-xl p-3">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    Mot de passe mis à jour. Vous pouvez maintenant vous connecter.
                  </p>
                  <button
                    type="button"
                    onClick={onRequestSignIn || onClose}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-bold hover:bg-slate-800"
                  >
                    <LogIn className="w-4 h-4" />
                    Se connecter
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-3">
                  <label className="block">
                    <span className="text-xs font-bold text-slate-700">Nouveau mot de passe</span>
                    <div className="mt-1 flex items-center gap-2 rounded-xl px-3 py-2">
                      <Lock className="w-4 h-4 text-slate-400" />
                      <input
                        type="password required"
                        minLength={8}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        autoComplete="new-password"
                        placeholder="8 caractères minimum"
                        className="w-full text-sm outline-none"
                      />
                    </div>
                  </label>

                  <label className="block">
                    <span className="text-xs font-bold text-slate-700">Confirmer le mot de passe</span>
                    <div className="mt-1 flex items-center gap-2 rounded-xl px-3 py-2">
                      <Lock className="w-4 h-4 text-slate-400" />
                      <input
                        type="password required"
                        minLength={8}
                        value={confirmation}
                        onChange={(e) => setConfirmation(e.target.value)}
                        autoComplete="new-password"
                        placeholder="Répétez le mot de passe"
                        className="w-full text-sm outline-none"
                      />
                    </div>
                  </label>

                  {error && (
                    <p className="flex items-start gap-2 text-xs text-red-700 bg-red-50 rounded-xl p-3">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-bold hover:bg-slate-800 disabled:opacity-60"
                  >
                    {busy ? 'Enregistrement…' : 'Enregistrer le mot de passe'}
                  </button>

                  <button
                    type="button"
                    onClick={onClose}
                    className="w-full text-xs font-bold text-slate-500 hover:text-slate-700"
                  >
                    Annuler
                  </button>
                </form>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default ResetPasswordModal;
