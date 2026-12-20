import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Cloud,
  Mail,
  Lock,
  User as UserIcon,
  RefreshCw,
  LogOut,
  Check,
  ShieldCheck,
  AlertCircle,
  Download,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { authClient, useAccountSession, requestPasswordResetEmail, resendVerificationEmail } from '../lib/authClient';
import { promptPwaInstall, subscribePwaInstall } from '../utils/pwa';
import { currentMode, detectPlatform, GUIDES, type Mode as InstallMode, type Platform } from './InstallAppCard';
import { fetchAccountFavorites } from '../services/accountFavorites';
import { passwordResetRedirectUrl } from '../utils/passwordResetLink';

/** Délai minimal entre deux demandes de renvoi de l'e-mail de confirmation. */
const RESEND_COOLDOWN_SECONDS = 60;

interface AccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  favoritesCount: number;
  onTriggerManualSync: () => Promise<void>;
  isSyncingRemote?: boolean;
  /** Remplace les favoris locaux par ceux du compte après connexion. */
  onRemoteFavorites: (favoriteIds: string[]) => void;
  /** Compte administrateur : accès au tableau de bord depuis le panneau Compte. */
  isAdmin?: boolean;
  onOpenDashboard?: () => void;
}

function translateAuthError(message?: string): string {
  const text = (message || '').toLowerCase();
  if (text.includes('invalid email or password')) return 'E-mail ou mot de passe incorrect.';
  if (text.includes('already exists') || text.includes('user already')) return 'Un compte existe déjà avec cet e-mail.';
  if (text.includes('password') && text.includes('length'))
    return 'Le mot de passe doit contenir au moins 8 caractères.';
  if (text.includes('invalid email')) return 'Adresse e-mail invalide.';
  if (text.includes('rate') || text.includes('too many')) return 'Trop de tentatives. Réessayez dans une minute.';
  return 'Une erreur est survenue. Réessayez.';
}

