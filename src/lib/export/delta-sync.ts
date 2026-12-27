import { requireDataOwner } from '../security/audit-logger';
import { branch, scoped } from '@/lib/database/branch';
import { db } from '@/lib/database/db';
import { Invoice, CreditNote, Quotation, PurchaseEntry, Customer, Product } from '@/types/models';

export interface DeltaSyncPayload {
  branch?: string;
  format: 'pocketbill_delta_sync_v1';
  exportedAt: string;
  sinceDate: string;
  sourceDeviceLabel: string;
  invoices: Invoice[];
  creditNotes: CreditNote[];
  quotations: Quotation[];
  purchaseEntries: PurchaseEntry[];
  customers: Customer[];
  productRefs?: Pick<Product, 'id' | 'barcode' | 'sku' | 'name' | 'unit'>[];
}

export async function exportDeltaSyncPackage(
  sinceDate: string,
  sourceDeviceLabel = 'Counter-01'
): Promise<DeltaSyncPayload> {
  requireDataOwner();
  const [invoices, creditNotes, quotations, purchaseEntries, customers] = await Promise.all([
    db.invoices.where('date').aboveOrEqual(sinceDate).toArray(),
    db.creditNotes.where('date').aboveOrEqual(sinceDate).toArray(),
    db.quotations.where('date').aboveOrEqual(sinceDate).toArray(),
    db.purchaseEntries.where('date').aboveOrEqual(sinceDate).toArray(),
    db.customers.toArray(),
  ]);

  const ids = new Set<number>();
  for (const collection of [invoices, creditNotes, quotations, purchaseEntries]) {
    for (const record of collection) {
      for (const item of record.items) if (item.productId != null) ids.add(item.productId);
    }
  }
  const productRefs: DeltaSyncPayload['productRefs'] = [];
  const keys = Array.from(ids);
  for (let start = 0; start < keys.length; start += 500) {
    for (const product of await db.products.bulkGet(keys.slice(start, start + 500))) {
      if (product) {
        const { id, name, sku, barcode, unit } = product;
        productRefs.push({ id, name, sku, barcode, unit });
      }
    }
  }

  return {
    branch, productRefs,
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
  requireDataOwner();
  if ((payload?.branch ?? 'MAIN') !== branch || payload?.format !== 'pocketbill_delta_sync_v1') {
    throw new Error('Invalid delta sync package format.');
  }

  let invoicesAdded = 0;
  let creditNotesAdded = 0;
  let quotationsAdded = 0;
  let purchasesAdded = 0;
  let customersAdded = 0;

  await db.transaction(
    'rw',
    [db.invoices, db.creditNotes, db.quotations, db.purchaseEntries, db.customers, db.suppliers, db.products],
    async () => {
      // Numeric IDs only identify records on the originating device.
      const refs = new Map(payload.productRefs?.map(ref => [ref.id, ref]));
      const resolved = new Map<number, number | undefined>();
      const localItems = async <T extends { productId?: number; name: string; unit: string; sku?: string }>(items: T[]) => {
        const result: T[] = [];
        for (const item of items) {
          const id = item.productId;
          if (id == null) {
            result.push(item);
            continue;
          }
          if (!resolved.has(id)) {
            const ref = refs.get(id);
            const sku = ref?.sku || item.sku;
            const matches = ref?.barcode ? db.products.where('barcode').equals(ref.barcode)
              : sku ? db.products.where('sku').equals(sku)
              : db.products.where('name').equals(ref?.name || item.name);
            const candidates = await matches.filter(p => p.unit === (ref?.unit || item.unit)).limit(2).toArray();
            if (candidates.length !== 1) throw new Error('Missing or ambiguous local product: ' + item.name);
            resolved.set(id, candidates[0].id);
          }
          result.push({ ...item, productId: resolved.get(id) });
        }
        return result;
      };
      const customerIds = new Map<number, number>();
      for (const customer of payload.customers || []) {
        const { id, ...record } = customer;
        const phone = customer.phone?.trim();
        const candidates = phone
          ? await db.customers.where('phone').equals(phone).limit(2).toArray()
          : await db.customers.where('name').equalsIgnoreCase(customer.name.trim())
            .filter(row => !row.phone?.trim()).limit(2).toArray();
        if (candidates.length > 1) throw new Error('Ambiguous customer in counter import.');
        let local = candidates[0]?.id;
        if (local == null) {
          local = await db.customers.add({ ...record, name: record.name.trim(), phone });
          customersAdded++;
        }
        if (id != null) {
          if (customerIds.has(id)) throw new Error('Duplicate source customer ID.');
          customerIds.set(id, local);
        }
      }

      const localCustomer = (id?: number) => {
        if (id == null) return undefined;
        const local = customerIds.get(id);
        if (local == null) throw new Error('Missing customer in counter import.');
        return local;
      };

      for (const { id, ...invoice } of payload.invoices || []) {
        const existing = await db.invoices.where('invoiceNumber').equals(invoice.invoiceNumber).first();
        if (existing) {
          if (existing.createdAt !== invoice.createdAt || existing.grandTotalPaise !== invoice.grandTotalPaise) {
            throw new Error('Conflicting invoice number: ' + invoice.invoiceNumber);
          }
          continue;
        }
        await db.invoices.add({ ...invoice, items: await localItems(invoice.items), customerId: localCustomer(invoice.customerId) });
        invoicesAdded++;
      }

      for (const { id, ...note } of payload.creditNotes || []) {
        if (await db.creditNotes.where('creditNoteNumber').equals(note.creditNoteNumber).count()) continue;
        const original = await db.invoices.where('invoiceNumber').equals(note.originalInvoiceNumber).first();
        if (original?.id == null) throw new Error('Missing original invoice: ' + note.originalInvoiceNumber);
        await db.creditNotes.add({ ...note, items: await localItems(note.items), originalInvoiceId: original.id, customerId: localCustomer(note.customerId) });
        creditNotesAdded++;
      }

      for (const { id, ...quote } of payload.quotations || []) {
        if (await db.quotations.where('quoteNumber').equals(quote.quoteNumber).count()) continue;
        await db.quotations.add({ ...quote, items: await localItems(quote.items), customerId: localCustomer(quote.customerId) });
        quotationsAdded++;
      }

      for (const { id, ...purchase } of payload.purchaseEntries || []) {
        const duplicate = await db.purchaseEntries.where('billNumber').equals(purchase.billNumber)
          .filter(row => row.supplierName.toLowerCase() === purchase.supplierName.toLowerCase()).first();
        if (duplicate) continue;
        const suppliers = purchase.supplierGstin
          ? await db.suppliers.where('gstin').equalsIgnoreCase(purchase.supplierGstin).limit(2).toArray()
          : await db.suppliers.where('name').equalsIgnoreCase(purchase.supplierName).limit(2).toArray();
        await db.purchaseEntries.add({ ...purchase, items: await localItems(purchase.items), supplierId: suppliers.length === 1 ? suppliers[0].id : undefined });
        purchasesAdded++;
      }
    }
  );

  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const ch = new BroadcastChannel(scoped('pocketbill_sync'));
      ch.postMessage({ type: 'delta_merged', timestamp: new Date().toISOString() });
      ch.close();
    } catch {}
  }

  return { invoicesAdded, creditNotesAdded, quotationsAdded, purchasesAdded, customersAdded };
}
