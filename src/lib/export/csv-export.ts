import { Invoice, Product } from '@/types/models';
import { formatPaiseToRupeeString } from '../calculations/money';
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

  const rows = products.map((p) => {
    const sPaise = p.sellingPricePaise ?? Math.round(p.sellingPrice * 100);
    const cPaise = p.costPricePaise ?? (p.costPrice ? Math.round(p.costPrice * 100) : undefined);
    return [
      `"${p.name.replace(/"/g, '""')}"`,
      p.sku || '',
      p.barcode || '',
      `"${(p.category || '').replace(/"/g, '""')}"`,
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
  });

  const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
  downloadFile(csvContent, `PocketBill_Products_${new Date().toISOString().split('T')[0]}.csv`, 'text/csv;charset=utf-8;');
}

