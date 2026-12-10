import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Car, Upload, Wand2, Plus, Trash2, FileText } from 'lucide-react';
import { Vehicle, FuelType, TransmissionType, CategoryType, VehicleCondition, Role } from '../types';
import { VehiclePriceEstimatorCard } from './VehiclePriceEstimatorCard';

interface CreateListingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onVehicleCreated: (vehicle: Vehicle) => void;
  role?: Role;
}

const MAX_PHOTOS = 20;
const MAX_FILE_BYTES = 12 * 1024 * 1024;

interface ListingForm {
  brand: string;
  model: string;
  year: string;
  mileage: string;
  price: string;
  originalPrice: string;
  color: string;
  category: CategoryType;
  condition: VehicleCondition;
  negotiable: boolean;
  fuel: FuelType;
  transmission: TransmissionType;
  powerHP: string;
  engineSize: string;
  doors: string;
  seats: string;
  vin: string;
  warrantyMonths: string;
  technicalInspectionDate: string;
  firstRegistrationDate: string;
  co2Emissions: string;
  fuelConsumption: string;
  previousOwners: string;
  city: string;
  region: string;
  zipCode: string;
  description: string;
  videoUrl: string;
  isPremium: boolean;
  isVerified: boolean;
}

const EMPTY_FORM: ListingForm = {
  brand: '',
  model: '',
  year: '',
  mileage: '',
  price: '',
  originalPrice: '',
  color: '',
  category: 'Berline',
  condition: 'Occasion',
  negotiable: true,
  fuel: 'Essence',
  transmission: 'Automatique',
  powerHP: '',
  engineSize: '',
  doors: '5',
  seats: '5',
  vin: '',
  warrantyMonths: '12',
  technicalInspectionDate: '',
  firstRegistrationDate: '',
  co2Emissions: '',
  fuelConsumption: '',
  previousOwners: '',
  city: '',
  region: '',
  zipCode: '',
  description: '',
  videoUrl: '',
  isPremium: false,
  isVerified: false,
};

const DATE_ERROR = 'Date invalide : utilisez JJ/MM/AAAA ou MM/AAAA.';

/** Nombre de jours du mois, années bissextiles comprises. */
function daysInMonth(month: number, year: number): number {
  if (month === 2) {
    const bissextile = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    return bissextile ? 29 : 28;
  }
  return month === 4 || month === 6 || month === 9 || month === 11 ? 30 : 31;
}

/** Accepte JJ/MM/AAAA, MM/AAAA et AAAA-MM, avec une date qui existe vraiment. */
function isValidDate(value: string): boolean {
  const full = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  if (full) {
    const day = Number(full[1]);
    const month = Number(full[2]);
    const year = Number(full[3]);
    if (month < 1 || month > 12 || year < 1900) return false;
    return day >= 1 && day <= daysInMonth(month, year);
  }

  const monthYear = /^(\d{2})\/(\d{4})$/.exec(value);
  if (monthYear) {
    const month = Number(monthYear[1]);
    return month >= 1 && month <= 12;
  }

  const isoMonth = /^(\d{4})-(\d{2})$/.exec(value);
  if (isoMonth) {
    const month = Number(isoMonth[2]);
    return month >= 1 && month <= 12;
  }

  return false;
}

