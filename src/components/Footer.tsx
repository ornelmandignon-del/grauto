import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Lock,
  Headphones,
  Bot,
  Phone,
  Mail,
  Star,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { forgetPwaInstalled, isPwaInstalled, isPwaStandalone, subscribePwaInstall } from '../utils/pwa';

interface FooterProps {
  isAdmin?: boolean;
  onOpenCreateListing: () => void;
  onOpenFAQ?: () => void;
  onOpenLegalNotice?: (tab?: 'legal' | 'cgu' | 'privacy' | 'cookies') => void;
  onOpenFeedback?: () => void;
}

export const Footer: React.FC<FooterProps> = ({
  isAdmin = false,
  onOpenCreateListing,
  onOpenFAQ,
  onOpenLegalNotice,
  onOpenFeedback,
}) => {
  const [appInstalled, setAppInstalled] = useState(() => isPwaInstalled() && !isPwaStandalone());

  useEffect(() => {
    const refresh = () => setAppInstalled(isPwaInstalled() && !isPwaStandalone());
    refresh();
    return subscribePwaInstall(refresh);
  }, []);

  const showInstallAgain = () => {
    forgetPwaInstalled();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer className="bg-white text-slate-700 pt-16 pb-28 md:pb-8 transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-4 space-y-12">
        {/* Value Proposition Guarantees Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 p-6 bg-slate-50 rounded-3xl">
          <div className="flex items-center space-x-3.5 rtl:space-x-reverse">
            <ShieldCheck className="w-6 h-6 text-slate-900 shrink-0" />
            <div>
              <h4 className="font-bold text-slate-900 text-xs">Annonces Contrôlées &amp; Vérifiées</h4>
              <p className="text-[11px] text-slate-500">Contrôle technique &amp; historique VIN vérifiés</p>
            </div>
          </div>

          <div className="flex items-center space-x-3.5 rtl:space-x-reverse">
            <Lock className="w-6 h-6 text-slate-900 shrink-0" />
            <div>
              <h4 className="font-bold text-slate-900 text-xs">Chat en Direct Sécurisé</h4>
              <p className="text-[11px] text-slate-500">Échanges chiffrés avec les vendeurs certifiés</p>
            </div>
          </div>

          <div className="flex items-center space-x-3.5 rtl:space-x-reverse">
            <Bot className="w-6 h-6 text-slate-900 shrink-0" />
            <div>
              <h4 className="font-bold text-slate-900 text-xs">Aide à l'Achat AutoBot</h4>
              <p className="text-[11px] text-slate-500">Recommandations &amp; estimation de prix</p>
            </div>
          </div>

          <div className="flex items-center space-x-3.5 rtl:space-x-reverse">
            <Headphones className="w-6 h-6 text-slate-900 shrink-0" />
            <div>
              <h4 className="font-bold text-slate-900 text-xs">Service Client 7j/7</h4>
              <p className="text-[11px] text-slate-500">Assistance téléphonique &amp; accompagnement</p>
            </div>
          </div>
        </div>

        {/* Main Footer Links Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-8 text-xs">
          {/* Col 1: Brand Info */}
          <div className="lg:col-span-2 space-y-4">
            <div className="flex items-center space-x-2.5 rtl:space-x-reverse">
              <BrandLogo size="md" variant="dark" />
              <span translate="no" className="notranslate font-black text-xl text-slate-900 tracking-tight">
                GRAUTOMOBILE
              </span>
            </div>

            <p className="text-slate-600 leading-relaxed max-w-sm">
              La plateforme automobile professionnelle de référence pour la consultation, l'achat certifié et les
              alertes prix de véhicules neufs et d'occasion.
            </p>

            {isAdmin && (
              <div className="pt-2">
                <button
                  onClick={onOpenCreateListing}
                  className="bg-slate-900 hover:bg-slate-800 text-white font-bold px-5 py-2.5 rounded-xl shadow-xs transition text-xs flex items-center gap-2"
                  title="Accès réservé à l'administrateur de la plateforme"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Console Admin</span>
                </button>
              </div>
            )}
          </div>

          {/* Col 2: Navigation */}
          <div className="space-y-3">
            <h4 className="font-bold text-slate-900 text-sm">Acheter un véhicule</h4>
            <ul className="space-y-2 text-slate-600">
              <li>
                <a href="#" className="hover:text-slate-900 transition">
                  Véhicules d'occasion
                </a>
              </li>
              <li>
                <a href="#" className="hover:text-slate-900 transition">
                  Véhicules neufs &amp; 0km
                </a>
              </li>
              <li>
                <a href="#" className="hover:text-slate-900 transition">
                  Véhicules certifiés &amp; garantis
                </a>
              </li>
              <li>
                <a href="#" className="hover:text-slate-900 transition">
                  SUV &amp; Crossovers
                </a>
              </li>
              <li>
                <a href="#" className="hover:text-slate-900 transition">
                  Voitures Électriques &amp; Hybrides
                </a>
              </li>
            </ul>
          </div>

          {/* Col 3: Services & Financement */}
          <div className="space-y-3">
            <h4 className="font-bold text-slate-900 text-sm">Services &amp; Garanties</h4>
            <ul className="space-y-2 text-slate-600">
              {onOpenFAQ && (
                <li>
                  <button
                    type="button"
                    onClick={onOpenFAQ}
                    className="hover:text-slate-900 transition text-left"
                  >
                    FAQ — Questions fréquentes
                  </button>
                </li>
              )}
              <li>
                <a href="#" className="hover:text-slate-900 transition">
                  Financement en 4X sécurisé
                </a>
              </li>
              <li>
                <a href="#" className="hover:text-slate-900 transition">
                  Contrôle technique 110 points
                </a>
              </li>
              <li>
                <a href="#" className="hover:text-slate-900 transition">
                  Calculateur de mensualités
                </a>
              </li>
              <li>
                <a href="#" className="hover:text-slate-900 transition">
                  Garanties mécaniques 12/24 mois
                </a>
              </li>
              <li>
                <a href="#" className="hover:text-slate-900 transition">
                  Livraison rapide à domicile
                </a>
              </li>
            </ul>
          </div>

          {/* Col 4: Contact & Legal */}
          <div className="space-y-3">
            <h4 className="font-bold text-slate-900 text-sm">Contact &amp; Légal</h4>
            <ul className="space-y-2 text-slate-600">
              <li className="flex items-center gap-2">
                <Phone className="w-3.5 h-3.5 text-slate-900" /> +33 1 42 68 55 00
              </li>
              <li className="flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-slate-900" /> contact@grautomobile.fr
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegalNotice?.('legal')}
                  className="hover:text-slate-900 transition text-left"
                >
                  Mentions légales &amp; Éditeur
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegalNotice?.('cgu')}
                  className="hover:text-slate-900 transition text-left"
                >
                  Conditions Générales (CGU)
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegalNotice?.('privacy')}
                  className="hover:text-slate-900 transition text-left"
                >
                  Politique de confidentialité (RGPD)
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegalNotice?.('cookies')}
                  className="hover:text-slate-900 transition text-left"
                >
                  Gestion des cookies
                </button>
              </li>
              {onOpenFeedback && (
                <li className="pt-1">
                  <button
                    id="footer-open-feedback-btn"
                    type="button"
                    onClick={onOpenFeedback}
                    className="inline-flex items-center gap-1.5 text-amber-600 hover:text-amber-700 transition text-left font-medium"
                  >
                    <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                    <span>Donner mon avis sur le site</span>
                  </button>
                </li>
              )}
            </ul>
          </div>
        </div>

        {/* Bottom Copyright */}
        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between text-[11px] text-slate-500 gap-4">
          <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center">
            <span>© 2026 GRAUTOMOBILE Inc. Tous droits réservés.</span>
            <span>•</span>
            <button
              type="button"
              onClick={() => onOpenLegalNotice?.('legal')}
              className="hover:text-slate-800 underline transition"
            >
              Mentions Légales
            </button>
            {appInstalled && (
              <>
                <span>•</span>
                <button
                  type="button"
                  id="footer-show-install-card-btn"
                  onClick={showInstallAgain}
                  className="hover:text-slate-800 underline transition"
                >
                  Application désinstallée ? Réafficher la carte d'installation
                </button>
              </>
            )}
          </p>
          <p className="flex items-center gap-1">
            Développé avec précision &amp; passion pour l'excellence automobile.
          </p>
        </div>
      </div>
    </footer>
  );
};
