import { DomainPackConfig } from '@/types/domain-pack';
import { INDUSTRY_PRESETS } from '@/lib/data/industry-presets';

const preset = INDUSTRY_PRESETS.supermarket;

/**
 * Decodes electronic weighing scale EAN-13 barcodes.
 * Standard format: 20 + 5-digit item code + 5-digit weight (grams) + 1 check digit.
 * Example: "2012345015009" -> itemCode: "12345", weight: 1.500 kg (1500 grams).
 */
export function parseScaleBarcode(barcode: string): {
  isScaleBarcode: boolean;
  itemCode?: string;
  weightGrams?: number;
  weightKg?: number;
} {
  const clean = barcode.trim();
  if (!/^20[0-9]{11}$/.test(clean)) {
    return { isScaleBarcode: false };
  }

  const itemCode = clean.substring(2, 7);
  const gramsStr = clean.substring(7, 12);
  const weightGrams = parseInt(gramsStr, 10);

  if (!weightGrams) {
    return { isScaleBarcode: false };
  }

  return {
    isScaleBarcode: true,
    itemCode,
    weightGrams,
    weightKg: Number((weightGrams / 1000).toFixed(3)),
  };
}

// Some legacy scales print an arbitrary suffix. Only verified EAN-13 labels can add stock to a bill.
export function verifiedWeight(code: string) {
  const label = code.trim();
  const result = parseScaleBarcode(label);
  if (!result.isScaleBarcode) return null;
  const sum = Array.from(label).reduce((total, digit, index) => total + Number(digit) * (index % 2 ? 3 : 1), 0);
  return sum % 10 === 0 ? result : null;
}

/**
 * Determines pricing tier based on party type (retail vs wholesale/party rate).
 */
export function getEffectivePricePaise(
  retailPricePaise: number,
  wholesalePricePaise?: number,
  isWholesaleParty: boolean = false
): number {
  if (isWholesaleParty && wholesalePricePaise && wholesalePricePaise > 0) {
    return wholesalePricePaise;
  }
  return retailPricePaise;
}

export const SUPERMARKET_PACK: DomainPackConfig = {
  id: 'supermarket-mart',
  version: 1,
  name: 'Supermarket & Mart',
  description: 'High-speed barcode checkout, multi-aisle categorisation, and FMCG package handling.',
  iconName: 'Store',
  terminology: {
    item: 'Product',
    itemPlural: 'Products',
    customer: 'Shopper / Member',
    customerPlural: 'Shoppers',
    bill: 'Receipt',
    billPlural: 'Receipts',
    stock: 'Aisle Inventory',
    discount: 'Offer / Discount',
    supplier: 'Vendor / FMCG Depo',
    staff: 'Cashier',
    subtotal: 'Subtotal',
    total: 'Total Amount',
    tax: 'GST Tax',
    payment: 'Payment',
  },
  enabledModules: ['billing', 'products', 'customers', 'invoices', 'reports', 'settings'],
  defaultBillingLayout: 'list',
  productFields: [
    { key: 'barcode', label: 'Primary Barcode (EAN-13)', type: 'text', visible: true, required: true },
    { key: 'sku', label: 'SKU / Internal Code', type: 'text', visible: true },
    { key: 'aisle', label: 'Aisle / Shelf Location', type: 'text', visible: true },
    { key: 'mrp', label: 'Printed MRP', type: 'number', visible: true, required: true },
    { key: 'costPrice', label: 'Purchase Cost', type: 'number', visible: true },
    { key: 'hsnSac', label: 'HSN Code', type: 'text', visible: true },
  ],
  customerFields: [
    { key: 'phone', label: 'Loyalty Mobile No.', type: 'text', visible: true, required: false },
    { key: 'memberTier', label: 'Membership Tier', type: 'text', visible: true },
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

