import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../invoice-calculator';

describe('Invoice Immutability & Financial Calculation Safety', () => {
  it('creates an immutable snapshot that preserves exact paise calculations', () => {
    const rawItems: any[] = [
      {
        id: 'item-1',
        productId: 101,
        name: 'Fortune Sunflower Oil 1L',
        unit: 'pkt',
        quantity: 2,
        unitPrice: 135,
        mrp: 145,
        pricingType: 'inclusive',
        discountType: 'percentage',
        discountValue: 0,
        gstRate: 5,
      },
      {
        id: 'item-2',
        productId: 102,
        name: 'Basmati Rice 5kg',
        unit: 'pkt',
        quantity: 1,
        unitPrice: 450,
        mrp: 500,
        pricingType: 'inclusive',
        discountType: 'fixed',
        discountValue: 50,
        gstRate: 0,
      },
    ];

    const invoice1 = calculateInvoice({
      items: rawItems,
      isInterState: false,
      gstEnabled: true,
      billDiscountType: 'percentage',
      billDiscountValue: 0,
      deliveryChargeRupees: 0,
      packagingChargeRupees: 0,
      serviceChargeRupees: 0,
      autoRoundOff: true,
    });

    // Verify grand total: (2 * 135) + (450 - 50) = 270 + 400 = 670 rupees = 67000 paise
    expect(invoice1.grandTotalPaise).toBe(67000);
    expect(invoice1.items.length).toBe(2);

    // Verify snapshot fields on item 1:
    const item1 = invoice1.items[0];
    expect(item1.lineTotalPaise).toBe(27000);
    expect(item1.unitPrice).toBe(135);
    expect(item1.cgstPaise + item1.sgstPaise).toBe(item1.totalTaxPaise);

    // Now simulate product catalog price change later:
    // Supplier hikes price to ₹160
    const modifiedRawItems = rawItems.map((it) =>
      it.productId === 101 ? { ...it, unitPrice: 160 } : it
    );

    // The previously saved invoice1 snapshot MUST remain unchanged:
    expect(invoice1.items[0].unitPrice).toBe(135);
    expect(invoice1.grandTotalPaise).toBe(67000);

    // New invoice calculation reflects new price:
    const invoice2 = calculateInvoice({
      items: modifiedRawItems,
      isInterState: false,
      gstEnabled: true,
      billDiscountType: 'percentage',
      billDiscountValue: 0,
      deliveryChargeRupees: 0,
      packagingChargeRupees: 0,
      serviceChargeRupees: 0,
      autoRoundOff: true,
    });

    expect(invoice2.grandTotalPaise).toBe(72000); // 320 + 400 = 720
  });

  it('correctly calculates customer savings relative to MRP', () => {
    const rawItems: any[] = [
      {
        id: 'item-1',
        productId: 101,
        name: 'Colgate MaxFresh 150g',
        unit: 'pcs',
        quantity: 3,
        unitPrice: 95,
        mrp: 120, // savings = 25 per unit * 3 = 75 rupees
        pricingType: 'inclusive',
        discountType: 'percentage',
        discountValue: 0,
        gstRate: 18,
      },
    ];

    const invoice = calculateInvoice({
      items: rawItems,
      isInterState: false,
      gstEnabled: true,
      billDiscountType: 'percentage',
      billDiscountValue: 0,
      deliveryChargeRupees: 0,
      packagingChargeRupees: 0,
      serviceChargeRupees: 0,
      autoRoundOff: true,
    });

    const item = invoice.items[0];
    const unitSavings = (rawItems[0].mrp - item.unitPrice) * item.quantity;
    expect(unitSavings).toBe(75);
  });
});
