import 'fake-indexeddb/auto';
import { beforeEach, expect, it } from 'vitest';
import { db } from '@/lib/database/db';
import { resetDatabase } from '@/lib/database/seed';
import { setCurrentAuditActor } from '@/lib/security/audit-logger';
import type { Invoice, Product } from '@/types/models';
import { issueCreditNote } from '../credit-note';
import { collectBalance, periodCollections } from '../customer-ledger';
import { documentJournal } from '../document-journal';
import { localDay } from '../report-period';
import { cancelInvoice } from '../cancel-invoice';

const date = localDay();
beforeEach(async () => {
  setCurrentAuditActor({id:'owner-default', name:'Owner', role:'owner'});
  await Promise.all(db.tables.map(table => table.clear()));
  await db.products.put({ id:1, name:'Tea', stockQuantity:4, trackInventory:true } as Product);
});

async function sale(amount: number, count: number, rounding = 0, customerId?: number) {
  const total = amount + rounding;
  const invoice = {
    invoiceNumber: 'T' + await db.invoices.count(), status:'finalized', date,
    grandTotalPaise:total, roundOffPaise:rounding, taxTotalPaise:0, taxableTotalPaise:amount,
    customerId, totalPaidPaise:customerId ? 0 : total, balanceDuePaise:customerId ? total : 0,
    items:[{ id:'a', productId:1, name:'Tea', quantity:count, unit:'pcs', unitPricePaise:amount/count,
      lineTotalPaise:amount, taxablePaise:amount, cgstPaise:0, sgstPaise:0, igstPaise:0, gstRate:0 }],
    payments:[{method:customerId ? 'credit' : 'cash', amountPaise:total}],
  } as Invoice;
  invoice.id = await db.invoices.add(invoice);
  return invoice;
}

const refund = (invoice: Invoice, disposition: 'restock' | 'damaged' | 'quarantine' = 'restock') =>
  issueCreditNote({invoice, disposition, refundMethod:'cash', reason:'QA', returnLines:[{itemId:'a',quantity:1}]});

it.each([[3875,1,25],[3825,1,-25],[10000,3,0],[10001,3,0]])(
  'settles %i paise across %i returns with adjustment %i', async (amount,count,rounding) => {
    const invoice = await sale(amount,count,rounding);
    let total = 0;
    for (let i=0; i<count; i++) total += (await refund(invoice)).totalRefundPaise;
    expect(total).toBe(amount + rounding);
    expect((await documentJournal(date,date)).documents).toBe(count+1);
    await expect(refund(invoice)).rejects.toThrow();
    expect(await db.cashMovements.count()).toBe(count);
  });

it.each(['damaged','quarantine'] as const)('keeps %s goods out of saleable stock', async disposition => {
  const invoice = await sale(1000,1);
  expect((await refund(invoice,disposition)).disposition).toBe(disposition);
  expect((await db.products.get(1))?.stockQuantity).toBe(4);
  await expect(refund(invoice)).rejects.toThrow();
});

it('allocates funds oldest first, limits refunds per invoice and stops duplicate reversals', async () => {
  const id = await db.customers.add({name:'QA',outstandingBalancePaise:20000,createdAt:date,updatedAt:date});
  const first = await sale(10000,1,0,id);
  const second = await sale(10000,1,0,id);
  expect(await collectBalance(id,20000,12000,'cash','','')).toBe(true);
  expect(await periodCollections(date,date)).toMatchObject({settled:12000,total:12000});
  await expect(refund(second)).rejects.toThrow('Refund exceeds payment');
  await expect(cancelInvoice(first,'QA','owner')).rejects.toThrow();
  expect((await refund(first)).totalRefundPaise).toBe(10000);
  expect((await db.customers.get(id))?.outstandingBalancePaise).toBe(8000);
  expect((await db.invoices.get(first.id!))?.totalPaidPaise).toBe(0);
});

