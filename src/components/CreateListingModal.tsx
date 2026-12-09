import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Plus,
  Upload,
  Wand2,
  CheckCircle,
  Car,
  DollarSign,
  MapPin,
  FileText,
  Video,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';
import { Vehicle, FuelType, TransmissionType, CategoryType, VehicleCondition, Role } from '../types';
import { VehiclePriceEstimatorCard } from './VehiclePriceEstimatorCard';

interface CreateListingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onVehicleCreated: (vehicle: Vehicle) => void;
  role?: Role;
}

export const CreateListingModal: React.FC<CreateListingModalProps> = ({
  isOpen,
  onClose,
  onVehicleCreated,
  role = 'buyer',
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [loadingAI, setLoadingAI] = useState(false);

  // Form State
  const [brand, setBrand] = useState('Porsche');
  const [model, setModel] = useState('911 GT3');
  const [year, setYear] = useState<number | ''>(2023);
  const [mileage, setMileage] = useState<number | ''>(14000);
  const [price, setPrice] = useState<number | ''>(189000);
  const [negotiable, setNegotiable] = useState(true);
  const [condition, setCondition] = useState<VehicleCondition>('Occasion');
  const [category, setCategory] = useState<CategoryType>('Coupé');
  const [fuel, setFuel] = useState<FuelType>('Essence');
  const [transmission, setTransmission] = useState<TransmissionType>('Automatique');
  const [powerHP, setPowerHP] = useState<number | ''>(510);
  const [color, setColor] = useState('Bleu Requin / Pack Carbon');
  const [city, setCity] = useState('Paris');
  const [region, setRegion] = useState('Île-de-France');
  const [description, setDescription] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [images, setImages] = useState<string[]>([
    'https://images.unsplash.com/photo-1614162692292-7ac56d7f7f1e?auto=format&fit=crop&w=1200&q=80',
    'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1200&q=80',
  ]);
  const [newImageUrl, setNewImageUrl] = useState('');

  // Validation State
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [imageInputError, setImageInputError] = useState('');
  const [error, setError] = useState<string | null>(null);

  const currentYear = new Date().getFullYear();

  // Field validation logic (returns clear error string or empty string)
  const getFieldError = (fieldName: string, value: any): string => {
    switch (fieldName) {
      case 'brand':
        if (!value || String(value).trim().length < 2) {
          return 'La marque doit contenir au moins 2 caractères.';
        }
        return '';
      case 'model':
        if (!value || String(value).trim().length < 1) {
          return 'Le modèle est obligatoire.';
        }
        return '';
      case 'year': {
        if (value === '' || value === undefined || value === null) {
          return "L'année de première immatriculation est obligatoire.";
        }
        const val = Number(value);
        if (isNaN(val) || val < 1900 || val > currentYear + 1) {
          return `L'année doit être comprise entre 1900 et ${currentYear + 1}.`;
        }
        return '';
      }
      case 'mileage': {
        if (value === '' || value === undefined || value === null) {
          return 'Le kilométrage est obligatoire.';
        }
        const val = Number(value);
        if (isNaN(val) || val < 0) {
          return 'Le kilométrage doit être un nombre supérieur ou égal à 0 km.';
        }
        return '';
      }
      case 'price': {
        if (value === '' || value === undefined || value === null) {
          return 'Le prix de vente est obligatoire.';
        }
        const val = Number(value);
        if (isNaN(val) || val <= 0) {
          return 'Le prix doit être un montant supérieur à 0 €.';
        }
        return '';
      }
      case 'powerHP': {
        if (value === '' || value === undefined || value === null) {
          return 'La puissance est obligatoire.';
        }
        const val = Number(value);
        if (isNaN(val) || val <= 0) {
          return 'La puissance doit être supérieure à 0 ch.';
        }
        return '';
      }
      case 'city':
        if (!value || String(value).trim().length < 2) {
          return 'La ville doit contenir au moins 2 caractères.';
        }
        return '';
      case 'region':
        if (!value || String(value).trim().length < 2) {
          return 'La région doit contenir au moins 2 caractères.';
        }
        return '';
      case 'description':
        if (!value || String(value).trim().length < 20) {
          return 'La description doit contenir au moins 20 caractères.';
        }
        return '';
      case 'videoUrl':
        if (value && String(value).trim().length > 0) {
          const urlStr = String(value).trim();
          if (!urlStr.startsWith('http://') && !urlStr.startsWith('https://')) {
            return "L'URL de la vidéo doit commencer par http:// ou https://.";
          }
        }
        return '';
      default:
        return '';
    }
  };

  // Real-time computed errors
  const errors = {
    brand: getFieldError('brand', brand),
    model: getFieldError('model', model),
    year: getFieldError('year', year),
    mileage: getFieldError('mileage', mileage),
    price: getFieldError('price', price),
    powerHP: getFieldError('powerHP', powerHP),
    city: getFieldError('city', city),
    region: getFieldError('region', region),
    images: images.length === 0 ? "Au moins une photo du véhicule est requise pour publier l'annonce." : '',
    videoUrl: getFieldError('videoUrl', videoUrl),
    description: getFieldError('description', description),
  };

  const markTouched = (fieldName: string) => {
    setTouched((prev) => ({ ...prev, [fieldName]: true }));
  };

  // Generate description using Gemini API
  const handleGenerateAIPitch = async () => {
    setLoadingAI(true);
    try {
      const res = await fetch('/api/ai/pitch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brand,
          model,
          year,
          mileage,
          fuel,
          transmission,
          powerHP,
          color,
          features: ['Aileron fixe carbone', 'Freins carbo-céramique', 'Sièges baquets', 'Pack Clubsport'],
        }),
      });
      const data = await res.json();
      if (data.pitch) {
        setDescription(data.pitch);
        setTouched((prev) => ({ ...prev, description: true }));
      }
    } catch (err) {
      console.error('AI pitch error:', err);
    } finally {
      setLoadingAI(false);
    }
  };

  const handleNewImageUrlChange = (val: string) => {
    setNewImageUrl(val);
    if (val.trim() && !val.trim().startsWith('http://') && !val.trim().startsWith('https://')) {
      setImageInputError("L'URL de l'image doit commencer par http:// ou https://.");
    } else {
      setImageInputError('');
    }
  };

  const handleAddImage = () => {
    const trimmed = newImageUrl.trim();
    if (!trimmed) {
      setImageInputError("Veuillez saisir une URL d'image.");
      return;
    }
    if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
      setImageInputError("L'URL de l'image doit commencer par http:// ou https://.");
      return;
    }
    if (images.length >= 20) {
      setImageInputError('Nombre maximum de 20 photos atteint.');
      return;
    }
    setImages((prev) => [...prev, trimmed]);
    setNewImageUrl('');
    setImageInputError('');
  };

  const handleNextStep1 = () => {
    setTouched({
      brand: true,
      model: true,
      year: true,
      mileage: true,
      price: true,
      powerHP: true,
      city: true,
      region: true,
    });

    if (
      errors.brand ||
      errors.model ||
      errors.year ||
      errors.mileage ||
      errors.price ||
      errors.powerHP ||
      errors.city ||
      errors.region
    ) {
      return;
    }
    setStep(2);
  };

  const handleNextStep2 = () => {
    setTouched((prev) => ({ ...prev, images: true, videoUrl: true }));
    if (errors.images || errors.videoUrl) {
      return;
    }
    setStep(3);
  };

  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitAttempted(true);
    setTouched({
      brand: true,
      model: true,
      year: true,
      mileage: true,
      price: true,
      powerHP: true,
      city: true,
      region: true,
      images: true,
      videoUrl: true,
      description: true,
    });

    if (
      errors.brand ||
      errors.model ||
      errors.year ||
      errors.mileage ||
      errors.price ||
      errors.powerHP ||
      errors.city ||
      errors.region
    ) {
      setStep(1);
      return;
    }
    if (errors.images || errors.videoUrl) {
      setStep(2);
      return;
    }
    if (errors.description) {
      setStep(3);
      return;
    }

    setSubmitting(true);
    const vehicleData = {
      title: `${brand} ${model} - ${powerHP} ch (${year})`,
      price: Number(price),
      negotiable,
      condition,
      category,
      specs: {
        brand,
        model,
        year: Number(year),
        mileage: Number(mileage),
        fuel,
        transmission,
        powerHP: Number(powerHP),
        color,
        doors: 2,
        seats: 2,
        vin: `WP0ZZZ99ZNS${Math.floor(Math.random() * 900000 + 100000)}`,
        warrantyMonths: 12,
        technicalInspectionDate: '01/2026',
      },
      description: description || `Superbe ${brand} ${model} en état irréprochable. Entretien suivi.`,
      features: ['Pack Carbon', 'Sièges Baquets', 'Echappement Sport', 'GPS Navigation', 'Régulateur de vitesse'],
      images:
        images.length > 0
          ? images
          : ['https://images.unsplash.com/photo-1614162692292-7ac56d7f7f1e?auto=format&fit=crop&w=1200&q=80'],
      videoUrl,
      documents: [
        { title: 'Carte Grise Française', url: '#', verified: true },
        { title: 'Contrôle Technique Vierge', url: '#', verified: true },
      ],
      seller: {
        id: 'seller-pro-01',
        name: 'Auto Prestige Paris',
        type: 'professional' as const,
        companyName: 'Auto Prestige Paris SARL',
        avatar: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=300&q=80',
        rating: 4.9,
        reviewCount: 42,
        phone: '+33 1 42 68 55 00',
        email: 'contact@autoprestigeparis.fr',
        verified: true,
        memberSince: '2020',
        location: { city, region },
        responseTimeMinutes: 15,
      },
      location: {
        city,
        region,
        country: 'France',
      },
      isPremium: true,
      isVerified: true,
      isExpertInspected: role === 'admin',
      expertInspectionDate: "Aujourd'hui",
      certificationBadges: role === 'admin' ? ['Vérifié', 'Expert inspecté', 'Contrôle 110 points'] : ['Vérifié'],
      postedByRole: role as Role,
      postedByAdmin: role === 'admin',
    };

    setError(null);
    try {
      const res = await fetch('/api/vehicles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(vehicleData),
      });
      const createdVehicle = await res.json();
      if (res.ok && createdVehicle) {
        onVehicleCreated(createdVehicle);
        onClose();
      } else {
        setError(createdVehicle.error || 'Erreur lors de la création de la fiche véhicule.');
      }
    } catch (err) {
      console.error('Error posting vehicle:', err);
      // Fallback local vehicle creation if backend error
      const fallbackVehicle: Vehicle = {
        ...vehicleData,
        id: `veh-${Date.now()}`,
        slug: `${brand}-${model}-${year}`.toLowerCase().replace(/\s+/g, '-'),
        isVerified: true,
        status: 'active',
        viewsCount: 1,
        favoritesCount: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      onVehicleCreated(fallbackVehicle);
      onClose();
    } finally {
      setSubmitting(false);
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
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className="bg-white rounded-3xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-5 flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">Étape {step} sur 3</span>
                <h2 className="text-lg font-extrabold text-slate-900">Publier une nouvelle annonce véhicule</h2>
              </div>
              <button onClick={onClose} className="p-2 text-slate-500 hover:text-slate-800 rounded-xl">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form Scroll Area */}
            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
              {error && (
                <div className="bg-red-500/10 text-red-600 text-xs font-bold p-3.5 rounded-2xl flex items-center gap-2">
                  <X className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* Step 1: Vehicle Specs */}
              {step === 1 && (
                <div className="space-y-4">
                  <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                    <Car className="w-4 h-4 text-slate-400" />
                    Informations Principales du Véhicule
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-medium">
                    <div>
                      <label className="block text-slate-700 font-bold mb-1">Marque *</label>
                      <input
                        type="text"
                        value={brand}
                        onChange={(e) => {
                          setBrand(e.target.value);
                          markTouched('brand');
                        }}
                        onBlur={() => markTouched('brand')}
                        placeholder="Ex: Porsche"
                        className={`w-full px-3 py-2 bg-slate-50 ${(touched.brand || submitAttempted) && errors.brand ? 'focus:ring-2 focus:ring-rose-500' : 'focus:ring-2 focus:ring-slate-900'} rounded-xl font-bold text-slate-900 outline-none transition-colors`}
                      />
                      {(touched.brand || submitAttempted) && errors.brand && (
                        <p className="text-[11px] text-rose-600 font-semibold mt-1">{errors.brand}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-slate-700 font-bold mb-1">Modèle *</label>
                      <input
                        type="text"
                        value={model}
                        onChange={(e) => {
                          setModel(e.target.value);
                          markTouched('model');
                        }}
                        onBlur={() => markTouched('model')}
                        placeholder="Ex: 911 GT3"
                        className={`w-full px-3 py-2 bg-slate-50 ${(touched.model || submitAttempted) && errors.model ? 'focus:ring-2 focus:ring-rose-500' : 'focus:ring-2 focus:ring-slate-900'} rounded-xl font-bold text-slate-900 outline-none transition-colors`}
                      />
                      {(touched.model || submitAttempted) && errors.model && (
                        <p className="text-[11px] text-rose-600 font-semibold mt-1">{errors.model}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-slate-700 font-bold mb-1">Année *</label>
                      <input
                        type="number"
                        value={year}
                        onChange={(e) => {
                          const val = e.target.value === '' ? '' : Number(e.target.value);
                          setYear(val);
                          markTouched('year');
                        }}
                        onBlur={() => markTouched('year')}
                        placeholder="Ex: 2023"
                        className={`w-full px-3 py-2 bg-slate-50 ${(touched.year || submitAttempted) && errors.year ? 'focus:ring-2 focus:ring-rose-500' : 'focus:ring-2 focus:ring-slate-900'} rounded-xl font-bold text-slate-900 outline-none transition-colors`}
                      />
                      {(touched.year || submitAttempted) && errors.year && (
                        <p className="text-[11px] text-rose-600 font-semibold mt-1">{errors.year}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-slate-700 font-bold mb-1">Kilométrage (km) *</label>
                      <input
                        type="number"
                        value={mileage}
                        onChange={(e) => {
                          const val = e.target.value === '' ? '' : Number(e.target.value);
                          setMileage(val);
                          markTouched('mileage');
                        }}
                        onBlur={() => markTouched('mileage')}
                        placeholder="Ex: 14000"
                        className={`w-full px-3 py-2 bg-slate-50 ${(touched.mileage || submitAttempted) && errors.mileage ? 'focus:ring-2 focus:ring-rose-500' : 'focus:ring-2 focus:ring-slate-900'} rounded-xl font-bold text-slate-900 outline-none transition-colors`}
                      />
                      {(touched.mileage || submitAttempted) && errors.mileage && (
                        <p className="text-[11px] text-rose-600 font-semibold mt-1">{errors.mileage}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-slate-700 font-bold mb-1">Prix (€) *</label>
                      <input
                        type="number"
                        value={price}
                        onChange={(e) => {
                          const val = e.target.value === '' ? '' : Number(e.target.value);
                          setPrice(val);
                          markTouched('price');
                        }}
                        onBlur={() => markTouched('price')}
                        placeholder="Ex: 189000"
                        className={`w-full px-3 py-2 bg-slate-50 ${(touched.price || submitAttempted) && errors.price ? 'focus:ring-2 focus:ring-rose-500' : 'focus:ring-2 focus:ring-slate-900'} rounded-xl font-bold text-slate-900 outline-none transition-colors`}
                      />
                      {(touched.price || submitAttempted) && errors.price && (
                        <p className="text-[11px] text-rose-600 font-semibold mt-1">{errors.price}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-slate-700 font-bold mb-1">Puissance (ch) *</label>
                      <input
                        type="number"
                        value={powerHP}
                        onChange={(e) => {
                          const val = e.target.value === '' ? '' : Number(e.target.value);
                          setPowerHP(val);
                          markTouched('powerHP');
                        }}
                        onBlur={() => markTouched('powerHP')}
                        placeholder="Ex: 510"
                        className={`w-full px-3 py-2 bg-slate-50 ${(touched.powerHP || submitAttempted) && errors.powerHP ? 'focus:ring-2 focus:ring-rose-500' : 'focus:ring-2 focus:ring-slate-900'} rounded-xl font-bold text-slate-900 outline-none transition-colors`}
                      />
                      {(touched.powerHP || submitAttempted) && errors.powerHP && (
                        <p className="text-[11px] text-rose-600 font-semibold mt-1">{errors.powerHP}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-slate-700 font-bold mb-1">Ville *</label>
                      <input
                        type="text"
                        value={city}
                        onChange={(e) => {
                          setCity(e.target.value);
                          markTouched('city');
                        }}
                        onBlur={() => markTouched('city')}
                        placeholder="Ex: Paris"
                        className={`w-full px-3 py-2 bg-slate-50 ${(touched.city || submitAttempted) && errors.city ? 'focus:ring-2 focus:ring-rose-500' : 'focus:ring-2 focus:ring-slate-900'} rounded-xl font-bold text-slate-900 outline-none transition-colors`}
                      />
                      {(touched.city || submitAttempted) && errors.city && (
                        <p className="text-[11px] text-rose-600 font-semibold mt-1">{errors.city}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-slate-700 font-bold mb-1">Région *</label>
                      <input
                        type="text"
                        value={region}
                        onChange={(e) => {
                          setRegion(e.target.value);
                          markTouched('region');
                        }}
                        onBlur={() => markTouched('region')}
                        placeholder="Ex: Île-de-France"
                        className={`w-full px-3 py-2 bg-slate-50 ${(touched.region || submitAttempted) && errors.region ? 'focus:ring-2 focus:ring-rose-500' : 'focus:ring-2 focus:ring-slate-900'} rounded-xl font-bold text-slate-900 outline-none transition-colors`}
                      />
                      {(touched.region || submitAttempted) && errors.region && (
                        <p className="text-[11px] text-rose-600 font-semibold mt-1">{errors.region}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-slate-700 font-bold mb-1">Énergie / Carburant</label>
                      <select
                        value={fuel}
                        onChange={(e) => setFuel(e.target.value as FuelType)}
                        className="w-full px-3 py-2 bg-slate-50 rounded-xl font-bold text-slate-900 outline-none focus:ring-2 focus:ring-slate-900"
                      >
                        <option value="Essence">Essence</option>
                        <option value="Diesel">Diesel</option>
                        <option value="Hybride">Hybride</option>
                        <option value="Électrique">Électrique</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-slate-700 font-bold mb-1">Boîte de vitesse</label>
                      <select
                        value={transmission}
                        onChange={(e) => setTransmission(e.target.value as TransmissionType)}
                        className="w-full px-3 py-2 bg-slate-50 rounded-xl font-bold text-slate-900 outline-none focus:ring-2 focus:ring-slate-900"
                      >
                        <option value="Automatique">Automatique</option>
                        <option value="Manuelle">Manuelle</option>
                      </select>
                    </div>
                  </div>

                  {/* Live Vehicle Price Estimator */}
                  <VehiclePriceEstimatorCard
                    mode="form"
                    make={brand}
                    model={model}
                    year={year}
                    mileage={mileage}
                    fuel={fuel}
                    transmission={transmission}
                    powerHP={powerHP}
                    category={category}
                    currentPrice={price}
                    onApplyPrice={(recommended) => {
                      setPrice(recommended);
                      markTouched('price');
                    }}
                  />
                </div>
              )}

              {/* Step 2: Photos & Media */}
              {step === 2 && (
                <div className="space-y-4">
                  <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                    <Upload className="w-4 h-4 text-slate-400" />
                    Photos du véhicule (jusqu'à 20 photos HD)
                  </h3>

                  <div className="space-y-2">
                    <div className="flex gap-2">
                      <input
                        type="url"
                        placeholder="URL de l'image (https://...)"
                        value={newImageUrl}
                        onChange={(e) => handleNewImageUrlChange(e.target.value)}
                        className={`flex-1 px-3 py-2 bg-slate-50 ${imageInputError ? 'focus:ring-2 focus:ring-rose-500' : 'focus:ring-2 focus:ring-slate-900'} rounded-xl text-xs font-medium outline-none transition-colors`}
                      />
                      <button
                        type="button"
                        onClick={handleAddImage}
                        className="bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs px-4 py-2 rounded-xl shadow transition"
                      >
                        Ajouter
                      </button>
                    </div>
                    {imageInputError && (
                      <p className="text-[11px] text-rose-600 font-semibold mt-1">{imageInputError}</p>
                    )}

                    {(touched.images || submitAttempted) && errors.images && (
                      <p className="text-[11px] text-rose-600 font-semibold mt-1">{errors.images}</p>
                    )}

                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 pt-2">
                      {images.map((img, idx) => (
                        <div key={idx} className="relative aspect-video rounded-xl overflow-hidden group">
                          <img src={img} alt="" className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={() => {
                              setImages(images.filter((_, i) => i !== idx));
                              setTouched((prev) => ({ ...prev, images: true }));
                            }}
                            className="absolute top-1 right-1 bg-rose-500 text-white p-1 rounded-full opacity-0 group-hover:opacity-100 transition"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-700 font-bold text-xs mb-1">
                      Lien Vidéo YouTube / MP4 (Optionnel)
                    </label>
                    <input
                      type="url"
                      placeholder="https://youtube.com/watch?v=..."
                      value={videoUrl}
                      onChange={(e) => {
                        setVideoUrl(e.target.value);
                        markTouched('videoUrl');
                      }}
                      onBlur={() => markTouched('videoUrl')}
                      className={`w-full px-3 py-2 bg-slate-50 ${(touched.videoUrl || submitAttempted) && errors.videoUrl ? 'focus:ring-2 focus:ring-rose-500' : 'focus:ring-2 focus:ring-slate-900'} rounded-xl text-xs font-medium outline-none transition-colors`}
                    />
                    {(touched.videoUrl || submitAttempted) && errors.videoUrl && (
                      <p className="text-[11px] text-rose-600 font-semibold mt-1">{errors.videoUrl}</p>
                    )}
                  </div>
                </div>
              )}

              {/* Step 3: Description & Gemini AI Pitch */}
              {step === 3 && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-extrabold text-sm text-slate-900">Description Commerciale *</h3>

                    <button
                      type="button"
                      onClick={handleGenerateAIPitch}
                      disabled={loadingAI}
                      className="text-slate-700 font-bold text-xs flex items-center gap-1.5 transition"
                    >
                      <Wand2 className="w-3.5 h-3.5 text-slate-400" />
                      {loadingAI ? 'Génération en cours...' : 'Générer automatiquement'}
                    </button>
                  </div>

                  <textarea
                    rows={6}
                    value={description}
                    onChange={(e) => {
                      setDescription(e.target.value);
                      markTouched('description');
                    }}
                    onBlur={() => markTouched('description')}
                    placeholder="Rédigez la description détaillée de votre véhicule (minimum 20 caractères)..."
                    className={`w-full p-3 bg-slate-50 ${(touched.description || submitAttempted) && errors.description ? 'focus:ring-2 focus:ring-rose-500' : 'focus:ring-2 focus:ring-slate-900'} rounded-2xl text-xs font-medium text-slate-900 outline-none transition-colors`}
                  />
                  {(touched.description || submitAttempted) && errors.description && (
                    <p className="text-[11px] text-rose-600 font-semibold mt-1">{errors.description}</p>
                  )}
                </div>
              )}

              {/* Footer Controls */}
              <div className="pt-4 flex justify-between items-center gap-3">
                {step > 1 ? (
                  <button
                    type="button"
                    onClick={() => setStep((step - 1) as any)}
                    className="bg-slate-100 text-slate-800 font-semibold text-xs px-4 py-2.5 rounded-xl hover:bg-slate-200 transition min-h-[40px]"
                  >
                    Précédent
                  </button>
                ) : (
                  <div />
                )}

                {step === 1 && (
                  <button
                    type="button"
                    onClick={handleNextStep1}
                    className="bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs px-6 py-2.5 rounded-xl shadow-xs transition min-h-[40px]"
                  >
                    Suivant
                  </button>
                )}

                {step === 2 && (
                  <button
                    type="button"
                    onClick={handleNextStep2}
                    className="bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs px-6 py-2.5 rounded-xl shadow-xs transition min-h-[40px]"
                  >
                    Suivant
                  </button>
                )}

                {step === 3 && (
                  <button
                    type="submit"
                    disabled={submitting}
                    className="bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs px-6 py-2.5 rounded-xl shadow-xs disabled:opacity-50 transition min-h-[40px]"
                  >
                    {submitting ? 'Publication...' : "Publier l'Annonce"}
                  </button>
                )}
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
