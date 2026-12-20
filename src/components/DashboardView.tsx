import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  TrendingUp,
  Eye,
  MessageSquare,
  Car,
  Plus,
  ShieldCheck,
  DollarSign,
  Trash2,
  Clock,
  FileText,
  Download,
  Flag,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { Vehicle, Currency, Role, DashboardStats } from '../types';
import { formatPrice } from '../utils/formatters';
import { generateVehicleInvoice } from '../utils/generateInvoicePDF';
import { generateVehicleSummaryPDF } from '../utils/generateVehicleSummaryPDF';
import { CHECKOUT_DISABLED_MESSAGE, CHECKOUT_ENABLED } from '../config/features';
import { AdminFAQManager } from './AdminFAQManager';
import { AdminCategoryManager } from './AdminCategoryManager';
import { AdminBankSettings } from './AdminBankSettings';
import { AdminReservationsList } from './AdminReservationsList';
import { AdminChatModeration } from './AdminChatModeration';
import { AIRecommendationsSection } from './AIRecommendationsSection';

export interface DashboardViewProps {
  role: Role;
  currency: Currency;
  vehicles: Vehicle[];
  favoritesSet: Set<string>;
  compareSet?: Set<string>;
  accountUserId?: string;
  onToggleFavorite?: (id: string, e: React.MouseEvent) => void;
  onToggleCompare?: (id: string, e: React.MouseEvent) => void;
  onSelectVehicle: (vehicle: Vehicle) => void;
  onStartChat?: (vehicle: Vehicle, e: React.MouseEvent) => void;
  onOpenCreateListing: () => void;
  onDeleteVehicle?: (vehicle: Vehicle) => void;
  stats: DashboardStats;
}

const SALES_TREND = [
  { month: 'Jan', sales: 42, revenue: 1250000 },
  { month: 'Fév', sales: 58, revenue: 1680000 },
  { month: 'Mar', sales: 74, revenue: 2100000 },
  { month: 'Avr', sales: 89, revenue: 2850000 },
  { month: 'Mai', sales: 110, revenue: 3400000 },
  { month: 'Juin', sales: 135, revenue: 4200000 },
];

const CATEGORY_DISTRIBUTION = [
  { name: 'SUV', value: 45, color: '#3b82f6' },
  { name: 'Coupé', value: 25, color: '#f59e0b' },
  { name: 'Berline', value: 20, color: '#10b981' },
  { name: 'Autres', value: 10, color: '#6366f1' },
];

