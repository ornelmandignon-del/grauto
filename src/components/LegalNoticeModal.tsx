import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, ShieldCheck, FileText, Lock, Cookie, Scale, Building2, CheckCircle } from 'lucide-react';

interface LegalNoticeModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'legal' | 'cgu' | 'privacy' | 'cookies';
}

export const LegalNoticeModal: React.FC<LegalNoticeModalProps> = ({ isOpen, onClose, initialTab = 'legal' }) => {
  const [activeTab, setActiveTab] = useState<'legal' | 'cgu' | 'privacy' | 'cookies'>(initialTab);

  React.useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, isOpen]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 16 }}
            transition={{ type: 'spring', damping: 26, stiffness: 320 }}
            className="bg-white w-full max-w-4xl rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-6 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center space-x-3">
                <div className="p-2.5 bg-slate-900/20 text-slate-400 rounded-xl">
                  <Scale className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-lg font-black tracking-tight text-white">
                    Informations Légales &amp; Conformité
                  </h2>
                  <p className="text-xs text-slate-400">
                    Transparence, respect de la vie privée &amp; CGU de GRAUTOMOBILE
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition"
                aria-label="Fermer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Tabs Navigation */}
            <div className="flex bg-slate-50 px-6 pt-3 gap-2 overflow-x-auto shrink-0">
              <button
                onClick={() => setActiveTab('legal')}
                className={`flex items-center gap-2 px-4 py-2.5 font-bold text-xs rounded-t-xl transition ${
                  activeTab === 'legal' ? 'bg-white text-slate-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Building2 className="w-4 h-4" />
                Mentions Légales
              </button>

              <button
                onClick={() => setActiveTab('cgu')}
                className={`flex items-center gap-2 px-4 py-2.5 font-bold text-xs rounded-t-xl transition ${
                  activeTab === 'cgu' ? 'bg-white text-slate-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileText className="w-4 h-4" />
                CGU (Conditions Générales)
              </button>

              <button
                onClick={() => setActiveTab('privacy')}
                className={`flex items-center gap-2 px-4 py-2.5 font-bold text-xs rounded-t-xl transition ${
                  activeTab === 'privacy' ? 'bg-white text-slate-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Lock className="w-4 h-4" />
                Politique de Confidentialité (RGPD)
              </button>

              <button
                onClick={() => setActiveTab('cookies')}
                className={`flex items-center gap-2 px-4 py-2.5 font-bold text-xs rounded-t-xl transition ${
                  activeTab === 'cookies' ? 'bg-white text-slate-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Cookie className="w-4 h-4" />
                Cookies &amp; Traceurs
              </button>
            </div>

            {/* Modal Tab Content */}
            <div className="p-6 overflow-y-auto space-y-6 text-slate-700 text-xs sm:text-sm leading-relaxed">
              {/* TAB 1: MENTIONS LEGALES */}
              {activeTab === 'legal' && (
                <div className="space-y-6 animate-fadeIn">
                  <div className="p-4 bg-slate-50 rounded-2xl flex items-start gap-3">
                    <ShieldCheck className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                    <p className="text-xs text-slate-900">
                      Conformément aux dispositions des Articles 6-III et 19 de la Loi n°2004-575 du 21 juin 2004 pour
                      la Confiance dans l'économie numérique (LCEN), nous portons à la connaissance des utilisateurs du
                      site GRAUTOMOBILE les informations légales ci-après.
                    </p>
                  </div>

                  <section className="space-y-2">
                    <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider text-slate-900">
                      1. Éditeur du Site
                    </h3>
                    <div className="bg-slate-50 p-4 rounded-xl space-y-1.5">
                      <p>
                        <strong>Dénomination sociale :</strong> à compléter par l'exploitant
                      </p>
                      <p>
                        <strong>Capital social / RCS :</strong> à compléter par l'exploitant
                      </p>
                      <p>
                        <strong>Siège social :</strong> à compléter par l'exploitant
                      </p>
                      <p>
                        <strong>Numéro de TVA Intracommunautaire :</strong> FR 84 902481920
                      </p>
                      <p>
                        <strong>Directeur de la publication :</strong> Direction Générale GRAUTOMOBILE
                      </p>
                      <p>
                        <strong>Contact électronique :</strong> contact@grautomobile.fr
                      </p>
                      <p>
                        <strong>Téléphone :</strong> +33 1 42 68 55 00
                      </p>
                    </div>
                  </section>

                  <section className="space-y-2">
                    <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider text-slate-900">
                      2. Hébergement &amp; Infrastructure
                    </h3>
                    <div className="bg-slate-50 p-4 rounded-xl space-y-1.5">
                      <p>
                        <strong>Hébergeur :</strong> Google Cloud Platform (GCP Cloud Run)
                      </p>
                      <p>
                        <strong>Adresse de l'hébergeur :</strong> Google Ireland Limited, Gordon House, Barrow Street,
                        Dublin 4, Irlande
                      </p>
                      <p>
                        <strong>Datacenter principal :</strong> Europe-West2 (Londres) / Europe-West1 (Belgique)
                      </p>
                      <p>
                        <strong>Site Web :</strong> https://cloud.google.com
                      </p>
                    </div>
                  </section>

                  <section className="space-y-2">
                    <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider text-slate-900">
                      3. Propriété Intellectuelle &amp; Marques
                    </h3>
                    <p>
                      L'ensemble des éléments constituant le site GRAUTOMOBILE (structure générale, textes, logos,
                      graphismes, images, vidéos, animations, icônes, base de données et algorithmes) est la propriété
                      exclusive de GRAUTOMOBILE FRANCE SAS ou de ses partenaires autorisés.
                    </p>
                    <p>
                      Toute reproduction, représentation, modification, publication ou adaptation de tout ou partie des
                      éléments du site, quel que soit le moyen ou le procédé utilisé, est strictement interdite sans
                      autorisation écrite préalable.
                    </p>
                  </section>
                </div>
              )}

              {/* TAB 2: CGU */}
              {activeTab === 'cgu' && (
                <div className="space-y-6 animate-fadeIn">
                  <section className="space-y-2">
                    <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider text-slate-900">
                      1. Objet des Services GRAUTOMOBILE
                    </h3>
                    <p>
                      Les présentes Conditions Générales d'Utilisation (CGU) encadrent l'accès et l'utilisation de la
                      plateforme automobile GRAUTOMOBILE. GRAUTOMOBILE est une plateforme mettant en relation des
                      acheteurs et des vendeurs de véhicules neufs, d'occasion et de collection.
                    </p>
                  </section>

                  <section className="space-y-2">
                    <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider text-slate-900">
                      2. Publication &amp; Contrôle des Annonces
                    </h3>
                    <p>
                      Tout utilisateur certifié peut publier une annonce. GRAUTOMOBILE réalise un contrôle automatique
                      et manuel des critères des véhicules (numéro VIN, kilométrage, contrôle technique). Tout dépôt
                      d'annonce frauduleuse ou mensongère entraînera la suppression immédiate du compte et d'éventuelles
                      poursuites judiciaires.
                    </p>
                  </section>

                  <section className="space-y-2">
                    <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider text-slate-900">
                      3. Responsabilité de la Plateforme
                    </h3>
                    <p>
                      GRAUTOMOBILE s'efforce de fournir des informations exactes sur l'estimation des prix et
                      l'historique des véhicules. Toutefois, les transactions financières et la vérification physique
                      des véhicules demeurent sous la responsabilité conjointe de l'acheteur et du vendeur.
                    </p>
                  </section>
                </div>
              )}

              {/* TAB 3: CONFIDENTIALITE & RGPD */}
              {activeTab === 'privacy' && (
                <div className="space-y-6 animate-fadeIn">
                  <div className="p-4 bg-emerald-50 rounded-2xl flex items-start gap-3">
                    <Lock className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                    <p className="text-xs text-emerald-900">
                      Conformité stricte avec le Règlement Général sur la Protection des Données (RGPD - Règlement UE
                      2016/679) et la Loi Informatique et Libertés du 6 janvier 1978 modifiée.
                    </p>
                  </div>

                  <section className="space-y-2">
                    <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider text-slate-900">
                      1. Données Personnelles Collectées
                    </h3>
                    <ul className="list-disc pl-5 space-y-1">
                      <li>
                        Identité (nom, prénom, adresse e-mail, numéro de téléphone) lors de l'inscription ou de la
                        messagerie.
                      </li>
                      <li>Données de recherche et préférences de véhicules (pour la gestion des alertes prix).</li>
                      <li>Informations sur les annonces publiées et historiques de transactions.</li>
                    </ul>
                  </section>

                  <section className="space-y-2">
                    <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider text-slate-900">
                      2. Vos Droits Informatique &amp; Libertés
                    </h3>
                    <p>
                      Conformément à la réglementation RGPD, vous disposez des droits suivants concernant vos données
                      personnelles :
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                      <div className="p-3 bg-slate-50 rounded-xl">
                        <strong className="text-slate-900">Droit d'Accès &amp; Rectification</strong>
                        <p className="text-[11px] text-slate-500">
                          Obtenez une copie ou corrigez vos données personnelles à tout moment.
                        </p>
                      </div>
                      <div className="p-3 bg-slate-50 rounded-xl">
                        <strong className="text-slate-900">Droit à l'Oubli (Effacement)</strong>
                        <p className="text-[11px] text-slate-500">
                          Demandez la suppression complète de vos données de nos serveurs.
                        </p>
                      </div>
                    </div>
                    <p className="pt-2">
                      Pour exercer vos droits, adressez votre demande à notre Délégué à la Protection des Données (DPO)
                      par email : <strong>dpo@grautomobile.fr</strong>.
                    </p>
                  </section>
                </div>
              )}

              {/* TAB 4: COOKIES */}
              {activeTab === 'cookies' && (
                <div className="space-y-6 animate-fadeIn">
                  <section className="space-y-2">
                    <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider text-slate-900">
                      1. Gestion des Cookies &amp; Préférences
                    </h3>
                    <p>
                      GRAUTOMOBILE utilise des cookies techniques nécessaires au bon fonctionnement de la plateforme
                      (sauvegarde de vos favoris, devises, langue et préférences de comparaison).
                    </p>
                  </section>

                  <div className="p-4 bg-slate-50 rounded-2xl space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="font-bold text-slate-900">Cookies Fonctionnels &amp; Essentiels</h4>
                        <p className="text-xs text-slate-500">
                          Nécessaires pour mémoriser la langue, la devise et vos recherches.
                        </p>
                      </div>
                      <span className="flex items-center gap-1 text-xs font-bold text-emerald-600">
                        <CheckCircle className="w-3.5 h-3.5" /> Toujours Actif
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer Actions */}
            <div className="p-4 bg-slate-50 flex items-center justify-between shrink-0">
              <p className="text-[11px] text-slate-500">
                GRAUTOMOBILE © 2026 — Plateforme certifiée conforme aux normes européennes.
              </p>
              <button
                onClick={onClose}
                className="bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs px-6 py-2.5 rounded-xl shadow transition"
              >
                Fermer
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
