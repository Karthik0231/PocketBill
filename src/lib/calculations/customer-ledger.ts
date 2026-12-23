import { db } from '@/lib/database/db';
import type { Customer, PaymentMethod } from '@/types/models';
import { toPaise, toRupees } from './money';

export const balanceOf = (customer: Customer) =>
  customer.outstandingBalancePaise ?? toPaise(customer.outstandingBalance ?? 0);

export async function collectBalance(id: number, expected: number, amount: number,
  method: PaymentMethod, notes: string, reason: string) {
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > expected) return false;
  return db.transaction('rw', [db.customers, db.khataTransactions, db.cashMovements], async () => {
    const customer = await db.customers.get(id);
    if (!customer || balanceOf(customer) !== expected) return false;
    const balance = expected - amount;
    const now = new Date();
    const date = now.toLocaleDateString('sv-SE');
    const createdAt = now.toISOString();
    await db.khataTransactions.add({
      customerId: id, customerName: customer.name, customerPhone: customer.phone,
      type: 'credit', amountPaise: amount, balanceAfterPaise: balance,
      paymentMethod: method, notes, date, createdAt,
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