/** Contrôle des champs du formulaire. Renvoie un message par champ en défaut. */
function validateListing(form: ListingForm, currentYear: number): Record<string, string> {
  const errors: Record<string, string> = {};
  const text = (value: string) => value.trim();
  const number = (value: string) => (value.trim() === '' ? null : Number(value));

  if (text(form.brand).length < 2) errors.brand = 'La marque doit contenir au moins 2 caractères.';
  if (text(form.model).length < 1) errors.model = 'Le modèle est obligatoire.';

  const year = number(form.year);
  if (year === null || !Number.isInteger(year) || year < 1900 || year > currentYear + 1) {
    errors.year = `L'année doit être comprise entre 1900 et ${currentYear + 1}.`;
  }

  const mileage = number(form.mileage);
  if (mileage === null || !Number.isFinite(mileage) || mileage < 0) {
    errors.mileage = 'Le kilométrage doit être un nombre supérieur ou égal à 0.';
  }

  const price = number(form.price);
  if (price === null || !Number.isFinite(price) || price <= 0) {
    errors.price = 'Le prix doit être un montant supérieur à 0 €.';
  }

  const originalPrice = number(form.originalPrice);
  if (form.originalPrice.trim() !== '') {
    if (originalPrice === null || !Number.isFinite(originalPrice) || originalPrice <= 0) {
      errors.originalPrice = "Le prix d'origine doit être supérieur à 0 €.";
    } else if (price !== null && originalPrice <= price) {
      errors.originalPrice = "Le prix d'origine doit être supérieur au prix de vente.";
    }
  }

  const powerHP = number(form.powerHP);
  if (powerHP === null || !Number.isFinite(powerHP) || powerHP <= 0) {
    errors.powerHP = 'La puissance doit être supérieure à 0 ch.';
  }

  if (text(form.color).length < 2) errors.color = 'La couleur est obligatoire.';

  const doors = number(form.doors);
  if (doors === null || !Number.isInteger(doors) || doors < 1 || doors > 9) {
    errors.doors = 'Le nombre de portes doit être compris entre 1 et 9.';
  }

  const seats = number(form.seats);
  if (seats === null || !Number.isInteger(seats) || seats < 1 || seats > 9) {
    errors.seats = 'Le nombre de places doit être compris entre 1 et 9.';
  }

  if (text(form.vin) !== '' && !/^[A-HJ-NPR-Z0-9]{11,17}$/i.test(text(form.vin))) {
    errors.vin = 'Le code VIN doit contenir 11 à 17 lettres et chiffres (sans I, O ni Q).';
  }

  const warranty = number(form.warrantyMonths);
  if (warranty === null || !Number.isInteger(warranty) || warranty < 0 || warranty > 60) {
    errors.warrantyMonths = 'La garantie doit être comprise entre 0 et 60 mois.';
  }

  if (form.technicalInspectionDate.trim() !== '' && !isValidDate(text(form.technicalInspectionDate))) {
    errors.technicalInspectionDate = DATE_ERROR;
  }
  if (form.firstRegistrationDate.trim() !== '' && !isValidDate(text(form.firstRegistrationDate))) {
    errors.firstRegistrationDate = DATE_ERROR;
  }

  const co2 = number(form.co2Emissions);
  if (form.co2Emissions.trim() !== '' && (co2 === null || !Number.isFinite(co2) || co2 < 0 || co2 > 500)) {
    errors.co2Emissions = 'Les émissions de CO₂ doivent être comprises entre 0 et 500 g/km.';
  }

  const owners = number(form.previousOwners);
  if (form.previousOwners.trim() !== '' && (owners === null || !Number.isInteger(owners) || owners < 0 || owners > 20)) {
    errors.previousOwners = 'Le nombre de propriétaires doit être compris entre 0 et 20.';
  }

  if (text(form.city).length < 2) errors.city = 'La ville doit contenir au moins 2 caractères.';
  if (text(form.region).length < 2) errors.region = 'La région doit contenir au moins 2 caractères.';
  if (form.zipCode.trim() !== '' && !/^\d{5}$/.test(text(form.zipCode))) {
    errors.zipCode = 'Le code postal doit contenir 5 chiffres.';
  }

  if (text(form.description).length < 20) {
    errors.description = 'La description doit contenir au moins 20 caractères.';
  }

  if (text(form.videoUrl) !== '' && !/^https?:\/\//i.test(text(form.videoUrl))) {
    errors.videoUrl = "L'URL de la vidéo doit commencer par http:// ou https://.";
  }

  return errors;
}

/** Réduit une photo avant l'envoi : largeur ou hauteur maximale de 1600 pixels. */
async function compressImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const maxSide = 1600;
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas indisponible');
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  return canvas.toDataURL('image/jpeg', 0.82);
}

const Field: React.FC<{
  label: string;
  error?: string;
  show?: boolean;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}> = ({ label, error, show = false, hint, className = '', children }) => (
  <div className={className}>
    <label className="block text-slate-700 font-bold mb-1">{label}</label>
    {children}
    {hint && !(show && error) && <p className="text-[10px] text-slate-400 font-medium mt-1">{hint}</p>}
    {show && error && <p className="text-[11px] text-rose-600 font-semibold mt-1">{error}</p>}
  </div>
);

