/**
 * Price-to-Quantity Converter for Indian Retail POS.
 * Solves customer workflow: "Give me ₹50 worth of sugar" or "Give me ₹20 worth of coriander".
 */

export interface PriceToQtyResult {
  quantity: number;
  exactAmountRupees: number;
  formattedDisplay: string;
}

export function calculateQuantityFromRupees(
  targetRupees: number,
  unitPriceRupees: number,
  decimals: number = 3
): PriceToQtyResult {
  if (targetRupees <= 0 || unitPriceRupees <= 0) {
    return {
      quantity: 0,
      exactAmountRupees: 0,
      formattedDisplay: '0',
    };
  }

  const rawQty = targetRupees / unitPriceRupees;
  const factor = Math.pow(10, decimals);
  const roundedQty = Math.round(rawQty * factor) / factor;
  const exactAmount = Math.round(roundedQty * unitPriceRupees * 100) / 100;

  return {
    quantity: roundedQty,
    exactAmountRupees: exactAmount,
    formattedDisplay: roundedQty.toFixed(decimals).replace(/\.?0+$/, ''),
  };
}

export function calculateRupeesFromQuantity(
  quantity: number,
  unitPriceRupees: number
): number {
  if (quantity <= 0 || unitPriceRupees <= 0) return 0;
  return Math.round(quantity * unitPriceRupees * 100) / 100;
}

/**
 * Returns user-friendly unit conversion (e.g., 0.25 kg -> "250 gm", 0.5 ltr -> "500 ml")
 */
export function formatFriendlyQuantity(qty: number, unit: string): string {
  if (unit.toLowerCase() === 'kg' && qty < 1 && qty > 0) {
    const gm = Math.round(qty * 1000);
    return `${gm} gm`;
  }
  if (unit.toLowerCase() === 'ltr' && qty < 1 && qty > 0) {
    const ml = Math.round(qty * 1000);
    return `${ml} ml`;
  }
  return `${qty} ${unit}`;
}

