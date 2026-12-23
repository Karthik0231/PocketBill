import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { expect, it } from 'vitest';
import { PocketBillDatabase } from '../db';

it('preserves existing tickets on upgrade without sending historical orders back to the kitchen', async () => {
  const current = new PocketBillDatabase();
  const legacy = new Dexie(current.name);
  const stores = Object.fromEntries(current.tables.map(({ name, schema }) => [
    name, [schema.primKey, ...schema.indexes].map(key => key.src).join(','),
  ]));
  stores.kotTickets = '++id, orderId, tableNumber, printedAt';
  legacy.version(9).stores(stores);
  const ticket = {
    orderId: 5, ticketNumber: 7, tableNumber: 'T1', itemsJson: '[]',
    printedAt: '2026-12-22T08:00:00Z', isReprint: false,
  };
  try {
    await legacy.table('kotTickets').add({ ...ticket });
    legacy.close();
    await current.open();
    expect(await current.kotTickets.get(1)).toEqual({ ...ticket, id: 1 });
    expect(await current.kotTickets.where('stage').equals('new').count()).toBe(0);
    await current.kotTickets.add({ ...ticket, ticketNumber: 8, stage: 'new' });
    expect(await current.kotTickets.where('stage').equals('new').primaryKeys()).toEqual([2]);
  } finally {
    legacy.close();
    current.close();
  }
});
