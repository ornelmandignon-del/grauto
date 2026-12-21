import React, { useState, useEffect, useRef } from 'react';
import { Suspense } from 'react';

import {
  Bell,
  X,
  Star,
} from 'lucide-react';

import {
  Vehicle,
  VehicleFilter,
  Currency,
  Language,
  Role,
  ChatConversation,
  DashboardStats,
  PriceAlert,
  AlertNotification,
} from './types';
import { Header } from './components/Header';
import { MobileDock, MobileTab } from './components/MobileDock';
import { HomeSearchPanel } from './components/HomeSearchPanel';
import { AdvancedFiltersDrawer } from './components/AdvancedFiltersDrawer';
import { CategoryShowcase } from './components/CategoryShowcase';
import { HomeFeaturedSection } from './components/HomeFeaturedSection';
import { InstallAppCard } from './components/InstallAppCard';
import { UpdateAvailableNotice } from './components/UpdateAvailableNotice';
import { VehicleGrid } from './components/VehicleGrid';
import { VehicleDetailModal } from './components/VehicleDetailModal';
import { LiveChatDrawer } from './components/LiveChatDrawer';
import { CreateListingModal } from './components/CreateListingModal';
import { CompareModal } from './components/CompareModal';
import { AIChatbotDrawer } from './components/AIChatbotDrawer';
import { ReportModal } from './components/ReportModal';
import { QRCodeModal } from './components/QRCodeModal';
import { CreatePriceAlertModal } from './components/CreatePriceAlertModal';
import { PriceAlertsManagerModal } from './components/PriceAlertsManagerModal';
import { ConfirmDeleteModal } from './components/ConfirmDeleteModal';
import { LegalNoticeModal } from './components/LegalNoticeModal';
import { FeedbackModal } from './components/FeedbackModal';
import { AccountModal } from './components/AccountModal';
import { ResetPasswordModal } from './components/ResetPasswordModal';
import { Footer } from './components/Footer';
import { FAQSection } from './components/FAQSection';
import { AIRecommendationsSection } from './components/AIRecommendationsSection';
import {
  getStoredFavoritesSet,
  saveStoredFavoritesSet,
  checkFavoritePriceDrops,
  hydrateFavoritePriceStateFromServer,
} from './utils/favoritePriceDropNotifier';
import {
  trackVehicleView,
  trackSearch,
  trackFavoriteIds,
  trackCompareIds,
  hydrateUserBehaviorFromServer,
} from './utils/userBehaviorTracker';
import {
  initUserInterestsTracking,
  loadUserInterestsFromServer,
  getActiveInterestsUserId,
  setActiveAccountUserId,
} from './services/userInterestsService';
import { applyGoogleTranslation, getSavedOrDetectedLanguage, saveSelectedLanguage, SUPPORTED_LANGUAGES } from './utils/googleTranslate';
import { registerDevice, fetchClientPreferences, pushClientPreferences, getDeviceHeaders } from './services/clientState';
import { useAccountSession } from './lib/authClient';
import { fetchAccountFavorites, pushAccountFavorites } from './services/accountFavorites';
import type { SyncResult } from './services/accountFavorites';
import { describeFavoriteSyncFailure } from './services/accountFavorites';
import { getDeepLinkedVehicleId, vehicleDeepLinkHash, clearVehicleDeepLink } from './utils/vehicleDeepLink';
import { getPasswordResetToken, clearPasswordResetLink } from './utils/passwordResetLink';
import { isFaqHash, openFaqUrl, leaveFaqUrl } from './utils/faqLink';

// Wrappers lazy pour les modaux non critiques et la vue admin
const LazyDashboardView = React.lazy(() => import('./components/DashboardView').then(m => ({ default: m.DashboardView })));
const LazyPayment4xModal = React.lazy(() => import('./components/Payment4xModal').then(m => ({ default: m.Payment4xModal })));
const LazyLoanCalculatorModal = React.lazy(() => import('./components/LoanCalculatorModal').then(m => ({ default: m.LoanCalculatorModal })));
// DashboardView est exclusivement dans un écran admin et chargé à la demande.

