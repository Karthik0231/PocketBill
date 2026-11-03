import { describe, it, expect } from 'vitest';
import {
  calculateQuantityFromRupees,
  calculateRupeesFromQuantity,
  formatFriendlyQuantity,
} from '../price-to-qty';

describe('Price-to-Quantity Calculation Engine', () => {
  it('correctly calculates quantity when customer asks for ₹50 worth of ₹40/kg sugar', () => {
    // 50 / 40 = 1.25 kg
    const res = calculateQuantityFromRupees(50, 40, 3);
    expect(res.quantity).toBe(1.25);
    expect(res.exactAmountRupees).toBe(50);
  });

  it('correctly calculates quantity when customer asks for ₹20 worth of ₹80/kg tomatoes', () => {
    // 20 / 80 = 0.25 kg (250 grams)
    const res = calculateQuantityFromRupees(20, 80, 3);
    expect(res.quantity).toBe(0.25);
    expect(res.exactAmountRupees).toBe(20);
    expect(formatFriendlyQuantity(res.quantity, 'kg')).toBe('250 gm');
  });

  it('handles irregular divisions with precise decimal rounding', () => {
    // ₹100 of ₹33/kg rice
    const res = calculateQuantityFromRupees(100, 33, 3);
    expect(res.quantity).toBe(3.03);
    expect(res.exactAmountRupees).toBe(99.99);
  });

  it('handles inverse quantity to rupees calculation', () => {
    const rupees = calculateRupeesFromQuantity(2.5, 120);
    expect(rupees).toBe(300);
  });

  it('safely handles zero or negative inputs', () => {
    const res = calculateQuantityFromRupees(0, 50);
    expect(res.quantity).toBe(0);
    expect(res.exactAmountRupees).toBe(0);

    const res2 = calculateQuantityFromRupees(100, 0);
    expect(res2.quantity).toBe(0);
  });
});

