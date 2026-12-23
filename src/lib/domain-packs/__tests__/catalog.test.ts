import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { db } from '@/lib/database/db';
import type { Product, Invoice } from '@/types/models';
import { availablePortions, duplicateDevice, recentSales } from '../catalog';

it('limits portions by the scarcest active ingredient and rejects missing ingredients', () => {
  const rice = { isActive: true, trackInventory: true, unit: 'kg', stockQuantity: 0.3 } as Product;
  const dish = { recipe: [{productId: 1, unit: 'kg', quantity: 0.1}, {productId: 2, unit: 'kg', quantity: 0.05}] } as Product;
  const stock = new Map([[1, rice], [2, { ...rice, stockQuantity: 0.11 }]]);
  expect(availablePortions(dish, stock)).toBe(2);
  stock.delete(2);
  expect(availablePortions(dish, stock)).toBe(0);
});

it('checks device identifiers across products, excluding the current device', async () => {
  const id = await db.products.add({
    name: 'Phone', domainFields: { serialNumber: 'a09' }, category: 'Devices', unit: 'pcs',
    sellingPrice: 12000, gstRate: 18, pricingType: 'inclusive', stockQuantity: 1, trackInventory: true,
    isActive: true, createdAt: '2026-12-01', updatedAt: '2026-12-01',
  });
  const same = { domainFields: { serialNumber: ' A09 ' } };
  expect(await duplicateDevice(same)).toBe(true);
  expect(await duplicateDevice(same, id)).toBe(false);
});

it('uses local inclusive sale dates and ignores cancelled orders', async () => {
  const sale = { date: '2026-12-17', invoiceNumber: '1', status: 'finalized',
    items: [{productId: 7, quantity: 1}] } as Invoice;
  await db.invoices.bulkAdd([sale, { ...sale, date: '2026-12-16', invoiceNumber: '2',
    items: [{ ...sale.items[0], productId: 8 }] }, { ...sale, status: 'cancelled',
    invoiceNumber: '3', items: [{ ...sale.items[0], productId: 9 }] }]);
  expect((await recentSales(7, new Date(2026, 11, 23))).sold).toEqual(new Set([7]));
});
