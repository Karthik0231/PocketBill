import type { CheckoutSource, Product, RunningOrderItem } from '@/types/models';
import { db } from '@/lib/database/db';
import { toPaise, toRupees } from '@/lib/calculations/money';

export const pricePaise = (product: Pick<Product, 'sellingPrice' | 'sellingPricePaise'>) =>
  product.sellingPricePaise ?? toPaise(product.sellingPrice);

export function serviceLine(product: Pick<Product, 'id' | 'name' | 'unit' | 'gstRate' | 'pricingType' | 'sku' | 'hsnSac'>, quantity: number, amount: number) {
  return {
    id: String(crypto.randomUUID()), productId: product.id, name: product.name,
    sku: product.sku || '', hsnSac: product.hsnSac || '', unit: product.unit,
    quantity, unitPrice: toRupees(amount), unitPricePaise: amount,
    pricingType: product.pricingType, discountType: 'percentage', discountValue: 0,
    gstRate: product.gstRate,
  };
}

// Run inside the caller's transaction so a second till cannot replace a live draft.
export async function stageCheckout(source: CheckoutSource, billItems: ReturnType<typeof serviceLine>[], billNotes: string) {
  const existing = await db.drafts.get('current_draft');
  const matches = (other?: CheckoutSource) => other?.kind === source.kind && other.id === source.id;
  if (existing) {
    const previous = existing.data.checkoutSource;
    if (!matches(previous)) return 'busy';
    return source.kind === 'table' && previous.revision !== source.revision ? 'changed' : 'billing';
  }
  if (await db.heldBills.filter(bill => matches(bill.cartData?.checkoutSource)).first()) return 'held';
  await db.drafts.put({
    id: 'current_draft', savedAt: new Date().toISOString(),
    data: { billItems, selectedCustomer: null, billNotes, checkoutSource: source },
  });
  return 'billing';
}

// Commit the invoice and its source record together. Reject duplicate or stale checkouts.
export async function settleCheckout(source: CheckoutSource, invoiceNumber: string, updatedAt: string) {
  const draft = await db.drafts.get('current_draft');
  const current = draft?.data?.checkoutSource;
  if (current?.kind !== source.kind || current.id !== source.id) return false;
  if (source.kind === 'table') {
    const table = await db.diningTables.get(source.tableId);
    const order = await db.runningOrders.get(source.id);
    if (table?.activeOrderId !== source.id || !order || order.status === 'settled' ||
        order.updatedAt !== source.revision || !order.items.length) return false;
    await db.runningOrders.update(source.id, { status: 'settled', invoiceNumber, updatedAt });
    await db.diningTables.update(source.tableId, {
      status: 'available', activeOrderId: undefined, openedAt: undefined,
    });
  } else {
    const visit = await db.salonAppointments.get(source.id);
    if (!visit || visit.invoiceNumber || visit.status === 'cancelled') return false;
    await db.salonAppointments.update(source.id, { status: 'completed', invoiceNumber, updatedAt });
  }
  return true;
}

// Older floor entries used rupees, while transfers from POS already used paise.
export const orderPrice = (item: RunningOrderItem) =>
  item.priceRecordedInPaise || /^ro-\d+-\d+$/.test(item.id)
    ? item.unitPricePaise : toPaise(item.unitPricePaise);

export async function stageTable(tableId: number, orderId: number) {
  return db.transaction('rw',
    [db.runningOrders, db.diningTables, db.products, db.heldBills, db.drafts], async () => {
      const order = await db.runningOrders.get(orderId);
      const table = await db.diningTables.get(tableId);
      if (!order || !table || order.tableNumber !== table.tableNumber ||
          (table.activeOrderId && table.activeOrderId !== orderId) ||
          order.status === 'settled' || !order.items.length) return 'changed';
      const menu = await db.products.bulkGet(order.items.map(item => item.productId));
      const lines = [];
      for (const [index, item] of order.items.entries()) {
        const product = menu[index];
        if (item.productId && !product?.isActive) return 'changed';
        lines.push({ ...serviceLine(product ?? {
          name: item.name, unit: item.unit ?? 'pcs', gstRate: item.gstRate ?? 0,
          pricingType: item.pricingType ?? 'inclusive',
        }, item.quantity, orderPrice(item)), id: item.id });
      }
      const state = await stageCheckout({
        kind: 'table', id: orderId, tableId, revision: order.updatedAt,
      }, lines, table.tableNumber);
      if (state === 'billing') {
        await db.runningOrders.update(orderId, { status: 'billed' });
        await db.diningTables.update(tableId, { status: 'billed', activeOrderId: orderId });
      }
      return state;
    });
}


// A transfer keeps the source order ID. A merge retains the destination ID
// and links active kitchen work to the combined order without firing it twice.
export async function moveTableOrder(from: number, to: number, orderId: number, revision: string, expectedTarget?: number) {
  if (from === to) return false;
  return db.transaction('rw', db.diningTables, db.runningOrders, db.kotTickets, async () => {
    const [source, target] = await db.diningTables.bulkGet([from, to]);
    if (!source || !target || source.activeOrderId !== orderId || target.activeOrderId !== expectedTarget ||
        source.status !== 'occupied' || target.status !== (expectedTarget ? 'occupied' : 'available')) return false;
    const order = await db.runningOrders.get(orderId);
    if (!order || order.status !== 'open' || order.updatedAt !== revision || order.tableNumber !== source.tableNumber) return false;
    const destination = expectedTarget ? await db.runningOrders.get(expectedTarget) : undefined;
    if (expectedTarget && (!destination || destination.status !== 'open' || destination.tableNumber !== target.tableNumber)) return false;

    const now = new Date().toISOString();
    const activeOrderId = expectedTarget ?? orderId;
    if (destination) {
      const ids = new Set(destination.items.map(item => item.id));
      if (order.items.some(item => ids.has(item.id))) return false;
      await db.runningOrders.update(activeOrderId, { items: [...destination.items, ...order.items], updatedAt: now });
      await db.runningOrders.update(orderId, { status: 'settled', mergedIntoOrderId: activeOrderId, updatedAt: now });
    } else {
      await db.runningOrders.update(orderId, {
        tableNumber: target.tableNumber, isParcel: target.tableNumber.toLowerCase().includes('parcel'), updatedAt: now,
      });
    }
    await db.kotTickets.where('orderId').equals(orderId)
      .filter(ticket => ticket.stage === 'new' || ticket.stage === 'preparing' || ticket.stage === 'ready')
      .modify({ orderId: activeOrderId, tableNumber: target.tableNumber });
    await db.diningTables.update(from, { activeOrderId: undefined, openedAt: undefined, status: 'available' });
    await db.diningTables.update(to, { activeOrderId, status: 'occupied', openedAt: target.openedAt ?? source.openedAt ?? now });
    return true;
  });
}
