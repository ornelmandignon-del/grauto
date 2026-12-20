import React from 'react';
import { Loader2 } from 'lucide-react';

type ModalActionVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'amber';

interface ModalAction {
  key?: string;
  label: string;
  onClick?: () => void;
  type?: 'button' | 'submit';
  variant?: ModalActionVariant;
  icon?: React.ReactNode;
  disabled?: boolean;
  loading?: boolean;
}

/**
 * Décide si les boutons d'une modale doivent passer sur une ligne chacun.
 * Un texte court peut partager la ligne ; un texte long prend toute la largeur
 * pour rester lisible et éviter les mots coupés.
 */
function shouldStackModalActions(labels: string[]): boolean {
  const clean = labels.map((label) => label.trim()).filter(Boolean);
  if (clean.length < 2) return false;
  const longest = Math.max(...clean.map((label) => label.length));
  const total = clean.reduce((sum, label) => sum + label.length, 0);
  return longest > 18 || total > 28;
}

const variantClasses: Record<ModalActionVariant, string> = {
  primary: 'bg-slate-900 text-white hover:bg-slate-800 shadow-xs',
  secondary: 'bg-slate-100 text-slate-800 hover:bg-slate-200',
  ghost: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
  danger: 'bg-rose-600 text-white hover:bg-rose-700 shadow-xs shadow-rose-600/20',
  amber: 'bg-amber-500 text-white hover:bg-amber-600 shadow-xs shadow-amber-500/20',
};

interface ModalActionsProps {
  actions: ModalAction[];
  className?: string;
}

export const ModalActions: React.FC<ModalActionsProps> = ({ actions, className = '' }) => {
  const shouldStack = shouldStackModalActions(actions.map((action) => action.label));

  return (
    <div
      className={`flex flex-wrap gap-2.5 ${
        shouldStack ? 'flex-col items-stretch' : 'flex-row items-stretch justify-end'
      } ${className}`}
    >
      {actions.map((action, index) => {
        const variant = action.variant ?? 'secondary';
        const isDisabled = action.disabled || action.loading;
        return (
          <button
            key={action.key ?? `${action.label}-${index}`}
            type={action.type ?? 'button'}
            onClick={action.onClick}
            disabled={isDisabled}
            className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${
              variantClasses[variant]
            } ${shouldStack ? 'w-full text-center leading-snug' : 'min-w-0 flex-1 basis-auto whitespace-nowrap'}`}
          >
            {action.loading ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
            ) : action.icon ? (
              <span className="shrink-0">{action.icon}</span>
            ) : null}
            <span>{action.label}</span>
          </button>
        );
      })}
    </div>
  );
};