export default function App() {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  // Catalogue complet, pour afficher toutes les catégories et leurs compteurs.
  const [catalogueVehicles, setCatalogueVehicles] = useState<Vehicle[]>([]);

  const [loading, setLoading] = useState(true);
  const [currency, setCurrency] = useState<Currency>('EUR');
  const [language, setLanguage] = useState<Language>(() => getSavedOrDetectedLanguage());
  const [role, setRole] = useState<Role>('buyer');
  const [viewMode, setViewMode] = useState<'marketplace' | 'faq' | 'dashboard'>(() => (isFaqHash() ? 'faq' : 'marketplace'));
  const [mobileTab, setMobileTab] = useState<MobileTab>('home');

  useEffect(() => {
    // Synchronize Google Translate with active language choice
    applyGoogleTranslation(language);
  }, [language]);

  const handleLanguageChange = (lang: Language) => {
    saveSelectedLanguage(lang);
    setLanguage(lang);
    void pushClientPreferences({ language: lang }).catch(() => {});
  };

  // Identifiant d'appareil et langue choisie : enregistrés côté serveur.
  useEffect(() => {
    registerDevice().catch(() => {});
    let cancelled = false;
    fetchClientPreferences()
      .then((remote) => {
        if (cancelled || !remote?.language) return;
        const remoteLang = remote.language;
        if (SUPPORTED_LANGUAGES.some((item) => item.code === remoteLang)) {
          saveSelectedLanguage(remoteLang as Language);
          setLanguage((prev) => (prev === remoteLang ? prev : (remoteLang as Language)));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Search & Filters State
  const [filters, setFilters] = useState<VehicleFilter>({
    condition: 'All',
    sortBy: 'recent',
  });

  // User Selections & Interactions State
  const [favoritesSet, setFavoritesSet] = useState<Set<string>>(() => getStoredFavoritesSet());
  const favoritesSetRef = useRef(favoritesSet);
  const [favoritesHydratedFor, setFavoritesHydratedFor] = useState<string | null>(null);

  useEffect(() => {
    favoritesSetRef.current = favoritesSet;
  }, [favoritesSet]);
  const [compareSet, setCompareSet] = useState<Set<string>>(new Set());
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const { data: authSession } = useAccountSession();
  const accountUserId = authSession?.user?.id ?? null;
  // La messagerie demande une session : même condition pour le bouton, le drawer et les appels.
  const canUseChat = !!accountUserId;
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const [isFiltersDrawerOpen, setIsFiltersDrawerOpen] = useState(false);
  // Demande de défilement vers les résultats : exécuté après le chargement des données,
  // sinon la liste change de hauteur et la page s'arrête au mauvais endroit.
  const pendingResultsScrollRef = useRef(false);

  // Rôle réel du compte : décidé par le serveur, jamais par le navigateur.
  useEffect(() => {
    if (!accountUserId) {
      setRole('buyer');
      return;
    }
    let cancelled = false;

    fetch('/api/account/role', { credentials: 'include' })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (cancelled) return;
        setRole(data?.role === 'admin' ? 'admin' : 'buyer');
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [accountUserId]);
  // Le tableau de bord est réservé à l'administrateur : un client ne peut pas y rester.
  useEffect(() => {
    if (role !== 'admin' && viewMode === 'dashboard') setViewMode('marketplace');
  }, [role, viewMode]);

  const [passwordResetToken, setPasswordResetToken] = useState<string | null>(() => getPasswordResetToken());
  const [isSyncingRemote, setIsSyncingRemote] = useState(false);

  // Active Modals & Drawers State
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
  const [isCreateListingOpen, setIsCreateListingOpen] = useState(false);
  const [isCompareOpen, setIsCompareOpen] = useState(false);
  const [isLoanCalculatorOpen, setIsLoanCalculatorOpen] = useState(false);
  const [isAIChatbotOpen, setIsAIChatbotOpen] = useState(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState<Vehicle | null>(null);
  const [isQRCodeModalOpen, setIsQRCodeModalOpen] = useState<Vehicle | null>(null);
  const [payment4xTargetVehicle, setPayment4xTargetVehicle] = useState<Vehicle | null>(null);
  const [legalNoticeTab, setLegalNoticeTab] = useState<'legal' | 'cgu' | 'privacy' | 'cookies' | null>(null);
  const [isFeedbackModalOpen, setIsFeedbackModalOpen] = useState(false);

  // Price Alerts State
  const [alerts, setAlerts] = useState<PriceAlert[]>([]);
  const [notifications, setNotifications] = useState<AlertNotification[]>([]);
  const [isAlertsManagerOpen, setIsAlertsManagerOpen] = useState(false);
  const [isCreateAlertOpen, setIsCreateAlertOpen] = useState(false);
  const [alertTargetVehicle, setAlertTargetVehicle] = useState<Vehicle | null>(null);
  const [toastNotif, setToastNotif] = useState<{
    title: string;
    message: string;
    action?: { label: string; onClick: () => void };
  } | null>(null);

  // Delete Confirmation Modal State
  const [deleteConfirmation, setDeleteConfirmation] = useState<{
    isOpen: boolean;
    type: 'vehicle' | 'alert';
    id: string;
    title: string;
  }>({
    isOpen: false,
    type: 'alert',
    id: '',
    title: '',
  });
  const [isDeletingItem, setIsDeletingItem] = useState(false);

  // Live Chat State
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);

  // Dashboard Stats State
  const [dashboardStats] = useState<DashboardStats>({
    activeListings: 12,
    totalViews: 4820,
    leadsCount: 34,
    revenueEUR: 4200000,
    inventoryValueEUR: 1850000,
    pendingVerifications: 3,
  });

  // Initial Data Fetch
  const fetchVehicles = async () => {
    setLoading(true);
    try {
      const queryParams = new URLSearchParams();
      if (filters.searchQuery) queryParams.set('q', filters.searchQuery);
      if (filters.brand && filters.brand !== 'All') queryParams.set('brand', filters.brand);
      if (filters.model) queryParams.set('model', filters.model);
      if (filters.category && filters.category !== 'All') queryParams.set('category', filters.category);
      if (filters.condition && filters.condition !== 'All') queryParams.set('condition', filters.condition);
      if (filters.fuel && filters.fuel !== 'All') queryParams.set('fuel', filters.fuel);
      if (filters.transmission && filters.transmission !== 'All') queryParams.set('transmission', filters.transmission);
      if (filters.minPrice) queryParams.set('minPrice', String(filters.minPrice));
      if (filters.maxPrice) queryParams.set('maxPrice', String(filters.maxPrice));
      if (filters.city && filters.city !== 'All') queryParams.set('city', filters.city);
      if (filters.sortBy) queryParams.set('sortBy', filters.sortBy);

      const res = await fetch(`/api/vehicles?${queryParams.toString()}`);
      const data = await res.json();
      if (Array.isArray(data)) {
        setVehicles(data);
        const hasActiveFilter = ['q', 'brand', 'model', 'category', 'condition', 'fuel', 'transmission', 'minPrice', 'maxPrice', 'city'].some(
          (key) => queryParams.has(key),
        );
        if (!hasActiveFilter) setCatalogueVehicles(data);
      }
    } catch (err) {
      console.error('Error fetching vehicles:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchConversations = async () => {
    try {
      const res = await fetch('/api/chat/conversations');
      const data = await res.json();
      if (Array.isArray(data)) {
        setConversations(data);
        // Garde la conversation ouverte ; le rafraîchissement périodique ne la remplace pas.
        setActiveConversationId((prev) =>
          prev && data.some((c) => c.id === prev) ? prev : (data[0]?.id ?? null),
        );
      }
    } catch (err) {
      console.error('Error fetching conversations:', err);
    }
  };

  // Ouvre une conversation : le compteur de non-lus repart à zéro.
  const markConversationRead = async (conversationId: string) => {
    setConversations((prev) => prev.map((c) => (c.id === conversationId ? { ...c, unreadCount: 0 } : c)));
    try {
      await fetch(`/api/chat/conversations/${conversationId}/read`, { method: 'POST' });
    } catch (err) {
      console.error('Error marking conversation as read:', err);
    }
  };

  const fetchAlerts = async () => {
    try {
      const res = await fetch('/api/alerts', {
        headers: { ...getDeviceHeaders() },
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data)) {
        // Ne remplace l'état que si le contenu a changé : évite les rendus inutiles.
        setAlerts((prev) => (JSON.stringify(prev) === JSON.stringify(data) ? prev : data));
      }
    } catch (err) {
      console.error('Error fetching alerts:', err);
    }
  };

  const fetchAlertNotifications = async () => {
    try {
      const res = await fetch('/api/alerts/notifications', {
        headers: { ...getDeviceHeaders() },
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data)) {
        setNotifications((prev) => (JSON.stringify(prev) === JSON.stringify(data) ? prev : data));
      }
    } catch (err) {
      console.error('Error fetching alert notifications:', err);
    }
  };

  useEffect(() => {
    fetchVehicles();
    trackSearch(filters);
  }, [filters]);

  const requestResultsScroll = () => {
    pendingResultsScrollRef.current = true;
    // Filet de sécurité : si aucun chargement ne démarre (filtre inchangé), on défile quand même.
    window.setTimeout(() => {
      if (!pendingResultsScrollRef.current) return;
      pendingResultsScrollRef.current = false;
      document.getElementById('vehicle-results')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 1200);
  };

  // Défile vers les résultats une fois le nouveau contenu affiché.
  useEffect(() => {
    if (loading || !pendingResultsScrollRef.current) return;
    pendingResultsScrollRef.current = false;
    requestAnimationFrame(() => {
      document.getElementById('vehicle-results')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, [loading, vehicles]);

  useEffect(() => {
    fetchAlerts();
    fetchAlertNotifications();

    // Rafraîchissement léger : toutes les 30 s, seulement quand l'onglet est
    // visible, sans requêtes superposées. Retour sur l'onglet, focus ou reconnexion
    // réseau : mise à jour immédiate.
    const ALERT_REFRESH_MS = 30_000;
    let inFlight = false;
    const refreshIfVisible = async () => {
      if (inFlight || document.visibilityState === 'hidden') return;
      inFlight = true;
      try {
        await Promise.all([fetchAlerts(), fetchAlertNotifications()]);
      } finally {
        inFlight = false;
      }
    };
    const timer = window.setInterval(() => {
      void refreshIfVisible();
    }, ALERT_REFRESH_MS);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void refreshIfVisible();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', refreshIfVisible);
    window.addEventListener('online', refreshIfVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', refreshIfVisible);
      window.removeEventListener('online', refreshIfVisible);
    };
  }, [accountUserId]);

  useEffect(() => initUserInterestsTracking(), []);

  // Messagerie : réservée aux comptes connectés, l'API répond 401 sans session.
  useEffect(() => {
    if (!accountUserId) {
      setConversations([]);
      setActiveConversationId(null);
      setIsChatOpen(false);
      return;
    }
    fetchConversations();
    // Rafraîchit les conversations : le badge monte quand le vendeur répond.
    const chatPoll = window.setInterval(() => {
      fetchConversations();
    }, 4000);
    return () => window.clearInterval(chatPoll);
  }, [accountUserId]);

  // Conversation ouverte : elle passe en lue et le badge retombe à zéro.
  useEffect(() => {
    if (!isChatOpen || !activeConversationId) return;
    const active = conversations.find((c) => c.id === activeConversationId);
    if (active && (active.unreadCount || 0) > 0) {
      markConversationRead(activeConversationId);
    }
  }, [isChatOpen, activeConversationId, conversations]);

  // Charge les préférences enregistrées côté serveur une fois le catalogue prêt
  useEffect(() => {
    setActiveAccountUserId(accountUserId);
    if (vehicles.length > 0) {
      hydrateUserBehaviorFromServer().catch(() => {});
      loadUserInterestsFromServer(getActiveInterestsUserId(), vehicles).catch(() => {});
    }
  }, [vehicles.length, accountUserId]);

  // Après connexion : les favoris du compte et ceux de l'appareil sont fusionnés
  const handleRemoteFavorites = (remoteFavorites: string[]) => {
    setFavoritesSet((prev) => new Set([...prev, ...remoteFavorites]));
  };

  // Trace le dernier échec de synchronisation, pour ne pas répéter le même message
  const favoriteSyncFailureRef = useRef<{ signature: string; at: number } | null>(null);

  // Handle manual push & pull trigger
  const handleTriggerManualSync = async () => {
    setIsSyncingRemote(true);
    try {
      const result = await pushAccountFavorites(Array.from(favoritesSet));
      if (result.status === 'unauthenticated') {
        setToastNotif({
          title: 'Connexion requise',
          message: 'Connectez-vous à votre compte pour synchroniser vos favoris.',
        });
        setTimeout(() => setToastNotif(null), 5000);
        return;
      }
      if (result.status !== 'ok') {
        setToastNotif({
          title: 'Synchronisation indisponible',
          message: result.message,
        });
        setTimeout(() => setToastNotif(null), 5000);
        return;
      }
      favoriteSyncFailureRef.current = null;
      setToastNotif({
        title: 'Synchronisation réussie',
        message: 'Vos favoris sont enregistrés sur votre compte.',
      });
      setTimeout(() => setToastNotif(null), 4000);
    } finally {
      setIsSyncingRemote(false);
    }
  };

  // Un échec de synchronisation des favoris ne doit jamais être silencieux
  const reportFavoriteSyncFailure = (result: SyncResult<unknown>) => {
    if (result.status === 'ok') {
      favoriteSyncFailureRef.current = null;
      return;
    }

    const notice = describeFavoriteSyncFailure(result);
    if (!notice) return;

    const signature = result.status === 'unauthenticated' ? 'unauthenticated' : result.message;
    const now = Date.now();
    const previous = favoriteSyncFailureRef.current;
    // Évite d'empiler le même message à chaque clic sur un cœur
    if (previous && previous.signature === signature && now - previous.at < 30000) return;
    favoriteSyncFailureRef.current = { signature, at: now };

    setToastNotif({
      title: notice.title,
      message: notice.message,
      action: {
        label: notice.actionLabel,
        onClick: () => {
          setToastNotif(null);
          if (result.status === 'unauthenticated') setIsAccountOpen(true);
          else void handleTriggerManualSync();
        },
      },
    });
    setTimeout(() => setToastNotif(null), 10000);
  };

  // Favoris du compte : relus à chaque connexion, puis fusionnés avec ceux de l'appareil.
  // Tant que l'utilisateur n'est pas connecté, les favoris restent locaux.
  useEffect(() => {
    if (!accountUserId) {
      favoriteSyncFailureRef.current = null;
      setFavoritesHydratedFor(null);
      return;
    }
    let cancelled = false;
    setFavoritesHydratedFor(null);

    fetchAccountFavorites().then((result) => {
      if (cancelled) return;
      if (result.status !== 'ok') {
        reportFavoriteSyncFailure(result);
        return;
      }
      favoriteSyncFailureRef.current = null;
      const local = Array.from(favoritesSetRef.current);
      const merged = Array.from(new Set([...local, ...result.data]));
      setFavoritesSet(new Set(merged));
      setFavoritesHydratedFor(accountUserId);
    });

    return () => {
      cancelled = true;
    };
  }, [accountUserId]);

  // Persist favorites set to localStorage, sync to the account, and track user behavior
  useEffect(() => {
    saveStoredFavoritesSet(favoritesSet);
    trackFavoriteIds(favoritesSet);

    if (!accountUserId || favoritesHydratedFor !== accountUserId) return;
    let cancelled = false;

    pushAccountFavorites(Array.from(favoritesSet)).then((result) => {
      if (cancelled) return;
      reportFavoriteSyncFailure(result);
    });

    return () => {
      cancelled = true;
    };
  }, [favoritesSet, accountUserId, favoritesHydratedFor]);

  useEffect(() => {
    trackCompareIds(compareSet);
  }, [compareSet]);

  // Check price drops on favorite vehicles (état local synchronisé avec le serveur)
  useEffect(() => {
    if (vehicles.length === 0 || favoritesSet.size === 0) return;
    let cancelled = false;
    hydrateFavoritePriceStateFromServer()
      .catch(() => {})
      .then(() => {
        if (cancelled) return;
        const newLocalDrops = checkFavoritePriceDrops(vehicles, favoritesSet, currency);
        if (newLocalDrops.length > 0) {
          const topDrop = newLocalDrops[0];
          setToastNotif({
            title: 'Baisse de Prix Favori',
            message: `${topDrop.title} a baissé de ${topDrop.dropAmount.toLocaleString()} € (-${topDrop.dropPercentage}%). Alerte navigateur enregistrée.`,
          });
          setTimeout(() => setToastNotif(null), 6000);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [vehicles, favoritesSet, currency]);

  // Lien de gestion des alertes reçu par e-mail : #/alertes ouvre la fenêtre « Alertes Prix ».
  useEffect(() => {
    const syncAlertsFromUrl = () => {
      if ((window.location.hash || '').toLowerCase() === '#/alertes') {
        setIsAlertsManagerOpen(true);
      }
    };
    syncAlertsFromUrl();
    window.addEventListener('hashchange', syncAlertsFromUrl);
    return () => window.removeEventListener('hashchange', syncAlertsFromUrl);
  }, []);

  // URL #/faq : ouverture directe, partage et boutons précédent/suivant du navigateur
  useEffect(() => {
    const syncFaqFromUrl = () => {
      if (isFaqHash()) {
        setViewMode('faq');
        setShowFavoritesOnly(false);
      } else {
        setViewMode((prev) => (prev === 'faq' ? 'marketplace' : prev));
      }
    };
    window.addEventListener('hashchange', syncFaqFromUrl);
    window.addEventListener('popstate', syncFaqFromUrl);
    return () => {
      window.removeEventListener('hashchange', syncFaqFromUrl);
      window.removeEventListener('popstate', syncFaqFromUrl);
    };
  }, []);

  // Lien de réinitialisation de mot de passe reçu par e-mail (/reset-password?token=…)
  useEffect(() => {
    const syncToken = () => setPasswordResetToken(getPasswordResetToken());
    window.addEventListener('popstate', syncToken);
    window.addEventListener('hashchange', syncToken);
    return () => {
      window.removeEventListener('popstate', syncToken);
      window.removeEventListener('hashchange', syncToken);
    };
  }, []);

  // Deep links #/vehicule/:id : le lien partagé ou le QR code ouvre l'annonce concernée
  const deepLinkResolvedRef = useRef(false);
  const deepLinkNotFoundRef = useRef<string | null>(null);
  // Un lien déjà traité ne doit pas ré-ouvrir l'annonce juste après sa fermeture
  const deepLinkHandledRef = useRef<string | null>(null);

  // Annonce sélectionnée → URL (ouverture, fermeture, changement d'annonce)
  useEffect(() => {
    if (!deepLinkResolvedRef.current) return;
    const linkedId = getDeepLinkedVehicleId();
    const targetId = selectedVehicle?.id ?? null;
    if (targetId) {
      if (linkedId !== targetId) window.location.hash = vehicleDeepLinkHash(targetId);
    } else if (linkedId) {
      clearVehicleDeepLink();
    }
  }, [selectedVehicle?.id]);

  // URL → annonce (chargement initial d'un lien partagé)
  useEffect(() => {
    if (loading) return;
    const linkedId = getDeepLinkedVehicleId();
    deepLinkResolvedRef.current = true;
    if (!linkedId || selectedVehicle?.id === linkedId) return;
    if (deepLinkHandledRef.current === linkedId) return;
    const match = vehicles.find((v) => v.id === linkedId);
    if (!match) {
      if (deepLinkNotFoundRef.current !== linkedId) {
        deepLinkNotFoundRef.current = linkedId;
        setToastNotif({
          title: 'Annonce indisponible',
          message: "Le lien pointe vers une annonce qui n'est plus au catalogue.",
        });
        setTimeout(() => setToastNotif(null), 6000);
      }
      return;
    }
    deepLinkHandledRef.current = linkedId;
    setSelectedVehicle(match);
    trackVehicleView(match);
  }, [vehicles, loading, selectedVehicle?.id]);

  // URL → annonce (navigation précédent/suivant, modification manuelle du hash)
  useEffect(() => {
    const onHashChange = () => {
      const linkedId = getDeepLinkedVehicleId();
      const match = linkedId ? vehicles.find((v) => v.id === linkedId) : null;
      if (linkedId && match) deepLinkHandledRef.current = linkedId;
      setSelectedVehicle((prev) => {
        if (!linkedId) return null;
        if (!match || prev?.id === linkedId) return prev;
        return match;
      });
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [vehicles]);

  // Alert Handlers
  const handleToggleAlert = async (alertId: string) => {
    try {
      const res = await fetch(`/api/alerts/${alertId}/toggle`, {
        method: 'PATCH',
        headers: { ...getDeviceHeaders() },
      });
      const updated = await res.json();
      if (updated && updated.id) {
        setAlerts((prev) => prev.map((a) => (a.id === alertId ? updated : a)));
      }
    } catch (err) {
      console.error('Error toggling alert:', err);
    }
  };

  const handleUpdateAlert = async (
    alertId: string,
    updates: { frequency?: PriceAlert['frequency']; notifyMethod?: PriceAlert['notifyMethod'] },
  ) => {
    try {
      const res = await fetch(`/api/alerts/${alertId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...getDeviceHeaders() },
        body: JSON.stringify(updates),
      });
      const updated = await res.json();
      if (res.ok && updated && updated.id) {
        setAlerts((prev) => prev.map((a) => (a.id === alertId ? updated : a)));
      }
    } catch (err) {
      console.error('Error updating alert:', err);
    }
  };

  const handleRequestDeleteAlert = (alertId: string) => {
    const targetAlert = alerts.find((a) => a.id === alertId);
    const alertTitle = targetAlert
      ? targetAlert.type === 'vehicle_price_drop'
        ? targetAlert.vehicleTitle || 'Alerte baisse de prix'
        : targetAlert.searchTitle || 'Alerte recherche'
      : 'Alerte de prix';

    setDeleteConfirmation({
      isOpen: true,
      type: 'alert',
      id: alertId,
      title: alertTitle,
    });
  };

  const handleRequestDeleteVehicle = (vehicle: Vehicle) => {
    setDeleteConfirmation({
      isOpen: true,
      type: 'vehicle',
      id: vehicle.id,
      title: vehicle.title,
    });
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirmation.id) return;
    setIsDeletingItem(true);

    try {
      if (deleteConfirmation.type === 'alert') {
        const res = await fetch(`/api/alerts/${deleteConfirmation.id}`, {
          method: 'DELETE',
          headers: { ...getDeviceHeaders() },
        });
        if (res.ok) {
          setAlerts((prev) => prev.filter((a) => a.id !== deleteConfirmation.id));
          setToastNotif({
            title: 'Alerte supprimée',
            message: "L'alerte de prix a été supprimée avec succès.",
          });
          setTimeout(() => setToastNotif(null), 4000);
        }
      } else if (deleteConfirmation.type === 'vehicle') {
        const res = await fetch(`/api/vehicles/${deleteConfirmation.id}`, { method: 'DELETE' });
        if (res.ok) {
          setVehicles((prev) => prev.filter((v) => v.id !== deleteConfirmation.id));
          setCatalogueVehicles((prev) => prev.filter((v) => v.id !== deleteConfirmation.id));
          if (selectedVehicle?.id === deleteConfirmation.id) {
            setSelectedVehicle(null);
          }
          setToastNotif({
            title: 'Annonce supprimée',
            message: "L'annonce a été retirée du catalogue avec succès.",
          });
          setTimeout(() => setToastNotif(null), 4000);
        }
      }
    } catch (err) {
      console.error('Error executing delete:', err);
    } finally {
      setIsDeletingItem(false);
      setDeleteConfirmation((prev) => ({ ...prev, isOpen: false }));
    }
  };

  const handleMarkNotificationRead = async (notifId: string) => {
    try {
      await fetch(`/api/alerts/notifications/${notifId}/read`, {
        method: 'POST',
        headers: { ...getDeviceHeaders() },
      });
      setNotifications((prev) => prev.map((n) => (n.id === notifId ? { ...n, read: true } : n)));
    } catch (err) {
      console.error('Error marking notification read:', err);
    }
  };

  const handleMarkAllNotificationsRead = async () => {
    try {
      await fetch('/api/alerts/notifications/read-all', {
        method: 'POST',
        headers: { ...getDeviceHeaders() },
      });
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch (err) {
      console.error('Error marking all notifications read:', err);
    }
  };

  const handleSimulatePriceDrop = async (vehicleId: string, dropAmount: number) => {
    try {
      const res = await fetch(`/api/vehicles/${vehicleId}/simulate-price-drop`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getDeviceHeaders() },
        body: JSON.stringify({ dropAmount }),
      });
      const data = await res.json();
      if (res.ok) {
        // Fetch updated vehicles list
        const vRes = await fetch('/api/vehicles');
        const updatedVehicles = await vRes.json();
        if (Array.isArray(updatedVehicles)) {
          setVehicles(updatedVehicles);
          checkFavoritePriceDrops(updatedVehicles, favoritesSet, currency);
        }

        await fetchAlerts();
        await fetchAlertNotifications();
        setToastNotif({
          title: 'Baisse de prix simulée',
          message: data.message || 'Une alerte de baisse de prix a été enregistrée en réseau et en LocalStorage.',
        });
        setTimeout(() => setToastNotif(null), 5000);
      }
    } catch (err) {
      console.error('Error in simulate price drop:', err);
    }
  };

  const handleSimulateNewVehicleMatch = async () => {
    try {
      const newCarData = {
        title: 'Porsche Taycan 4S (2024)',
        price: 98000,
        category: 'Coupé',
        specs: {
          brand: 'Porsche',
          model: 'Taycan 4S',
          year: 2024,
          mileage: 12000,
          fuel: 'Électrique',
          transmission: 'Automatique',
          powerHP: 530,
          color: 'Bleu Gentiane',
        },
        description: 'Sublime Porsche Taycan 4S électrique, batterie Performance Plus.',
        features: ['Jantes 21"', 'Passage 0-100 en 4s', 'Toit panoramique', 'Suspension pneumatique'],
        images: ['https://images.unsplash.com/photo-1614162692292-7ac56d7f7f1e?auto=format&fit=crop&w=1200&q=80'],
      };

      const res = await fetch('/api/vehicles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newCarData),
      });

      if (res.ok) {
        await fetchVehicles();
        await fetchAlerts();
        await fetchAlertNotifications();
        setToastNotif({
          title: 'Nouveau véhicule correspondant',
          message: 'Porsche Taycan 4S ajoutée au catalogue — Alerte recherche déclenchée !',
        });
        setTimeout(() => setToastNotif(null), 5000);
      }
    } catch (err) {
      console.error('Error simulating new vehicle match:', err);
    }
  };

  // Handlers
  // La publication d'une annonce est réservée à l'administration : le serveur
  // exige un administrateur (requireAdmin). Sans ce garde-fou, un acheteur
  // remplissait un formulaire qui finissait en 401.
  const openCreateListing = () => {
    if (role !== 'admin') {
      setToastNotif({
        title: 'Publication réservée',
        message: 'Seul un administrateur peut publier une annonce.',
      });
      setTimeout(() => setToastNotif(null), 4000);
      return;
    }
    setIsCreateListingOpen(true);
  };

  const handleSelectVehicle = (vehicle: Vehicle) => {
    setSelectedVehicle(vehicle);
    trackVehicleView(vehicle);
  };

  const handleToggleFavorite = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setFavoritesSet((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

    fetch(`/api/vehicles/${id}/favorite`, { method: 'POST' }).catch(() => {});
  };

  const handleToggleCompare = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setCompareSet((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        if (next.size >= 4) {
          setToastNotif({
            title: 'Comparaison limitée',
            message: "Vous pouvez comparer jusqu'à 4 véhicules simultanément.",
          });
          setTimeout(() => setToastNotif(null), 5000);
          return prev;
        }
        next.add(id);
      }
      return next;
    });
  };

  const handleStartChatWithSeller = async (vehicle: Vehicle, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    // Sans compte, on ouvre la fenêtre de connexion : la messagerie exige une session.
    if (!canUseChat) {
      setIsAccountOpen(true);
      return;
    }
    setIsChatOpen(true);

    try {
      const res = await fetch('/api/chat/conversations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vehicleId: vehicle.id,
          messageText: `Bonjour, je suis intéressé par votre ${vehicle.title}`,
        }),
      });
      const newConv = await res.json();
      if (newConv && newConv.id) {
        setConversations((prev) => [newConv, ...prev.filter((c) => c.id !== newConv.id)]);
        setActiveConversationId(newConv.id);
      }
    } catch (err) {
      console.error('Error creating chat:', err);
    }
  };

  const handleConversationUpdated = (updated: ChatConversation) => {
    setConversations((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
  };

  const handleSendMessage = async (conversationId: string, text: string, offerAmount?: number) => {
    try {
      const res = await fetch(`/api/chat/conversations/${conversationId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, priceOffer: offerAmount }),
      });
      if (!res.ok) {
        const errorData = await res.json().catch(() => null);
        setToastNotif({
          title: res.status === 429 ? 'Trop de messages' : res.status === 403 ? 'Contact bloqué' : 'Message non envoyé',
          message:
            errorData?.error ||
            (res.status === 429
              ? 'Patientez un instant avant de renvoyer un message.'
              : 'Réessayez dans quelques instants.'),
        });
        setTimeout(() => setToastNotif(null), 5000);
        return;
      }
      const updatedConv = await res.json();
      if (updatedConv) {
        setConversations((prev) => prev.map((c) => (c.id === conversationId ? { ...c, lastMessage: text } : c)));
      }
    } catch (err) {
      console.error('Error sending message:', err);
    }
  };

  const handleVehicleCreated = (newVehicle: Vehicle) => {
    setVehicles((prev) => [newVehicle, ...prev]);
    setSelectedVehicle(newVehicle);
  };

  // Quitte la FAQ et retire #/faq de l'URL (retour navigateur si l'entrée vient de l'application).
  const leaveFaq = () => {
    leaveFaqUrl();
    setViewMode((prev) => (prev === 'faq' ? 'marketplace' : prev));
  };

  // Ouvre (ou referme) l'affichage des favoris : partagé par l'en-tête et le dock mobile.
  const openFavorites = () => {
    leaveFaq();
    setViewMode('marketplace');
    if (!showFavoritesOnly) {
      if (favoritesSet.size === 0) {
        setToastNotif({
          title: 'Aucun favori',
          message:
            "Vous n'avez encore aucun véhicule dans vos favoris. Cliquez sur le cœur d'une annonce pour l'ajouter.",
        });
        setTimeout(() => setToastNotif(null), 4000);
      } else {
        setShowFavoritesOnly(true);
        setToastNotif({
          title: 'Vos favoris',
          message: `Affichage de vos ${favoritesSet.size} véhicule(s) favori(s).`,
        });
        setTimeout(() => setToastNotif(null), 4000);
      }
    } else {
      setShowFavoritesOnly(false);
      setToastNotif({
        title: 'Catalogue complet',
        message: 'Affichage de tous les véhicules.',
      });
      setTimeout(() => setToastNotif(null), 4000);
    }
  };

  const openFaq = () => {
    openFaqUrl();
    setViewMode('faq');
    setShowFavoritesOnly(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Navigation du dock en bas d'écran sur téléphone.
  const handleMobileTab = (tab: MobileTab) => {
    setMobileTab(tab);
    if (tab === 'home') {
      leaveFaq();
      setViewMode('marketplace');
      setShowFavoritesOnly(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (tab === 'explore') {
      leaveFaq();
      setViewMode('marketplace');
      window.setTimeout(() => {
        document.getElementById('quick-search-box')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 50);
    } else if (tab === 'alerts') {
      setIsAlertsManagerOpen(true);
    } else if (tab === 'favorites') {
      openFavorites();
    } else if (tab === 'account') {
      setIsAccountOpen(true);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans flex flex-col selection:bg-slate-900 selection:text-white">
      {/* Top Main Navigation Header */}
      <Header
        activeRole={role}
        currency={currency}
        setCurrency={setCurrency}
        language={language}
        setLanguage={handleLanguageChange}
        favoritesCount={favoritesSet.size}
        compareCount={compareSet.size}
        unreadChatCount={conversations.reduce((total, conv) => total + (conv.unreadCount || 0), 0)}
        unreadAlertsCount={notifications.filter((n) => !n.read).length}
        onOpenFavorites={openFavorites}
        onOpenCompare={() => setIsCompareOpen(true)}
        canUseChat={canUseChat}
        onOpenChat={() => setIsChatOpen(true)}
        onOpenCreateListing={openCreateListing}
        onOpenAIChatbot={() => setIsAIChatbotOpen(true)}
        onOpenLoanCalc={() => setIsLoanCalculatorOpen(true)}
        onOpenAlertsManager={() => setIsAlertsManagerOpen(true)}
        onOpenFeedback={() => setIsFeedbackModalOpen(true)}
        onOpenAccount={() => setIsAccountOpen(true)}
        onNavigateHome={() => {
          leaveFaq();
          setViewMode('marketplace');
          setShowFavoritesOnly(false);
          setMobileTab('home');
        }}
        onOpenFAQ={openFaq}
        onOpenDashboard={role === 'admin' ? () => setViewMode('dashboard') : undefined}
      />

      {/* Floating Toast Notification Banner */}
      {toastNotif && (
        <div className="fixed top-20 left-4 right-4 z-50 sm:left-auto sm:right-4 sm:max-w-sm bg-slate-900 text-white p-4 rounded-2xl shadow-2xl flex items-start gap-3 animate-in slide-in-from-top-4 duration-300">
          <div className="p-2 rounded-xl bg-zinc-800 text-amber-400 shrink-0">
            <Bell className="w-5 h-5 animate-bounce" />
          </div>
          <div className="flex-1 min-w-0">
            <h4 className="font-extrabold text-sm">{toastNotif.title}</h4>
            <p className="text-xs text-slate-300 mt-0.5">{toastNotif.message}</p>
            {toastNotif.action && (
              <button
                onClick={toastNotif.action.onClick}
                className="mt-2 text-[11px] font-bold text-amber-300 hover:text-amber-200 underline underline-offset-2"
              >
                {toastNotif.action.label}
              </button>
            )}
          </div>
          <button onClick={() => setToastNotif(null)} className="text-slate-400 hover:text-white p-1">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Avis de nouvelle version (service worker en attente) */}
      <UpdateAvailableNotice />

      {/* Main View Area Switcher */}
      {viewMode === 'marketplace' || (viewMode === 'dashboard' && role !== 'admin') ? (
        <main className="flex-1 pb-28 md:pb-16 animate-fade-in-up">
          <HomeSearchPanel
            filters={filters}
            setFilters={setFilters}
            vehicles={catalogueVehicles.length > 0 ? catalogueVehicles : vehicles}
            language={language}
            totalResults={catalogueVehicles.length > 0 ? catalogueVehicles.length : vehicles.length}
            onSearch={() => {
              requestResultsScroll();
              void fetchVehicles();
            }}
            onReset={() => setFilters({ condition: 'All', sortBy: 'recent' })}
            onOpenFilters={() => setIsFiltersDrawerOpen(true)}
            onSaveSearch={() => {
              setAlertTargetVehicle(null);
              setIsCreateAlertOpen(true);
            }}
            onRevealResults={() => requestResultsScroll()}
          />

          <AdvancedFiltersDrawer
            isOpen={isFiltersDrawerOpen}
            onClose={() => setIsFiltersDrawerOpen(false)}
            filters={filters}
            setFilters={setFilters}
            vehicles={catalogueVehicles.length > 0 ? catalogueVehicles : vehicles}
            language={language}
            totalResults={vehicles.length}
            onSearch={() => {
              requestResultsScroll();
              void fetchVehicles();
            }}
            onReset={() => setFilters({ condition: 'All', sortBy: 'recent' })}
          />

          <CategoryShowcase
            vehicles={catalogueVehicles.length > 0 ? catalogueVehicles : vehicles}
            activeCategory={filters.category}
            language={language}
            onSelect={(category) => {
              requestResultsScroll();
              setFilters((prev) => ({ ...prev, category: category as VehicleFilter['category'] }));
            }}
          />

          {!showFavoritesOnly && (
            <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6 items-stretch">
              <HomeFeaturedSection
                id="home-featured-used"
                title="Véhicules d'occasion"
                subtitle="Une sélection de véhicules d'occasion disponibles tout de suite."
                seeAllLabel="Tous les véhicules d'occasion"
                vehicles={vehicles.filter((v) => v.condition === 'Occasion')}
                currency={currency}
                language={language}
                favoritesSet={favoritesSet}
                compareSet={compareSet}
                onToggleFavorite={handleToggleFavorite}
                onToggleCompare={handleToggleCompare}
                onSelectVehicle={handleSelectVehicle}
                onStartChat={handleStartChatWithSeller}
                onSeeAll={() => {
                  requestResultsScroll();
                  setFilters((prev) => ({ ...prev, condition: 'Occasion' }));
                }}
              />
              <HomeFeaturedSection
                id="home-featured-offers"
                title="Offres"
                subtitle="Véhicules neufs et certifiés / garantis, prêts à partir."
                seeAllLabel="Voir tous les véhicules"
                vehicles={vehicles.filter((v) => v.condition !== 'Occasion')}
                currency={currency}
                language={language}
                favoritesSet={favoritesSet}
                compareSet={compareSet}
                onToggleFavorite={handleToggleFavorite}
                onToggleCompare={handleToggleCompare}
                onSelectVehicle={handleSelectVehicle}
                onStartChat={handleStartChatWithSeller}
                onSeeAll={() => {
                  requestResultsScroll();
                  setFilters((prev) => ({ ...prev, condition: 'All' }));
                }}
              />
            </div>
          )}

          <InstallAppCard />

          <VehicleGrid
            vehicles={showFavoritesOnly ? vehicles.filter((v) => favoritesSet.has(v.id)) : vehicles}
            allVehicles={catalogueVehicles}
            currency={currency}
            language={language}
            filters={filters}
            setFilters={setFilters}
            favoritesSet={favoritesSet}
            compareSet={compareSet}
            onToggleFavorite={handleToggleFavorite}
            onToggleCompare={handleToggleCompare}
            onSelectVehicle={handleSelectVehicle}
            onStartChat={handleStartChatWithSeller}
            onOpenCreateListing={openCreateListing}
            isAdmin={role === 'admin'}
            showFavoritesOnly={showFavoritesOnly}
            onResetFavorites={() => setShowFavoritesOnly(false)}
            onOpenAccount={() => setIsAccountOpen(true)}
          />

          <AIRecommendationsSection
            vehicles={vehicles}
            currency={currency}
            language={language}
            favoritesSet={favoritesSet}
            compareSet={compareSet}
            accountUserId={accountUserId}
            onToggleFavorite={handleToggleFavorite}
            onToggleCompare={handleToggleCompare}
            onSelectVehicle={handleSelectVehicle}
            onStartChat={handleStartChatWithSeller}
          />

        </main>
      ) : viewMode === 'faq' ? (
        <main className="flex-1 pb-28 md:pb-16 animate-fade-in-up">
          <div className="bg-white border-b border-slate-100">
            <div className="max-w-5xl mx-auto px-4 py-5 md:py-6 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">Centre d'aide</p>
                <h1 className="text-lg sm:text-xl font-medium text-slate-900 tracking-tight">FAQ GRAUTOMOBILE</h1>
              </div>
              <button
                type="button"
                onClick={() => {
                  leaveFaq();
                  setMobileTab('home');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium transition"
              >
                ← Retour à l'accueil
              </button>
            </div>
          </div>
          <FAQSection
            onOpenChat={canUseChat ? () => setIsChatOpen(true) : undefined}
            onOpenAIChatbot={() => setIsAIChatbotOpen(true)}
          />
        </main>
      ) : (
        <main className="flex-1 pb-28 md:pb-16 animate-fade-in-up">
          <Suspense fallback={<div className="flex-1 flex items-center justify-center"><div className="p-8 text-slate-400 text-sm">Chargement…</div></div>}>
            <LazyDashboardView
              role={role}
              currency={currency}
              vehicles={vehicles}
              favoritesSet={favoritesSet}
              compareSet={compareSet}
              accountUserId={accountUserId}
              onToggleFavorite={handleToggleFavorite}
              onToggleCompare={handleToggleCompare}
              onSelectVehicle={handleSelectVehicle}
              onStartChat={handleStartChatWithSeller}
              onOpenCreateListing={openCreateListing}
              onDeleteVehicle={role === 'admin' ? handleRequestDeleteVehicle : undefined}
              stats={dashboardStats}
            />
          </Suspense>
        </main>
      )}

      {/* Footer */}
      <Footer
        isAdmin={role === 'admin'}
        onOpenCreateListing={openCreateListing}
        onOpenFAQ={openFaq}
        onOpenLegalNotice={(tab) => setLegalNoticeTab(tab || 'legal')}
        onOpenFeedback={() => setIsFeedbackModalOpen(true)}
      />

      {/* Dock de navigation mobile (écran téléphone) */}
      <MobileDock
        activeTab={mobileTab}
        language={language}
        favoritesCount={favoritesSet.size}
        unreadAlertsCount={notifications.filter((n) => !n.read).length}
        onHome={() => handleMobileTab('home')}
        onExplore={() => handleMobileTab('explore')}
        onAlerts={() => handleMobileTab('alerts')}
        onFavorites={() => handleMobileTab('favorites')}
        onAccount={() => handleMobileTab('account')}
      />

      {/* Floating Quick Feedback Trigger (Bottom Left) */}
      <button
        id="floating-feedback-trigger-btn"
        type="button"
        onClick={() => setIsFeedbackModalOpen(true)}
        className="fixed bottom-4 left-4 z-40 hidden md:flex bg-white/95 backdrop-blur-md hover:bg-slate-50 text-slate-800 shadow-md hover:shadow-lg rounded-full px-3 py-1.5 text-xs font-medium items-center gap-1.5 transition-all duration-200 hover:scale-105 active:scale-95 group"
        title="Donner votre avis sur GRAUTOMOBILE"
      >
        <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400 group-hover:rotate-12 transition-transform" />
        <span className="text-[11px] font-normal text-slate-700">Votre avis</span>
      </button>

      {/* Modals & Drawers */}
      <VehicleDetailModal
        vehicle={selectedVehicle}
        currency={currency}
        language={language}
        isFavorite={selectedVehicle ? favoritesSet.has(selectedVehicle.id) : false}
        onClose={() => setSelectedVehicle(null)}
        onToggleFavorite={handleToggleFavorite}
        onStartChat={handleStartChatWithSeller}
        onOpenQRCode={(v) => setIsQRCodeModalOpen(v)}
        onOpenReport={(v) => setIsReportModalOpen(v)}
        onOpenCreateAlert={(v) => {
          setAlertTargetVehicle(v);
          setIsCreateAlertOpen(true);
        }}
        // Suppression réservée à l'administrateur : un visiteur ne doit pas voir
        // ce bouton, que le serveur refuserait de toute façon.
        isAdmin={role === 'admin'}
        onDeleteVehicle={role === 'admin' ? handleRequestDeleteVehicle : undefined}
        onOpenPayment4x={(v) => setPayment4xTargetVehicle(v)}
        onOpenAIChat={(v) => {
          setSelectedVehicle(v);
          setIsAIChatbotOpen(true);
        }}
        similarVehicles={vehicles.filter((v) => v.id !== selectedVehicle?.id).slice(0, 3)}
        onSelectVehicle={setSelectedVehicle}
      />

      <Suspense fallback={<div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center"><p className="text-slate-400 text-xs">Chargement…</p></div>}>
        <LazyPayment4xModal
          vehicle={payment4xTargetVehicle}
          currency={currency}
          language={language}
          isOpen={payment4xTargetVehicle !== null}
          onClose={() => setPayment4xTargetVehicle(null)}
          onOrderCreated={(order) => {
            setToastNotif({
              title: 'Réservation 4X enregistrée !',
              message: `Dossier ${order.referenceCode} enregistré localement. Aucun paiement n'a été effectué : le parcours de commande est désactivé.`,
            });
            setTimeout(() => setToastNotif(null), 6000);
          }}
        />
      </Suspense>

      <CreatePriceAlertModal
        isOpen={isCreateAlertOpen}
        onClose={() => setIsCreateAlertOpen(false)}
        vehicle={alertTargetVehicle}
        searchFilter={filters}
        currency={currency}
        language={language}
        accountEmail={authSession?.user?.email ?? null}
        onAlertCreated={(newAlert) => {
          setAlerts((prev) => [newAlert, ...prev]);
        }}
      />

      <PriceAlertsManagerModal
        isOpen={isAlertsManagerOpen}
        onClose={() => {
          setIsAlertsManagerOpen(false);
          if ((window.location.hash || '').toLowerCase() === '#/alertes') {
            window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
          }
        }}
        alerts={alerts}
        notifications={notifications}
        vehicles={vehicles}
        currency={currency}
        favoritesSet={favoritesSet}
        onToggleAlert={handleToggleAlert}
        onUpdateAlert={handleUpdateAlert}
        onDeleteAlert={handleRequestDeleteAlert}
        onMarkNotificationRead={handleMarkNotificationRead}
        onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
        onSelectVehicle={setSelectedVehicle}
        onOpenCreateSearchAlert={() => {
          setAlertTargetVehicle(null);
          setIsCreateAlertOpen(true);
        }}
        onSimulatePriceDrop={handleSimulatePriceDrop}
        onSimulateNewVehicleMatch={handleSimulateNewVehicleMatch}
        isAdmin={role === 'admin'}
      />

      {canUseChat && (
        <LiveChatDrawer
          isOpen={isChatOpen}
          onClose={() => setIsChatOpen(false)}
          conversations={conversations}
          activeConversationId={activeConversationId}
          setActiveConversationId={setActiveConversationId}
          currency={currency}
          onSendMessage={handleSendMessage}
          onConversationUpdated={handleConversationUpdated}
        />
      )}

      <CreateListingModal
        key={isCreateListingOpen ? 'listing-ouverte' : 'listing-fermee'}
        isOpen={isCreateListingOpen}
        onClose={() => setIsCreateListingOpen(false)}
        onVehicleCreated={handleVehicleCreated}
        role={role}
      />

      <CompareModal
        isOpen={isCompareOpen}
        onClose={() => setIsCompareOpen(false)}
        vehicles={vehicles.filter((v) => compareSet.has(v.id))}
        allAvailableVehicles={vehicles}
        currency={currency}
        language={language}
        onSelectVehicle={handleSelectVehicle}
        onRemoveVehicle={(id) => handleToggleCompare(id)}
        onAddVehicleToCompare={(v) => handleToggleCompare(v.id)}
        onStartChatWithSeller={handleStartChatWithSeller}
      />

      <Suspense fallback={<div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center"><p className="text-slate-400 text-xs">Chargement…</p></div>}>
        <LazyLoanCalculatorModal
          isOpen={isLoanCalculatorOpen}
          onClose={() => setIsLoanCalculatorOpen(false)}
          currency={currency}
        />
      </Suspense>

      <AIChatbotDrawer
        isOpen={isAIChatbotOpen}
        onClose={() => setIsAIChatbotOpen(false)}
        currency={currency}
        selectedVehicle={selectedVehicle}
        vehicles={vehicles}
        onSelectVehicle={(v) => {
          setSelectedVehicle(v);
          setIsAIChatbotOpen(false);
        }}
      />

      <ReportModal vehicle={isReportModalOpen} onClose={() => setIsReportModalOpen(null)} />

      <QRCodeModal vehicle={isQRCodeModalOpen} onClose={() => setIsQRCodeModalOpen(null)} />

      <ConfirmDeleteModal
        isOpen={deleteConfirmation.isOpen}
        onClose={() => setDeleteConfirmation((prev) => ({ ...prev, isOpen: false }))}
        onConfirm={handleConfirmDelete}
        title={deleteConfirmation.type === 'vehicle' ? 'Supprimer cette annonce ?' : 'Supprimer cette alerte ?'}
        message={
          deleteConfirmation.type === 'vehicle'
            ? 'Êtes-vous sûr de vouloir supprimer définitivement cette annonce du catalogue ?'
            : 'Êtes-vous sûr de vouloir supprimer cette alerte de prix ? Vous ne recevrez plus de notifications pour cet élément.'
        }
        itemTitle={deleteConfirmation.title}
        itemType={deleteConfirmation.type}
        isDeleting={isDeletingItem}
      />

      <LegalNoticeModal
        isOpen={legalNoticeTab !== null}
        onClose={() => setLegalNoticeTab(null)}
        initialTab={legalNoticeTab || 'legal'}
      />

      <FeedbackModal
        isOpen={isFeedbackModalOpen}
        onClose={() => setIsFeedbackModalOpen(false)}
        userRole={role}
        onFeedbackSubmitted={(feedback) => {
          setToastNotif({
            title: 'Avis transmis avec succès !',
            message: `Merci pour votre note de ${feedback.rating}/5 étoiles.`,
          });
          setTimeout(() => setToastNotif(null), 5000);
        }}
      />

      <ResetPasswordModal
        token={passwordResetToken}
        onClose={() => {
          clearPasswordResetLink();
          setPasswordResetToken(null);
        }}
        onRequestSignIn={() => {
          clearPasswordResetLink();
          setPasswordResetToken(null);
          setIsAccountOpen(true);
        }}
      />

      <AccountModal
        isOpen={isAccountOpen}
        onClose={() => setIsAccountOpen(false)}
        favoritesCount={favoritesSet.size}
        onTriggerManualSync={handleTriggerManualSync}
        isSyncingRemote={isSyncingRemote}
        onRemoteFavorites={handleRemoteFavorites}
        isAdmin={role === 'admin'}
        onOpenDashboard={() => {
          setIsAccountOpen(false);
          setViewMode('dashboard');
        }}
      />
    </div>
  );
}
