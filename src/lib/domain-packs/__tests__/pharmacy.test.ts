import { describe, it, expect } from 'vitest';
import {
  MedicineBatch,
  sortBatchesFefo,
  getExpiryAlertLevel,
  calculateLooseUnitPricePaise,
  calculateStripUnits,
  formatScheduleHPrintText,
  ScheduleHEntry,
  SCHEDULE_H_STATUTORY_WARNING,
} from '../pharmacy-pack';

describe('Block C (7): Pharmacy Deep Dive Verification', () => {
  const dummyBatches: MedicineBatch[] = [
    {
      id: 1,
      productId: 101,
      batchNumber: 'B-2027',
      expiryDate: '2027-06',
      mrpPaise: 12000,
      purchaseRatePaise: 8000,
      qtyAvailable: 50,
      stripPackSize: 10,
    },
    {
      id: 2,
      productId: 101,
      batchNumber: 'B-EXP-SOON',
      expiryDate: '2026-11',
      mrpPaise: 12000,
      purchaseRatePaise: 8000,
      qtyAvailable: 25,
      stripPackSize: 10,
    },
    {
      id: 3,
      productId: 101,
      batchNumber: 'B-MID',
      expiryDate: '2026-12',
      mrpPaise: 12000,
      purchaseRatePaise: 8000,
      qtyAvailable: 15,
      stripPackSize: 10,
    },
  ];

  it('sorts batches strictly by FEFO (First-Expiry-First-Out)', () => {
    const sorted = sortBatchesFefo(dummyBatches);
    expect(sorted[0].batchNumber).toBe('B-EXP-SOON');
    expect(sorted[1].batchNumber).toBe('B-MID');
    expect(sorted[2].batchNumber).toBe('B-2027');
  });

  it('evaluates expiry alert levels at 30, 60, 90 days correctly', () => {
    const refDate = new Date('2026-11-04T00:00:00.000Z');

    // Expired (October 2026)
    const alertExpired = getExpiryAlertLevel('2026-10', refDate);
    expect(alertExpired.level).toBe('expired');

    // Within 30 days (November 2026)
    const alert30 = getExpiryAlertLevel('2026-11', refDate);
    expect(alert30.level).toBe('critical_30');
    expect(alert30.label).toContain('Expires within 30 days');

    // Within 60 days (December 2026)
    const alert60 = getExpiryAlertLevel('2026-12', refDate);
    expect(alert60.level).toBe('warning_60');
    expect(alert60.label).toContain('Expires within 60 days');

    // Within 90 days (January 2027)
    const alert90 = getExpiryAlertLevel('2027-01', refDate);
    expect(alert90.level).toBe('notice_90');
    expect(alert90.label).toContain('Expires within 90 days');

    // Far future (June 2027)
    const alertValid = getExpiryAlertLevel('2027-06', refDate);
    expect(alertValid.level).toBe('valid');
  });

  it('calculates loose unit tablet price using pure integer math', () => {
    // 10 tablets per strip, Rs 120 strip price (12000 paise) -> 1200 paise per tablet
    expect(calculateLooseUnitPricePaise(12000, 10)).toBe(1200);

    // 15 tablets per strip, Rs 100 strip price (10000 paise) -> 666 paise per tablet (integer floor)
    expect(calculateLooseUnitPricePaise(10000, 15)).toBe(666);

    // Edge cases
    expect(calculateLooseUnitPricePaise(0, 10)).toBe(0);
    expect(calculateLooseUnitPricePaise(12000, 0)).toBe(0);
  });

  it('calculates strip to loose tablet quantities accurately', () => {
    const result = calculateStripUnits(3, 10);
    expect(result.totalTablets).toBe(30);
    expect(result.stripFormatted).toBe('3 strip(s) (30 tablets)');
  });

  it('formats statutory Schedule H / H1 register with warning notice', () => {
    const entries: ScheduleHEntry[] = [
      {
        date: '2026-11-04',
        patientName: 'Sunil Kumar',
        patientAddress: 'Jayanagar, Bengaluru',
        doctorName: 'Dr. R. Sharma (KMC 4892)',
        medicineName: 'Amoxicillin 500mg',
        batchNumber: 'AMX-491',
        quantity: 10,
        unit: 'capsules',
      },
    ];

    const printOutput = formatScheduleHPrintText(entries);

    expect(printOutput).toContain('SCHEDULE H / H1 PRESCRIPTION DRUG REGISTER');
    expect(printOutput).toContain(SCHEDULE_H_STATUTORY_WARNING);
    expect(printOutput).toContain('Sunil Kumar');
    expect(printOutput).toContain('Dr. R. Sharma');
    expect(printOutput).toContain('Amoxicillin 500mg');
    expect(printOutput).toContain('AMX-491');
  });
});

