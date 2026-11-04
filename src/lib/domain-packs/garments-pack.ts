import { DomainPackConfig } from '@/types/domain-pack';
import { INDUSTRY_PRESETS } from '@/lib/data/industry-presets';

const preset = INDUSTRY_PRESETS.garments;

export const GARMENT_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '28', '30', '32', '34', '36', '38', '40', '42'];

export function generateGarmentSku(baseCode: string, size: string, color: string): string {
  const cleanBase = baseCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const cleanSize = size.trim().toUpperCase();
  const cleanColor = color.trim().toUpperCase().substring(0, 3);
  return `${cleanBase}-${cleanSize}-${cleanColor}`;
}

export interface GarmentVariantStock {
  size: string;
  color: string;
  sku: string;
  stockQty: number;
}

/**
 * Builds a 2D size-color variant matrix with dedicated SKUs and stock tracking.
 */
export function buildGarmentMatrix(
  baseCode: string,
  sizes: string[],
  colors: string[],
  initialStock: number = 0
): GarmentVariantStock[] {
  const variants: GarmentVariantStock[] = [];
  for (const s of sizes) {
    for (const c of colors) {
      variants.push({
        size: s,
        color: c,
        sku: generateGarmentSku(baseCode, s, c),
        stockQty: initialStock,
      });
    }
  }
  return variants;
}

export const GARMENTS_PACK: DomainPackConfig = {
  id: 'garments-apparel',
  version: 1,
  name: 'Garments & Apparel / Footwear',
  description: 'Size-color inventory matrix, brand management, barcode tags, and season collections.',
  iconName: 'Shirt',
  terminology: {
    item: 'Garment / Style',
    itemPlural: 'Garments',
    customer: 'Customer',
    customerPlural: 'Customers',
    bill: 'Tax Invoice',
    billPlural: 'Tax Invoices',
    stock: 'Size/Color Stock',
    discount: 'Season Discount',
    supplier: 'Manufacturer / Brand',
    staff: 'Sales Executive',
    subtotal: 'Subtotal',
    total: 'Invoice Amount',
    tax: 'GST (5%/12%)',
    payment: 'Payment',
  },
  enabledModules: ['billing', 'products', 'customers', 'invoices', 'reports', 'settings'],
  defaultBillingLayout: 'grid',
  productFields: [
    { key: 'size', label: 'Size (S/M/L/Waist)', type: 'text', visible: true, required: true },
    { key: 'color', label: 'Color / Shade', type: 'text', visible: true, required: true },
    { key: 'brand', label: 'Brand Name', type: 'text', visible: true },
    { key: 'barcode', label: 'Item Tag Barcode', type: 'text', visible: true },
    { key: 'mrp', label: 'Printed Tag MRP', type: 'number', visible: true, required: true },
    { key: 'hsnSac', label: 'HSN (Chapter 61/62/64)', type: 'text', visible: true },
  ],
  customerFields: [
    { key: 'phone', label: 'Mobile Number', type: 'text', visible: true, required: false },
    { key: 'gstin', label: 'Business GSTIN (B2B)', type: 'text', visible: true },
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

