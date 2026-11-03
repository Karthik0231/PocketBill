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
import { ExperienceModeModal } from './ExperienceModeModal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { BottomSheet } from '@/components/ui/BottomSheet';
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
  List,
  Check,
  HelpCircle,
  Star,
  AlertTriangle,
  X,
  Zap,
  Package,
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

const getCategoryEmoji = (category: string) => {
  const cat = (category || '').toLowerCase();
  if (cat.includes('food') || cat.includes('grocery') || cat.includes('grain') || cat.includes('atta') || cat.includes('rice') || cat.includes('dal')) return '🌾';
  if (cat.includes('drink') || cat.includes('beverage') || cat.includes('tea') || cat.includes('coffee') || cat.includes('juice')) return '☕';
  if (cat.includes('snack') || cat.includes('biscuit') || cat.includes('cookie') || cat.includes('chips') || cat.includes('sweet')) return '🍪';
  if (cat.includes('dairy') || cat.includes('milk') || cat.includes('butter') || cat.includes('paneer') || cat.includes('cheese')) return '🥛';
  if (cat.includes('oil') || cat.includes('ghee') || cat.includes('masala') || cat.includes('spice')) return '🧂';
  if (cat.includes('soap') || cat.includes('shampoo') || cat.includes('beauty') || cat.includes('personal') || cat.includes('clean')) return '🧼';
  if (cat.includes('cloth') || cat.includes('apparel') || cat.includes('garment') || cat.includes('wear')) return '👕';
  if (cat.includes('med') || cat.includes('pharma') || cat.includes('health')) return '💊';
  if (cat.includes('hardware') || cat.includes('electric') || cat.includes('tool')) return '🔧';
  return '📦';
};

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
  const [placeOfSupply, setPlaceOfSupply] = useState(settings.tax.sellerState);

  const [billItems, setBillItems] = useState<RawBillItem[]>([]);
  const [productSearch, setProductSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [catalogueLayout, setCatalogueLayout] = useState<'grid' | 'list'>('grid');
  const [quickBillMultiplier, setQuickBillMultiplier] = useState<number>(1);
  const [isMobileCartOpen, setIsMobileCartOpen] = useState(false);

  const [experienceMode, setExperienceMode] = useState<ExperienceMode>(
    settings.billing.experienceMode || 'standard'
  );
  const [isExperienceModalOpen, setIsExperienceModalOpen] = useState(false);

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

  // Auto-focus search in Quick Bill mode
  useEffect(() => {
    if (isQuickBill) {
      searchInputRef.current?.focus();
    }
  }, [isQuickBill]);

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
  const categories = ['all', 'favorites', ...Array.from(new Set(products.map((p) => p.category || 'General')))];

  // Filtered products for browsing & search
  const filteredProducts = products.filter((p) => {
    if (!p.isActive) return false;
    if (selectedCategory === 'favorites' && !p.isFavorite) return false;
    if (selectedCategory !== 'all' && selectedCategory !== 'favorites' && p.category !== selectedCategory) return false;

    const q = productSearch.toLowerCase().trim();
    if (!q) return true;

    return (
      p.name.toLowerCase().includes(q) ||
      (p.sku && p.sku.toLowerCase().includes(q)) ||
      (p.barcode && p.barcode.includes(q))
    );
  });

  // Add Product to bill
  const handleAddProduct = (product: Product, customQty?: number) => {
    const qtyToAdd = customQty !== undefined ? customQty : (isQuickBill ? quickBillMultiplier : 1);

    // Negative stock check
    if (
      settings.billing.trackInventory &&
      !settings.billing.allowNegativeStock &&
      product.trackInventory &&
      product.stockQuantity < qtyToAdd
    ) {
      showToast(`Cannot add "${product.name}". Only ${product.stockQuantity} in stock.`, 'warning');
      return;
    }

    playBeep(settings.ui.soundEffects);

    setBillItems((prev) => {
      const existingIdx = prev.findIndex((it) => it.productId === product.id);
      if (existingIdx >= 0) {
        const copy = [...prev];
        copy[existingIdx].quantity += qtyToAdd;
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
          quantity: qtyToAdd,
          unitPrice: product.sellingPrice,
          mrp: product.mrp || product.sellingPrice,
          pricingType: product.pricingType || 'exclusive',
          discountType: 'percentage',
          discountValue: 0,
          gstRate: product.gstRate,
        },
      ];
    });

    if (isQuickBill) {
      setProductSearch('');
      searchInputRef.current?.focus();
    }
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
        setProductSearch('');
        return;
      }

      if (filteredProducts.length === 1) {
        handleAddProduct(filteredProducts[0]);
        setProductSearch('');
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

      await db.transaction(
        'rw',
        [db.invoices, db.products, db.stockMovements, db.customers, db.khataTransactions, db.settings, db.drafts],
        async () => {
          let candidateNum = nextNum;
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
            isCancelled: false,

            customerId: selectedCustomer?.id,
            customerName: selectedCustomer ? selectedCustomer.name : 'Walk-in Customer',
            customerPhone: selectedCustomer?.phone,
            customerGstin: selectedCustomer?.gstin,
            customerAddress: selectedCustomer?.address,
            placeOfSupply,
            isInterState,

            items: computedInvoice.items,
            subtotalGrossPaise: computedInvoice.subtotalGrossPaise,
            totalLineDiscountsPaise: computedInvoice.totalLineDiscountsPaise,
            billDiscountType,
            billDiscountValue,
            billDiscountPaise: computedInvoice.billDiscountPaise,
            totalDiscountPaise: computedInvoice.totalDiscountPaise,

            taxableTotalPaise: computedInvoice.taxableTotalPaise,
            cgstTotalPaise: computedInvoice.cgstTotalPaise,
            sgstTotalPaise: computedInvoice.sgstTotalPaise,
            igstTotalPaise: computedInvoice.igstTotalPaise,
            taxTotalPaise: computedInvoice.taxTotalPaise,
            taxSummary: computedInvoice.taxSummary,

            deliveryChargePaise: toPaise(deliveryCharge),
            packagingChargePaise: toPaise(packagingCharge),
            serviceChargePaise: toPaise(serviceCharge),
            additionalChargesPaise: computedInvoice.additionalChargesPaise,

            autoRoundOff,
            roundOffPaise: computedInvoice.roundOffPaise,
            grandTotalPaise: computedInvoice.grandTotalPaise,

            payments,
            totalPaidPaise,
            balanceDuePaise,
            changeReturnedPaise,
            paymentStatus,
            notes: billNotes,
          };

          const invoiceId = await db.invoices.add(invoiceToSave);
          invoiceToSave.id = invoiceId;

          // Deduct stock
          if (settings.billing.trackInventory) {
            for (const item of billItems) {
              if (item.productId) {
                const prod = await db.products.get(item.productId);
                if (prod && prod.trackInventory) {
                  const prev = prod.stockQuantity;
                  const updated = prev - item.quantity;
                  await db.products.update(prod.id!, {
                    stockQuantity: updated,
                    updatedAt: now.toISOString(),
                  });

                  await db.stockMovements.add({
                    productId: prod.id!,
                    productName: prod.name,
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

          // Increment nextNumber
          await db.settings.update('current', {
            'invoice.nextNumber': candidateNum + 1,
          });
          nextNum = candidateNum;

          // Update customer stats & Khata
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

          // Clear draft
          await db.drafts.delete('current_draft');
        }
      );

      await updateSettings({
        invoice: {
          ...settings.invoice,
          nextNumber: nextNum + 1,
        },
      });

      playSuccessChime(settings.ui.soundEffects);
      showToast(`Invoice #${invoiceNumber} finalized successfully!`, 'success');

      setBillItems([]);
      setSelectedCustomer(null);
      setBillDiscountValue(0);
      setDeliveryCharge(0);
      setPackagingCharge(0);
      setServiceCharge(0);
      setBillNotes('');

      setFinalizedInvoice(invoiceToSave!);
    } catch (e: any) {
      console.error('Invoice finalization failed:', e);
      showToast('Error finalizing invoice: ' + e.message, 'error');
    } finally {
      setIsFinalizingInvoice(false);
    }
  };

  // Quick 1-click Cash Checkout for Quick Bill Mode
  const handleQuickCashCheckout = async () => {
    if (billItems.length === 0) {
      showToast('Cart is empty', 'error');
      return;
    }
    const cashPayment: PaymentEntry = {
      id: `p-${Date.now()}`,
      method: 'cash',
      amountPaise: computedInvoice.grandTotalPaise,
      date: new Date().toISOString().split('T')[0],
    };
    await handleFinalizeBill([cashPayment], computedInvoice.grandTotalPaise);
  };

  const handleSelectExperienceMode = async (mode: ExperienceMode) => {
    setExperienceMode(mode);
    await updateSettings({
      billing: {
        ...settings.billing,
        experienceMode: mode,
      },
    });
    showToast(`Switched to ${mode.toUpperCase()} billing mode`, 'info');
  };

  return (
    <div className="space-y-4 max-w-7xl mx-auto pb-24 sm:pb-6">
      {/* 1. TOP STATUS & CUSTOMER TOOLBAR */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-3 sm:p-4 shadow-xs">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {/* Customer Selection & Mode Badges */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setIsCustomerModalOpen(true)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-750 text-xs sm:text-sm font-medium transition-colors"
              title="Select or add customer [F4]"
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
                className="text-xs text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 px-1"
                title="Switch back to walk-in customer"
              >
                Clear
              </button>
            )}

            {/* Experience Level Pill with Explainer Trigger */}
            <button
              type="button"
              onClick={() => setIsExperienceModalOpen(true)}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-200 text-neutral-700 dark:text-neutral-300 transition-colors"
              title="Click to understand & switch POS experience level"
            >
              <span className="capitalize">{experienceMode}</span>
              <HelpCircle className="w-3.5 h-3.5 text-neutral-400" />
            </button>

            {/* Quick Bill Mode Toggle */}
            <button
              type="button"
              onClick={onToggleQuickBill}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-bold border transition-all ${
                isQuickBill
                  ? 'bg-amber-500 text-white border-amber-600 shadow-xs'
                  : 'bg-amber-50/50 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-amber-200 dark:border-neutral-700 hover:bg-amber-100/50'
              }`}
              title="Toggle speed billing for high queues"
            >
              <Zap className={`w-3.5 h-3.5 ${isQuickBill ? 'fill-white' : 'text-amber-500'}`} />
              <span>{isQuickBill ? 'Quick Bill: ON' : 'Quick Bill'}</span>
            </button>
          </div>

          {/* Parked Bills, Next Invoice Number & Tax Scheme */}
          <div className="flex items-center gap-2 text-xs">
            <Button
              size="sm"
              variant="outline"
              onClick={handleHoldCurrentBill}
              disabled={billItems.length === 0}
              className="gap-1.5 h-8 text-xs font-semibold"
              title="Park current bill and serve next customer [F6]"
            >
              <PauseCircle className="w-3.5 h-3.5 text-amber-600" />
              <span>Hold (F6)</span>
            </Button>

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

            <span className="font-bold text-neutral-800 dark:text-neutral-200 bg-neutral-100 dark:bg-neutral-800 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700">
              #{settings.invoice.prefix}{String(settings.invoice.nextNumber).padStart(settings.invoice.padLength, '0')}
            </span>

            {isInterState ? (
              <Badge variant="warning" size="xs">IGST</Badge>
            ) : (
              <Badge variant="brand" size="xs">CGST+SGST</Badge>
            )}

            {billItems.length > 0 && (
              <button
                onClick={handleClearBill}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-600 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
                title="Clear current bill"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Quick Bill Notice Banner when active */}
        {isQuickBill && (
          <div className="mt-3 p-2.5 bg-amber-500/10 border border-amber-500/30 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-600 fill-amber-500 shrink-0" />
              <span>
                <strong>Quick Bill Mode Active:</strong> Optimized for speed. Type or scan barcode, press <kbd className="px-1 py-0.5 bg-white dark:bg-neutral-800 border rounded text-[10px]">Enter</kbd> to add. Full GST & stock tracking retained.
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-[11px] text-neutral-500 font-medium">Add Qty:</span>
              {[1, 2, 5, 10].map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setQuickBillMultiplier(q)}
                  className={`px-2 py-0.5 rounded text-[11px] font-bold border transition-colors ${
                    quickBillMultiplier === q
                      ? 'bg-amber-600 text-white border-amber-700'
                      : 'bg-white dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-neutral-300 dark:border-neutral-700'
                  }`}
                >
                  {q}x
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 2. MAIN POS WORKSPACE: CATALOGUE (LEFT) & CART SUMMARY (RIGHT) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* LEFT COLUMN: PRODUCT DISCOVERY & CATALOGUE (7 cols) */}
        <div className="lg:col-span-7 space-y-3.5">
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-3.5 sm:p-4 shadow-xs space-y-3">
            {/* Search, Scan, Custom Item & Grid/List Toggle */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Input
                  ref={searchInputRef}
                  prefixText={<Search className="w-4 h-4 text-neutral-400" /> as any}
                  placeholder={
                    isQuickBill
                      ? '⚡ Type name or scan barcode, press Enter... [F2]'
                      : 'Search by name, SKU or barcode... [F2]'
                  }
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  onKeyDown={handleSearchKeyDown}
                />
                {productSearch && (
                  <button
                    type="button"
                    onClick={() => setProductSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsBarcodeScannerOpen(true)}
                className="shrink-0 gap-1.5"
                title="Camera Barcode Scanner"
              >
                <Camera className="w-3.5 h-3.5 text-neutral-600 dark:text-neutral-300" />
                <span className="hidden sm:inline">Camera</span>
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsCustomItemOpen(true)}
                className="shrink-0"
                title="Add custom item not in catalogue"
              >
                <Plus className="w-3.5 h-3.5 mr-1" />
                <span className="hidden sm:inline">Custom</span>
              </Button>

              {/* Grid / List Layout Toggle */}
              <div className="hidden sm:flex items-center border border-neutral-300 dark:border-neutral-700 rounded-lg p-0.5 bg-neutral-100 dark:bg-neutral-800">
                <button
                  type="button"
                  onClick={() => setCatalogueLayout('grid')}
                  className={`p-1.5 rounded-md ${
                    catalogueLayout === 'grid'
                      ? 'bg-white dark:bg-neutral-900 text-brand-700 dark:text-brand-300 shadow-xs'
                      : 'text-neutral-500'
                  }`}
                  title="Grid view"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setCatalogueLayout('list')}
                  className={`p-1.5 rounded-md ${
                    catalogueLayout === 'list'
                      ? 'bg-white dark:bg-neutral-900 text-brand-700 dark:text-brand-300 shadow-xs'
                      : 'text-neutral-500'
                  }`}
                  title="List view"
                >
                  <List className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Category Filter Chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs no-scrollbar">
              {categories.map((cat) => {
                const isSelected = selectedCategory === cat;
                const isFav = cat === 'favorites';
                const label = isFav ? '⭐ Favourites' : cat === 'all' ? 'All Products' : cat;
                return (
                  <button
                    key={cat}
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3 py-1.5 rounded-lg font-medium transition-colors shrink-0 capitalize ${
                      isSelected
                        ? 'bg-[#162d24] text-white font-semibold shadow-xs'
                        : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200 dark:hover:bg-neutral-700'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {/* Product Catalogue Header Info */}
            <div className="flex items-center justify-between text-[11px] text-neutral-500 pt-1 border-t border-neutral-100 dark:border-neutral-800">
              <span>
                Showing <strong>{filteredProducts.length}</strong> {filteredProducts.length === 1 ? 'product' : 'products'}
                {selectedCategory !== 'all' ? ` in ${selectedCategory}` : ''}
              </span>
              <span className="hidden sm:inline text-neutral-400">
                Tap card to add 1 to bill • Scanner optional
              </span>
            </div>

            {/* PRODUCT CATALOGUE BROWSING CONTAINER */}
            {filteredProducts.length === 0 ? (
              <div className="p-10 text-center rounded-xl bg-neutral-50 dark:bg-neutral-850 border border-dashed border-neutral-200 dark:border-neutral-800">
                <Package className="w-10 h-10 text-neutral-300 dark:text-neutral-600 mx-auto mb-2" />
                <p className="font-semibold text-xs text-neutral-700 dark:text-neutral-300">
                  {productSearch ? `No products matching "${productSearch}"` : 'No products found in this category'}
                </p>
                <p className="text-[11px] text-neutral-500 mt-1 max-w-xs mx-auto">
                  Click "+ Custom" above to bill an item manually, or add products in Products & Stock.
                </p>
              </div>
            ) : catalogueLayout === 'grid' ? (
              /* GRID VIEW */
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 max-h-[520px] overflow-y-auto pr-1">
                {filteredProducts.map((p) => {
                  const cartItem = billItems.find((it) => it.productId === p.id);
                  const isOutOfStock = p.trackInventory && p.stockQuantity <= 0;
                  const isLowStock = p.trackInventory && p.stockQuantity > 0 && p.stockQuantity <= (p.lowStockThreshold || 5);
                  const canAdd = !isOutOfStock || settings.billing.allowNegativeStock;

                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={!canAdd}
                      onClick={() => handleAddProduct(p)}
                      className={`relative p-3 rounded-xl border text-left flex flex-col justify-between transition-all group ${
                        cartItem
                          ? 'border-brand-600 bg-brand-50/50 dark:bg-brand-950/30 ring-1 ring-brand-500'
                          : 'border-neutral-200 dark:border-neutral-800 bg-[#FAF8F5] dark:bg-neutral-850 hover:border-brand-400 dark:hover:border-brand-600 hover:shadow-xs'
                      } ${!canAdd ? 'opacity-50 cursor-not-allowed' : 'active:scale-95'}`}
                    >
                      {/* Cart Quantity Badge if in cart */}
                      {cartItem && (
                        <span className="absolute -top-1.5 -right-1.5 bg-brand-700 text-white font-bold text-[10px] w-5 h-5 rounded-full flex items-center justify-center shadow-xs">
                          {cartItem.quantity}
                        </span>
                      )}

                      <div>
                        {/* Avatar & Category */}
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="w-7 h-7 rounded-lg bg-white dark:bg-neutral-800 border border-neutral-200/80 dark:border-neutral-700 flex items-center justify-center text-sm shadow-2xs">
                            {getCategoryEmoji(p.category)}
                          </span>
                          {/* Stock status indicator */}
                          {p.trackInventory ? (
                            isOutOfStock ? (
                              <span className="text-[10px] font-semibold text-rose-600 dark:text-rose-400">Out</span>
                            ) : isLowStock ? (
                              <span className="text-[10px] font-medium text-amber-600 dark:text-amber-400">{p.stockQuantity}{p.unit}</span>
                            ) : (
                              <span className="w-2 h-2 rounded-full bg-emerald-500" title={`In stock: ${p.stockQuantity}`} />
                            )
                          ) : null}
                        </div>

                        {/* Name */}
                        <span className="font-semibold text-xs text-neutral-900 dark:text-neutral-100 line-clamp-2 leading-tight">
                          {p.name}
                        </span>
                      </div>

                      {/* Pricing */}
                      <div className="mt-2.5 pt-1.5 border-t border-neutral-200/60 dark:border-neutral-800 flex items-baseline justify-between">
                        <span className="font-bold text-xs text-brand-800 dark:text-brand-300 tabular-nums">
                          ₹{p.sellingPrice.toFixed(2)}
                        </span>
                        <span className="text-[10px] text-neutral-400">
                          /{p.unit}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              /* LIST VIEW */
              <div className="divide-y divide-neutral-100 dark:divide-neutral-800 max-h-[520px] overflow-y-auto rounded-lg border border-neutral-200 dark:border-neutral-800">
                {filteredProducts.map((p) => {
                  const cartItem = billItems.find((it) => it.productId === p.id);
                  const isOutOfStock = p.trackInventory && p.stockQuantity <= 0;
                  const canAdd = !isOutOfStock || settings.billing.allowNegativeStock;

                  return (
                    <div
                      key={p.id}
                      className={`p-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-800/60 transition-colors ${
                        cartItem ? 'bg-brand-50/40 dark:bg-brand-950/20' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-8 rounded-lg bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center text-base shrink-0">
                          {getCategoryEmoji(p.category)}
                        </span>
                        <div className="truncate">
                          <span className="font-semibold text-xs text-neutral-900 dark:text-neutral-100 block truncate">
                            {p.name}
                          </span>
                          <span className="text-[11px] text-neutral-400 flex items-center gap-2">
                            <span>{p.category}</span>
                            {p.trackInventory && (
                              <span>• Stock: {p.stockQuantity} {p.unit}</span>
                            )}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right">
                          <span className="font-bold text-xs text-brand-800 dark:text-brand-300 block tabular-nums">
                            ₹{p.sellingPrice.toFixed(2)}
                          </span>
                          <span className="text-[10px] text-neutral-400 block">
                            /{p.unit}
                          </span>
                        </div>

                        <Button
                          size="xs"
                          variant={cartItem ? 'primary' : 'outline'}
                          disabled={!canAdd}
                          onClick={() => handleAddProduct(p)}
                          className="h-7 px-2.5"
                        >
                          {cartItem ? `+${cartItem.quantity}` : 'Add'}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: ACTIVE CART & BILL SUMMARY (5 cols desktop) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 shadow-xs space-y-3.5 sticky top-16">
            {/* Header with Clear Action */}
            <div className="flex items-center justify-between pb-2.5 border-b border-neutral-100 dark:border-neutral-800">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-brand-700 dark:text-brand-400" />
                <h3 className="font-bold text-sm text-neutral-900 dark:text-neutral-100">
                  Current Bill ({billItems.length})
                </h3>
              </div>
              <span className="text-xs text-neutral-500 font-medium">
                Total Units: <strong>{billItems.reduce((acc, it) => acc + it.quantity, 0)}</strong>
              </span>
            </div>

            {/* CART ITEMS SCROLLABLE LIST */}
            <div className="max-h-[300px] overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800 -mx-1 px-1">
              {billItems.length === 0 ? (
                <div className="py-12 text-center text-neutral-400">
                  <ShoppingBag className="w-9 h-9 mx-auto mb-2 opacity-40" />
                  <p className="font-semibold text-xs text-neutral-600 dark:text-neutral-300">
                    Your cart is currently empty
                  </p>
                  <p className="text-[11px] text-neutral-400 mt-1 max-w-[200px] mx-auto">
                    Tap items on the left or scan barcode to begin billing.
                  </p>
                </div>
              ) : (
                computedInvoice.items.map((item) => {
                  const product = products.find((p) => p.id === item.productId);
                  const mrp = item.mrp || product?.mrp;

                  return (
                    <div key={item.id} className="py-2.5 first:pt-1 last:pb-1">
                      <div className="flex items-start justify-between gap-2">
                        {/* Name & price */}
                        <div className="flex-1 min-w-0">
                          <span className="font-semibold text-xs text-neutral-900 dark:text-neutral-100 block truncate">
                            {item.name}
                          </span>

                          <div className="flex items-center gap-2 text-[11px] text-neutral-500 mt-0.5">
                            {settings.billing.allowPriceEditing ? (
                              <div className="flex items-center gap-0.5">
                                <span>₹</span>
                                <input
                                  type="number"
                                  step="0.01"
                                  className="w-14 h-5 px-1 text-xs border border-neutral-300 dark:border-neutral-700 rounded bg-white dark:bg-neutral-800"
                                  value={item.unitPrice}
                                  onChange={(e) =>
                                    handleUpdateItem(item.id, {
                                      unitPrice: parseFloat(e.target.value) || 0,
                                    })
                                  }
                                />
                              </div>
                            ) : (
                              <span>₹{item.unitPrice.toFixed(2)}/{item.unit}</span>
                            )}

                            {mrp && mrp > item.unitPrice && (
                              <span className="line-through text-neutral-400 text-[10px]">
                                MRP ₹{mrp}
                              </span>
                            )}

                            <span className="text-[10px] px-1 bg-neutral-100 dark:bg-neutral-800 rounded">
                              {item.gstRate}% GST
                            </span>
                          </div>
                        </div>

                        {/* Stepper & Line Total */}
                        <div className="flex items-center gap-2 shrink-0">
                          {/* Stepper with 44px min touch target */}
                          <div className="flex items-center border border-neutral-300 dark:border-neutral-700 rounded-lg overflow-hidden bg-neutral-50 dark:bg-neutral-800">
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateItem(item.id, {
                                  quantity: Math.max(1, item.quantity - 1),
                                })
                              }
                              className="w-8 h-8 flex items-center justify-center text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700 active:scale-95"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>

                            <input
                              type="number"
                              step="any"
                              min="0.01"
                              className="w-10 h-8 text-center text-xs font-bold bg-transparent text-neutral-900 dark:text-neutral-100 focus:outline-none"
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
                              className="w-8 h-8 flex items-center justify-center text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700 active:scale-95"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="text-right min-w-[55px]">
                            <span className="font-bold text-xs text-neutral-900 dark:text-neutral-100 tabular-nums block">
                              {formatCurrency(item.lineTotalPaise)}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleRemoveItem(item.id)}
                            className="p-1 text-neutral-400 hover:text-rose-600 rounded"
                            title="Remove"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* BILL ADJUSTMENTS (Discounts & Charges) */}
            {experienceMode !== 'simple' && !isQuickBill && (
              <div className="space-y-2 pt-2 border-t border-neutral-100 dark:border-neutral-800 text-xs">
                {/* Overall Discount */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-neutral-600 dark:text-neutral-400 flex items-center gap-1">
                    <Percent className="w-3.5 h-3.5" />
                    Overall Discount
                  </span>
                  <div className="flex items-center gap-1 w-28">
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

                {experienceMode === 'advanced' && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-neutral-600 dark:text-neutral-400 flex items-center gap-1">
                      <Truck className="w-3.5 h-3.5" />
                      Delivery / Freight
                    </span>
                    <input
                      type="number"
                      min="0"
                      placeholder="₹0"
                      className="w-20 h-7 px-2 text-xs border border-neutral-300 dark:border-neutral-700 rounded bg-white dark:bg-neutral-800 text-right"
                      value={deliveryCharge || ''}
                      onChange={(e) => setDeliveryCharge(parseFloat(e.target.value) || 0)}
                    />
                  </div>
                )}
              </div>
            )}

            {/* TOTALS BREAKDOWN */}
            <div className="space-y-1.5 pt-2 border-t border-neutral-100 dark:border-neutral-800 text-xs">
              <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
                <span>Taxable Amount</span>
                <span className="font-semibold tabular-nums">{formatCurrency(computedInvoice.taxableTotalPaise)}</span>
              </div>

              {computedInvoice.taxTotalPaise > 0 && (
                isInterState ? (
                  <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
                    <span>IGST</span>
                    <span className="font-semibold tabular-nums">{formatCurrency(computedInvoice.igstTotalPaise)}</span>
                  </div>
                ) : (
                  <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
                    <span>CGST + SGST</span>
                    <span className="font-semibold tabular-nums">{formatCurrency(computedInvoice.cgstTotalPaise + computedInvoice.sgstTotalPaise)}</span>
                  </div>
                )
              )}

              {computedInvoice.roundOffPaise !== 0 && (
                <div className="flex justify-between text-neutral-500">
                  <span>Round Off</span>
                  <span className="font-semibold tabular-nums">
                    {computedInvoice.roundOffPaise > 0 ? '+' : ''}
                    {formatCurrency(computedInvoice.roundOffPaise)}
                  </span>
                </div>
              )}
            </div>

            {/* GRAND TOTAL BOX */}
            <div className="p-3.5 rounded-xl bg-[#162d24] text-white flex items-center justify-between shadow-xs">
              <div>
                <span className="text-[10px] uppercase tracking-wider text-brand-300 font-semibold block">
                  Grand Total
                </span>
                <span className="text-xs text-neutral-300 font-medium">
                  {billItems.length} items
                </span>
              </div>
              <div className="text-2xl font-bold tracking-tight text-white tabular-nums">
                {formatCurrency(computedInvoice.grandTotalPaise)}
              </div>
            </div>

            {/* CHECKOUT ACTION BUTTONS */}
            <div className="space-y-2 pt-1">
              {isQuickBill ? (
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    variant="primary"
                    size="lg"
                    onClick={handleQuickCashCheckout}
                    disabled={billItems.length === 0}
                    className="w-full text-xs sm:text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white"
                  >
                    Exact Cash [Pay]
                  </Button>
                  <Button
                    variant="primary"
                    size="lg"
                    onClick={() => setIsPaymentModalOpen(true)}
                    disabled={billItems.length === 0}
                    className="w-full text-xs sm:text-sm font-bold bg-gold-500 hover:bg-gold-600 text-neutral-950 border-gold-600"
                  >
                    Split / UPI [F8]
                  </Button>
                </div>
              ) : (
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
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 3. MOBILE FLOATING CART ACTION BAR (<1024px) */}
      <div className="lg:hidden fixed bottom-14 left-0 right-0 z-30 bg-[#162d24] text-white px-4 py-2.5 shadow-xl border-t border-brand-800 flex items-center justify-between">
        <div>
          <span className="text-[10px] text-brand-300 font-semibold uppercase block">
            {billItems.length} {billItems.length === 1 ? 'item' : 'items'}
          </span>
          <div className="text-lg font-bold text-white tabular-nums">
            {formatCurrency(computedInvoice.grandTotalPaise)}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsMobileCartOpen(true)}
            className="px-3 py-2 bg-neutral-800 hover:bg-neutral-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 border border-neutral-700"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Review Cart</span>
          </button>

          <button
            type="button"
            onClick={() => setIsPaymentModalOpen(true)}
            disabled={billItems.length === 0}
            className="px-4 py-2 bg-gold-400 hover:bg-gold-500 text-neutral-950 rounded-lg font-bold text-xs flex items-center gap-1.5 shadow-sm disabled:opacity-50"
          >
            <CreditCard className="w-4 h-4" />
            <span>Pay Now</span>
          </button>
        </div>
      </div>

      {/* MOBILE CART BOTTOM SHEET DRAWER */}
      <BottomSheet
        isOpen={isMobileCartOpen}
        onClose={() => setIsMobileCartOpen(false)}
        title={`Review Cart (${billItems.length} items)`}
      >
        <div className="space-y-4">
          <div className="divide-y divide-neutral-100 dark:divide-neutral-800 max-h-[350px] overflow-y-auto">
            {billItems.length === 0 ? (
              <p className="text-center py-6 text-xs text-neutral-400">Cart is empty</p>
            ) : (
              computedInvoice.items.map((it) => (
                <div key={it.id} className="py-2.5 flex items-center justify-between">
                  <div>
                    <span className="font-semibold text-xs text-neutral-900 dark:text-neutral-100 block">
                      {it.name}
                    </span>
                    <span className="text-[11px] text-neutral-500">
                      ₹{it.unitPrice.toFixed(2)} x {it.quantity} {it.unit}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="font-bold text-xs tabular-nums">
                      {formatCurrency(it.lineTotalPaise)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(it.id)}
                      className="p-1 text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="p-3 bg-neutral-50 dark:bg-neutral-850 rounded-xl space-y-2 text-xs">
            <div className="flex justify-between">
              <span>Grand Total</span>
              <span className="font-bold text-sm text-brand-700 dark:text-brand-300">
                {formatCurrency(computedInvoice.grandTotalPaise)}
              </span>
            </div>
          </div>

          <Button
            variant="primary"
            size="lg"
            fullWidth
            onClick={() => {
              setIsMobileCartOpen(false);
              setIsPaymentModalOpen(true);
            }}
            disabled={billItems.length === 0}
            className="bg-gold-500 hover:bg-gold-600 text-neutral-950 font-bold"
          >
            Proceed to Payment
          </Button>
        </div>
      </BottomSheet>

      {/* 4. MODALS */}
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

      <CustomItemModal
        isOpen={isCustomItemOpen}
        onClose={() => setIsCustomItemOpen(false)}
        onAddCustomItem={handleAddCustomItem}
      />

      <PaymentModal
        isOpen={isPaymentModalOpen}
        onClose={() => setIsPaymentModalOpen(false)}
        grandTotalPaise={computedInvoice.grandTotalPaise}
        defaultPaymentMethod={settings.billing.defaultPaymentMethod}
        onFinalizeBill={handleFinalizeBill}
      />

      {finalizedInvoice && (
        <InvoiceSuccessModal
          isOpen={!!finalizedInvoice}
          onClose={() => setFinalizedInvoice(null)}
          invoice={finalizedInvoice}
          business={settings.business}
          invoiceSettings={settings.invoice}
          printerSettings={settings.printer}
          onNewBill={() => {
            setFinalizedInvoice(null);
            searchInputRef.current?.focus();
          }}
        />
      )}

      <HeldBillsModal
        isOpen={isHeldBillsOpen}
        onClose={() => setIsHeldBillsOpen(false)}
        onResumeBill={handleResumeBill}
      />

      <BarcodeScannerModal
        isOpen={isBarcodeScannerOpen}
        onClose={() => setIsBarcodeScannerOpen(false)}
        onDetected={handleBarcodeScanned}
      />

      {priceToQtyItem && (
        <PriceToQtyModal
          isOpen={!!priceToQtyItem}
          onClose={() => setPriceToQtyItem(null)}
          productName={priceToQtyItem.name}
          unitPriceRupees={priceToQtyItem.unitPrice}
          unit={priceToQtyItem.unit}
          onApplyQuantity={(qty: number) => {
            handleUpdateItem(priceToQtyItem.id, { quantity: qty });
            setPriceToQtyItem(null);
          }}
        />
      )}

      <ExperienceModeModal
        isOpen={isExperienceModalOpen}
        onClose={() => setIsExperienceModalOpen(false)}
        currentMode={experienceMode}
        onSelectMode={handleSelectExperienceMode}
      />
    </div>
  );
};
