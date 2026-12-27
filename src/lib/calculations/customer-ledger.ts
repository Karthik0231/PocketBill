import { db } from '@/lib/database/db';
import type { Customer, PaymentMethod } from '@/types/models';
import { toPaise, toRupees } from './money';

export const balanceOf = (customer: Customer) =>
  customer.outstandingBalancePaise ?? toPaise(customer.outstandingBalance ?? 0);

// Keep issued invoices immutable. Each payment owns its invoice allocations.
export async function settledCredit(customerId: number) {
  const totals = new Map<number, number>();
  await db.khataTransactions.where('customerId').equals(customerId).each(row => {
    for (const allocation of row.allocations ?? []) {
      const { invoiceId, amountPaise } = allocation;
      totals.set(invoiceId, (totals.get(invoiceId) ?? 0) + amountPaise);
    }
  });
  return totals;
}

export async function collectBalance(id: number, expected: number, amount: number,
  method: PaymentMethod, notes: string, reason: string) {
  if (method === 'credit' || !Number.isSafeInteger(amount) || amount <= 0 || amount > expected) return false;
  return db.transaction('rw', [db.customers, db.khataTransactions, db.cashMovements, db.invoices, db.creditNotes], async () => {
    const customer = await db.customers.get(id);
    if (!customer || balanceOf(customer) !== expected) return false;
    const settled = await settledCredit(id);
    await db.creditNotes.where('customerId').equals(id).each(note => {
      if (note.refundMethod !== 'khata_credit') return;
      settled.set(note.originalInvoiceId, (settled.get(note.originalInvoiceId) ?? 0) + note.totalRefundPaise);
    });
    const allocations: { invoiceId: number; amountPaise: number }[] = [];
    let invoiceBalance = 0;
    let remaining = amount;
    await db.invoices.where('[customerId+date]').between([id, ''], [id, '9999-12-31'], true, true)
      .each(invoice => {
        if (!invoice.id || invoice.status !== 'finalized' || !invoice.balanceDuePaise) return;
        const due = invoice.balanceDuePaise - (settled.get(invoice.id) ?? 0);
        if (due <= 0) return;
        invoiceBalance += due;
        if (!remaining) return;
        const amountPaise = Math.min(due, remaining);
        allocations.push({ invoiceId: invoice.id, amountPaise });
        remaining -= amountPaise;
      });
    // Opening balances and legacy receipts cannot establish which invoice was paid.
    if (invoiceBalance !== expected) allocations.length = 0;
    const balance = expected - amount;
    const now = new Date();
    const date = now.toLocaleDateString('sv-SE');
    const createdAt = now.toISOString();
    await db.khataTransactions.add({
      customerId: id, customerName: customer.name, customerPhone: customer.phone,
      type: 'credit', amountPaise: amount, balanceAfterPaise: balance,
      paymentMethod: method, allocations, notes, date, createdAt,
    });
    await db.customers.update(id, {
      outstandingBalancePaise: balance, outstandingBalance: toRupees(balance), updatedAt: createdAt,
    });
    if (method === 'cash') await db.cashMovements.add({
      type: 'in', amountPaise: amount, reason: reason + ' · ' + customer.name, date, createdAt,
    });
    return true;
  });
}

export async function deleteUnusedCustomers(ids: number[]) {
  const linked = [db.invoices, db.khataTransactions, db.creditNotes, db.quotations];
  return db.transaction('rw', [db.customers, ...linked], async () => {
    const customers = await db.customers.bulkGet(ids);
    if (customers.some(c => !c || balanceOf(c) || c.totalPurchasesPaise || c.totalPurchases || c.loyaltyPoints)) return false;
    for (const table of linked) {
      if (await table.where('customerId').anyOf(ids).first()) return false;
    }
    await db.customers.bulkDelete(ids);
    return true;
  });
}


// Payment dates drive collections. Invoice dates drive outstanding sales for a selected period.
export async function periodCollections(start: string, end: string) {
  const payments = { cash: 0, upi: 0, card: 0, bank_transfer: 0, other: 0 };
  let settled = 0;
  await db.transaction('r', db.khataTransactions, db.invoices, db.creditNotes, async () => {
    const allocations = new Map<number, number>();
    await db.khataTransactions.where('date').aboveOrEqual(start).each(row => {
      if (row.type !== 'credit' || !row.paymentMethod || row.paymentMethod === 'credit') return;
      if (row.date <= end) {
        const key = row.paymentMethod in payments ? row.paymentMethod as keyof typeof payments : 'other';
        payments[key] += row.amountPaise;
      }
      for (const { invoiceId, amountPaise } of row.allocations ?? []) {
        allocations.set(invoiceId, (allocations.get(invoiceId) ?? 0) + amountPaise);
      }
    });
    await db.creditNotes.where('date').aboveOrEqual(start).each(note => {
      if (note.refundMethod !== 'khata_credit') return;
      const id = note.originalInvoiceId;
      allocations.set(id, (allocations.get(id) ?? 0) + note.totalRefundPaise);
    });
    const ids = [...allocations.keys()];
    for (let i = 0; i < ids.length; i += 500) {
      const invoices = await db.invoices.bulkGet(ids.slice(i, i + 500));
      for (const invoice of invoices) {
        if (invoice?.id && invoice.status === 'finalized' && invoice.date >= start && invoice.date <= end)
          settled += Math.min(invoice.balanceDuePaise, allocations.get(invoice.id)!);
      }
    }
  });
  return { payments, settled, total: Object.values(payments).reduce((a, b) => a + b, 0) };
}
