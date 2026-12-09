import React, { useState, useEffect } from 'react';
import {
  Layers,
  Plus,
  Edit2,
  Trash2,
  Save,
  X,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Image as ImageIcon,
  Tag,
  Car,
} from 'lucide-react';
import { CategoryItem } from '../types';
import { getCategoryLucideIcon } from './BrandCategoryGrid';

const PRESET_IMAGES = [
  {
    name: 'Coupé Sport',
    url: 'https://images.unsplash.com/photo-1614162692292-7ac56d7f7f1e?auto=format&fit=crop&w=600&q=80',
  },
  {
    name: 'SUV Luxe',
    url: 'https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=600&q=80',
  },
  {
    name: 'Berline Premium',
    url: 'https://images.unsplash.com/photo-1617788138017-80ad40651399?auto=format&fit=crop&w=600&q=80',
  },
  {
    name: 'Break Familial',
    url: 'https://images.unsplash.com/photo-1603584173870-7f23fdae1b7a?auto=format&fit=crop&w=600&q=80',
  },
  {
    name: 'Citadine Électrique',
    url: 'https://images.unsplash.com/photo-1541899481282-d53bffe3c35d?auto=format&fit=crop&w=600&q=80',
  },
  {
    name: 'Cabriolet',
    url: 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=600&q=80',
  },
  {
    name: 'Supercar',
    url: 'https://images.unsplash.com/photo-1544829099-b9a0c07fad1a?auto=format&fit=crop&w=600&q=80',
  },
  {
    name: 'Utilitaire Pro',
    url: 'https://images.unsplash.com/photo-1580273916550-e323be2ae537?auto=format&fit=crop&w=600&q=80',
  },
];

