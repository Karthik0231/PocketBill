import { db } from '@/lib/database/db';
import { TaxRate } from '@/types/models';
import { logAuditEvent } from '@/lib/security/audit-logger';

export interface IssueDebitNoteInput {
  supplierId: number;
  productId?: number;
  productName: string;
  quantity: number;
  unitPricePaise: number;
  gstRate: TaxRate;
  reason: string;
}

export interface IssueDebitNoteResult {
  debitNoteNumber: string;
  taxablePaise: number;
  taxTotalPaise: number;
  totalReturnPaise: number;
}

/**
 * Atomically records a Purchase Return (Debit Note):
 * reduces supplier payable balance, deducts returned inventory stock, and writes an audit log.
 */
export async function issuePurchaseDebitNote(
  input: IssueDebitNoteInput
): Promise<IssueDebitNoteResult> {
  const { supplierId, productId, productName, quantity, unitPricePaise, gstRate, reason } = input;
  if (!supplierId) throw new Error('Supplier is required');
  if (quantity <= 0) throw new Error('Return quantity must be positive');
  if (unitPricePaise <= 0) throw new Error('Unit rate must be positive');
  if (!reason.trim()) throw new Error('Return reason is required');

  const taxablePaise = Math.round(quantity * unitPricePaise);
  const taxTotalPaise = Math.round((taxablePaise * gstRate) / 100);
  const totalReturnPaise = taxablePaise + taxTotalPaise;
  const now = new Date().toISOString();
  const today = new Date(now).toLocaleDateString('sv-SE');
  const debitNoteNumber = `DN-${today.replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;

  await db.transaction(
    'rw',
    [db.suppliers, db.products, db.stockMovements, db.auditLogs],
    async () => {
      const supplier = await db.suppliers.get(supplierId);
      if (!supplier) throw new Error('Supplier not found');

      const nextPayable = Math.max(0, (supplier.outstandingPayablePaise || 0) - totalReturnPaise);
      await db.suppliers.update(supplierId, {
        outstandingPayablePaise: nextPayable,
        updatedAt: now,
      });

      if (productId) {
        const product = await db.products.get(productId);
        if (product && product.trackInventory) {
          const prevStock = product.stockQuantity ?? 0;
          const nextStock = Math.max(0, prevStock - quantity);
          await db.products.update(productId, {
            stockQuantity: nextStock,
            updatedAt: now,
          });
          await db.stockMovements.add({
            productId,
            productName: product.name,
            type: 'manual_adjustment',
            change: -quantity,
            previousStock: prevStock,
            newStock: nextStock,
            referenceId: debitNoteNumber,
            notes: `Purchase Return (${debitNoteNumber}): ${reason.trim()}`,
            date: today,
          });
        }
      }

      await logAuditEvent(
        'purchase_return',
        `Debit Note ${debitNoteNumber} (${productName} x${quantity}): reduced payable by ${totalReturnPaise} paise. Reason: ${reason.trim()}`,
        'warning'
      );
    }
  );

  return {
    debitNoteNumber,
    taxablePaise,
    taxTotalPaise,
    totalReturnPaise,
  };
}
