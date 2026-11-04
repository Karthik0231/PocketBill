import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import {
  canViewCostPrice,
  canViewReports,
  canCancelInvoice,
  sanitizeProductForRole,
  sanitizeProductsForRole,
  assertCanCancelInvoice,
  assertCanViewReports,
} from '../permissions';
import { Product } from '@/types/models';

describe('Block B: Role Permissions & Data Helpers Security', () => {
  const sampleProduct: Product = {
    id: 1,
    name: 'Basmati Rice 1kg',
    category: 'Groceries',
    unit: 'kg',
    sellingPrice: 120,
    sellingPricePaise: 12000,
    costPrice: 85,
    costPricePaise: 8500,
    mrp: 140,
    mrpPaise: 14000,
    gstRate: 0,
    pricingType: 'inclusive',
    stockQuantity: 50,
    isActive: true,
    trackInventory: true,
    createdAt: '2026-11-04',
    updatedAt: '2026-11-04',
  };

  it('permits owner and manager to view cost price, but forbids cashier', () => {
    expect(canViewCostPrice('owner')).toBe(true);
    expect(canViewCostPrice('manager')).toBe(true);
    expect(canViewCostPrice('cashier')).toBe(false);
  });

  it('permits owner and manager to view reports, but forbids cashier', () => {
    expect(canViewReports('owner')).toBe(true);
    expect(canViewReports('manager')).toBe(true);
    expect(canViewReports('cashier')).toBe(false);
  });

  it('permits owner and manager to cancel invoices, but forbids cashier', () => {
    expect(canCancelInvoice('owner')).toBe(true);
    expect(canCancelInvoice('manager')).toBe(true);
    expect(canCancelInvoice('cashier')).toBe(false);
  });

  it('sanitizes product for cashier by stripping costPrice and costPricePaise', () => {
    const cashierView = sanitizeProductForRole(sampleProduct, 'cashier');
    expect(cashierView.sellingPricePaise).toBe(12000);
    expect(cashierView.costPrice).toBeUndefined();
    expect(cashierView.costPricePaise).toBeUndefined();

    // Owner and manager retain cost price
    const managerView = sanitizeProductForRole(sampleProduct, 'manager');
    expect(managerView.costPricePaise).toBe(8500);

    const ownerView = sanitizeProductForRole(sampleProduct, 'owner');
    expect(ownerView.costPricePaise).toBe(8500);
  });

  it('sanitizes batch product lists for cashier', () => {
    const list = [sampleProduct];
    const cleaned = sanitizeProductsForRole(list, 'cashier');
    expect(cleaned[0].costPrice).toBeUndefined();
    expect(cleaned[0].costPricePaise).toBeUndefined();
  });

  it('assertCanCancelInvoice throws security exception when cashier attempts cancellation', () => {
    expect(() => assertCanCancelInvoice('cashier', 'PB-0101')).toThrow(
      'Permission denied: Cashier role cannot cancel invoices'
    );

    expect(() => assertCanCancelInvoice('manager', 'PB-0101')).not.toThrow();
    expect(() => assertCanCancelInvoice('owner', 'PB-0101')).not.toThrow();
  });

  it('assertCanViewReports throws security exception when cashier attempts access', () => {
    expect(() => assertCanViewReports('cashier')).toThrow(
      'Permission denied: Cashier role cannot view profit margins'
    );

    expect(() => assertCanViewReports('manager')).not.toThrow();
    expect(() => assertCanViewReports('owner')).not.toThrow();
  });
});
