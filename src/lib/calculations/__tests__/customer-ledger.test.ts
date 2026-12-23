import 'fake-indexeddb/auto';
import { beforeEach, expect, it } from 'vitest';
import { db } from '@/lib/database/db';
import { collectBalance, deleteUnusedCustomers } from '../customer-ledger';

const customer = { name: 'Priya', createdAt: '2026-01-01', updatedAt: '2026-01-01' };
beforeEach(async () => {
  await db.customers.clear();
  await db.cashMovements.clear();
  await db.khataTransactions.clear();
});

it('accepts one of two competing collections and records cash once', async () => {
  const id = await db.customers.add({ ...customer, outstandingBalance: 10 });
  const collect = () => collectBalance(id, 1000, 300, 'cash', '', 'Payment');
  expect((await Promise.all([collect(), collect()])).sort()).toEqual([false, true]);
  expect(await db.customers.get(id)).toMatchObject({ outstandingBalance: 7, outstandingBalancePaise: 700 });
  expect(await db.khataTransactions.count()).toBe(1);
  expect(await db.cashMovements.count()).toBe(1);
});

it('rejects invalid collections and protects settled ledger history in mixed selections', async () => {
  const id = await db.customers.add({ ...customer, outstandingBalancePaise: 1 });
  const unused = await db.customers.add(customer);
  for (const amount of [0, -1, 0.5, NaN, 2]) {
    expect(await collectBalance(id, 1, amount, 'upi', '', '')).toBe(false);
  }
  expect(await deleteUnusedCustomers([unused, id])).toBe(false);
  expect(await collectBalance(id, 1, 1, 'upi', '', '')).toBe(true);
  expect(await db.cashMovements.count()).toBe(0);
  expect(await deleteUnusedCustomers([unused, id])).toBe(false);
  expect(await db.customers.count()).toBe(2);
  expect(await deleteUnusedCustomers([unused])).toBe(true);
});
