import React, { useState, useEffect } from 'react';
import {
  HelpCircle,
  Plus,
  Edit2,
  Trash2,
  Save,
  X,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  RefreshCw,
  HelpCircle as HelpIcon,
  Tag,
  ArrowUpDown,
} from 'lucide-react';
import { FAQItem } from './FAQSection';

export const AdminFAQManager: React.FC = () => {
  const [faqs, setFaqs] = useState<FAQItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Form state for Create / Edit
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [formQuestion, setFormQuestion] = useState<string>('');
  const [formAnswer, setFormAnswer] = useState<string>('');
  const [formCategory, setFormCategory] = useState<
    'achat' | 'vente' | 'garantie' | 'financement' | 'grautomobile_plus'
  >('achat');
  const [formStatus, setFormStatus] = useState<'published' | 'draft'>('published');

  const fetchFaqs = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/faqs?includeDrafts=true');
      if (res.ok) {
        const data = await res.json();
        setFaqs(data.faqs || []);
      }
    } catch (err) {
      console.error('Error fetching admin FAQs:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFaqs();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setFormQuestion('');
    setFormAnswer('');
    setFormCategory('achat');
    setFormStatus('published');
    setShowAddModal(false);
  };

  const handleStartEdit = (item: FAQItem) => {
    setEditingId(item.id);
    setFormQuestion(item.question);
    setFormAnswer(item.answer);
    setFormCategory(item.category);
    setFormStatus(item.status);
    setShowAddModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formQuestion.trim() || !formAnswer.trim()) {
      setMessage({ type: 'error', text: 'Veuillez remplir la question et la réponse.' });
      return;
    }

    setSaving(true);
    setMessage(null);

    try {
      const endpoint = editingId ? `/api/faqs/${editingId}` : '/api/faqs';
      const method = editingId ? 'PUT' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: formQuestion,
          answer: formAnswer,
          category: formCategory,
          status: formStatus,
        }),
      });

      const data = await res.json();

      if (res.ok && data.success) {
        setMessage({
          type: 'success',
          text: editingId ? 'Question FAQ mise à jour !' : 'Nouvelle question FAQ créée avec succès !',
        });
        resetForm();
        fetchFaqs();
      } else {
        setMessage({ type: 'error', text: data.error || "Erreur lors de l'enregistrement." });
      }
    } catch (err) {
      setMessage({ type: 'error', text: 'Une erreur réseau est survenue.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Êtes-vous sûr de vouloir supprimer cette question de la FAQ ?')) return;

    try {
      const res = await fetch(`/api/faqs/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setMessage({ type: 'success', text: 'Question supprimée avec succès.' });
        fetchFaqs();
      }
    } catch (err) {
      setMessage({ type: 'error', text: 'Impossible de supprimer la question.' });
    }
  };

  const toggleStatus = async (item: FAQItem) => {
    const newStatus = item.status === 'published' ? 'draft' : 'published';
    try {
      const res = await fetch(`/api/faqs/${item.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) {
        fetchFaqs();
      }
    } catch (err) {
      console.error('Error toggling status:', err);
    }
  };

  return (
    <div className="bg-white rounded-3xl p-6 shadow-sm space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4">
        <div>
          <h3 className="text-lg font-black text-slate-900 flex items-center gap-2">
            <HelpIcon className="w-5 h-5 text-slate-900" />
            Gestionnaire Dynamique de la FAQ
          </h3>
          <p className="text-xs text-slate-500">
            Ajoutez, éditez ou modifiez le statut de publication des questions/réponses affichées sur la plateforme.
          </p>
        </div>

        <button
          onClick={() => {
            resetForm();
            setShowAddModal(true);
          }}
          className="bg-slate-900 hover:bg-black text-white font-bold text-xs px-4 py-2.5 rounded-xl shadow flex items-center gap-1.5 transition shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Nouvelle Question FAQ</span>
        </button>
      </div>

      {/* Notification Message */}
      {message && (
        <div
          className={`p-3.5 rounded-2xl text-xs font-bold flex items-center justify-between ${
            message.type === 'success' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
          }`}
        >
          <div className="flex items-center gap-2">
            {message.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{message.text}</span>
          </div>
          <button onClick={() => setMessage(null)} className="text-slate-400 hover:text-slate-600">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Add / Edit Form Modal */}
      {showAddModal && (
        <form onSubmit={handleSave} className="bg-slate-50 p-5 rounded-2xl space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-extrabold text-slate-900">
              {editingId ? 'Modifier la Question FAQ' : 'Ajouter une Nouvelle Question FAQ'}
            </h4>
            <button type="button" onClick={resetForm} className="p-1 hover:bg-slate-200 rounded-lg text-slate-500">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">Catégorie :</label>
              <select
                value={formCategory}
                onChange={(e) => setFormCategory(e.target.value as any)}
                className="w-full bg-white text-xs font-semibold p-2.5 rounded-xl outline-none"
              >
                <option value="achat">Acheter un véhicule</option>
                <option value="vente">Vendre mon auto</option>
                <option value="garantie">Garanties &amp; Inspections</option>
                <option value="financement">Crédit &amp; Financement</option>
                <option value="grautomobile_plus">Services GRAUTOMOBILE Plus</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">Statut de publication :</label>
              <select
                value={formStatus}
                onChange={(e) => setFormStatus(e.target.value as any)}
                className="w-full bg-white text-xs font-semibold p-2.5 rounded-xl outline-none"
              >
                <option value="published">Publiée (visible sur la plateforme)</option>
                <option value="draft">Brouillon (masquée)</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700">Intitulé de la Question :</label>
            <input
              type="text"
              value={formQuestion}
              onChange={(e) => setFormQuestion(e.target.value)}
              placeholder="Ex: Quels sont les frais de livraison GRAUTOMOBILE à domicile ? required"
              className="w-full bg-white text-xs font-semibold p-2.5 rounded-xl outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700">Réponse détaillée :</label>
            <textarea
              value={formAnswer}
              onChange={(e) => setFormAnswer(e.target.value)}
              rows={4}
              placeholder="Rédigez ici la réponse claire et explicative... required"
              className="w-full bg-white text-xs font-medium p-2.5 rounded-xl outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={resetForm}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-200"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving}
              className="bg-slate-900 hover:bg-black text-white font-bold text-xs px-5 py-2 rounded-xl shadow flex items-center gap-1.5"
            >
              {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>{editingId ? 'Mettre à jour' : 'Enregistrer la question'}</span>
            </button>
          </div>
        </form>
      )}

      {/* FAQ Admin Table */}
      {loading ? (
        <div className="p-8 text-center text-xs font-bold text-slate-400 flex items-center justify-center gap-2">
          <RefreshCw className="w-4 h-4 animate-spin text-slate-900" />
          <span>Chargement des données de la FAQ...</span>
        </div>
      ) : faqs.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-400 bg-slate-50 rounded-2xl">
          Aucune question dans la FAQ pour le moment. Cliquez sur"Nouvelle Question FAQ ci-dessus pour commencer.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="text-slate-400 uppercase font-black text-[10px]">
                <th className="p-3">Catégorie</th>
                <th className="p-3">Question &amp; Réponse</th>
                <th className="p-3 text-center">Statut</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="font-medium">
              {faqs.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50 transition">
                  <td className="p-3 align-top whitespace-nowrap">
                    <span className="bg-slate-100 text-slate-900 font-extrabold px-2.5 py-1 rounded-md text-[10px] uppercase">
                      {item.category}
                    </span>
                  </td>

                  <td className="p-3 align-top space-y-1">
                    <div className="font-extrabold text-slate-900 text-xs">{item.question}</div>
                    <div className="text-slate-500 line-clamp-2 text-[11px] leading-relaxed">{item.answer}</div>
                  </td>

                  <td className="p-3 align-top text-center whitespace-nowrap">
                    <button
                      onClick={() => toggleStatus(item)}
                      className={`inline-flex items-center gap-1 text-[10px] font-black transition ${
                        item.status === 'published' ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                      title="Cliquer pour modifier le statut"
                    >
                      {item.status === 'published' ? (
                        <>
                          <Eye className="w-3 h-3" />
                          <span>Publiée</span>
                        </>
                      ) : (
                        <>
                          <EyeOff className="w-3 h-3" />
                          <span>Brouillon</span>
                        </>
                      )}
                    </button>
                  </td>

                  <td className="p-3 align-top text-right whitespace-nowrap">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        onClick={() => handleStartEdit(item)}
                        className="p-1.5 text-slate-600 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition"
                        title="Éditer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDelete(item.id)}
                        className="p-1.5 text-slate-600 hover:text-rose-600 hover:bg-slate-100 rounded-lg transition"
                        title="Supprimer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default AdminFAQManager;
