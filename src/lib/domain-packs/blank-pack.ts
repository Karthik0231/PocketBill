import { DomainPackConfig } from '@/types/domain-pack';

export const BLANK_PACK: DomainPackConfig = {
  id: 'blank-custom',
  version: 1,
  name: 'Blank Custom',
  description: 'Clean slate with generic terminology, zero starter products, and flexible customization.',
  iconName: 'Sliders',
  terminology: {
    item: 'Product',
    itemPlural: 'Products',
    customer: 'Customer',
    customerPlural: 'Customers',
    bill: 'Invoice',
    billPlural: 'Invoices',
    stock: 'Inventory',
    discount: 'Discount',
    supplier: 'Supplier',
    staff: 'Employee',
    subtotal: 'Subtotal',
    total: 'Grand Total',
    tax: 'Tax',
    payment: 'Payment',
  },
  enabledModules: ['billing', 'products', 'customers', 'invoices', 'reports', 'settings'],
  defaultBillingLayout: 'grid',
  productFields: [
    { key: 'barcode', label: 'Item Code / Barcode', type: 'text', visible: true },
    { key: 'mrp', label: 'MRP', type: 'number', visible: true },
  ],
  customerFields: [
    { key: 'phone', label: 'Phone', type: 'text', visible: true },
  ],
  defaultUnits: ['pcs', 'box', 'kg', 'ltr', 'hr'],
  defaultGstSlabs: [0, 5, 12, 18, 28],
  starterCategories: ['General'],
  sampleProducts: [],
};

