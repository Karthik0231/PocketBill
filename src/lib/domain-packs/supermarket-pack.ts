import { DomainPackConfig } from '@/types/domain-pack';
import { INDUSTRY_PRESETS } from '@/lib/data/industry-presets';

const preset = INDUSTRY_PRESETS.supermarket;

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

