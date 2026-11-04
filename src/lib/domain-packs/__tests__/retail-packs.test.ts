import { describe, it, expect } from 'vitest';
import { BUILTIN_PACKS } from '../registry';
import { sortBatchesByFefo } from '../pharmacy-pack';
import { isValidImei } from '../electronics-pack';
import { generateGarmentSku, buildGarmentMatrix } from '../garments-pack';
import { calculateFractionalPrice, calculateCuttingWaste } from '../hardware-pack';
import { parseScaleBarcode, getEffectivePricePaise } from '../supermarket-pack';
import { calculateLooseWeightPaise } from '../kirana-pack';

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

  it('builds garment size-color variant matrix with dedicated SKUs and initial stock', () => {
    const matrix = buildGarmentMatrix('JEANS', ['30', '32'], ['Blue', 'Black'], 5);
    expect(matrix.length).toBe(4);
    expect(matrix[0].sku).toBe('JEANS-30-BLU');
    expect(matrix[0].stockQty).toBe(5);
    expect(matrix[3].sku).toBe('JEANS-32-BLA');
  });

  it('calculates cutting waste and remaining offcut for pipe/wire accurately', () => {
    // 6.0m standard pipe cut into 4 pieces of 1.4m = 5.6m used, 0.4m scrap (6.7% waste)
    const waste = calculateCuttingWaste(6.0, [{ length: 1.4, count: 4 }]);
    expect(waste.totalUsed).toBe(5.6);
    expect(waste.remainingOffcut).toBe(0.4);
    expect(waste.wastePercentage).toBe(6.7);
  });

  it('decodes supermarket weighing scale EAN-13 barcodes with 20 prefix', () => {
    // 20 + 12345 (item) + 01500 (1500g = 1.5kg) + 9 (checksum)
    const scale = parseScaleBarcode('2012345015009');
    expect(scale.isScaleBarcode).toBe(true);
    expect(scale.itemCode).toBe('12345');
    expect(scale.weightGrams).toBe(1500);
    expect(scale.weightKg).toBe(1.5);

    // Non-scale barcode
    expect(parseScaleBarcode('8901030383748').isScaleBarcode).toBe(false);
    expect(parseScaleBarcode('20123').isScaleBarcode).toBe(false);
  });

  it('applies party/wholesale rates when customer is designated wholesale', () => {
    // Retail Rs 100 (10000 paise), Wholesale Rs 85 (8500 paise)
    expect(getEffectivePricePaise(10000, 8500, true)).toBe(8500);
    expect(getEffectivePricePaise(10000, 8500, false)).toBe(10000);
    expect(getEffectivePricePaise(10000, undefined, true)).toBe(10000);
  });

  it('calculates loose weight price in integer paise for kirana grains', () => {
    // 250g of Toor Dal at Rs 140/kg (14000 paise/kg) -> 3500 paise (Rs 35.00)
    expect(calculateLooseWeightPaise(14000, 250)).toBe(3500);

    // 100g at Rs 60/kg (6000 paise/kg) -> 600 paise (Rs 6.00)
    expect(calculateLooseWeightPaise(6000, 100)).toBe(600);
  });
});
