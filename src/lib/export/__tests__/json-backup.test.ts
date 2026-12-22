import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '../../database/db';
import {
  exportDatabaseToJson,
  inspectBackupPreview,
  restoreDatabaseAtomically,
  getRegisteredTableNames,
  createPreRestoreSafetySnapshot,
  SAFETY_SNAPSHOT_KEY,
  saveSafetySnapshotToStore,
  getSafetySnapshotFromStore,
} from '../json-backup';

describe('Phase 2A Backup & Restore Safety', () => {
  beforeEach(async () => {
    // Populate known sample data
    await db.products.clear();
    await db.customers.clear();
    await db.invoices.clear();
    await db.settings.clear();

    await db.settings.put({
      id: 'current',
      business: { name: 'Test Shop' } as any,
      invoice: {} as any,
      tax: {} as any,
      billing: {} as any,
      ui: {} as any,
    });

    await db.products.bulkAdd([
      { name: 'Item 1', category: 'General', unit: 'pcs', sellingPrice: 50, gstRate: 0, pricingType: 'inclusive', stockQuantity: 10, isActive: true, trackInventory: true, createdAt: '', updatedAt: '' },
      { name: 'Item 2', category: 'General', unit: 'pcs', sellingPrice: 100, gstRate: 5, pricingType: 'inclusive', stockQuantity: 20, isActive: true, trackInventory: true, createdAt: '', updatedAt: '' },
    ]);

    await db.customers.bulkAdd([
      { name: 'Customer A', phone: '9999999999', createdAt: '', updatedAt: '' },
    ]);
  });

  it('1. Dynamically exports EVERY registered Dexie table without omission', async () => {
    const json = await exportDatabaseToJson();
    const parsed = JSON.parse(json);

    const registeredTables = getRegisteredTableNames();
    expect(registeredTables.length).toBeGreaterThan(0);

    for (const tableName of registeredTables) {
      expect(parsed.data).toHaveProperty(tableName);
      expect(Array.isArray(parsed.data[tableName])).toBe(true);
    }
  });

  it('2. Fails if any Dexie table is missing from registered table check', () => {
    const registered = getRegisteredTableNames();
    // Test fails if someone manually omits any db table
    expect(registered).toContain('products');
    expect(registered).toContain('customers');
    expect(registered).toContain('invoices');
    expect(registered).toContain('stockMovements');
    expect(registered).toContain('settings');
    expect(registered).toContain('drafts');
    expect(registered).toContain('heldBills');
    expect(registered).toContain('khataTransactions');
    expect(registered).toContain('cashShifts');
    expect(registered).toContain('cashMovements');
  });

  it('3. inspectBackupPreview generates pre-transaction dry-run diff', async () => {
    const json = await exportDatabaseToJson();
    const result = await inspectBackupPreview(json);

    expect(result.success).toBe(true);
    expect(result.preview).toBeDefined();
    expect(result.preview?.tableCounts.products.current).toBe(2);
    expect(result.preview?.tableCounts.products.incoming).toBe(2);
    expect(result.preview?.tableCounts.customers.current).toBe(1);
    expect(result.preview?.tableCounts.customers.incoming).toBe(1);
  });

  it('4. Safety snapshot stores JSON in separate IndexedDB database (>10 MB support)', async () => {
    // Generate snapshot larger than 10 MB (10,500,000 chars)
    // Note: localStorage throws QuotaExceededError at ~5MB; separate IndexedDB handles this effortlessly
    const largeDummyPadding = 'X'.repeat(10 * 1024 * 1024 + 1024); // > 10 MB
    const largeSnapshotJson = JSON.stringify({
      version: 2,
      pocketBillVersion: '2.0.0',
      exportedAt: new Date().toISOString(),
      padding: largeDummyPadding,
      data: { products: [], customers: [] },
    });

    await saveSafetySnapshotToStore(largeSnapshotJson);

    const stored = await getSafetySnapshotFromStore();
    expect(stored).toBeDefined();
    expect(stored?.id).toBe(SAFETY_SNAPSHOT_KEY);
    expect(stored?.sizeBytes).toBeGreaterThan(10 * 1024 * 1024);
    expect(stored?.data.length).toBe(largeSnapshotJson.length);
  });

  it('5. Atomic rollback: failed restore leaves original data completely untouched', async () => {
    const initialProductCount = await db.products.count();
    const initialCustomerCount = await db.customers.count();
    expect(initialProductCount).toBe(2);
    expect(initialCustomerCount).toBe(1);

    // Create a corrupted backup data structure with an invalid record that triggers a Dexie constraint error
    const corruptedBackup = {
      version: 2,
      pocketBillVersion: '2.0.0',
      exportedAt: new Date().toISOString(),
      data: {
        products: [
          { name: 'Corrupt Item 1', category: 'General', unit: 'pcs', sellingPrice: 10, gstRate: 0, pricingType: 'inclusive', stockQuantity: 5, isActive: true, trackInventory: true, createdAt: '', updatedAt: '' },
        ],
        // Invoices has unique index on invoiceNumber (&invoiceNumber)
        // Two duplicate invoiceNumbers will cause bulkAdd to throw a ConstraintError inside transaction
        invoices: [
          { invoiceNumber: 'INV-DUP-01', grandTotalPaise: 1000 } as any,
          { invoiceNumber: 'INV-DUP-01', grandTotalPaise: 2000 } as any,
        ],
      },
    };

    const restoreRes = await restoreDatabaseAtomically(corruptedBackup as any);
    expect(restoreRes.success).toBe(false);
    expect(restoreRes.message).toContain('Database restore aborted');

    // VERIFY: Original products and customers remain intact!
    const afterProductCount = await db.products.count();
    const afterCustomerCount = await db.customers.count();
    expect(afterProductCount).toBe(initialProductCount);
    expect(afterCustomerCount).toBe(initialCustomerCount);
  });

  it('6. Updates lastBackupAt in settings store on successful backup export', async () => {
    await exportDatabaseToJson();
    const settings = await db.settings.get('current');
    expect(settings?.lastBackupAt).toBeDefined();
    expect(new Date(settings!.lastBackupAt!).getTime()).toBeLessThanOrEqual(Date.now());
  });
});

it('rejects invalid backup page sizes and exports non-contiguous primary keys once', async () => {
  await expect(exportDatabaseToJson(0)).rejects.toThrow(RangeError);
  await db.customers.clear();
  const now = new Date().toISOString();
  await db.customers.bulkAdd([3, 9, 12, 44].map(id => ({ id, name: 'C' + id, createdAt: now, updatedAt: now })));
  const backup = JSON.parse(await exportDatabaseToJson(2));
  expect(backup.data.customers.map((row: { id: number }) => row.id)).toEqual([3, 9, 12, 44]);
});