export const DashboardView: React.FC<DashboardViewProps> = ({
  role,
  currency,
  vehicles,
  favoritesSet,
  compareSet = new Set(),
  accountUserId,
  onToggleFavorite = () => {},
  onToggleCompare = () => {},
  onSelectVehicle,
  onStartChat = () => {},
  onOpenCreateListing,
  onDeleteVehicle,
  stats,
}) => {
  const [dashTab, setDashTab] = useState<'buyer' | 'admin'>(role === 'admin' ? 'admin' : 'buyer');
  const [adminSubTab, setAdminSubTab] = useState<
    'catalogue' | 'analytics' | 'reservations' | 'bank' | 'categories' | 'faq' | 'moderation'
  >('catalogue');

  // Un client ne doit jamais rester sur l'onglet d'administration.
  useEffect(() => {
    if (role !== 'admin' && dashTab === 'admin') setDashTab('buyer');
  }, [role, dashTab]);
  const [pdfStatusMsg, setPdfStatusMsg] = useState<string | null>(null);

  const favoriteVehicles = vehicles.filter((v) => favoritesSet.has(v.id));

  const handleGenerateInvoice = async (vehicle: Vehicle) => {
    if (!CHECKOUT_ENABLED) {
      setPdfStatusMsg(CHECKOUT_DISABLED_MESSAGE);
      setTimeout(() => setPdfStatusMsg(null), 5000);
      return;
    }
    try {
      await generateVehicleInvoice(vehicle, currency);
      setPdfStatusMsg(`Facture PDF téléchargeable générée avec succès pour ${vehicle.title} !`);
      setTimeout(() => setPdfStatusMsg(null), 5000);
    } catch (err) {
      console.error('Error generating PDF invoice:', err);
    }
  };

  const handleGenerateSummaryPDF = async (vehicle: Vehicle) => {
    try {
      await generateVehicleSummaryPDF(vehicle, currency);
      setPdfStatusMsg(`Fiche récapitulative PDF téléchargée avec succès pour ${vehicle.title} !`);
      setTimeout(() => setPdfStatusMsg(null), 5000);
    } catch (err) {
      console.error('Error generating vehicle summary PDF:', err);
    }
  };

  // Défense en profondeur : la console d'administration n'existe que pour un administrateur.
  if (role !== 'admin') return null;

  return (
    <div className="max-w-7xl mx-auto px-4 my-8 space-y-8">
      {/* Toast Banner for PDF Generation */}
      {pdfStatusMsg && (
        <div className="bg-emerald-600 text-white p-4 rounded-2xl shadow-xl flex items-center justify-between animate-in slide-in-from-top duration-300">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-white/20 rounded-xl">
              <Download className="w-5 h-5 text-white animate-bounce" />
            </div>
            <div>
              <h4 className="font-extrabold text-sm">Facture de Vente Générée</h4>
              <p className="text-xs text-emerald-100 font-medium">{pdfStatusMsg}</p>
            </div>
          </div>
          <button onClick={() => setPdfStatusMsg(null)} className="p-1 hover:bg-white/20 rounded-lg text-emerald-100">
            ✕
          </button>
        </div>
      )}

      {/* Role Switcher Sub-Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 rounded-3xl shadow-sm">
        <div>
          <h1 className="text-xl font-black text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-slate-400" />
            Espace de Gestion & Suivi
          </h1>
          <p className="text-xs text-slate-500">
            Gestion du catalogue automobile officiel, réservations, demandes clients et analytics.
          </p>
        </div>

        <div className="flex items-center space-x-1 sm:space-x-2 bg-slate-100 p-1.5 rounded-2xl overflow-x-auto max-w-full">
          <button
            onClick={() => setDashTab('buyer')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
              dashTab === 'buyer' ? 'bg-slate-900 text-white shadow' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Espace Client
          </button>
          {/* La console d'administration n'existe que pour un compte administrateur. */}
          {role === 'admin' && (
            <button
              onClick={() => setDashTab('admin')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
                dashTab === 'admin' ? 'bg-slate-900 text-white shadow' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Console Administration
            </button>
          )}
        </div>
      </div>

      {/* DASHBOARD BUYER VIEW */}
      {dashTab === 'buyer' && (
        <div className="space-y-8">
          {/* Collaborative Filtering Recommendations Section */}
          <AIRecommendationsSection
            vehicles={vehicles}
            currency={currency}
            favoritesSet={favoritesSet}
            compareSet={compareSet}
            accountUserId={accountUserId}
            onToggleFavorite={onToggleFavorite}
            onToggleCompare={onToggleCompare}
            onSelectVehicle={onSelectVehicle}
            onStartChat={onStartChat}
          />

          <div>
            <h3 className="font-extrabold text-base text-slate-900 mb-2">
              Mes Véhicules Favoris ({favoriteVehicles.length})
            </h3>
            {favoriteVehicles.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {favoriteVehicles.map((v) => (
                  <div
                    key={v.id}
                    onClick={() => onSelectVehicle(v)}
                    className="bg-white p-4 rounded-2xl flex gap-3 cursor-pointer hover:shadow-md transition"
                  >
                    <img
                      src={
                        v.images?.[0] ||
                        'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=1200&q=80'
                      }
                      alt=""
                      className="w-20 h-16 rounded-xl object-cover shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <h4 className="font-bold text-xs text-slate-900 truncate">{v.title}</h4>
                      <p className="text-slate-900 font-extrabold text-xs mt-1">{formatPrice(v.price, currency)}</p>
                      <span className="text-[10px] text-slate-400 block mt-1">{v.location.city}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-white p-8 rounded-2xl text-center text-xs text-slate-400">
                Vous n'avez pas encore d'annonces mises en favoris. Cliquez sur le cœur d'une carte pour la retrouver
                ici.
              </div>
            )}
          </div>
        </div>
      )}

      {/* DASHBOARD ADMIN VIEW */}
      {dashTab === 'admin' && role === 'admin' && (
        <div className="space-y-6">
          {/* Admin Space Header Info */}
          <div className="bg-slate-950 text-white p-6 rounded-3xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4 shadow-sm">
            <div>
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Console d'administration
                </span>
              </div>
              <h2 className="text-base font-black mt-1">GRAUTOMOBILE CONTROL</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Publication exclusive des annonces certifiées, gestion du catalogue, des réservations et des paramètres
                de vente.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
              <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>Vendredi 31 Juillet 2026</span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start min-w-0">
            {/* Admin Left Sidebar / Navigation */}
            <div className="lg:col-span-3 flex flex-row lg:flex-col overflow-x-auto gap-2 pb-2 lg:pb-0 scrollbar-none shrink-0 min-w-0">
              <button
                onClick={() => setAdminSubTab('catalogue')}
                className={`w-full text-left px-4 py-3 rounded-2xl font-extrabold text-xs transition flex items-center gap-3 shrink-0 whitespace-nowrap ${
                  adminSubTab === 'catalogue'
                    ? 'bg-slate-900 text-white shadow-md shadow-slate-900/10'
                    : 'bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Car className="w-4 h-4 shrink-0" />
                <span>Catalogue & Annonces</span>
              </button>

              <button
                onClick={() => setAdminSubTab('analytics')}
                className={`w-full text-left px-4 py-3 rounded-2xl font-extrabold text-xs transition flex items-center gap-3 shrink-0 whitespace-nowrap ${
                  adminSubTab === 'analytics'
                    ? 'bg-slate-900 text-white shadow-md shadow-slate-900/10'
                    : 'bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <BarChart3 className="w-4 h-4 shrink-0" />
                <span>Statistiques & Analytics</span>
              </button>

              <button
                onClick={() => setAdminSubTab('reservations')}
                className={`w-full text-left px-4 py-3 rounded-2xl font-extrabold text-xs transition flex items-center gap-3 shrink-0 whitespace-nowrap ${
                  adminSubTab === 'reservations'
                    ? 'bg-slate-900 text-white shadow-md shadow-slate-900/10'
                    : 'bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <FileText className="w-4 h-4 shrink-0" />
                <span>Réservations & Bons</span>
              </button>

              <button
                onClick={() => setAdminSubTab('bank')}
                className={`w-full text-left px-4 py-3 rounded-2xl font-extrabold text-xs transition flex items-center gap-3 shrink-0 whitespace-nowrap ${
                  adminSubTab === 'bank'
                    ? 'bg-slate-900 text-white shadow-md shadow-slate-900/10'
                    : 'bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <DollarSign className="w-4 h-4 shrink-0" />
                <span>Financements 4X (RIB)</span>
              </button>

              <button
                onClick={() => setAdminSubTab('categories')}
                className={`w-full text-left px-4 py-3 rounded-2xl font-extrabold text-xs transition flex items-center gap-3 shrink-0 whitespace-nowrap ${
                  adminSubTab === 'categories'
                    ? 'bg-slate-900 text-white shadow-md shadow-slate-900/10'
                    : 'bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Car className="w-4 h-4 shrink-0" />
                <span>Catégories & Marques</span>
              </button>

              <button
                onClick={() => setAdminSubTab('faq')}
                className={`w-full text-left px-4 py-3 rounded-2xl font-extrabold text-xs transition flex items-center gap-3 shrink-0 whitespace-nowrap ${
                  adminSubTab === 'faq'
                    ? 'bg-slate-900 text-white shadow-md shadow-slate-900/10'
                    : 'bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <MessageSquare className="w-4 h-4 shrink-0" />
                <span>Gestion de la FAQ</span>
              </button>

              <button
                onClick={() => setAdminSubTab('moderation')}
                className={`w-full text-left px-4 py-3 rounded-2xl font-extrabold text-xs transition flex items-center gap-3 shrink-0 whitespace-nowrap ${
                  adminSubTab === 'moderation'
                    ? 'bg-slate-900 text-white shadow-md shadow-slate-900/10'
                    : 'bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Flag className="w-4 h-4 shrink-0" />
                <span>Modération messagerie</span>
              </button>
            </div>

            {/* Admin Main Workspace Content area */}
            <div className="lg:col-span-9 min-w-0 space-y-6">
              {/* SUBTAB 1: CATALOGUE & GESTION DES ANNONCES (ADMIN ONLY) */}
              {adminSubTab === 'catalogue' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                  {/* KPI Stats Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-white p-5 rounded-3xl shadow-sm space-y-2">
                      <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                        Véhicules Actifs
                      </span>
                      <div className="text-3xl font-black text-slate-900">{vehicles.length}</div>
                      <span className="text-[11px] text-emerald-500 font-bold flex items-center gap-1">
                        <TrendingUp className="w-3.5 h-3.5" /> 100% Modération Admin
                      </span>
                    </div>

                    <div className="bg-white p-5 rounded-3xl shadow-sm space-y-2">
                      <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                        Vues Catalogue
                      </span>
                      <div className="text-3xl font-black text-slate-900">
                        {(stats?.totalViews ?? 0).toLocaleString()}
                      </div>
                      <span className="text-[11px] text-slate-400 font-semibold">Trafic certifié</span>
                    </div>

                    <div className="bg-white p-5 rounded-3xl shadow-sm space-y-2">
                      <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                        Demandes Clients
                      </span>
                      <div className="text-3xl font-black text-amber-500">{stats.leadsCount}</div>
                      <span className="text-[11px] text-emerald-500 font-bold">Temps de réponse moyen : ~18 min</span>
                    </div>

                    <div className="bg-white p-5 rounded-3xl shadow-sm space-y-2">
                      <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                        Valeur du Parc
                      </span>
                      <div className="text-3xl font-black text-slate-900">
                        {formatPrice(stats.inventoryValueEUR, currency)}
                      </div>
                      <span className="text-[11px] text-slate-400 font-semibold">
                        {vehicles.length} fiches certifiées
                      </span>
                    </div>
                  </div>

                  {/* Action Bar */}
                  <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 bg-slate-900 text-white p-4 rounded-2xl">
                    <div>
                      <h3 className="font-extrabold text-sm flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-slate-400" />
                        Gestion Exclusive des Annonces Administrateur
                      </h3>
                      <p className="text-[11px] text-slate-400">
                        Seul l'administrateur est habilité à ajouter, modifier ou supprimer des fiches véhicules.
                      </p>
                    </div>
                    <button
                      onClick={onOpenCreateListing}
                      className="bg-slate-700 hover:bg-slate-700 text-white font-bold text-xs px-4 py-2.5 rounded-xl shadow flex items-center gap-2 shrink-0 transition active:scale-95"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Publier une nouvelle annonce</span>
                    </button>
                  </div>

                  {/* Listings Table */}
                  <div className="bg-white rounded-3xl overflow-hidden shadow-sm">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-slate-500 uppercase font-bold text-[10px]">
                          <tr>
                            <th className="p-4">Véhicule</th>
                            <th className="p-4">Prix</th>
                            <th className="p-4">Vues</th>
                            <th className="p-4">Favoris</th>
                            <th className="p-4">Statut</th>
                            <th className="p-4 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="font-medium">
                          {vehicles.map((v) => (
                            <tr key={v.id} className="hover:bg-slate-50/50 transition">
                              <td className="p-4 flex items-center gap-3">
                                <img
                                  src={
                                    v.images?.[0] ||
                                    'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=1200&q=80'
                                  }
                                  alt=""
                                  className="w-12 h-9 rounded-lg object-cover"
                                />
                                <div>
                                  <h4 className="font-bold text-slate-900 text-xs">{v.title}</h4>
                                  <span className="text-[10px] text-slate-400">
                                    {v.specs?.year} • {(v.specs?.mileage ?? 0).toLocaleString()} km
                                  </span>
                                </div>
                              </td>
                              <td className="p-4 font-extrabold text-slate-900">{formatPrice(v.price, currency)}</td>
                              <td className="p-4 text-slate-600">{v.viewsCount}</td>
                              <td className="p-4 text-slate-600">{v.favoritesCount}</td>
                              <td className="p-4">
                                <span className="text-emerald-600 text-[10px] font-extrabold">Certifié Admin</span>
                              </td>
                              <td className="p-4 text-right space-x-1 sm:space-x-2">
                                <button
                                  onClick={() => handleGenerateSummaryPDF(v)}
                                  className="p-1.5 text-slate-700 hover:bg-slate-50 rounded-lg transition"
                                  title="Télécharger Fiche PDF"
                                >
                                  <Download className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => handleGenerateInvoice(v)}
                                  className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg transition"
                                  title="Générer Facture PDF"
                                >
                                  <FileText className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => onSelectVehicle(v)}
                                  className="p-1.5 text-slate-700 hover:bg-slate-50 rounded-lg transition"
                                  title="Voir"
                                >
                                  <Eye className="w-4 h-4" />
                                </button>
                                {onDeleteVehicle && (
                                  <button
                                    onClick={() => onDeleteVehicle(v)}
                                    className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg transition"
                                    title="Supprimer la fiche du catalogue"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Section Ventes Conclues & Facturation PDF */}
                  <div className="bg-white rounded-3xl p-6 space-y-4 shadow-sm">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4">
                      <div>
                        <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
                          <FileText className="w-5 h-5 text-slate-400" />
                          Exportations & Factures de Vente Officielles
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Générez et téléchargez instantanément les factures au format PDF aux normes comptables.
                        </p>
                      </div>

                      {vehicles[0] && (
                        <button
                          onClick={() => handleGenerateInvoice(vehicles[0])}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-4 py-2.5 rounded-xl shadow flex items-center gap-2 transition self-start sm:self-auto"
                        >
                          <Download className="w-4 h-4" />
                          <span>Générer Facture Récente</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {vehicles.slice(0, 4).map((vehicle, idx) => {
                        const mockBuyers = [
                          'M. Laurent Mercier',
                          'Mme Sophie Bernard',
                          'Cabinet Conseil L&M',
                          'M. Thomas Dubois',
                        ];
                        const mockDates = ['21/07/2026', '18/07/2026', '12/07/2026', '05/07/2026'];
                        const buyer = mockBuyers[idx % mockBuyers.length];
                        const date = mockDates[idx % mockDates.length];

                        return (
                          <div
                            key={`sale-${vehicle.id}`}
                            className="p-4 rounded-2xl bg-slate-50/50 flex items-center justify-between gap-3 transition"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <img
                                src={
                                  vehicle.images?.[0] ||
                                  'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=1200&q=80'
                                }
                                alt={vehicle.title}
                                className="w-14 h-11 rounded-xl object-cover shrink-0"
                              />
                              <div className="min-w-0">
                                <h4 className="font-bold text-xs text-slate-900 truncate">{vehicle.title}</h4>
                                <p className="text-[11px] text-slate-500 font-medium truncate mt-0.5">
                                  Client : <span className="font-semibold text-slate-700">{buyer}</span>
                                </p>
                                <div className="flex items-center gap-2 mt-1">
                                  <span className="text-xs font-extrabold text-slate-900">
                                    {formatPrice(vehicle.price, currency)}
                                  </span>
                                  <span className="text-[10px] text-slate-400">• {date}</span>
                                </div>
                              </div>
                            </div>

                            <button
                              onClick={() => handleGenerateInvoice(vehicle)}
                              className="px-3.5 py-2 rounded-xl bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-700 font-bold text-xs shrink-0 flex items-center gap-1.5 transition"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              <span>Facture PDF</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {adminSubTab === 'analytics' && (
                <div className="space-y-6 animate-in fade-in duration-300">
                  {/* Admin KPI Header */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="bg-slate-800 text-white p-5 rounded-3xl space-y-1 shadow-lg">
                      <span className="text-[10px] uppercase font-bold text-slate-400">Volume de Transactions H2</span>
                      <div className="text-3xl font-black">4,2M €</div>
                      <span className="text-xs text-slate-400">+24% vs mois dernier</span>
                    </div>

                    <div className="bg-slate-900 text-white p-5 rounded-3xl space-y-1 shadow-lg">
                      <span className="text-[10px] uppercase font-bold text-slate-400">Commissions Plateforme</span>
                      <div className="text-3xl font-black text-emerald-400">126,000 €</div>
                      <span className="text-xs text-slate-300">3% sur ventes conclues</span>
                    </div>

                    <div className="bg-slate-900 text-white p-5 rounded-3xl space-y-1 shadow-lg">
                      <span className="text-[10px] uppercase font-bold text-slate-400">
                        Véhicules Certifiés en Stock
                      </span>
                      <div className="text-3xl font-black text-amber-400">{vehicles.length} Véhicules</div>
                      <span className="text-xs text-slate-300">Modération 100% active</span>
                    </div>
                  </div>

                  {/* Recharts Analytics Section */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-w-0">
                    <div className="lg:col-span-8 min-w-0 bg-white p-6 rounded-3xl space-y-4 shadow-sm">
                      <h3 className="font-extrabold text-sm text-slate-900">Évolution du Volume des Ventes (€)</h3>
                      <div className="h-64 w-full min-w-0">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={SALES_TREND}>
                            <CartesianGrid strokeDasharray="3 3" opacity={0.1} />
                            <XAxis dataKey="month" stroke="#888888" fontSize={11} />
                            <YAxis stroke="#888888" fontSize={11} />
                            <Tooltip />
                            <Area type="monotone" dataKey="revenue" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.2} />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    <div className="lg:col-span-4 min-w-0 bg-white p-6 rounded-3xl space-y-4 shadow-sm">
                      <h3 className="font-extrabold text-sm text-slate-900">Répartition des Catégories</h3>
                      <div className="h-64 w-full min-w-0">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={CATEGORY_DISTRIBUTION}
                              dataKey="value"
                              nameKey="name"
                              cx="50%"
                              cy="50%"
                              outerRadius={70}
                              label
                            >
                              {CATEGORY_DISTRIBUTION.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={entry.color} />
                              ))}
                            </Pie>
                            <Tooltip />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {adminSubTab === 'reservations' && (
                <div className="animate-in fade-in duration-300">
                  <AdminReservationsList />
                </div>
              )}

              {adminSubTab === 'bank' && (
                <div className="animate-in fade-in duration-300">
                  <AdminBankSettings currency={currency} />
                </div>
              )}

              {adminSubTab === 'categories' && (
                <div className="animate-in fade-in duration-300">
                  <AdminCategoryManager />
                </div>
              )}

              {adminSubTab === 'faq' && (
                <div className="animate-in fade-in duration-300">
                  <AdminFAQManager />
                </div>
              )}

              {adminSubTab === 'moderation' && <AdminChatModeration />}
            </div>
          </div>

          {/* Collaborative Filtering Recommendations Section on Dashboard */}
          <AIRecommendationsSection
            vehicles={vehicles}
            currency={currency}
            favoritesSet={favoritesSet}
            compareSet={compareSet}
            accountUserId={accountUserId}
            onToggleFavorite={onToggleFavorite}
            onToggleCompare={onToggleCompare}
            onSelectVehicle={onSelectVehicle}
            onStartChat={onStartChat}
          />
        </div>
      )}
    </div>
  );
};
