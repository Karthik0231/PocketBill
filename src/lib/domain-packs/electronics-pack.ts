import { DomainPackConfig } from '@/types/domain-pack';
import { INDUSTRY_PRESETS } from '@/lib/data/industry-presets';

const preset = INDUSTRY_PRESETS.electronics;

/**
 * Validates 15-digit IMEI number using the standard Luhn algorithm.
 */
export function isValidImei(imei: string): boolean {
  const clean = imei.trim();
  if (!/^\d{15}$/.test(clean)) return false;

  let sum = 0;
  for (let i = 0; i < 15; i++) {
    let digit = parseInt(clean[i], 10);
    // Double every second digit from right (0-indexed: index 1, 3, 5, 7, 9, 11, 13)
    if (i % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }

  return sum % 10 === 0;
}

export const ELECTRONICS_PACK: DomainPackConfig = {
  id: 'electronics-mobile',
  version: 1,
  name: 'Electronics & Mobile Store',
  description: 'IMEI / Serial tracking, brand warranty registry, accessory checkout, and HSN 85 compliance.',
  iconName: 'Smartphone',
  terminology: {
    item: 'Device / Accessory',
    itemPlural: 'Devices',
    customer: 'Customer',
    customerPlural: 'Customers',
    bill: 'Tax Invoice & Warranty',
    billPlural: 'Invoices',
    stock: 'Unit Serial Stock',
    discount: 'Offer Discount',
    supplier: 'Brand Distributor',
    staff: 'Sales Representative',
    subtotal: 'Device Subtotal',
    total: 'Invoice Total',
    tax: 'GST (18%)',
    payment: 'Payment Mode',
  },
  enabledModules: ['billing', 'products', 'customers', 'invoices', 'reports', 'settings'],
  defaultBillingLayout: 'grid',
  productFields: [
    { key: 'imei', label: 'Primary IMEI (15 Digits)', type: 'text', visible: true },
    { key: 'serialNumber', label: 'Serial Number / S/N', type: 'text', visible: true },
    { key: 'warrantyMonths', label: 'Warranty Period (Months)', type: 'number', visible: true },
    { key: 'brand', label: 'Brand / Make', type: 'text', visible: true },
    { key: 'modelNumber', label: 'Model Number', type: 'text', visible: true },
    { key: 'hsnSac', label: 'HSN Code (8517/8504)', type: 'text', visible: true },
    { key: 'mrp', label: 'Official MRP', type: 'number', visible: true, required: true },
  ],
  customerFields: [
    { key: 'phone', label: 'Customer Mobile (for Warranty SMS)', type: 'text', visible: true, required: true },
    { key: 'gstin', label: 'Customer GSTIN (B2B Tax Credit)', type: 'text', visible: true },
  ],
  defaultUnits: preset.suggestedUnits,
  defaultGstSlabs: [0, 5, 12, 18, 28],
  starterCategories: preset.sampleCategories,
  sampleProducts: (preset.starterProducts || []).map((p) => ({
    name: p.name,
    category: p.category,
    unit: p.unit,
    sellingPricePaise: Math.round(p.sellingPrice * 100),
    gstRate: p.gstRate,
  })),
};

