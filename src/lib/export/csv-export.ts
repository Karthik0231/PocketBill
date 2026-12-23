import { db } from '@/lib/database/db';
import type { Table } from 'dexie';
import { Invoice, Product } from '@/types/models';
import { formatPaiseToRupeeString } from '../calculations/money';
import { downloadFile } from './json-backup';

const invHeaders = [
    'Invoice Number',
    'Date',
    'Time',
    'Customer Name',
    'Customer Phone',
    'Customer GSTIN',
    'Status',
    'Payment Status',
    'Taxable (₹)',
    'CGST (₹)',
    'SGST (₹)',
    'IGST (₹)',
    'Total Tax (₹)',
    'Discounts (₹)',
    'Round Off (₹)',
    'Grand Total (₹)',
    'Paid (₹)',
    'Balance Due (₹)',
  ];
const invRow = (inv: Invoice) => [
    inv.invoiceNumber,
    inv.date,
    inv.time,
    (inv.customerName || 'Walk-in'),
    inv.customerPhone || '',
    inv.customerGstin || '',
    inv.status,
    inv.paymentStatus,
    formatPaiseToRupeeString(inv.taxableTotalPaise),
    formatPaiseToRupeeString(inv.cgstTotalPaise),
    formatPaiseToRupeeString(inv.sgstTotalPaise),
    formatPaiseToRupeeString(inv.igstTotalPaise),
    formatPaiseToRupeeString(inv.taxTotalPaise),
    formatPaiseToRupeeString(inv.totalDiscountPaise),
    formatPaiseToRupeeString(inv.roundOffPaise),
    formatPaiseToRupeeString(inv.grandTotalPaise),
    formatPaiseToRupeeString(inv.totalPaidPaise),
    formatPaiseToRupeeString(inv.balanceDuePaise),
  ];

export function exportInvoicesToCsv(rows: Invoice[]): void {
  downloadFile(csvPart(invHeaders, rows.map(invRow)), fileName('Invoices'), csvType);
}


const pHeaders = [
    'Product Name',
    'SKU',
    'Barcode',
    'Category',
    'Unit',
    'Selling Price (₹)',
    'Cost Price (₹)',
    'GST Rate (%)',
    'Pricing Type',
    'HSN/SAC',
    'Stock Qty',
    'Track Inventory',
    'Is Active',
  ];
const pRow = (p: Product) => {
    const sPaise = p.sellingPricePaise ?? Math.round(p.sellingPrice * 100);
    const cPaise = p.costPricePaise ?? (p.costPrice ? Math.round(p.costPrice * 100) : undefined);
    return [
    p.name,
      p.sku || '',
      p.barcode || '',
    (p.category || ''),
      p.unit,
      formatPaiseToRupeeString(sPaise),
      cPaise !== undefined ? formatPaiseToRupeeString(cPaise) : '',
      p.gstRate,
      p.pricingType,
      p.hsnSac || '',
      p.stockQuantity,
      p.trackInventory ? 'Yes' : 'No',
      p.isActive ? 'Active' : 'Inactive',
    ];
  };

export function exportProductsToCsv(rows: Product[]): void {
  downloadFile(csvPart(pHeaders, rows.map(pRow)), fileName('Products'), csvType);
}



const csvType = 'text/csv;charset=utf-8;';
const fileName = (kind: string) => 'PocketBill_' + kind + '_' + new Date().toISOString().slice(0, 10) + '.csv';

export function csvCell(value: unknown) {
  const text = String(value ?? '');
  if (typeof value !== 'string' || /^-?\d+(?:\.\d+)?$/.test(text)) return text;
  const safe = /^\s*[=+@-]/.test(text) ? "'" + text : text;
  return '"' + safe.replace(/"/g, '""') + '"';
}

function csvPart(headers: string[], rows: unknown[][]) {
  return [headers.join(','), ...rows.map(row => row.map(csvCell).join(','))].join('\r\n');
}

// A single read transaction keeps concurrent writes out of the export snapshot.
// Only one batch of full database records is retained while building the file.
async function collectCsv<T extends { id?: number }>(
  table: Table<T, number>, headers: string[], row: (record: T) => unknown[]
) {
  return db.transaction('r', table, async () => {
    const parts: Blob[] = [];
    let last: number | undefined;
    let count = 0;
    while (true) {
      const source = last === undefined ? table.toCollection() : table.where('id').above(last);
      const batch: T[] = await source.limit(500).toArray();
      if (!batch.length) break;
      parts.push(new Blob([csvPart(count ? [] : headers, batch.map(row))]));
      count += batch.length;
      last = batch[batch.length - 1].id!;
      if (batch.length < 500) break;
    }
    return { count, file: new Blob(parts, { type: csvType }) };
  });
}

export async function exportRegister(kind: 'Invoices' | 'Products') {
  const result = kind === 'Invoices'
    ? await collectCsv(db.invoices, invHeaders, invRow)
    : await collectCsv(db.products, pHeaders, pRow);
  if (result.count) downloadFile(result.file, fileName(kind), csvType);
  return result.count;
}
