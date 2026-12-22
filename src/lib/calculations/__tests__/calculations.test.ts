import { describe, it, expect } from 'vitest';
import { toPaise, toRupees, calculateRoundOff, formatCurrency } from '../money';
import { calculateGst } from '../gst';
import { calculateInvoice } from '../invoice-calculator';
import { calculatePayments } from '../payments';

describe('Financial Calculation Engine (Mandatory Test Cases)', () => {
  it('CASE 1: Basic GST-exclusive billing', () => {
    // Product: ₹1,000, Quantity: 2, GST: 18%
    // Taxable: ₹2,000, GST: ₹360, Total: ₹2,360
    const result = calculateInvoice({
      items: [
        {
          id: '1',
          name: 'Item 1',
          unit: 'pcs',
          quantity: 2,
          unitPrice: 1000,
          pricingType: 'exclusive',
          discountType: 'percentage',
          discountValue: 0,
          gstRate: 18,
        },
      ],
      isInterState: false,
      gstEnabled: true,
      billDiscountType: 'percentage',
      billDiscountValue: 0,
      deliveryChargeRupees: 0,
      packagingChargeRupees: 0,
      serviceChargeRupees: 0,
      autoRoundOff: false,
    });

    expect(toRupees(result.taxableTotalPaise)).toBe(2000);
    expect(toRupees(result.taxTotalPaise)).toBe(360);
    expect(toRupees(result.grandTotalPaise)).toBe(2360);
  });

  it('CASE 2: Intra-state GST', () => {
    // Taxable: ₹1,000, GST: 18%
    // CGST: ₹90, SGST: ₹90, Total: ₹1,180
    const result = calculateGst({
      netAmountPaise: toPaise(1000),
      gstRate: 18,
      pricingType: 'exclusive',
      isInterState: false,
      gstEnabled: true,
    });

    expect(toRupees(result.taxablePaise)).toBe(1000);
    expect(toRupees(result.cgstPaise)).toBe(90);
    expect(toRupees(result.sgstPaise)).toBe(90);
    expect(toRupees(result.igstPaise)).toBe(0);
    expect(toRupees(result.totalTaxPaise)).toBe(180);
    expect(toRupees(result.finalLineTotalPaise)).toBe(1180);
  });

  it('CASE 3: Inter-state GST', () => {
    // Taxable: ₹1,000, GST: 18%
    // IGST: ₹180, Total: ₹1,180
    const result = calculateGst({
      netAmountPaise: toPaise(1000),
      gstRate: 18,
      pricingType: 'exclusive',
      isInterState: true,
      gstEnabled: true,
    });

    expect(toRupees(result.taxablePaise)).toBe(1000);
    expect(toRupees(result.cgstPaise)).toBe(0);
    expect(toRupees(result.sgstPaise)).toBe(0);
    expect(toRupees(result.igstPaise)).toBe(180);
    expect(toRupees(result.totalTaxPaise)).toBe(180);
    expect(toRupees(result.finalLineTotalPaise)).toBe(1180);
  });

  it('CASE 4: Inclusive GST', () => {
    // Price including 18% GST: ₹1,180
    // Taxable: ₹1,000, GST: ₹180, Total: ₹1,180
    const result = calculateGst({
      netAmountPaise: toPaise(1180),
      gstRate: 18,
      pricingType: 'inclusive',
      isInterState: false,
      gstEnabled: true,
    });

    expect(toRupees(result.taxablePaise)).toBe(1000);
    expect(toRupees(result.totalTaxPaise)).toBe(180);
    expect(toRupees(result.cgstPaise)).toBe(90);
    expect(toRupees(result.sgstPaise)).toBe(90);
    expect(toRupees(result.finalLineTotalPaise)).toBe(1180);
  });

  it('CASE 5: Discount before GST', () => {
    // Price: ₹1,000, Discount: 10%, GST: 18%
    // Taxable: ₹900, GST: ₹162, Total: ₹1,062
    const result = calculateInvoice({
      items: [
        {
          id: 'item-1',
          name: 'Item A',
          unit: 'pcs',
          quantity: 1,
          unitPrice: 1000,
          pricingType: 'exclusive',
          discountType: 'percentage',
          discountValue: 10,
          gstRate: 18,
        },
      ],
      isInterState: false,
      gstEnabled: true,
      billDiscountType: 'percentage',
      billDiscountValue: 0,
      deliveryChargeRupees: 0,
      packagingChargeRupees: 0,
      serviceChargeRupees: 0,
      autoRoundOff: false,
    });

    expect(toRupees(result.totalLineDiscountsPaise)).toBe(100);
    expect(toRupees(result.taxableTotalPaise)).toBe(900);
    expect(toRupees(result.taxTotalPaise)).toBe(162);
    expect(toRupees(result.grandTotalPaise)).toBe(1062);
  });

  it('CASE 6: Split payments', () => {
    // Bill: ₹2,500
    // Cash: ₹500, UPI: ₹1,000, Card: ₹500
    // Received: ₹2,000, Outstanding: ₹500
    const paymentsResult = calculatePayments({
      grandTotalPaise: toPaise(2500),
      payments: [
        { id: 'p1', method: 'cash', amountPaise: toPaise(500), date: '2026-11-02' },
        { id: 'p2', method: 'upi', amountPaise: toPaise(1000), date: '2026-11-02' },
        { id: 'p3', method: 'card', amountPaise: toPaise(500), date: '2026-11-02' },
      ],
    });

    expect(toRupees(paymentsResult.totalPaidPaise)).toBe(2000);
    expect(toRupees(paymentsResult.balanceDuePaise)).toBe(500);
    expect(paymentsResult.paymentStatus).toBe('partially_paid');
  });

  it('CASE 7: Cash change', () => {
    // Bill: ₹850, Cash received: ₹1,000
    // Change: ₹150, Outstanding: ₹0
    const paymentsResult = calculatePayments({
      grandTotalPaise: toPaise(850),
      payments: [{ id: 'p1', method: 'cash', amountPaise: toPaise(850), date: '2026-11-02' }],
      cashTenderedPaise: toPaise(1000),
    });

    expect(toRupees(paymentsResult.totalPaidPaise)).toBe(850);
    expect(toRupees(paymentsResult.changeReturnedPaise)).toBe(150);
    expect(toRupees(paymentsResult.balanceDuePaise)).toBe(0);
    expect(paymentsResult.paymentStatus).toBe('paid');
  });

  it('CASE 8: Mixed tax rates', () => {
    // Item A: ₹1,000 at 5%
    // Item B: ₹1,000 at 18%
    // Tax: ₹50 + ₹180 = ₹230, Total: ₹2,230
    const result = calculateInvoice({
      items: [
        {
          id: '1',
          name: 'Item A',
          unit: 'pcs',
          quantity: 1,
          unitPrice: 1000,
          pricingType: 'exclusive',
          discountType: 'percentage',
          discountValue: 0,
          gstRate: 5,
        },
        {
          id: '2',
          name: 'Item B',
          unit: 'pcs',
          quantity: 1,
          unitPrice: 1000,
          pricingType: 'exclusive',
          discountType: 'percentage',
          discountValue: 0,
          gstRate: 18,
        },
      ],
      isInterState: false,
      gstEnabled: true,
      billDiscountType: 'percentage',
      billDiscountValue: 0,
      deliveryChargeRupees: 0,
      packagingChargeRupees: 0,
      serviceChargeRupees: 0,
      autoRoundOff: false,
    });

    expect(toRupees(result.taxableTotalPaise)).toBe(2000);
    expect(toRupees(result.taxTotalPaise)).toBe(230);
    expect(toRupees(result.grandTotalPaise)).toBe(2230);
    expect(result.taxSummary).toHaveLength(2);
    expect(result.taxSummary[0].gstRate).toBe(5);
    expect(toRupees(result.taxSummary[0].totalTaxPaise)).toBe(50);
    expect(result.taxSummary[1].gstRate).toBe(18);
    expect(toRupees(result.taxSummary[1].totalTaxPaise)).toBe(180);
  });

  it('Additional: Decimal quantities and Paise Round Off', () => {
    // 2.5 kg at ₹199.50 per kg
    const rawTotalPaise = Math.round(2.5 * toPaise(199.5));
    expect(rawTotalPaise).toBe(49875); // ₹498.75

    const roundResult = calculateRoundOff(49875);
    expect(roundResult.roundedTotalPaise).toBe(49900); // rounds up to ₹499.00
    expect(roundResult.roundOffPaise).toBe(25); // +₹0.25

    const roundDownResult = calculateRoundOff(49820);
    expect(roundDownResult.roundedTotalPaise).toBe(49800); // rounds down to ₹498.00
    expect(roundDownResult.roundOffPaise).toBe(-20); // -₹0.20
  });

  it('Zero-rated / Non-GST items', () => {
    const result = calculateGst({
      netAmountPaise: toPaise(500),
      gstRate: 0,
      pricingType: 'exclusive',
      isInterState: false,
      gstEnabled: true,
    });

    expect(toRupees(result.taxablePaise)).toBe(500);
    expect(result.totalTaxPaise).toBe(0);
    expect(toRupees(result.finalLineTotalPaise)).toBe(500);
  });

  it('Currency formatting utility', () => {
    expect(formatCurrency(150000)).toBe('₹1,500.00');
    expect(formatCurrency(0)).toBe('₹0.00');
  });

  describe('Section 2: Comprehensive Real-World Financial Scenarios', () => {
    it('Scenario 1: ₹999 × 3 with 18% GST', () => {
      const result = calculateInvoice({
        items: [
          {
            id: '1',
            name: 'Item 999',
            unit: 'pcs',
            quantity: 3,
            unitPrice: 999,
            pricingType: 'exclusive',
            discountType: 'percentage',
            discountValue: 0,
            gstRate: 18,
          },
        ],
        isInterState: false,
        gstEnabled: true,
        billDiscountType: 'percentage',
        billDiscountValue: 0,
        deliveryChargeRupees: 0,
        packagingChargeRupees: 0,
        serviceChargeRupees: 0,
        autoRoundOff: false,
      });

      expect(toRupees(result.subtotalGrossPaise)).toBe(2997);
      expect(toRupees(result.taxableTotalPaise)).toBe(2997);
      expect(toRupees(result.taxTotalPaise)).toBe(539.46);
      expect(toRupees(result.cgstTotalPaise)).toBe(269.73);
      expect(toRupees(result.sgstTotalPaise)).toBe(269.73);
      expect(toRupees(result.grandTotalPaise)).toBe(3536.46);

      // And with auto round-off
      const roundResult = calculateRoundOff(result.grandTotalPaise);
      expect(toRupees(roundResult.roundedTotalPaise)).toBe(3536);
      expect(toRupees(roundResult.roundOffPaise)).toBe(-0.46);
    });

    it('Scenario 2: ₹1,499 including 18% GST', () => {
      const result = calculateGst({
        netAmountPaise: toPaise(1499),
        gstRate: 18,
        pricingType: 'inclusive',
        isInterState: false,
        gstEnabled: true,
      });

      // Taxable = round(149900 / 1.18) = 127034 paise = 1270.34
      expect(toRupees(result.taxablePaise)).toBe(1270.34);
      // Total tax = 1499.00 - 1270.34 = 228.66
      expect(toRupees(result.totalTaxPaise)).toBe(228.66);
      expect(toRupees(result.cgstPaise)).toBe(114.33);
      expect(toRupees(result.sgstPaise)).toBe(114.33);
      expect(toRupees(result.finalLineTotalPaise)).toBe(1499);
    });

    it('Scenario 3: ₹2,500 with a 15% discount and 18% GST', () => {
      const result = calculateInvoice({
        items: [
          {
            id: '1',
            name: 'Item 2500',
            unit: 'pcs',
            quantity: 1,
            unitPrice: 2500,
            pricingType: 'exclusive',
            discountType: 'percentage',
            discountValue: 15,
            gstRate: 18,
          },
        ],
        isInterState: false,
        gstEnabled: true,
        billDiscountType: 'percentage',
        billDiscountValue: 0,
        deliveryChargeRupees: 0,
        packagingChargeRupees: 0,
        serviceChargeRupees: 0,
        autoRoundOff: false,
      });

      // 15% discount on 2500 = 375
      expect(toRupees(result.totalLineDiscountsPaise)).toBe(375);
      // Taxable = 2125
      expect(toRupees(result.taxableTotalPaise)).toBe(2125);
      // 18% GST on 2125 = 382.50
      expect(toRupees(result.taxTotalPaise)).toBe(382.5);
      expect(toRupees(result.cgstTotalPaise)).toBe(191.25);
      expect(toRupees(result.sgstTotalPaise)).toBe(191.25);
      // Grand total = 2125 + 382.50 = 2507.50
      expect(toRupees(result.grandTotalPaise)).toBe(2507.5);
    });

    it('Scenario 5: ₹999.99 totals with paise-level calculations', () => {
      const paise = toPaise(999.99);
      expect(paise).toBe(99999);
      expect(toRupees(paise)).toBe(999.99);
    });

    it('Scenario 6: Decimal quantity such as 1.25 kg', () => {
      const result = calculateInvoice({
        items: [
          {
            id: 'item-wt',
            name: 'Organic Cashews',
            unit: 'kg',
            quantity: 1.25,
            unitPrice: 800,
            pricingType: 'exclusive',
            discountType: 'percentage',
            discountValue: 0,
            gstRate: 5,
          },
        ],
        isInterState: false,
        gstEnabled: true,
        billDiscountType: 'percentage',
        billDiscountValue: 0,
        deliveryChargeRupees: 0,
        packagingChargeRupees: 0,
        serviceChargeRupees: 0,
        autoRoundOff: false,
      });

      // 1.25 * 800 = 1000
      expect(toRupees(result.subtotalGrossPaise)).toBe(1000);
      expect(toRupees(result.taxableTotalPaise)).toBe(1000);
      expect(toRupees(result.taxTotalPaise)).toBe(50);
      expect(toRupees(result.grandTotalPaise)).toBe(1050);
    });

    it('Scenario 7: ₹1,000 bill with ₹400 cash and ₹300 UPI', () => {
      const paymentsResult = calculatePayments({
        grandTotalPaise: toPaise(1000),
        payments: [
          { id: 'p1', method: 'cash', amountPaise: toPaise(400), date: '2026-11-02' },
          { id: 'p2', method: 'upi', amountPaise: toPaise(300), date: '2026-11-02' },
        ],
      });

      expect(toRupees(paymentsResult.totalPaidPaise)).toBe(700);
      expect(toRupees(paymentsResult.balanceDuePaise)).toBe(300);
      expect(paymentsResult.paymentStatus).toBe('partially_paid');
    });

    it('returns change only on the combined cash portion of a split bill', () => {
    const payments = [
      { id: 'c1', method: 'cash' as const, amountPaise: 15000, date: '2026-12-22' },
      { id: 'c2', method: 'cash' as const, amountPaise: 20000, date: '2026-12-22' },
      { id: 'u', method: 'upi' as const, amountPaise: 65000, date: '2026-12-22' },
    ];
    expect(calculatePayments({ grandTotalPaise: 100000, payments, cashTenderedPaise: 50000 }).changeReturnedPaise).toBe(15000);
    expect(calculatePayments({ grandTotalPaise: 65000, payments: payments.slice(2), cashTenderedPaise: 50000 }).changeReturnedPaise).toBe(0);
  });

  it('Scenario 8: ₹1,000 bill with ₹1,200 cash received', () => {
      const paymentsResult = calculatePayments({
        grandTotalPaise: toPaise(1000),
        payments: [
          { id: 'p1', method: 'cash', amountPaise: toPaise(1000), date: '2026-11-02' },
        ],
        cashTenderedPaise: toPaise(1200),
      });

      expect(toRupees(paymentsResult.totalPaidPaise)).toBe(1000);
      expect(toRupees(paymentsResult.changeReturnedPaise)).toBe(200);
      expect(toRupees(paymentsResult.balanceDuePaise)).toBe(0);
      expect(paymentsResult.paymentStatus).toBe('paid');
    });

    it('Scenario 10: Fully discounted line (100% discount)', () => {
      const result = calculateInvoice({
        items: [
          {
            id: 'freebie',
            name: 'Free Promotional Bag',
            unit: 'pcs',
            quantity: 2,
            unitPrice: 150,
            pricingType: 'exclusive',
            discountType: 'percentage',
            discountValue: 100,
            gstRate: 18,
          },
        ],
        isInterState: false,
        gstEnabled: true,
        billDiscountType: 'percentage',
        billDiscountValue: 0,
        deliveryChargeRupees: 0,
        packagingChargeRupees: 0,
        serviceChargeRupees: 0,
        autoRoundOff: false,
      });

      expect(toRupees(result.subtotalGrossPaise)).toBe(300);
      expect(toRupees(result.totalLineDiscountsPaise)).toBe(300);
      expect(toRupees(result.taxableTotalPaise)).toBe(0);
      expect(toRupees(result.taxTotalPaise)).toBe(0);
      expect(toRupees(result.grandTotalPaise)).toBe(0);
    });

    it('Invoice-level fixed discount and additional delivery charge', () => {
      const result = calculateInvoice({
        items: [
          {
            id: '1',
            name: 'Item A',
            unit: 'pcs',
            quantity: 1,
            unitPrice: 1000,
            pricingType: 'exclusive',
            discountType: 'percentage',
            discountValue: 0,
            gstRate: 18,
          },
        ],
        isInterState: false,
        gstEnabled: true,
        billDiscountType: 'fixed',
        billDiscountValue: 180, // ₹180 off the bill total
        deliveryChargeRupees: 50,
        packagingChargeRupees: 20,
        serviceChargeRupees: 0,
        autoRoundOff: false,
      });

      // Item total = 1000 + 180 tax = 1180
      // Bill discount = 180
      // Additional charges = 50 + 20 = 70
      // Grand total = 1180 - 180 + 70 = 1070
      expect(toRupees(result.grandTotalPaise)).toBe(1070);
    });
  });
});

