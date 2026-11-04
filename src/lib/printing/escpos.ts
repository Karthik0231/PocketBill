import { BusinessProfile, Invoice, InvoiceSettings, PrinterSettings } from '@/types/models';
import { formatPaiseToRupeeString } from '../calculations/money';

// Standard ESC/POS Control Byte Constants
const ESC = 0x1b;
const GS = 0x1d;

export class EscPosBuilder {
  private buffer: number[] = [];
  private encoder = new TextEncoder();

  // Reset printer to defaults
  init(): this {
    this.buffer.push(ESC, 0x40); // ESC @
    return this;
  }

  // Text alignment: 0=left, 1=center, 2=right
  align(align: 'left' | 'center' | 'right'): this {
    const val = align === 'center' ? 1 : align === 'right' ? 2 : 0;
    this.buffer.push(ESC, 0x61, val); // ESC a n
    return this;
  }

  // Bold text
  bold(enable: boolean): this {
    this.buffer.push(ESC, 0x45, enable ? 1 : 0); // ESC E n
    return this;
  }

  // Double height & width
  doubleSize(enable: boolean): this {
    this.buffer.push(GS, 0x21, enable ? 0x11 : 0x00); // GS ! n
    return this;
  }

  // Double height only
  doubleHeight(enable: boolean): this {
    this.buffer.push(GS, 0x21, enable ? 0x01 : 0x00);
    return this;
  }

  // Feed lines
  feed(lines: number = 1): this {
    this.buffer.push(ESC, 0x64, Math.max(1, lines)); // ESC d n
    return this;
  }

  // Full or partial paper cut (with feed)
  cut(full: boolean = false): this {
    this.buffer.push(GS, 0x56, full ? 0x41 : 0x42, 0x00); // GS V m n
    return this;
  }

  // Pulse kick command to RJ11/RJ12 cash drawer (pin 0 or pin 1)
  openCashDrawer(pin: 0 | 1 = 0): this {
    this.buffer.push(ESC, 0x70, pin, 0x19, 0xFA); // ESC p m t1 t2
    return this;
  }

  // Write plain ASCII/UTF-8 string (sanitized for Indian thermal POS)
  text(str: string): this {
    // Standard thermal printers don't support multi-byte ₹ without flash font. Replace ₹ with Rs.
    const clean = str.replace(/₹/g, 'Rs.');
    const bytes = this.encoder.encode(clean);
    for (let i = 0; i < bytes.length; i++) {
      this.buffer.push(bytes[i]);
    }
    return this;
  }

  line(str: string = ''): this {
    this.text(str + '\n');
    return this;
  }

  // Two column justified line (Left Label, Right Value)
  justifyLine(left: string, right: string, maxCols: number): this {
    const leftClean = left.replace(/₹/g, 'Rs.');
    const rightClean = right.replace(/₹/g, 'Rs.');
    const spaceNeeded = maxCols - leftClean.length - rightClean.length;
    if (spaceNeeded > 0) {
      this.line(leftClean + ' '.repeat(spaceNeeded) + rightClean);
    } else {
      this.line(leftClean + ' ' + rightClean);
    }
    return this;
  }

  // Horizontal divider
  divider(maxCols: number, char: string = '-'): this {
    this.line(char.repeat(maxCols));
    return this;
  }

  toBytes(): Uint8Array {
    return new Uint8Array(this.buffer);
  }
}

/**
 * Split text cleanly across multiple lines without truncating words
 */
export function wrapText(text: string, maxLen: number): string[] {
  if (!text || text.length <= maxLen) return [text || ''];
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (current.length === 0) {
      if (word.length > maxLen) {
        for (let i = 0; i < word.length; i += maxLen) {
          lines.push(word.slice(i, i + maxLen));
        }
      } else {
        current = word;
      }
    } else if (current.length + 1 + word.length <= maxLen) {
      current += ' ' + word;
    } else {
      lines.push(current);
      if (word.length > maxLen) {
        for (let i = 0; i < word.length; i += maxLen) {
          if (i + maxLen < word.length) {
            lines.push(word.slice(i, i + maxLen));
          } else {
            current = word.slice(i);
          }
        }
      } else {
        current = word;
      }
    }
  }
  if (current.length > 0) {
    lines.push(current);
  }
  return lines;
}

/**
 * Generate binary ESC/POS receipt commands for 58mm (32 cols) or 80mm (48 cols)
 */
