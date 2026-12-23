import { expect, it } from 'vitest';
import { nextVisit, recordVisit, stockUnits, type Visit } from '../report-period';

it('counts distinct visit days and predicts from the mean interval across month boundaries', () => {
  const visits = new Map<number, Visit>();
  for (const day of ['24', '24', '27']) recordVisit(visits, 1, 'A', '2026-02-' + day);
  expect(nextVisit(visits.get(1)!)).toBeUndefined();
  recordVisit(visits, 1, 'A', '2026-02-28');
  expect(nextVisit(visits.get(1)!)).toBe('2026-03-02');
});

it('uses packs for replenishment and cost even for older loose invoices', () => {
  const line = { quantity: 3, isLooseUnit: true, packSize: 12 };
  expect(stockUnits(line)).toBe(0.25);
  expect(stockUnits({ ...line, stockQuantitySold: 0.3 })).toBe(0.3);
  expect(stockUnits({ quantity: 3, stockQuantitySold: 0 })).toBe(3);
});
