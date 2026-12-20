import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Bell,
  BellRing,
  X,
  Trash2,
  CheckCircle2,
  TrendingDown,
  Plus,
  ExternalLink,
  Filter,
  Zap,
  ToggleLeft,
  ToggleRight,
  Clock,
  ArrowDownRight,
  Database,
  Heart,
  Smartphone,
} from 'lucide-react';
import { PriceAlert, AlertNotification, Vehicle, Currency } from '../types';
import { formatPrice } from '../utils/formatters';
import { ModalActions } from './ModalActions';
import {
  getStoredPriceDropLogs,
  clearStoredPriceDropLogs,
  markPriceDropLogRead,
  requestBrowserNotificationPermission,
  PriceDropLog,
} from '../utils/favoritePriceDropNotifier';

interface PriceAlertsManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  alerts: PriceAlert[];
  notifications: AlertNotification[];
  vehicles: Vehicle[];
  currency: Currency;
  favoritesSet: Set<string>;
  onToggleAlert: (alertId: string) => void;
  onUpdateAlert: (
    alertId: string,
    updates: { frequency?: PriceAlert['frequency']; notifyMethod?: PriceAlert['notifyMethod'] },
  ) => Promise<void> | void;
  onDeleteAlert: (alertId: string) => void;
  onMarkNotificationRead: (notifId: string) => void;
  onMarkAllNotificationsRead: () => void;
  onSelectVehicle: (vehicle: Vehicle) => void;
  onOpenCreateSearchAlert: () => void;
  onSimulatePriceDrop: (vehicleId: string, dropAmount: number) => Promise<void>;
  onSimulateNewVehicleMatch: () => Promise<void>;
  /** Simulateur de test : réservé à l'administrateur. */
  isAdmin?: boolean;
}

