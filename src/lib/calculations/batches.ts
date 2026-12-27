import type { Product } from '@/types/models';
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


export function isTrackedMedicine(product: Product) {
  return product.isActive && product.trackInventory && !!String(product.domainFields?.batchNumber ?? '').trim()
    && /^\d{4}-(0[1-9]|1[0-2])$/.test(String(product.domainFields?.expiryDate ?? ''));
}

// Batches assign stock already received. They never increase the product balance.
export function registerLot(productId: number, number: string, expiry: string, quantity: number) {
  return db.transaction('rw', db.products, db.medicineBatches, async () => {
    const product = await db.products.get(productId);
    if (!product || !isTrackedMedicine(product) || !number.trim() || !/^\d{4}-(0[1-9]|1[0-2])$/.test(expiry)
      || !Number.isFinite(quantity) || quantity <= 0 || Number(quantity.toFixed(4)) !== quantity) return false;
    const lots = await db.medicineBatches.where('productId').equals(productId).toArray();
    const assigned = lots.reduce((sum, lot) => sum + (lot.stockQuantity ?? lot.qtyAvailable ?? 0), 0);
    if (!Number.isFinite(product.stockQuantity) || !Number.isFinite(assigned) ||
      assigned + quantity > product.stockQuantity + 1e-9 ||
      lots.some(lot => lot.batchNumber.trim().toLowerCase() === number.trim().toLowerCase())) return false;
    await db.medicineBatches.add({
      productId, productName: product.name, batchNumber: number.trim(), expiryDate: expiry,
      stockQuantity: quantity, mrpPaise: product.mrpPaise ?? Math.round((product.mrp ?? product.sellingPrice) * 100),
      purchaseRatePaise: product.costPricePaise ?? Math.round((product.costPrice ?? 0) * 100),
      createdAt: new Date().toISOString(),
    });
    return true;
  });
}
