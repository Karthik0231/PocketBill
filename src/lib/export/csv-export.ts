import { Invoice, Product } from '@/types/models';
import { toRupees } from '../calculations/money';
import { downloadFile } from './json-backup';

export function exportInvoicesToCsv(invoices: Invoice[]): void {
  const headers = [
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

  const rows = invoices.map((inv) => [
    inv.invoiceNumber,
    inv.date,
    inv.time,
    `"${(inv.customerName || 'Walk-in').replace(/"/g, '""')}"`,
    inv.customerPhone || '',
    inv.customerGstin || '',
    inv.status,
    inv.paymentStatus,
    toRupees(inv.taxableTotalPaise).toFixed(2),
    toRupees(inv.cgstTotalPaise).toFixed(2),
    toRupees(inv.sgstTotalPaise).toFixed(2),
    toRupees(inv.igstTotalPaise).toFixed(2),
    toRupees(inv.taxTotalPaise).toFixed(2),
    toRupees(inv.totalDiscountPaise).toFixed(2),
    toRupees(inv.roundOffPaise).toFixed(2),
    toRupees(inv.grandTotalPaise).toFixed(2),
    toRupees(inv.totalPaidPaise).toFixed(2),
    toRupees(inv.balanceDuePaise).toFixed(2),
  ]);

  const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
  downloadFile(csvContent, `PocketBill_Invoices_${new Date().toISOString().split('T')[0]}.csv`, 'text/csv;charset=utf-8;');
}

export function exportProductsToCsv(products: Product[]): void {
  const headers = [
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

  const rows = products.map((p) => [
    `"${p.name.replace(/"/g, '""')}"`,
    p.sku || '',
    p.barcode || '',
    `"${(p.category || '').replace(/"/g, '""')}"`,
    p.unit,
    p.sellingPrice.toFixed(2),
    p.costPrice ? p.costPrice.toFixed(2) : '',
    p.gstRate,
    p.pricingType,
    p.hsnSac || '',
    p.stockQuantity,
    p.trackInventory ? 'Yes' : 'No',
    p.isActive ? 'Active' : 'Inactive',
  ]);

  const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
  downloadFile(csvContent, `PocketBill_Products_${new Date().toISOString().split('T')[0]}.csv`, 'text/csv;charset=utf-8;');
}

