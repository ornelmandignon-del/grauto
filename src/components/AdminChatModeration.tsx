import React, { useEffect, useState } from 'react';
import {
  Flag,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  MessageSquare,
  Lock,
  Clock,
  AlertTriangle,
} from 'lucide-react';
import { ChatConversation, ChatMessage, ChatReport } from '../types';
import { formatPrice } from '../utils/formatters';

type ReportFilter = 'all' | 'open' | 'resolved' | 'dismissed';

interface ReportDetail {
  report: ChatReport;
  conversation: ChatConversation | null;
  messages: ChatMessage[];
}

const STATUS_LABELS: Record<ChatReport['status'], string> = {
  open: 'À traiter',
  resolved: 'Traité',
  dismissed: 'Rejeté',
};

const STATUS_STYLES: Record<ChatReport['status'], string> = {
  open: 'bg-rose-50 text-rose-700 border-rose-100',
  resolved: 'bg-emerald-50 text-emerald-700 border-emerald-100',
  dismissed: 'bg-slate-100 text-slate-600 border-slate-200',
};

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
}

/** Outil admin : consulter les conversations signalées et statuer sur chaque signalement. */
export const AdminChatModeration: React.FC = () => {
  const [reports, setReports] = useState<ChatReport[]>([]);
  const [filter, setFilter] = useState<ReportFilter>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ReportDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const loadReports = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/chat-reports', { credentials: 'include' });
      const data = await res.json().catch(() => null);
      if (!res.ok || !Array.isArray(data)) {
        setError(data?.error || 'Chargement des signalements impossible.');
        return;
      }
      setReports(data as ChatReport[]);
    } catch {
      setError('Chargement des signalements impossible. Vérifiez votre réseau.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadReports();
  }, []);

  const openDetail = async (reportId: string) => {
    if (expandedId === reportId) {
      setExpandedId(null);
      setDetail(null);
      return;
    }
    setExpandedId(reportId);
    setDetail(null);
    setDetailLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/chat-reports/${reportId}`, { credentials: 'include' });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.report) {
        setError(data?.error || 'Chargement de la conversation impossible.');
        return;
      }
      setDetail(data as ReportDetail);
    } catch {
      setError('Chargement de la conversation impossible. Vérifiez votre réseau.');
    } finally {
      setDetailLoading(false);
    }
  };

  const updateStatus = async (reportId: string, status: ChatReport['status']) => {
    if (updatingId) return;
    setUpdatingId(reportId);
    setError(null);
    setActionMessage(null);
    try {
      const res = await fetch(`/api/admin/chat-reports/${reportId}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.id) {
        setError(data?.error || 'Mise à jour du signalement impossible.');
        return;
      }
      const updated = data as ChatReport;
      setReports((prev) => prev.map((item) => (item.id === reportId ? updated : item)));
      setDetail((prev) => (prev && prev.report.id === reportId ? { ...prev, report: updated } : prev));
      setActionMessage(
        status === 'resolved'
          ? 'Signalement marqué comme traité.'
          : status === 'dismissed'
            ? 'Signalement rejeté.'
            : 'Signalement rouvert.',
      );
    } catch {
      setError('Mise à jour du signalement impossible. Vérifiez votre réseau.');
    } finally {
      setUpdatingId(null);
    }
  };

  const counts = {
    all: reports.length,
    open: reports.filter((report) => report.status === 'open').length,
    resolved: reports.filter((report) => report.status === 'resolved').length,
    dismissed: reports.filter((report) => report.status === 'dismissed').length,
  };
  const visibleReports = filter === 'all' ? reports : reports.filter((report) => report.status === filter);

  return (
    <div className="space-y-4 animate-in fade-in duration-300">
      <div className="bg-white p-5 rounded-3xl shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm text-slate-900">Modération de la messagerie</h3>
              <p className="text-xs text-slate-500">
                Consultez les conversations signalées par les clients et indiquez si elles sont traitées ou rejetées.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadReports()}
            disabled={loading}
            className="shrink-0 flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-slate-100 text-slate-800 text-xs font-bold hover:bg-slate-200 disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Actualiser
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              ['all', 'Tous'],
              ['open', 'À traiter'],
              ['resolved', 'Traités'],
              ['dismissed', 'Rejetés'],
            ] as Array<[ReportFilter, string]>
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setFilter(value)}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition ${
                filter === value ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {label} ({counts[value]})
            </button>
          ))}
        </div>
      </div>

      {actionMessage && (
        <p role="status" className="flex items-center gap-2 text-xs text-emerald-700 bg-emerald-50 rounded-2xl p-3">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {actionMessage}
        </p>
      )}
      {error && (
        <p role="alert" className="flex items-center gap-2 text-xs text-red-700 bg-red-50 rounded-2xl p-3">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {error}
        </p>
      )}

      {loading ? (
        <div className="bg-white p-8 rounded-3xl text-center text-xs text-slate-400">Chargement des signalements…</div>
      ) : visibleReports.length === 0 ? (
        <div className="bg-white p-8 rounded-3xl text-center space-y-2">
          <Flag className="w-6 h-6 text-slate-300 mx-auto" />
          <p className="text-xs text-slate-500">
            {reports.length === 0
              ? "Aucune conversation n'a encore été signalée."
              : 'Aucun signalement dans cette catégorie.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleReports.map((report) => {
            const isExpanded = expandedId === report.id;
            const isUpdating = updatingId === report.id;
            return (
              <div key={report.id} className="bg-white rounded-3xl shadow-sm overflow-hidden">
                <div className="p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <p className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                        <Flag className="w-4 h-4 text-rose-500 shrink-0" />
                        {report.reason}
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${STATUS_STYLES[report.status]}`}
                        >
                          {STATUS_LABELS[report.status]}
                        </span>
                      </p>
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatDate(report.createdAt)}
                        </span>
                        <span>•</span>
                        <span>
                          Client : <span className="font-semibold text-slate-700">{report.buyerName}</span>
                          {report.buyerEmail ? ` (${report.buyerEmail})` : ''}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void openDetail(report.id)}
                      className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-[11px] font-bold hover:bg-slate-200"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      Voir la conversation
                      {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                    <p className="bg-slate-50 rounded-xl p-2.5 text-slate-600">
                      Contact signalé : <span className="font-bold text-slate-800">{report.sellerName}</span>
                    </p>
                    <p className="bg-slate-50 rounded-xl p-2.5 text-slate-600">
                      Annonce : <span className="font-bold text-slate-800">{report.vehicleTitle}</span>
                    </p>
                  </div>

                  {report.details && (
                    <p className="text-xs text-slate-700 bg-rose-50/60 rounded-xl p-3 whitespace-pre-wrap break-words">
                      {report.details}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    {report.status === 'open' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void updateStatus(report.id, 'resolved')}
                          disabled={isUpdating}
                          className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700 disabled:opacity-60"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {isUpdating ? 'Mise à jour…' : 'Marquer comme traité'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void updateStatus(report.id, 'dismissed')}
                          disabled={isUpdating}
                          className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 text-slate-700 text-[11px] font-bold hover:bg-slate-200 disabled:opacity-60"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Rejeter
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void updateStatus(report.id, 'open')}
                        disabled={isUpdating}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 text-slate-700 text-[11px] font-bold hover:bg-slate-200 disabled:opacity-60"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        {isUpdating ? 'Mise à jour…' : 'Rouvrir le signalement'}
                      </button>
                    )}
                    {report.reviewedAt && (
                      <span className="text-[10px] text-slate-400">
                        Statué le {formatDate(report.reviewedAt)}
                        {report.reviewedBy ? ` par ${report.reviewedBy}` : ''}
                      </span>
                    )}
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-slate-100 bg-slate-50/60 p-4 space-y-3">
                    {detailLoading ? (
                      <p className="text-xs text-slate-400">Chargement des messages…</p>
                    ) : detail && detail.report.id === report.id ? (
                      <>
                        {detail.conversation?.blockedAt && (
                          <p className="flex items-center gap-2 text-[11px] font-semibold text-amber-900 bg-amber-50 rounded-xl p-2.5">
                            <Lock className="w-3.5 h-3.5 shrink-0" />
                            Ce contact a été bloqué par le client le {formatDate(detail.conversation.blockedAt)}.
                          </p>
                        )}
                        {detail.messages.length === 0 ? (
                          <p className="text-xs text-slate-400">Aucun message dans cette conversation.</p>
                        ) : (
                          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                            {detail.messages.map((message) => {
                              const fromBuyer =
                                message.senderId !== detail.conversation?.sellerId &&
                                (message.senderId === report.buyerId ||
                                  message.senderName === detail.conversation?.buyerName);
                              return (
                                <div
                                  key={message.id}
                                  className={`rounded-2xl p-3 text-xs space-y-1 ${
                                    fromBuyer ? 'bg-white text-slate-800' : 'bg-slate-900 text-white'
                                  }`}
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] opacity-70">
                                    <span className="font-bold">
                                      {message.senderName || (fromBuyer ? report.buyerName : report.sellerName)}
                                      {fromBuyer ? ' (client)' : ' (contact)'}
                                    </span>
                                    <span>{formatDate(message.timestamp)}</span>
                                  </div>
                                  {message.priceOffer && (
                                    <p className="font-extrabold text-[11px]">
                                      Offre : {formatPrice(message.priceOffer.amount, 'EUR')} ({message.priceOffer.status})
                                    </p>
                                  )}
                                  {message.text && <p className="break-words whitespace-pre-wrap">{message.text}</p>}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </>
                    ) : (
                      <p className="text-xs text-slate-400">Conversation indisponible.</p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
