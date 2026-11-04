import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { db } from '../db';
import { Product, Customer, Invoice } from '@/types/models';
import { exportDatabaseToJson, restoreDatabaseFromJson } from '../../export/json-backup';

describe('PocketBill 2.0 Large-Data Performance & Stress Evaluation', () => {
  it('handles 5,000 products: insertion, search, and pagination within acceptable latency', async () => {
    await db.products.clear();

    const syntheticProducts: Product[] = [];
    const categories = ['Grocery', 'Dairy', 'Snacks', 'Beverages', 'Personal Care'];

    for (let i = 1; i <= 5000; i++) {
      syntheticProducts.push({
        id: i,
        name: `Item ${i} Super Fine Quality`,
        sku: `SKU-${100000 + i}`,
        barcode: `8901000${String(i).padStart(6, '0')}`,
        category: categories[i % categories.length],
        sellingPrice: 10 + (i % 500),
        mrp: 15 + (i % 500),
        unit: 'pcs',
        gstRate: (i % 3 === 0 ? 18 : i % 2 === 0 ? 12 : 5) as any,
        pricingType: 'inclusive',
        isActive: true,
        isFavorite: i <= 20,
        trackInventory: true,
        stockQuantity: 100,
        lowStockThreshold: 10,
        createdAt: '2026-11-03',
        updatedAt: '2026-11-03',
      });
    }

    const t0 = performance.now();
    await db.products.bulkAdd(syntheticProducts);
    const insertTime = performance.now() - t0;
    expect(insertTime).toBeLessThan(5000); // 5000 bulk add with compound indexes in fake-indexeddb under 5s

    const count = await db.products.count();
    expect(count).toBe(5000);

    // Test indexed lookup by barcode
    const tSearch = performance.now();
    const found = await db.products.where('barcode').equals('8901000002500').first();
    const searchTime = performance.now() - tSearch;
    expect(found).toBeDefined();
    expect(found?.name).toBe('Item 2500 Super Fine Quality');
    expect(searchTime).toBeLessThan(50); // Direct index lookup sub-50ms

    // Test pagination (page 10, offset 450, limit 50)
    const tPage = performance.now();
    const pageItems = await db.products.offset(450).limit(50).toArray();
    const pageTime = performance.now() - tPage;
    expect(pageItems.length).toBe(50);
    expect(pageTime).toBeLessThan(50);
  });

  it('handles 10,000 invoices: range queries and recent transactions without memory exhaustion', async () => {
    await db.invoices.clear();

    const syntheticInvoices: Invoice[] = [];
    const baseDate = new Date('2026-11-03');

    for (let i = 1; i <= 10000; i++) {
      // spread over 100 days
      const d = new Date(baseDate);
      d.setDate(d.getDate() - (i % 100));
      const dateStr = d.toISOString().split('T')[0];

      syntheticInvoices.push({
        id: i,
        invoiceNumber: `INV-2026-${String(i).padStart(6, '0')}`,
        date: dateStr,
        time: '12:00:00',
        createdAt: d.toISOString(),
        updatedAt: d.toISOString(),
        status: i % 200 === 0 ? 'cancelled' : 'finalized',
        customerName: `Customer ${i % 500}`,
        isInterState: false,
        billDiscountType: 'percentage',
        billDiscountValue: 0,
        deliveryChargePaise: 0,
        packagingChargePaise: 0,
        serviceChargePaise: 0,
        autoRoundOff: true,
        subtotalGrossPaise: 10000,
        totalLineDiscountsPaise: 0,
        billDiscountPaise: 0,
        totalDiscountPaise: 0,
        taxableTotalPaise: 9524,
        cgstTotalPaise: 238,
        sgstTotalPaise: 238,
        igstTotalPaise: 0,
        taxTotalPaise: 476,
        additionalChargesPaise: 0,
        roundOffPaise: 0,
        grandTotalPaise: 10000,
        taxSummary: [],
        items: [],
        payments: [{ id: `p-${i}`, method: 'cash', amountPaise: 10000, date: dateStr }],
        totalPaidPaise: 10000,
        balanceDuePaise: 0,
        changeReturnedPaise: 0,
        paymentStatus: 'paid',
      });
    }

    const t0 = performance.now();
    await db.invoices.bulkAdd(syntheticInvoices);
    const insertTime = performance.now() - t0;
    expect(insertTime).toBeLessThan(5000);

    const count = await db.invoices.count();
    expect(count).toBe(10000);

    // Test single-day report query (indexed 'date')
    const tDay = performance.now();
    const todayInvoices = await db.invoices.where('date').equals('2026-11-03').toArray();
    const dayTime = performance.now() - tDay;
    expect(todayInvoices.length).toBe(100); // 10000 / 100 days = 100
    expect(dayTime).toBeLessThan(50);

    // Test recent 5 invoices query using primary key index
    const tRecent = performance.now();
    const recent = await db.invoices.orderBy('id').reverse().limit(5).toArray();
    const recentTime = performance.now() - tRecent;
    expect(recent.length).toBe(5);
    expect(recent[0].id).toBe(10000);
    expect(recentTime).toBeLessThan(50);
  });

  it('handles 5,000 customers: search and balance queries', async () => {
    await db.customers.clear();

    const syntheticCustomers: Customer[] = [];
    for (let i = 1; i <= 5000; i++) {
      syntheticCustomers.push({
        id: i,
        name: `Customer Name ${i}`,
        phone: `98000${String(i).padStart(5, '0')}`,
        gstin: i % 10 === 0 ? `29AAAAA0000A1Z${i % 9}` : undefined,
        totalPurchases: (i * 100) % 50000,
        outstandingBalance: i % 5 === 0 ? 500 : 0,
        createdAt: '2026-11-03',
        updatedAt: '2026-11-03',
      });
    }

    await db.customers.bulkAdd(syntheticCustomers);
    const count = await db.customers.count();
    expect(count).toBe(5000);

    // Test indexed phone search
    const tPhone = performance.now();
    const found = await db.customers.where('phone').equals('9800002500').first();
    const phoneTime = performance.now() - tPhone;
    expect(found).toBeDefined();
    expect(found?.name).toBe('Customer Name 2500');
    expect(phoneTime).toBeLessThan(50);
  });

  it('exports and restores dataset with preserved relationships and IDs', async () => {
    const backupJson = await exportDatabaseToJson();
    expect(backupJson).toBeDefined();

    const parsed = JSON.parse(backupJson);
    expect(parsed.version).toBe(db.verno);
    expect(parsed.data.products.length).toBe(5000);
    expect(parsed.data.invoices.length).toBe(10000);
    expect(parsed.data.customers.length).toBe(5000);

    // Test atomic restore
    const tRestore = performance.now();
    const result = await restoreDatabaseFromJson(backupJson);
    const restoreTime = performance.now() - tRestore;
    expect(result.success).toBe(true);
    expect(restoreTime).toBeLessThan(10000); // 20,000 records restored under 10s in Node fake-indexeddb

    // Verify record IDs preserved
    const p1 = await db.products.get(1);
    expect(p1?.id).toBe(1);
    expect(p1?.name).toContain('Item 1');

    const inv1 = await db.invoices.get(1);
    expect(inv1?.id).toBe(1);
    expect(inv1?.invoiceNumber).toBe('INV-2026-000001');
  }, 30000);
});
