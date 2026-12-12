import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../invoice-calculator';

describe('Bill-level discount proportional GST reduction', () => {
  it('proportionally reduces taxable value and CGST/SGST when a percentage bill discount is applied', () => {
    const res = calculateInvoice({
      items: [
        {
          id: '1',
          name: 'Test Item',
          unit: 'pcs',
          quantity: 1,
          unitPrice: 100,
          unitPricePaise: 10000,
          pricingType: 'exclusive',
          discountType: 'percentage',
          discountValue: 0,
          gstRate: 18,
        },
      ],
      gstEnabled: true,
      isInterState: false,
      billDiscountType: 'percentage',
      billDiscountValue: 10,
      deliveryChargeRupees: 0,
      packagingChargeRupees: 0,
      serviceChargeRupees: 0,
      autoRoundOff: false,
    });

    // Gross 100 + 18% GST = 118.00 (11800 paise). 10% bill discount = 1180 paise -> post-discount total 10620 paise.
    expect(res.billDiscountPaise).toBe(1180);
    expect(res.grandTotalPaise).toBe(10620);
    // Taxable + Tax must equal grandTotalPaise (10620): 9000 + 1620 = 10620
    expect(res.taxableTotalPaise).toBe(9000);
    expect(res.cgstTotalPaise).toBe(810);
    expect(res.sgstTotalPaise).toBe(810);
    expect(res.taxTotalPaise).toBe(1620);
    expect(res.taxSummary[0].taxablePaise).toBe(9000);
    expect(res.taxSummary[0].totalTaxPaise).toBe(1620);
  });

  it('distributes fixed bill discount across multiple GST slabs without losing a paisa', () => {
    const res = calculateInvoice({
      items: [
        {
          id: '1',
          name: 'Rice 5%',
          unit: 'kg',
          quantity: 1,
          unitPrice: 105,
          unitPricePaise: 10500,
          pricingType: 'inclusive',
          discountType: 'percentage',
          discountValue: 0,
          gstRate: 5,
        },
        {
          id: '2',
          name: 'Soap 18%',
          unit: 'pcs',
          quantity: 1,
          unitPrice: 118,
          unitPricePaise: 11800,
          pricingType: 'inclusive',
          discountType: 'percentage',
          discountValue: 0,
          gstRate: 18,
        },
      ],
      gstEnabled: true,
      isInterState: false,
      billDiscountType: 'fixed',
      billDiscountValue: 23,
      deliveryChargeRupees: 0,
      packagingChargeRupees: 0,
      serviceChargeRupees: 0,
      autoRoundOff: false,
    });

    // 10500 + 11800 = 22300; minus 2300 = 20000 paise
    expect(res.grandTotalPaise).toBe(20000);
    expect(res.taxableTotalPaise + res.taxTotalPaise).toBe(20000);
  });
});
