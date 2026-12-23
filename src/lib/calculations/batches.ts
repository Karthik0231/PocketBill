import { db } from '@/lib/database/db';
import type { BatchAllocation } from '@/types/models';

// Caller owns the invoice transaction. Batch quantities are in the product's stock unit.
export async function allocateBatches(productId: number, quantity: number, month: string, message: string) {
  const batches = await db.medicineBatches.where('productId').equals(productId).sortBy('expiryDate');
  if (!batches.length) return undefined;
  const allocations: BatchAllocation[] = [];
  let remaining = Math.round(quantity * 10000);
  if (!Number.isSafeInteger(remaining) || remaining <= 0) throw new Error(message);
  for (const batch of batches) {
    if (!batch.id || !/^\d{4}-(0[1-9]|1[0-2])$/.test(batch.expiryDate) || batch.expiryDate < month) continue;
    const available = Math.round((batch.stockQuantity ?? batch.qtyAvailable ?? 0) * 10000);
    if (!Number.isSafeInteger(available) || available <= 0) continue;
    const taken = Math.min(remaining, available);
    allocations.push({ batchId: batch.id, batchNumber: batch.batchNumber, expiryDate: batch.expiryDate, quantity: taken / 10000 });
    await db.medicineBatches.update(batch.id, {
      stockQuantity: (available - taken) / 10000, qtyAvailable: (available - taken) / 10000,
    });
    remaining -= taken;
    if (!remaining) return allocations;
  }
  throw new Error(message);
}

export async function restoreBatch(productId: number, allocation: BatchAllocation, quantity: number) {
  const batch = await db.medicineBatches.get(allocation.batchId);
  if (!batch || productId !== batch.productId || batch.batchNumber !== allocation.batchNumber ||
      batch.expiryDate !== allocation.expiryDate || !(quantity > 0) || quantity > allocation.quantity) throw new Error('Batch mismatch');
  const next = Number(((batch.stockQuantity ?? batch.qtyAvailable ?? 0) + quantity).toFixed(4));
  await db.medicineBatches.update(allocation.batchId, { stockQuantity: next, qtyAvailable: next });
}
