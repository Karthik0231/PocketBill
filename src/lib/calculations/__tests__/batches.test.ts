import 'fake-indexeddb/auto';
import { beforeEach, expect, it } from 'vitest';
import { db } from '@/lib/database/db';
import { allocateBatches, restoreBatch, registerLot } from '../batches';
import { verifiedWeight } from '@/lib/domain-packs/supermarket-pack';
import { issueCreditNote } from '../credit-note';
import type { Invoice, Product } from '@/types/models';

const stock = () => db.medicineBatches.toArray().then(rows => rows.map(row => row.stockQuantity));
const allocate = (qty: number) => db.transaction('rw', db.medicineBatches,
  () => allocateBatches(1, qty, '2026-12', 'Shortage'));

beforeEach(async () => {
  await db.medicineBatches.clear();
  await db.medicineBatches.bulkAdd(['2027-03', '2025-02', '2026-12'].map((expiryDate, i) => ({
    productId: 1, expiryDate, batchNumber: String(i), mrpPaise: 1000, stockQuantity: 1,
  })));
});

it('checks prefix, digits, weight and EAN check digit before adding a sale', () => {
  expect(verifiedWeight('2012345015005')).toMatchObject({itemCode:'12345', weightKg:1.5});
  for (const code of ['2012345015009', '20123450a5005', '2012345000001', '8901030383748']) {
    expect(verifiedWeight(code)).toBeNull();
  }
});

it('rolls back a shortage, consumes earliest sellable lots and restores the original quantities', async () => {
  await expect(allocate(2.01)).rejects.toThrow('Shortage');
  expect(await stock()).toEqual([1,1,1]);
  const lots = (await allocate(1.25))!;
  expect(lots.map(lot => lot.batchNumber)).toEqual(['2','0']);
  expect(await stock()).toEqual([0.75,1,0]);
  await db.transaction('rw',db.medicineBatches,async () => {
    for (const lot of lots) await restoreBatch(1,lot,lot.quantity);
  });
  expect(await stock()).toEqual([1,1,1]);
});

it('restores loose units to the selected lot once across competing credit notes', async () => {
  const allocations = (await allocate(1.5))!;
  await db.products.put({ id:1, stockQuantity:0.5, trackInventory:true, name:'Tablets' } as Product);
  const invoice = { id:1, status:'finalized', invoiceNumber:'B1', totalPaidPaise:1500, grandTotalPaise:1500, items:[{
    id:'a', productId:1, name:'Tablets', quantity:15, stockQuantitySold:1.5, allocations,
    unit:'pcs', lineTotalPaise:1500, taxablePaise:1500, cgstPaise:0, sgstPaise:0, igstPaise:0,
  }]} as Invoice;
  await db.invoices.put(invoice);
  const refund = () => issueCreditNote({ invoice, refundMethod:'cash', reason:'Return',
    returnLines:[{itemId:'a', quantity:5, batchId:allocations[1].batchId}] });
  const results = await Promise.allSettled([refund(),refund()]);
  expect(results.filter(row => row.status === 'fulfilled')).toHaveLength(1);
  expect(await stock()).toEqual([1,1,0]);
  expect((await db.products.get(1))?.stockQuantity).toBe(1);
  expect(await db.cashMovements.count()).toBe(1);
});


it('prevents unrelated and overallocated lots under concurrent assignment', async () => {
  await db.products.put({id: 2, name: 'Test', stockQuantity: 5, isActive: true, trackInventory: true, sellingPrice: 10} as Product);
  expect(await registerLot(2, 'A', '2030-01', 1)).toBe(false);
  await db.products.update(2, {domainFields: {batchNumber:'A', expiryDate:'2030-01'}});
  const saved = await Promise.all(['A','B'].map(code => registerLot(2, code, '2030-01', 3)));
  expect(saved.filter(Boolean)).toHaveLength(1);
  expect(await registerLot(2, saved[0] ? 'a' : 'b', '2030-01', 1)).toBe(false);
  expect((await db.products.get(2))?.stockQuantity).toBe(5);
});
