import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '@/lib/database/db';
import { issuePurchaseDebitNote } from '../debit-note';

describe('Purchase Return / Debit Note', () => {
  beforeEach(async () => {
    await db.suppliers.clear();
    await db.products.clear();
    await db.stockMovements.clear();
    await db.auditLogs.clear();
  });

  it('atomically reduces supplier payable and product stock in integer paise', async () => {
    const now = new Date().toISOString();
    const supplierId = await db.suppliers.add({
      name: 'Metro Distributors',
      outstandingPayablePaise: 50000, // Rs 500
      createdAt: now,
      updatedAt: now,
    });
    const productId = await db.products.add({
      name: 'Cooking Oil 1L',
      category: 'Grocery',
      sellingPrice: 15000,
      unit: 'ltr',
      gstRate: 5,
      pricingType: 'exclusive',
      isActive: true,
      trackInventory: true,
      stockQuantity: 20,
      createdAt: now,
      updatedAt: now,
    });

    const result = await issuePurchaseDebitNote({
      supplierId: Number(supplierId),
      productId: Number(productId),
      productName: 'Cooking Oil 1L',
      quantity: 2,
      unitPricePaise: 10000, // Rs 100 each => 20000 taxable + 1000 GST = 21000 paise
      gstRate: 5,
      reason: 'Damaged cartons',
    });

    expect(result.taxablePaise).toBe(20000);
    expect(result.taxTotalPaise).toBe(1000);
    expect(result.totalReturnPaise).toBe(21000);

    const updatedSupplier = await db.suppliers.get(Number(supplierId));
    expect(updatedSupplier?.outstandingPayablePaise).toBe(29000);

    const updatedProduct = await db.products.get(Number(productId));
    expect(updatedProduct?.stockQuantity).toBe(18);

    const movements = await db.stockMovements.toArray();
    expect(movements.length).toBe(1);
    expect(movements[0].type).toBe('manual_adjustment');
    expect(movements[0].change).toBe(-2);
  });
});
