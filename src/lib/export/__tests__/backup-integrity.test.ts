import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { restoreDatabaseFromJson, BackupData } from '../json-backup';
import { db } from '../../database/db';

describe('PocketBill 2.0 Backup & Data Migration Integrity', () => {
  it('gracefully handles legacy v1 backups without new v2 tables', async () => {
    const v1Backup: BackupData = {
      version: 1,
      pocketBillVersion: '1.0.0',
      exportedAt: '2026-10-01T12:00:00.000Z',
      data: {
        products: [
          {
            name: 'Toor Dal 1kg',
            sellingPrice: 160,
            unit: 'kg',
            gstRate: 0,
            pricingType: 'inclusive',
            isActive: true,
            trackInventory: true,
            createdAt: '2026-10-01',
            updatedAt: '2026-10-01',
          },
        ],
        customers: [{ name: 'Ramesh Patel', phone: '9876543210', createdAt: '2026-10-01', updatedAt: '2026-10-01' }],
        invoices: [],
        stockMovements: [],
        settings: [],
      },
    };

    const res = await restoreDatabaseFromJson(JSON.stringify(v1Backup));
    expect(res.success).toBe(true);
    expect(res.message).toContain('Restored successfully');

    // Verify product was inserted into IndexedDB
    const products = await db.products.toArray();
    expect(products.length).toBe(1);
    expect(products[0].name).toBe('Toor Dal 1kg');
  });

  it('restores all v2 tables including khataTransactions and heldBills', async () => {
    const v2Backup: BackupData = {
      version: 2,
      pocketBillVersion: '2.0.0',
      exportedAt: '2026-11-03T10:00:00.000Z',
      data: {
        products: [
          {
            name: 'Sugar 1kg',
            sellingPrice: 42,
            unit: 'kg',
            gstRate: 5,
            pricingType: 'inclusive',
            isActive: true,
            trackInventory: true,
            createdAt: '2026-11-03',
            updatedAt: '2026-11-03',
          },
        ],
        customers: [
          {
            id: 2,
            name: 'Suresh Kumar',
            outstandingBalance: 500,
            createdAt: '2026-11-03',
            updatedAt: '2026-11-03',
          },
        ],
        invoices: [],
        stockMovements: [],
        settings: [],
        heldBills: [
          {
            heldAt: '2026-11-03T10:00:00.000Z',
            customerName: 'Walk-in',
            itemsCount: 1,
            estimatedTotalPaise: 25000,
            cartData: {},
          },
        ],
        khataTransactions: [
          {
            customerId: 2,
            customerName: 'Suresh Kumar',
            type: 'debit',
            amountPaise: 50000,
            balanceAfterPaise: 50000,
            date: '2026-11-03',
            createdAt: '2026-11-03T10:00:00.000Z',
          },
        ],
        cashShifts: [],
        cashMovements: [
          {
            type: 'in',
            amountPaise: 50000,
            reason: 'Khata collection',
            date: '2026-11-03',
            createdAt: '2026-11-03T10:00:00.000Z',
          },
        ],
      },
    };

    const res = await restoreDatabaseFromJson(JSON.stringify(v2Backup));
    expect(res.success).toBe(true);
    expect(res.message).toContain('1 khata records');

    const khata = await db.khataTransactions.toArray();
    expect(khata.length).toBe(1);
    expect(khata[0].amountPaise).toBe(50000);

    const held = await db.heldBills.toArray();
    expect(held.length).toBe(1);
  });

  it('rejects corrupt or tampered backup files safely', async () => {
    const resEmpty = await restoreDatabaseFromJson('');
    expect(resEmpty.success).toBe(false);
    expect(resEmpty.message).toContain('empty');

    const res = await restoreDatabaseFromJson('NOT_VALID_JSON');
    expect(res.success).toBe(false);
    expect(res.message).toContain('Failed to parse backup JSON');

    const res2 = await restoreDatabaseFromJson(JSON.stringify({ missingData: true }));
    expect(res2.success).toBe(false);
    expect(res2.message).toContain('missing data field');

    const resVersion = await restoreDatabaseFromJson(JSON.stringify({ version: 99, data: {} }));
    expect(resVersion.success).toBe(false);
    expect(resVersion.message).toContain('Unsupported backup version');

    const resMalformed = await restoreDatabaseFromJson(JSON.stringify({ version: 2, data: { products: 'not-an-array' } }));
    expect(resMalformed.success).toBe(false);
    expect(resMalformed.message).toContain('must be arrays');
  });
});
