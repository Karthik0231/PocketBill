export function localDay(date = new Date()) {
  return date.toLocaleDateString('sv-SE');
}

export function reportPeriod(period: 'today' | '7days' | 'this_month' | 'custom',
  from: string, to: string, now = new Date()) {
  if (period === 'custom') return { start: from, end: to };
  const start = new Date(now);
  if (period === '7days') start.setDate(start.getDate() - 6);
  if (period === 'this_month') start.setDate(1);
  return { start: localDay(start), end: localDay(now) };
}

/** Whole selling units needed for forecast demand plus the configured reserve. */
export function reorderQuantity(stock: number, reserve: number, sold: number, days: number, coverage: number) {
  const demand = Math.max(0, sold) * coverage / Math.max(1, days);
  return Math.max(0, Math.ceil(demand + Math.max(0, reserve) - stock - 1e-9));
}
