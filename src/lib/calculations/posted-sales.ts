import { db } from '@/lib/database/db';
import type { CreditNote, Invoice } from '@/types/models';

export function returnPosting(note: CreditNote, source?: Invoice) {
  const paid = note.refundMethod !== 'khata_credit';
  const items = note.items.map(row => {
    const original = source?.items.find(item => row.invoiceItemId ? item.id === row.invoiceItemId :
      row.productId ? item.productId === row.productId : item.name === row.name);
    const cost = original?.saleCostPaise ?? original?.recipeCostPaise;
    return {
      ...row, hsnSac: original?.hsnSac, quantity: -row.quantity,
      stockQuantitySold: row.stockQuantityReturned ? -row.stockQuantityReturned : undefined,
      saleCostPaise: note.disposition && note.disposition !== 'restock' ? 0 : cost == null || !original?.quantity ? null : -Math.round(cost * row.quantity / original.quantity),
      taxablePaise: -row.taxablePaise, lineTotalPaise: -row.lineTotalPaise,
      cgstPaise: -row.cgstPaise, sgstPaise: -row.sgstPaise, igstPaise: -row.igstPaise,
      totalTaxPaise: -row.totalTaxPaise,
    };
  });
  return {
    date: note.date, time: new Date(note.createdAt).toTimeString().slice(0, 5),
    status: 'return' as const, customerId: undefined, customerName: source?.customerName ?? note.customerName ?? '',
    customerGstin: source?.customerGstin, placeOfSupply: source?.placeOfSupply, invoiceNumber: note.creditNoteNumber,
    items, taxSummary: items,
    subtotalGrossPaise: 0, totalDiscountPaise: 0, grandTotalPaise: -note.totalRefundPaise,
    totalPaidPaise: paid ? -note.totalRefundPaise : 0,
    balanceDuePaise: paid ? 0 : -note.totalRefundPaise,
    taxableTotalPaise: -note.taxableTotalPaise, cgstTotalPaise: -note.cgstTotalPaise,
    sgstTotalPaise: -note.sgstTotalPaise, igstTotalPaise: -note.igstTotalPaise,
    taxTotalPaise: -note.taxTotalPaise,
    payments: [{ method: paid ? note.refundMethod : 'credit', amountPaise: -note.totalRefundPaise }],
  };
}

export async function eachPosting(start: string, end: string, visit: (row: Invoice | ReturnType<typeof returnPosting>) => void) {
  await db.transaction('r', db.invoices, db.creditNotes, async () => {
    await db.invoices.where('date').between(start, end, true, true).each(visit);
    const notes = await db.creditNotes.where('date').between(start, end, true, true).toArray();
    for (let i = 0; i < notes.length; i += 500) {
      const page = notes.slice(i, i + 500);
      const invoices = await db.invoices.bulkGet(page.map(note => note.originalInvoiceId));
      page.forEach((note, index) => visit(returnPosting(note, invoices[index])));
    }
  });
}
