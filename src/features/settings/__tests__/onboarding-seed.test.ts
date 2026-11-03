import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '@/lib/database/db';
import { INDUSTRY_PRESETS } from '@/lib/data/industry-presets';

describe('Phase 2A Preset Seeding Transaction Safety', () => {
  beforeEach(async () => {
    await db.products.clear();
    await db.settings.clear();
    await db.settings.put({
      id: 'current',
      business: { name: 'Seed Test' } as any,
      invoice: {} as any,
      tax: { defaultPricingType: 'exclusive', defaultGstRate: 18 } as any,
      billing: { defaultUnit: 'pcs', industry: 'kirana' } as any,
      ui: {} as any,
    });
  });

  it('atomically rolls back settings and products if an error occurs during seeding', async () => {
    const preset = INDUSTRY_PRESETS.kirana;
    const initialProductCount = await db.products.count();
    expect(initialProductCount).toBe(0);

    const initialSettings = await db.settings.get('current');
    expect(initialSettings?.tax.defaultGstRate).toBe(18);

    // Simulate an atomic seed attempt where product bulkAdd or post-operation throws
    const seedAttempt = async () => {
      await db.transaction('rw', [db.settings, db.products], async () => {
        // Step 1: Update settings inside tx
        await db.settings.put({
          ...initialSettings!,
          tax: {
            ...initialSettings!.tax,
            defaultGstRate: preset.defaultGstRate, // 5%
          },
        });

        // Step 2: Add starter products
        const items = preset.starterProducts.map((p) => ({
          name: p.name,
          category: p.category,
          unit: p.unit as any,
          sellingPrice: p.sellingPrice,
          gstRate: p.gstRate as any,
          pricingType: p.pricingType,
          stockQuantity: 50,
          isActive: true,
          trackInventory: true,
          createdAt: '',
          updatedAt: '',
        }));

        await db.products.bulkAdd(items);

        // Step 3: Intentional error to simulate failure midway
        throw new Error('Simulated disk failure during preset seeding');
      });
    };

    // Assert that the transaction threw
    await expect(seedAttempt()).rejects.toThrow('Simulated disk failure during preset seeding');

    // Assert atomic rollback: ZERO starter products in database
    const postProductCount = await db.products.count();
    expect(postProductCount).toBe(0);

    // Assert settings rolled back to initial state (18% GST, not 5%)
    const postSettings = await db.settings.get('current');
    expect(postSettings?.tax.defaultGstRate).toBe(18);
  });
});
