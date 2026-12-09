import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, QrCode, Smartphone, ExternalLink, Download } from 'lucide-react';
import { Vehicle } from '../types';
import { buildVehicleDeepLink } from '../utils/vehicleDeepLink';

interface QRCodeModalProps {
  vehicle: Vehicle | null;
  onClose: () => void;
}

export const QRCodeModal: React.FC<QRCodeModalProps> = ({ vehicle, onClose }) => {
  // QR code pointant vers le lien profond de l'annonce (#/vehicule/:id)
  const shareUrl = vehicle ? buildVehicleDeepLink(vehicle.id) : '';
  const qrUrl = shareUrl ? `https://quickchart.io/qr?text=${encodeURIComponent(shareUrl)}&size=200` : '';

  return (
    <AnimatePresence>
      {vehicle && (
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
            className="bg-white rounded-3xl shadow-2xl w-full max-w-sm p-6 text-center space-y-4 relative my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <button onClick={onClose} className="absolute top-4 right-4 p-1.5 text-slate-500 hover:text-slate-800">
              <X className="w-5 h-5" />
            </button>

            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-900 flex items-center justify-center mx-auto">
              <QrCode className="w-6 h-6" />
            </div>

            <div>
              <h3 className="font-extrabold text-base text-slate-900">Scannez pour ouvrir sur votre mobile</h3>
              <p className="text-xs text-slate-500 mt-1">{vehicle.title}</p>
            </div>

            <div className="p-4 bg-white rounded-2xl inline-block shadow-inner">
              <img src={qrUrl} alt="QR Code" className="w-48 h-48 mx-auto" />
            </div>
            <p className="text-[11px] text-slate-400 flex items-center justify-center gap-1">
              <Smartphone className="w-3.5 h-3.5" />
              Pointez l'appareil photo de votre smartphone
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
