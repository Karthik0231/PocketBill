import { db } from '@/lib/database/db';
import { Invoice, CreditNote, Quotation, PurchaseEntry, Customer } from '@/types/models';

export interface DeltaSyncPayload {
  format: 'pocketbill_delta_sync_v1';
  exportedAt: string;
  sinceDate: string;
  sourceDeviceLabel: string;
  invoices: Invoice[];
  creditNotes: CreditNote[];
  quotations: Quotation[];
  purchaseEntries: PurchaseEntry[];
  customers: Customer[];
}

export async function exportDeltaSyncPackage(
  sinceDate: string,
  sourceDeviceLabel = 'Counter-01'
): Promise<DeltaSyncPayload> {
  const [invoices, creditNotes, quotations, purchaseEntries, customers] = await Promise.all([
    db.invoices.where('date').aboveOrEqual(sinceDate).toArray(),
    db.creditNotes.where('date').aboveOrEqual(sinceDate).toArray(),
    db.quotations.where('date').aboveOrEqual(sinceDate).toArray(),
    db.purchaseEntries.where('date').aboveOrEqual(sinceDate).toArray(),
    db.customers.toArray(),
  ]);

  return {
    format: 'pocketbill_delta_sync_v1',
    exportedAt: new Date().toISOString(),
    sinceDate,
    sourceDeviceLabel,
    invoices,
    creditNotes,
    quotations,
    purchaseEntries,
    customers,
  };
}

export async function mergeDeltaSyncPackage(payload: DeltaSyncPayload): Promise<{
  invoicesAdded: number;
  creditNotesAdded: number;
  quotationsAdded: number;
  purchasesAdded: number;
  customersAdded: number;
}> {
  if (payload?.format !== 'pocketbill_delta_sync_v1') {
    throw new Error('Invalid delta sync package format.');
  }

  let invoicesAdded = 0;
  let creditNotesAdded = 0;
  let quotationsAdded = 0;
  let purchasesAdded = 0;
  let customersAdded = 0;

  await db.transaction(
    'rw',
    [db.invoices, db.creditNotes, db.quotations, db.purchaseEntries, db.customers],
    async () => {
      // 1. Merge Customers (dedup by phone or exact name)
      const existingCustomers = await db.customers.toArray();
      const custByKey = new Set(
        existingCustomers.map((c) => (c.phone ? `ph:${c.phone.trim()}` : `nm:${c.name.trim().toLowerCase()}`))
      );
      for (const c of payload.customers || []) {
        const key = c.phone ? `ph:${c.phone.trim()}` : `nm:${c.name.trim().toLowerCase()}`;
        if (!custByKey.has(key)) {
          const { id: _id, ...rest } = c;
          await db.customers.add(rest);
          custByKey.add(key);
          customersAdded++;
        }
      }

      // 2. Merge Invoices (dedup by unique invoiceNumber)
      const existingInvNums = new Set((await db.invoices.toArray()).map((i) => i.invoiceNumber));
      for (const inv of payload.invoices || []) {
        if (!existingInvNums.has(inv.invoiceNumber)) {
          const { id: _id, ...rest } = inv;
          await db.invoices.add(rest);
          existingInvNums.add(inv.invoiceNumber);
          invoicesAdded++;
        }
      }

      // 3. Merge Credit Notes (dedup by unique creditNoteNumber)
      const existingCnNums = new Set((await db.creditNotes.toArray()).map((cn) => cn.creditNoteNumber));
      for (const cn of payload.creditNotes || []) {
        if (!existingCnNums.has(cn.creditNoteNumber)) {
          const { id: _id, ...rest } = cn;
          await db.creditNotes.add(rest);
          existingCnNums.add(cn.creditNoteNumber);
          creditNotesAdded++;
        }
      }

      // 4. Merge Quotations (dedup by unique quoteNumber)
      const existingQtNums = new Set((await db.quotations.toArray()).map((q) => q.quoteNumber));
      for (const q of payload.quotations || []) {
        if (!existingQtNums.has(q.quoteNumber)) {
          const { id: _id, ...rest } = q;
          await db.quotations.add(rest);
          existingQtNums.add(q.quoteNumber);
          quotationsAdded++;
        }
      }

      // 5. Merge Purchase Entries (dedup by billNumber + supplierName)
      const existingPurKeys = new Set(
        (await db.purchaseEntries.toArray()).map((p) => `${p.billNumber}__${p.supplierName.toLowerCase()}`)
      );
      for (const p of payload.purchaseEntries || []) {
        const k = `${p.billNumber}__${p.supplierName.toLowerCase()}`;
        if (!existingPurKeys.has(k)) {
          const { id: _id, ...rest } = p;
          await db.purchaseEntries.add(rest);
          existingPurKeys.add(k);
          purchasesAdded++;
        }
      }
    }
  );

  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const ch = new BroadcastChannel('pocketbill_sync');
      ch.postMessage({ type: 'delta_merged', timestamp: new Date().toISOString() });
      ch.close();
    } catch {}
  }

  return { invoicesAdded, creditNotesAdded, quotationsAdded, purchasesAdded, customersAdded };
}