export const AdminCategoryManager: React.FC = () => {
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [formName, setFormName] = useState<string>('');
  const [formIcon, setFormIcon] = useState<string>('car');
  const [formBgImg, setFormBgImg] = useState<string>('');
  const [formDescription, setFormDescription] = useState<string>('');

  const fetchCategories = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/categories');
      if (res.ok) {
        const data = await res.json();
        setCategories(data.categories || []);
      }
    } catch (err) {
      console.error('Error fetching categories:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCategories();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setFormName('');
    setFormIcon('car');
    setFormBgImg('');
    setFormDescription('');
    setShowAddModal(false);
  };

  const handleStartEdit = (cat: CategoryItem) => {
    setEditingId(cat.id);
    setFormName(cat.name);
    setFormIcon(cat.icon || 'car');
    setFormBgImg(cat.bgImg);
    setFormDescription(cat.description || '');
    setShowAddModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formBgImg.trim()) {
      setMessage({ type: 'error', text: "Veuillez saisir le nom de la catégorie et une URL d'image." });
      return;
    }

    setSaving(true);
    setMessage(null);

    try {
      const endpoint = editingId ? `/api/categories/${editingId}` : '/api/categories';
      const method = editingId ? 'PUT' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formName,
          icon: formIcon,
          bgImg: formBgImg,
          description: formDescription,
        }),
      });

      const data = await res.json();

      if (res.ok && data.success) {
        setMessage({
          type: 'success',
          text: editingId ? 'Image de catégorie mise à jour avec succès !' : 'Nouvelle catégorie créée avec succès !',
        });
        resetForm();
        fetchCategories();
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
    if (!window.confirm('Êtes-vous sûr de vouloir supprimer cette catégorie ?')) return;

    try {
      const res = await fetch(`/api/categories/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setMessage({ type: 'success', text: 'Catégorie supprimée avec succès.' });
        fetchCategories();
      }
    } catch (err) {
      setMessage({ type: 'error', text: 'Impossible de supprimer la catégorie.' });
    }
  };

  return (
    <div className="bg-white rounded-3xl p-6 shadow-sm space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4">
        <div>
          <h3 className="text-lg font-black text-slate-900 flex items-center gap-2">
            <Layers className="w-5 h-5 text-slate-900" />
            Gestionnaire des Catégories &amp; Images de Carrosseries
          </h3>
          <p className="text-xs text-slate-500">
            Définissez et personnalisez les images d'illustration des catégories affichées sur la page d'accueil.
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
          <span>Créer / Modifier une Catégorie</span>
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
              {editingId ? "Modifier l'image de la Catégorie" : 'Créer une nouvelle Catégorie'}
            </h4>
            <button type="button" onClick={resetForm} className="p-1 hover:bg-slate-200 rounded-lg text-slate-500">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">Nom de la Catégorie :</label>
              <input
                type="text"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="Ex: SUV, Berline, Coupé... required"
                className="w-full bg-white text-xs font-semibold p-2.5 rounded-xl outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">Identifiant d'icône :</label>
              <input
                type="text"
                value={formIcon}
                onChange={(e) => setFormIcon(e.target.value)}
                placeholder="Ex: car, suv, coupe, break"
                className="w-full bg-white text-xs font-semibold p-2.5 rounded-xl outline-none"
              />
            </div>

            <div className="space-y-1.5 md:col-span-1">
              <label className="text-xs font-bold text-slate-700">Description courte :</label>
              <input
                type="text"
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                placeholder="Ex: Véhicules polyvalents et confortables"
                className="w-full bg-white text-xs font-medium p-2.5 rounded-xl outline-none"
              />
            </div>
          </div>

          {/* Image URL & Preset Selection */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
              <span>URL de l'image de fond (HD) :</span>
              <span className="text-[10px] text-slate-400 font-normal">
                Saisissez une URL d'image ou cliquez sur un modèle prédéfini
              </span>
            </label>
            <div className="relative">
              <ImageIcon className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
              <input
                type="url"
                value={formBgImg}
                onChange={(e) => setFormBgImg(e.target.value)}
                placeholder="https://images.unsplash.com/... required"
                className="w-full pl-9 pr-3 py-2.5 bg-white text-xs font-mono rounded-xl outline-none"
              />
            </div>

            {/* Preset Images Bar */}
            <div className="pt-2">
              <span className="text-[11px] font-bold text-slate-500 block mb-1.5">
                Galerie de suggestions d'images HD :
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {PRESET_IMAGES.map((preset, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setFormBgImg(preset.url)}
                    className={`group relative h-16 rounded-xl overflow-hidden text-left transition ${
                      formBgImg === preset.url ? 'ring-2 ring-slate-900' : ''
                    }`}
                  >
                    <img
                      src={preset.url}
                      alt={preset.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition"
                    />
                    <div className="absolute inset-0 bg-black/40 flex items-end p-1">
                      <span className="text-[9px] font-bold text-white truncate">{preset.name}</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Live Preview of selected Image */}
            {formBgImg && (
              <div className="mt-3 p-3 bg-white rounded-xl">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-2">
                  Aperçu direct de la carte :
                </span>
                <div className="relative w-48 h-28 rounded-2xl overflow-hidden p-3 flex flex-col justify-between">
                  <img
                    src={formBgImg}
                    alt="Preview"
                    className="absolute inset-0 w-full h-full object-cover filter brightness-50"
                  />
                  <div className="relative z-10 flex justify-between items-start">
                    <span className="text-xl">{formIcon}</span>
                    <span className="text-white text-[9px] font-bold">120</span>
                  </div>
                  <div className="relative z-10">
                    <h5 className="font-extrabold text-white text-sm">{formName || 'Nom Catégorie'}</h5>
                  </div>
                </div>
              </div>
            )}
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
              <span>{editingId ? 'Mettre à jour la catégorie' : 'Enregistrer la catégorie'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Categories Cards Grid */}
      {loading ? (
        <div className="p-8 text-center text-xs font-bold text-slate-400 flex items-center justify-center gap-2">
          <RefreshCw className="w-4 h-4 animate-spin text-slate-900" />
          <span>Chargement des catégories de véhicules...</span>
        </div>
      ) : categories.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-400 bg-slate-50 rounded-2xl">
          Aucune catégorie enregistrée. Cliquez sur"Créer / Modifier une Catégorie ci-dessus pour en ajouter une.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {categories.map((cat) => (
            <div
              key={cat.id}
              className="relative group rounded-2xl overflow-hidden bg-slate-900 text-white shadow-sm flex flex-col justify-between p-4 h-44"
            >
              {/* Background Image */}
              <img
                src={cat.bgImg}
                alt={cat.name}
                className="absolute inset-0 w-full h-full object-cover filter brightness-50 group-hover:scale-105 transition duration-500"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/30 to-transparent"></div>

              {/* Top Bar */}
              <div className="relative z-10 flex justify-between items-start">
                <span className="p-2 rounded-xl bg-white/10 backdrop-blur-md text-white">
                  {(() => {
                    const CatIcon = getCategoryLucideIcon(cat.name);
                    return <CatIcon className="w-5 h-5" />;
                  })()}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => handleStartEdit(cat)}
                    className="p-1.5 bg-black/50 hover:bg-black/80 rounded-lg text-white backdrop-blur-sm transition"
                    title="Changer l'image"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleDelete(cat.id)}
                    className="p-1.5 bg-rose-600/80 hover:bg-rose-600 rounded-lg text-white backdrop-blur-sm transition"
                    title="Supprimer la catégorie"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Bottom Info */}
              <div className="relative z-10 space-y-1">
                <div className="flex items-center justify-between">
                  <h4 className="font-extrabold text-white text-lg">{cat.name}</h4>
                  <span className="text-white text-[10px] font-extrabold">{cat.count ?? 0} annonces</span>
                </div>
                {cat.description && (
                  <p className="text-[11px] text-slate-300 line-clamp-1 font-medium">{cat.description}</p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default AdminCategoryManager;
