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

export function stockUnits(line: { quantity: number; stockQuantitySold?: number; isLooseUnit?: boolean; packSize?: number }) {
  if (line.stockQuantitySold && line.stockQuantitySold > 0) return line.stockQuantitySold;
  return line.isLooseUnit && line.packSize && line.packSize > 1 ? line.quantity / line.packSize : line.quantity;
}

// The date index supplies visits in ascending order. Multiple bills on one day count once.
export function recordVisit(visits: Map<number, Visit>, id: number, name: string, date: string) {
  const previous = visits.get(id);
  if (previous?.last === date) return;
  visits.set(id, { name, first: previous?.first ?? date, last: date, count: (previous?.count ?? 0) + 1 });
}

export interface Visit { name: string; first: string; last: string; count: number }

export function nextVisit(visit: Visit) {
  if (visit.count < 3) return;
  const last = Date.parse(visit.last);
  const interval = Math.round((last - Date.parse(visit.first)) / 86400000 / (visit.count - 1));
  if (interval > 0) return new Date(last + interval * 86400000).toISOString().slice(0, 10);
}