export function encodeEscPosReceipt(
  invoice: Invoice,
  business: BusinessProfile,
  invoiceSettings: InvoiceSettings,
  printerSettings: PrinterSettings
): Uint8Array {
  const is58mm = printerSettings.paperWidth === '58mm';
  const cols = is58mm ? 32 : 48;
  const builder = new EscPosBuilder().init();

  // 1. Header (Centered)
  builder.align('center');

  if (invoice.status === 'cancelled') {
    builder.bold(true).doubleHeight(true).line('*** CANCELLED INVOICE (VOID) ***').doubleHeight(false).bold(false);
    builder.line('THIS INVOICE HAS BEEN CANCELLED');
    builder.divider(cols, '=');
  }

  if (printerSettings.showBusinessName) {
    builder.doubleSize(true).bold(true).line(business.name).doubleSize(false).bold(false);
  }

  if (business.tagline) {
    builder.line(business.tagline);
  }

  if (printerSettings.showContactDetails) {
    if (business.address) builder.line(business.address);
    if (business.phone) builder.line(`Ph: ${business.phone}`);
  }

  if (printerSettings.showGstin && business.gstin) {
    builder.line(`GSTIN: ${business.gstin}`);
  }

  builder.divider(cols, '=');

  // 2. Invoice Meta (Left aligned)
  builder.align('left');
  if (printerSettings.showInvoiceNumber) {
    builder.justifyLine(`Invoice: #${invoice.invoiceNumber}`, `${invoice.date} ${invoice.time}`, cols);
  } else {
    builder.justifyLine('Date:', `${invoice.date} ${invoice.time}`, cols);
  }

  if (printerSettings.showCustomerDetails) {
    const custName = invoice.customerName || 'Walk-in Customer';
    builder.justifyLine(`Customer: ${custName}`, invoice.customerPhone || '', cols);
    if (invoice.customerGstin) {
      builder.line(`Cust GSTIN: ${invoice.customerGstin}`);
    }
  }

  builder.divider(cols, '-');

  // 3. Line Items
  builder.bold(true);
  if (is58mm) {
    // 58mm compact layout: Item on line 1, Qty x Price and Total on line 2
    builder.line('ITEM          QTY   RATE  TOTAL');
  } else {
    // 80mm table: 22 chars name, 6 qty, 8 rate, 12 total = 48 cols
    builder.line('ITEM                      QTY    RATE      TOTAL');
  }
  builder.bold(false);
  builder.divider(cols, '-');

  for (const it of invoice.items) {
    const itemTotal = `Rs.${formatPaiseToRupeeString(it.lineTotalPaise)}`;
    const unitPricePaise = it.unitPricePaise ?? Math.round(it.unitPrice * 100);
    const unitPrice = formatPaiseToRupeeString(unitPricePaise);
    const qtyUnit = `${it.quantity} ${it.unit}`;

    if (is58mm) {
      // 58mm: wrap long item name across multiple lines (max 32 cols)
      const nameLines = wrapText(it.name, 32);
      for (const nl of nameLines) {
        builder.line(nl);
      }
      // Line 2: Qty x Rate ... Total
      const qtyRate = ` ${qtyUnit} x ${unitPrice}`;
      builder.justifyLine(qtyRate, itemTotal, cols);
    } else {
      // 80mm: Pad columns. Col 1 gets 24 chars. Wrap remainder cleanly.
      const nameLines = wrapText(it.name, 24);
      const firstLine = (nameLines[0] || '').padEnd(25, ' ');
      const qtyCol = qtyUnit.slice(0, 6).padStart(6, ' ');
      const rateCol = unitPrice.slice(0, 8).padStart(8, ' ');
      const totalCol = itemTotal.padStart(9, ' ');
      builder.line(`${firstLine}${qtyCol} ${rateCol} ${totalCol}`);
      for (let n = 1; n < nameLines.length; n++) {
        builder.line(nameLines[n]);
      }
    }

    if (printerSettings.showTaxBreakdown && it.gstRate > 0 && it.totalTaxPaise > 0) {
      builder.line(`  GST ${it.gstRate}% (Rs.${formatPaiseToRupeeString(it.totalTaxPaise)})`);
    }
  }

  builder.divider(cols, '-');

  // 4. Totals Breakdown
  builder.align('left');
  builder.justifyLine('Subtotal (Gross):', `Rs.${formatPaiseToRupeeString(invoice.subtotalGrossPaise)}`, cols);

  if (invoice.totalDiscountPaise > 0) {
    builder.justifyLine('Discount:', `-Rs.${formatPaiseToRupeeString(invoice.totalDiscountPaise)}`, cols);
  }

  builder.justifyLine('Taxable Amount:', `Rs.${formatPaiseToRupeeString(invoice.taxableTotalPaise)}`, cols);

  if (invoice.taxTotalPaise > 0) {
    if (invoice.isInterState) {
      builder.justifyLine('IGST:', `Rs.${formatPaiseToRupeeString(invoice.igstTotalPaise)}`, cols);
    } else {
      builder.justifyLine('CGST:', `Rs.${formatPaiseToRupeeString(invoice.cgstTotalPaise)}`, cols);
      builder.justifyLine('SGST:', `Rs.${formatPaiseToRupeeString(invoice.sgstTotalPaise)}`, cols);
    }
  }

  if (invoice.additionalChargesPaise > 0) {
    builder.justifyLine('Other Charges:', `Rs.${formatPaiseToRupeeString(invoice.additionalChargesPaise)}`, cols);
  }

  if (invoice.roundOffPaise !== 0) {
    const sign = invoice.roundOffPaise > 0 ? '+' : '';
    builder.justifyLine('Round Off:', `${sign}Rs.${formatPaiseToRupeeString(invoice.roundOffPaise)}`, cols);
  }

  builder.divider(cols, '=');

  // 5. Grand Total (Double size & Bold)
  builder.bold(true).doubleHeight(true);
  builder.justifyLine('GRAND TOTAL:', `Rs.${formatPaiseToRupeeString(invoice.grandTotalPaise)}`, cols);
  builder.doubleHeight(false).bold(false);
  builder.divider(cols, '=');

  // 6. Payments
  if (invoice.payments.length > 1) {
    for (const p of invoice.payments) {
      builder.justifyLine(`Paid (${p.method.toUpperCase()}):`, `Rs.${formatPaiseToRupeeString(p.amountPaise)}`, cols);
    }
    builder.justifyLine('Total Paid:', `Rs.${formatPaiseToRupeeString(invoice.totalPaidPaise)}`, cols);
  } else if (invoice.payments.length === 1) {
    builder.justifyLine(`Paid (${invoice.payments[0].method.toUpperCase()}):`, `Rs.${formatPaiseToRupeeString(invoice.totalPaidPaise)}`, cols);
  } else {
    builder.justifyLine('Paid Amount:', `Rs.${formatPaiseToRupeeString(invoice.totalPaidPaise)}`, cols);
  }

  if (invoice.balanceDuePaise > 0) {
    builder.bold(true);
    builder.justifyLine('BALANCE DUE (UDHAR):', `Rs.${formatPaiseToRupeeString(invoice.balanceDuePaise)}`, cols);
    builder.bold(false);
  }

  if (invoice.changeReturnedPaise > 0) {
    builder.justifyLine('Change Returned:', `Rs.${formatPaiseToRupeeString(invoice.changeReturnedPaise)}`, cols);
  }

  // 7. Footer
  builder.feed(1);
  builder.align('center');
  if (printerSettings.footerMessage) {
    builder.line(printerSettings.footerMessage);
  }
  if (invoiceSettings.termsAndConditions) {
    builder.line(invoiceSettings.termsAndConditions.slice(0, cols * 2));
  }

  builder.line('Powered by PocketBill POS');

  // 8. Feed & Auto-Cut
  builder.feed(3);
  if (printerSettings.autoCut) {
    builder.cut(false);
  }
  if (printerSettings.cashDrawerKick) {
    builder.openCashDrawer(0);
  }

  return builder.toBytes();
}

