import React, { useState, useEffect } from 'react';
import {
  Building2,
  Check,
  Save,
  RotateCcw,
  CheckCircle2,
  Clock,
  FileText,
  ShieldCheck,
  AlertCircle,
  Eye,
  Mail,
  Send,
  X,
  FileCheck,
  Printer,
  User,
} from 'lucide-react';
import {
  BankDetails,
  EMPTY_BANK_DETAILS,
  getAdminBankDetails,
  saveAdminBankDetails,
  loadAdminBankDetailsFromServer,
  getAll4xOrders,
  load4xOrdersFromServer,
  update4xOrderStatus,
  update4xOrderFields,
  Order4x,
} from '../utils/payment4x';
import { formatPrice } from '../utils/formatters';
import { Currency } from '../types';
import { motion, AnimatePresence } from 'motion/react';

interface AdminBankSettingsProps {
  currency?: Currency;
}

export const AdminBankSettings: React.FC<AdminBankSettingsProps> = ({ currency = 'EUR' }) => {
  const activeCurrency: Currency = (currency as Currency) || 'EUR';
  const [bankDetails, setBankDetails] = useState<BankDetails>(EMPTY_BANK_DETAILS);
  const [savedSuccessMsg, setSavedSuccessMsg] = useState<string | null>(null);
  const [orders, setOrders] = useState<Order4x[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<Order4x | null>(null);

  // Verification states inside modal
  const [emailSending, setEmailSending] = useState(false);
  const [emailSuccess, setEmailSuccess] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const localBankDetails = getAdminBankDetails();
    setBankDetails(localBankDetails);
    setOrders(getAll4xOrders());

    loadAdminBankDetailsFromServer()
      .then((remote) => {
        if (cancelled) return;
        if (remote) {
          setBankDetails(remote);
        } else if (localBankDetails.accountHolder || localBankDetails.iban) {
          // Première utilisation du serveur : on y envoie les coordonnées déjà saisies localement.
          saveAdminBankDetails(localBankDetails);
        }
      })
      .catch(() => {});

    load4xOrdersFromServer()
      .then((remote) => {
        if (!cancelled && remote) setOrders(remote);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  const handleSaveDetails = (e: React.FormEvent) => {
    e.preventDefault();
    saveAdminBankDetails(bankDetails);
    setSavedSuccessMsg('Coordonnées bancaires enregistrées et publiées pour le paiement 4X !');
    setTimeout(() => setSavedSuccessMsg(null), 4000);
  };

  const handleResetDetails = () => {
    if (window.confirm('Voulez-vous effacer les coordonnées bancaires enregistrées ?')) {
      setBankDetails(EMPTY_BANK_DETAILS);
      saveAdminBankDetails(EMPTY_BANK_DETAILS);
      setSavedSuccessMsg('Coordonnées bancaires effacées.');
      setTimeout(() => setSavedSuccessMsg(null), 3000);
    }
  };

  const handleUpdateStatus = (orderId: string, newStatus: Order4x['status']) => {
    update4xOrderStatus(orderId, newStatus);
    const refreshed = getAll4xOrders();
    setOrders(refreshed);
    if (selectedOrder && selectedOrder.id === orderId) {
      const match = refreshed.find((o) => o.id === orderId);
      if (match) setSelectedOrder(match);
    }
  };

  const handleValidateDocs = (orderId: string) => {
    update4xOrderFields(orderId, { isDocumentsValidated: true });
    const refreshed = getAll4xOrders();
    setOrders(refreshed);
    const match = refreshed.find((o) => o.id === orderId);
    if (match) setSelectedOrder(match);
  };

  const handleGenerateContract = (orderId: string) => {
    update4xOrderFields(orderId, { isContractGenerated: true });
    const refreshed = getAll4xOrders();
    setOrders(refreshed);
    const match = refreshed.find((o) => o.id === orderId);
    if (match) setSelectedOrder(match);
  };

  const handleSendContractEmail = (order: Order4x) => {
    setEmailSending(true);
    setEmailSuccess(false);

    // Simulate sending email API call
    setTimeout(() => {
      update4xOrderFields(order.id, { isContractSent: true });
      const refreshed = getAll4xOrders();
      setOrders(refreshed);
      const match = refreshed.find((o) => o.id === order.id);
      if (match) setSelectedOrder(match);

      setEmailSending(false);
      setEmailSuccess(true);
      setTimeout(() => setEmailSuccess(false), 5000);
    }, 1500);
  };

  return (
    <div className="space-y-6">
      {/* Toast notice */}
      {savedSuccessMsg && (
        <div className="bg-emerald-600 text-white p-4 rounded-2xl shadow-lg flex items-center gap-3 animate-in fade-in duration-300">
          <CheckCircle2 className="w-5 h-5 text-white shrink-0" />
          <span className="text-xs font-bold">{savedSuccessMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* RIB Admin Form */}
        <div className="lg:col-span-6 bg-white p-6 rounded-3xl shadow-sm space-y-5">
          <div className="flex items-center justify-between pb-4">
            <div>
              <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
                <Building2 className="w-5 h-5 text-slate-400" />
                Adresse & Coordonnées Bancaires (RIB Admin)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Définit l'IBAN pour la réception des virements du paiement en 4x sans frais.
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveDetails} className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">Titulaire du Compte (Bénéficiaire)</label>
              <input
                type="text required"
                value={bankDetails.accountHolder}
                onChange={(e) => setBankDetails({ ...bankDetails, accountHolder: e.target.value })}
                className="w-full bg-slate-50 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-slate-900 outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Numéro IBAN</label>
                <input
                  type="text required"
                  value={bankDetails.iban}
                  onChange={(e) => setBankDetails({ ...bankDetails, iban: e.target.value })}
                  className="w-full bg-slate-50 rounded-xl px-3.5 py-2.5 text-xs font-mono font-bold text-slate-900 focus:ring-2 focus:ring-slate-900 outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Code BIC / SWIFT</label>
                <input
                  type="text required"
                  value={bankDetails.bic}
                  onChange={(e) => setBankDetails({ ...bankDetails, bic: e.target.value })}
                  className="w-full bg-slate-50 rounded-xl px-3.5 py-2.5 text-xs font-mono font-bold text-slate-900 focus:ring-2 focus:ring-slate-900 outline-none"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">Nom de l'établissement bancaire</label>
              <input
                type="text required"
                value={bankDetails.bankName}
                onChange={(e) => setBankDetails({ ...bankDetails, bankName: e.target.value })}
                className="w-full bg-slate-50 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-slate-900 outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">Adresse de l'agence bancaire</label>
              <input
                type="text"
                value={bankDetails.bankAddress || ''}
                onChange={(e) => setBankDetails({ ...bankDetails, bankAddress: e.target.value })}
                className="w-full bg-slate-50 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-slate-900 outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">Consignes de virement (Indiquées à l'acheteur)</label>
              <textarea
                rows={2}
                value={bankDetails.instructions || ''}
                onChange={(e) => setBankDetails({ ...bankDetails, instructions: e.target.value })}
                className="w-full bg-slate-50 rounded-xl px-3.5 py-2.5 text-xs font-medium text-slate-900 focus:ring-2 focus:ring-slate-900 outline-none"
              />
            </div>

            <div className="pt-2 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleResetDetails}
                className="px-4 py-2.5 bg-slate-100 text-slate-600 rounded-xl font-bold text-xs hover:bg-slate-200 transition flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Réinitialiser</span>
              </button>

              <button
                type="submit"
                className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-extrabold text-xs shadow-md transition flex items-center gap-2"
              >
                <Save className="w-4 h-4" />
                <span>Mettre à jour le RIB Admin</span>
              </button>
            </div>
          </form>
        </div>

        {/* Orders in 4x list */}
        <div className="lg:col-span-6 bg-white p-6 rounded-3xl shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-4">
            <div>
              <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
                <FileText className="w-5 h-5 text-slate-400" />
                Suivi des Dossiers 4X & Justificatifs
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Validation de la 1ère mensualité (25% + livraison) et des pièces.
              </p>
            </div>
            <span className="text-emerald-600 text-xs font-black">{orders.length} dossier(s)</span>
          </div>

          {orders.length > 0 ? (
            <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
              {orders.map((ord) => (
                <div key={ord.id} className="p-4 rounded-2xl bg-slate-50/60 space-y-3 transition">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-black text-xs text-slate-900">{ord.referenceCode}</span>
                      <span className="text-xs font-bold text-slate-900 truncate max-w-[140px]">
                        {ord.vehicleTitle}
                      </span>
                    </div>

                    <span
                      className={`text-[10px] font-black ${
                        ord.status === 'deposit_validated'
                          ? 'bg-emerald-500/20 text-emerald-600'
                          : ord.status === 'completed'
                            ? 'bg-slate-900/20 text-slate-900'
                            : 'bg-amber-500/20 text-amber-600'
                      }`}
                    >
                      {ord.status === 'deposit_validated'
                        ? '1ère Tranche (25%) Validée'
                        : ord.status === 'completed'
                          ? 'Payé en totalité'
                          : '1ère Tranche (25%) En Attente'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs text-slate-600 bg-white p-2.5 rounded-xl">
                    <div>
                      <span className="text-[10px] text-slate-400 block font-semibold">Acheteur</span>
                      <strong className="text-slate-900 truncate block max-w-[140px]">{ord.buyerName}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-semibold">1ère Tranche (+Livraison)</span>
                      <strong className="text-emerald-600 font-extrabold">
                        {formatPrice(ord.depositAmountEUR, activeCurrency)}
                      </strong>
                    </div>
                  </div>

                  {/* Documents & Contract indicators */}
                  <div className="flex items-center gap-2.5 text-[10px] font-semibold text-slate-500">
                    <span
                      className={`flex items-center gap-1 ${ord.identityCardUrl ? 'text-emerald-600' : 'text-amber-500'}`}
                    >
                      <FileCheck className="w-3.5 h-3.5" />
                      {ord.identityCardUrl ? '4 Justificatifs reçus' : 'Sans justificatif'}
                    </span>
                    <span>•</span>
                    <span className={ord.isDocumentsValidated ? 'text-emerald-600' : 'text-slate-400'}>
                      {ord.isDocumentsValidated ? 'Vérifié' : 'Non vérifié'}
                    </span>
                    <span>•</span>
                    <span className={ord.isContractGenerated ? 'text-slate-900 font-bold' : 'text-slate-400'}>
                      {ord.isContractGenerated ? 'Contrat prêt' : 'Pas de contrat'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[10px] text-slate-400">
                      Du {new Date(ord.createdAt).toLocaleDateString('fr-FR')}
                    </span>

                    <div className="flex items-center gap-1.5">
                      {/* Check documents button */}
                      <button
                        onClick={() => setSelectedOrder(ord)}
                        className="px-2.5 py-1 bg-slate-50 text-slate-700 font-extrabold text-[11px] rounded-lg transition shadow-sm hover:bg-slate-100 flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5 shrink-0" />
                        <span>Vérifier dossier</span>
                      </button>

                      {ord.status === 'pending_deposit' && (
                        <button
                          onClick={() => handleUpdateStatus(ord.id, 'deposit_validated')}
                          className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] rounded-lg transition shadow-sm flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Valider Virement</span>
                        </button>
                      )}

                      {ord.status === 'deposit_validated' && (
                        <button
                          onClick={() => handleUpdateStatus(ord.id, 'completed')}
                          className="px-2.5 py-1 bg-slate-900 hover:bg-slate-900 text-white font-bold text-[11px] rounded-lg transition shadow-sm"
                        >
                          Soldé
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-8 text-center bg-slate-50 rounded-2xl space-y-2">
              <Clock className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-xs text-slate-500 font-medium">
                Aucun dossier de paiement 4X enregistré pour l'instant.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* DETAILED VERIFICATION & GENERATION OVERLAY MODAL */}
      <AnimatePresence>
        {selectedOrder && (
          <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl relative overflow-y-auto max-h-[90vh] flex flex-col"
            >
              {/* Modal Header */}
              <div className="bg-gradient-to-r from-slate-900 to-slate-900 p-5 text-white flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-slate-400" />
                  <div>
                    <h3 className="font-extrabold text-xs sm:text-sm uppercase tracking-wider">
                      Vérification & Génération Administrative - Paiement 4X
                    </h3>
                    <p className="text-[11px] text-slate-400 font-medium">
                      Dossier de virement 4x référence {selectedOrder.referenceCode}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedOrder(null)}
                  className="w-8 h-8 rounded-full bg-black/20 hover:bg-black/40 flex items-center justify-center transition text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-5 sm:p-6 space-y-6 overflow-y-auto flex-1">
                {/* 1. Buyer & Vehicle info */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="bg-slate-50 p-4 rounded-2xl space-y-2.5">
                    <h4 className="font-extrabold text-xs text-slate-900 flex items-center gap-1.5 uppercase">
                      <User className="w-4 h-4 text-slate-400" />
                      Coordonnées de l'acheteur
                    </h4>
                    <div className="text-xs space-y-1 text-slate-600">
                      <div>
                        <span className="text-slate-400">Nom complet :</span>{' '}
                        <strong className="text-slate-900">{selectedOrder.buyerName}</strong>
                      </div>
                      <div>
                        <span className="text-slate-400">Email :</span>{' '}
                        <strong className="text-slate-900 font-mono">{selectedOrder.buyerEmail}</strong>
                      </div>
                      <div>
                        <span className="text-slate-400">Téléphone :</span>{' '}
                        <strong className="text-slate-900 font-mono">{selectedOrder.buyerPhone}</strong>
                      </div>
                      <div className="flex gap-1">
                        <span className="text-slate-400 shrink-0">Adresse :</span>{' '}
                        <strong className="text-slate-900 block leading-snug">{selectedOrder.buyerAddress}</strong>
                      </div>
                    </div>
                  </div>

                  <div className="bg-slate-50 p-4 rounded-2xl space-y-2.5">
                    <h4 className="font-extrabold text-xs text-slate-900 flex items-center gap-1.5 uppercase">
                      <Building2 className="w-4 h-4 text-slate-400" />
                      Véhicule & Plan financier
                    </h4>
                    <div className="text-xs space-y-1 text-slate-600">
                      <div>
                        <span className="text-slate-400">Modèle :</span>{' '}
                        <strong className="text-slate-900">{selectedOrder.vehicleTitle}</strong>
                      </div>
                      <div>
                        <span className="text-slate-400">Prix véhicule :</span>{' '}
                        <strong className="text-slate-900">
                          {formatPrice(selectedOrder.totalPriceEUR, activeCurrency)}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-400">Frais livraison :</span>{' '}
                        <strong className="text-emerald-600 font-extrabold">+ 600,00 € (Livré d'office)</strong>
                      </div>
                      <div>
                        <span className="text-slate-400">1ère Tranche :</span>{' '}
                        <strong className="text-emerald-600 font-extrabold">
                          {formatPrice(selectedOrder.depositAmountEUR, activeCurrency)}
                        </strong>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. Documents Section */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between pb-2">
                    <h4 className="font-black text-xs text-slate-900 uppercase tracking-wider flex items-center gap-2">
                      <FileCheck className="w-4 h-4 text-slate-400" />
                      Pièces justificatives fournies par le client
                    </h4>
                    <span
                      className={`text-[10px] font-black flex items-center gap-1 ${selectedOrder.isDocumentsValidated ? 'text-emerald-700' : 'text-amber-700'}`}
                    >
                      {selectedOrder.isDocumentsValidated ? (
                        <>
                          <Check className="w-3 h-3 text-slate-400" />
                          <span>Validées par l'admin</span>
                        </>
                      ) : (
                        <>
                          <AlertCircle className="w-3 h-3 text-slate-400" />
                          <span>En attente de validation</span>
                        </>
                      )}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Document 1: Pièce d'identité */}
                    <div className="p-3 bg-slate-50 rounded-xl flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[10px] text-slate-400 uppercase font-bold block">
                          1. Pièce d'identité
                        </span>
                        <span className="text-xs font-semibold text-slate-900 truncate block">
                          {selectedOrder.identityCardUrl || 'Non fournie'}
                        </span>
                      </div>
                      {selectedOrder.identityCardUrl && (
                        <span className="bg-emerald-500/10 text-emerald-600 text-[10px] font-bold px-2 py-0.5 rounded">
                          Reçu
                        </span>
                      )}
                    </div>

                    {/* Document 2: Justificatif de domicile */}
                    <div className="p-3 bg-slate-50 rounded-xl flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[10px] text-slate-400 uppercase font-bold block">
                          2. Justificatif de domicile
                        </span>
                        <span className="text-xs font-semibold text-slate-900 truncate block">
                          {selectedOrder.proofOfAddressUrl || 'Non fourni'}
                        </span>
                      </div>
                      {selectedOrder.proofOfAddressUrl && (
                        <span className="bg-emerald-500/10 text-emerald-600 text-[10px] font-bold px-2 py-0.5 rounded">
                          Reçu
                        </span>
                      )}
                    </div>

                    {/* Document 3: RIB */}
                    <div className="p-3 bg-slate-50 rounded-xl flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[10px] text-slate-400 uppercase font-bold block">
                          3. Relevé d'identité bancaire
                        </span>
                        <span className="text-xs font-semibold text-slate-900 truncate block">
                          {selectedOrder.ribUrl || 'Non fourni'}
                        </span>
                      </div>
                      {selectedOrder.ribUrl && (
                        <span className="bg-emerald-500/10 text-emerald-600 text-[10px] font-bold px-2 py-0.5 rounded">
                          Reçu
                        </span>
                      )}
                    </div>

                    {/* Document 4: Revenus */}
                    <div className="p-3 bg-slate-50 rounded-xl flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[10px] text-slate-400 uppercase font-bold block">
                          4. Justificatif de revenus
                        </span>
                        <span className="text-xs font-semibold text-slate-900 truncate block">
                          {selectedOrder.proofOfIncomeUrl || 'Non fourni'}
                        </span>
                      </div>
                      {selectedOrder.proofOfIncomeUrl && (
                        <span className="bg-emerald-500/10 text-emerald-600 text-[10px] font-bold px-2 py-0.5 rounded">
                          Reçu
                        </span>
                      )}
                    </div>
                  </div>

                  {!selectedOrder.isDocumentsValidated && (
                    <button
                      onClick={() => handleValidateDocs(selectedOrder.id)}
                      disabled={!selectedOrder.identityCardUrl}
                      className={`w-full py-2.5 text-xs font-extrabold rounded-xl flex items-center justify-center gap-1.5 transition ${
                        selectedOrder.identityCardUrl
                          ? 'bg-slate-900 hover:bg-slate-900 text-white shadow-sm'
                          : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Valider l'ensemble des justificatifs clients</span>
                    </button>
                  )}
                </div>

                {/* 3. Contract Generation Section */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between pb-2">
                    <h4 className="font-black text-xs text-slate-900 uppercase tracking-wider flex items-center gap-2">
                      <FileText className="w-4 h-4 text-slate-400" />
                      Documents contractuels officiels
                    </h4>
                    <span
                      className={`text-[10px] font-black flex items-center gap-1 ${selectedOrder.isContractGenerated ? 'text-slate-800' : 'text-slate-600'}`}
                    >
                      {selectedOrder.isContractGenerated ? (
                        <>
                          <Check className="w-3 h-3 text-slate-400" />
                          <span>Prêts à envoyer</span>
                        </>
                      ) : (
                        <span>En attente de génération</span>
                      )}
                    </span>
                  </div>

                  {!selectedOrder.isContractGenerated ? (
                    <button
                      onClick={() => handleGenerateContract(selectedOrder.id)}
                      disabled={!selectedOrder.isDocumentsValidated}
                      className={`w-full py-3 text-xs font-extrabold rounded-xl flex items-center justify-center gap-1.5 transition ${
                        selectedOrder.isDocumentsValidated
                          ? 'bg-slate-900 hover:bg-slate-900 text-white shadow-md shadow-slate-900/10'
                          : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      <FileText className="w-4 h-4" />
                      <span>Générer le Bon de Commande & le Contrat de Vente</span>
                    </button>
                  ) : (
                    /* Beautiful PDF Preview */
                    <div className="bg-slate-900 text-white rounded-2xl p-4 space-y-4 font-sans text-xs shadow-inner">
                      <div className="flex items-center justify-between pb-2.5">
                        <span className="font-extrabold text-[10px] uppercase text-slate-400 flex items-center gap-1">
                          <FileText className="w-3.5 h-3.5 text-slate-400" />
                          Visualisation : Bon_De_Commande_Contrat_4x_{selectedOrder.referenceCode}.pdf
                        </span>
                        <div className="flex gap-1.5">
                          <button
                            className="p-1 bg-slate-800 hover:bg-slate-700 rounded text-slate-300"
                            title="Imprimer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="space-y-3.5 text-slate-300">
                        <div className="text-center">
                          <strong className="text-white text-xs block uppercase font-mono tracking-wider">
                            GRAUTOMOBILE SAS — BON DE COMMANDE & CONTRAT DE VENTE
                          </strong>
                          <span className="text-[10px] text-slate-500">
                            Document juridique officiel valant contrat d'achat n° VIR-4X-{selectedOrder.id.slice(-4)}
                          </span>
                        </div>

                        {/* Warranties & Advantages List */}
                        <div className="bg-slate-950/60 p-3 rounded-xl space-y-2">
                          <strong className="text-slate-400 font-extrabold text-[11px] block uppercase tracking-wide">
                            Garanties contractuelles et avantages inclus d'office :
                          </strong>
                          <ul className="text-[10px] space-y-1.5 text-slate-200">
                            <li className="flex items-center gap-2">
                              <Check className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span>
                                <strong>Garantie constructeur premium intégrale de 24 mois</strong> couvrant pièces et
                                main-d'œuvre.
                              </span>
                            </li>
                            <li className="flex items-center gap-2">
                              <Check className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span>
                                <strong>Garantie satisfait ou remboursé de 14 jours</strong> (droit de rétractation
                                légal après livraison).
                              </span>
                            </li>
                            <li className="flex items-center gap-2">
                              <Check className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span>
                                <strong>Livraison à domicile incluse</strong> sous un délai de 4 à 7 jours avec mise en
                                main personnalisée.
                              </span>
                            </li>
                            <li className="flex items-center gap-2">
                              <Check className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span>
                                Contrôle technique rigoureux de <strong>150 points de contrôle</strong> réalisé par nos
                                experts certifiés.
                              </span>
                            </li>
                            <li className="flex items-center gap-2">
                              <Check className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span>
                                Légalisation des pièces et immatriculation (carte grise provisoire) gérées à 100% par
                                notre secrétariat.
                              </span>
                            </li>
                          </ul>
                        </div>

                        <div className="grid grid-cols-2 gap-4 text-[10px]">
                          <div>
                            <span className="text-slate-500 block">Vendeur officiel :</span>
                            <strong className="text-white">GRAUTOMOBILE SAS</strong>
                            <span className="text-slate-400 block">Paris, France</span>
                          </div>
                          <div>
                            <span className="text-slate-500 block">Acquéreur (Abonné 4x) :</span>
                            <strong className="text-white">{selectedOrder.buyerName}</strong>
                            <span className="text-slate-400 block truncate">{selectedOrder.buyerAddress}</span>
                          </div>
                        </div>

                        {/* Financement recap */}
                        <div className="pt-2.5">
                          <span className="text-[10px] text-slate-500 block uppercase font-bold mb-1.5">
                            Plan de financement 4X sans frais validé :
                          </span>
                          <table className="w-full text-[10px]">
                            <thead>
                              <tr className="text-slate-400 text-left">
                                <th className="pb-1">Tranche</th>
                                <th className="pb-1">Échéance</th>
                                <th className="pb-1 text-right">Montant</th>
                                <th className="pb-1 text-right">Statut</th>
                              </tr>
                            </thead>
                            <tbody>
                              <tr className="text-slate-200">
                                <td className="py-1 font-bold text-emerald-400">T1 - Virement initial</td>
                                <td className="py-1">Immédiat (Commande + Livraison)</td>
                                <td className="py-1 text-right font-black text-emerald-400">
                                  {formatPrice(selectedOrder.depositAmountEUR, activeCurrency)}
                                </td>
                                <td className="py-1 text-right font-extrabold">
                                  {selectedOrder.status === 'deposit_validated' || selectedOrder.status === 'completed'
                                    ? 'REÇU'
                                    : 'EN ATTENTE'}
                                </td>
                              </tr>
                              {selectedOrder.tranches.slice(1).map((t) => (
                                <tr key={t.number} className="text-slate-300">
                                  <td className="py-1">T{t.number} - Échéance</td>
                                  <td className="py-1">{t.dueDate}</td>
                                  <td className="py-1 text-right font-bold">
                                    {formatPrice(t.amountEUR, activeCurrency)}
                                  </td>
                                  <td className="py-1 text-right font-semibold">
                                    {t.status === 'paid' ? 'PAYÉ' : 'À PRÉLEVER'}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* 4. Send Email Section */}
                {selectedOrder.isContractGenerated && (
                  <div className="bg-slate-50 p-4 rounded-2xl space-y-3">
                    <h4 className="font-extrabold text-xs text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                      <Mail className="w-4 h-4 text-slate-400" />
                      Envoi direct des documents par mail
                    </h4>
                    <p className="text-xs text-slate-500 leading-normal">
                      Le client recevra le bon de commande et le contrat de vente générés contenant les garanties
                      (Garantie constructeur 24 mois, Délai d'essai 14 jours, Livraison gratuite) par e-mail à l'adresse{' '}
                      <strong>{selectedOrder.buyerEmail}</strong>.
                    </p>

                    {emailSuccess && (
                      <div className="p-3 bg-emerald-600 text-white rounded-xl text-xs font-bold text-center flex items-center justify-center gap-2 animate-bounce">
                        <Check className="w-4 h-4" />
                        <span>Documents envoyés avec succès à {selectedOrder.buyerEmail} !</span>
                      </div>
                    )}

                    <button
                      onClick={() => handleSendContractEmail(selectedOrder)}
                      disabled={emailSending}
                      className={`w-full py-3.5 text-xs font-black rounded-xl text-white transition flex items-center justify-center gap-2 shadow-md ${
                        emailSending
                          ? 'bg-slate-400 cursor-not-allowed'
                          : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-500/10'
                      }`}
                    >
                      {emailSending ? (
                        <>
                          <Clock className="w-4 h-4 animate-spin" />
                          <span>Envoi des documents en cours...</span>
                        </>
                      ) : (
                        <>
                          <Send className="w-4 h-4" />
                          <span>Envoyer le contrat de vente par mail</span>
                        </>
                      )}
                    </button>

                    {selectedOrder.isContractSent && !emailSuccess && (
                      <span className="text-[10px] text-emerald-600 font-extrabold flex items-center gap-1 justify-center">
                        <Check className="w-3 h-3" />
                        Dernier envoi effectué avec succès par mail.
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="p-4 bg-slate-50 flex justify-end shrink-0">
                <button
                  onClick={() => setSelectedOrder(null)}
                  className="px-5 py-2 bg-slate-900 text-white rounded-xl font-bold text-xs hover:opacity-95"
                >
                  Fermer
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
