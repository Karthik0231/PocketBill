import { DomainPackConfig } from '@/types/domain-pack';
import { INDUSTRY_PRESETS } from '@/lib/data/industry-presets';

const preset = INDUSTRY_PRESETS.pharmacy;

export interface MedicineBatch {
  batchNumber: string;
  expiryDate: string; // YYYY-MM
  mrpPaise: number;
  stockQuantity: number;
}

/**
 * FEFO (First-Expiry-First-Out) batch sorting algorithm.
 * Sorts batches ascending by expiry date so earliest expiring batch is sold first.
 */
export function sortBatchesByFefo<T extends { expiryDate: string }>(batches: T[]): T[] {
  return [...batches].sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
}

export const PHARMACY_PACK: DomainPackConfig = {
  id: 'pharmacy-retail',
  version: 1,
  name: 'Pharmacy & Medical Store',
  description: 'First-Expiry-First-Out (FEFO), batch tracking, expiry alerts, and Schedule H prescription compliance.',
  iconName: 'PlusSquare',
  terminology: {
    item: 'Medicine',
    itemPlural: 'Medicines',
    customer: 'Patient / Customer',
    customerPlural: 'Patients',
    bill: 'Tax Invoice',
    billPlural: 'Tax Invoices',
    stock: 'Batch Stock',
    discount: 'Discount',
    supplier: 'Distributor / C&F',
    staff: 'Pharmacist',
    subtotal: 'Subtotal',
    total: 'Grand Total',
    tax: 'GST Tax',
    payment: 'Payment',
  },
  enabledModules: ['billing', 'products', 'customers', 'invoices', 'reports', 'settings'],
  defaultBillingLayout: 'list',
  productFields: [
    { key: 'barcode', label: 'EAN / GTIN Barcode', type: 'text', visible: true },
    { key: 'batchNumber', label: 'Batch No.', type: 'text', visible: true, required: true },
    { key: 'expiryDate', label: 'Expiry (MM/YY)', type: 'text', visible: true, required: true },
    { key: 'scheduleH', label: 'Schedule H / H1 Drug', type: 'boolean', visible: true },
    { key: 'saltComposition', label: 'Generic / Salt Formula', type: 'text', visible: true },
    { key: 'hsnSac', label: 'HSN (Chapter 30)', type: 'text', visible: true },
    { key: 'mrp', label: 'Printed MRP', type: 'number', visible: true },
  ],
  customerFields: [
    { key: 'phone', label: 'Patient Mobile Number', type: 'text', visible: true, required: false },
    { key: 'doctorName', label: 'Prescribing Doctor / Reg. No.', type: 'text', visible: true },
    { key: 'address', label: 'Address', type: 'text', visible: true },
  ],
  defaultUnits: preset.suggestedUnits,
  defaultGstSlabs: [0, 5, 12, 18],
  starterCategories: preset.sampleCategories,
  sampleProducts: (preset.starterProducts || []).map((p) => ({
    name: p.name,
    category: p.category,
    unit: p.unit,
    sellingPricePaise: Math.round(p.sellingPrice * 100),
    gstRate: p.gstRate,
  })),
};