export const AccountModal: React.FC<AccountModalProps> = ({
  isOpen,
  onClose,
  favoritesCount,
  onTriggerManualSync,
  isSyncingRemote = false,
  onRemoteFavorites,
  isAdmin = false,
  onOpenDashboard,
}) => {
  const { data: session, isPending } = useAccountSession();

  const [mode, setMode] = useState<'signin' | 'signup' | 'forgot'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [signedInNotice, setSignedInNotice] = useState<string | null>(null);
  const [accountMessage, setAccountMessage] = useState<string | null>(null);
  const [accountError, setAccountError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [resetRequestMessage, setResetRequestMessage] = useState<string | null>(null);
  const [verificationMessage, setVerificationMessage] = useState<string | null>(null);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [verificationSending, setVerificationSending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [mailStatus, setMailStatus] = useState<{ configured: boolean; issue: string | null } | null>(null);
  const [installMode, setInstallMode] = useState<InstallMode>(currentMode);
  const [platform] = useState<Platform>(detectPlatform);
  const [installingApp, setInstallingApp] = useState(false);
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const installBusyRef = useRef(false);
  const lastInstallGuideToggleRef = useRef(0);

  // Mêmes règles que la carte « Installer l'application » : masquée si installée,
  // boîte native si disponible, guide sinon.
  useEffect(() => {
    const refresh = () => setInstallMode(currentMode());
    refresh();
    return subscribePwaInstall(refresh);
  }, []);

  const handleInstallApp = async () => {
    // Bloque un second clic tant que la boîte native est ouverte.
    if (installBusyRef.current) return;
    if (installMode === 'guide') {
      // Ignore le second clic d'un double-clic rapide : le guide reste ouvert.
      const now = Date.now();
      if (now - lastInstallGuideToggleRef.current < 400) return;
      lastInstallGuideToggleRef.current = now;
      setShowInstallGuide((v) => !v);
      return;
    }
    installBusyRef.current = true;
    setInstallingApp(true);
    try {
      await promptPwaInstall();
    } finally {
      installBusyRef.current = false;
      setInstallingApp(false);
      setInstallMode(currentMode());
    }
  };

  useEffect(() => {
    if (!isOpen) {
      setShowInstallGuide(false);
      setError(null);
      setPassword('');
      setSignedInNotice(null);
      setResetRequestMessage(null);
      setVerificationMessage(null);
      setUnverifiedEmail(null);
      setVerificationSending(false);
      setResendCooldown(0);
      setAccountMessage(null);
      setAccountError(null);
      setDeleteOpen(false);
      setDeletePassword('');
      setMode('signin');
    }
  }, [isOpen]);

  // Décompte du délai d'attente avant de pouvoir renvoyer un e-mail de confirmation.
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((seconds) => (seconds <= 1 ? 0 : seconds - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  // L'envoi d'e-mails peut ne pas être configuré : on le dit avant la demande.
  useEffect(() => {
    if (!isOpen || mode !== 'forgot' || mailStatus) return;
    let cancelled = false;

    fetch('/api/account/mail-status')
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        setMailStatus({ configured: Boolean(data.configured), issue: data.issue ?? null });
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [isOpen, mode, mailStatus]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setResetRequestMessage(null);
    setBusy(true);

    if (mode === 'forgot') {
      // Sans fournisseur d'e-mail, ne pas promettre un envoi qui n'aura pas lieu.
      if (mailStatus && mailStatus.configured === false) {
        setError(
          mailStatus.issue ||
            "Envoi d'e-mails non configuré : la réinitialisation par e-mail est indisponible. Contactez le support.",
        );
        setBusy(false);
        return;
      }
      try {
        const response = await requestPasswordResetEmail(
          email.trim(),
          passwordResetRedirectUrl(window.location.origin),
        );
        if (response?.error) {
          setError(response.error.message || 'Envoi impossible. Réessayez plus tard.');
          return;
        }
        setResetRequestMessage(
          `Si un compte existe pour ${email.trim()}, un e-mail de réinitialisation vient d'être envoyé. Le lien est valable 1 heure.`,
        );
      } catch {
        setError('Envoi impossible. Vérifiez votre réseau et réessayez.');
      } finally {
        setBusy(false);
      }
      return;
    }

    try {
      const result =
        mode === 'signin'
          ? await authClient.signIn.email({ email: email.trim(), password })
          : await authClient.signUp.email({
              email: email.trim(),
              password,
              name: name.trim() || email.trim().split('@')[0],
            });

      if (result?.error) {
        const message = result.error.message || '';
        const code = String((result.error as { code?: unknown }).code || '');
        if (code === 'EMAIL_NOT_VERIFIED' || /not verified|email.*verif/i.test(message)) {
          setUnverifiedEmail(email.trim());
          setVerificationMessage(null);
          setError(
            'Confirmez votre adresse e-mail avant de vous connecter. Vous pouvez recevoir un nouveau lien ci-dessous.',
          );
        } else {
          setUnverifiedEmail(null);
          setError(translateAuthError(message));
        }
        return;
      }

      const remote = await fetchAccountFavorites();
      if (remote.status === 'ok') {
        onRemoteFavorites(remote.data);
        setSignedInNotice(`Connecté. ${remote.data.length} favori(s) récupéré(s) depuis votre compte.`);
      } else if (mode === 'signup') {
        // Compte créé sans session : la confirmation d'adresse est demandée.
        setUnverifiedEmail(email.trim());
        setVerificationMessage(
          `Compte créé. Un e-mail de confirmation a été envoyé à ${email.trim()}. Ouvrez-le pour activer votre compte.`,
        );
        setMode('signin');
      }
      setPassword('');
    } catch {
      setError('Connexion impossible. Vérifiez votre réseau et réessayez.');
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    if (verificationSending || resendCooldown > 0) return;
    const target = (unverifiedEmail || session?.user?.email || email).trim();
    if (!target) return;
    setVerificationSending(true);
    setError(null);
    setVerificationMessage(null);
    try {
      const response = await resendVerificationEmail(target, `${window.location.origin}/`);
      if (response?.error) {
        setError(response.error.message || 'Envoi impossible. Réessayez plus tard.');
        return;
      }
      setError(null);
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      setVerificationMessage(`Nouvel e-mail de confirmation envoyé à ${target}. Vérifiez votre boîte de réception.`);
    } catch {
      setError('Envoi impossible. Vérifiez votre réseau et réessayez.');
    } finally {
      setVerificationSending(false);
    }
  };

  const handleExportAccountData = async () => {
    setExporting(true);
    setAccountError(null);
    setAccountMessage(null);
    try {
      const response = await fetch('/api/account/export', { credentials: 'include' });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setAccountError(data?.error || "Export des données impossible.");
        return;
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'grautomobile-donnees-compte.json';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setAccountMessage('Export des données du compte téléchargé.');
    } catch {
      setAccountError('Export impossible. Vérifiez votre réseau et réessayez.');
    } finally {
      setExporting(false);
    }
  };

  const handleDeleteAccount = async (event: React.FormEvent) => {
    event.preventDefault();
    setAccountError(null);
    setAccountMessage(null);
    if (!deletePassword) {
      setAccountError('Saisissez votre mot de passe pour confirmer la suppression.');
      return;
    }
    setDeletingAccount(true);
    try {
      const response = await fetch('/api/account', {
        method: 'DELETE',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: deletePassword }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setAccountError(data?.error || 'Suppression du compte impossible.');
        return;
      }
      try {
        await authClient.signOut({});
      } catch {
        // La session est déjà supprimée côté serveur.
      }
      onClose();
      window.location.reload();
    } catch {
      setAccountError('Suppression impossible. Vérifiez votre réseau et réessayez.');
    } finally {
      setDeletingAccount(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    try {
      await authClient.signOut({});
      setSignedInNotice(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          id="account-modal-backdrop"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            id="account-modal-container"
            initial={{ opacity: 0, scale: 0.95, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.2 }}
            className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="flex items-start justify-between gap-3 p-5 bg-slate-50">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-slate-900 text-amber-400">
                  <Cloud className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900">Mon compte</h3>
                  <p className="text-xs text-slate-500">Synchronisez vos favoris entre vos appareils</p>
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

            <div className="flex-1 overflow-y-auto p-5">
              {installMode !== 'hidden' && (
                <div id="account-install-pwa" className="relative mb-4 overflow-hidden rounded-2xl bg-slate-900 p-4 text-white shadow-md">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="flex items-start gap-3 flex-1 min-w-0">
                      <div className="shrink-0 w-10 h-10 rounded-2xl bg-white/15 flex items-center justify-center">
                        <Smartphone className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-white/70">
                          <Download className="w-3.5 h-3.5" />
                          Application mobile
                        </div>
                        <h4 className="mt-1 text-base font-bold tracking-tight">Installer l'application</h4>
                        <p className="mt-1 text-xs leading-relaxed text-white/80">
                          Téléchargez GRAUTOMOBILE sur votre téléphone ou votre ordinateur.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleInstallApp}
                      disabled={installingApp}
                      className="shrink-0 inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-3.5 py-2.5 text-xs font-bold text-slate-900 shadow-md transition hover:bg-slate-100 active:scale-95 disabled:opacity-60"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {installingApp ? 'Ouverture…' : 'Télécharger l’application'}
                    </button>
                  </div>
                  {showInstallGuide && installMode === 'guide' && (() => {
                    const guide = GUIDES[platform];
                    const GuideIcon = guide.icon;
                    return (
                      <div className="mt-4 rounded-2xl bg-white/10 p-4 text-xs leading-relaxed text-white/90 space-y-2">
                        <p className="font-bold text-white">{guide.title}</p>
                        <p className="flex items-center gap-2">
                          <GuideIcon className="w-4 h-4 shrink-0" /> {guide.steps[0]}
                        </p>
                        <p>{guide.steps[1]}</p>
                      </div>
                    );
                  })()}
                </div>
              )}
              {isPending ? (
                <p className="text-sm text-slate-500">Vérification de la session…</p>
              ) : session?.user ? (
                <div className="space-y-4">
                  <div className="rounded-xl p-4">
                    <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                      <UserIcon className="w-4 h-4 text-slate-400" />
                      {session.user.name || 'Compte'}
                    </div>
                    <p className="text-xs text-slate-500 mt-1">{session.user.email}</p>
                    <p className="text-xs text-slate-500 mt-2">{favoritesCount} favori(s) sur cet appareil</p>
                  </div>

                  {session.user.emailVerified === false && (
                    <div className="rounded-xl bg-amber-50 p-3 space-y-2">
                      <p className="flex items-start gap-2 text-xs text-amber-800">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        Cette adresse e-mail n'est pas encore confirmée. Ouvrez l'e-mail de confirmation pour la
                        valider.
                      </p>
                      <button
                        type="button"
                        onClick={handleResendVerification}
                        disabled={busy || verificationSending || resendCooldown > 0}
                        className="w-full text-amber-900 text-xs font-bold disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        {verificationSending
                          ? 'Envoi en cours…'
                          : resendCooldown > 0
                            ? `Nouvel envoi possible dans ${resendCooldown} s`
                            : "Renvoyer l'e-mail de confirmation"}
                      </button>
                      {!verificationSending && resendCooldown > 0 && (
                        <p className="text-[11px] text-amber-800 text-center">
                          Attendez {resendCooldown} s avant de demander un nouveau lien.
                        </p>
                      )}
                    </div>
                  )}

                  {signedInNotice && (
                    <p className="flex items-start gap-2 text-xs text-emerald-700 bg-emerald-50 rounded-xl p-3">
                      <Check className="w-4 h-4 shrink-0 mt-0.5" />
                      {signedInNotice}
                    </p>
                  )}

                  {isAdmin && onOpenDashboard && (
                    <button
                      type="button"
                      onClick={onOpenDashboard}
                      className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 text-slate-900 text-sm font-bold hover:bg-slate-200 transition"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      Tableau de bord admin
                    </button>
                  )}

                  <button
                    onClick={onTriggerManualSync}
                    disabled={isSyncingRemote || busy}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-bold hover:bg-slate-800 disabled:opacity-60"
                  >
                    <RefreshCw className={`w-4 h-4 ${isSyncingRemote ? 'animate-spin' : ''}`} />
                    {isSyncingRemote ? 'Synchronisation…' : 'Synchroniser maintenant'}
                  </button>

                  <button
                    type="button"
                    onClick={handleExportAccountData}
                    disabled={exporting || deletingAccount}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 text-slate-800 text-sm font-bold hover:bg-slate-200 disabled:opacity-60"
                  >
                    <Download className="w-4 h-4" />
                    {exporting ? 'Préparation de l\'export…' : 'Exporter mes données'}
                  </button>

                  {accountMessage && (
                    <p className="flex items-start gap-2 text-xs text-emerald-700 bg-emerald-50 rounded-xl p-3">
                      <Check className="w-4 h-4 shrink-0 mt-0.5" />
                      {accountMessage}
                    </p>
                  )}

                  {accountError && (
                    <p className="flex items-start gap-2 text-xs text-red-700 bg-red-50 rounded-xl p-3">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      {accountError}
                    </p>
                  )}

                  {!deleteOpen ? (
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteOpen(true);
                        setAccountError(null);
                        setAccountMessage(null);
                      }}
                      disabled={deletingAccount}
                      className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-red-700 text-sm font-bold hover:bg-red-50 disabled:opacity-60"
                    >
                      <Trash2 className="w-4 h-4" />
                      Supprimer mon compte
                    </button>
                  ) : (
                    <form onSubmit={handleDeleteAccount} className="rounded-xl bg-red-50 p-3 space-y-2">
                      <p className="flex items-start gap-2 text-xs text-red-800">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        Cette action est définitive. Le compte, les favoris, les alertes, les notifications et les
                        conversations seront supprimés. Exportez vos données avant si besoin.
                      </p>
                      <label className="block">
                        <span className="text-xs font-bold text-red-900">Mot de passe actuel</span>
                        <div className="mt-1 flex items-center gap-2 rounded-xl bg-white px-3 py-2">
                          <Lock className="w-4 h-4 text-red-400" />
                          <input
                            type="password"
                            required
                            value={deletePassword}
                            onChange={(e) => setDeletePassword(e.target.value)}
                            autoComplete="current-password"
                            placeholder="Votre mot de passe"
                            className="w-full text-sm outline-none"
                          />
                        </div>
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteOpen(false);
                            setDeletePassword('');
                            setAccountError(null);
                          }}
                          disabled={deletingAccount}
                          className="px-3 py-2 rounded-xl bg-white text-slate-700 text-xs font-bold hover:bg-slate-100 disabled:opacity-60"
                        >
                          Annuler
                        </button>
                        <button
                          type="submit"
                          disabled={deletingAccount || !deletePassword}
                          className="px-3 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 disabled:opacity-60"
                        >
                          {deletingAccount ? 'Suppression…' : 'Confirmer la suppression'}
                        </button>
                      </div>
                    </form>
                  )}

                  <button
                    onClick={handleSignOut}
                    disabled={busy || deletingAccount}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-slate-700 text-sm font-bold hover:bg-slate-50 disabled:opacity-60"
                  >
                    <LogOut className="w-4 h-4" />
                    Se déconnecter
                  </button>

                  <p className="flex items-start gap-2 text-[11px] text-slate-500">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    Vos favoris sont stockés dans votre compte sur notre base PostgreSQL. Aucun service tiers de
                    synchronisation n'est utilisé.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-3">
                  {mode !== 'forgot' && (
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100">
                      {(['signin', 'signup'] as const).map((value) => (
                        <button
                          key={value}
                          type="button"
                          onClick={() => {
                            setMode(value);
                            setError(null);
                          }}
                          className={`px-3 py-2 rounded-lg text-xs font-bold transition ${
                            mode === value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                          }`}
                        >
                          {value === 'signin' ? 'Connexion' : 'Créer un compte'}
                        </button>
                      ))}
                    </div>
                  )}

                  {mode === 'signup' && (
                    <label className="block">
                      <span className="text-xs font-bold text-slate-700">Nom</span>
                      <div className="mt-1 flex items-center gap-2 rounded-xl px-3 py-2">
                        <UserIcon className="w-4 h-4 text-slate-400" />
                        <input
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          autoComplete="name"
                          placeholder="Votre nom"
                          className="w-full text-sm outline-none"
                        />
                      </div>
                    </label>
                  )}

                  <label className="block">
                    <span className="text-xs font-bold text-slate-700">E-mail</span>
                    <div className="mt-1 flex items-center gap-2 rounded-xl px-3 py-2">
                      <Mail className="w-4 h-4 text-slate-400" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          setUnverifiedEmail(null);
                          setVerificationMessage(null);
                          setResendCooldown(0);
                        }}
                        autoComplete="email"
                        placeholder="vous@exemple.fr"
                        className="w-full text-sm outline-none"
                      />
                    </div>
                  </label>

                  {mode !== 'forgot' && (
                    <label className="block">
                      <span className="text-xs font-bold text-slate-700">Mot de passe</span>
                      <div className="mt-1 flex items-center gap-2 rounded-xl px-3 py-2">
                        <Lock className="w-4 h-4 text-slate-400" />
                        <input
                          type="password"
                          required
                          minLength={8}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                          placeholder="8 caractères minimum"
                          className="w-full text-sm outline-none"
                        />
                      </div>
                    </label>
                  )}

                  {mode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('forgot');
                        setError(null);
                        setResetRequestMessage(null);
                      }}
                      className="text-xs font-bold text-slate-500 hover:text-slate-800 underline underline-offset-2"
                    >
                      Mot de passe oublié ?
                    </button>
                  )}

                  {mode === 'forgot' && mailStatus && !mailStatus.configured && (
                    <p className="flex items-start gap-2 text-xs text-amber-800 bg-amber-50 rounded-xl p-3">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      L'envoi d'e-mails n'est pas configuré sur ce serveur :{' '}
                      {mailStatus.issue || "demandez à l'administrateur de le configurer."}
                    </p>
                  )}

                  {resetRequestMessage && (
                    <p className="flex items-start gap-2 text-xs text-emerald-700 bg-emerald-50 rounded-xl p-3">
                      <Check className="w-4 h-4 shrink-0 mt-0.5" />
                      {resetRequestMessage}
                    </p>
                  )}

                  {verificationMessage && (
                    <p className="flex items-start gap-2 text-xs text-emerald-700 bg-emerald-50 rounded-xl p-3">
                      <Check className="w-4 h-4 shrink-0 mt-0.5" />
                      {verificationMessage}
                    </p>
                  )}

                  {verificationSending && (
                    <p role="status" aria-live="polite" className="text-xs text-slate-600 bg-slate-50 rounded-xl p-3">
                      Envoi de l'e-mail de confirmation en cours… Patientez quelques secondes.
                    </p>
                  )}

                  {unverifiedEmail && mode === 'signin' && (
                    <>
                      <button
                        type="button"
                        onClick={handleResendVerification}
                        disabled={busy || verificationSending || resendCooldown > 0}
                        className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-50 text-amber-900 text-xs font-bold hover:bg-amber-100 transition disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        <Mail className="w-4 h-4" />
                        {verificationSending
                          ? 'Envoi en cours…'
                          : resendCooldown > 0
                            ? `Nouvel envoi possible dans ${resendCooldown} s`
                            : "Renvoyer l'e-mail de confirmation"}
                      </button>
                      {!verificationSending && resendCooldown > 0 && (
                        <p className="text-[11px] text-slate-500 text-center">
                          Pour éviter les envois répétés, attendez {resendCooldown} s avant de demander un nouveau
                          lien.
                        </p>
                      )}
                    </>
                  )}

                  {error && (
                    <p className="flex items-start gap-2 text-xs text-red-700 bg-red-50 rounded-xl p-3">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={busy || (mode === 'forgot' && mailStatus !== null && !mailStatus.configured)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-bold hover:bg-slate-800 disabled:opacity-60"
                  >
                    {busy
                      ? 'En cours…'
                      : mode === 'forgot'
                        ? 'Envoyer le lien'
                        : mode === 'signin'
                          ? 'Se connecter'
                          : 'Créer mon compte'}
                  </button>

                  {mode === 'forgot' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('signin');
                        setError(null);
                        setResetRequestMessage(null);
                      }}
                      className="w-full text-xs font-bold text-slate-500 hover:text-slate-700"
                    >
                      Retour à la connexion
                    </button>
                  ) : (
                    <p className="text-[11px] text-slate-500">
                      Sans compte, vos favoris restent enregistrés uniquement sur cet appareil.
                    </p>
                  )}
                </form>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
