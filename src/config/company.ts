/// <reference types="vite/client" />

/**
 * Identité légale et coordonnées bancaires de l'éditeur.
 *
 * AUCUNE valeur n'est codée en dur : tout provient de l'environnement Vite
 * (VITE_COMPANY_*). Tant que ces variables ne sont pas renseignées par
 * l'exploitant, l'application affiche explicitement « Non configuré » au lieu
 * d'inventer une raison sociale, un SIRET ou un IBAN.
 *
 * Les valeurs doivent être fournies au déploiement, jamais committées.
 */
export interface CompanyDetails {
  name: string;
  legalForm: string;
  address: string;
  email: string;
  phone: string;
  siret: string;
  vat: string;
  rcs: string;
  bankName: string;
  accountHolder: string;
  iban: string;
  bic: string;
}

const env = import.meta.env as unknown as Record<string, unknown>;

function envValue(key: string): string {
  const value = env ? env[key] : undefined;
  return typeof value === 'string' ? value.trim() : '';
}

export const COMPANY_DETAILS: CompanyDetails = {
  name: envValue('VITE_COMPANY_NAME'),
  legalForm: envValue('VITE_COMPANY_LEGAL_FORM'),
  address: envValue('VITE_COMPANY_ADDRESS'),
  email: envValue('VITE_COMPANY_EMAIL'),
  phone: envValue('VITE_COMPANY_PHONE'),
  siret: envValue('VITE_COMPANY_SIRET'),
  vat: envValue('VITE_COMPANY_VAT'),
  rcs: envValue('VITE_COMPANY_RCS'),
  bankName: envValue('VITE_COMPANY_BANK_NAME'),
  accountHolder: envValue('VITE_COMPANY_ACCOUNT_HOLDER'),
  iban: envValue('VITE_COMPANY_IBAN'),
  bic: envValue('VITE_COMPANY_BIC'),
};

/** L'identité légale minimale permet-elle d'émettre un document contractuel ? */
export function isCompanyConfigured(): boolean {
  return Boolean(COMPANY_DETAILS.name && COMPANY_DETAILS.siret && COMPANY_DETAILS.address);
}

/** Des coordonnées bancaires réelles ont-elles été fournies ? */
export function isBankConfigured(): boolean {
  return Boolean(COMPANY_DETAILS.accountHolder && COMPANY_DETAILS.iban);
}

/** Affiche une valeur ou un libellé honnête à la place d'une donnée inventée. */
export function companyLabel(value: string, fallback = 'Non configuré'): string {
  return value && value.trim() ? value : fallback;
}
