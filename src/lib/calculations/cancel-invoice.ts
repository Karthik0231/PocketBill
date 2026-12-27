import { settledCredit } from './customer-ledger';
import { db } from '@/lib/database/db';
import type { Invoice } from '@/types/models';
import type { UserRole } from '@/types/auth';
import { assertCanCancelInvoice, auditInvoiceCancel } from '@/lib/security/permissions';
import { toPaise, toRupees } from './money';
import { restoreBatch } from './batches';

export async function cancelInvoice(invoice: Invoice, reason: string, role?: UserRole) {
  assertCanCancelInvoice(role, invoice.invoiceNumber);
  if (!invoice.id || !reason.trim()) throw new Error('Invalid cancellation');
  let alreadyCancelled = false;

  await db.transaction(
    'rw',
    [db.invoices, db.products, db.stockMovements, db.customers, db.khataTransactions, db.cashMovements, db.medicineBatches, db.creditNotes],
    async () => {
      const current = await db.invoices.get(invoice.id!);
      if (!current || current.status === 'cancelled') {
        alreadyCancelled = true;
        return;
      }

      if (current.invoiceNumber !== invoice.invoiceNumber || current.updatedAt !== invoice.updatedAt) throw new Error('Invoice changed');
      const now = new Date();
      const todayStr = now.toLocaleDateString('sv-SE');
      const totalPaid = current.totalPaidPaise ?? current.payments.reduce(
        (sum, entry) => entry.method === 'credit' ? sum : sum + entry.amountPaise, 0
      );

      if (await db.creditNotes.where('originalInvoiceId').equals(invoice.id!).first()) {
        throw new Error('Invoice has credit notes');
      }
      for (const line of current.items) {
        for (const allocation of line.allocations ?? []) {
          await restoreBatch(line.productId!, allocation, allocation.quantity);
        }
      }

      // 1. Mark invoice cancelled
      await db.invoices.update(invoice.id!, {
        status: 'cancelled',
        isCancelled: true,
        cancelReason: reason,
        cancelledAt: now.toISOString(),
        paymentStatus: totalPaid > 0 ? 'refunded' : 'unpaid',
        refundedPaise: totalPaid,
        updatedAt: now.toISOString(),
      });

      // Reverse recorded stock deltas so loose sales return the original pack fractions.
      const movements = await db.stockMovements.where('type').equals('sale')
        .filter((movement) => movement.referenceId === current.invoiceNumber).toArray();
      for (const movement of movements) {
        const product = await db.products.get(movement.productId);
        if (!product) continue;
        const previousStock = product.stockQuantity;
        const newStock = Math.round((previousStock - movement.change) * 10000) / 10000;
        await db.products.update(movement.productId, { stockQuantity: newStock, updatedAt: now.toISOString() });
        await db.stockMovements.add({
          productId: movement.productId, productName: product.name, change: -movement.change,
          previousStock, newStock, type: 'cancellation_restored', referenceId: current.invoiceNumber,
          notes: reason, date: now.toISOString(),
        });
      }

      // 3. Atomically reverse Khata / Customer credit
      const credit = current.payments.reduce((sum, entry) =>
        entry.method === 'credit' ? sum + entry.amountPaise : sum, 0);
      if (current.customerId) {
        if ((await settledCredit(current.customerId)).has(invoice.id!)) throw new Error('Invoice has collections');
        const customer = await db.customers.get(current.customerId);
        if (customer) {
          const balance = customer.outstandingBalancePaise ?? toPaise(customer.outstandingBalance ?? 0);
          const purchases = customer.totalPurchasesPaise ?? toPaise(customer.totalPurchases ?? 0);
          if (credit > balance && credit > 0) throw new Error('Credit already settled');
          const outstandingBalancePaise = balance - credit;
          const totalPurchasesPaise = Math.max(0, purchases - current.grandTotalPaise);
          await db.customers.update(current.customerId, {
            loyaltyPoints: Math.max(0, (customer.loyaltyPoints ?? 0)
              - (current.loyaltyPointsEarned ?? 0) + (current.loyaltyPointsRedeemed ?? 0)),
            outstandingBalancePaise, outstandingBalance: toRupees(outstandingBalancePaise),
            totalPurchasesPaise, totalPurchases: toRupees(totalPurchasesPaise),
            updatedAt: now.toISOString(),
          });
          if (credit) await db.khataTransactions.add({
            customerId: current.customerId, customerName: customer.name, customerPhone: customer.phone,
            type: 'credit', amountPaise: credit, balanceAfterPaise: outstandingBalancePaise,
            invoiceId: current.id, invoiceNumber: current.invoiceNumber, notes: reason,
            date: todayStr, createdAt: now.toISOString(),
          });
        }
      }
      const cashRefund = current.payments.reduce((sum, entry) =>
        entry.method === 'cash' ? sum + entry.amountPaise : sum, 0);
      if (cashRefund > 0) {
        await db.cashMovements.add({
      purpose: 'refund',
          type: 'out', amountPaise: cashRefund, reason: current.invoiceNumber + ' · ' + reason,
          date: todayStr, createdAt: now.toISOString(),
        });
      }
    }
  );

  if (!alreadyCancelled) auditInvoiceCancel(invoice.invoiceNumber, invoice.grandTotalPaise, reason);
  return !alreadyCancelled;
}
