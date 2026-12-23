import { batchText } from './batch-label';
import { BusinessProfile, Invoice, InvoiceSettings, PrinterSettings } from '@/types/models';
import { formatPaiseToRupeeString } from '../calculations/money';

// Standard ESC/POS Control Byte Constants
const ESC = 0x1b;
const GS = 0x1d;

export class EscPosBuilder {
  constructor(private readonly receiptLines?: string[]) {}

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
    this.receiptLines?.push(str);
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
      for (const line of wrapText(leftClean, maxCols)) this.line(line);
      for (const line of wrapText(rightClean, maxCols)) this.line(line.padStart(maxCols));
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
function printName(builder: EscPosBuilder, name: string, cols: number) {
  const clean = name.replace(/₹/g, 'Rs.');
  const wide = clean.length <= cols / 2;
  if (wide) builder.doubleSize(true);
  else builder.doubleHeight(true);
  builder.bold(true);
  for (const line of wrapText(clean, cols)) builder.line(line);
  builder.doubleHeight(false).doubleSize(false).bold(false);
}

export function encodeEscPosReceipt(
  invoice: Invoice,
  business: BusinessProfile,
  invoiceSettings: InvoiceSettings,
  printerSettings: PrinterSettings,
  receiptLines?: string[]
): Uint8Array {
  const is58mm = printerSettings.paperWidth === '58mm';
  const cols = is58mm ? 32 : 48;
  const builder = new EscPosBuilder(receiptLines).init();

  // 1. Header (Centered)
  builder.align('center');

  if (invoice.status === 'cancelled') {
    builder.bold(true).doubleHeight(true).line('*** CANCELLED INVOICE (VOID) ***').doubleHeight(false).bold(false);
    builder.line('THIS INVOICE HAS BEEN CANCELLED');
    builder.divider(cols, '=');
  }

  if (printerSettings.showBusinessName) {
    printName(builder, business.name, cols);
  }

  if (business.tagline) {
    for (const line of wrapText(business.tagline.replace(/₹/g, 'Rs.'), cols)) builder.line(line);
  }

  if (printerSettings.showContactDetails) {
    if (business.address) for (const line of wrapText(business.address.replace(/₹/g, 'Rs.'), cols)) builder.line(line);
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

    const nameWidth = cols - 6 - 8 - 12 - 2;
    if (receiptLines || is58mm || qtyUnit.length > 6 || unitPrice.length > 8 || itemTotal.length > 12) {
      for (const line of wrapText(it.name, cols)) builder.line(line);
      builder.justifyLine(`  ${qtyUnit} x ${unitPrice}`, itemTotal, cols);
    } else {
      const [first, ...rest] = wrapText(it.name, nameWidth);
      builder.line(first.padEnd(nameWidth) + qtyUnit.padStart(6) + ' ' +
        unitPrice.padStart(8) + ' ' + itemTotal.padStart(12));
      for (const line of rest) builder.line(line);
    }

    if (batchText(it)) for (const line of wrapText(batchText(it), cols)) builder.line(line);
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
      if (p.method === 'credit') continue;
      builder.justifyLine(`Paid (${p.method.toUpperCase()}):`, `Rs.${formatPaiseToRupeeString(p.amountPaise)}`, cols);
    }
    builder.justifyLine('Total Paid:', `Rs.${formatPaiseToRupeeString(invoice.totalPaidPaise)}`, cols);
  } else if (invoice.payments.length === 1 && invoice.payments[0].method !== 'credit') {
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
    for (const line of wrapText(printerSettings.footerMessage.replace(/₹/g, 'Rs.'), cols)) builder.line(line);
  }
  if (invoiceSettings.termsAndConditions) {
    for (const line of wrapText(invoiceSettings.termsAndConditions, cols)) builder.line(line);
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
  printName(builder, business.name || 'PocketBill', cols);
  builder.feed(1);

  builder.bold(true).line('*** PRINTER TEST RECEIPT ***').bold(false);
  for (const line of wrapText(`Configured: ${printerSettings.paperWidth} | ${printerSettings.connectionType.toUpperCase()}`.replace(/₹/g, 'Rs.'), cols)) builder.line(line);
  builder.line(new Date().toLocaleString('en-IN'));
  builder.divider(cols, '-');

  builder.align('left');
  builder.line('ESC/POS');
  for (const line of wrapText(`Printer Name: ${printerSettings.printerName}`.replace(/₹/g, 'Rs.'), cols)) builder.line(line);
  builder.line('Character Width Test:');
  builder.line('1234567890'.repeat(Math.ceil(cols / 10)).slice(0, cols));
  builder.divider(cols, '-');

  builder.justifyLine('Sample Item A (1x)', 'Rs.150.00', cols);
  builder.justifyLine('Sample Item B (2x)', 'Rs.200.00', cols);
  builder.divider(cols, '=');
  builder.bold(true).justifyLine('TEST TOTAL:', 'Rs.350.00', cols).bold(false);
  builder.divider(cols, '=');

  builder.feed(1);
  builder.align('center');
  builder.line('|' + '-'.repeat(cols - 2) + '|');
  builder.line('PocketBill POS');

  builder.feed(3);
  if (printerSettings.autoCut) {
    builder.cut(false);
  }

  return builder.toBytes();
}

