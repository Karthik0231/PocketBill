import { expect, it } from 'vitest';
import { reportPeriod } from '../report-period';

it('includes exactly seven local dates across a year boundary', () => {
  const now = new Date(2026, 0, 2, 0, 15);
  expect(reportPeriod('7days', '', '', now)).toEqual({ start: '2025-12-27', end: '2026-01-02' });
  expect(reportPeriod('this_month', '', '', now)).toEqual({ start: '2026-01-01', end: '2026-01-02' });
  expect(reportPeriod('custom', '2025-12-31', '2026-01-01', now))
    .toEqual({ start: '2025-12-31', end: '2026-01-01' });
});
