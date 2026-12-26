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

export async function issueCreditNote(params: {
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
  let taxableTotalPaise = 0;
  let cgstTotalPaise = 0;
  let sgstTotalPaise = 0;
  let igstTotalPaise = 0;
  let taxTotalPaise = 0;
  let totalRefundPaise = 0;

  for (const req of validLines) {
    const orig = invoice.items.find((it) => it.id === req.itemId);
    if (!orig || orig.quantity <= 0) continue;
    if (!Number.isFinite(req.quantity) || req.quantity > orig.quantity) throw new Error('Invalid return quantity');
    const retQty = req.quantity;
    const ratio = retQty / orig.quantity;

    const lineTotalPaise = Math.round(orig.lineTotalPaise * ratio);
    const taxablePaise = Math.round(orig.taxablePaise * ratio);
    const cgstPaise = Math.round(orig.cgstPaise * ratio);
    const sgstPaise = Math.round(orig.sgstPaise * ratio);
    const igstPaise = Math.round(orig.igstPaise * ratio);
    const totalTaxPaiseLine = cgstPaise + sgstPaise + igstPaise;

    cnItems.push({
      invoiceItemId: orig.id,
      batchId: req.batchId ?? (orig.allocations?.length === 1 ? orig.allocations[0].batchId : undefined),
      stockQuantityReturned: Number(((orig.stockQuantitySold ?? orig.quantity) * ratio).toFixed(4)),
      productId: orig.productId,
      name: orig.name,
      quantity: retQty,
      unit: orig.unit,
      unitPricePaise: orig.unitPricePaise ?? Math.round((orig.unitPrice || 0) * 100),
      gstRate: orig.gstRate,
      taxablePaise,
      cgstPaise,
      sgstPaise,
      igstPaise,
      totalTaxPaise: totalTaxPaiseLine,
      lineTotalPaise,
    });

    taxableTotalPaise += taxablePaise;
    cgstTotalPaise += cgstPaise;
    sgstTotalPaise += sgstPaise;
    igstTotalPaise += igstPaise;
    taxTotalPaise += totalTaxPaiseLine;
    totalRefundPaise += lineTotalPaise;
  }

  if (cnItems.length === 0 || totalRefundPaise <= 0) {
    throw new Error('No valid return amounts calculated');
  }

  const now = new Date();
  const dateStr = now.toLocaleDateString('sv-SE');
  const creditNoteNumber = `CN-${dateStr.replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;

  const creditNote: CreditNote = {
    creditNoteNumber,
    originalInvoiceId: invoice.id,
    originalInvoiceNumber: invoice.invoiceNumber,
    date: dateStr,
    customerId: invoice.customerId,
    customerName: invoice.customerName,
    items: cnItems,
    taxableTotalPaise,
    cgstTotalPaise,
    sgstTotalPaise,
    igstTotalPaise,
    taxTotalPaise,
    totalRefundPaise,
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
      const previous = await db.creditNotes.where('originalInvoiceId').equals(invoice.id!).toArray();
      const paidBack = previous.reduce((sum, note) => sum + (note.refundMethod === 'khata_credit' ? 0 : note.totalRefundPaise), 0);
      if (refundMethod !== 'khata_credit' && paidBack + totalRefundPaise > stored.totalPaidPaise)
        throw new Error('Refund exceeds payment');
      const returned = previous.flatMap(note => note.items);
      if (previous.reduce((sum, note) => sum + note.totalRefundPaise, totalRefundPaise) > stored.grandTotalPaise) {
        throw new Error('Refund exceeds invoice');
      }
      for (const item of cnItems) {
        const line = stored.items.find(row => row.id === item.invoiceItemId);
        if (!line || line.productId !== item.productId) throw new Error('Invalid invoice line');
        const prior = returned.filter(row => row.invoiceItemId ? row.invoiceItemId === line.id :
          line.productId ? row.productId === line.productId : row.name === line.name);
        const previousQty = prior.reduce((sum, row) => sum + row.quantity, 0);
        if (previousQty + item.quantity > line.quantity + 1e-9) throw new Error('Return exceeds quantity sold');
        const stock = line.stockQuantitySold ?? line.quantity;
        const alreadyRestored = prior.reduce((sum, row) => sum + (row.stockQuantityReturned ?? row.quantity), 0);
        const delta = Number((stock * (previousQty + item.quantity) / line.quantity - alreadyRestored).toFixed(4));
        item.stockQuantityReturned = delta;
        if (line.allocations?.length) {
          const lot = line.allocations.find(a => a.batchId === item.batchId);
          const used = prior.filter(row => row.batchId === item.batchId)
            .reduce((sum, row) => sum + (row.stockQuantityReturned ?? row.quantity), 0);
          if (!lot || used + delta > lot.quantity + 1e-9) throw new Error('Batch quantity exceeded');
          await restoreBatch(line.productId!, lot, delta);
        }
        returned.push(item);
      }
      if (refundMethod === 'khata_credit' && !invoice.customerId) throw new Error('Customer required');
      const id = await db.creditNotes.add(creditNote);
      creditNote.id = id;

      // 1. Restore stock
      for (const item of cnItems) {
        if (!item.productId) continue;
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
      if (refundMethod === 'khata_credit' && invoice.customerId) {
        const cust = await db.customers.get(invoice.customerId);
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