export const PriceAlertsManagerModal: React.FC<PriceAlertsManagerModalProps> = ({
  isOpen,
  onClose,
  alerts,
  notifications,
  vehicles,
  currency,
  favoritesSet,
  onToggleAlert,
  onUpdateAlert,
  onDeleteAlert,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onSelectVehicle,
  onOpenCreateSearchAlert,
  onSimulatePriceDrop,
  onSimulateNewVehicleMatch,
  isAdmin = false,
}) => {
  const [activeTab, setActiveTab] = useState<'alerts' | 'notifications' | 'local_favs' | 'simulator'>('alerts');
  const [selectedSimVehicleId, setSelectedSimVehicleId] = useState<string>(vehicles[0]?.id || '');
  const [simDropAmount, setSimDropAmount] = useState<number>(5000);
  const [simulating, setSimulating] = useState(false);
  const [simSuccessMsg, setSimSuccessMsg] = useState<string | null>(null);
  const [savingAlertId, setSavingAlertId] = useState<string | null>(null);

  const handleAlertSettingChange = async (
    alertId: string,
    updates: { frequency?: PriceAlert['frequency']; notifyMethod?: PriceAlert['notifyMethod'] },
  ) => {
    setSavingAlertId(alertId);
    try {
      await onUpdateAlert(alertId, updates);
    } finally {
      setSavingAlertId(null);
    }
  };

  // LocalStorage Price Drop Logs state
  const [localDropLogs, setLocalDropLogs] = useState<PriceDropLog[]>([]);
  const [browserNotifPermission, setBrowserNotifPermission] = useState<string>(
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'default',
  );

  useEffect(() => {
    setLocalDropLogs(getStoredPriceDropLogs());
  }, [isOpen, activeTab]);

  // Un client ne peut pas rester sur l'onglet simulateur.
  useEffect(() => {
    if (!isAdmin && activeTab === 'simulator') setActiveTab('alerts');
  }, [isAdmin, activeTab]);

  const handleRequestPermission = async () => {
    await requestBrowserNotificationPermission();
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setBrowserNotifPermission(Notification.permission);
    }
  };

  const handleClearLocalLogs = () => {
    clearStoredPriceDropLogs();
    setLocalDropLogs([]);
  };

  const handleMarkLocalLogRead = (logId: string) => {
    const updated = markPriceDropLogRead(logId);
    setLocalDropLogs(updated);
  };

  const unreadCount = notifications.filter((n) => !n.read).length;
  const unreadLocalCount = localDropLogs.filter((n) => !n.read).length;

  const handleSimulateDropSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSimVehicleId) return;
    setSimulating(true);
    setSimSuccessMsg(null);
    try {
      await onSimulatePriceDrop(selectedSimVehicleId, simDropAmount);
      setSimSuccessMsg(
        `Baisse de prix de ${(simDropAmount ?? 0).toLocaleString()} € simulée ! Une alerte vient d'être générée.`,
      );
      setTimeout(() => setSimSuccessMsg(null), 4000);
    } catch (err) {
      console.error('Error simulating price drop:', err);
    } finally {
      setSimulating(false);
    }
  };

  const handleSimulateNewMatchSubmit = async () => {
    setSimulating(true);
    setSimSuccessMsg(null);
    try {
      await onSimulateNewVehicleMatch();
      setSimSuccessMsg(`Nouveau véhicule ajouté ! Alerte de recherche déclenchée.`);
      setTimeout(() => setSimSuccessMsg(null), 4000);
    } catch (err) {
      console.error('Error simulating vehicle match:', err);
    } finally {
      setSimulating(false);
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
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 16 }}
            transition={{ type: 'spring', damping: 26, stiffness: 320 }}
            className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="bg-slate-900 text-white p-4 sm:p-6 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-slate-900/20 flex items-center justify-center text-slate-400 shadow-inner">
                  <BellRing className="w-6 h-6 stroke-[2.2]" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                      Centre d'Abonnement & Notifications
                    </span>
                    {unreadCount > 0 && (
                      <span className="text-rose-500 text-[10px] font-black">{unreadCount} non lues</span>
                    )}
                  </div>
                  <h2 className="text-xl font-black tracking-tight">Mes Alertes Prix & Recherches</h2>
                </div>
              </div>

              <button
                onClick={onClose}
                className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Tab Switcher Bar */}
            <div className="bg-slate-50 px-4 sm:px-6 pt-3 flex items-center justify-between gap-4 overflow-x-auto">
              <div className="flex space-x-2 rtl:space-x-reverse">
                <button
                  onClick={() => setActiveTab('alerts')}
                  className={`px-4 py-3 text-xs font-bold transition flex items-center gap-2 shrink-0 whitespace-nowrap ${
                    activeTab === 'alerts' ? 'text-slate-700' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Bell className="w-4 h-4" />
                  <span>Abonnements Actifs ({alerts.length})</span>
                </button>

                <button
                  onClick={() => setActiveTab('notifications')}
                  className={`px-4 py-3 text-xs font-bold transition flex items-center gap-2 relative shrink-0 whitespace-nowrap ${
                    activeTab === 'notifications' ? 'text-slate-700' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <TrendingDown className="w-4 h-4 text-slate-400" />
                  <span>Notifications Réseau</span>
                  {unreadCount > 0 && <span className="text-rose-500 text-[10px] font-bold">{unreadCount}</span>}
                </button>

                <button
                  onClick={() => setActiveTab('local_favs')}
                  className={`px-4 py-3 text-xs font-bold transition flex items-center gap-2 relative shrink-0 whitespace-nowrap ${
                    activeTab === 'local_favs' ? 'text-slate-700' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Database className="w-4 h-4 text-slate-400" />
                  <span>Favoris LocalStorage ({favoritesSet.size})</span>
                  {unreadLocalCount > 0 && (
                    <span className="text-rose-500 text-[10px] font-bold">{unreadLocalCount}</span>
                  )}
                </button>

                {isAdmin && (
                  <button
                    onClick={() => setActiveTab('simulator')}
                    className={`px-4 py-3 text-xs font-bold transition flex items-center gap-2 shrink-0 whitespace-nowrap ${
                      activeTab === 'simulator' ? 'text-slate-700' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Zap className="w-4 h-4 text-slate-400" />
                    <span>Simulateur d'Alerte (Test Live)</span>
                  </button>
                )}
              </div>

              {activeTab === 'alerts' && (
                <button
                  onClick={() => {
                    onClose();
                    onOpenCreateSearchAlert();
                  }}
                  className="hidden sm:flex items-center gap-1.5 mb-2 bg-slate-900 hover:bg-slate-900 text-white text-xs font-bold px-3 py-1.5 rounded-xl shadow transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nouvelle alerte</span>
                </button>
              )}
            </div>

            {/* Scrollable Modal Content */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              {/* TAB 1: ACTIVE ALERTS */}
              {activeTab === 'alerts' && (
                <div className="space-y-4">
                  {alerts.length === 0 ? (
                    <div className="p-12 text-center space-y-3 bg-slate-50 rounded-3xl">
                      <Bell className="w-12 h-12 text-slate-400 mx-auto opacity-50" />
                      <h3 className="text-base font-bold text-slate-800">Aucune alerte configurée pour le moment</h3>
                      <p className="text-xs text-slate-500 max-w-md mx-auto">
                        Abonnez-vous à un véhicule précis pour surveiller les baisses de prix ou enregistrez vos
                        critères de recherche pour recevoir des notifications en temps réel.
                      </p>
                      <button
                        onClick={() => {
                          onClose();
                          onOpenCreateSearchAlert();
                        }}
                        className="bg-slate-900 hover:bg-slate-900 text-white text-xs font-bold px-4 py-2.5 rounded-xl transition"
                      >
                        Créer ma première alerte
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {alerts.map((alert) => (
                        <div
                          key={alert.id}
                          className={`p-4 rounded-2xl transition-all ${
                            alert.active ? 'bg-white shadow-sm' : 'bg-slate-100 opacity-60'
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            {/* Alert Item Info */}
                            <div className="flex items-start gap-3 min-w-0">
                              {alert.type === 'vehicle_price_drop' && alert.vehicleImage ? (
                                <img
                                  src={alert.vehicleImage}
                                  alt=""
                                  className="w-14 h-11 rounded-xl object-cover shrink-0"
                                />
                              ) : (
                                <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-900 flex items-center justify-center shrink-0">
                                  <Filter className="w-5 h-5" />
                                </div>
                              )}

                              <div className="space-y-1 min-w-0">
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded ${
                                      alert.type === 'vehicle_price_drop'
                                        ? 'bg-amber-100 text-amber-700'
                                        : 'bg-slate-100 text-slate-700'
                                    }`}
                                  >
                                    {alert.type === 'vehicle_price_drop' ? 'Baisse de prix' : 'Recherche automatique'}
                                  </span>

                                </div>

                                <h4 className="font-extrabold text-slate-900 text-sm truncate">
                                  {alert.type === 'vehicle_price_drop' ? alert.vehicleTitle : alert.searchTitle}
                                </h4>

                                <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-1">
                                  {alert.targetPrice && (
                                    <span className="font-semibold text-emerald-600">
                                      Seuil cible : ≤ {formatPrice(alert.targetPrice, currency)}
                                    </span>
                                  )}
                                  {alert.notifyMethod !== 'app' && (
                                    <span>E-mail : {alert.email || 'adresse manquante'}</span>
                                  )}
                                </div>

                                {/* Réglages du canal et de la fréquence */}
                                <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-2 max-w-md">
                                  <label className="flex flex-col gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                    Canal
                                    <select
                                      value={alert.notifyMethod || 'both'}
                                      disabled={savingAlertId === alert.id}
                                      onChange={(e) =>
                                        void handleAlertSettingChange(alert.id, {
                                          notifyMethod: e.target.value as PriceAlert['notifyMethod'],
                                        })
                                      }
                                      className="px-2.5 py-1.5 rounded-lg bg-slate-50 text-xs font-semibold text-slate-800 normal-case tracking-normal outline-none focus:ring-2 focus:ring-slate-900 disabled:opacity-50"
                                    >
                                      <option value="email">E-mail</option>
                                      <option value="app">Application</option>
                                      <option value="both">Les deux (E-mail & Application)</option>
                                    </select>
                                  </label>
                                  <label className="flex flex-col gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                    Fréquence
                                    <select
                                      value={alert.frequency || 'instant'}
                                      disabled={savingAlertId === alert.id}
                                      onChange={(e) =>
                                        void handleAlertSettingChange(alert.id, {
                                          frequency: e.target.value as PriceAlert['frequency'],
                                        })
                                      }
                                      className="px-2.5 py-1.5 rounded-lg bg-slate-50 text-xs font-semibold text-slate-800 normal-case tracking-normal outline-none focus:ring-2 focus:ring-slate-900 disabled:opacity-50"
                                    >
                                      <option value="instant">Immédiat</option>
                                      <option value="daily">Quotidien (18h)</option>
                                      <option value="weekly">Hebdomadaire (lundi)</option>
                                    </select>
                                  </label>
                                </div>
                              </div>
                            </div>

                            {/* Controls */}
                            <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                              <button
                                onClick={() => onToggleAlert(alert.id)}
                                className="flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-slate-700 transition"
                                title={alert.active ? 'Désactiver' : 'Activer'}
                              >
                                {alert.active ? (
                                  <ToggleRight className="w-7 h-7 text-slate-400" />
                                ) : (
                                  <ToggleLeft className="w-7 h-7 text-slate-400" />
                                )}
                                <span>{alert.active ? 'Actif' : 'Pause'}</span>
                              </button>

                              <button
                                onClick={() => onDeleteAlert(alert.id)}
                                className="p-2 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-xl transition"
                                title="Supprimer l'alerte"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: RECEIVED NOTIFICATIONS */}
              {activeTab === 'notifications' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-500 pb-2">
                    <span>Historique des alertes déclenchées ({notifications.length})</span>
                    {notifications.some((n) => !n.read) && (
                      <button onClick={onMarkAllNotificationsRead} className="text-slate-900 hover:underline font-bold">
                        Tout marquer comme lu
                      </button>
                    )}
                  </div>

                  {notifications.length === 0 ? (
                    <div className="p-12 text-center space-y-2 text-slate-400">
                      <Clock className="w-10 h-10 mx-auto opacity-50" />
                      <p className="text-xs font-medium">Aucune notification reçue pour l'instant.</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {notifications.map((notif) => {
                        const matchedVehicle = vehicles.find((v) => v.id === notif.vehicleId);
                        return (
                          <div
                            key={notif.id}
                            className={`p-4 rounded-2xl transition ${
                              notif.read ? 'bg-slate-50/80' : 'bg-slate-50 shadow-sm'
                            }`}
                          >
                            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                              <div className="flex items-start gap-3 min-w-0">
                                <img
                                  src={notif.vehicleImage}
                                  alt=""
                                  className="w-16 h-12 rounded-xl object-cover shrink-0"
                                />

                                <div className="space-y-1 min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="font-black text-xs text-slate-900 flex items-center gap-1">
                                      {!notif.read && (
                                        <span className="w-2 h-2 rounded-full bg-slate-900 animate-ping"></span>
                                      )}
                                      {notif.title}
                                    </span>
                                  </div>

                                  <p className="text-xs text-slate-600 leading-snug">{notif.message}</p>

                                  {notif.oldPrice && notif.newPrice && (
                                    <div className="flex items-center gap-2 text-xs font-extrabold pt-1">
                                      <span className="line-through text-slate-400">
                                        {formatPrice(notif.oldPrice, currency)}
                                      </span>
                                      <span className="text-emerald-600 flex items-center gap-1">
                                        <ArrowDownRight className="w-3.5 h-3.5" />
                                        {formatPrice(notif.newPrice, currency)} (-
                                        {formatPrice(notif.oldPrice - notif.newPrice, currency)})
                                      </span>
                                    </div>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                                {matchedVehicle && (
                                  <button
                                    onClick={() => {
                                      onMarkNotificationRead(notif.id);
                                      onClose();
                                      onSelectVehicle(matchedVehicle);
                                    }}
                                    className="bg-slate-900 hover:bg-slate-900 text-white font-bold text-xs px-3.5 py-2 rounded-xl shadow transition flex items-center gap-1.5"
                                  >
                                    <span>Voir l'annonce</span>
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </button>
                                )}

                                {!notif.read && (
                                  <button
                                    onClick={() => onMarkNotificationRead(notif.id)}
                                    className="p-2 text-slate-400 hover:text-slate-700 rounded-lg"
                                    title="Marquer comme lu"
                                  >
                                    <CheckCircle2 className="w-4 h-4" />
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2.5: LOCALSTORAGE FAVORITES PRICE DROP NOTIFICATIONS */}
              {activeTab === 'local_favs' && (
                <div className="space-y-5">
                  {/* LocalStorage Banner */}
                  <div className="bg-gradient-to-r from-slate-900 via-rose-950 to-slate-900 text-white p-5 rounded-2xl shadow-lg flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <div className="p-3 bg-rose-500/20 text-rose-400 rounded-2xl shrink-0">
                        <Database className="w-6 h-6" />
                      </div>
                      <div className="space-y-1">
                        <div className="inline-flex items-center gap-1 text-[10px] font-black uppercase text-rose-300">
                          <Smartphone className="w-3 h-3 text-slate-400" />
                          Service Navigateur LocalStorage
                        </div>
                        <h4 className="font-extrabold text-sm sm:text-base text-white">
                          Suivi Automatique des Prix des Véhicules Favoris
                        </h4>
                        <p className="text-xs text-slate-300 max-w-lg leading-relaxed">
                          Chaque fois que vous ajoutez un véhicule en favori, son prix est mémorisé dans votre
                          navigateur (
                          <code className="bg-slate-800 text-rose-300 px-1 py-0.5 rounded font-mono">localStorage</code>
                          ). Dès qu'un prix baisse, une alerte est générée instantanément.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 shrink-0 w-full sm:w-auto">
                      <button
                        onClick={handleRequestPermission}
                        className="bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs px-4 py-2.5 rounded-xl shadow transition flex items-center justify-center gap-2"
                      >
                        <Bell className="w-4 h-4" />
                        <span>
                          {browserNotifPermission === 'granted'
                            ? '✓ Notifications Navigateur Activées'
                            : 'Activer Notifications Bureau'}
                        </span>
                      </button>

                      {localDropLogs.length > 0 && (
                        <button
                          onClick={handleClearLocalLogs}
                          className=" text-slate-300 font-bold text-xs transition flex items-center justify-center gap-1.5"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-slate-400" />
                          <span>Vider Historique LocalStorage</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* LocalStorage Logs List */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                      <span>Alertes enregistrées en local ({localDropLogs.length})</span>
                      <span>Clé : grautomobile_fav_price_drop_logs_v1</span>
                    </div>

                    {localDropLogs.length === 0 ? (
                      <div className="p-10 text-center space-y-3 bg-slate-50 rounded-2xl">
                        <Heart className="w-10 h-10 text-slate-400 mx-auto opacity-60" />
                        <h4 className="font-bold text-sm text-slate-800">
                          Aucune baisse de prix détectée sur vos favoris pour le moment
                        </h4>
                        <p className="text-xs text-slate-500 max-w-md mx-auto">
                          Ajoutez des véhicules à vos favoris en cliquant sur l'icône de cœur. Dès qu'un vendeur
                          baissera son prix, le service LocalStorage créera une alerte et vous informera via votre
                          navigateur.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {localDropLogs.map((log) => {
                          const matchedVehicle = vehicles.find((v) => v.id === log.vehicleId);
                          return (
                            <div
                              key={log.id}
                              className={`p-4 rounded-2xl transition ${
                                log.read ? 'bg-slate-50/80' : 'bg-rose-50/90 shadow-sm'
                              }`}
                            >
                              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                                <div className="flex items-start gap-3.5 min-w-0">
                                  {log.image ? (
                                    <img
                                      src={log.image}
                                      alt=""
                                      className="w-16 h-12 rounded-xl object-cover shrink-0"
                                    />
                                  ) : (
                                    <div className="w-12 h-12 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                                      <Heart className="w-6 h-6 fill-current" />
                                    </div>
                                  )}

                                  <div className="space-y-1 min-w-0">
                                    <div className="flex items-center gap-2">
                                      <span className="font-black text-xs text-slate-900 flex items-center gap-1.5">
                                        {!log.read && (
                                          <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping"></span>
                                        )}
                                        {log.title}
                                      </span>
                                      <span className="text-[10px] font-bold text-slate-400">
                                        {new Date(log.timestamp).toLocaleDateString('fr-FR', {
                                          hour: '2-digit',
                                          minute: '2-digit',
                                        })}
                                      </span>
                                    </div>

                                    <div className="flex items-center gap-2 text-xs font-extrabold pt-0.5">
                                      <span className="line-through text-slate-400">
                                        {formatPrice(log.oldPrice, currency)}
                                      </span>
                                      <span className="text-emerald-600 flex items-center gap-1">
                                        <ArrowDownRight className="w-3.5 h-3.5" />
                                        {formatPrice(log.newPrice, currency)} (-{formatPrice(log.dropAmount, currency)}{' '}
                                        / -{log.dropPercentage}%)
                                      </span>
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                                  {matchedVehicle && (
                                    <button
                                      onClick={() => {
                                        handleMarkLocalLogRead(log.id);
                                        onClose();
                                        onSelectVehicle(matchedVehicle);
                                      }}
                                      className="bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs px-3.5 py-2 rounded-xl shadow transition flex items-center gap-1.5"
                                    >
                                      <span>Voir l'Annonce</span>
                                      <ExternalLink className="w-3.5 h-3.5" />
                                    </button>
                                  )}

                                  {!log.read && (
                                    <button
                                      onClick={() => handleMarkLocalLogRead(log.id)}
                                      className="p-2 text-slate-400 hover:text-slate-700 rounded-lg"
                                      title="Marquer comme lu"
                                    >
                                      <CheckCircle2 className="w-4 h-4 text-slate-400" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: LIVE ALERTS TEST SIMULATOR (administrateur uniquement) */}
              {isAdmin && activeTab === 'simulator' && (
                <div className="space-y-6 bg-slate-50 p-4 sm:p-6 rounded-3xl">
                  <div>
                    <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                      <Zap className="w-5 h-5 text-slate-400" />
                      Simulateur Interactif de Baisse de Prix
                    </h3>
                    <p className="text-xs text-slate-500">
                      Choisissez un véhicule ci-dessous et simulez une baisse de prix pour voir instantanément les
                      notifications d'alerte s'activer dans l'application !
                    </p>
                  </div>

                  {simSuccessMsg && (
                    <div className="bg-emerald-50 text-emerald-800 p-4 rounded-2xl text-xs font-bold flex items-center gap-2 animate-in fade-in">
                      <CheckCircle2 className="w-5 h-5 text-slate-400 shrink-0" />
                      <span>{simSuccessMsg}</span>
                    </div>
                  )}

                  <form onSubmit={handleSimulateDropSubmit} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="sm:col-span-2 space-y-1">
                        <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                          Sélectionner un véhicule
                        </label>
                        <select
                          value={selectedSimVehicleId}
                          onChange={(e) => setSelectedSimVehicleId(e.target.value)}
                          className="w-full px-3.5 py-2.5 bg-white rounded-xl text-sm font-bold text-slate-900 outline-none"
                        >
                          {vehicles.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.title} — {formatPrice(v.price, currency)}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                          Montant baisse (€)
                        </label>
                        <select
                          value={simDropAmount}
                          onChange={(e) => setSimDropAmount(Number(e.target.value))}
                          className="w-full px-3.5 py-2.5 bg-white rounded-xl text-sm font-bold text-slate-900 outline-none"
                        >
                          <option value={2000}>- 2 000 €</option>
                          <option value={5000}>- 5 000 €</option>
                          <option value={10000}>- 10 000 €</option>
                          <option value={20000}>- 20 000 €</option>
                        </select>
                      </div>
                    </div>

                    <ModalActions
                      className="pt-2"
                      actions={[
                        {
                          key: 'simulate-drop',
                          label: simulating ? 'Traitement...' : 'Déclencher la Baisse de Prix !',
                          type: 'submit',
                          variant: 'amber',
                          icon: <TrendingDown className="h-4 w-4" />,
                          loading: simulating,
                        },
                        {
                          key: 'simulate-match',
                          label: 'Simuler Ajout Véhicule Correspondant',
                          onClick: handleSimulateNewMatchSubmit,
                          variant: 'primary',
                          icon: <Plus className="h-4 w-4" />,
                          disabled: simulating,
                        },
                      ]}
                    />
                  </form>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
