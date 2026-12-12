import React, { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/database/db';
import { Supplier, TaxRate } from '@/types/models';
import { formatCurrency, parseRupeesToPaise } from '@/lib/calculations/money';
import { issuePurchaseDebitNote } from '@/lib/calculations/debit-note';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { useToast } from '@/context/ToastContext';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { PurchaseEntryModal } from '@/features/products/PurchaseEntryModal';
import {
  Truck,
  Plus,
  Search,
  IndianRupee,
  FileSpreadsheet,
  AlertCircle,
  CheckCircle2,
  RotateCcw,
} from 'lucide-react';

export const SuppliersView: React.FC = () => {
  const { showToast } = useToast();
  const { t: tLang } = useTranslation();

  const suppliers = useLiveQuery(() => db.suppliers.orderBy('name').toArray(), []) || [];
  const purchases = useLiveQuery(() => db.purchaseEntries.reverse().limit(200).toArray(), []) || [];
  const products = useLiveQuery(() => db.products.where('isActive').equals(1).toArray(), []) || [];
  const invoices = useLiveQuery(() => db.invoices.where('status').notEqual('cancelled').toArray(), []) || [];

  const [search, setSearch] = useState('');
  const [isPurchaseOpen, setIsPurchaseOpen] = useState(false);
  const [payingSupplier, setPayingSupplier] = useState<Supplier | null>(null);
  const [payRupees, setPayRupees] = useState('');
  const [returnSupplier, setReturnSupplier] = useState<Supplier | null>(null);
  const [returnProductId, setReturnProductId] = useState<string>('');
  const [returnQty, setReturnQty] = useState('1');
  const [returnRateRupees, setReturnRateRupees] = useState('');
  const [returnGst, setReturnGst] = useState<TaxRate>(5);
  const [returnReason, setReturnReason] = useState('Damaged / Expired Stock');

  const filteredSuppliers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.phone || '').includes(q) ||
        (s.gstin || '').toLowerCase().includes(q)
    );
  }, [suppliers, search]);

  const totals = useMemo(() => {
    const totalPurchasesPaise = purchases.reduce((sum, p) => sum + (p.grandTotalPaise || 0), 0);
    const inputItcPaise = purchases.reduce((sum, p) => sum + (p.taxTotalPaise || 0), 0);
    const totalPayablePaise = suppliers.reduce((sum, s) => sum + (s.outstandingPayablePaise || 0), 0);
    const outputGstPaise = invoices.reduce((sum, inv) => sum + (inv.taxTotalPaise || 0), 0);
    return {
      totalPurchasesPaise,
      inputItcPaise,
      totalPayablePaise,
      outputGstPaise,
      netGstPayablePaise: Math.max(0, outputGstPaise - inputItcPaise),
    };
  }, [purchases, suppliers, invoices]);

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingSupplier?.id) return;
    const payPaise = parseRupeesToPaise(payRupees || 0);
    if (payPaise <= 0) {
      showToast('Enter a valid payment amount', 'error');
      return;
    }

    const nextPayable = Math.max(0, (payingSupplier.outstandingPayablePaise || 0) - payPaise);
    const now = new Date().toISOString();
    await db.transaction('rw', [db.suppliers, db.cashMovements], async () => {
      await db.suppliers.update(payingSupplier.id!, {
        outstandingPayablePaise: nextPayable,
        updatedAt: now,
      });
      await db.cashMovements.add({
        type: 'out',
        amountPaise: payPaise,
        reason: `Supplier payment: ${payingSupplier.name}`,
        date: now.split('T')[0],
        createdAt: now,
      });
    });

    showToast(`Paid ${formatCurrency(payPaise)} to ${payingSupplier.name}`, 'success');
    setPayingSupplier(null);
    setPayRupees('');
  };

  const handleIssueDebitNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnSupplier?.id) return;
    const prod = products.find((p) => String(p.id) === returnProductId);
    const qty = parseFloat(returnQty);
    const ratePaise = parseRupeesToPaise(returnRateRupees || 0);
    if (!qty || qty <= 0 || ratePaise <= 0 || !returnReason.trim()) {
      showToast('Enter valid quantity, rate, and reason', 'error');
      return;
    }
    try {
      const res = await issuePurchaseDebitNote({
        supplierId: returnSupplier.id,
        productId: prod?.id,
        productName: prod?.name || 'Returned Stock',
        quantity: qty,
        unitPricePaise: ratePaise,
        gstRate: returnGst,
        reason: returnReason,
      });
      showToast(`Debit Note ${res.debitNoteNumber} issued (${formatCurrency(res.totalReturnPaise)})`, 'success');
      setReturnSupplier(null);
      setReturnProductId('');
      setReturnQty('1');
      setReturnRateRupees('');
    } catch (err: any) {
      showToast(err?.message || 'Failed to record purchase return', 'error');
    }
  };

  return (
    <div className="h-full overflow-y-auto bg-neutral-50 dark:bg-neutral-950 p-4 md:p-6 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-neutral-900 dark:text-neutral-50 flex items-center gap-2">
            <Truck className="w-5 h-5 text-brand-600" />
            <span>{tLang('suppliers.title')}</span>
          </h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            {tLang('suppliers.subtitle')}
          </p>
        </div>

        <Button size="sm" onClick={() => setIsPurchaseOpen(true)} className="gap-1.5">
          <Plus className="w-4 h-4" />
          <span>{tLang('suppliers.new_purchase')}</span>
        </Button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4">
          <span className="text-xs text-neutral-500 dark:text-neutral-400">{tLang('suppliers.total_purchases')}</span>
          <div className="text-lg font-bold text-neutral-900 dark:text-neutral-50 mt-1">
            {formatCurrency(totals.totalPurchasesPaise)}
          </div>
        </div>
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4">
          <span className="text-xs text-neutral-500 dark:text-neutral-400">{tLang('suppliers.total_payable')}</span>
          <div className="text-lg font-bold text-rose-600 dark:text-rose-400 mt-1">
            {formatCurrency(totals.totalPayablePaise)}
          </div>
        </div>
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4">
          <span className="text-xs text-neutral-500 dark:text-neutral-400">{tLang('suppliers.input_gst_itc')}</span>
          <div className="text-lg font-bold text-emerald-600 dark:text-emerald-400 mt-1">
            {formatCurrency(totals.inputItcPaise)}
          </div>
        </div>
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4">
          <span className="text-xs text-neutral-500 dark:text-neutral-400">Net Est. GST Payable</span>
          <div className="text-lg font-bold text-neutral-900 dark:text-neutral-50 mt-1">
            {formatCurrency(totals.netGstPayablePaise)}
          </div>
          <div className="text-[10px] text-neutral-500 mt-0.5">
            Output {formatCurrency(totals.outputGstPaise)} - ITC {formatCurrency(totals.inputItcPaise)}
          </div>
        </div>
      </div>

      {/* CA Confirmation Note */}
      <div className="flex items-center gap-2 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
        <AlertCircle className="w-4 h-4 shrink-0" />
        <span>{tLang('reports.ca_note')}</span>
      </div>

      {/* Pay Supplier Inline Form */}
      {payingSupplier && (
        <form
          onSubmit={handleRecordPayment}
          className="bg-white dark:bg-neutral-900 border-2 border-brand-500 rounded-xl p-4 flex flex-col sm:flex-row items-end gap-3"
        >
          <div className="flex-1 w-full">
            <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
              Pay {payingSupplier.name} (Pending: {formatCurrency(payingSupplier.outstandingPayablePaise)})
            </label>
            <Input
              type="number"
              step="0.01"
              min="0.01"
              value={payRupees}
              onChange={(e) => setPayRupees(e.target.value)}
              placeholder="Amount in Rupees"
              required
            />
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setPayingSupplier(null)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" className="gap-1">
              <CheckCircle2 className="w-4 h-4" />
              <span>{tLang('suppliers.record_payment')}</span>
            </Button>
          </div>
        </form>
      )}

      {/* Purchase Return / Debit Note Form */}
      {returnSupplier && (
        <form
          onSubmit={handleIssueDebitNote}
          className="bg-white dark:bg-neutral-900 border-2 border-amber-500 rounded-xl p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-neutral-900 dark:text-neutral-100">
              Purchase Return / Debit Note — {returnSupplier.name}
            </span>
            <Button type="button" variant="ghost" size="sm" onClick={() => setReturnSupplier(null)}>
              Cancel
            </Button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            <select
              value={returnProductId}
              onChange={(e) => setReturnProductId(e.target.value)}
              className="px-2.5 py-2 text-xs rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100"
            >
              <option value="">Other / Non-tracked item</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} (Stock: {p.stockQuantity ?? 0})
                </option>
              ))}
            </select>
            <Input
              type="number"
              min="0.01"
              step="0.01"
              value={returnQty}
              onChange={(e) => setReturnQty(e.target.value)}
              placeholder="Qty *"
              required
            />
            <Input
              type="number"
              min="0.01"
              step="0.01"
              value={returnRateRupees}
              onChange={(e) => setReturnRateRupees(e.target.value)}
              placeholder="Rate (Rs) *"
              required
            />
            <select
              value={returnGst}
              onChange={(e) => setReturnGst(Number(e.target.value) as TaxRate)}
              className="px-2.5 py-2 text-xs rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100"
            >
              {[0, 5, 12, 18, 28].map((r) => (
                <option key={r} value={r}>
                  GST {r}%
                </option>
              ))}
            </select>
            <Input
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
              placeholder="Reason *"
              required
            />
          </div>
          <div className="flex justify-end">
            <Button type="submit" size="sm" className="gap-1.5">
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Issue Debit Note</span>
            </Button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Suppliers Directory */}
        <div className="lg:col-span-6 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold text-sm text-neutral-900 dark:text-neutral-100">
              Suppliers ({filteredSuppliers.length})
            </h2>
            <div className="relative w-52">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name or GSTIN..."
                className="pl-8 h-8 text-xs"
              />
            </div>
          </div>

          <div className="space-y-2 max-h-96 overflow-y-auto">
            {filteredSuppliers.length === 0 ? (
              <p className="text-xs text-neutral-500 py-8 text-center">
                No suppliers yet. Record a Purchase Entry to auto-create suppliers.
              </p>
            ) : (
              filteredSuppliers.map((sup) => (
                <div
                  key={sup.id}
                  className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-xs text-neutral-900 dark:text-neutral-100 truncate">
                      {sup.name}
                    </div>
                    <div className="text-[11px] text-neutral-500 truncate">
                      {sup.gstin ? `GSTIN: ${sup.gstin}` : 'No GSTIN'} {sup.phone ? `| ${sup.phone}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right">
                      <div className="text-xs font-bold text-neutral-900 dark:text-neutral-100">
                        {formatCurrency(sup.outstandingPayablePaise || 0)}
                      </div>
                      <div className="text-[10px] text-neutral-500">Payable</div>
                    </div>
                    {(sup.outstandingPayablePaise || 0) > 0 && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setPayingSupplier(sup);
                          setPayRupees(((sup.outstandingPayablePaise || 0) / 100).toFixed(2));
                        }}
                        className="h-7 px-2 text-xs gap-1"
                      >
                        <IndianRupee className="w-3 h-3" />
                        <span>Pay</span>
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setReturnSupplier(sup)}
                      className="h-7 px-2 text-xs gap-1"
                      title="Purchase Return / Debit Note"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Return</span>
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Purchase Bills History */}
        <div className="lg:col-span-6 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 space-y-3">
          <h2 className="font-bold text-sm text-neutral-900 dark:text-neutral-100 flex items-center gap-1.5">
            <FileSpreadsheet className="w-4 h-4 text-brand-600" />
            <span>Purchase Bills ({purchases.length})</span>
          </h2>
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {purchases.length === 0 ? (
              <p className="text-xs text-neutral-500 py-8 text-center">
                No purchase bills recorded yet.
              </p>
            ) : (
              purchases.map((p) => (
                <div
                  key={p.id}
                  className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-neutral-900 dark:text-neutral-100 truncate">
                      {p.billNumber} — {p.supplierName}
                    </div>
                    <div className="text-[11px] text-neutral-500">
                      {p.date} | ITC GST: {formatCurrency(p.taxTotalPaise || 0)}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-bold text-neutral-900 dark:text-neutral-100">
                      {formatCurrency(p.grandTotalPaise || 0)}
                    </div>
                    <span className="text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300">
                      {p.paymentStatus}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <PurchaseEntryModal
        isOpen={isPurchaseOpen}
        onClose={() => setIsPurchaseOpen(false)}
        products={products}
      />
    </div>
  );
};
