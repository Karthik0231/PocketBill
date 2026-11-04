import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import Dexie from 'dexie';
import { db } from '../db';
import { calculateInvoice } from '../../calculations/invoice-calculator';
import { formatPaiseToRupeeString, toRupees } from '../../calculations/money';
import { buildUpiPayUri } from '../../utils/qr';
import { restoreDatabaseAtomically, BackupData } from '../../export/json-backup';

describe('Block A: Money Integrity & V2 Migration Test Suite', () => {
  it('seeds a v2-format DB, runs migration, and asserts exact integer paise across product list, cart, invoice, khata, and UPI', async () => {
    const testDbName = 'PocketBill_V2_Migration_Test_' + Date.now();
    const v2Db = new Dexie(testDbName);

    // Define v2 schema without integer paise columns
    v2Db.version(2).stores({
      products: '++id, name, sku, barcode, category, isActive, isFavorite, trackInventory, updatedAt',
      customers: '++id, name, phone, gstin, updatedAt, outstandingBalance',
      invoices: '++id, &invoiceNumber, date, status, paymentStatus, customerId, createdAt',
      settings: '&id',
    });

    await v2Db.open();

    // Seed v2 data: Rs 50 product and Rs 120.50 customer balance (stored as float numbers)
    const prodId = await v2Db.table('products').add({
      name: 'Test Product 50',
      category: 'General',
      unit: 'pcs',
      sellingPrice: 50,
      costPrice: 35,
      mrp: 55,
      gstRate: 0,
      pricingType: 'inclusive',
      stockQuantity: 100,
      isActive: true,
      trackInventory: true,
      createdAt: '2026-11-01',
      updatedAt: '2026-11-01',
    });

    const custId = await v2Db.table('customers').add({
      name: 'Test Customer 120.50',
      phone: '9876543210',
      outstandingBalance: 120.50,
      totalPurchases: 500,
      createdAt: '2026-11-01',
      updatedAt: '2026-11-01',
    });

    await v2Db.close();

    // Now upgrade DB using the v3/v4 migration definition
    const upgradedDb = new Dexie(testDbName);
    upgradedDb.version(2).stores({
      products: '++id, name, sku, barcode, category, isActive, isFavorite, trackInventory, updatedAt',
      customers: '++id, name, phone, gstin, updatedAt, outstandingBalance',
      invoices: '++id, &invoiceNumber, date, status, paymentStatus, customerId, createdAt',
      settings: '&id',
    });

    upgradedDb.version(3).stores({
      products: '++id, name, sku, barcode, category, isActive, isFavorite, trackInventory, updatedAt, sellingPricePaise, [category+name], [isActive+category]',
      customers: '++id, name, phone, gstin, updatedAt, outstandingBalancePaise, [name+phone]',
      invoices: '++id, &invoiceNumber, date, status, paymentStatus, customerId, createdAt, grandTotalPaise, [customerId+date], [status+date]',
      settings: '&id',
    }).upgrade(async (tx) => {
      const productsTable = tx.table('products');
      await productsTable.toCollection().modify((product: any) => {
        if (product.sellingPrice !== undefined && product.sellingPricePaise === undefined) {
          product.sellingPricePaise = Math.round(Number(product.sellingPrice) * 100);
        }
      });
      const customersTable = tx.table('customers');
      await customersTable.toCollection().modify((customer: any) => {
        if (customer.outstandingBalance !== undefined && customer.outstandingBalancePaise === undefined) {
          customer.outstandingBalancePaise = Math.round(Number(customer.outstandingBalance) * 100);
        }
      });
    });

    await upgradedDb.open();

    // 1. Assert migrated product in DB
    const migratedProd: any = await upgradedDb.table('products').get(prodId);
    expect(migratedProd).toBeDefined();
    expect(migratedProd.sellingPricePaise).toBe(5000); // 5000 paise
    expect(formatPaiseToRupeeString(migratedProd.sellingPricePaise)).toBe('50.00');

    // 2. Assert cart item and calculated invoice total
    const cartItem = {
      id: 'cart-1',
      productId: migratedProd.id,
      name: migratedProd.name,
      unit: migratedProd.unit,
      quantity: 1,
      unitPrice: toRupees(migratedProd.sellingPricePaise),
      unitPricePaise: migratedProd.sellingPricePaise,
      pricingType: 'inclusive' as const,
      discountType: 'fixed' as const,
      discountValue: 0,
      gstRate: 0,
    };

    const invoiceCalc = calculateInvoice({
      items: [cartItem],
      isInterState: false,
      gstEnabled: false,
      billDiscountType: 'fixed',
      billDiscountValue: 0,
      deliveryChargeRupees: 0,
      packagingChargeRupees: 0,
      serviceChargeRupees: 0,
      autoRoundOff: true,
    });

    expect(invoiceCalc.grandTotalPaise).toBe(5000); // 5000 paise
    expect(formatPaiseToRupeeString(invoiceCalc.grandTotalPaise)).toBe('50.00');

    // 3. Assert migrated customer in DB
    const migratedCust: any = await upgradedDb.table('customers').get(custId);
    expect(migratedCust).toBeDefined();
    expect(migratedCust.outstandingBalancePaise).toBe(12050); // 12050 paise
    expect(formatPaiseToRupeeString(migratedCust.outstandingBalancePaise)).toBe('120.50');

    // 4. Assert UPI URI generation for customer pending balance and invoice
    const customerUpi = buildUpiPayUri({
      upiId: 'merchant@upi',
      businessName: 'Kirana Store',
      amountPaise: migratedCust.outstandingBalancePaise,
      note: 'Khata Settlement',
    });
    expect(customerUpi.success).toBe(true);
    if (customerUpi.success) {
      expect(customerUpi.uri).toContain('am=120.50');
    }

    const billUpi = buildUpiPayUri({
      upiId: 'merchant@upi',
      businessName: 'Kirana Store',
      amountPaise: invoiceCalc.grandTotalPaise,
      note: 'Invoice Bill',
    });
    expect(billUpi.success).toBe(true);
    if (billUpi.success) {
      expect(billUpi.uri).toContain('am=50.00');
    }

    await upgradedDb.close();
  });

  it('restores an old v2 backup file and asserts conversion to strict integer paise without data loss', async () => {
    // Construct realistic v2 backup file with raw float rupees and missing *Paise fields
    const v2Backup: BackupData = {
      version: 2,
      exportedAt: '2026-10-15T10:00:00.000Z',
      pocketBillVersion: '1.9.0',
      data: {
        products: [
          {
            id: 101,
            name: 'Old V2 Restored Dal 1kg',
            category: 'Groceries',
            unit: 'kg',
            sellingPrice: 50,
            costPrice: 40,
            mrp: 60,
            gstRate: 0,
            pricingType: 'inclusive',
            stockQuantity: 50,
            isActive: true,
            trackInventory: true,
            createdAt: '2026-10-15',
            updatedAt: '2026-10-15',
          },
        ],
        customers: [
          {
            id: 201,
            name: 'Old V2 Restored Devotee',
            phone: '9845012345',
            outstandingBalance: 120.50,
            totalPurchases: 1200,
            createdAt: '2026-10-15',
            updatedAt: '2026-10-15',
          },
        ],
        invoices: [],
        settings: [],
        drafts: [],
        heldBills: [],
        khataTransactions: [],
        cashShifts: [],
        cashMovements: [],
        stockMovements: [],
        staffUsers: [],
        auditLogs: [],
      },
    };

    // Restore atomically into main app DB
    const res = await restoreDatabaseAtomically(v2Backup);
    expect(res.success).toBe(true);

    // Verify restored records in DB
    const restoredProd = await db.products.get(101);
    expect(restoredProd).toBeDefined();
    expect(restoredProd?.sellingPricePaise).toBe(5000);
    expect(formatPaiseToRupeeString(restoredProd!.sellingPricePaise!)).toBe('50.00');

    const restoredCust = await db.customers.get(201);
    expect(restoredCust).toBeDefined();
    expect(restoredCust?.outstandingBalancePaise).toBe(12050);
    expect(formatPaiseToRupeeString(restoredCust!.outstandingBalancePaise!)).toBe('120.50');

    // Test UPI generation for restored data
    const upiResult = buildUpiPayUri({
      upiId: 'temple@upi',
      businessName: 'Temple Trust',
      amountPaise: restoredCust!.outstandingBalancePaise!,
      note: 'Donation Ledger',
    });
    expect(upiResult.success).toBe(true);
    if (upiResult.success) {
      expect(upiResult.uri).toContain('am=120.50');
    }
  });
});
