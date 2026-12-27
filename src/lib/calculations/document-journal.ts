import { db } from '@/lib/database/db';

export const accounts = [
  'journal.salesControl', 'reports.taxable_sales', 'journal.output', 'journal.adjustment',
  'ui.return', 'suppliers.total_purchases', 'suppliers.input_gst_itc', 'journal.purchaseControl',
] as const;
export type Account = typeof accounts[number];
type Posting = (date: string, ref: string, account: Account, debit: number, credit: number) => void;

// Document controls show turnover. They deliberately exclude payments and opening balances.
export async function documentJournal(start: string, end: string, post?: Posting) {
  const totals = accounts.map(account => ({ account, debit: 0, credit: 0 }));
  let documents = 0;
  let invalid = false;
  const entry = (date: string, ref: string, lines: [Account, number][]) => {
    if (lines.some(([, value]) => !Number.isSafeInteger(value)) ||
        lines.reduce((sum, [, value]) => sum + value, 0) !== 0) { invalid = true; return; }
    documents++;
    for (const [account, value] of lines) {
      if (!value) continue;
      const row = totals[accounts.indexOf(account)];
      const debit = Math.max(0, value);
      const credit = Math.max(0, -value);
      row.debit += debit;
      row.credit += credit;
      if (!Number.isSafeInteger(row.debit) || !Number.isSafeInteger(row.credit)) { invalid = true; return; }
      post?.(date, ref, account, debit, credit);
    }
  };
  await db.transaction('r', [db.invoices, db.purchaseEntries, db.creditNotes], async () => {
    await db.invoices.where('date').between(start, end, true, true).each(i => {
      if (i.status !== 'finalized') return;
      entry(i.date, i.invoiceNumber, [
        ['journal.salesControl', i.grandTotalPaise], ['reports.taxable_sales', -i.taxableTotalPaise],
        ['journal.output', -i.taxTotalPaise],
        ['journal.adjustment', -i.grandTotalPaise + i.taxableTotalPaise + i.taxTotalPaise],
      ]);
    });
    await db.creditNotes.where('date').between(start, end, true, true).each(n => {
      // Partial returns round each GST component independently from the refunded line total.
      const rounding = n.totalRefundPaise - n.taxableTotalPaise - n.taxTotalPaise;
      if (Math.abs(rounding - (n.roundingPaise ?? 0)) > 4 * n.items.length) { invalid = true; return; }
      entry(n.date, n.creditNoteNumber, [
        ['journal.adjustment', rounding],
        ['ui.return', n.taxableTotalPaise], ['journal.output', n.taxTotalPaise],
        ['journal.salesControl', -n.totalRefundPaise],
      ]);
    });
    await db.purchaseEntries.where('date').between(start, end, true, true).each(p => {
      entry(p.date, p.supplierName + ' · ' + p.billNumber, [
        ['suppliers.total_purchases', p.taxableTotalPaise], ['suppliers.input_gst_itc', p.taxTotalPaise],
        ['journal.purchaseControl', -p.grandTotalPaise],
      ]);
    });
  });
  if (invalid) throw new Error('Invalid document amounts');
  return { totals, documents };
}
