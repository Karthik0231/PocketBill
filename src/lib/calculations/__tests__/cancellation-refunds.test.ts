import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '../../database/db';
import { Invoice, Product, Customer } from '@/types/models';
import { toRupees, toPaise } from '../money';

describe('Invoice Cancellation & Refund Financial Integrity', () => {
  beforeEach(async () => {
    await db.invoices.clear();
    await db.products.clear();
    await db.customers.clear();
    await db.stockMovements.clear();
    await db.khataTransactions.clear();
    await db.cashMovements.clear();
  });

  it('restores product inventory and logs stock movement on cancellation', async () => {
    const prodId = await db.products.add({
      name: 'Basmati Rice 1kg',
      sellingPrice: 120,
      unit: 'kg',
      gstRate: 5,
      pricingType: 'inclusive',
      isActive: true,
      trackInventory: true,
      stockQuantity: 40,
    } as Product);

    const invoiceId = await db.invoices.add({
      invoiceNumber: 'INV-2026-0001',
      date: '2026-11-03',
      time: '10:00:00',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      status: 'finalized',
      customerName: 'Walk-in',
      isInterState: false,
      billDiscountType: 'percentage',
      billDiscountValue: 0,
      deliveryChargePaise: 0,
      packagingChargePaise: 0,
      serviceChargePaise: 0,
      autoRoundOff: true,
      subtotalGrossPaise: 12000,
      totalLineDiscountsPaise: 0,
      billDiscountPaise: 0,
      totalDiscountPaise: 0,
      taxableTotalPaise: 11429,
      cgstTotalPaise: 286,
      sgstTotalPaise: 285,
      igstTotalPaise: 0,
      taxTotalPaise: 571,
      additionalChargesPaise: 0,
      roundOffPaise: 0,
      grandTotalPaise: 12000,
      taxSummary: [],
      items: [
        {
          id: 'item-1',
          productId: prodId,
          name: 'Basmati Rice 1kg',
          unit: 'kg',
          quantity: 10,
          unitPrice: 120,
          pricingType: 'inclusive',
          discountType: 'percentage',
          discountValue: 0,
          gstRate: 5,
          lineGrossPaise: 12000,
          lineDiscountPaise: 0,
          taxablePaise: 11429,
          cgstPaise: 286,
          sgstPaise: 285,
          igstPaise: 0,
          totalTaxPaise: 571,
          lineTotalPaise: 12000,
        },
      ],
      payments: [{ id: 'p-1', method: 'cash', amountPaise: 12000, date: '2026-11-03' }],
      totalPaidPaise: 12000,
      balanceDuePaise: 0,
      changeReturnedPaise: 0,
      paymentStatus: 'paid',
    } as Invoice);

    // Perform atomic cancellation
    const invoice = await db.invoices.get(invoiceId);
    expect(invoice).toBeDefined();

    await db.transaction('rw', [db.invoices, db.products, db.stockMovements, db.cashMovements], async () => {
      await db.invoices.update(invoiceId, {
        status: 'cancelled',
        isCancelled: true,
        cancelReason: 'Customer return',
        cancelledAt: new Date().toISOString(),
        paymentStatus: 'refunded',
        refundedPaise: invoice!.totalPaidPaise,
      });

      for (const it of invoice!.items) {
        if (it.productId) {
          const p = await db.products.get(it.productId);
          if (p && p.trackInventory) {
            const restored = p.stockQuantity + it.quantity;
            await db.products.update(p.id!, { stockQuantity: restored });
            await db.stockMovements.add({
              productId: p.id!,
              productName: p.name,
              change: it.quantity,
              previousStock: p.stockQuantity,
              newStock: restored,
              type: 'cancellation_restored',
              referenceId: invoice!.invoiceNumber,
              date: new Date().toISOString(),
            });
          }
        }
      }

      await db.cashMovements.add({
        type: 'out',
        amountPaise: 12000,
        reason: `Cash refund for invoice #${invoice!.invoiceNumber}`,
        date: '2026-11-03',
        createdAt: new Date().toISOString(),
      });
    });

    const updatedProd = await db.products.get(prodId);
    expect(updatedProd?.stockQuantity).toBe(50); // 40 + 10 restored

    const movements = await db.stockMovements.toArray();
    expect(movements.length).toBe(1);
    expect(movements[0].change).toBe(10);
    expect(movements[0].type).toBe('cancellation_restored');

    const cashMov = await db.cashMovements.toArray();
    expect(cashMov.length).toBe(1);
    expect(cashMov[0].type).toBe('out');
    expect(cashMov[0].amountPaise).toBe(12000);
  });

  it('reverses customer Khata balance and prevents duplicate cancellation', async () => {
    const custId = await db.customers.add({
      name: 'Anand Kumar',
      phone: '9988776655',
      totalPurchases: 2500,
      outstandingBalance: 1500,
    } as Customer);

    const invId = await db.invoices.add({
      invoiceNumber: 'INV-2026-0002',
      date: '2026-11-03',
      time: '11:00:00',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      status: 'finalized',
      customerId: custId,
      customerName: 'Anand Kumar',
      customerPhone: '9988776655',
      grandTotalPaise: 150000, // ₹1,500 total
      totalPaidPaise: 50000, // ₹500 paid in UPI
      balanceDuePaise: 100000, // ₹1,000 on credit
      payments: [{ method: 'upi', amountPaise: 50000 }],
      paymentStatus: 'partially_paid',
      items: [],
      taxSummary: [],
    } as any);

    // Cancel invoice
    const inv = await db.invoices.get(invId);

    const cancelFn = async (invoice: Invoice) => {
      let alreadyCancelled = false;
      await db.transaction('rw', [db.invoices, db.customers, db.khataTransactions, db.cashMovements], async () => {
        const cur = await db.invoices.get(invoice.id!);
        if (!cur || cur.status === 'cancelled') {
          alreadyCancelled = true;
          return;
        }

        await db.invoices.update(invoice.id!, {
          status: 'cancelled',
          isCancelled: true,
          cancelReason: 'Order cancelled',
          paymentStatus: invoice.totalPaidPaise > 0 ? 'refunded' : 'unpaid',
          refundedPaise: invoice.totalPaidPaise,
        });

        if (invoice.customerId) {
          const c = await db.customers.get(invoice.customerId);
          if (c) {
            const newDue = Math.max(0, (c.outstandingBalance || 0) - toRupees(invoice.balanceDuePaise));
            await db.customers.update(c.id!, {
              totalPurchases: Math.max(0, (c.totalPurchases || 0) - toRupees(invoice.grandTotalPaise)),
              outstandingBalance: newDue,
            });

            if (invoice.balanceDuePaise > 0) {
              await db.khataTransactions.add({
                customerId: invoice.customerId,
                customerName: invoice.customerName,
                customerPhone: invoice.customerPhone,
                type: 'credit',
                amountPaise: invoice.balanceDuePaise,
                balanceAfterPaise: toPaise(newDue),
                invoiceNumber: invoice.invoiceNumber,
                paymentMethod: 'other',
                notes: `Reversal for cancelled invoice #${invoice.invoiceNumber}`,
                date: '2026-11-03',
                createdAt: new Date().toISOString(),
              });
            }
          }
        }
      });
      return alreadyCancelled;
    };

    // First cancellation
    const firstAttempt = await cancelFn(inv!);
    expect(firstAttempt).toBe(false);

    const updatedCust = await db.customers.get(custId);
    expect(updatedCust?.totalPurchases).toBe(1000); // 2500 - 1500
    expect(updatedCust?.outstandingBalance).toBe(500); // 1500 - 1000

    const khata = await db.khataTransactions.toArray();
    expect(khata.length).toBe(1);
    expect(khata[0].type).toBe('credit');
    expect(khata[0].amountPaise).toBe(100000);

    // Second cancellation attempt must be blocked
    const secondAttempt = await cancelFn(inv!);
    expect(secondAttempt).toBe(true);

    // Khata ledger should still only have 1 reversal
    const khataAfter = await db.khataTransactions.toArray();
    expect(khataAfter.length).toBe(1);
  });
});
