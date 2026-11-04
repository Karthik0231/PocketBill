import { DomainPackConfig } from '@/types/domain-pack';
import { INDUSTRY_PRESETS } from '@/lib/data/industry-presets';

const kiranaPreset = INDUSTRY_PRESETS.kirana;

export const KIRANA_PACK: DomainPackConfig = {
  id: 'kirana-general',
  version: 1,
  name: 'Kirana & General Store',
  description: 'Provisions, loose grains, packaged FMCG, daily essentials with loose weight & Khata ledger.',
  iconName: 'ShoppingBag',
  terminology: {
    item: 'Item',
    itemPlural: 'Items',
    customer: 'Customer',
    customerPlural: 'Customers',
    bill: 'Bill',
    billPlural: 'Bills',
    stock: 'Stock',
    discount: 'Discount',
    supplier: 'Supplier',
    staff: 'Staff',
    subtotal: 'Subtotal',
    total: 'Grand Total',
    tax: 'GST Tax',
    payment: 'Payment',
  },
  enabledModules: ['billing', 'products', 'customers', 'invoices', 'reports', 'khata', 'settings'],
  defaultBillingLayout: 'grid',
  productFields: [
    { key: 'barcode', label: 'Barcode / EAN', type: 'text', visible: true },
    { key: 'hsnSac', label: 'HSN Code', type: 'text', visible: true },
    { key: 'mrp', label: 'Printed MRP', type: 'number', visible: true },
    { key: 'costPrice', label: 'Purchase / Cost Price', type: 'number', visible: true },
  ],
  customerFields: [
    { key: 'phone', label: 'Mobile Number', type: 'text', visible: true, required: false },
    { key: 'gstin', label: 'GSTIN (15 Digits)', type: 'text', visible: true },
    { key: 'address', label: 'Street Address', type: 'text', visible: true },
  ],
  defaultUnits: kiranaPreset.suggestedUnits,
  defaultGstSlabs: [0, 5, 12, 18, 28],
  starterCategories: kiranaPreset.sampleCategories,
  sampleProducts: (kiranaPreset.starterProducts || []).map((p) => ({
    name: p.name,
    category: p.category,
    unit: p.unit,
    sellingPricePaise: Math.round(p.sellingPrice * 100),
    gstRate: p.gstRate,
  })),
};
