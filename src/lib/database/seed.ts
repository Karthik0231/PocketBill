import { db, DEFAULT_APP_SETTINGS } from './db';
import { Customer, Product } from '@/types/models';

export const SAMPLE_PRODUCTS: Omit<Product, 'id'>[] = [
  {
    name: 'Arabica Roasted Coffee Beans (500g)',
    sku: 'COF-500',
    barcode: '8901234567890',
    category: 'Beverages',
    unit: 'pkt',
    sellingPrice: 650,
    costPrice: 420,
    gstRate: 5,
    pricingType: 'exclusive',
    hsnSac: '0901',
    stockQuantity: 45,
    lowStockThreshold: 10,
    description: 'Freshly roasted single origin beans',
    isActive: true,
    isFavorite: true,
    trackInventory: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    name: 'Organic Raw Forest Honey (1kg)',
    sku: 'HNY-1000',
    barcode: '8901234567891',
    category: 'Groceries',
    unit: 'kg',
    sellingPrice: 850,
    costPrice: 550,
    gstRate: 5,
    pricingType: 'exclusive',
    hsnSac: '0409',
    stockQuantity: 28,
    lowStockThreshold: 8,
    description: 'Unprocessed pure wildflower honey',
    isActive: true,
    isFavorite: true,
    trackInventory: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    name: 'Cold Pressed Virgin Coconut Oil (1L)',
    sku: 'OIL-1000',
    barcode: '8901234567892',
    category: 'Groceries',
    unit: 'ltr',
    sellingPrice: 420,
    costPrice: 290,
    gstRate: 5,
    pricingType: 'exclusive',
    hsnSac: '1513',
    stockQuantity: 36,
    lowStockThreshold: 12,
    description: '100% natural wooden cold pressed',
    isActive: true,
    isFavorite: true,
    trackInventory: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    name: 'Premium California Almonds (500g)',
    sku: 'ALM-500',
    barcode: '8901234567893',
    category: 'Dry Fruits',
    unit: 'pkt',
    sellingPrice: 520,
    costPrice: 380,
    gstRate: 12,
    pricingType: 'exclusive',
    hsnSac: '0802',
    stockQuantity: 50,
    lowStockThreshold: 15,
    description: 'Jumbo grade hand-picked almonds',
    isActive: true,
    isFavorite: true,
    trackInventory: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    name: 'Belgian Dark Chocolate Bar (100g)',
    sku: 'CHO-100',
    barcode: '8901234567894',
    category: 'Confectionery',
    unit: 'pcs',
    sellingPrice: 240,
    costPrice: 150,
    gstRate: 18,
    pricingType: 'inclusive',
    hsnSac: '1806',
    stockQuantity: 65,
    lowStockThreshold: 20,
    description: '70% cocoa luxury artisanal bar',
    isActive: true,
    isFavorite: true,
    trackInventory: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    name: 'Stainless Steel Water Flask (750ml)',
    sku: 'FLK-750',
    barcode: '8901234567895',
    category: 'Home & Kitchen',
    unit: 'pcs',
    sellingPrice: 990,
    costPrice: 600,
    gstRate: 18,
    pricingType: 'exclusive',
    hsnSac: '7323',
    stockQuantity: 18,
    lowStockThreshold: 5,
    description: 'Double walled insulated flask',
    isActive: true,
    isFavorite: false,
    trackInventory: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    name: 'Eco Cotton Tote Bag',
    sku: 'TOT-01',
    barcode: '8901234567896',
    category: 'Accessories',
    unit: 'pcs',
    sellingPrice: 150,
    costPrice: 70,
    gstRate: 5,
    pricingType: 'inclusive',
    hsnSac: '4202',
    stockQuantity: 120,
    lowStockThreshold: 25,
    description: 'Reusable heavy canvas bag',
    isActive: true,
    isFavorite: false,
    trackInventory: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    name: 'Gift Packaging & Greeting Box',
    sku: 'BOX-GFT',
    barcode: '8901234567897',
    category: 'Packaging',
    unit: 'box',
    sellingPrice: 95,
    costPrice: 40,
    gstRate: 12,
    pricingType: 'exclusive',
    hsnSac: '4819',
    stockQuantity: 80,
    lowStockThreshold: 20,
    description: 'Luxury gold embossed gift packaging',
    isActive: true,
    isFavorite: false,
    trackInventory: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

export const SAMPLE_CUSTOMERS: Omit<Customer, 'id'>[] = [
  {
    name: 'Rajesh Sharma',
    phone: '+91 98200 11223',
    email: 'rajesh.sharma@example.com',
    address: 'Flat 402, Green Acres, Bandra West',
    city: 'Mumbai',
    state: 'Maharashtra',
    gstin: '27AABCU9603R1ZM',
    notes: 'Regular customer, prefers WhatsApp bills',
    totalPurchases: 14850,
    outstandingBalance: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    name: 'Priya Patel',
    phone: '+91 98199 44556',
    email: 'priya.patel@example.com',
    address: 'B-14 Silver Oak, Juhu',
    city: 'Mumbai',
    state: 'Maharashtra',
    notes: 'Orders coffee and honey regularly',
    totalPurchases: 8200,
    outstandingBalance: 450,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    name: 'Ananya Enterprises',
    phone: '+91 98450 77889',
    email: 'accounts@ananyaenterprises.in',
    address: 'Tech Park, Whitefield',
    city: 'Bengaluru',
    state: 'Karnataka',
    gstin: '29AABCA1234D1ZE',
    notes: 'Interstate B2B client (IGST applicable)',
    totalPurchases: 32400,
    outstandingBalance: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

export async function initializeDatabase(): Promise<void> {
  const settingsCount = await db.settings.count();
  if (settingsCount === 0) {
    await db.settings.put(DEFAULT_APP_SETTINGS);
  }

  const productsCount = await db.products.count();
  if (productsCount === 0) {
    await db.products.bulkAdd(SAMPLE_PRODUCTS as Product[]);
  }

  const customersCount = await db.customers.count();
  if (customersCount === 0) {
    await db.customers.bulkAdd(SAMPLE_CUSTOMERS as Customer[]);
  }
}

export async function clearDemoData(): Promise<void> {
  await db.transaction('rw', [db.products, db.customers, db.invoices, db.stockMovements, db.drafts], async () => {
    await db.products.clear();
    await db.customers.clear();
    await db.invoices.clear();
    await db.stockMovements.clear();
    await db.drafts.clear();
  });
}

export async function resetDatabase(): Promise<void> {
  await db.transaction('rw', [db.products, db.customers, db.invoices, db.stockMovements, db.settings, db.drafts], async () => {
    await db.products.clear();
    await db.customers.clear();
    await db.invoices.clear();
    await db.stockMovements.clear();
    await db.settings.clear();
    await db.drafts.clear();
    await db.settings.put(DEFAULT_APP_SETTINGS);
  });
}

