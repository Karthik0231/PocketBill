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

  const handleSavePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!billDate || !supplierName.trim() || !billNumber.trim() || !selectedProduct || qtyNum <= 0 || ratePaise <= 0) {
      showToast('Enter supplier, bill number, product, quantity and rate.', 'error');
      return;
    }

    setIsSaving(true);
    try {
      const now = new Date().toISOString();
      const paidPaise = parseRupeesToPaise(paidRupees || 0);
      if (paidPaise < 0 || paidPaise > gstCalc.finalLineTotalPaise) throw new Error('Check the amount paid');
      const duePaise = Math.max(0, gstCalc.finalLineTotalPaise - paidPaise);
      const paymentStatus: PurchaseEntry['paymentStatus'] =
        duePaise === 0 ? 'paid' : paidPaise > 0 ? 'partial' : 'unpaid';

      await db.transaction(
        'rw',
        [db.suppliers, db.purchaseEntries, db.products, db.stockMovements],
        async () => {
          const product = await db.products.get(selectedProduct.id!);
          if (!product?.isActive) throw new Error('Product unavailable');
          const supplier = await db.suppliers.filter(
            (s) => s.name.toLowerCase() === supplierName.trim().toLowerCase()
          ).first();

          let supplierId: number;
          if (supplier?.id) {
            supplierId = supplier.id;
            const duplicate = await db.purchaseEntries.where('supplierId').equals(supplierId)
              .filter(entry => entry.billNumber.toLowerCase() === billNumber.trim().toLowerCase() &&
                entry.date === billDate).first();
            if (duplicate) throw new Error('Supplier bill already recorded');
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
            items: [
              {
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
              },
            ],
            taxableTotalPaise: gstCalc.taxablePaise,
            taxTotalPaise: gstCalc.totalTaxPaise,
            grandTotalPaise: gstCalc.finalLineTotalPaise,
            paidPaise,
            paymentStatus,
            createdAt: now,
          });

          if (selectedProduct.id) {
            const prevStock = product.stockQuantity;
            const nextStock = prevStock + qtyNum;
            await db.products.update(selectedProduct.id, {
              stockQuantity: nextStock,
              costPricePaise: ratePaise,
              costPrice: toRupees(ratePaise),
              updatedAt: now,
            });
            await db.stockMovements.add({
              productId: selectedProduct.id,
              productName: selectedProduct.name,
              type: 'purchase',
              change: qtyNum,
              previousStock: prevStock,
              newStock: nextStock,
              notes: `Purchase #${billNumber.trim()} (${supplierName.trim()})`,
              referenceId: billNumber.trim(),
              date: billDate,
            });
          }
        }
      );

      showToast(`Purchase #${billNumber.trim()} recorded & stock updated`, 'success');
      setBillNumber('');
      setQty('1');
      setPurchaseRateRupees('');
      setPaidRupees('');
    } catch (err: any) {
      showToast('Failed to save purchase: ' + err.message, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Purchase Entry & Supplier Ledger" maxWidth="lg">
      <div className="space-y-4 text-xs">
        <form onSubmit={handleSavePurchase} className="space-y-3 p-3.5 rounded-xl border border-border bg-neutral-50/50 dark:bg-neutral-850">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Input
                label="Supplier / Distributor Name *"
                list="supplier-list"
                placeholder="e.g. Metro Cash & Carry"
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
              label="Supplier GSTIN (for Input Tax Credit)"
              placeholder="27AABCU9603R1ZM"
              value={supplierGstin}
              onChange={(e) => setSupplierGstin(e.target.value.toUpperCase())}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input label="Supplier Bill No *" placeholder="PUR-001" value={billNumber} onChange={(e) => setBillNumber(e.target.value)} />
            <Input label="Bill Date" type="date" value={billDate} onChange={(e) => setBillDate(e.target.value)} />
            <div>
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">Product *</label>
              <select
                value={selectedProductId}
                onChange={(e) => {
                  setSelectedProductId(e.target.value);
                  const p = products.find((pr) => String(pr.id) === e.target.value);
                  if (p) {
                    setGstRate(p.gstRate);
                    setPurchaseRateRupees(p.costPricePaise != null ? String(toRupees(p.costPricePaise)) : String(p.costPrice ?? ''));
                  }
                }}
                className="w-full h-9 px-2.5 rounded-lg border border-border-strong bg-surface-raised text-xs text-content"
              >
                <option value="">Select product...</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.stockQuantity} {p.unit})</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Input label="Qty *" type="number" step="any" min="0.01" value={qty} onChange={(e) => setQty(e.target.value)} />
            <Input label="Cost Rate (₹) *" type="number" step="0.01" min="0" value={purchaseRateRupees} onChange={(e) => setPurchaseRateRupees(e.target.value)} />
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
              label="Paid Now (₹)"
              type="number"
              step="0.01"
              min="0"
              max={toRupees(gstCalc.finalLineTotalPaise)} placeholder="0.00"
              value={paidRupees}
              onChange={(e) => setPaidRupees(e.target.value)}
            />
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-border">
            <div className="text-neutral-600 dark:text-neutral-300">
              Taxable: <strong>{formatCurrency(gstCalc.taxablePaise)}</strong> • GST: <strong>{formatCurrency(gstCalc.totalTaxPaise)}</strong> • Total: <strong className="text-brand-700 dark:text-brand-400">{formatCurrency(gstCalc.finalLineTotalPaise)}</strong>
            </div>
            <Button type="submit" size="sm" disabled={isSaving} className="gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{isSaving ? 'Saving...' : 'Save Purchase & Add Stock'}</span>
            </Button>
          </div>
        </form>

        {/* Suppliers with Pending Payable */}
        {suppliers.some((s) => (s.outstandingPayablePaise || 0) > 0) && (
          <div className="space-y-1.5">
            <h4 className="font-bold text-rose-700 dark:text-rose-400">Supplier Payables Due</h4>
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
                        Mark Paid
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
            <span>Recent Purchase Bills ({recentPurchases.length})</span>
          </h4>
          {recentPurchases.length === 0 ? (
            <p className="text-neutral-400 py-2">No purchase entries recorded yet.</p>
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
