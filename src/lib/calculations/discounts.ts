import { toPaise } from './money';

export interface DiscountInput {
  type: 'percentage' | 'fixed';
  value: number; // percentage (e.g. 10) or rupees (e.g. 50)
  grossPaise: number;
}

/**
 * Calculates discount amount in paise.
 * Guaranteed never to exceed grossPaise and never to be negative.
 */
export function calculateDiscountPaise(input: DiscountInput): number {
  const { type, value, grossPaise } = input;
  if (!value || value <= 0 || grossPaise <= 0) return 0;

  let discountPaise = 0;
  if (type === 'percentage') {
    const validPercent = Math.min(100, Math.max(0, value));
    discountPaise = Math.round((grossPaise * validPercent) / 100);
  } else {
    // Fixed amount discount in Rupees converted to Paise
    discountPaise = toPaise(value);
  }

  // Cap at gross
  return Math.min(grossPaise, Math.max(0, discountPaise));
}

