import { COMPANY_DETAILS } from '../config/company';
import {
  fetchBankDetailsFromServer,
  saveBankDetailsToServer,
  fetch4xOrdersFromServer,
  create4xOrderOnServer,
  patch4xOrderOnServer,
} from '../services/clientState';

export interface BankDetails {
  accountHolder: string;
  iban: string;
  bic: string;
  bankName: string;
  bankAddress?: string;
  instructions?: string;
}

export interface TrancheDetail {
  number: number;
  percentageLabel: string;
  percentageValue: number;
  amountEUR: number;
  dueDate: string;
  isMandatoryDeposit: boolean;
  status: 'pending' | 'paid';
  description: string;
}

export interface InstallmentSchedule {
  totalEUR: number;
  deposit30PercentEUR: number;
  remaining70PercentEUR: number;
  monthlyTrancheEUR: number;
  tranches: TrancheDetail[];
}

export interface Order4x {
  id: string;
  referenceCode: string;
  vehicleId: string;
  vehicleTitle: string;
  vehicleImage: string;
  totalPriceEUR: number;
  depositAmountEUR: number;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  buyerAddress: string;
  status: 'pending_deposit' | 'deposit_validated' | 'completed' | 'cancelled';
  createdAt: string;
  bankDetails: BankDetails;
  tranches: TrancheDetail[];

  // Document uploads (simulated file names/URLs)
  identityCardUrl?: string;
  proofOfAddressUrl?: string;
  ribUrl?: string;
  proofOfIncomeUrl?: string;

  // Admin processing states
  isDocumentsValidated?: boolean;
  isContractGenerated?: boolean;
  isContractSent?: boolean;
  contractPdfUrl?: string;
}

/**
 * Aucune coordonnée bancaire n'est codée en dur dans l'application.
 * Elles proviennent uniquement de la configuration d'environnement saisie
 * par l'exploitant (VITE_COMPANY_*) et restent vides par défaut.
 */
export const EMPTY_BANK_DETAILS: BankDetails = {
  accountHolder: COMPANY_DETAILS.accountHolder,
  iban: COMPANY_DETAILS.iban,
  bic: COMPANY_DETAILS.bic,
  bankName: COMPANY_DETAILS.bankName,
  bankAddress: '',
  instructions: '',
};

/** Des coordonnées bancaires exploitables ont-elles été configurées ? */
export function hasBankDetails(details: BankDetails | null | undefined): boolean {
  return Boolean(details && details.accountHolder && details.iban);
}

const BANK_DETAILS_KEY = 'grautomobile_admin_bank_details_v1';
const ORDERS_4X_KEY = 'grautomobile_orders_4x_v1';

export function getAdminBankDetails(): BankDetails {
  try {
    const stored = localStorage.getItem(BANK_DETAILS_KEY);
    if (stored) {
      return JSON.parse(stored);
    }
  } catch (err) {
    console.error('Error reading bank details:', err);
  }
  return EMPTY_BANK_DETAILS;
}

export function saveAdminBankDetails(details: BankDetails): void {
  try {
    localStorage.setItem(BANK_DETAILS_KEY, JSON.stringify(details));
  } catch (err) {
    console.error('Error saving bank details:', err);
  }
  void saveBankDetailsToServer(details).catch(() => {});
}

/** Charge les coordonnées bancaires depuis le serveur et met à jour le cache local. */
export async function loadAdminBankDetailsFromServer(): Promise<BankDetails | null> {
  const remote = await fetchBankDetailsFromServer();
  if (!remote) return null;
  const details: BankDetails = { ...EMPTY_BANK_DETAILS, ...remote };
  try {
    localStorage.setItem(BANK_DETAILS_KEY, JSON.stringify(details));
  } catch {}
  return details;
}

