import { paySupplier } from '@/lib/calculations/supplier-payment';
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
  const [billPage, setBillPage] = useState(0);
  const [billSearch, setBillSearch] = useState('');
  const pageSize = 25;
  const history = useLiveQuery(async () => {
    const q = billSearch.trim().toLowerCase();
    const bills = db.purchaseEntries.reverse();
    if (q) bills.filter(b => [b.billNumber, b.supplierName].some(v => v.toLowerCase().includes(q)));
    const count = await bills.clone().count();
    const page = Math.min(billPage, Math.max(0, Math.ceil(count / pageSize) - 1));
    return { count, page, rows: await bills.offset(page * pageSize).limit(pageSize).toArray() };
  }, [billSearch, billPage]);
  const purchases = history?.rows ?? [];
  const purchaseTotals = useLiveQuery(async () => {
    let totalPurchasesPaise = 0;
    let inputItcPaise = 0;
    await db.purchaseEntries.each(p => {
      totalPurchasesPaise += p.grandTotalPaise || 0;
      inputItcPaise += p.taxTotalPaise || 0;
    });
    return { totalPurchasesPaise, inputItcPaise };
  }, []);
  const outputGstPaise = useLiveQuery(async () => {
    let sum = 0;
    await db.invoices.each(inv => {
      if (inv.status !== 'cancelled') sum += inv.taxTotalPaise || 0;
    });
    return sum;
  }, []);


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

  const needsProducts = isPurchaseOpen || !!returnSupplier;
  const products = useLiveQuery(async () => needsProducts
    ? db.products.filter(product => !!product.isActive).toArray()
    : [], [needsProducts]) || [];
  const totalPayablePaise = suppliers.reduce((sum, s) => sum + (s.outstandingPayablePaise || 0), 0);
  const netGst = purchaseTotals && outputGstPaise !== undefined
    ? Math.max(0, outputGstPaise - purchaseTotals.inputItcPaise) : undefined;
  const amount = (value?: number) => value === undefined ? tLang('common.loading') : formatCurrency(value);

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingSupplier?.id) return;
    const payPaise = parseRupeesToPaise(payRupees || 0);
    if (!Number.isSafeInteger(payPaise) || payPaise <= 0) {
      showToast(tLang('ui.enter_a_valid_payment_amount'), 'error');
      return;
    }

    try {
      const paid = await paySupplier(payingSupplier.id, payPaise, payingSupplier.outstandingPayablePaise);
      if (!paid) {
        showToast(tLang('suppliers.excess'), 'error');
        setPayingSupplier(null);
        return;
      }
    } catch {
      showToast(tLang('common.error'), 'error');
      return;
    }
    showToast(`${tLang('notice.supplier_payment_made')}: ${formatCurrency(payPaise)} · ${payingSupplier.name}`, 'success');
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
      showToast(tLang('ui.enter_valid_quantity_rate_and_reason'), 'error');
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
      showToast(`${tLang('notice.debit_note_issued')}: ${res.debitNoteNumber} · ${formatCurrency(res.totalReturnPaise)}`, 'success');
      setReturnSupplier(null);
      setReturnProductId('');
      setReturnQty('1');
      setReturnRateRupees('');
    } catch (err: any) {
      showToast(err?.message || 'Failed to record purchase return', 'error');
    }
  };

  return (
    <div className="pb-page">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-content tracking-tight flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-accent/10 text-accent flex items-center justify-center shrink-0">
              <Truck className="w-5 h-5" />
            </div>
            <span>{tLang('suppliers.title')}</span>
          </h1>
          <p className="text-xs text-content-muted mt-1">
            {tLang('suppliers.subtitle')}
          </p>
        </div>

        <Button size="sm" onClick={() => setIsPurchaseOpen(true)} className="gap-1.5">
          <Plus className="w-4 h-4" />
          <span>{tLang('suppliers.new_purchase')}</span>
        </Button>
      </div>

      {/* KPI Cards */}
      <div className="summary-pairs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-surface-raised border border-border rounded-xl p-4">
          <span className="text-xs text-content-muted">{tLang('suppliers.total_purchases')}</span>
          <div className="text-lg font-bold text-content mt-1">
            {amount(purchaseTotals?.totalPurchasesPaise)}
          </div>
        </div>
        <div className="bg-surface-raised border border-border rounded-xl p-4">
          <span className="text-xs text-content-muted">{tLang('suppliers.total_payable')}</span>
          <div className="text-lg font-bold text-rose-600 dark:text-rose-400 mt-1">
            {amount(totalPayablePaise)}
          </div>
        </div>
        <div className="bg-surface-raised border border-border rounded-xl p-4">
          <span className="text-xs text-content-muted">{tLang('suppliers.input_gst_itc')}</span>
          <div className="text-lg font-bold text-emerald-600 dark:text-emerald-400 mt-1">
            {amount(purchaseTotals?.inputItcPaise)}
          </div>
        </div>
        <div className="bg-surface-raised border border-border rounded-xl p-4">
          <span className="text-xs text-content-muted">{tLang('ui.net_est_gst_payable')}</span>
          <div className="text-lg font-bold text-content mt-1">
            {amount(netGst)}
          </div>
          <div className="text-[10px] text-neutral-500 mt-0.5">
            {tLang('ui.output')} {amount(outputGstPaise)} - ITC {amount(purchaseTotals?.inputItcPaise)}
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
          className="bg-surface-raised border-2 border-brand-500 rounded-xl p-4 flex flex-col sm:flex-row items-end gap-3"
        >
          <div className="flex-1 w-full">
            <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
              {tLang('ui.pay')} {payingSupplier.name} {tLang('ui.pending')} {formatCurrency(payingSupplier.outstandingPayablePaise)})
            </label>
            <Input
              type="number"
              step="0.01"
              min="0.01"
              max={payingSupplier.outstandingPayablePaise / 100}
            value={payRupees}
              onChange={(e) => setPayRupees(e.target.value)}
              placeholder={tLang('ui.amount_in_rupees')}
              required
            />
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setPayingSupplier(null)}>{tLang('btn.cancel')}</Button>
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
          className="bg-surface-raised border-2 border-amber-500 rounded-xl p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-content">
              {tLang('ui.purchase_return_debit_note')} {returnSupplier.name}
            </span>
            <Button type="button" variant="ghost" size="sm" onClick={() => setReturnSupplier(null)}>{tLang('btn.cancel')}</Button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            <select
              value={returnProductId}
              onChange={(e) => setReturnProductId(e.target.value)}
              className="px-2.5 py-2 text-xs rounded-lg border border-border-strong bg-white dark:bg-neutral-950 text-content"
            >
              <option value="">{tLang('ui.other_non_tracked_item')}</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} {tLang('ui.stock_2')} {p.stockQuantity ?? 0})
                </option>
              ))}
            </select>
            <Input
              type="number"
              min="0.01"
              step="0.01"
              value={returnQty}
              onChange={(e) => setReturnQty(e.target.value)}
              placeholder={tLang('ui.qty_1')}
              required
            />
            <Input
              type="number"
              min="0.01"
              step="0.01"
              value={returnRateRupees}
              onChange={(e) => setReturnRateRupees(e.target.value)}
              placeholder={tLang('ui.rate_rs')}
              required
            />
            <select
              value={returnGst}
              onChange={(e) => setReturnGst(Number(e.target.value) as TaxRate)}
              className="px-2.5 py-2 text-xs rounded-lg border border-border-strong bg-white dark:bg-neutral-950 text-content"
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
              placeholder={tLang('ui.reason')}
              required
            />
          </div>
          <div className="flex justify-end">
            <Button type="submit" size="sm" className="gap-1.5">
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{tLang('ui.issue_debit_note')}</span>
            </Button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Suppliers Directory */}
        <div className="lg:col-span-6 bg-surface-raised border border-border rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold text-sm text-content">
              {tLang('ui.suppliers')}{filteredSuppliers.length})
            </h2>
            <div className="relative w-52">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={tLang('ui.search_name_or_gstin')}
                className="pl-8 h-8 text-xs"
              />
            </div>
          </div>

          <div className="space-y-2 max-h-96 overflow-y-auto">
            {filteredSuppliers.length === 0 ? (
              <p className="text-xs text-neutral-500 py-8 text-center">
                {tLang('ui.no_suppliers_yet_record_a_purchase_entry_to_a')}
              </p>
            ) : (
              filteredSuppliers.map((sup) => (
                <div
                  key={sup.id}
                  className="p-3 rounded-lg border border-border bg-surface flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-xs text-content truncate">
                      {sup.name}
                    </div>
                    <div className="text-[11px] text-neutral-500 truncate">
                      {sup.gstin ? `GSTIN: ${sup.gstin}` : 'No GSTIN'} {sup.phone ? `| ${sup.phone}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right">
                      <div className="text-xs font-bold text-content">
                        {formatCurrency(sup.outstandingPayablePaise || 0)}
                      </div>
                      <div className="text-[10px] text-neutral-500">{tLang('ui.payable')}</div>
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
                        <span>{tLang('ui.pay')}</span>
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setReturnSupplier(sup)}
                      className="h-7 px-2 text-xs gap-1"
                      title={tLang('ui.purchase_return_debit_note_1')}
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>{tLang('ui.return')}</span>
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Purchase Bills History */}
        <div className="lg:col-span-6 bg-surface-raised border border-border rounded-xl p-4 space-y-3">
          <h2 className="font-bold text-sm text-content flex items-center gap-1.5">
            <FileSpreadsheet className="w-4 h-4 text-brand-600" />
            <span>{tLang('ui.purchase_bills')}{history?.count ?? "…"})</span>
          </h2>
          <Input type="search" label={tLang('common.search')} value={billSearch}
            placeholder={tLang('ui.supplier_bill_no') + ' / ' + tLang('ui.supplier_distributor_name')}
            onChange={e => { setBillSearch(e.target.value); setBillPage(0); }} />
          {history && history.count > pageSize && (
            <div className="flex items-center justify-between text-xs">
              <Button size="xs" variant="outline" disabled={!history.page}
                onClick={() => setBillPage(history.page - 1)}>{tLang('ui.previous')}</Button>
              {history.page + 1} / {Math.ceil(history.count / pageSize)}
              <Button size="xs" variant="outline" disabled={(history.page + 1) * pageSize >= history.count}
                onClick={() => setBillPage(history.page + 1)}>{tLang('ui.next')}</Button>
            </div>
          )}
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {!history ? tLang('common.loading') : purchases.length === 0 ? (
              <p className="text-xs text-neutral-500 py-8 text-center">
                {tLang('ui.no_purchase_bills_recorded_yet')}
              </p>
            ) : (
              purchases.map((p) => (
                <div
                  key={p.id}
                  className="p-3 rounded-lg border border-border bg-surface flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-content truncate">
                      {p.billNumber} — {p.supplierName}
                    </div>
                    <div className="text-[11px] text-neutral-500">
                      {p.date} {tLang('ui.itc_gst')} {formatCurrency(p.taxTotalPaise || 0)}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-bold text-content">
                      {formatCurrency(p.grandTotalPaise || 0)}
                    </div>
                    <span className="text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300">
                      {tLang('ui.' + p.paymentStatus)}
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
