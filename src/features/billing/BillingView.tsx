import React, { useState, useEffect, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/database/db';
import { Customer, Invoice, PaymentEntry, Product, TaxRate } from '@/types/models';
import { formatCurrency, toPaise, toRupees } from '@/lib/calculations/money';
import { calculateInvoice } from '@/lib/calculations/invoice-calculator';
import { determineIsInterState } from '@/lib/calculations/gst';
import { useSettings } from '@/context/SettingsContext';
import { useToast } from '@/context/ToastContext';
import { playSuccessChime, playBeep } from '@/lib/utils/sound';
import { CustomerSelectModal } from './CustomerSelectModal';
import { CustomItemModal } from './CustomItemModal';
import { PaymentModal } from './PaymentModal';
import { InvoiceSuccessModal } from './InvoiceSuccessModal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import {
  Search,
  Plus,
  Minus,
  Trash2,
  Copy,
  User,
  CreditCard,
  Percent,
  Truck,
  RotateCcw,
  Sparkles,
  ShoppingBag,
  ArrowRight,
} from 'lucide-react';

interface BillingViewProps {
  isQuickBill: boolean;
  onToggleQuickBill: () => void;
  onItemCountChange?: (count: number) => void;
}

interface RawBillItem {
  id: string;
  productId?: number;
  name: string;
  sku?: string;
  hsnSac?: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  pricingType: 'exclusive' | 'inclusive';
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  gstRate: TaxRate;
  description?: string;
}

