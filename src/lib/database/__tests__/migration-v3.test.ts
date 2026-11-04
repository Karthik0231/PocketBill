import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import Dexie from 'dexie';
import { db } from '../db';

describe('Block 2 (P3): Dexie v3 Integer Paise Migration and Schema Integrity', () => {
  it('has Dexie database initialized with version 3 schema and compound indexes', () => {
    expect(db.verno).toBeGreaterThanOrEqual(3);

    // Verify compound indexes exist on products
    const productTable = db.products;
    const productIndexNames = productTable.schema.indexes.map((idx) => idx.name);
    expect(productIndexNames).toContain('sellingPricePaise');
    expect(productIndexNames).toContain('[category+name]');
    expect(productIndexNames).toContain('[isActive+category]');

    // Verify compound indexes on invoices
    const invoiceTable = db.invoices;
    const invoiceIndexNames = invoiceTable.schema.indexes.map((idx) => idx.name);
    expect(invoiceIndexNames).toContain('[customerId+date]');
    expect(invoiceIndexNames).toContain('[status+date]');
  });

  it('accurately converts legacy float prices to integer paise during migration without loss', async () => {
    // Create an isolated Dexie test DB simulating v2 schema
    const testDbName = 'PocketBill_Migration_Test_' + Date.now();
    const testDb = new Dexie(testDbName);

    // Define v2 schema
    testDb.version(2).stores({
      products: '++id, name, sellingPrice, category',
      customers: '++id, name, outstandingBalance',
    });

    await testDb.open();

    // Seed v2 data with floats
    await testDb.table('products').bulkAdd([
      { id: 1, name: 'Sample Item 1', sellingPrice: 42.5, costPrice: 35.25, mrp: 50.0 },
      { id: 2, name: 'Sample Item 2', sellingPrice: 199.99, costPrice: 150.0, mrp: 250.0 },
      { id: 3, name: 'Sample Item 3', sellingPrice: 0.5, costPrice: 0.25, mrp: 1.0 },
    ]);

    await testDb.table('customers').bulkAdd([
      { id: 1, name: 'Ramesh Patel', outstandingBalance: 1250.75, totalPurchases: 5000.5 },
      { id: 2, name: 'Suresh Kumar', outstandingBalance: 0, totalPurchases: 100 },
    ]);

    testDb.close();

    // Now open with v3 upgrade step
    const upgradeDb = new Dexie(testDbName);
    upgradeDb.version(2).stores({
      products: '++id, name, sellingPrice, category',
      customers: '++id, name, outstandingBalance',
    });

    upgradeDb
      .version(3)
      .stores({
        products: '++id, name, sellingPricePaise, [category+name]',
        customers: '++id, name, outstandingBalancePaise',
      })
      .upgrade(async (tx) => {
        const productsTable = tx.table('products');
        await productsTable.toCollection().modify((product: any) => {
          if (product.sellingPrice !== undefined && product.sellingPricePaise === undefined) {
            product.sellingPricePaise = Math.round(Number(product.sellingPrice) * 100);
          }
          if (product.costPrice !== undefined && product.costPricePaise === undefined) {
            product.costPricePaise = Math.round(Number(product.costPrice) * 100);
          }
          if (product.mrp !== undefined && product.mrpPaise === undefined) {
            product.mrpPaise = Math.round(Number(product.mrp) * 100);
          }
        });

        const customersTable = tx.table('customers');
        await customersTable.toCollection().modify((customer: any) => {
          if (customer.outstandingBalance !== undefined && customer.outstandingBalancePaise === undefined) {
            customer.outstandingBalancePaise = Math.round(Number(customer.outstandingBalance) * 100);
          }
          if (customer.totalPurchases !== undefined && customer.totalPurchasesPaise === undefined) {
            customer.totalPurchasesPaise = Math.round(Number(customer.totalPurchases) * 100);
          }
        });
      });

    await upgradeDb.open();

    const migratedProducts = await upgradeDb.table('products').toArray();
    expect(migratedProducts[0].sellingPricePaise).toBe(4250);
    expect(migratedProducts[0].costPricePaise).toBe(3525);
    expect(migratedProducts[0].mrpPaise).toBe(5000);

    expect(migratedProducts[1].sellingPricePaise).toBe(19999);
    expect(migratedProducts[2].sellingPricePaise).toBe(50);

    const migratedCustomers = await upgradeDb.table('customers').toArray();
    expect(migratedCustomers[0].outstandingBalancePaise).toBe(125075);
    expect(migratedCustomers[0].totalPurchasesPaise).toBe(500050);
    expect(migratedCustomers[1].outstandingBalancePaise).toBe(0);

    await upgradeDb.delete();
  });
});
