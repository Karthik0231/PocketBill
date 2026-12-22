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
