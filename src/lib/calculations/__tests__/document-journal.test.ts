import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { db } from '@/lib/database/db';
import { documentJournal } from '../document-journal';
import type { Invoice, CreditNote, PurchaseEntry } from '@/types/models';

it('balances mixed documents, including partial return rounding, without drafts or cancellations', async () => {
  const date = '2026-12-23';
  const invoice = { date, status: 'finalized', invoiceNumber: 'S1',
    taxableTotalPaise: 10000, taxTotalPaise: 1800, grandTotalPaise: 12000 } as Invoice;
  await db.invoices.bulkAdd([invoice, { ...invoice, status: 'draft', invoiceNumber: 'S2' },
    { ...invoice, status: 'cancelled', invoiceNumber: 'S3' }, { ...invoice, date: '2026-12-22', invoiceNumber: 'S4' }]);
  await db.purchaseEntries.add({ date, supplierName: 'Shop', billNumber: 'P1', taxableTotalPaise: 5000,
    taxTotalPaise: 250, grandTotalPaise: 5250 } as PurchaseEntry);
  await db.creditNotes.add({ date, items: [{}], creditNoteNumber: 'C1', taxableTotalPaise: 1000,
    taxTotalPaise: 180, totalRefundPaise: 1181 } as CreditNote);
  const balances = new Map<string, number>();
  const result = await documentJournal(date, date, (_, ref, __, debit, credit) =>
    balances.set(ref, (balances.get(ref) ?? 0) + debit - credit));
  expect(result.documents).toBe(3);
  expect(Object.fromEntries(balances)).toEqual({ S1: 0, 'Shop · P1': 0, C1: 0 });
  expect(result.totals.find(row => row.account === 'journal.output')).toMatchObject({ debit: 180, credit: 1800 });
  await db.purchaseEntries.add({ date, billNumber: 'P2', taxableTotalPaise: 500,
    taxTotalPaise: 25, grandTotalPaise: 0 } as PurchaseEntry);
  await expect(documentJournal(date, date)).rejects.toThrow('Invalid document amounts');
});
