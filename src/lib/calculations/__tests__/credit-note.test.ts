import { describe, it, expect, beforeEach } from 'vitest';
import 'fake-indexeddb/auto';
import { db } from '@/lib/database/db';
import { returnPosting, eachPosting } from '../posted-sales';
import { issueCreditNote } from '../credit-note';
import { exportDatabaseToJson } from '@/lib/export/json-backup';

describe('Partial Returns & Credit Notes + Dexie v7 Coverage', () => {
  beforeEach(async () => {
    await db.products.clear();
    await db.customers.clear();
    await db.invoices.clear();
    await db.creditNotes.clear();
    await db.stockMovements.clear();
    await db.khataTransactions.clear();
  });

  it('issues a partial credit note, restores stock, and credits customer Khata atomically', async () => {
    const productId = await db.products.add({
      name: 'Basmati Rice',
      category: 'Groceries',
      unit: 'kg',
      sellingPrice: 100,
      sellingPricePaise: 10000,
      gstRate: 5,
      pricingType: 'inclusive',
      stockQuantity: 10,
      isActive: true,
      trackInventory: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const customerId = await db.customers.add({
      name: 'Ramesh',
      outstandingBalance: 200,
      outstandingBalancePaise: 20000,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const invoiceId = await db.invoices.add({
      invoiceNumber: 'PB-0100',
      date: '2026-12-12',
      time: '11:00',
      customerId,
      customerName: 'Ramesh',
      items: [
        {
          id: 'row-1',
          productId,
          name: 'Basmati Rice',
          unit: 'kg',
          quantity: 2,
          unitPrice: 100,
          unitPricePaise: 10000,
          pricingType: 'inclusive',
          discountType: 'percentage',
          discountValue: 0,
          gstRate: 5,
          lineGrossPaise: 20000,
          lineDiscountPaise: 0,
          taxablePaise: 19048,
          cgstPaise: 476,
          sgstPaise: 476,
          igstPaise: 0,
          totalTaxPaise: 952,
          lineTotalPaise: 20000,
        },
      ],
      subtotalGrossPaise: 20000,
      totalLineDiscountsPaise: 0,
      billDiscountType: 'percentage',
      billDiscountValue: 0,
      billDiscountPaise: 0,
      totalDiscountPaise: 0,
      taxableTotalPaise: 19048,
      cgstTotalPaise: 476,
      sgstTotalPaise: 476,
      igstTotalPaise: 0,
      taxTotalPaise: 952,
      additionalChargesPaise: 0,
      roundOffPaise: 0,
      grandTotalPaise: 20000,
      taxSummary: [],
      payments: [{ id: 'p1', method: 'credit', amountPaise: 20000, date: '2026-12-12' }],
      totalPaidPaise: 0,
      balanceDuePaise: 20000,
      paymentStatus: 'unpaid',
      status: 'finalized',
      isInterState: false,
      deliveryChargePaise: 0,
      packagingChargePaise: 0,
      serviceChargePaise: 0,
      autoRoundOff: false,
      changeReturnedPaise: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const savedInvoice = (await db.invoices.get(invoiceId))!;
    const cn = await issueCreditNote({
      invoice: savedInvoice,
      returnLines: [{ itemId: 'row-1', quantity: 1 }],
      refundMethod: 'khata_credit',
      reason: '1 kg returned',
    });

    expect(cn.totalRefundPaise).toBe(10000);
    expect(cn.taxTotalPaise).toBe(476);

    const reversal = returnPosting(cn, savedInvoice);
    expect(reversal).toMatchObject({ grandTotalPaise: -10000, totalPaidPaise: 0, balanceDuePaise: -10000 });
    expect(reversal.items[0]).toMatchObject({ quantity: -1, totalTaxPaise: -476, saleCostPaise: null });
    const cash = returnPosting({ ...cn, refundMethod: 'cash' }, savedInvoice);
    expect(cash.payments).toEqual([{ method: 'cash', amountPaise: -10000 }]);
    const postings: number[] = [];
    await eachPosting(cn.date, cn.date, row => { if (row.status === 'return') postings.push(row.grandTotalPaise); });
    expect(postings).toEqual([-10000]);

    const updatedProd = await db.products.get(productId);
    expect(updatedProd?.stockQuantity).toBe(11);

    const updatedCust = await db.customers.get(customerId);
    expect(updatedCust?.outstandingBalancePaise).toBe(10000);

    const backupJson = await exportDatabaseToJson();
    const backup = JSON.parse(backupJson);
    expect(backup.data).toHaveProperty('creditNotes');
    expect(backup.data).toHaveProperty('suppliers');
    expect(backup.data).toHaveProperty('purchaseEntries');
    expect(backup.data).toHaveProperty('printQueue');
    expect(backup.data.creditNotes.length).toBe(1);
  });
});
