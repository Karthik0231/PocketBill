import { describe, it, expect } from 'vitest';
import { BUILTIN_PACKS } from '../registry';
import { sortBatchesByFefo } from '../pharmacy-pack';
import { isValidImei } from '../electronics-pack';
import { generateGarmentSku } from '../garments-pack';
import { calculateFractionalPrice } from '../hardware-pack';

describe('Block 5 (D3): Retail Domain Packs Verification', () => {
  it('registers all required retail packs in the pack registry', () => {
    const packIds = Object.keys(BUILTIN_PACKS);
    expect(packIds).toContain('kirana-general');
    expect(packIds).toContain('pharmacy-retail');
    expect(packIds).toContain('supermarket-mart');
    expect(packIds).toContain('garments-apparel');
    expect(packIds).toContain('electronics-mobile');
    expect(packIds).toContain('hardware-electrical');

    // Validate structure of each pack
    for (const [id, pack] of Object.entries(BUILTIN_PACKS)) {
      expect(pack.id).toBe(id);
      expect(pack.name.length).toBeGreaterThan(0);
      expect(pack.starterCategories.length).toBeGreaterThan(0);
      expect(pack.terminology.item).toBeDefined();
      expect(pack.terminology.total).toBeDefined();
    }
  });

  it('correctly sorts pharmacy batches using FEFO (First-Expiry-First-Out)', () => {
    const batches = [
      { batchNumber: 'B103', expiryDate: '2027-05', mrpPaise: 5000, stockQuantity: 20 },
      { batchNumber: 'B101', expiryDate: '2026-08', mrpPaise: 5000, stockQuantity: 10 },
      { batchNumber: 'B102', expiryDate: '2026-12', mrpPaise: 5000, stockQuantity: 15 },
    ];

    const sorted = sortBatchesByFefo(batches);
    expect(sorted.map((b) => b.batchNumber)).toEqual(['B101', 'B102', 'B103']);
  });

  it('validates 15-digit IMEI numbers using Luhn checksum', () => {
    // Valid 15-digit test IMEI (passes Luhn algorithm: sum = 70)
    const validImei = '356938035643809';
    expect(isValidImei(validImei)).toBe(true);

    // Invalid IMEIs
    expect(isValidImei('123456789012345')).toBe(false); // bad checksum
    expect(isValidImei('12345')).toBe(false); // too short
    expect(isValidImei('35693803564380A')).toBe(false); // contains letter
  });

  it('generates standardized variant SKUs for garment size-color matrix', () => {
    const sku1 = generateGarmentSku('SHIRT-SLIM', 'XL', 'Navy');
    expect(sku1).toBe('SHIRTSLIM-XL-NAV');

    const sku2 = generateGarmentSku('KURTI102', 'M', 'Red');
    expect(sku2).toBe('KURTI102-M-RED');
  });

  it('accurately computes fractional prices for hardware and building supplies', () => {
    // 2.5 meters at Rs 45.00 (4500 paise)
    expect(calculateFractionalPrice(4500, 2.5)).toBe(11250);

    // 0.75 kg at Rs 120.00 (12000 paise)
    expect(calculateFractionalPrice(12000, 0.75)).toBe(9000);

    // Invalid inputs return 0
    expect(calculateFractionalPrice(4500, -1)).toBe(0);
    expect(calculateFractionalPrice(NaN, 2)).toBe(0);
  });
});
