import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '../../database/db';
import { validateAndSanitizePackJson, BUILTIN_PACKS } from '../registry';
import { exportDatabaseToJson } from '../../export/json-backup';

describe('Sub-Phase D1: Domain Engine, Security, and State Preservation', () => {
  beforeEach(async () => {
    await db.products.clear();
    await db.customers.clear();
    await db.invoices.clear();
    await db.settings.clear();

    await db.settings.put({
      id: 'current',
      business: { name: 'My Shop' } as any,
      invoice: {} as any,
      tax: { gstEnabled: true, sellerState: 'Maharashtra' } as any,
      billing: {} as any,
      ui: {} as any,
      activeDomainPackId: 'kirana-general',
    });
  });

  it('1. Built-in packs (Kirana & Blank Custom) are properly registered', () => {
    expect(BUILTIN_PACKS['kirana-general']).toBeDefined();
    expect(BUILTIN_PACKS['blank-custom']).toBeDefined();

    const kirana = BUILTIN_PACKS['kirana-general'];
    expect(kirana.terminology.item).toBe('Item');
    expect(kirana.terminology.customer).toBe('Customer');
    expect(kirana.terminology.bill).toBe('Bill');
    expect(kirana.sampleProducts?.length).toBeGreaterThan(0);
  });

  it('2. Pack schema validator accepts valid custom pack', () => {
    const validPackJson = JSON.stringify({
      id: 'custom-hardware',
      version: 1,
      name: 'Hardware & Tools',
      description: 'Pipes, fittings, power tools.',
      terminology: {
        item: 'Tool',
        itemPlural: 'Tools',
        customer: 'Contractor',
        customerPlural: 'Contractors',
        bill: 'Invoice',
      },
      enabledModules: ['billing', 'products', 'customers', 'invoices', 'reports'],
      defaultBillingLayout: 'quick-table',
    });

    const res = validateAndSanitizePackJson(validPackJson);
    expect(res.valid).toBe(true);
    expect(res.pack?.id).toBe('custom-hardware');
    expect(res.pack?.terminology.item).toBe('Tool');
    expect(res.pack?.defaultBillingLayout).toBe('quick-table');
  });

  it('3. Pack import security: rejects prototype pollution (__proto__, constructor)', () => {
    const maliciousJson = '{"id":"bad-pack","name":"Bad","version":1,"terminology":{"item":"X"},"__proto__":{"isAdmin":true}}';
    const res = validateAndSanitizePackJson(maliciousJson);
    expect(res.valid).toBe(false);
    expect(res.error).toContain('forbidden property "__proto__"');
  });

  it('4. Pack import security: rejects oversized payloads (>200 KB)', () => {
    const hugePadding = 'A'.repeat(201 * 1024);
    const hugeJson = JSON.stringify({
      id: 'huge-pack',
      name: 'Huge',
      version: 1,
      terminology: { item: hugePadding },
    });
    const res = validateAndSanitizePackJson(hugeJson);
    expect(res.valid).toBe(false);
    expect(res.error).toContain('maximum allowed size of 200 KB');
  });

  it('5. Pack import security: rejects excessively long terminology string labels (>100 chars)', () => {
    const longStringJson = JSON.stringify({
      id: 'long-term',
      name: 'Test',
      version: 1,
      terminology: {
        item: 'X'.repeat(105),
      },
    });
    const res = validateAndSanitizePackJson(longStringJson);
    expect(res.valid).toBe(false);
    expect(res.error).toContain('must be a string up to 100 characters');
  });

  it('6. Pack import security: rejects missing or invalid version', () => {
    const badVersion = JSON.stringify({
      id: 'no-ver',
      name: 'Test',
      version: 0,
      terminology: { item: 'Item' },
    });
    const res = validateAndSanitizePackJson(badVersion);
    expect(res.valid).toBe(false);
    expect(res.error).toContain('numeric "version" >= 1');
  });

  it('7. Domain switch keeps existing data completely intact', async () => {
    // Add product under kirana pack
    await db.products.add({
      name: 'Atta 10kg',
      category: 'Grains',
      unit: 'kg',
      sellingPrice: 420,
      gstRate: 5 as any,
      pricingType: 'inclusive',
      stockQuantity: 15,
      isActive: true,
      trackInventory: true,
      createdAt: '',
      updatedAt: '',
    });

    const countBefore = await db.products.count();
    expect(countBefore).toBe(1);

    // Switch active pack in settings
    const settings = await db.settings.get('current');
    await db.settings.put({
      ...settings!,
      activeDomainPackId: 'blank-custom',
    });

    // Check data remains untouched
    const countAfter = await db.products.count();
    expect(countAfter).toBe(1);
    const item = await db.products.toArray();
    expect(item[0].name).toBe('Atta 10kg');
  });

  it('8. Database JSON backup includes active pack ID and overrides without schema changes', async () => {
    const settings = await db.settings.get('current');
    await db.settings.put({
      ...settings!,
      activeDomainPackId: 'blank-custom',
      domainOverrides: {
        'blank-custom': {
          density: 'compact',
          easyMode: true,
          terminologyOverrides: { item: 'Component' },
        },
      },
    });

    const backupJson = await exportDatabaseToJson();
    expect(backupJson).toContain('"activeDomainPackId":"blank-custom"');
    expect(backupJson).toContain('"terminologyOverrides"');
    expect(backupJson).toContain('"Component"');
  });

  it('9. Wizard does NOT auto-open when database contains existing products, invoices, or customers', async () => {
    // Helper function reproducing wizard auto-open guard in App.tsx
    async function shouldWizardAutoOpen(): Promise<boolean> {
      const st = await db.settings.get('current');
      if (st?.onboardingCompleted) return false;

      const [pCount, iCount, cCount] = await Promise.all([
        db.products.count(),
        db.invoices.count(),
        db.customers.count(),
      ]);

      if (pCount > 0 || iCount > 0 || cCount > 0) {
        return false;
      }
      return true;
    }

    // Clean DB -> should auto open
    expect(await shouldWizardAutoOpen()).toBe(true);

    // Add 1 invoice -> must NOT auto open
    await db.invoices.add({
      invoiceNumber: 'INV-TEST-001',
      date: '2026-11-04',
      grandTotalPaise: 5000,
    } as any);

    expect(await shouldWizardAutoOpen()).toBe(false);
  });
});