export function calculate4xSchedule(totalPriceEUR: number): InstallmentSchedule {
  const price = Math.max(0, Math.round(totalPriceEUR));

  // Formule de base des paiements en 4x : 4 mensualités de 25% chacune (pas d'acompte de 30%)
  const trancheAmount = Math.round(price / 4);
  const tranche4 = price - trancheAmount * 3; // Pour compenser les arrondis de division

  const today = new Date();

  const formatDate = (date: Date): string => {
    return date.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
  };

  const addMonths = (baseDate: Date, monthsToAdd: number): Date => {
    const d = new Date(baseDate);
    d.setMonth(d.getMonth() + monthsToAdd);
    return d;
  };

  const tranches: TrancheDetail[] = [
    {
      number: 1,
      percentageLabel: '25%',
      percentageValue: 25,
      amountEUR: trancheAmount,
      dueDate: 'Immédiat (À la commande)',
      isMandatoryDeposit: true,
      status: 'pending',
      description: '1ère mensualité de 25% par virement bancaire pour valider la réservation.',
    },
    {
      number: 2,
      percentageLabel: '25%',
      percentageValue: 25,
      amountEUR: trancheAmount,
      dueDate: formatDate(addMonths(today, 1)),
      isMandatoryDeposit: false,
      status: 'pending',
      description: 'Seconde échéance mensuelle à 30 jours (0% de frais).',
    },
    {
      number: 3,
      percentageLabel: '25%',
      percentageValue: 25,
      amountEUR: trancheAmount,
      dueDate: formatDate(addMonths(today, 2)),
      isMandatoryDeposit: false,
      status: 'pending',
      description: 'Troisième échéance mensuelle à 60 jours (0% de frais).',
    },
    {
      number: 4,
      percentageLabel: '25%',
      percentageValue: 25,
      amountEUR: tranche4,
      dueDate: formatDate(addMonths(today, 3)),
      isMandatoryDeposit: false,
      status: 'pending',
      description: 'Dernière échéance mensuelle à 90 jours (0% de frais).',
    },
  ];

  return {
    totalEUR: price,
    deposit30PercentEUR: trancheAmount, // Conservé pour la compatibilité des types, correspond désormais à 25% (Tranche 1)
    remaining70PercentEUR: price - trancheAmount, // Reste des 3 mensualités (75%)
    monthlyTrancheEUR: trancheAmount,
    tranches,
  };
}

export function getAll4xOrders(): Order4x[] {
  try {
    const stored = localStorage.getItem(ORDERS_4X_KEY);
    if (stored) {
      return JSON.parse(stored);
    }
  } catch (err) {
    console.error('Error reading 4x orders:', err);
  }
  return [];
}

export function save4xOrder(order: Order4x): void {
  try {
    const orders = getAll4xOrders();
    orders.unshift(order);
    localStorage.setItem(ORDERS_4X_KEY, JSON.stringify(orders));
  } catch (err) {
    console.error('Error saving 4x order:', err);
  }
  void create4xOrderOnServer(order).catch(() => {});
}

/** Charge les commandes 4x depuis le serveur (admin) et met à jour le cache local. */
export async function load4xOrdersFromServer(): Promise<Order4x[] | null> {
  const remote = await fetch4xOrdersFromServer();
  if (!remote) return null;
  try {
    localStorage.setItem(ORDERS_4X_KEY, JSON.stringify(remote));
  } catch {}
  return remote;
}

export function update4xOrderStatus(orderId: string, newStatus: Order4x['status']): void {
  try {
    const orders = getAll4xOrders();
    let changedTranches: TrancheDetail[] | undefined;
    const updated = orders.map((o) => {
      if (o.id === orderId) {
        // If status changes to deposit_validated, mark 1st tranche as paid
        const tranches = [...o.tranches];
        if (newStatus === 'deposit_validated' || newStatus === 'completed') {
          if (tranches[0]) tranches[0].status = 'paid';
        }
        if (newStatus === 'completed') {
          tranches.forEach((t) => (t.status = 'paid'));
        }
        changedTranches = tranches;
        return { ...o, status: newStatus, tranches };
      }
      return o;
    });
    localStorage.setItem(ORDERS_4X_KEY, JSON.stringify(updated));
    if (changedTranches) {
      void patch4xOrderOnServer(orderId, { status: newStatus, tranches: changedTranches }).catch(() => {});
    }
  } catch (err) {
    console.error('Error updating 4x order status:', err);
  }
}

export function update4xOrderFields(orderId: string, fields: Partial<Order4x>): void {
  try {
    const orders = getAll4xOrders();
    const updated = orders.map((o) => {
      if (o.id === orderId) {
        return { ...o, ...fields };
      }
      return o;
    });
    localStorage.setItem(ORDERS_4X_KEY, JSON.stringify(updated));
    void patch4xOrderOnServer(orderId, fields).catch(() => {});
  } catch (err) {
    console.error('Error updating 4x order fields:', err);
  }
}
