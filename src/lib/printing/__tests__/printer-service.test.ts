import { describe, it, expect, beforeEach } from 'vitest';
import { EscPosBuilder, encodeEscPosReceipt, encodeEscPosTestReceipt, wrapText } from '../escpos';
import { printerService } from '../printer-service';
import { generateReceiptHtml } from '../receipt-templates';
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

  it('keeps cancellation and payment lines in the Indic raster path', () => {
    const lines: string[] = [];
    encodeEscPosReceipt({ ...mockInvoice, status: 'cancelled' }, mockBusiness,
      mockInvoiceSettings, DEFAULT_PRINTER_SETTINGS, lines);
    expect(lines.join(' ')).toContain('CANCELLED INVOICE');
    expect(lines.join(' ')).toContain('GRAND TOTAL');
    expect(lines.join(' ')).toContain('Paid');
  });

  it('fits thermal rolls, escapes receipt text and hides payment requests on settled bills', () => {
    for (const format of ['58mm', '80mm', 'a4'] as const) {
      const html = generateReceiptHtml(
        { ...mockInvoice, balanceDuePaise: 0, customerName: 'R&D <Retail>' },
        mockBusiness, mockInvoiceSettings, format, 'data:image/png;base64,AAA'
      );
      expect(html).toContain('R&amp;D &lt;Retail&gt;');
      expect(html).not.toContain('Scan &amp; Pay');
      expect(html).toContain(format === 'a4' ? 'A4 portrait' : format === '58mm' ? '48mm' : '72mm');
    }
  });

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
    for (const paperWidth of ['58mm', '80mm'] as const) {
      const columns = paperWidth === '58mm' ? 32 : 48;
      const bytes = encodeEscPosTestReceipt(mockBusiness, { ...DEFAULT_PRINTER_SETTINGS, paperWidth });
      const output = new TextDecoder().decode(bytes);
      expect(output).toContain('1234567890'.repeat(5).slice(0, columns) + '\n');
      expect(output).toContain('|' + '-'.repeat(columns - 2) + '|');
    }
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
    expect(decoded).toContain('Grocery Product Line');
    expect(decoded).toContain('Item Number 100');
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

  it('wrapText cleanly breaks long product names across lines', () => {
    const longName = 'Cadbury Dairy Milk Silk Roast Almond Chocolate 143g Bar';
    const lines58 = wrapText(longName, 32);
    expect(lines58.length).toBeGreaterThan(1);
    for (const l of lines58) {
      expect(l.length).toBeLessThanOrEqual(32);
    }
    expect(lines58.join(' ')).toBe(longName);
  });

  it('prints prominent CANCELLED INVOICE (VOID) watermark for cancelled bills', () => {
    const cancelledInvoice: Invoice = {
      ...mockInvoice,
      status: 'cancelled',
    };

    const bytes = encodeEscPosReceipt(cancelledInvoice, mockBusiness, mockInvoiceSettings, DEFAULT_PRINTER_SETTINGS);
    const text = new TextDecoder().decode(bytes);
    expect(text).toContain('*** CANCELLED INVOICE (VOID) ***');
    expect(text).toContain('THIS INVOICE HAS BEEN CANCELLED');

    const html = generateReceiptHtml(cancelledInvoice, mockBusiness, mockInvoiceSettings, '80mm');
    expect(html).toContain('*** CANCELLED INVOICE (VOID) ***');
    expect(html).toContain('THIS TRANSACTION HAS BEEN CANCELLED AND VOIDED');
  });

  it('omits CGST and SGST lines for non-GST / composition invoices (taxTotalPaise === 0)', () => {
    const nonGstInvoice: Invoice = {
      ...mockInvoice,
      cgstTotalPaise: 0,
      sgstTotalPaise: 0,
      igstTotalPaise: 0,
      taxTotalPaise: 0,
    };

    const bytes = encodeEscPosReceipt(nonGstInvoice, mockBusiness, mockInvoiceSettings, DEFAULT_PRINTER_SETTINGS);
    const text = new TextDecoder().decode(bytes);
    expect(text).not.toContain('CGST:');
    expect(text).not.toContain('SGST:');
    expect(text).not.toContain('IGST:');

    const html = generateReceiptHtml(nonGstInvoice, mockBusiness, mockInvoiceSettings, '80mm');
    expect(html).not.toContain('<td>CGST</td>');
    expect(html).not.toContain('<td>SGST</td>');
  });

  it('correctly formats split payments and Khata Udhar balance', () => {
    const splitInvoice: Invoice = {
      ...mockInvoice,
      payments: [
        { id: 'p-1', method: 'cash', amountPaise: 30000, date: '2026-11-03' },
        { id: 'p-2', method: 'upi', amountPaise: 10000, date: '2026-11-03' },
      ],
      totalPaidPaise: 40000,
      balanceDuePaise: 10000,
    };

    const bytes = encodeEscPosReceipt(splitInvoice, mockBusiness, mockInvoiceSettings, DEFAULT_PRINTER_SETTINGS);
    const text = new TextDecoder().decode(bytes);
    expect(text).toContain('Paid (CASH):');
    expect(text).toContain('Rs.300.00');
    expect(text).toContain('Paid (UPI):');
    expect(text).toContain('Rs.100.00');
    expect(text).toContain('Total Paid:');
    expect(text).toContain('Rs.400.00');
    expect(text).toContain('BALANCE DUE (UDHAR):');
    expect(text).toContain('Rs.100.00');
  });

  it('sends cash drawer kick pulse (ESC p 0) when cashDrawerKick is enabled', () => {
    const kickSettings: PrinterSettings = {
      ...DEFAULT_PRINTER_SETTINGS,
      cashDrawerKick: true,
    };
    const bytes = encodeEscPosReceipt(mockInvoice, mockBusiness, mockInvoiceSettings, kickSettings);
    const byteArr = Array.from(bytes);
    let foundKick = false;
    for (let i = 0; i < byteArr.length - 4; i++) {
      if (
        byteArr[i] === 0x1b &&
        byteArr[i + 1] === 0x70 &&
        byteArr[i + 2] === 0x00 &&
        byteArr[i + 3] === 0x19 &&
        byteArr[i + 4] === 0xfa
      ) {
        foundKick = true;
        break;
      }
    }
    expect(foundKick).toBe(true);
  });
});
