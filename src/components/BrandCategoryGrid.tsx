import { Car, Zap, Compass, Truck, Wind, Sun, Flame } from 'lucide-react';

/** Icône Lucide associée au nom d'une catégorie de véhicule. */
export const getCategoryLucideIcon = (name: string) => {
  const lower = (name || '').toLowerCase();
  if (lower.includes('coupé') || lower.includes('coupe')) return Wind;
  if (lower.includes('suv') || lower.includes('4x4')) return Compass;
  if (lower.includes('berline') || lower.includes('sedan')) return Car;
  if (lower.includes('break') || lower.includes('wagon')) return Car;
  if (lower.includes('citadine') || lower.includes('compact')) return Zap;
  if (lower.includes('cabriolet') || lower.includes('convertible')) return Sun;
  if (lower.includes('supercar') || lower.includes('sport')) return Flame;
  if (lower.includes('utilitaire') || lower.includes('van')) return Truck;
  return Car;
};
