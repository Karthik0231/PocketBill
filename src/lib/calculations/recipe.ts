import { db } from '@/lib/database/db';
import type { Product, RecipeLine } from '@/types/models';
import { toPaise } from './money';

export function recipeCost(lines: RecipeLine[], ingredients: (Product | undefined)[], portions = 1) {
  let cost = 0;
  for (const [index, line] of lines.entries()) {
    const product = ingredients[index];
    const price = product?.costPricePaise ?? (product?.costPrice != null ? toPaise(product.costPrice) : undefined);
    if (price == null || product?.unit !== line.unit) return undefined;
    cost += line.quantity * portions * price;
  }
  return Math.round(cost);
}

// Runs inside the checkout transaction. A missing ingredient aborts the whole invoice.
export async function consumeRecipe(dish: Product, portions: number, referenceId: string, date: string,
  allowNegative: boolean, invalid: string, shortage: (name: string, available: number) => string) {
  const lines = dish.recipe ?? [];
  const ids = lines.map(line => line.productId);
  if (!lines.length || new Set(ids).size !== lines.length || dish.trackInventory) throw new Error(invalid);
  const ingredients = await db.products.bulkGet(ids);
  for (const [index, line] of lines.entries()) {
    const product = ingredients[index];
    const change = -Math.round(line.quantity * portions * 10000) / 10000;
    if (!product?.isActive || !product.trackInventory || product.recipe?.length || product.unit !== line.unit ||
        product.id === dish.id || !Number.isFinite(change) || change >= 0 || !Number.isFinite(product.stockQuantity)) {
      throw new Error(invalid);
    }
    const previousStock = product.stockQuantity;
    const newStock = Math.round((previousStock + change) * 10000) / 10000;
    if (!allowNegative && newStock < 0) throw new Error(shortage(product.name, previousStock));
    await db.products.update(line.productId, { stockQuantity: newStock, updatedAt: date });
    await db.stockMovements.add({
      productId: line.productId, productName: product.name, previousStock, newStock, change,
      type: 'sale', date, referenceId, notes: dish.name,
    });
  }
  return recipeCost(lines, ingredients, portions);
}
