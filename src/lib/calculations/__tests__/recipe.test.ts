import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { db } from '../../database/db';
import { consumeRecipe } from '../recipe';

it('applies fractional ingredient usage once and rolls back the whole sale on shortage', async () => {
  const now = new Date().toISOString();
  const base = { category: 'Kitchen', sellingPrice: 10, costPricePaise: 4000, unit: 'kg',
    trackInventory: true, isActive: true, pricingType: 'inclusive' as const, gstRate: 0, createdAt: now, updatedAt: now };
  await db.products.bulkAdd([{ ...base, id: 1, name: 'Rice', stockQuantity: 10 },
    { ...base, id: 2, name: 'Dal', stockQuantity: 0.1 }]);
  const dish = { ...base, name: 'Meal', unit: 'pcs', id: 3, trackInventory: false, stockQuantity: 0,
    recipe: [{ productId: 1, unit: 'kg', quantity: 0.2 }, { productId: 2, unit: 'kg', quantity: 0.05 }] };
  const sell = (quantity: number) => db.transaction('rw', db.products, db.stockMovements, () =>
    consumeRecipe(dish, quantity, 'A-1', now, false, 'Invalid', name => name));
  await expect(sell(3)).rejects.toThrow('Dal');
  expect(await db.stockMovements.count()).toBe(0);
  expect((await db.products.get(1))?.stockQuantity).toBe(10);
  expect(await sell(2)).toBe(2000);
  expect((await db.products.get(1))?.stockQuantity).toBe(9.6);
  expect((await db.products.get(2))?.stockQuantity).toBe(0);
  expect(await db.stockMovements.count()).toBe(2);
});
