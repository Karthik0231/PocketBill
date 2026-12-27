import { settledCredit } from './customer-ledger';
import type { UserRole } from '@/types/auth';
import { restoreBatch } from './batches';
import { db } from '@/lib/database/db';
import { CreditNote, CreditNoteItem, Invoice } from '@/types/models';
import { toRupees } from '@/lib/calculations/money';
import { logAuditEvent } from '@/lib/security/audit-logger';

export interface ReturnLineRequest {
  itemId: string;
  batchId?: number;
  quantity: number;
}

export function refundablePayment(invoice: Invoice, notes: CreditNote[], collections: number) {
  const paid = invoice.totalPaidPaise ?? invoice.payments?.reduce((sum, payment) =>
    sum + (payment.method === 'credit' ? 0 : payment.amountPaise), 0) ?? 0;
  return paid + collections - notes.reduce((sum, note) =>
    sum + (note.refundMethod === 'khata_credit' ? 0 : note.totalRefundPaise), 0);
}

export async function issueCreditNote(params: {
  disposition?: CreditNote['disposition'];
  actorRole?: UserRole;
  requireManager?: boolean;
  invoice: Invoice;
  returnLines: ReturnLineRequest[];
  refundMethod: CreditNote['refundMethod'];
  reason: string;
}): Promise<CreditNote> {
  if (params.actorRole === 'cashier' && params.requireManager !== false) throw new Error('Manager required');
  const { invoice, returnLines, refundMethod, reason } = params;
  if (!invoice.id) throw new Error('Invoice ID is required for a credit note');
  if (invoice.status === 'cancelled') throw new Error('Cannot issue credit note on a cancelled invoice');

  const validLines = returnLines.filter((r) => r.quantity > 0);
  if (validLines.length === 0) throw new Error('Select at least one item quantity to return');

  const cnItems: CreditNoteItem[] = [];
  let totalRefundPaise = 0;
  const disposition = params.disposition ?? 'restock';

  const now = new Date();
  const dateStr = now.toLocaleDateString('sv-SE');
  const creditNoteNumber = `CN-${dateStr.replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;

  const creditNote: CreditNote = {
    creditNoteNumber,
    originalInvoiceId: invoice.id,
    originalInvoiceNumber: invoice.invoiceNumber,
    date: dateStr,
    items: cnItems,
    taxableTotalPaise: 0, cgstTotalPaise: 0, sgstTotalPaise: 0, igstTotalPaise: 0,
    taxTotalPaise: 0, totalRefundPaise: 0, disposition,
    refundMethod,
    reason: reason.trim() || 'Customer return',
    createdAt: now.toISOString(),
  };

  await db.transaction(
    'rw',
    [db.invoices, db.medicineBatches, db.creditNotes, db.products, db.stockMovements, db.customers, db.khataTransactions, db.cashMovements],
    async () => {
      const stored = await db.invoices.get(invoice.id!);
      if (!stored || stored.status !== 'finalized' || stored.invoiceNumber !== invoice.invoiceNumber ||
          stored.updatedAt !== invoice.updatedAt) throw new Error('Invoice changed');
      creditNote.customerId = stored.customerId;
      creditNote.customerName = stored.customerName;
      const previous = await db.creditNotes.where('originalInvoiceId').equals(invoice.id!).toArray();
      const credited = previous.reduce((sum, note) =>
        sum + (note.refundMethod === 'khata_credit' ? note.totalRefundPaise : 0), 0);
      const returned = previous.flatMap(note => note.items);
      const goods = stored.items.reduce((sum, line) => sum + line.lineTotalPaise, 0);
      const already = previous.reduce((sum, note) => sum + note.totalRefundPaise, 0);
      if (goods <= 0) throw new Error('No refundable goods');
      for (const req of validLines) {
        const line = stored.items.find(row => row.id === req.itemId);
        if (!line || !(line.quantity > 0) || !Number.isFinite(req.quantity)) throw new Error('Invalid invoice line');
        const prior = returned.filter(row => row.invoiceItemId ? row.invoiceItemId === line.id :
          line.productId ? row.productId === line.productId : row.name === line.name);
        const previousQty = prior.reduce((sum, row) => sum + row.quantity, 0);
        if (previousQty + req.quantity > line.quantity + 1e-9) throw new Error('Return exceeds quantity sold');
        // Round cumulative entitlements so the last partial return absorbs residual paise.
        const ratio = Math.min(1, (previousQty + req.quantity) / line.quantity);
        const portion = (field: 'lineTotalPaise' | 'taxablePaise' | 'cgstPaise' | 'sgstPaise' | 'igstPaise') =>
          Math.round(line[field] * ratio) - prior.reduce((sum, row) => sum + row[field], 0);
        const item: CreditNoteItem = {
          invoiceItemId: line.id, productId: line.productId, name: line.name, quantity: req.quantity,
          batchId: req.batchId ?? (line.allocations?.length === 1 ? line.allocations[0].batchId : undefined),
          unit: line.unit, unitPricePaise: line.unitPricePaise ?? Math.round(line.unitPrice * 100),
          gstRate: line.gstRate, taxablePaise: portion('taxablePaise'), cgstPaise: portion('cgstPaise'),
          sgstPaise: portion('sgstPaise'), igstPaise: portion('igstPaise'), totalTaxPaise: 0,
          lineTotalPaise: portion('lineTotalPaise'),
        };
        item.totalTaxPaise = item.cgstPaise + item.sgstPaise + item.igstPaise;
        creditNote.taxableTotalPaise += item.taxablePaise;
        creditNote.cgstTotalPaise += item.cgstPaise;
        creditNote.sgstTotalPaise += item.sgstPaise;
        creditNote.igstTotalPaise += item.igstPaise;
        creditNote.taxTotalPaise += item.totalTaxPaise;
        cnItems.push(item);
        const stock = line.stockQuantitySold ?? line.quantity;
        const alreadyRestored = prior.reduce((sum, row) => sum + (row.stockQuantityReturned ?? row.quantity), 0);
        const delta = Number((stock * (previousQty + item.quantity) / line.quantity - alreadyRestored).toFixed(4));
        item.stockQuantityReturned = delta;
        if (line.allocations?.length) {
          const lot = line.allocations.find(a => a.batchId === item.batchId);
          const used = prior.filter(row => row.batchId === item.batchId)
            .reduce((sum, row) => sum + (row.stockQuantityReturned ?? row.quantity), 0);
          if (!lot || used + delta > lot.quantity + 1e-9) throw new Error('Batch quantity exceeded');
          if (disposition === 'restock') await restoreBatch(line.productId!, lot, delta);
        }
        returned.push(item);
      }
      // Retain service/delivery charges. Allocate only the bill rounding to returned goods.
      const base = returned.reduce((sum, item) => sum + item.lineTotalPaise, 0);
      const rounding = stored.roundOffPaise ?? 0;
      const entitlement = base + Math.round(rounding * base / goods);
      totalRefundPaise = entitlement - already;
      if (!Number.isSafeInteger(totalRefundPaise) || totalRefundPaise <= 0 || entitlement > stored.grandTotalPaise)
        throw new Error('Refund exceeds invoice');
      creditNote.totalRefundPaise = totalRefundPaise;
      creditNote.roundingPaise = totalRefundPaise - cnItems.reduce((sum, row) => sum + row.lineTotalPaise, 0);
      const collected = stored.customerId ? (await settledCredit(stored.customerId)).get(invoice.id!) ?? 0 : 0;
      if (refundMethod === 'khata_credit') {
        if (!stored.customerId || credited + collected + totalRefundPaise > stored.balanceDuePaise)
          throw new Error('Refund exceeds remaining invoice credit');
      } else if (totalRefundPaise > refundablePayment(stored, previous, collected)) {
        throw new Error('Refund exceeds payment');
      }
      const id = await db.creditNotes.add(creditNote);
      creditNote.id = id;

      // 1. Restore stock
      for (const item of cnItems) {
        if (disposition !== 'restock' || !item.productId) continue;
        const prod = await db.products.get(item.productId);
        if (item.batchId && !prod) throw new Error('Missing product');
        if (prod && item.stockQuantityReturned && (prod.trackInventory || item.batchId)) {
          const prevStock = prod.stockQuantity;
          const nextStock = Number((prevStock + item.stockQuantityReturned).toFixed(4));
          await db.products.update(prod.id!, {
            stockQuantity: nextStock,
            updatedAt: now.toISOString(),
          });
          await db.stockMovements.add({
            productId: prod.id!,
            productName: prod.name,
            type: 'cancellation_restored',
            change: item.stockQuantityReturned,
            previousStock: prevStock,
            newStock: nextStock,
            notes: `Return ${creditNoteNumber} (Inv #${invoice.invoiceNumber})`,
            referenceId: creditNoteNumber,
            date: dateStr,
          });
        }
      }

      // 2. Credit customer Khata or record cash refund
      if (refundMethod === 'khata_credit' && stored.customerId) {
        const cust = await db.customers.get(stored.customerId);
        if (!cust) throw new Error('Missing customer');
        const prevBal = cust.outstandingBalancePaise ?? Math.round((cust.outstandingBalance || 0) * 100);
        if (prevBal < totalRefundPaise) throw new Error('Refund exceeds balance');
        const nextBal = prevBal - totalRefundPaise;
        await db.customers.update(cust.id!, {
          outstandingBalancePaise: nextBal,
          outstandingBalance: toRupees(nextBal),
          updatedAt: now.toISOString(),
        });
        await db.khataTransactions.add({
          customerId: cust.id!,
          customerName: cust.name,
          customerPhone: cust.phone,
          type: 'credit',
          amountPaise: totalRefundPaise,
          balanceAfterPaise: nextBal,
          invoiceId: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
          notes: `Credit Note ${creditNoteNumber}: ${creditNote.reason}`,
          date: dateStr,
          createdAt: now.toISOString(),
        });
      } else if (refundMethod === 'cash') {
        await db.cashMovements.add({
        purpose: 'refund',
          type: 'out',
          amountPaise: totalRefundPaise,
          reason: `Return refund ${creditNoteNumber} (#${invoice.invoiceNumber})`,
          date: dateStr,
          createdAt: now.toISOString(),
        });
      }
    }
  );

  logAuditEvent(
    'Credit Note Issued',
    `Issued ${creditNoteNumber} for #${invoice.invoiceNumber} (${toRupees(totalRefundPaise)} INR)`,
    'warning'
  );

  return creditNote;
}