/**
 * Generate a standardized Test Print receipt for printer verification
 */
export function encodeEscPosTestReceipt(
  business: BusinessProfile,
  printerSettings: PrinterSettings
): Uint8Array {
  const is58mm = printerSettings.paperWidth === '58mm';
  const cols = is58mm ? 32 : 48;
  const builder = new EscPosBuilder().init();

  builder.align('center');
  builder.doubleSize(true).bold(true).line(business.name || 'PocketBill Store').doubleSize(false).bold(false);
  builder.feed(1);

  builder.bold(true).line('*** PRINTER TEST RECEIPT ***').bold(false);
  builder.line(`Configured: ${printerSettings.paperWidth} | ${printerSettings.connectionType.toUpperCase()}`);
  builder.line(new Date().toLocaleString('en-IN'));
  builder.divider(cols, '-');

  builder.align('left');
  builder.line('Hardware Connection: ACTIVE');
  builder.line(`Printer Name: ${printerSettings.printerName}`);
  builder.line('Character Width Test:');
  builder.line('1234567890'.repeat(Math.floor(cols / 10)));
  builder.divider(cols, '-');

  builder.justifyLine('Sample Item A (1x)', 'Rs.150.00', cols);
  builder.justifyLine('Sample Item B (2x)', 'Rs.200.00', cols);
  builder.divider(cols, '=');
  builder.bold(true).justifyLine('TEST TOTAL:', 'Rs.350.00', cols).bold(false);
  builder.divider(cols, '=');

  builder.feed(1);
  builder.align('center');
  builder.line('Test Print Successful!');
  builder.line('PocketBill is ready for instant billing.');

  builder.feed(3);
  if (printerSettings.autoCut) {
    builder.cut(false);
  }

  return builder.toBytes();
}

