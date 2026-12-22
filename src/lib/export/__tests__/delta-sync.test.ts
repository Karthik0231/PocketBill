import { describe, it, expect, beforeEach } from 'vitest';
import 'fake-indexeddb/auto';
import { db } from '@/lib/database/db';
import { exportDeltaSyncPackage, mergeDeltaSyncPackage } from '../delta-sync';

describe('Multi-Counter Delta Sync', () => {
  beforeEach(async () => {
    await db.invoices.clear();
    await db.customers.clear();
    await db.creditNotes.clear();
    await db.quotations.clear();
    await db.purchaseEntries.clear();
  });

  it('merges counter bills idempotently without duplicating existing invoiceNumbers', async () => {
    await db.invoices.add({
      invoiceNumber: 'C1-0001',
      date: '2026-12-12',
      time: '10:00',
      customerName: 'Walk-in',
      items: [],
      subtotalGrossPaise: 10000,
      totalLineDiscountsPaise: 0,
      billDiscountType: 'percentage',
      billDiscountValue: 0,
      billDiscountPaise: 0,
      totalDiscountPaise: 0,
      taxableTotalPaise: 10000,
      cgstTotalPaise: 0,
      sgstTotalPaise: 0,
      igstTotalPaise: 0,
      taxTotalPaise: 0,
      deliveryChargePaise: 0,
      packagingChargePaise: 0,
      serviceChargePaise: 0,
      additionalChargesPaise: 0,
      autoRoundOff: false,
      roundOffPaise: 0,
      grandTotalPaise: 10000,
      taxSummary: [],
      payments: [{ id: 'p1', method: 'cash', amountPaise: 10000, date: '2026-12-12' }],
      totalPaidPaise: 10000,
      balanceDuePaise: 0,
      changeReturnedPaise: 0,
      paymentStatus: 'paid',
      status: 'finalized',
      isInterState: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const pkg = await exportDeltaSyncPackage('2026-12-12', 'Counter-01');
    expect(pkg.invoices.length).toBe(1);

    // Add a second counter's bill to the incoming package
    pkg.invoices.push({
      ...pkg.invoices[0],
      id: 999,
      invoiceNumber: 'C2-0001',
    });

    const res = await mergeDeltaSyncPackage(pkg);
    expect(res.invoicesAdded).toBe(1); // C1-0001 skipped, C2-0001 added
    expect(await db.invoices.count()).toBe(2);
  });

  it('maps foreign IDs and rolls back colliding counter receipts', async () => {
    const now = new Date().toISOString();
    await db.customers.add({ id: 20, name: 'Local', phone: '1234', createdAt: now, updatedAt: now });
    await db.products.add({ id: 42, name: 'Tea', category: 'Drinks', unit: 'pcs', sku: 'TEA', sellingPrice: 5,
      gstRate: 0, pricingType: 'inclusive', isActive: true, isFavorite: false,
      trackInventory: false, stockQuantity: 0, lowStockThreshold: 0, createdAt: now, updatedAt: now });
    const pkg = await exportDeltaSyncPackage('2026-01-01');
    pkg.customers[0].id = 99;
    pkg.productRefs = [{ id: 2, name: 'Tea', sku: 'TEA', unit: 'pcs' }];
    pkg.invoices.push({ invoiceNumber: 'A-1', customerId: 99, createdAt: now, grandTotalPaise: 500,
      items: [{ productId: 2, name: 'Tea', unit: 'pcs' }] } as import('@/types/models').Invoice);
    await mergeDeltaSyncPackage(pkg);
    const invoice = await db.invoices.toCollection().first();
    expect(invoice?.customerId).toBe(20);
    expect(invoice?.items[0].productId).toBe(42);
    pkg.customers.push({ id: 100, name: 'Other', createdAt: now, updatedAt: now });
    pkg.invoices[0].grandTotalPaise++;
    await expect(mergeDeltaSyncPackage(pkg)).rejects.toThrow('Conflicting invoice');
    expect(await db.customers.count()).toBe(1);
    expect(await db.invoices.count()).toBe(1);
  });
});
