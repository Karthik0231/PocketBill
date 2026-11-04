import { DomainPackConfig } from '@/types/domain-pack';
import { MedicineBatch, ScheduleHEntry } from '@/types/models';
export type { MedicineBatch, ScheduleHEntry };
import { INDUSTRY_PRESETS } from '@/lib/data/industry-presets';

const preset = INDUSTRY_PRESETS.pharmacy;

/**
 * FEFO (First-Expiry-First-Out) batch sorting algorithm.
 * Sorts batches ascending by expiry date so earliest expiring batch is sold first.
 */
export function sortBatchesByFefo<T extends { expiryDate: string }>(batches: T[]): T[] {
  return [...batches].sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
}

export const sortBatchesFefo = sortBatchesByFefo;

export type ExpiryAlertLevel = 'expired' | 'critical_30' | 'warning_60' | 'notice_90' | 'valid';

/**
 * Calculates expiry alerts based on 30, 60, and 90 day thresholds.
 */
export function getExpiryAlertLevel(expiryYearMonth: string, referenceDate = new Date()): {
  level: ExpiryAlertLevel;
  daysRemaining: number;
  label: string;
} {
  if (!expiryYearMonth || !expiryYearMonth.includes('-')) {
    return { level: 'valid', daysRemaining: 999, label: 'Valid' };
  }

  const [yearStr, monthStr] = expiryYearMonth.split('-');
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthStr, 10);

  // Expiry is end of the indicated month
  const expiryDate = new Date(year, month, 0, 23, 59, 59);
  const diffMs = expiryDate.getTime() - referenceDate.getTime();
  const daysRemaining = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (daysRemaining < 0) {
    return { level: 'expired', daysRemaining, label: 'Expired' };
  }
  if (daysRemaining <= 30) {
    return { level: 'critical_30', daysRemaining, label: 'Expires within 30 days' };
  }
  if (daysRemaining <= 60) {
    return { level: 'warning_60', daysRemaining, label: 'Expires within 60 days' };
  }
  if (daysRemaining <= 90) {
    return { level: 'notice_90', daysRemaining, label: 'Expires within 90 days' };
  }
  return { level: 'valid', daysRemaining, label: 'Valid Stock' };
}

/**
 * Calculates loose unit price from strip pack size using integer math only.
 */
export function calculateLooseUnitPricePaise(stripPricePaise: number, stripPackSize: number): number {
  if (stripPackSize <= 0 || stripPricePaise <= 0) return 0;
  return Math.floor(stripPricePaise / stripPackSize);
}

/**
 * Converts strips to loose tablets/capsules or vice versa.
 */
export function calculateStripUnits(stripQuantity: number, tabletsPerStrip: number): {
  totalTablets: number;
  stripFormatted: string;
} {
  const safeStrips = Math.max(0, stripQuantity);
  const safePerStrip = Math.max(1, tabletsPerStrip);
  const totalTablets = Math.round(safeStrips * safePerStrip);
  return {
    totalTablets,
    stripFormatted: `${safeStrips} strip(s) (${totalTablets} tablets)`,
  };
}

export const SCHEDULE_H_STATUTORY_WARNING =
  'Prescription drug - schedule H/H1 warning: to be sold by retail on the prescription of a registered medical practitioner only';

/**
 * Formats statutory Schedule H / H1 register print layout.
 */
export function formatScheduleHPrintText(entries: ScheduleHEntry[]): string {
  const lines: string[] = [];
  lines.push('================================================================================');
  lines.push('             SCHEDULE H / H1 PRESCRIPTION DRUG REGISTER (FORM 35)               ');
  lines.push('         Statutory compliance under Drugs and Cosmetics Rules, 1945             ');
  lines.push(`   ${SCHEDULE_H_STATUTORY_WARNING}`);
  lines.push('================================================================================');
  lines.push('DATE       PATIENT & ADDRESS    DOCTOR          DRUG & BATCH                QTY');
  lines.push('--------------------------------------------------------------------------------');

  for (const e of entries) {
    const d = e.date.slice(0, 10).padEnd(10, ' ');
    const patientInfo = `${e.patientName || 'Unknown'}${e.patientAddress ? `, ${e.patientAddress}` : ''}`.slice(0, 20).padEnd(20, ' ');
    const doc = (e.doctorName || 'Dr. Self').slice(0, 15).padEnd(15, ' ');
    const drugInfo = `${e.medicineName || 'Medicine'}${e.batchNumber ? ` (${e.batchNumber})` : ''}`.slice(0, 27).padEnd(27, ' ');
    const q = `${e.quantity} ${e.unit || 'pcs'}`.padStart(5, ' ');
    lines.push(`${d} ${patientInfo} ${doc} ${drugInfo} ${q}`);
  }

  lines.push('================================================================================');
  return lines.join('\n');
}

export const PHARMACY_PACK: DomainPackConfig = {
  id: 'pharmacy-retail',
  version: 1,
  name: 'Pharmacy & Medical Store',
  description: 'First-Expiry-First-Out (FEFO), batch tracking, expiry alerts (30/60/90), and Schedule H register.',
  iconName: 'PlusSquare',
  terminology: {
    item: 'Medicine',
    itemPlural: 'Medicines',
    customer: 'Patient',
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
    { key: 'expiryDate', label: 'Expiry (YYYY-MM)', type: 'text', visible: true, required: true },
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
