import { reorderQuantity } from '../report-period';
import { expect, it } from 'vitest';
import { reportPeriod } from '../report-period';

it('includes exactly seven local dates across a year boundary', () => {
  const now = new Date(2026, 0, 2, 0, 15);
  expect(reportPeriod('7days', '', '', now)).toEqual({ start: '2025-12-27', end: '2026-01-02' });
  expect(reportPeriod('this_month', '', '', now)).toEqual({ start: '2026-01-01', end: '2026-01-02' });
  expect(reportPeriod('custom', '2025-12-31', '2026-01-01', now))
    .toEqual({ start: '2025-12-31', end: '2026-01-01' });
});

it('covers demand and reserve without ordering excess stock', () => {
  expect(reorderQuantity(3, 5, 30, 30, 7)).toBe(9);
  expect(reorderQuantity(12, 5, 30, 30, 7)).toBe(0);
  expect(reorderQuantity(-1, 2, 0, 7, 14)).toBe(3);
  expect(reorderQuantity(0.2, 0, 1.2, 7, 7)).toBe(1);
});
