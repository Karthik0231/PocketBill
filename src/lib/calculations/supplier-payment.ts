import { db } from '@/lib/database/db';
import { localDay } from './report-period';

export function paySupplier(supplierId: number, amountPaise: number, expectedBalance: number) {
  return db.transaction('rw', [db.suppliers, db.cashMovements, db.purchaseEntries], async () => {
    const supplier = await db.suppliers.get(supplierId);
    if (!supplier || supplier.outstandingPayablePaise !== expectedBalance ||
        !Number.isSafeInteger(amountPaise) || amountPaise <= 0 || amountPaise > expectedBalance) return false;
    const now = new Date();
    // Pay the oldest unpaid purchases first. Imported balances may have no itemised bills.
    const bills = await db.purchaseEntries.where('supplierId').equals(supplierId)
      .filter(bill => bill.paymentStatus !== 'paid').sortBy('date');
    let remaining = amountPaise;
    for (const bill of bills) {
      if (!remaining) break;
      if (!bill.id || bill.paidPaise >= bill.grandTotalPaise) continue;
      const applied = Math.min(remaining, bill.grandTotalPaise - bill.paidPaise);
      const paidPaise = bill.paidPaise + applied;
      await db.purchaseEntries.update(bill.id, {
        paidPaise, paymentStatus: paidPaise === bill.grandTotalPaise ? 'paid' : 'partial',
      });
      remaining -= applied;
    }
    await db.suppliers.update(supplierId, {
      outstandingPayablePaise: expectedBalance - amountPaise, updatedAt: now.toISOString(),
    });
    await db.cashMovements.add({
      purpose: 'supplier', type: 'out', amountPaise, reason: 'Supplier payment: ' + supplier.name,
      date: localDay(now), createdAt: now.toISOString(),
    });
    return true;
  });
}