export const BillingView: React.FC<BillingViewProps> = ({
  isQuickBill,
  onToggleQuickBill,
  onItemCountChange,
}) => {
  const { settings, updateSettings } = useSettings();
  const { showToast } = useToast();

  const products = useLiveQuery(() => db.products.toArray(), []) || [];
  const customers = useLiveQuery(() => db.customers.toArray(), []) || [];

  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [orderRefNumber, setOrderRefNumber] = useState('');
  const [placeOfSupply, setPlaceOfSupply] = useState(settings.tax.sellerState);

  const [billItems, setBillItems] = useState<RawBillItem[]>([]);
  const [productSearch, setProductSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  // Bill-level adjustments
  const [billDiscountType, setBillDiscountType] = useState<'percentage' | 'fixed'>('percentage');
  const [billDiscountValue, setBillDiscountValue] = useState<number>(0);
  const [deliveryCharge, setDeliveryCharge] = useState<number>(0);
  const [packagingCharge, setPackagingCharge] = useState<number>(0);
  const [serviceCharge, setServiceCharge] = useState<number>(0);
  const [autoRoundOff, setAutoRoundOff] = useState(true);
  const [billNotes, setBillNotes] = useState('');

  // Modals
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [isCustomItemOpen, setIsCustomItemOpen] = useState(false);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isFinalizingInvoice, setIsFinalizingInvoice] = useState(false);
  const [finalizedInvoice, setFinalizedInvoice] = useState<Invoice | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);

  // Sync place of supply with customer's state if set
  useEffect(() => {
    if (selectedCustomer?.state) {
      setPlaceOfSupply(selectedCustomer.state);
    } else {
      setPlaceOfSupply(settings.tax.sellerState);
    }
  }, [selectedCustomer, settings.tax.sellerState]);

  // Load active draft on mount
  useEffect(() => {
    async function loadDraft() {
      try {
        const draft = await db.drafts.get('current_draft');
        if (draft && draft.data) {
          const d = draft.data;
          if (Array.isArray(d.billItems) && d.billItems.length > 0) {
            setBillItems(d.billItems);
          }
          if (d.selectedCustomer) setSelectedCustomer(d.selectedCustomer);
          if (d.billDiscountValue) setBillDiscountValue(d.billDiscountValue);
          if (d.deliveryCharge) setDeliveryCharge(d.deliveryCharge);
          if (d.packagingCharge) setPackagingCharge(d.packagingCharge);
        }
      } catch (e) {
        // Ignore draft load errors
      }
    }
    loadDraft();
  }, []);

  // Save active draft on changes
  useEffect(() => {
    async function saveDraft() {
      try {
        await db.drafts.put({
          id: 'current_draft',
          savedAt: new Date().toISOString(),
          data: {
            billItems,
            selectedCustomer,
            billDiscountValue,
            deliveryCharge,
            packagingCharge,
          },
        });
      } catch (e) {
        // Ignore
      }
    }
    saveDraft();
    onItemCountChange?.(billItems.reduce((acc, it) => acc + it.quantity, 0));
  }, [billItems, selectedCustomer, billDiscountValue, deliveryCharge, packagingCharge, onItemCountChange]);

  // Keyboard shortcuts (F2: search, F4: customer, F8: payment, Ctrl+Enter: pay)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't intercept if inside an unrelated text area or modal is open
      if (isPaymentModalOpen || isCustomerModalOpen || isCustomItemOpen) return;

      if (e.key === 'F2') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'F4') {
        e.preventDefault();
        setIsCustomerModalOpen(true);
      } else if (e.key === 'F8') {
        e.preventDefault();
        if (billItems.length > 0) setIsPaymentModalOpen(true);
      } else if (e.ctrlKey && e.key === 'Enter') {
        e.preventDefault();
        if (billItems.length > 0) setIsPaymentModalOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [billItems, isPaymentModalOpen, isCustomerModalOpen, isCustomItemOpen]);

  // Compute interstate status
  const isInterState = determineIsInterState(settings.tax.sellerState, placeOfSupply);

  // Compute live invoice calculation
  const computedInvoice = calculateInvoice({
    items: billItems,
    isInterState,
    gstEnabled: settings.tax.gstEnabled,
    billDiscountType,
    billDiscountValue,
    deliveryChargeRupees: deliveryCharge,
    packagingChargeRupees: packagingCharge,
    serviceChargeRupees: serviceCharge,
    autoRoundOff,
  });

  // Unique categories
  const categories = ['all', ...Array.from(new Set(products.map((p) => p.category || 'General')))];

  // Filtered products for search & catalog
  const filteredProducts = products.filter((p) => {
    if (!p.isActive) return false;
    const matchesCategory = selectedCategory === 'all' || p.category === selectedCategory;
    const q = productSearch.toLowerCase().trim();
    const matchesSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      (p.sku && p.sku.toLowerCase().includes(q)) ||
      (p.barcode && p.barcode.includes(q));
    return matchesCategory && matchesSearch;
  });

  const favoriteProducts = products.filter((p) => p.isFavorite && p.isActive);

  // Add Product to bill
  const handleAddProduct = (product: Product) => {
    playBeep(settings.ui.soundEffects);

    setBillItems((prev) => {
      const existingIdx = prev.findIndex((it) => it.productId === product.id);
      if (existingIdx >= 0) {
        const copy = [...prev];
        copy[existingIdx].quantity += 1;
        return copy;
      }
      return [
        ...prev,
        {
          id: `item-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
          productId: product.id,
          name: product.name,
          sku: product.sku,
          hsnSac: product.hsnSac,
          unit: product.unit,
          quantity: 1,
          unitPrice: product.sellingPrice,
          pricingType: product.pricingType || 'exclusive',
          discountType: 'percentage',
          discountValue: 0,
          gstRate: product.gstRate,
        },
      ];
    });

    setProductSearch('');
  };

  // Add custom manual item
  const handleAddCustomItem = (itemData: {
    name: string;
    unitPrice: number;
    quantity: number;
    unit: string;
    gstRate: TaxRate;
    hsnSac?: string;
  }) => {
    playBeep(settings.ui.soundEffects);
    setBillItems((prev) => [
      ...prev,
      {
        id: `custom-${Date.now()}`,
        name: itemData.name,
        unit: itemData.unit,
        quantity: itemData.quantity,
        unitPrice: itemData.unitPrice,
        pricingType: 'exclusive',
        discountType: 'percentage',
        discountValue: 0,
        gstRate: itemData.gstRate,
        hsnSac: itemData.hsnSac,
      },
    ]);
    showToast(`Added "${itemData.name}"`, 'success');
  };

  // Barcode / Enter key direct match
  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      const q = productSearch.trim().toLowerCase();
      if (!q) return;

      const exactMatch = products.find(
        (p) =>
          (p.barcode && p.barcode.toLowerCase() === q) ||
          (p.sku && p.sku.toLowerCase() === q) ||
          p.name.toLowerCase() === q
      );

      if (exactMatch) {
        handleAddProduct(exactMatch);
        return;
      }

      if (filteredProducts.length === 1) {
        handleAddProduct(filteredProducts[0]);
      }
    }
  };

  // Update Item fields
  const handleUpdateItem = (id: string, updates: Partial<RawBillItem>) => {
    setBillItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, ...updates } : it))
    );
  };

  const handleRemoveItem = (id: string) => {
    setBillItems((prev) => prev.filter((it) => it.id !== id));
  };

  const handleDuplicateItem = (item: RawBillItem) => {
    setBillItems((prev) => [
      ...prev,
      {
        ...item,
        id: `item-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      },
    ]);
  };

  const handleClearBill = () => {
    if (billItems.length === 0) return;
    if (window.confirm('Clear all items from current bill?')) {
      setBillItems([]);
      setSelectedCustomer(null);
      setBillDiscountValue(0);
      setDeliveryCharge(0);
      setPackagingCharge(0);
      db.drafts.delete('current_draft');
    }
  };

  // Finalize Invoice
  const handleFinalizeBill = async (payments: PaymentEntry[], cashTenderedPaise = 0) => {
    if (isFinalizingInvoice) return; // Prevent duplicate submission
    if (billItems.length === 0) {
      showToast('Cannot finalize empty bill', 'error');
      return;
    }

    setIsFinalizingInvoice(true);

    try {
      // Stock check if negative stock not allowed
      if (settings.billing.trackInventory && !settings.billing.allowNegativeStock) {
        for (const item of billItems) {
          if (item.productId) {
            const product = products.find((p) => p.id === item.productId);
            if (product && product.trackInventory && product.stockQuantity < item.quantity) {
              showToast(
                `Insufficient stock for "${item.name}". Available: ${product.stockQuantity}`,
                'error'
              );
              setIsFinalizingInvoice(false);
              return;
            }
          }
        }
      }

      const now = new Date();
      let invoicePrefix = settings.invoice.prefix || 'PB-';
      let nextNum = settings.invoice.nextNumber || 1;
      let padLen = settings.invoice.padLength || 4;
      let invoiceNumber = `${invoicePrefix}${String(nextNum).padStart(padLen, '0')}`;

      const totalPaidPaise = payments.reduce((acc, p) => acc + p.amountPaise, 0);
      const balanceDuePaise = Math.max(0, computedInvoice.grandTotalPaise - totalPaidPaise);

      // Calculate cash change returned
      let changeReturnedPaise = 0;
      if (cashTenderedPaise > 0) {
        const cashEntry = payments.find((p) => p.method === 'cash');
        const cashPortion = cashEntry ? cashEntry.amountPaise : 0;
        if (cashTenderedPaise > cashPortion) {
          changeReturnedPaise = cashTenderedPaise - cashPortion;
        }
      }

      const paymentStatus =
        totalPaidPaise >= computedInvoice.grandTotalPaise
          ? 'paid'
          : totalPaidPaise > 0
          ? 'partially_paid'
          : 'unpaid';

      let invoiceToSave: Invoice;

      // Atomic DB commit: save invoice, decrement stock, increment invoice number, update customer stats
      await db.transaction(
        'rw',
        [db.invoices, db.products, db.stockMovements, db.settings, db.customers, db.drafts],
        async () => {
          // Fetch fresh settings in transaction to ensure sequence uniqueness
          const currentSettings = await db.settings.get('current');
          if (currentSettings?.invoice) {
            invoicePrefix = currentSettings.invoice.prefix || 'PB-';
            nextNum = currentSettings.invoice.nextNumber || 1;
            padLen = currentSettings.invoice.padLength || 4;
          }

          // Ensure sequential invoice number is strictly unique
          let candidateNum = nextNum;
          invoiceNumber = `${invoicePrefix}${String(candidateNum).padStart(padLen, '0')}`;
          while (await db.invoices.where('invoiceNumber').equals(invoiceNumber).first()) {
            candidateNum++;
            invoiceNumber = `${invoicePrefix}${String(candidateNum).padStart(padLen, '0')}`;
          }

          invoiceToSave = {
            invoiceNumber,
            date: now.toISOString().split('T')[0],
            time: now.toTimeString().split(' ')[0],
            createdAt: now.toISOString(),
            updatedAt: now.toISOString(),
            status: 'finalized',

            customerId: selectedCustomer?.id,
            customerName: selectedCustomer ? selectedCustomer.name : 'Walk-in Customer',
            customerPhone: selectedCustomer?.phone,
            customerGstin: selectedCustomer?.gstin,
            customerAddress: selectedCustomer?.address,
            placeOfSupply,

            orderRefNumber: orderRefNumber || undefined,
            isInterState,

            items: computedInvoice.items,

            billDiscountType,
            billDiscountValue,
            deliveryChargePaise: toPaise(deliveryCharge),
            packagingChargePaise: toPaise(packagingCharge),
            serviceChargePaise: toPaise(serviceCharge),
            autoRoundOff,

            subtotalGrossPaise: computedInvoice.subtotalGrossPaise,
            totalLineDiscountsPaise: computedInvoice.totalLineDiscountsPaise,
            billDiscountPaise: computedInvoice.billDiscountPaise,
            totalDiscountPaise: computedInvoice.totalDiscountPaise,
            taxableTotalPaise: computedInvoice.taxableTotalPaise,
            cgstTotalPaise: computedInvoice.cgstTotalPaise,
            sgstTotalPaise: computedInvoice.sgstTotalPaise,
            igstTotalPaise: computedInvoice.igstTotalPaise,
            taxTotalPaise: computedInvoice.taxTotalPaise,
            additionalChargesPaise: computedInvoice.additionalChargesPaise,
            roundOffPaise: computedInvoice.roundOffPaise,
            grandTotalPaise: computedInvoice.grandTotalPaise,
            taxSummary: computedInvoice.taxSummary,

            payments,
            totalPaidPaise,
            balanceDuePaise,
            changeReturnedPaise,
            paymentStatus,

            notes: billNotes,
          };

          // 1. Add invoice
          await db.invoices.add(invoiceToSave);

          // 2. Decrement inventory with safe decimal rounding
          if (settings.billing.trackInventory) {
            for (const item of invoiceToSave.items) {
              if (item.productId) {
                const p = await db.products.get(item.productId);
                if (p && p.trackInventory) {
                  const prev = p.stockQuantity;
                  const updated = Math.round((prev - item.quantity) * 10000) / 10000;
                  await db.products.update(p.id!, {
                    stockQuantity: updated,
                    updatedAt: now.toISOString(),
                  });

                  await db.stockMovements.add({
                    productId: p.id!,
                    productName: p.name,
                    change: -item.quantity,
                    previousStock: prev,
                    newStock: updated,
                    type: 'sale',
                    referenceId: invoiceNumber,
                    date: now.toISOString(),
                  });
                }
              }
            }
          }

          // 3. Increment invoice settings nextNumber
          await db.settings.update('current', {
            'invoice.nextNumber': candidateNum + 1,
          });
          nextNum = candidateNum;

          // 4. Update customer purchase stats if registered
          if (selectedCustomer?.id) {
            const c = await db.customers.get(selectedCustomer.id);
            if (c) {
              await db.customers.update(c.id!, {
                totalPurchases: (c.totalPurchases || 0) + toRupees(computedInvoice.grandTotalPaise),
                outstandingBalance: (c.outstandingBalance || 0) + toRupees(balanceDuePaise),
                updatedAt: now.toISOString(),
              });
            }
          }

          // 5. Clear draft
          await db.drafts.delete('current_draft');
        }
      );

      // Refresh context settings to reflect next invoice number
      await updateSettings({
        invoice: {
          ...settings.invoice,
          nextNumber: nextNum + 1,
        },
      });

      playSuccessChime(settings.ui.soundEffects);
      setFinalizedInvoice(invoiceToSave!);
    } finally {
      setIsFinalizingInvoice(false);
    }
  };

  const handleStartNewBill = () => {
    setBillItems([]);
    setSelectedCustomer(null);
    setOrderRefNumber('');
    setBillDiscountValue(0);
    setDeliveryCharge(0);
    setPackagingCharge(0);
    setServiceCharge(0);
    setBillNotes('');
    setFinalizedInvoice(null);
  };

  return (
    <div className="space-y-4 max-w-7xl mx-auto pb-24 sm:pb-8">
      {/* Top Invoice Header Bar */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-3 sm:p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Customer Selector */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsCustomerModalOpen(true)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 hover:bg-neutral-100 text-xs sm:text-sm font-medium transition-colors"
            >
              <User className="w-4 h-4 text-brand-700 dark:text-brand-400" />
              <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                {selectedCustomer ? selectedCustomer.name : 'Walk-in Customer'}
              </span>
              {selectedCustomer?.phone && (
                <span className="text-neutral-500 hidden md:inline">({selectedCustomer.phone})</span>
              )}
            </button>

            {selectedCustomer && (
              <button
                onClick={() => setSelectedCustomer(null)}
                className="text-xs text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300"
                title="Switch back to walk-in customer"
              >
                Clear
              </button>
            )}

            {onToggleQuickBill && (
              <button
                onClick={onToggleQuickBill}
                className={`ml-2 px-2.5 py-1 rounded-md text-xs font-semibold border transition-all ${
                  isQuickBill
                    ? 'bg-amber-500 text-white border-amber-600'
                    : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 border-neutral-300 dark:border-neutral-700 hover:bg-neutral-200'
                }`}
                title="Toggle fast Quick Bill mode"
              >
                ⚡ {isQuickBill ? 'Quick Bill ON' : 'Quick Bill'}
              </button>
            )}
          </div>

          {/* Invoice ID, Date & Interstate Indicator */}
          <div className="flex items-center gap-2 text-xs">
            <span className="font-mono font-bold text-neutral-800 dark:text-neutral-200 bg-neutral-100 dark:bg-neutral-800 px-2 py-1 rounded">
              #{settings.invoice.prefix}{String(settings.invoice.nextNumber).padStart(settings.invoice.padLength, '0')}
            </span>

            {isInterState ? (
              <Badge variant="warning" size="xs">
                Interstate (IGST)
              </Badge>
            ) : (
              <Badge variant="brand" size="xs">
                Intrastate (CGST+SGST)
              </Badge>
            )}

            {billItems.length > 0 && (
              <button
                onClick={handleClearBill}
                className="p-1 rounded text-neutral-400 hover:text-rose-600 hover:bg-neutral-100"
                title="Clear current bill"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Billing Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Column: Product Search, Catalog & Items List (8 cols) */}
        <div className="lg:col-span-8 space-y-3.5">
          {/* Product Search & Quick Actions */}
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-3 sm:p-4 shadow-xs space-y-3">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Input
                  ref={searchInputRef}
                  prefixText={<Search className="w-4 h-4 text-neutral-400" /> as any}
                  placeholder="Scan barcode or type name / SKU (Press Enter to add)... [F2]"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  onKeyDown={handleSearchKeyDown}
                />
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsCustomItemOpen(true)}
                className="shrink-0"
              >
                <Plus className="w-3.5 h-3.5 mr-1" />
                <span>Custom Item</span>
              </Button>
            </div>

            {/* Category Filter Chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-2.5 py-1 rounded-md capitalize font-medium transition-colors shrink-0 ${
                    selectedCategory === cat
                      ? 'bg-[#162d24] text-white shadow-xs'
                      : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Quick Favorites Row */}
            {favoriteProducts.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
                <span className="text-neutral-400 text-[11px] font-medium flex items-center gap-1 shrink-0">
                  <Sparkles className="w-3 h-3 text-gold-400" />
                  Favs:
                </span>
                {favoriteProducts.slice(0, 8).map((fav) => (
                  <button
                    key={fav.id}
                    onClick={() => handleAddProduct(fav)}
                    className="px-2 py-1 rounded-md bg-gold-50 dark:bg-neutral-800 border border-gold-300/60 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 hover:bg-gold-100 text-xs shrink-0 flex items-center gap-1 font-medium transition-colors"
                  >
                    <span>{fav.name.split(' ')[0]}</span>
                    <span className="font-mono text-neutral-500">{formatCurrency(fav.sellingPrice, { isPaise: false })}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Product Search Results Dropdown/Grid (if searching) */}
            {productSearch.trim().length > 0 && (
              <div className="max-h-56 overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg bg-[#FAF8F5] dark:bg-neutral-850 p-1">
                {filteredProducts.length === 0 ? (
                  <div className="p-3 text-center text-xs text-neutral-500">
                    No matching products found
                  </div>
                ) : (
                  filteredProducts.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => handleAddProduct(p)}
                      className="w-full flex items-center justify-between p-2 rounded hover:bg-white dark:hover:bg-neutral-800 text-left transition-colors"
                    >
                      <div>
                        <span className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                          {p.name}
                        </span>
                        <div className="text-[10px] text-neutral-500">
                          {p.sku && <span>SKU: {p.sku} • </span>}
                          <span>Stock: {p.stockQuantity} {p.unit}</span>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="text-xs font-bold font-mono text-[#162d24] dark:text-emerald-400">
                          {formatCurrency(p.sellingPrice, { isPaise: false })}
                        </span>
                        <span className="text-[10px] text-neutral-400 block">
                          GST {p.gstRate}%
                        </span>
                      </div>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Bill Items List */}
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-hidden shadow-xs">
            <div className="px-3.5 py-2.5 bg-[#FAF8F5] dark:bg-neutral-850 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-brand-700 dark:text-brand-400" />
                <span className="font-semibold text-xs sm:text-sm text-neutral-900 dark:text-neutral-100">
                  Bill Items ({billItems.length})
                </span>
              </div>
              <span className="text-xs text-neutral-500">
                Total Qty: <strong>{billItems.reduce((acc, it) => acc + it.quantity, 0)}</strong>
              </span>
            </div>

            {billItems.length === 0 ? (
              <div className="p-10 text-center">
                <ShoppingBag className="w-10 h-10 text-neutral-300 dark:text-neutral-700 mx-auto mb-2" />
                <p className="text-sm font-semibold text-neutral-700 dark:text-neutral-300">
                  Cart is currently empty
                </p>
                <p className="text-xs text-neutral-500 mt-1">
                  Scan barcode, search products, or pick from favorites above
                </p>
              </div>
            ) : (
              <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
                {computedInvoice.items.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 sm:p-4 hover:bg-neutral-50/50 dark:hover:bg-neutral-850/50 transition-colors"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      {/* Name & Rate Info */}
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-xs sm:text-sm text-neutral-900 dark:text-neutral-100">
                            {item.name}
                          </span>
                          <Badge variant="neutral" size="xs">
                            {item.gstRate}% GST
                          </Badge>
                        </div>

                        <div className="flex items-center gap-3 text-xs text-neutral-500 mt-1">
                          {settings.billing.allowPriceEditing ? (
                            <div className="flex items-center gap-1">
                              <span>Price: ₹</span>
                              <input
                                type="number"
                                step="0.01"
                                className="w-16 h-6 px-1 text-xs border border-neutral-300 dark:border-neutral-700 rounded bg-white dark:bg-neutral-800"
                                value={item.unitPrice}
                                onChange={(e) =>
                                  handleUpdateItem(item.id, {
                                    unitPrice: parseFloat(e.target.value) || 0,
                                  })
                                }
                              />
                            </div>
                          ) : (
                            <span>₹{item.unitPrice.toFixed(2)} / {item.unit}</span>
                          )}

                          {item.lineDiscountPaise > 0 && (
                            <span className="text-amber-600 dark:text-amber-400 font-medium">
                              Disc: -{formatCurrency(item.lineDiscountPaise)}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Controls: Quantity Stepper & Line Total */}
                      <div className="flex items-center justify-between sm:justify-end gap-3">
                        {/* Stepper with 44px min touch target */}
                        <div className="flex items-center border border-neutral-300 dark:border-neutral-700 rounded-lg overflow-hidden bg-neutral-50 dark:bg-neutral-800">
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateItem(item.id, {
                                quantity: Math.max(1, item.quantity - 1),
                              })
                            }
                            className="w-9 h-9 flex items-center justify-center text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700 active:scale-95 transition-transform"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>

                          <input
                            type="number"
                            step="any"
                            min="0.01"
                            className="w-12 h-9 text-center text-xs sm:text-sm font-semibold bg-transparent text-neutral-900 dark:text-neutral-100 focus:outline-none"
                            value={item.quantity}
                            onChange={(e) =>
                              handleUpdateItem(item.id, {
                                quantity: Math.max(0.01, parseFloat(e.target.value) || 1),
                              })
                            }
                          />

                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateItem(item.id, {
                                quantity: item.quantity + 1,
                              })
                            }
                            className="w-9 h-9 flex items-center justify-center text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700 active:scale-95 transition-transform"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Line Total */}
                        <div className="text-right min-w-[70px]">
                          <span className="font-bold text-xs sm:text-sm font-mono text-neutral-900 dark:text-neutral-100">
                            {formatCurrency(item.lineTotalPaise)}
                          </span>
                        </div>

                        {/* Actions: Duplicate / Delete */}
                        <div className="flex items-center gap-0.5">
                          <button
                            onClick={() => handleDuplicateItem(item)}
                            className="p-1.5 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 rounded"
                            title="Duplicate item"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleRemoveItem(item.id)}
                            className="p-1.5 text-neutral-400 hover:text-rose-600 rounded"
                            title="Remove item"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Bill Summary & Checkout Controls (4 cols) */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 shadow-xs space-y-3.5">
            <h3 className="font-semibold text-sm text-neutral-900 dark:text-neutral-100 pb-2 border-b border-neutral-100 dark:border-neutral-800">
              Bill Summary
            </h3>

            {/* Bill Level Controls (Discount, Additional Charges) */}
            {!isQuickBill && (
              <div className="space-y-2.5 pt-1 text-xs">
                {/* Overall Bill Discount */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-neutral-600 dark:text-neutral-400 flex items-center gap-1">
                    <Percent className="w-3.5 h-3.5" />
                    Overall Discount
                  </span>
                  <div className="flex items-center gap-1 w-32">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      placeholder="0"
                      className="w-full h-7 px-2 text-xs border border-neutral-300 dark:border-neutral-700 rounded bg-white dark:bg-neutral-800 text-right"
                      value={billDiscountValue || ''}
                      onChange={(e) => setBillDiscountValue(parseFloat(e.target.value) || 0)}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setBillDiscountType(billDiscountType === 'percentage' ? 'fixed' : 'percentage')
                      }
                      className="px-1.5 h-7 rounded border border-neutral-300 dark:border-neutral-700 text-[10px] font-bold bg-neutral-100 dark:bg-neutral-800"
                    >
                      {billDiscountType === 'percentage' ? '%' : '₹'}
                    </button>
                  </div>
                </div>

                {/* Delivery Charge */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-neutral-600 dark:text-neutral-400 flex items-center gap-1">
                    <Truck className="w-3.5 h-3.5" />
                    Delivery Charge
                  </span>
                  <input
                    type="number"
                    min="0"
                    placeholder="₹0"
                    className="w-24 h-7 px-2 text-xs border border-neutral-300 dark:border-neutral-700 rounded bg-white dark:bg-neutral-800 text-right"
                    value={deliveryCharge || ''}
                    onChange={(e) => setDeliveryCharge(parseFloat(e.target.value) || 0)}
                  />
                </div>

                {/* Round Off Toggle */}
                <div className="flex items-center justify-between pt-1">
                  <span className="text-neutral-600 dark:text-neutral-400">Auto Round-Off</span>
                  <input
                    type="checkbox"
                    checked={autoRoundOff}
                    onChange={(e) => setAutoRoundOff(e.target.checked)}
                    className="w-4 h-4 accent-brand-600 rounded"
                  />
                </div>
              </div>
            )}

            {/* Calculations Breakdown */}
            <div className="space-y-1.5 pt-2 border-t border-neutral-100 dark:border-neutral-800 text-xs">
              <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
                <span>Gross Amount</span>
                <span className="font-mono">{formatCurrency(computedInvoice.subtotalGrossPaise)}</span>
              </div>

              {computedInvoice.totalDiscountPaise > 0 && (
                <div className="flex justify-between text-amber-600 dark:text-amber-400 font-medium">
                  <span>Total Discounts</span>
                  <span className="font-mono">-{formatCurrency(computedInvoice.totalDiscountPaise)}</span>
                </div>
              )}

              <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
                <span>Taxable Value</span>
                <span className="font-mono">{formatCurrency(computedInvoice.taxableTotalPaise)}</span>
              </div>

              {isInterState ? (
                <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
                  <span>IGST</span>
                  <span className="font-mono">{formatCurrency(computedInvoice.igstTotalPaise)}</span>
                </div>
              ) : (
                <>
                  <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
                    <span>CGST</span>
                    <span className="font-mono">{formatCurrency(computedInvoice.cgstTotalPaise)}</span>
                  </div>
                  <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
                    <span>SGST</span>
                    <span className="font-mono">{formatCurrency(computedInvoice.sgstTotalPaise)}</span>
                  </div>
                </>
              )}

              {computedInvoice.additionalChargesPaise > 0 && (
                <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
                  <span>Additional Charges</span>
                  <span className="font-mono">+{formatCurrency(computedInvoice.additionalChargesPaise)}</span>
                </div>
              )}

              {computedInvoice.roundOffPaise !== 0 && (
                <div className="flex justify-between text-neutral-500">
                  <span>Round Off</span>
                  <span className="font-mono">
                    {computedInvoice.roundOffPaise > 0 ? '+' : ''}
                    {formatCurrency(computedInvoice.roundOffPaise)}
                  </span>
                </div>
              )}
            </div>

            {/* Grand Total Box */}
            <div className="p-3.5 rounded-xl bg-[#162d24] text-white flex items-center justify-between shadow-xs">
              <div>
                <span className="text-[11px] uppercase tracking-wider text-brand-300 font-semibold block">
                  Grand Total
                </span>
                <span className="text-xs text-neutral-300 font-mono">
                  {billItems.length} items
                </span>
              </div>
              <div className="text-2xl font-bold font-mono tracking-tight text-white">
                {formatCurrency(computedInvoice.grandTotalPaise)}
              </div>
            </div>

            {/* Checkout / Payment Trigger */}
            <Button
              variant="primary"
              size="lg"
              fullWidth
              onClick={() => setIsPaymentModalOpen(true)}
              disabled={billItems.length === 0}
              className="flex items-center justify-center gap-2 text-base font-semibold shadow-md bg-gold-500 hover:bg-gold-600 text-neutral-950 border-gold-600"
            >
              <CreditCard className="w-5 h-5 text-neutral-950" />
              <span>Proceed to Payment [F8]</span>
              <ArrowRight className="w-4 h-4 ml-1" />
            </Button>
          </div>
        </div>
      </div>

      {/* Mobile Sticky Bottom Summary Bar (360x800 & mobile ergonomically essential!) */}
      <div className="sm:hidden fixed bottom-14 left-0 right-0 z-30 bg-[#162d24] text-white px-4 py-2.5 shadow-xl border-t border-brand-800 flex items-center justify-between">
        <div>
          <span className="text-[10px] text-brand-300 font-semibold uppercase block">Grand Total</span>
          <div className="text-lg font-bold font-mono text-white">
            {formatCurrency(computedInvoice.grandTotalPaise)}
          </div>
        </div>

        <button
          onClick={() => setIsPaymentModalOpen(true)}
          disabled={billItems.length === 0}
          className="px-4 py-2 bg-gold-400 hover:bg-gold-500 active:scale-95 text-neutral-950 rounded-lg font-bold text-xs flex items-center gap-1.5 shadow-sm disabled:opacity-50"
        >
          <CreditCard className="w-4 h-4" />
          <span>Pay Now ({billItems.length})</span>
        </button>
      </div>

      {/* Customer Select Modal */}
      <CustomerSelectModal
        isOpen={isCustomerModalOpen}
        onClose={() => setIsCustomerModalOpen(false)}
        customers={customers}
        selectedCustomer={selectedCustomer}
        onSelectCustomer={setSelectedCustomer}
        onSaveNewCustomer={async (newC) => {
          const id = await db.customers.add({
            ...newC,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          } as Customer);
          return (await db.customers.get(id)) as Customer;
        }}
      />

      {/* Custom Item Modal */}
      <CustomItemModal
        isOpen={isCustomItemOpen}
        onClose={() => setIsCustomItemOpen(false)}
        onAddCustomItem={handleAddCustomItem}
      />

      {/* Payment Checkout Modal */}
      <PaymentModal
        isOpen={isPaymentModalOpen}
        onClose={() => setIsPaymentModalOpen(false)}
        grandTotalPaise={computedInvoice.grandTotalPaise}
        defaultPaymentMethod={settings.billing.defaultPaymentMethod}
        onFinalizeBill={handleFinalizeBill}
      />

      {/* Invoice Success & Print / Share Modal */}
      {finalizedInvoice && (
        <InvoiceSuccessModal
          isOpen={!!finalizedInvoice}
          onClose={() => setFinalizedInvoice(null)}
          invoice={finalizedInvoice}
          business={settings.business}
          invoiceSettings={settings.invoice}
          onNewBill={handleStartNewBill}
        />
      )}
    </div>
  );
};
