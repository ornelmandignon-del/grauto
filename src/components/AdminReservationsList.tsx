import React, { useState, useEffect } from 'react';
import {
  FileText,
  Mail,
  CheckCircle2,
  Clock,
  User,
  Phone,
  MapPin,
  Edit3,
  Send,
  X,
  Bell,
  ChevronDown,
  ChevronUp,
  FileCheck,
} from 'lucide-react';
import { Reservation } from '../types';
import {
  getAllReservations,
  loadReservationsFromServer,
  saveReservation,
  deleteReservation,
  generateDefaultDocuments,
} from '../utils/reservations';
import { CHECKOUT_DISABLED_MESSAGE, CHECKOUT_ENABLED } from '../config/features';

export const AdminReservationsList: React.FC = () => {
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Edit states
  const [editingDocType, setEditingDocType] = useState<'none' | 'order_form' | 'sales_contract' | 'both'>('none');
  const [tempOrderForm, setTempOrderForm] = useState('');
  const [tempSalesContract, setTempSalesContract] = useState('');

  // Email states
  const [showEmailModal, setShowEmailModal] = useState<Reservation | null>(null);
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');

  // Success states
  const [successToast, setSuccessToast] = useState<string | null>(null);

  useEffect(() => {
    loadReservations();
    let cancelled = false;
    loadReservationsFromServer()
      .then((remote) => {
        if (cancelled || !remote) return;
        setReservations(remote);
        if (remote.length > 0) {
          const firstPending = remote.find((r) => r.status === 'pending');
          setExpandedId(firstPending?.id || remote[0].id);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const loadReservations = () => {
    const data = getAllReservations();
    setReservations(data);
    // Auto-expand the first pending reservation if any
    if (data.length > 0 && !expandedId) {
      const firstPending = data.find((r) => r.status === 'pending');
      if (firstPending) {
        setExpandedId(firstPending.id);
      } else {
        setExpandedId(data[0].id);
      }
    }
  };

  const handleExpand = (id: string) => {
    if (expandedId === id) {
      setExpandedId(null);
      setEditingDocType('none');
    } else {
      setExpandedId(id);
      setEditingDocType('none');

      // Initialize editing contents
      const res = reservations.find((r) => r.id === id);
      if (res) {
        const docs = generateDefaultDocuments(res);
        setTempOrderForm(res.orderFormContent || docs.orderForm);
        setTempSalesContract(res.salesContractContent || docs.salesContract);
      }
    }
  };

  const handleGenerateOrderForm = (res: Reservation) => {
    if (!CHECKOUT_ENABLED) {
      triggerToast(CHECKOUT_DISABLED_MESSAGE);
      return;
    }
    const docs = generateDefaultDocuments(res);
    setTempOrderForm(docs.orderForm);
    if (editingDocType === 'sales_contract') {
      setEditingDocType('both');
    } else if (editingDocType !== 'both') {
      setEditingDocType('order_form');
    }

    // Save generated
    const updated = {
      ...res,
      orderFormContent: docs.orderForm,
    };
    saveReservation(updated);
    loadReservations();
    triggerToast('Bon de commande généré automatiquement !');
  };

  const handleGenerateSalesContract = (res: Reservation) => {
    if (!CHECKOUT_ENABLED) {
      triggerToast(CHECKOUT_DISABLED_MESSAGE);
      return;
    }
    const docs = generateDefaultDocuments(res);
    setTempSalesContract(docs.salesContract);
    if (editingDocType === 'order_form') {
      setEditingDocType('both');
    } else if (editingDocType !== 'both') {
      setEditingDocType('sales_contract');
    }

    // Save generated
    const updated = {
      ...res,
      salesContractContent: docs.salesContract,
    };
    saveReservation(updated);
    loadReservations();
    triggerToast('Contrat de vente généré automatiquement !');
  };

  const triggerToast = (msg: string) => {
    setSuccessToast(msg);
    setTimeout(() => setSuccessToast(null), 4000);
  };

  const handleSaveEditedDocs = (res: Reservation) => {
    const updated = {
      ...res,
      orderFormContent: tempOrderForm,
      salesContractContent: tempSalesContract,
    };
    saveReservation(updated);
    loadReservations();
    triggerToast('Documents mis à jour et sauvegardés !');
  };

  const handleOpenEmailValidation = (res: Reservation) => {
    // Generate default subject and body if not exist
    const defaults = generateDefaultDocuments(res);
    setEmailSubject(res.emailSubject || defaults.emailSubject);

    // We append active edited document content inside body if wanted, or keep it standard
    setEmailBody(res.emailBody || defaults.emailBody);
    setShowEmailModal(res);
  };

  const handleSendEmailValidation = () => {
    if (!showEmailModal) return;

    const updated: Reservation = {
      ...showEmailModal,
      status: 'validated',
      orderFormContent: tempOrderForm || showEmailModal.orderFormContent,
      salesContractContent: tempSalesContract || showEmailModal.salesContractContent,
      emailSubject: emailSubject,
      emailBody: emailBody,
      emailSent: true,
    };

    saveReservation(updated);
    setShowEmailModal(null);
    loadReservations();
    triggerToast(`Dossier ${updated.referenceCode} validé et envoyé par email avec succès !`);
  };

  const handleDelete = (id: string, ref: string) => {
    if (window.confirm(`Voulez-vous supprimer la réservation ${ref} ?`)) {
      deleteReservation(id);
      loadReservations();
      triggerToast(`Réservation ${ref} supprimée.`);
    }
  };

  return (
    <div className="bg-white rounded-3xl p-6 space-y-6 shadow-sm">
      {successToast && (
        <div className="fixed bottom-5 right-5 z-50 bg-emerald-600 text-white px-5 py-3.5 rounded-2xl shadow-xl flex items-center gap-3 animate-in fade-in slide-in-from-bottom duration-300">
          <CheckCircle2 className="w-5 h-5 shrink-0" />
          <span className="text-xs font-bold">{successToast}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4">
        <div>
          <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
            <Bell className="w-5 h-5 text-slate-400" />
            Notifications de Réservation & Contrats (Alexandre)
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            Gérez les coordonnées d'immatriculation soumises, générez les pièces contractuelles et expédiez-les par
            e-mail.
          </p>
        </div>
        <span className="text-slate-700 text-xs font-extrabold">
          {reservations.filter((r) => r.status === 'pending').length} en attente
        </span>
      </div>

      {reservations.length === 0 ? (
        <div className="text-center py-12 text-slate-400 space-y-2">
          <Clock className="w-10 h-10 mx-auto text-slate-300 animate-pulse" />
          <p className="text-xs font-semibold">Aucune notification de réservation reçue pour le moment.</p>
          <p className="text-[11px] text-slate-400">
            Lorsqu'un client renseigne ses informations dans l'assistant Alexandre, sa demande s'affichera ici.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {reservations.map((res) => {
            const isPending = res.status === 'pending';
            const isExpanded = expandedId === res.id;

            return (
              <div
                key={res.id}
                className={`rounded-2xl transition-all duration-300 overflow-hidden ${
                  isExpanded ? 'bg-slate-50 shadow-sm' : ''
                }`}
              >
                {/* Header card summary click block */}
                <div
                  onClick={() => handleExpand(res.id)}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer select-none"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <img
                      src={res.vehicleImage}
                      alt={res.vehicleTitle}
                      className="w-14 h-11 rounded-xl object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-black text-slate-900">{res.buyerName}</span>
                        <span className="text-[10px] bg-slate-100 text-slate-600 font-bold px-2 py-0.5 rounded-md">
                          Réf: {res.referenceCode}
                        </span>
                        {isPending ? (
                          <span className="text-[10px] text-amber-600 font-extrabold flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping" />À valider
                          </span>
                        ) : (
                          <span className="text-[10px] text-emerald-600 font-extrabold flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            Validé & Envoyé
                          </span>
                        )}
                      </div>

                      <p className="text-[11px] text-slate-500 mt-1 truncate">
                        Véhicule : <span className="font-bold text-slate-700">{res.vehicleTitle}</span> (
                        {res.vehiclePrice.toLocaleString('fr-FR')} €)
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 self-end sm:self-auto">
                    <span className="text-[10px] text-slate-400">
                      {new Date(res.createdAt).toLocaleDateString('fr-FR', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400" />
                    )}
                  </div>
                </div>

                {/* Expanded Details section */}
                {isExpanded && (
                  <div className="p-5 space-y-6 bg-white">
                    {/* Information validation box */}
                    <div className="bg-slate-50 p-4 rounded-xl space-y-3">
                      <div className="text-xs font-bold text-slate-700 flex items-center gap-2 pb-2">
                        <User className="w-4 h-4 text-slate-400" />
                        <span>Vérification des coordonnées de livraison & immatriculation</span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                        <div className="space-y-1.5">
                          <p className="text-slate-500">
                            Nom du client : <span className="font-semibold text-slate-800">{res.buyerName}</span>
                          </p>
                          <p className="text-slate-500 flex items-center gap-1">
                            <Phone className="w-3.5 h-3.5 text-slate-400" /> Téléphone :{' '}
                            <span className="font-semibold text-slate-800">{res.buyerPhone}</span>
                          </p>
                          <p className="text-slate-500 flex items-center gap-1">
                            <Mail className="w-3.5 h-3.5 text-slate-400" /> Email :{' '}
                            <span className="font-semibold text-slate-800">{res.buyerEmail}</span>
                          </p>
                        </div>
                        <div className="space-y-1.5">
                          <p className="text-slate-500 flex items-start gap-1">
                            <MapPin className="w-3.5 h-3.5 text-slate-400 mt-0.5" /> Adresse Livraison :{' '}
                            <span className="font-semibold text-slate-800">{res.buyerAddress}</span>
                          </p>
                          <p className="text-slate-500 flex items-start gap-1">
                            <FileText className="w-3.5 h-3.5 text-slate-400 mt-0.5" /> Adresse Carte Grise :{' '}
                            <span className="font-semibold text-slate-800">{res.carteGriseAddress}</span>
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Automatic Document Generation Area */}
                    <div className="space-y-3">
                      <div className="text-xs font-bold text-slate-900">
                        Établir les documents administratifs de vente
                      </div>
                      <div className="flex flex-wrap gap-3">
                        <button
                          type="button"
                          onClick={() => handleGenerateOrderForm(res)}
                          className="bg-slate-900/10 hover:bg-slate-900/20 text-slate-700 font-bold text-xs px-4 py-2.5 rounded-xl transition flex items-center gap-2"
                        >
                          <FileText className="w-4 h-4" />
                          <span>Générer automatiquement le Bon de Commande</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleGenerateSalesContract(res)}
                          className="bg-slate-900/10 hover:bg-slate-900/20 text-slate-700 font-bold text-xs px-4 py-2.5 rounded-xl transition flex items-center gap-2"
                        >
                          <FileCheck className="w-4 h-4" />
                          <span>Générer automatiquement le Contrat de Vente</span>
                        </button>
                      </div>
                    </div>

                    {/* Editor view for documents */}
                    {(editingDocType !== 'none' || res.orderFormContent || res.salesContractContent) && (
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        {/* Bon de commande editor */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                              <Edit3 className="w-3.5 h-3.5 text-slate-400" />
                              Bon de Commande (Éditable)
                            </span>
                            <span className="text-[10px] text-slate-400 uppercase font-bold">
                              Réf: BC-{res.referenceCode}
                            </span>
                          </div>
                          <textarea
                            value={tempOrderForm}
                            onChange={(e) => setTempOrderForm(e.target.value)}
                            rows={12}
                            className="w-full bg-slate-50 rounded-xl p-3 text-[11px] font-mono leading-relaxed text-slate-800 focus:ring-2 focus:ring-slate-900 outline-none"
                          />
                        </div>

                        {/* Contrat de vente editor */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                              <Edit3 className="w-3.5 h-3.5 text-slate-400" />
                              Contrat de Vente (Éditable)
                            </span>
                            <span className="text-[10px] text-slate-400 uppercase font-bold">Sous Seing Privé</span>
                          </div>
                          <textarea
                            value={tempSalesContract}
                            onChange={(e) => setTempSalesContract(e.target.value)}
                            rows={12}
                            className="w-full bg-slate-50 rounded-xl p-3 text-[11px] font-mono leading-relaxed text-slate-800 focus:ring-2 focus:ring-slate-900 outline-none"
                          />
                        </div>
                      </div>
                    )}

                    {/* Action buttons footer for current expanded row */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4">
                      <button
                        onClick={() => handleDelete(res.id, res.referenceCode)}
                        className="text-xs font-semibold text-rose-600 hover:text-rose-700 self-start sm:self-auto transition"
                      >
                        Supprimer la demande
                      </button>

                      <div className="flex items-center gap-3">
                        {/* Save Draft button */}
                        {(editingDocType !== 'none' || res.orderFormContent || res.salesContractContent) && (
                          <button
                            type="button"
                            onClick={() => handleSaveEditedDocs(res)}
                            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition"
                          >
                            Sauvegarder les modifications
                          </button>
                        )}

                        {/* Validation & Email modal opener */}
                        <button
                          type="button"
                          onClick={() => handleOpenEmailValidation(res)}
                          className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-md transition flex items-center gap-2"
                        >
                          <Mail className="w-4 h-4" />
                          <span>Valider & Envoyer par Email au Client</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Slide-in/Modal for Validation & Automated Email formula */}
      {showEmailModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="px-6 py-4 flex items-center justify-between">
              <div>
                <h4 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                  <Mail className="w-4 h-4 text-slate-400" />
                  Validation du Dossier & Formule d'Envoi Automatique
                </h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  L'e-mail intègre de manière automatique l'intitulé officiel et la formule de politesse personnalisée.
                </p>
              </div>
              <button
                onClick={() => setShowEmailModal(null)}
                className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Content area */}
            <div className="p-6 space-y-4 overflow-y-auto flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="bg-slate-50 p-3 rounded-xl">
                  <span className="text-[10px] text-slate-400 font-bold block">DESTINATAIRE</span>
                  <span className="font-extrabold text-slate-800">{showEmailModal.buyerName}</span>
                  <span className="text-slate-500 block">{showEmailModal.buyerEmail}</span>
                </div>
                <div className="bg-slate-50 p-3 rounded-xl">
                  <span className="text-[10px] text-slate-400 font-bold block">DÉMARCHE SUIVANTE</span>
                  <span className="font-extrabold text-slate-800">Dossier de réservation officiel</span>
                  <span className="text-slate-500 block">Bon de commande + Contrat d'achat joints</span>
                </div>
              </div>

              {/* Email subject input */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Sujet / Intitulé de l'E-mail</label>
                <input
                  type="text"
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  className="w-full bg-slate-50 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              </div>

              {/* Email body editor */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">
                  Message d'accompagnement (Formule de politesse automatique incluse)
                </label>
                <textarea
                  value={emailBody}
                  onChange={(e) => setEmailBody(e.target.value)}
                  rows={8}
                  className="w-full bg-slate-50 rounded-xl p-3.5 text-xs font-medium text-slate-800 focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              </div>

              {/* Status check of files */}
              <div className="bg-emerald-50 p-4 rounded-xl flex items-start gap-2.5">
                <FileCheck className="w-4 h-4 text-slate-400 mt-0.5" />
                <div className="text-xs">
                  <span className="font-bold text-emerald-800 block">Pièces Jointes Validées :</span>
                  <p className="text-emerald-700 mt-0.5 font-medium leading-relaxed">
                    Le bon de commande officiel <span className="font-bold">BC-{showEmailModal.referenceCode}</span> et
                    le contrat de vente dûment établi seront inclus et rattachés au message du client.
                  </p>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-4 bg-slate-50 flex items-center justify-end gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setShowEmailModal(null)}
                className="px-4 py-2 bg-white hover:bg-slate-100 font-bold text-xs text-slate-700 rounded-xl transition"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleSendEmailValidation}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow transition flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Expédier les Documents & Confirmer</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
