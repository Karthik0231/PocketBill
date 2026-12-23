import { paySupplier } from '@/lib/calculations/supplier-payment';
import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/database/db';
import { Product, PurchaseEntry, TaxRate } from '@/types/models';
import { formatCurrency, parseRupeesToPaise, toRupees } from '@/lib/calculations/money';
import { calculateGst } from '@/lib/calculations/gst';
import { useToast } from '@/context/ToastContext';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { PackagePlus, Truck, CheckCircle2 } from 'lucide-react';

interface PurchaseEntryModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
}

export const PurchaseEntryModal: React.FC<PurchaseEntryModalProps> = ({
  isOpen,
  onClose,
  products,
}) => {
  const { showToast } = useToast();
  const { t: tLang } = useTranslation();
  const suppliers = useLiveQuery(() => db.suppliers.toArray(), []) || [];
  const recentPurchases = useLiveQuery(() => db.purchaseEntries.reverse().limit(10).toArray(), []) || [];

  const [supplierName, setSupplierName] = useState('');
  const [supplierGstin, setSupplierGstin] = useState('');
  const [billNumber, setBillNumber] = useState('');
  const [billDate, setBillDate] = useState(() => new Date().toLocaleDateString('sv-SE'));
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [qty, setQty] = useState('1');
  const [purchaseRateRupees, setPurchaseRateRupees] = useState('');
  const [gstRate, setGstRate] = useState<TaxRate>(5);
  const [paidRupees, setPaidRupees] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const [lines, setLines] = useState<PurchaseEntry['items']>([]);
  const [query, setQuery] = useState('');

  if (!isOpen) return null;

  const selectedProduct = products.find((p) => String(p.id) === selectedProductId);
  const qtyNum = Math.max(0, parseFloat(qty) || 0);
  const ratePaise = parseRupeesToPaise(purchaseRateRupees || 0);
  const lineGrossPaise = Math.round(qtyNum * ratePaise);
  const gstCalc = calculateGst({
    netAmountPaise: lineGrossPaise,
    gstRate,
    pricingType: 'exclusive',
    isInterState: false,
    gstEnabled: gstRate > 0,
  });

  const matches = [];
  const term = query.trim().toLowerCase();
  for (const product of products) {
    if (product.isActive && (!term || [product.name, product.sku, product.barcode].some(v => v?.toLowerCase().includes(term)))) {
      matches.push(product);
      if (matches.length === 50) break;
    }
  }
  const current = selectedProduct?.id && qtyNum > 0 && ratePaise > 0 && Number.isSafeInteger(gstCalc.finalLineTotalPaise) ? {
    productId: selectedProduct.id,
    name: selectedProduct.name,
    hsnSac: selectedProduct.hsnSac,
    quantity: qtyNum,
    unit: selectedProduct.unit,
    purchaseRatePaise: ratePaise,
    gstRate,
    taxablePaise: gstCalc.taxablePaise,
    taxTotalPaise: gstCalc.totalTaxPaise,
    lineTotalPaise: gstCalc.finalLineTotalPaise,
  } : null;
  const items = current ? [...lines, current] : lines;
  const taxableTotalPaise = items.reduce((sum, item) => sum + item.taxablePaise, 0);
  const taxTotalPaise = items.reduce((sum, item) => sum + item.taxTotalPaise, 0);
  const grandTotalPaise = taxableTotalPaise + taxTotalPaise;
  const resetLine = () => {
    setSelectedProductId('');
    setQuery('');
    setQty('1');
    setPurchaseRateRupees('');
  };

  const handleSavePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    const incomplete = !current && (selectedProductId || purchaseRateRupees || query || qty !== '1');
    if (!billDate || !supplierName.trim() || !billNumber.trim() || !items.length || incomplete ||
        !Number.isSafeInteger(grandTotalPaise)) {
      showToast(tLang('ui.enter_supplier_bill_number_product_quantity_a'), 'error');
      return;
    }

    setIsSaving(true);
    try {
      const now = new Date().toISOString();
      const paidPaise = parseRupeesToPaise(paidRupees || 0);
      if (paidPaise < 0 || paidPaise > grandTotalPaise) throw new Error(tLang('ui.paid_now'));
      const duePaise = Math.max(0, grandTotalPaise - paidPaise);
      const paymentStatus: PurchaseEntry['paymentStatus'] =
        duePaise === 0 ? 'paid' : paidPaise > 0 ? 'partial' : 'unpaid';

      await db.transaction(
        'rw',
        [db.suppliers, db.purchaseEntries, db.products, db.stockMovements],
        async () => {
          const supplier = await db.suppliers.filter(
            (s) => s.name.toLowerCase() === supplierName.trim().toLowerCase()
          ).first();

          let supplierId: number;
          if (supplier?.id) {
            supplierId = supplier.id;
            const duplicate = await db.purchaseEntries.where('supplierId').equals(supplierId)
              .filter(entry => entry.billNumber.toLowerCase() === billNumber.trim().toLowerCase() &&
                entry.date === billDate).first();
            if (duplicate) throw new Error(tLang('purchase.duplicate'));
            await db.suppliers.update(supplierId, {
              outstandingPayablePaise: (supplier.outstandingPayablePaise || 0) + duePaise,
              gstin: supplierGstin.trim() || supplier.gstin,
              updatedAt: now,
            });
          } else {
            supplierId = await db.suppliers.add({
              name: supplierName.trim(),
              gstin: supplierGstin.trim() || undefined,
              outstandingPayablePaise: duePaise,
              createdAt: now,
              updatedAt: now,
            });
          }

          await db.purchaseEntries.add({
            billNumber: billNumber.trim(),
            supplierId,
            supplierName: supplierName.trim(),
            supplierGstin: supplierGstin.trim() || undefined,
            date: billDate,
            items,
            taxableTotalPaise,
            taxTotalPaise,
            grandTotalPaise,
            paidPaise,
            paymentStatus,
            createdAt: now,
          });

          for (const item of items) {
            const product = await db.products.get(item.productId!);
            if (!product?.isActive || product.unit !== item.unit) throw new Error(tLang('ui.select_product'));
            const prevStock = product.stockQuantity;
            const nextStock = prevStock + item.quantity;
            await db.products.update(item.productId!, {
              stockQuantity: nextStock,
              costPricePaise: item.purchaseRatePaise,
              costPrice: toRupees(item.purchaseRatePaise),
              updatedAt: now,
            });
            await db.stockMovements.add({
              productId: item.productId!,
              productName: product.name,
              type: 'purchase',
              change: item.quantity,
              previousStock: prevStock,
              newStock: nextStock,
              notes: `Purchase #${billNumber.trim()} (${supplierName.trim()})`,
              referenceId: billNumber.trim(),
              date: billDate,
            });
          }
        }
      );

      showToast(`${tLang('notice.purchase_recorded_and_stock_updated')}: ${billNumber.trim()}`, 'success');
      setBillNumber('');
      setLines([]);
      resetLine();
      setPaidRupees('');
    } catch (err: any) {
      showToast(err.name === 'Error' ? err.message : tLang('common.error'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={tLang('ui.purchase_entry_supplier_ledger')} maxWidth="xl">
      <div className="space-y-4 text-xs">
        <form onSubmit={handleSavePurchase} className="space-y-3 p-3.5 rounded-xl border border-border bg-neutral-50/50 dark:bg-neutral-850">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Input
                label={tLang('ui.supplier_distributor_name')}
                list="supplier-list"
                placeholder={tLang('ui.e_g_metro_cash_carry')}
                value={supplierName}
                onChange={(e) => {
                  setSupplierName(e.target.value);
                  const matched = suppliers.find((s) => s.name.toLowerCase() === e.target.value.toLowerCase());
                  setSupplierGstin(matched?.gstin ?? '');
                }}
              />
              <datalist id="supplier-list">
                {suppliers.map((s) => (
                  <option key={s.id} value={s.name} />
                ))}
              </datalist>
            </div>
            <Input
              label={tLang('ui.supplier_gstin_for_input_tax_credit')}
              placeholder="27AABCU9603R1ZM"
              value={supplierGstin}
              onChange={(e) => setSupplierGstin(e.target.value.toUpperCase())}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label={tLang('ui.supplier_bill_no')} placeholder="PUR-001" value={billNumber} onChange={(e) => setBillNumber(e.target.value)} />
            <Input label={tLang('ui.bill_date')} type="date" value={billDate} onChange={(e) => setBillDate(e.target.value)} />
            <Input type="search" label={tLang('common.search')} value={query}
            placeholder={tLang('ui.product') + ' / SKU'}
            onChange={e => { resetLine(); setQuery(e.target.value); }} />
          <div>
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">{tLang('ui.product')}</label>
              <select
                value={selectedProductId}
                onChange={(e) => {
                  setSelectedProductId(e.target.value);
                setPurchaseRateRupees('');
                  const p = products.find((pr) => String(pr.id) === e.target.value);
                  if (p) {
                    setGstRate(p.gstRate);
                    setPurchaseRateRupees(p.costPricePaise != null ? String(toRupees(p.costPricePaise)) : String(p.costPrice ?? ''));
                  }
                }}
                className="w-full h-9 px-2.5 rounded-lg border border-border-strong bg-surface-raised text-xs text-content"
              >
                <option value="">{tLang('ui.select_product')}</option>
                {matches.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.stockQuantity} {p.unit})</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Input label={tLang('ui.qty_1')} type="number" step="any" min="0.01" value={qty} onChange={(e) => setQty(e.target.value)} />
            <Input label={tLang('ui.cost_rate')} type="number" step="0.01" min="0" value={purchaseRateRupees} onChange={(e) => setPurchaseRateRupees(e.target.value)} />
            <div>
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">GST %</label>
              <select
                value={gstRate}
                onChange={(e) => setGstRate(Number(e.target.value))}
                className="w-full h-9 px-2.5 rounded-lg border border-border-strong bg-surface-raised text-xs text-content"
              >
                {[0, 5, 12, 18, 28].map((r) => (
                  <option key={r} value={r}>{r}%</option>
                ))}
              </select>
            </div>
            <Input
              label={tLang('ui.paid_now')}
              type="number"
              step="0.01"
              min="0"
              max={toRupees(grandTotalPaise)} placeholder="0.00"
              value={paidRupees}
              onChange={(e) => setPaidRupees(e.target.value)}
            />
          </div>

          <Button type="button" size="sm" variant="outline" disabled={!current || isSaving}
            onClick={() => { setLines(items); resetLine(); }}>
            <PackagePlus className="h-4 w-4" /> {tLang('purchase.addLine')}
          </Button>
          {lines.map((item, index) => (
            <div key={index} className="flex items-center gap-2 border-t border-border py-2">
              <div className="flex-1 min-w-0 break-words">
                <strong>{item.name}</strong>
                <div>{item.quantity} {item.unit} × {formatCurrency(item.purchaseRatePaise)} · GST {item.gstRate}%</div>
              </div>
              <strong>{formatCurrency(item.lineTotalPaise)}</strong>
              <Button type="button" variant="outline" size="xs" disabled={isSaving}
                onClick={() => setLines(lines.filter((_, i) => i !== index))}>{tLang('btn.delete')}</Button>
            </div>
          ))}
          <div className="flex items-center justify-between flex-wrap gap-2 pt-2 border-t border-border">
            <div className="text-neutral-600 dark:text-neutral-300">
              {tLang('ui.taxable')} <strong>{formatCurrency(taxableTotalPaise)}</strong> {tLang('ui.gst')} <strong>{formatCurrency(taxTotalPaise)}</strong> {tLang('ui.total')} <strong className="text-brand-700 dark:text-brand-400">{formatCurrency(grandTotalPaise)}</strong>
            </div>
            <Button type="submit" size="sm" disabled={isSaving} className="gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{isSaving ? tLang('common.loading') : tLang('purchase.save')}</span>
            </Button>
          </div>
        </form>

        {/* Suppliers with Pending Payable */}
        {suppliers.some((s) => (s.outstandingPayablePaise || 0) > 0) && (
          <div className="space-y-1.5">
            <h4 className="font-bold text-rose-700 dark:text-rose-400">{tLang('ui.supplier_payables_due')}</h4>
            <div className="divide-y divide-border border border-rose-200 dark:border-rose-900/50 rounded-lg">
              {suppliers
                .filter((s) => (s.outstandingPayablePaise || 0) > 0)
                .map((sup) => (
                  <div key={sup.id} className="p-2 flex items-center justify-between bg-rose-50/40 dark:bg-rose-950/20">
                    <span className="font-semibold text-content">{sup.name}</span>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-rose-700 dark:text-rose-300">
                        {formatCurrency(sup.outstandingPayablePaise)}
                      </span>
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={async () => {
                          if (!sup.id || !window.confirm(sup.name + ' · ' + formatCurrency(sup.outstandingPayablePaise) + '?')) return;
                          try {
                            const paid = await paySupplier(sup.id, sup.outstandingPayablePaise, sup.outstandingPayablePaise);
                            showToast(paid ? tLang('invoices.paid') : tLang('suppliers.excess'), paid ? 'success' : 'error');
                          } catch { showToast(tLang('common.error'), 'error'); }
                        }}
                      >
                        {tLang('ui.mark_paid')}
                      </Button>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* Recent Purchases */}
        <div className="space-y-1.5">
          <h4 className="font-bold text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5">
            <Truck className="w-3.5 h-3.5" />
            <span>{tLang('ui.recent_purchase_bills')}{recentPurchases.length})</span>
          </h4>
          {recentPurchases.length === 0 ? (
            <p className="text-neutral-400 py-2">{tLang('ui.no_purchase_entries_recorded_yet')}</p>
          ) : (
            <div className="max-h-40 overflow-y-auto divide-y divide-border border border-border rounded-lg">
              {recentPurchases.map((pur) => (
                <div key={pur.id} className="p-2.5 flex items-center justify-between bg-surface-raised">
                  <div>
                    <span className="font-semibold text-content">#{pur.billNumber} • {pur.supplierName}</span>
                    <span className="ml-2 text-neutral-500">{pur.date}</span>
                  </div>
                  <div className="text-right">
                    <span className="font-bold text-content">{formatCurrency(pur.grandTotalPaise)}</span>
                    <span className={`ml-2 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                      pur.paymentStatus === 'paid' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                    }`}>{pur.paymentStatus}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex justify-end">
          <Button variant="outline" size="sm" onClick={onClose}>{tLang('btn.close')}</Button>
        </div>
      </div>
    </Modal>
  );
};