it('refuses reset for non-owners and linked records without touching inventory', async () => {
  setCurrentAuditActor({id:'cashier',name:'QA',role:'cashier'});
  await expect(resetDatabase()).rejects.toThrow('Owner');
  setCurrentAuditActor({id:'owner-default',name:'QA',role:'owner'});
  await sale(2000,1);
  await expect(resetDatabase()).rejects.toThrow('Linked');
  expect(await db.products.count()).toBe(1);
  expect(await db.invoices.count()).toBe(1);
});

it('keeps receipts unallocated when older payments cannot be matched', async () => {
  const id = await db.customers.add({name:'QA',outstandingBalancePaise:10000,createdAt:date,updatedAt:date});
  const first = await sale(10000,1,0,id);
  await sale(10000,1,0,id);
  expect(await collectBalance(id,10000,10000,'cash','','')).toBe(true);
  expect(await periodCollections(date,date)).toMatchObject({settled:0,total:10000});
  await expect(refund(first)).rejects.toThrow('Refund exceeds payment');
});

it('takes return identity from the posted invoice', async () => {
  const invoice = await sale(10000,1);
  const note = await refund({...invoice,customerId:99,customerName:'Other'});
  expect(note.customerId).toBeUndefined();
  expect(note.customerName).toBeUndefined();
});

it('separates paid and unpaid portions of a split sale across partial returns', async () => {
  const id = await db.customers.add({name:'QA',outstandingBalancePaise:5000,createdAt:date,updatedAt:date});
  const invoice = await sale(10000,2,0,id);
  invoice.totalPaidPaise = 5000;
  invoice.balanceDuePaise = 5000;
  invoice.payments = [{id:'a',date,method:'cash',amountPaise:5000},{id:'b',date,method:'credit',amountPaise:5000}];
  await db.invoices.put(invoice);
  expect((await refund(invoice)).totalRefundPaise).toBe(5000);
  await expect(refund(invoice)).rejects.toThrow('Refund exceeds payment');
  const note = await issueCreditNote({invoice, refundMethod:'khata_credit', reason:'QA',
    returnLines:[{itemId:'a',quantity:1}]});
  expect(note.totalRefundPaise).toBe(5000);
  expect((await db.customers.get(id))?.outstandingBalancePaise).toBe(0);
  expect(await db.cashMovements.count()).toBe(1);
  expect(await periodCollections(date,date)).toMatchObject({settled:5000,total:0});
});

it.each([false, true])('reconciles GST and retained fees over three partial returns, interstate=%s', async interstate => {
  const invoice = await sale(11801, 3);
  const split = interstate ? [0, 0, 1800] : [900, 900, 0];
  const [cgstPaise, sgstPaise, igstPaise] = split;
  Object.assign(invoice.items[0], { taxablePaise:10001, gstRate:18, cgstPaise, sgstPaise, igstPaise, totalTaxPaise:1800 });
  Object.assign(invoice, { isInterState:interstate, taxableTotalPaise:10001, taxTotalPaise:1800,
    additionalChargesPaise:500, deliveryChargePaise:500, grandTotalPaise:12300, totalPaidPaise:12300, roundOffPaise:-1 });
  invoice.payments[0].amountPaise = 12300;
  await db.invoices.put(invoice);
  const notes = [await refund(invoice), await refund(invoice), await refund(invoice)];
  expect(notes.reduce((sum, n) => sum + n.totalRefundPaise, 0)).toBe(11800);
  expect(notes.reduce((sum, n) => sum + n.taxableTotalPaise, 0)).toBe(10001);
  expect((['cgstTotalPaise', 'sgstTotalPaise', 'igstTotalPaise'] as const).map(key =>
    notes.reduce((sum, n) => sum + n[key], 0))).toEqual(split);
  const journal = await documentJournal(date, date);
  expect(journal.totals.find(row => row.account === 'journal.output')).toMatchObject({ debit:1800, credit:1800 });
  expect(journal.totals.find(row => row.account === 'journal.salesControl')).toMatchObject({ debit:12300, credit:11800 });
});
