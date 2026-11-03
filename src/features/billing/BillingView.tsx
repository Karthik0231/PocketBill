import React, { useState, useEffect, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/database/db';
import { Customer, ExperienceMode, Invoice, PaymentEntry, Product, TaxRate } from '@/types/models';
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
import { HeldBillsModal } from './HeldBillsModal';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { PriceToQtyModal } from './PriceToQtyModal';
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
  PauseCircle,
  PlayCircle,
  Camera,
  Calculator,
  LayoutGrid,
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
  mrp?: number;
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
  const heldBillsCount = useLiveQuery(() => db.heldBills.count(), []) || 0;

  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [orderRefNumber, setOrderRefNumber] = useState('');
  const [placeOfSupply, setPlaceOfSupply] = useState(settings.tax.sellerState);

  const [billItems, setBillItems] = useState<RawBillItem[]>([]);
  const [productSearch, setProductSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [experienceMode, setExperienceMode] = useState<ExperienceMode>(
    settings.billing.experienceMode || 'standard'
  );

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
  const [isHeldBillsOpen, setIsHeldBillsOpen] = useState(false);
  const [isBarcodeScannerOpen, setIsBarcodeScannerOpen] = useState(false);
  const [priceToQtyItem, setPriceToQtyItem] = useState<any | null>(null);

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

  // Keyboard shortcuts (F2: search, F4: customer, F6: hold bill, F8: payment, Ctrl+Enter: pay)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isPaymentModalOpen || isCustomerModalOpen || isCustomItemOpen || isHeldBillsOpen || isBarcodeScannerOpen) return;

      if (e.key === 'F2') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'F4') {
        e.preventDefault();
        setIsCustomerModalOpen(true);
      } else if (e.key === 'F6') {
        e.preventDefault();
        handleHoldCurrentBill();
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
  }, [billItems, isPaymentModalOpen, isCustomerModalOpen, isCustomItemOpen, isHeldBillsOpen, isBarcodeScannerOpen]);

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

  // Calculate customer savings vs MRP
  const totalSavingsPaise = computedInvoice.items.reduce((acc, it) => {
    const p = products.find((prod) => prod.id === it.productId);
    const mrp = it.mrp || p?.mrp;
    if (mrp && mrp > it.unitPrice) {
      return acc + Math.round((mrp - it.unitPrice) * it.quantity * 100);
    }
    return acc;
  }, 0);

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
          mrp: product.mrp || product.sellingPrice,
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
        mrp: itemData.unitPrice,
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

  // Barcode scanner camera detection
  const handleBarcodeScanned = (barcode: string) => {
    const code = barcode.trim().toLowerCase();
    const matched = products.find(
      (p) =>
        (p.barcode && p.barcode.toLowerCase() === code) ||
        (p.sku && p.sku.toLowerCase() === code)
    );

    if (matched) {
      handleAddProduct(matched);
      showToast(`Scanned: ${matched.name}`, 'success');
    } else {
      showToast(`No product with barcode "${barcode}" found`, 'warning');
    }
  };

  // Hold / Park Bill
  const handleHoldCurrentBill = async () => {
    if (billItems.length === 0) {
      showToast('Cannot hold an empty bill', 'error');
      return;
    }

    try {
      await db.heldBills.add({
        heldAt: new Date().toISOString(),
        customerName: selectedCustomer ? selectedCustomer.name : 'Walk-in',
        customerPhone: selectedCustomer?.phone,
        itemsCount: billItems.reduce((acc, it) => acc + it.quantity, 0),
        estimatedTotalPaise: computedInvoice.grandTotalPaise,
        cartData: {
          billItems,
          selectedCustomer,
          billDiscountType,
          billDiscountValue,
          deliveryCharge,
          packagingCharge,
          serviceCharge,
          billNotes,
        },
      });

      // Clear current cart so cashier can serve next customer
      setBillItems([]);
      setSelectedCustomer(null);
      setBillDiscountValue(0);
      setDeliveryCharge(0);
      setPackagingCharge(0);
      await db.drafts.delete('current_draft');
      showToast('Bill parked. Ready for next customer', 'info');
    } catch (err) {
      console.error('Failed to hold bill:', err);
      showToast('Error parking bill', 'error');
    }
  };

  // Resume Parked Bill
  const handleResumeBill = async (cartData: any) => {
    if (!cartData) return;

    // Safety: If active cart currently has items, auto-park it first so cashier never loses current customer's items
    if (billItems.length > 0) {
      try {
        await db.heldBills.add({
          heldAt: new Date().toISOString(),
          customerName: selectedCustomer ? selectedCustomer.name : 'Walk-in',
          customerPhone: selectedCustomer?.phone,
          itemsCount: billItems.reduce((acc, it) => acc + it.quantity, 0),
          estimatedTotalPaise: computedInvoice.grandTotalPaise,
          cartData: {
            billItems,
            selectedCustomer,
            billDiscountType,
            billDiscountValue,
            deliveryCharge,
            packagingCharge,
            serviceCharge,
            billNotes,
          },
        });
        showToast('Active bill was parked before resuming', 'info');
      } catch (e) {
        console.error('Failed to auto-park active bill:', e);
      }
    }

    if (cartData.billItems) setBillItems(cartData.billItems);
    if (cartData.selectedCustomer) setSelectedCustomer(cartData.selectedCustomer);
    if (cartData.billDiscountType) setBillDiscountType(cartData.billDiscountType);
    if (cartData.billDiscountValue) setBillDiscountValue(cartData.billDiscountValue);
    if (cartData.deliveryCharge) setDeliveryCharge(cartData.deliveryCharge);
    if (cartData.packagingCharge) setPackagingCharge(cartData.packagingCharge);
    if (cartData.serviceCharge) setServiceCharge(cartData.serviceCharge);
    if (cartData.billNotes) setBillNotes(cartData.billNotes);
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
    if (isFinalizingInvoice) return;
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

      // Atomic DB commit: save invoice, decrement stock, increment invoice number, update customer stats & khata
      await db.transaction(
        'rw',
        [db.invoices, db.products, db.stockMovements, db.settings, db.customers, db.drafts, db.khataTransactions],
        async () => {
          // Fetch fresh settings in transaction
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
            totalSavingsPaise,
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

          // 4. Update customer purchase stats & Khata (Udhar)
          if (selectedCustomer?.id) {
            const c = await db.customers.get(selectedCustomer.id);
            if (c) {
              const prevDue = c.outstandingBalance || 0;
              const newDue = prevDue + toRupees(balanceDuePaise);

              await db.customers.update(c.id!, {
                totalPurchases: (c.totalPurchases || 0) + toRupees(computedInvoice.grandTotalPaise),
                outstandingBalance: newDue,
                updatedAt: now.toISOString(),
              });

              // If bill has balance due / credit, record in customer Khata ledger
              if (balanceDuePaise > 0) {
                await db.khataTransactions.add({
                  customerId: selectedCustomer.id,
                  customerName: selectedCustomer.name,
                  customerPhone: selectedCustomer.phone,
                  type: 'debit',
                  amountPaise: balanceDuePaise,
                  balanceAfterPaise: toPaise(newDue),
                  invoiceNumber,
                  paymentMethod: 'credit',
                  notes: `Udhar / Unpaid balance from Invoice #${invoiceNumber}`,
                  date: now.toISOString().split('T')[0],
                  createdAt: now.toISOString(),
                });
              }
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
      showToast(`Invoice #${invoiceNumber} finalized successfully!`, 'success');

      // Clear bill state for next transaction
      setBillItems([]);
      setSelectedCustomer(null);
      setBillDiscountValue(0);
      setDeliveryCharge(0);
      setPackagingCharge(0);
      setServiceCharge(0);
      setBillNotes('');

      // Open Success & Print Modal
      setFinalizedInvoice(invoiceToSave!);
    } catch (e: any) {
      console.error('Invoice finalization failed:', e);
      showToast('Error finalizing invoice: ' + e.message, 'error');
    } finally {
      setIsFinalizingInvoice(false);
    }
  };

  const handleStartNewBill = () => {
    setFinalizedInvoice(null);
    searchInputRef.current?.focus();
  };

  return (
    <div className="space-y-4 max-w-7xl mx-auto pb-16 sm:pb-0">
      {/* Top Header & Customer Selector Bar */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-3 sm:p-4 shadow-xs">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {/* Customer button & Mode Selector */}
          <div className="flex flex-wrap items-center gap-2">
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

            {/* Experience Mode Toggle */}
            <div className="flex items-center bg-neutral-100 dark:bg-neutral-800 p-0.5 rounded-lg text-xs font-semibold">
              {(['simple', 'standard', 'advanced'] as ExperienceMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setExperienceMode(mode)}
                  className={`px-2.5 py-1 rounded-md capitalize transition-colors ${
                    experienceMode === mode
                      ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 shadow-xs'
                      : 'text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>

            {onToggleQuickBill && (
              <button
                onClick={onToggleQuickBill}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition-all ${
                  isQuickBill
                    ? 'bg-amber-500 text-white border-amber-600'
                    : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 border-neutral-300 dark:border-neutral-700 hover:bg-neutral-200'
                }`}
                title="Toggle fast Quick Bill mode"
              >
                ⚡ {isQuickBill ? 'Quick ON' : 'Quick'}
              </button>
            )}
          </div>

          {/* Park / Resume, Invoice ID, Date & Interstate Indicator */}
          <div className="flex items-center gap-2 text-xs">
            {/* Hold Bill Button */}
            <Button
              size="sm"
              variant="outline"
              onClick={handleHoldCurrentBill}
              disabled={billItems.length === 0}
              className="gap-1 h-8 text-xs font-semibold"
              title="Park current bill and serve next customer [F6]"
            >
              <PauseCircle className="w-3.5 h-3.5 text-amber-600" />
              <span>Hold (F6)</span>
            </Button>

            {/* Parked Bills Button with Badge */}
            <button
              onClick={() => setIsHeldBillsOpen(true)}
              className={`flex items-center gap-1.5 px-2.5 h-8 rounded-lg border text-xs font-semibold transition-colors ${
                heldBillsCount > 0
                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                  : 'bg-neutral-50 dark:bg-neutral-800 border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300'
              }`}
              title="View parked bills"
            >
              <PlayCircle className="w-3.5 h-3.5" />
              <span>Parked</span>
              {heldBillsCount > 0 && (
                <span className="w-4 h-4 rounded-full bg-amber-600 text-white text-[10px] flex items-center justify-center font-bold">
                  {heldBillsCount}
                </span>
              )}
            </button>

            <span className="font-bold text-neutral-800 dark:text-neutral-200 bg-neutral-100 dark:bg-neutral-800 px-2 py-1.5 rounded">
              #{settings.invoice.prefix}{String(settings.invoice.nextNumber).padStart(settings.invoice.padLength, '0')}
            </span>

            {isInterState ? (
              <Badge variant="warning" size="xs">
                IGST
              </Badge>
            ) : (
              <Badge variant="brand" size="xs">
                CGST+SGST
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

              {/* Barcode Camera Scanner */}
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsBarcodeScannerOpen(true)}
                className="shrink-0 gap-1.5"
                title="Open Camera Barcode Scanner"
              >
                <Camera className="w-3.5 h-3.5 text-neutral-600 dark:text-neutral-300" />
                <span className="hidden sm:inline">Scan</span>
              </Button>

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

            {/* Favorite / Fast Pick Tiles (Kirana / Counter Speed Mode) */}
            {(experienceMode === 'simple' || (!productSearch && favoriteProducts.length > 0)) && (
              <div className="space-y-1.5 pt-1">
                <span className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider block">
                  {experienceMode === 'simple' ? 'Quick Touch Counter Catalog' : '⭐ Favorite Quick Picks'}
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2 max-h-48 overflow-y-auto pr-1">
                  {(experienceMode === 'simple' ? filteredProducts.slice(0, 15) : favoriteProducts).map((p) => (
                    <button
                      key={p.id}
                      onClick={() => handleAddProduct(p)}
                      className="p-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-[#FAF8F5] dark:bg-neutral-850 hover:border-brand-500/50 hover:shadow-xs active:scale-95 transition-all text-left flex flex-col justify-between"
                    >
                      <span className="font-semibold text-xs text-neutral-900 dark:text-neutral-100 line-clamp-1">
                        {p.name}
                      </span>
                      <div className="mt-1 flex items-baseline justify-between text-xs">
                        <span className="font-bold text-brand-700 dark:text-brand-400">
                          ₹{p.sellingPrice}
                        </span>
                        <span className="text-[10px] text-neutral-400">
                          /{p.unit}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Live Search Results Popup / Dropdown */}
            {productSearch.trim().length > 0 && (
              <div className="max-h-56 overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-lg bg-white dark:bg-neutral-900 shadow-sm">
                {filteredProducts.length === 0 ? (
                  <div className="p-4 text-center text-xs text-neutral-400">
                    No products matching "{productSearch}"
                  </div>
                ) : (
                  <>
                    {filteredProducts.slice(0, 40).map((p) => (
                      <button
                        key={p.id}
                        onClick={() => handleAddProduct(p)}
                        className="w-full text-left p-2.5 hover:bg-neutral-50 dark:hover:bg-neutral-800 flex items-center justify-between text-xs transition-colors"
                      >
                        <div>
                          <span className="font-semibold text-neutral-800 dark:text-neutral-200">
                            {p.name}
                          </span>
                          <div className="text-[11px] text-neutral-400 flex items-center gap-2">
                            <span>{p.category}</span>
                            {p.barcode && <span>• {p.barcode}</span>}
                            {p.stockQuantity !== undefined && (
                              <span>• Stock: {p.stockQuantity} {p.unit}</span>
                            )}
                          </div>
                        </div>
                        <div className="text-right">
                          <span className="font-bold text-brand-700 dark:text-brand-400">
                            ₹{p.sellingPrice}
                          </span>
                          <span className="text-[10px] text-neutral-400 block">
                            /{p.unit}
                          </span>
                        </div>
                      </button>
                    ))}
                    {filteredProducts.length > 40 && (
                      <div className="p-2 text-center text-[11px] text-neutral-500 bg-neutral-50 dark:bg-neutral-800">
                        Showing top 40 of {filteredProducts.length} results. Type more characters to narrow search.
                      </div>
                    )}
                  </>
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
                  Scan barcode, search products, or pick from catalog above
                </p>
              </div>
            ) : (
              <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
                {computedInvoice.items.map((item) => {
                  const product = products.find((p) => p.id === item.productId);
                  const mrp = item.mrp || product?.mrp;
                  const hasSavings = mrp && mrp > item.unitPrice;

                  return (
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
                            {experienceMode === 'advanced' && item.hsnSac && (
                              <span className="text-[10px] text-neutral-400 font-medium">
                                HSN: {item.hsnSac}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-3 text-xs text-neutral-500 mt-1">
                            {settings.billing.allowPriceEditing ? (
                              <div className="flex items-center gap-1">
                                <span>Price: ₹</span>
                                <input
                                  type="number"
                                  step="0.01"
                                  className="w-16 h-6 px-1 text-xs border border-neutral-300 dark:border-neutral-700 rounded bg-white dark:bg-neutral-800 font-medium"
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

                            {mrp && mrp > item.unitPrice && (
                              <span className="text-[11px] text-neutral-400 line-through">
                                MRP ₹{mrp}
                              </span>
                            )}

                            {hasSavings && (
                              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                                Save ₹{(mrp - item.unitPrice).toFixed(2)}/unit
                              </span>
                            )}

                            {item.lineDiscountPaise > 0 && (
                              <span className="text-amber-600 dark:text-amber-400 font-medium">
                                Disc: -{formatCurrency(item.lineDiscountPaise)}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Controls: Price-to-Qty, Quantity Stepper & Line Total */}
                        <div className="flex items-center justify-between sm:justify-end gap-2.5">
                          {/* Price-to-Quantity Button */}
                          <button
                            type="button"
                            onClick={() => setPriceToQtyItem(item)}
                            className="p-1.5 text-brand-700 dark:text-brand-400 hover:bg-brand-50 dark:hover:bg-brand-950/40 rounded-lg border border-brand-200 dark:border-brand-900 transition-colors"
                            title="₹ to Quantity Calculator (e.g. ₹50 worth)"
                          >
                            <Calculator className="w-3.5 h-3.5" />
                          </button>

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
                            <span className="font-bold text-xs sm:text-sm text-neutral-900 dark:text-neutral-100">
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
                  );
                })}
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
                <span className="font-semibold">{formatCurrency(computedInvoice.subtotalGrossPaise)}</span>
              </div>

              {computedInvoice.totalDiscountPaise > 0 && (
                <div className="flex justify-between text-amber-600 dark:text-amber-400 font-medium">
                  <span>Total Discounts</span>
                  <span className="font-semibold">-{formatCurrency(computedInvoice.totalDiscountPaise)}</span>
                </div>
              )}

              <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
                <span>Taxable Value</span>
                <span className="font-semibold">{formatCurrency(computedInvoice.taxableTotalPaise)}</span>
              </div>

              {isInterState ? (
                <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
                  <span>IGST</span>
                  <span className="font-semibold">{formatCurrency(computedInvoice.igstTotalPaise)}</span>
                </div>
              ) : (
                <>
                  <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
                    <span>CGST</span>
                    <span className="font-semibold">{formatCurrency(computedInvoice.cgstTotalPaise)}</span>
                  </div>
                  <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
                    <span>SGST</span>
                    <span className="font-semibold">{formatCurrency(computedInvoice.sgstTotalPaise)}</span>
                  </div>
                </>
              )}

              {computedInvoice.additionalChargesPaise > 0 && (
                <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
                  <span>Additional Charges</span>
                  <span className="font-semibold">+{formatCurrency(computedInvoice.additionalChargesPaise)}</span>
                </div>
              )}

              {computedInvoice.roundOffPaise !== 0 && (
                <div className="flex justify-between text-neutral-500">
                  <span>Round Off</span>
                  <span className="font-semibold">
                    {computedInvoice.roundOffPaise > 0 ? '+' : ''}
                    {formatCurrency(computedInvoice.roundOffPaise)}
                  </span>
                </div>
              )}
            </div>

            {/* Prominent Customer Savings Callout */}
            {totalSavingsPaise > 0 && (
              <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-center">
                <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                  🎉 Total Customer Savings: {formatCurrency(totalSavingsPaise)}!
                </span>
              </div>
            )}

            {/* Grand Total Box */}
            <div className="p-3.5 rounded-xl bg-[#162d24] text-white flex items-center justify-between shadow-xs">
              <div>
                <span className="text-[11px] uppercase tracking-wider text-brand-300 font-semibold block">
                  Grand Total
                </span>
                <span className="text-xs text-neutral-300 font-medium">
                  {billItems.length} items
                </span>
              </div>
              <div className="text-2xl font-bold tracking-tight text-white">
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

      {/* Mobile Sticky Bottom Summary Bar */}
      <div className="sm:hidden fixed bottom-14 left-0 right-0 z-30 bg-[#162d24] text-white px-4 py-2.5 shadow-xl border-t border-brand-800 flex items-center justify-between">
        <div>
          <span className="text-[10px] text-brand-300 font-semibold uppercase block">Grand Total</span>
          <div className="text-lg font-bold text-white">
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
          printerSettings={settings.printer}
          onNewBill={handleStartNewBill}
        />
      )}

      {/* Held / Parked Bills Modal */}
      <HeldBillsModal
        isOpen={isHeldBillsOpen}
        onClose={() => setIsHeldBillsOpen(false)}
        onResumeBill={handleResumeBill}
      />

      {/* Camera Barcode Scanner Modal */}
      <BarcodeScannerModal
        isOpen={isBarcodeScannerOpen}
        onClose={() => setIsBarcodeScannerOpen(false)}
        onDetected={handleBarcodeScanned}
      />

      {/* Price to Quantity Calculator Modal */}
      {priceToQtyItem && (
        <PriceToQtyModal
          isOpen={!!priceToQtyItem}
          onClose={() => setPriceToQtyItem(null)}
          productName={priceToQtyItem.name}
          unit={priceToQtyItem.unit}
          unitPriceRupees={priceToQtyItem.unitPrice}
          decimals={settings.billing.quantityDecimals || 3}
          onApplyQuantity={(newQty) => {
            handleUpdateItem(priceToQtyItem.id, { quantity: newQty });
            showToast(`Updated ${priceToQtyItem.name} to ${newQty} ${priceToQtyItem.unit}`, 'info');
          }}
        />
      )}
    </div>
  );
};
