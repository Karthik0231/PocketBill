import type { Product } from '@/types/models';
import type { DomainFieldConfig } from '@/types/domain-pack';
import { db } from '@/lib/database/db';
import { localDay } from '@/lib/calculations/report-period';

const labels = new Set('size color brand serialNumber warrantyMonths modelNumber specification saltComposition spiceLevel kitchenStation isParcelChargeApplicable durationMinutes aisle sevaTiming is80gEligible prasadaIncluded'.split(' '));

export function catalogLabel(field: DomainFieldConfig, t: (key: string) => string) {
  if (labels.has(field.key)) return t('catalog.' + field.key);
  if (field.key === 'batchNumber') return t('service.batch');
  if (field.key === 'expiryDate') return t('ui.expiry');
  if (field.key === 'defaultCommissionPercent') return t('salon.commission_pct');
  return field.label;
}

export function availablePortions(dish: Product, products: Map<number, Product>) {
  if (!dish.recipe?.length) return undefined;
  let portions = Infinity;
  for (const line of dish.recipe) {
    const item = products.get(line.productId);
    if (!item?.isActive || !item.trackInventory || item.recipe?.length || item.unit !== line.unit ||
        !(line.quantity > 0) || !Number.isFinite(item.stockQuantity)) return 0;
    portions = Math.min(portions, Math.floor((item.stockQuantity + 1e-9) / line.quantity));
  }
  return Math.max(0, portions);
}

export async function recentSales(days: number, now = new Date()) {
  const start = new Date(now);
  start.setDate(start.getDate() - days + 1);
  const sold = new Set<number>();
  await db.invoices.where('date').between(localDay(start), localDay(now), true, true).each(invoice => {
    if (invoice.status !== 'finalized') return;
    for (const item of invoice.items) if (item.productId && item.quantity > 0) sold.add(item.productId);
  });
  return { days, sold };
}

export async function duplicateDevice(product: Partial<Product>, id?: number) {
  const normalize = (value: unknown) => String(value ?? '').trim().toUpperCase();
  const keys = ['imei', 'serialNumber'].filter(key => normalize(product.domainFields?.[key]));
  if (!keys.length) return false;
  return Boolean(await db.products.filter(other => other.id !== id && keys.some(key =>
    normalize(other.domainFields?.[key]) === normalize(product.domainFields?.[key]))).first());
}
