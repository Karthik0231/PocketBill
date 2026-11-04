import { DomainPackConfig } from '@/types/domain-pack';
import { INDUSTRY_PRESETS } from '@/lib/data/industry-presets';

const preset = INDUSTRY_PRESETS.hardware;

/**
 * Calculates fractional price in integer paise without floating point representation errors.
 * Example: 2.5 meters of cable at 4500 paise/meter -> 11250 paise.
 */
export function calculateFractionalPrice(unitPricePaise: number, quantity: number): number {
  if (!Number.isFinite(unitPricePaise) || !Number.isFinite(quantity) || quantity <= 0) return 0;
  return Math.round(unitPricePaise * quantity);
}

/**
 * Calculates cutting waste for wire, pipe, or rod when cutting standard stock lengths.
 * E.g., standard pipe 6.0m, requested cuts: 4 pieces of 1.4m = 5.6m used, 0.4m scrap/offcut waste.
 */
export function calculateCuttingWaste(
  stockLength: number,
  cutPieces: { length: number; count: number }[]
): { totalUsed: number; remainingOffcut: number; wastePercentage: number } {
  let totalUsed = 0;
  for (const piece of cutPieces) {
    totalUsed += piece.length * piece.count;
  }
  const remainingOffcut = Math.max(0, Number((stockLength - totalUsed).toFixed(3)));
  const wastePercentage = stockLength > 0 ? Number(((remainingOffcut / stockLength) * 100).toFixed(1)) : 0;
  return { totalUsed, remainingOffcut, wastePercentage };
}

export const HARDWARE_PACK: DomainPackConfig = {
  id: 'hardware-electrical',
  version: 1,
  name: 'Hardware, Paints & Electrical',
  description: 'Fractional dimensions (meters/feet/kg), contractor Khata ledger, bundle cuts, and industrial fittings.',
  iconName: 'Wrench',
  terminology: {
    item: 'Material / Fitting',
    itemPlural: 'Materials',
    customer: 'Contractor / Customer',
    customerPlural: 'Contractors',
    bill: 'Challan / Bill',
    billPlural: 'Bills',
    stock: 'Yard & Shelf Stock',
    discount: 'Trade Discount',
    supplier: 'Manufacturer / Depot',
    staff: 'Counter Staff',
    subtotal: 'Material Subtotal',
    total: 'Challan Total',
    tax: 'GST (18%/28%)',
    payment: 'Payment',
  },
  enabledModules: ['billing', 'products', 'customers', 'invoices', 'reports', 'khata', 'settings'],
  defaultBillingLayout: 'list',
  productFields: [
    { key: 'specification', label: 'Size / Gauge / Rating', type: 'text', visible: true },
    { key: 'brand', label: 'Brand / Manufacturer', type: 'text', visible: true },
    { key: 'hsnSac', label: 'HSN (Chapter 72/73/84/85)', type: 'text', visible: true },
    { key: 'costPrice', label: 'Purchase Cost per Unit', type: 'number', visible: true },
  ],
  customerFields: [
    { key: 'phone', label: 'Contractor Mobile', type: 'text', visible: true, required: false },
    { key: 'gstin', label: 'Contractor GSTIN', type: 'text', visible: true },
    { key: 'address', label: 'Site / Delivery Address', type: 'text', visible: true },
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

