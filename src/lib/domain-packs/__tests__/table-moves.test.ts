import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { db } from '@/lib/database/db';
import { moveTableOrder } from '../checkout';

it('moves a live table once and merges its kitchen work without resending food', async () => {
  const now = new Date().toISOString();
  for (let id = 1; id <= 100; id++) {
    const tableNumber = 'T' + id;
    await db.diningTables.add({ id, tableNumber, capacity: 4, activeOrderId: id, status: 'occupied' });
    await db.runningOrders.add({ id, tableNumber, createdAt: now, updatedAt: now, status: 'open',
      items: [{ id: 'line' + id, name: 'Soup', productId: 1, quantity: 1, unitPricePaise: 8000, kotPrinted: true }] });
    await db.kotTickets.add({ id, orderId: id, tableNumber, stage: 'preparing', isReprint: false,
      ticketNumber: id, itemsJson: '[]', printedAt: now });
  }
  await db.diningTables.add({ id: 101, tableNumber: 'T101', capacity: 4, status: 'available' });
  const race = await Promise.all([1, 2].map(id => moveTableOrder(id, 101, id, now)));
  expect(race.filter(Boolean)).toHaveLength(1);
  const winner = race.indexOf(true) + 1;
  const revision = (await db.runningOrders.get(winner))!.updatedAt;
  expect(await moveTableOrder(101, 100, winner, revision)).toBe(false);
  expect(await moveTableOrder(101, 100, winner, revision, 100)).toBe(true);
  expect((await db.runningOrders.get(100))?.items.map(item => item.id)).toEqual(['line100', 'line' + winner]);
  expect((await db.diningTables.get(101))?.status).toBe('available');
  expect((await db.runningOrders.get(winner))?.mergedIntoOrderId).toBe(100);
  expect(await db.kotTickets.where('orderId').equals(100).count()).toBe(2);
  expect(await db.kotTickets.count()).toBe(100);
  expect((await db.kotTickets.get(winner))?.stage).toBe('preparing');
  await db.diningTables.update(100, { status: 'billed' });
  expect(await moveTableOrder(3, 100, 3, now, 100)).toBe(false);
});
