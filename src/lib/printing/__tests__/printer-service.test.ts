import { describe, it, expect, beforeEach } from 'vitest';
import { EscPosBuilder, encodeEscPosReceipt, encodeEscPosTestReceipt } from '../escpos';
import { printerService } from '../printer-service';
import { BusinessProfile, Invoice, InvoiceSettings, PrinterSettings, DEFAULT_PRINTER_SETTINGS } from '@/types/models';

describe('Printer Service & ESC/POS Protocol Tests', () => {
  const mockBusiness: BusinessProfile = {
    name: 'Super Kirana Store',
    tagline: 'Best Prices Every Day',
    address: 'Shop 4, Market Yard, Pune',
    phone: '9876543210',
    gstin: '27AABCU9603R1ZM',
    state: 'Maharashtra',
    stateCode: '27',
    currencySymbol: '₹',
    financialYearStartMonth: 4,
  };

  const mockInvoiceSettings: InvoiceSettings = {
    prefix: 'PB-',
    nextNumber: 101,
    padLength: 4,
    invoiceFooterText: 'Thank you for shopping with us!',
    termsAndConditions: 'No returns without bill.',
    defaultNotes: '',
    receiptSize: '80mm',
    showHsn: true,
    showGstin: true,
    showBankDetails: false,
    showUpiQr: true,
  };

  const mockInvoice: Invoice = {
    id: 1,
    invoiceNumber: 'PB-0101',
    date: '2026-11-03',
    time: '11:30:00',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    status: 'finalized',
    customerName: 'Kavita Sharma',
    customerPhone: '9822001122',
    isInterState: false,
    billDiscountType: 'percentage',
    billDiscountValue: 0,
    deliveryChargePaise: 0,
    packagingChargePaise: 0,
    serviceChargePaise: 0,
    autoRoundOff: true,
    subtotalGrossPaise: 50000,
    totalLineDiscountsPaise: 0,
    billDiscountPaise: 0,
    totalDiscountPaise: 0,
    taxableTotalPaise: 47619,
    cgstTotalPaise: 1190,
    sgstTotalPaise: 1191,
    igstTotalPaise: 0,
    taxTotalPaise: 2381,
    additionalChargesPaise: 0,
    roundOffPaise: 0,
    grandTotalPaise: 50000,
    taxSummary: [],
    items: [
      {
        id: 'item-1',
        name: 'Aashirvaad Atta 5kg',
        unit: 'pkt',
        quantity: 1,
        unitPrice: 280,
        pricingType: 'inclusive',
        discountType: 'percentage',
        discountValue: 0,
        gstRate: 5,
        lineGrossPaise: 28000,
        lineDiscountPaise: 0,
        taxablePaise: 26667,
        cgstPaise: 667,
        sgstPaise: 666,
        igstPaise: 0,
        totalTaxPaise: 1333,
        lineTotalPaise: 28000,
      },
      {
        id: 'item-2',
        name: 'Tata Tea Gold 500g',
        unit: 'pkt',
        quantity: 1,
        unitPrice: 220,
        pricingType: 'inclusive',
        discountType: 'percentage',
        discountValue: 0,
        gstRate: 5,
        lineGrossPaise: 22000,
        lineDiscountPaise: 0,
        taxablePaise: 20952,
        cgstPaise: 524,
        sgstPaise: 524,
        igstPaise: 0,
        totalTaxPaise: 1048,
        lineTotalPaise: 22000,
      },
    ],
    payments: [{ id: 'p-1', method: 'cash', amountPaise: 50000, date: '2026-11-03' }],
    totalPaidPaise: 50000,
    balanceDuePaise: 0,
    changeReturnedPaise: 0,
    paymentStatus: 'paid',
  };

  it('EscPosBuilder generates valid control byte sequences', () => {
    const builder = new EscPosBuilder()
      .init()
      .align('center')
      .bold(true)
      .line('Hello World')
      .bold(false)
      .cut(true);

    const bytes = builder.toBytes();
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(bytes.length).toBeGreaterThan(10);

    // ESC @ (init) is 0x1B, 0x40
    expect(bytes[0]).toBe(0x1b);
    expect(bytes[1]).toBe(0x40);

    // Contains 'Hello World'
    const str = new TextDecoder().decode(bytes);
    expect(str).toContain('Hello World');
  });

  it('generates 58mm thermal receipt with correct 32-column formatting and Rs. sanitization', () => {
    const settings58: PrinterSettings = {
      ...DEFAULT_PRINTER_SETTINGS,
      paperWidth: '58mm',
      printerName: 'Everycom 58mm',
    };

    const bytes = encodeEscPosReceipt(mockInvoice, mockBusiness, mockInvoiceSettings, settings58);
    expect(bytes.length).toBeGreaterThan(100);

    const text = new TextDecoder().decode(bytes);
    // Verified: Multi-byte Rupee symbol converted to standard ASCII Rs. to avoid thermal printer font garbage
    expect(text).not.toContain('₹');
    expect(text).toContain('Rs.500.00');
    expect(text).toContain('Super Kirana Store');
    expect(text).toContain('Aashirvaad Atta 5kg');
    expect(text).toContain('Tata Tea Gold 500g');
    expect(text).toContain('Kavita Sharma');
  });

  it('generates 80mm thermal receipt with 48-column table alignment', () => {
    const settings80: PrinterSettings = {
      ...DEFAULT_PRINTER_SETTINGS,
      paperWidth: '80mm',
      printerName: 'TVS RP-3200',
    };

    const bytes = encodeEscPosReceipt(mockInvoice, mockBusiness, mockInvoiceSettings, settings80);
    const text = new TextDecoder().decode(bytes);

    expect(text).toContain('ITEM                      QTY    RATE      TOTAL');
    expect(text).toContain('GRAND TOTAL:');
    expect(text).toContain('Rs.500.00');
  });

  it('generates standardized Test Receipt with hardware check information', () => {
    const testBytes = encodeEscPosTestReceipt(mockBusiness, DEFAULT_PRINTER_SETTINGS);
    expect(testBytes.length).toBeGreaterThan(50);

    const text = new TextDecoder().decode(testBytes);
    expect(text).toContain('*** PRINTER TEST RECEIPT ***');
    expect(text).toContain('Character Width Test');
    expect(text).toContain('TEST TOTAL:');
    expect(text).toContain('Test Print Successful!');
  });

  it('handles large bills with 100 items without memory or buffer issues', () => {
    const largeItems = [];
    for (let i = 1; i <= 100; i++) {
      largeItems.push({
        id: `it-${i}`,
        name: `Grocery Product Line Item Number ${i}`,
        unit: 'pcs',
        quantity: 2,
        unitPrice: 50,
        pricingType: 'inclusive' as any,
        discountType: 'percentage' as any,
        discountValue: 0,
        gstRate: 5 as any,
        lineGrossPaise: 10000,
        lineDiscountPaise: 0,
        taxablePaise: 9524,
        cgstPaise: 238,
        sgstPaise: 238,
        igstPaise: 0,
        totalTaxPaise: 476,
        lineTotalPaise: 10000,
      });
    }

    const largeInvoice: Invoice = {
      ...mockInvoice,
      items: largeItems,
      grandTotalPaise: 1000000,
    };

    const bytes = encodeEscPosReceipt(largeInvoice, mockBusiness, mockInvoiceSettings, DEFAULT_PRINTER_SETTINGS);
    expect(bytes.length).toBeGreaterThan(3000);
    const decoded = new TextDecoder().decode(bytes);
    expect(decoded).toContain('Grocery Product Line Ite');
    expect(decoded).toContain('GRAND TOTAL:');
  });

  it('checks browser capabilities gracefully in node / browser test environment', () => {
    const caps = printerService.checkCapabilities();
    expect(caps).toBeDefined();
    expect(typeof caps.bluetoothSupported).toBe('boolean');
    expect(typeof caps.usbSupported).toBe('boolean');
    expect(typeof caps.systemPrintSupported).toBe('boolean');
    expect(Array.isArray(caps.notes)).toBe(true);
  });

  it('manages status state and listeners correctly', () => {
    let capturedStatus = '';
    const unsub = printerService.onStatusChange((st) => {
      capturedStatus = st;
    });

    expect(printerService.getStatus()).toBe('disconnected');
    unsub();
  });
});
