import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Calculator } from 'lucide-react';
import { Currency } from '../types';
import { formatPrice, calculateMonthlyPayment } from '../utils/formatters';

export interface LoanCalculatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  currency: Currency;
}

interface LoanCalculatorModalPropsInternal {
  isOpen: boolean;
  onClose: () => void;
  currency: Currency;
}

export function LoanCalculatorModal({ isOpen, onClose, currency }: LoanCalculatorModalPropsInternal) {
  const [vehiclePrice, setVehiclePrice] = useState(35000);
  const [downPayment, setDownPayment] = useState(7000);
  const [months, setMonths] = useState(48);
  const [interestRate, setInterestRate] = useState(4.5);

  const monthlyPayment = calculateMonthlyPayment(vehiclePrice, downPayment, interestRate, months);
  const totalLoanCost = monthlyPayment * months;
  const totalInterestPaid = Math.max(0, totalLoanCost - (vehiclePrice - downPayment));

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
            initial={{ opacity: 0, scale: 0.95, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 16 }}
            transition={{ type: 'spring', damping: 26, stiffness: 320 }}
            className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calculator className="w-5 h-5 text-slate-400" />
                <h2 className="text-lg font-extrabold text-slate-900">Calculateur de Crédit & Financement Auto</h2>
              </div>
              <button onClick={onClose} className="p-2 text-slate-500 hover:text-slate-800 rounded-xl">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-6">
              {/* 4X Sans Frais Alternative Banner */}
              <div className="bg-emerald-500/10 p-4 rounded-2xl flex items-center justify-between gap-3 text-xs">
                <div className="space-y-0.5">
                  <span className="text-emerald-600 text-[9px] font-black uppercase">Option 0% Intérêt</span>
                  <h4 className="font-extrabold text-slate-900">Paiement en 4 Fois Sans Frais par Virement</h4>
                  <p className="text-[11px] text-slate-600">
                    Réglez en 4 mensualités égales de {formatPrice(Math.round(vehiclePrice / 4), currency)} (1ère
                    tranche à la commande, puis 3 échéances mensuelles).
                  </p>
                </div>
                <span className="text-emerald-600 font-black text-sm shrink-0">0 € Intérêt</span>
              </div>

              <div className="space-y-4 text-xs font-bold text-slate-700">
                <div>
                  <div className="flex justify-between mb-1">
                    <span>Prix du véhicule (€)</span>
                    <span className="font-extrabold">{formatPrice(vehiclePrice, currency)}</span>
                  </div>
                  <input
                    type="range"
                    min="5000"
                    max="200000"
                    step="2500"
                    value={vehiclePrice}
                    onChange={(e) => setVehiclePrice(Number(e.target.value))}
                    className="w-full accent-slate-900"
                  />
                </div>

                <div>
                  <div className="flex justify-between mb-1">
                    <span>Apport personnel (€)</span>
                    <span className="font-extrabold">{formatPrice(downPayment, currency)}</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max={vehiclePrice}
                    step="1000"
                    value={downPayment}
                    onChange={(e) => setDownPayment(Number(e.target.value))}
                    className="w-full accent-slate-900"
                  />
                </div>

                <div>
                  <div className="flex justify-between mb-1">
                    <span>Durée du crédit</span>
                    <span className="font-extrabold">
                      {months} mois ({months / 12} ans)
                    </span>
                  </div>
                  <input
                    type="range"
                    min="12"
                    max="84"
                    step="12"
                    value={months}
                    onChange={(e) => setMonths(Number(e.target.value))}
                    className="w-full accent-slate-900"
                  />
                </div>

                <div>
                  <div className="flex justify-between mb-1">
                    <span>Taux TAEG annuel (%)</span>
                    <span className="font-extrabold">{interestRate} %</span>
                  </div>
                  <input
                    type="range"
                    min="1.9"
                    max="9.9"
                    step="0.1"
                    value={interestRate}
                    onChange={(e) => setInterestRate(Number(e.target.value))}
                    className="w-full accent-slate-900"
                  />
                </div>
              </div>

              {/* Results Summary Box */}
              <div className="bg-slate-900 text-white p-6 rounded-2xl grid grid-cols-1 sm:grid-cols-3 gap-4 text-center shadow-xl">
                <div>
                  <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
                    Mensualité
                  </span>
                  <span className="text-2xl font-black text-slate-400">
                    {formatPrice(Math.round(monthlyPayment), currency)} /m
                  </span>
                </div>

                <div>
                  <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
                    Total des intérêts
                  </span>
                  <span className="text-xl font-bold text-amber-400">
                    {formatPrice(Math.round(totalInterestPaid), currency)}
                  </span>
                </div>

                <div>
                  <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
                    Coût total du crédit
                  </span>
                  <span className="text-xl font-bold text-slate-200">
                    {formatPrice(Math.round(totalLoanCost), currency)}
                  </span>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