export const CreateListingModal: React.FC<CreateListingModalProps> = ({
  isOpen,
  onClose,
  onVehicleCreated,
  role = 'buyer',
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [loadingAI, setLoadingAI] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [form, setForm] = useState<ListingForm>(EMPTY_FORM);
  const [images, setImages] = useState<string[]>([]);
  const [newImageUrl, setNewImageUrl] = useState('');
  const [features, setFeatures] = useState<string[]>([]);
  const [newFeature, setNewFeature] = useState('');
  const [documents, setDocuments] = useState<{ title: string; url: string; verified: boolean }[]>([]);
  const [newDocument, setNewDocument] = useState({ title: '', url: '', verified: false });

  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [imageInputError, setImageInputError] = useState('');
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  // Change à chaque ouverture : un envoi de photo lancé avant la fermeture ne
  // doit pas réapparaître dans le formulaire rouvert.
  const openCountRef = useRef(0);
  const currentYear = new Date().getFullYear();
  const errors = validateListing(form, currentYear);

  // Chaque ouverture repart d'un formulaire vierge.
  useEffect(() => {
    if (!isOpen) return;
    openCountRef.current += 1;
    setStep(1);
    setForm(EMPTY_FORM);
    setImages([]);
    setNewImageUrl('');
    setFeatures([]);
    setNewFeature('');
    setDocuments([]);
    setNewDocument({ title: '', url: '', verified: false });
    setTouched({});
    setSubmitAttempted(false);
    setImageInputError('');
    setError(null);
    setUploading(false);
    setSubmitting(false);
    setLoadingAI(false);
  }, [isOpen]);

  const update = <K extends keyof ListingForm>(key: K, value: ListingForm[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setTouched((prev) => ({ ...prev, [key]: true }));
  };

  const markTouched = (key: string) => setTouched((prev) => ({ ...prev, [key]: true }));
  const showsError = (key: string) => Boolean((touched[key] || submitAttempted) && errors[key]);
  const controlClass = (key: string) =>
    `w-full px-3 py-2 bg-slate-50 ${
      showsError(key) ? 'focus:ring-2 focus:ring-rose-500' : 'focus:ring-2 focus:ring-slate-900'
    } rounded-xl text-slate-900 outline-none transition-colors`;

  const step1Keys = [
    'brand', 'model', 'year', 'mileage', 'price', 'originalPrice', 'powerHP', 'color',
    'doors', 'seats', 'vin', 'warrantyMonths', 'technicalInspectionDate', 'firstRegistrationDate',
    'co2Emissions', 'previousOwners', 'city', 'region', 'zipCode',
  ];
  const hasStep1Errors = step1Keys.some((key) => errors[key]);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const openCount = openCountRef.current;
    setImageInputError('');
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        if (openCount !== openCountRef.current) return;
        if (images.length >= MAX_PHOTOS) {
          setImageInputError(`Nombre maximum de ${MAX_PHOTOS} photos atteint.`);
          break;
        }
        if (!file.type.startsWith('image/')) {
          setImageInputError(`${file.name} : ce fichier n'est pas une image.`);
          continue;
        }
        if (file.size > MAX_FILE_BYTES) {
          setImageInputError(`${file.name} : fichier trop lourd (maximum 12 Mo).`);
          continue;
        }
        let dataUrl: string;
        try {
          dataUrl = await compressImage(file);
        } catch {
          setImageInputError(`${file.name} : image illisible.`);
          continue;
        }
        const response = await fetch('/api/vehicles/images', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ dataUrl }),
        });
        const body = await response.json().catch(() => ({}));
        if (openCount !== openCountRef.current) return;
        if (!response.ok || !body.url) {
          setImageInputError(body.error || "Envoi de la photo impossible.");
          continue;
        }
        setImages((prev) => [...prev, body.url]);
      }
    } catch (err) {
      console.error('Image upload error:', err);
      if (openCount === openCountRef.current) setImageInputError("Envoi des photos impossible.");
    } finally {
      if (openCount === openCountRef.current) setUploading(false);
    }
  };

  const handleAddImageUrl = () => {
    const trimmed = newImageUrl.trim();
    if (!trimmed) {
      setImageInputError("Veuillez saisir une URL d'image.");
      return;
    }
    if (!/^https?:\/\//i.test(trimmed)) {
      setImageInputError("L'URL de l'image doit commencer par http:// ou https://.");
      return;
    }
    if (images.length >= MAX_PHOTOS) {
      setImageInputError(`Nombre maximum de ${MAX_PHOTOS} photos atteint.`);
      return;
    }
    setImages((prev) => [...prev, trimmed]);
    setNewImageUrl('');
    setImageInputError('');
  };

  const addFeature = () => {
    const value = newFeature.trim();
    if (!value) return;
    setFeatures((prev) => (prev.includes(value) ? prev : [...prev, value]));
    setNewFeature('');
  };

  const addDocument = () => {
    const title = newDocument.title.trim();
    if (!title) return;
    setDocuments((prev) => [
      ...prev,
      { title, url: newDocument.url.trim() || '#', verified: newDocument.verified },
    ]);
    setNewDocument({ title: '', url: '', verified: false });
  };

  const handleGenerateAIPitch = async () => {
    setLoadingAI(true);
    try {
      const res = await fetch('/api/ai/pitch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brand: form.brand,
          model: form.model,
          year: form.year,
          mileage: form.mileage,
          fuel: form.fuel,
          transmission: form.transmission,
          powerHP: form.powerHP,
          color: form.color,
          features,
        }),
      });
      const data = await res.json();
      if (data.pitch) {
        setForm((prev) => ({ ...prev, description: data.pitch }));
        markTouched('description');
      }
    } catch (err) {
      console.error('AI pitch error:', err);
    } finally {
      setLoadingAI(false);
    }
  };

  const handleNextStep1 = () => {
    setTouched((prev) => {
      const next = { ...prev };
      for (const key of step1Keys) next[key] = true;
      return next;
    });
    if (!hasStep1Errors) setStep(2);
  };

  const handleNextStep2 = () => {
    setTouched((prev) => ({ ...prev, images: true, videoUrl: true }));
    if (images.length === 0) {
      setImageInputError("Ajoutez au moins une photo du véhicule.");
      return;
    }
    if (!errors.videoUrl) setStep(3);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitAttempted(true);
    setTouched((prev) => {
      const next = { ...prev, images: true, videoUrl: true, description: true };
      for (const key of step1Keys) next[key] = true;
      return next;
    });

    if (hasStep1Errors) {
      setStep(1);
      return;
    }
    if (images.length === 0) {
      setImageInputError("Ajoutez au moins une photo du véhicule.");
      setStep(2);
      return;
    }
    if (errors.videoUrl) {
      setStep(2);
      return;
    }
    if (errors.description) {
      setStep(3);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch('/api/vehicles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: `${form.brand} ${form.model} - ${form.powerHP} ch (${form.year})`,
          price: Number(form.price),
          originalPrice: form.originalPrice.trim() === '' ? undefined : Number(form.originalPrice),
          negotiable: form.negotiable,
          condition: form.condition,
          category: form.category,
          specs: {
            brand: form.brand.trim(),
            model: form.model.trim(),
            year: Number(form.year),
            mileage: Number(form.mileage),
            fuel: form.fuel,
            transmission: form.transmission,
            powerHP: Number(form.powerHP),
            engineSize: form.engineSize.trim() || undefined,
            color: form.color.trim(),
            doors: Number(form.doors),
            seats: Number(form.seats),
            vin: form.vin.trim().toUpperCase() || undefined,
            warrantyMonths: Number(form.warrantyMonths),
            technicalInspectionDate: form.technicalInspectionDate.trim() || undefined,
            firstRegistrationDate: form.firstRegistrationDate.trim() || undefined,
            co2Emissions: form.co2Emissions.trim() === '' ? undefined : Number(form.co2Emissions),
            fuelConsumption: form.fuelConsumption.trim() || undefined,
            previousOwners: form.previousOwners.trim() === '' ? undefined : Number(form.previousOwners),
          },
          description: form.description.trim(),
          features,
          images,
          videoUrl: form.videoUrl.trim(),
          documents,
          location: {
            city: form.city.trim(),
            region: form.region.trim(),
            country: 'France',
            zipCode: form.zipCode.trim() || undefined,
          },
          isPremium: form.isPremium,
          isVerified: form.isVerified,
          isExpertInspected: form.isVerified,
          certificationBadges: form.isVerified ? ['Vérifié'] : undefined,
          postedByRole: role,
          postedByAdmin: role === 'admin',
        }),
      });

      const createdVehicle = await response.json().catch(() => null);
      if (!response.ok || !createdVehicle?.id) {
        setError(createdVehicle?.error || "Erreur lors de la création de la fiche véhicule.");
        return;
      }
      onVehicleCreated(createdVehicle);
      onClose();
    } catch (err) {
      console.error('Error posting vehicle:', err);
      setError("Publication impossible : vérifiez la connexion puis réessayez.");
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
              <button onClick={onClose} className="p-2 text-slate-500 hover:text-slate-800 rounded-xl" aria-label="Fermer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
              {error && (
                <div className="bg-red-500/10 text-red-600 text-xs font-bold p-3.5 rounded-2xl flex items-center gap-2">
                  <X className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* Étape 1 : véhicule */}
              {step === 1 && (
                <div className="space-y-5">
                  <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                    <Car className="w-4 h-4 text-slate-400" />
                    Informations principales du véhicule
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-medium">
                    <Field label="Marque *" error={errors.brand} show={showsError('brand')}>
                      <input
                        type="text"
                        value={form.brand}
                        onChange={(e) => update('brand', e.target.value)}
                        onBlur={() => markTouched('brand')}
                        placeholder="Ex: Peugeot"
                        className={controlClass('brand')}
                      />
                    </Field>

                    <Field label="Modèle *" error={errors.model} show={showsError('model')}>
                      <input
                        type="text"
                        value={form.model}
                        onChange={(e) => update('model', e.target.value)}
                        onBlur={() => markTouched('model')}
                        placeholder="Ex: 3008 GT Hybrid"
                        className={controlClass('model')}
                      />
                    </Field>

                    <Field label="Année *" error={errors.year} show={showsError('year')}>
                      <input
                        type="number"
                        value={form.year}
                        onChange={(e) => update('year', e.target.value)}
                        onBlur={() => markTouched('year')}
                        placeholder="Ex: 2022"
                        className={controlClass('year')}
                      />
                    </Field>

                    <Field label="Kilométrage (km) *" error={errors.mileage} show={showsError('mileage')}>
                      <input
                        type="number"
                        value={form.mileage}
                        onChange={(e) => update('mileage', e.target.value)}
                        onBlur={() => markTouched('mileage')}
                        placeholder="Ex: 38000"
                        className={controlClass('mileage')}
                      />
                    </Field>

                    <Field label="Prix de vente (€) *" error={errors.price} show={showsError('price')}>
                      <input
                        type="number"
                        value={form.price}
                        onChange={(e) => update('price', e.target.value)}
                        onBlur={() => markTouched('price')}
                        placeholder="Ex: 27900"
                        className={controlClass('price')}
                      />
                    </Field>

                    <Field
                      label="Prix d'origine (€)"
                      error={errors.originalPrice}
                      show={showsError('originalPrice')}
                      hint="Facultatif. Affiche une remise si ce montant dépasse le prix de vente."
                    >
                      <input
                        type="number"
                        value={form.originalPrice}
                        onChange={(e) => update('originalPrice', e.target.value)}
                        onBlur={() => markTouched('originalPrice')}
                        placeholder="Ex: 29500"
                        className={controlClass('originalPrice')}
                      />
                    </Field>

                    <Field label="État *">
                      <select
                        value={form.condition}
                        onChange={(e) => update('condition', e.target.value as VehicleCondition)}
                        className={controlClass('condition')}
                      >
                        <option value="Neuf">Neuf</option>
                        <option value="Occasion">Occasion</option>
                        <option value="Certifié / Garantie">Certifié / Garantie</option>
                      </select>
                    </Field>

                    <Field label="Catégorie *">
                      <select
                        value={form.category}
                        onChange={(e) => update('category', e.target.value as CategoryType)}
                        className={controlClass('category')}
                      >
                        <option value="SUV">SUV</option>
                        <option value="Berline">Berline</option>
                        <option value="Coupé">Coupé</option>
                        <option value="Cabriolet">Cabriolet</option>
                        <option value="Break">Break</option>
                        <option value="Citadine">Citadine</option>
                        <option value="Utilitaire">Utilitaire</option>
                        <option value="Supercar">Supercar</option>
                      </select>
                    </Field>

                    <Field label="Couleur *" error={errors.color} show={showsError('color')}>
                      <input
                        type="text"
                        value={form.color}
                        onChange={(e) => update('color', e.target.value)}
                        onBlur={() => markTouched('color')}
                        placeholder="Ex: Bleu Teal"
                        className={controlClass('color')}
                      />
                    </Field>

                    <Field label="Prix négociable">
                      <label className="flex items-center gap-2 px-3 py-2 bg-slate-50 rounded-xl text-slate-900 font-bold cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={form.negotiable}
                          onChange={(e) => update('negotiable', e.target.checked)}
                          className="w-4 h-4 rounded text-slate-900 focus:ring-slate-900"
                        />
                        Le prix peut être discuté
                      </label>
                    </Field>
                  </div>

                  <h3 className="font-extrabold text-sm text-slate-900 pt-2">Caractéristiques techniques</h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-medium">
                    <Field label="Énergie / Carburant *">
                      <select
                        value={form.fuel}
                        onChange={(e) => update('fuel', e.target.value as FuelType)}
                        className={controlClass('fuel')}
                      >
                        <option value="Essence">Essence</option>
                        <option value="Diesel">Diesel</option>
                        <option value="Hybride">Hybride</option>
                        <option value="Électrique">Électrique</option>
                        <option value="GPL">GPL</option>
                        <option value="Ethanol">Ethanol</option>
                      </select>
                    </Field>

                    <Field label="Boîte de vitesse *">
                      <select
                        value={form.transmission}
                        onChange={(e) => update('transmission', e.target.value as TransmissionType)}
                        className={controlClass('transmission')}
                      >
                        <option value="Automatique">Automatique</option>
                        <option value="Manuelle">Manuelle</option>
                        <option value="Séquentielle">Séquentielle</option>
                      </select>
                    </Field>

                    <Field label="Puissance (ch) *" error={errors.powerHP} show={showsError('powerHP')}>
                      <input
                        type="number"
                        value={form.powerHP}
                        onChange={(e) => update('powerHP', e.target.value)}
                        onBlur={() => markTouched('powerHP')}
                        placeholder="Ex: 225"
                        className={controlClass('powerHP')}
                      />
                    </Field>

                    <Field label="Cylindrée" hint="Ex: 1.6L, 1598 cm³, moteur électrique.">
                      <input
                        type="text"
                        value={form.engineSize}
                        onChange={(e) => update('engineSize', e.target.value)}
                        placeholder="Ex: 1.6L Turbo"
                        className={controlClass('engineSize')}
                      />
                    </Field>

                    <Field label="Nombre de portes *" error={errors.doors} show={showsError('doors')}>
                      <input
                        type="number"
                        value={form.doors}
                        onChange={(e) => update('doors', e.target.value)}
                        onBlur={() => markTouched('doors')}
                        min={1}
                        max={9}
                        className={controlClass('doors')}
                      />
                    </Field>

                    <Field label="Nombre de places *" error={errors.seats} show={showsError('seats')}>
                      <input
                        type="number"
                        value={form.seats}
                        onChange={(e) => update('seats', e.target.value)}
                        onBlur={() => markTouched('seats')}
                        min={1}
                        max={9}
                        className={controlClass('seats')}
                      />
                    </Field>

                    <Field
                      label="Code VIN"
                      error={errors.vin}
                      show={showsError('vin')}
                      hint="Facultatif. Généré automatiquement si vide."
                    >
                      <input
                        type="text"
                        value={form.vin}
                        onChange={(e) => update('vin', e.target.value.toUpperCase())}
                        onBlur={() => markTouched('vin')}
                        placeholder="Ex: VF3MJEHZRNS123456"
                        className={`${controlClass('vin')} font-mono`}
                      />
                    </Field>

                    <Field label="Garantie (mois) *" error={errors.warrantyMonths} show={showsError('warrantyMonths')}>
                      <input
                        type="number"
                        value={form.warrantyMonths}
                        onChange={(e) => update('warrantyMonths', e.target.value)}
                        onBlur={() => markTouched('warrantyMonths')}
                        min={0}
                        max={60}
                        className={controlClass('warrantyMonths')}
                      />
                    </Field>

                    <Field
                      label="Contrôle technique"
                      error={errors.technicalInspectionDate}
                      show={showsError('technicalInspectionDate')}
                      hint="Date du dernier contrôle : JJ/MM/AAAA ou MM/AAAA."
                    >
                      <input
                        type="text"
                        value={form.technicalInspectionDate}
                        onChange={(e) => update('technicalInspectionDate', e.target.value)}
                        onBlur={() => markTouched('technicalInspectionDate')}
                        placeholder="Ex: 01/2026 ou 12/01/2026"
                        className={controlClass('technicalInspectionDate')}
                      />
                    </Field>

                    <Field
                      label="Mise en circulation"
                      error={errors.firstRegistrationDate}
                      show={showsError('firstRegistrationDate')}
                      hint="Première immatriculation : JJ/MM/AAAA ou MM/AAAA."
                    >
                      <input
                        type="text"
                        value={form.firstRegistrationDate}
                        onChange={(e) => update('firstRegistrationDate', e.target.value)}
                        onBlur={() => markTouched('firstRegistrationDate')}
                        placeholder="Ex: 03/2022 ou 15/03/2022"
                        className={controlClass('firstRegistrationDate')}
                      />
                    </Field>

                    <Field
                      label="Émissions de CO₂ (g/km)"
                      error={errors.co2Emissions}
                      show={showsError('co2Emissions')}
                    >
                      <input
                        type="number"
                        value={form.co2Emissions}
                        onChange={(e) => update('co2Emissions', e.target.value)}
                        onBlur={() => markTouched('co2Emissions')}
                        placeholder="Ex: 118"
                        className={controlClass('co2Emissions')}
                      />
                    </Field>

                    <Field label="Consommation" hint="Ex: 5.8 L/100km.">
                      <input
                        type="text"
                        value={form.fuelConsumption}
                        onChange={(e) => update('fuelConsumption', e.target.value)}
                        placeholder="Ex: 5.8 L/100km"
                        className={controlClass('fuelConsumption')}
                      />
                    </Field>

                    <Field
                      label="Propriétaires précédents"
                      error={errors.previousOwners}
                      show={showsError('previousOwners')}
                    >
                      <input
                        type="number"
                        value={form.previousOwners}
                        onChange={(e) => update('previousOwners', e.target.value)}
                        onBlur={() => markTouched('previousOwners')}
                        min={0}
                        max={20}
                        placeholder="Ex: 1"
                        className={controlClass('previousOwners')}
                      />
                    </Field>
                  </div>

                  <h3 className="font-extrabold text-sm text-slate-900 pt-2">Localisation</h3>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs font-medium">
                    <Field label="Ville *" error={errors.city} show={showsError('city')}>
                      <input
                        type="text"
                        value={form.city}
                        onChange={(e) => update('city', e.target.value)}
                        onBlur={() => markTouched('city')}
                        placeholder="Ex: Bordeaux"
                        className={controlClass('city')}
                      />
                    </Field>

                    <Field label="Région *" error={errors.region} show={showsError('region')}>
                      <input
                        type="text"
                        value={form.region}
                        onChange={(e) => update('region', e.target.value)}
                        onBlur={() => markTouched('region')}
                        placeholder="Ex: Nouvelle-Aquitaine"
                        className={controlClass('region')}
                      />
                    </Field>

                    <Field label="Code postal" error={errors.zipCode} show={showsError('zipCode')}>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={form.zipCode}
                        onChange={(e) => update('zipCode', e.target.value)}
                        onBlur={() => markTouched('zipCode')}
                        placeholder="Ex: 33000"
                        className={controlClass('zipCode')}
                      />
                    </Field>
                  </div>

                  <VehiclePriceEstimatorCard
                    mode="form"
                    make={form.brand}
                    model={form.model}
                    year={form.year === '' ? '' : Number(form.year)}
                    mileage={form.mileage === '' ? '' : Number(form.mileage)}
                    fuel={form.fuel}
                    transmission={form.transmission}
                    powerHP={form.powerHP === '' ? '' : Number(form.powerHP)}
                    category={form.category}
                    currentPrice={form.price === '' ? '' : Number(form.price)}
                    onApplyPrice={(recommended) => update('price', String(recommended))}
                  />
                </div>
              )}

              {/* Étape 2 : photos et vidéo */}
              {step === 2 && (
                <div className="space-y-4">
                  <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                    <Upload className="w-4 h-4 text-slate-400" />
                    Photos du véhicule (jusqu'à {MAX_PHOTOS} photos)
                  </h3>

                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-2">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        className="hidden"
                        onChange={(e) => {
                          void handleFiles(e.target.files);
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploading}
                        className="bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs px-4 py-2.5 rounded-xl transition disabled:opacity-60 flex items-center gap-2"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        {uploading ? 'Envoi en cours...' : 'Envoyer des photos'}
                      </button>
                      <span className="text-[11px] text-slate-500 font-medium self-center">
                        JPEG, PNG ou WebP. {images.length}/{MAX_PHOTOS} photo(s).
                      </span>
                    </div>

                    <div className="flex gap-2">
                      <input
                        type="url"
                        placeholder="Ou URL de l'image (https://...)"
                        value={newImageUrl}
                        onChange={(e) => {
                          setNewImageUrl(e.target.value);
                          setImageInputError('');
                        }}
                        className="flex-1 px-3 py-2 bg-slate-50 rounded-xl text-xs font-medium outline-none focus:ring-2 focus:ring-slate-900"
                      />
                      <button
                        type="button"
                        onClick={handleAddImageUrl}
                        className="bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs px-4 py-2 rounded-xl transition"
                      >
                        Ajouter
                      </button>
                    </div>

                    {imageInputError && (
                      <p className="text-[11px] text-rose-600 font-semibold mt-1">{imageInputError}</p>
                    )}

                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 pt-2">
                      {images.map((img, idx) => (
                        <div key={`${img}-${idx}`} className="relative aspect-video rounded-xl overflow-hidden group bg-slate-100">
                          <img src={img} alt={`Photo ${idx + 1}`} className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={() => setImages(images.filter((_, i) => i !== idx))}
                            className="absolute top-1 right-1 bg-rose-500 text-white p-1 rounded-full opacity-0 group-hover:opacity-100 transition"
                            aria-label="Retirer la photo"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <Field
                    label="Lien vidéo (YouTube / MP4) — facultatif"
                    error={errors.videoUrl}
                    show={showsError('videoUrl')}
                  >
                    <input
                      type="url"
                      placeholder="https://youtube.com/watch?v=..."
                      value={form.videoUrl}
                      onChange={(e) => update('videoUrl', e.target.value)}
                      onBlur={() => markTouched('videoUrl')}
                      className={controlClass('videoUrl')}
                    />
                  </Field>
                </div>
              )}

              {/* Étape 3 : description, équipements, documents, options */}
              {step === 3 && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-extrabold text-sm text-slate-900">Description commerciale *</h3>
                    <button
                      type="button"
                      onClick={handleGenerateAIPitch}
                      disabled={loadingAI}
                      className="text-slate-700 font-bold text-xs flex items-center gap-1.5 transition disabled:opacity-60"
                    >
                      <Wand2 className="w-3.5 h-3.5 text-slate-400" />
                      {loadingAI ? 'Génération en cours...' : 'Générer automatiquement'}
                    </button>
                  </div>

                  <textarea
                    rows={6}
                    value={form.description}
                    onChange={(e) => update('description', e.target.value)}
                    onBlur={() => markTouched('description')}
                    placeholder="Rédigez la description détaillée du véhicule (minimum 20 caractères)..."
                    className={`w-full p-3 bg-slate-50 ${
                      showsError('description') ? 'focus:ring-2 focus:ring-rose-500' : 'focus:ring-2 focus:ring-slate-900'
                    } rounded-2xl text-xs font-medium text-slate-900 outline-none transition-colors`}
                  />
                  {showsError('description') && errors.description && (
                    <p className="text-[11px] text-rose-600 font-semibold mt-1">{errors.description}</p>
                  )}

                  <div className="space-y-2">
                    <h3 className="font-extrabold text-sm text-slate-900">Équipements &amp; options</h3>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Ex: Caméra de recul"
                        value={newFeature}
                        onChange={(e) => setNewFeature(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addFeature();
                          }
                        }}
                        className="flex-1 px-3 py-2 bg-slate-50 rounded-xl text-xs font-medium outline-none focus:ring-2 focus:ring-slate-900"
                      />
                      <button
                        type="button"
                        onClick={addFeature}
                        className="bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs px-3 py-2 rounded-xl transition flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Ajouter
                      </button>
                    </div>
                    {features.length === 0 ? (
                      <p className="text-[11px] text-slate-500 font-medium">
                        Aucun équipement ajouté : la liste restera vide sur l'annonce.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {features.map((feature) => (
                          <div key={feature} className="flex items-center justify-between gap-2 bg-slate-50 rounded-xl px-3 py-2 text-xs font-medium text-slate-800">
                            <span>{feature}</span>
                            <button
                              type="button"
                              onClick={() => setFeatures(features.filter((item) => item !== feature))}
                              className="text-slate-400 hover:text-rose-600 transition"
                              aria-label={`Retirer ${feature}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                      <FileText className="w-4 h-4 text-slate-400" />
                      Documents du véhicule
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder="Titre (ex: Carte grise)"
                        value={newDocument.title}
                        onChange={(e) => setNewDocument((prev) => ({ ...prev, title: e.target.value }))}
                        className="px-3 py-2 bg-slate-50 rounded-xl text-xs font-medium outline-none focus:ring-2 focus:ring-slate-900"
                      />
                      <input
                        type="url"
                        placeholder="Lien (https://...) — facultatif"
                        value={newDocument.url}
                        onChange={(e) => setNewDocument((prev) => ({ ...prev, url: e.target.value }))}
                        className="px-3 py-2 bg-slate-50 rounded-xl text-xs font-medium outline-none focus:ring-2 focus:ring-slate-900"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={newDocument.verified}
                          onChange={(e) => setNewDocument((prev) => ({ ...prev, verified: e.target.checked }))}
                          className="w-4 h-4 rounded text-slate-900 focus:ring-slate-900"
                        />
                        Document vérifié
                      </label>
                      <button
                        type="button"
                        onClick={addDocument}
                        className="bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs px-3 py-2 rounded-xl transition flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Ajouter le document
                      </button>
                    </div>
                    {documents.length > 0 && (
                      <div className="space-y-2">
                        {documents.map((doc, index) => (
                          <div key={`${doc.title}-${index}`} className="flex items-center justify-between gap-2 bg-slate-50 rounded-xl px-3 py-2 text-xs font-medium text-slate-800">
                            <span>
                              {doc.title}
                              {doc.verified ? ' · vérifié' : ''}
                            </span>
                            <button
                              type="button"
                              onClick={() => setDocuments(documents.filter((_, i) => i !== index))}
                              className="text-slate-400 hover:text-rose-600 transition"
                              aria-label={`Retirer ${doc.title}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <h3 className="font-extrabold text-sm text-slate-900">Options de publication</h3>
                    <label className="flex items-center gap-2 bg-slate-50 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={form.isVerified}
                        onChange={(e) => update('isVerified', e.target.checked)}
                        className="w-4 h-4 rounded text-slate-900 focus:ring-slate-900"
                      />
                      Annonce vérifiée par GRAUTOMOBILE
                    </label>
                    <label className="flex items-center gap-2 bg-slate-50 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={form.isPremium}
                        onChange={(e) => update('isPremium', e.target.checked)}
                        className="w-4 h-4 rounded text-slate-900 focus:ring-slate-900"
                      />
                      Mise en avant premium
                    </label>
                  </div>
                </div>
              )}

              {/* Navigation */}
              <div className="pt-4 flex justify-between items-center gap-3">
                {step > 1 ? (
                  <button
                    type="button"
                    onClick={() => setStep((step - 1) as 1 | 2 | 3)}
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
                    disabled={submitting || uploading}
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
