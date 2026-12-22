import { db } from '@/lib/database/db';
import { CreditNote, CreditNoteItem, Invoice } from '@/types/models';
import { toRupees } from '@/lib/calculations/money';
import { logAuditEvent } from '@/lib/security/audit-logger';

export interface ReturnLineRequest {
  itemId: string;
  quantity: number;
}

export async function issueCreditNote(params: {
  invoice: Invoice;
  returnLines: ReturnLineRequest[];
  refundMethod: CreditNote['refundMethod'];
  reason: string;
}): Promise<CreditNote> {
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
    const retQty = Math.min(orig.quantity, req.quantity);
    const ratio = retQty / orig.quantity;

    const lineTotalPaise = Math.round(orig.lineTotalPaise * ratio);
    const taxablePaise = Math.round(orig.taxablePaise * ratio);
    const cgstPaise = Math.round(orig.cgstPaise * ratio);
    const sgstPaise = Math.round(orig.sgstPaise * ratio);
    const igstPaise = Math.round(orig.igstPaise * ratio);
    const totalTaxPaiseLine = cgstPaise + sgstPaise + igstPaise;

    cnItems.push({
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
    [db.creditNotes, db.products, db.stockMovements, db.customers, db.khataTransactions, db.cashMovements],
    async () => {
      const id = await db.creditNotes.add(creditNote);
      creditNote.id = id;

      // 1. Restore stock
      for (const item of cnItems) {
        if (!item.productId) continue;
        const prod = await db.products.get(item.productId);
        if (prod && prod.trackInventory) {
          const prevStock = prod.stockQuantity;
          const nextStock = prevStock + item.quantity;
          await db.products.update(prod.id!, {
            stockQuantity: nextStock,
            updatedAt: now.toISOString(),
          });
          await db.stockMovements.add({
            productId: prod.id!,
            productName: prod.name,
            type: 'cancellation_restored',
            change: item.quantity,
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
        if (cust) {
          const prevBal = cust.outstandingBalancePaise ?? Math.round((cust.outstandingBalance || 0) * 100);
          const nextBal = Math.max(0, prevBal - totalRefundPaise);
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
        }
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
