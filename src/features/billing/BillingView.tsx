import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/database/db';
import { Customer, ExperienceMode, Invoice, PaymentEntry, Product, TaxRate } from '@/types/models';
import { formatCurrency, toPaise, toRupees, formatPaiseToRupeeString, parseRupeesToPaise } from '@/lib/calculations/money';
import { calculateInvoice } from '@/lib/calculations/invoice-calculator';
import { determineIsInterState } from '@/lib/calculations/gst';
import { useSettings } from '@/context/SettingsContext';
import { useDomain } from '@/context/DomainContext';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { useToast } from '@/context/ToastContext';
import { playSuccessChime, playBeep } from '@/lib/utils/sound';
import { matchesTransliterated } from '@/lib/utils/transliteration';
import { CustomerSelectModal } from './CustomerSelectModal';
import { CustomItemModal } from './CustomItemModal';
import { PaymentModal } from './PaymentModal';
import { InvoiceSuccessModal } from './InvoiceSuccessModal';
import { HeldBillsModal } from './HeldBillsModal';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { PriceToQtyModal } from './PriceToQtyModal';
import { ExperienceModeModal } from './ExperienceModeModal';
const DomainToolsModal = React.lazy(() =>
  import('./DomainToolsModal').then((m) => ({ default: m.DomainToolsModal }))
);
const QuotationsModal = React.lazy(() =>
  import('./QuotationsModal').then((m) => ({ default: m.QuotationsModal }))
);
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
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  CheckCircle2,
  XCircle,
  Mic,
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
  unitPricePaise?: number;
  mrp?: number;
  mrpPaise?: number;
  pricingType: 'exclusive' | 'inclusive';
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  gstRate: TaxRate;
  description?: string;
  isLooseUnit?: boolean;
  packSize?: number;
}

const getCategoryGlyph = (category: string) => {
  const cat = (category || '').toLowerCase();
  if (cat.includes('coffee') || cat.includes('tea') || cat.includes('beverage') || cat.includes('drink')) {
    return { bg: 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300', label: 'BV' };
  }
  if (cat.includes('spice') || cat.includes('masala') || cat.includes('chilli') || cat.includes('turmeric')) {
    return { bg: 'bg-rose-100 text-rose-900 dark:bg-rose-950/60 dark:text-rose-300', label: 'SP' };
  }
  if (cat.includes('dairy') || cat.includes('milk') || cat.includes('ghee') || cat.includes('butter')) {
    return { bg: 'bg-blue-100 text-blue-900 dark:bg-blue-950/60 dark:text-blue-300', label: 'DY' };
  }
  if (cat.includes('snack') || cat.includes('namkeen') || cat.includes('biscuit') || cat.includes('sweet') || cat.includes('chocolate')) {
    return { bg: 'bg-orange-100 text-orange-900 dark:bg-orange-950/60 dark:text-orange-300', label: 'SN' };
  }
  if (cat.includes('dry fruit') || cat.includes('almond') || cat.includes('cashew') || cat.includes('nut')) {
    return { bg: 'bg-amber-100 text-amber-950 dark:bg-amber-950/60 dark:text-amber-200', label: 'DF' };
  }
  if (cat.includes('personal') || cat.includes('soap') || cat.includes('shampoo')) {
    return { bg: 'bg-purple-100 text-purple-900 dark:bg-purple-950/60 dark:text-purple-300', label: 'PC' };
  }
  if (cat.includes('household') || cat.includes('clean') || cat.includes('detergent')) {
    return { bg: 'bg-teal-100 text-teal-900 dark:bg-teal-950/60 dark:text-teal-300', label: 'HC' };
  }
  return { bg: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300', label: 'GR' };
};

export const BillingView: React.FC<BillingViewProps> = ({
  isQuickBill,
  onToggleQuickBill,
  onItemCountChange,
}) => {
  const { settings, updateSettings } = useSettings();
  const { t, activePack } = useDomain();
  const { t: tLang } = useTranslation();
  const { showToast } = useToast();

  const products = useLiveQuery(() => db.products.limit(2000).toArray(), []) || [];
  const customers = useLiveQuery(() => db.customers.limit(2000).toArray(), []) || [];
  const heldBillsCount = useLiveQuery(() => db.heldBills.count(), []) || 0;

  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [placeOfSupply, setPlaceOfSupply] = useState(settings.tax.sellerState);

  const [billItems, setBillItems] = useState<RawBillItem[]>([]);
  const [selectedCartItemId, setSelectedCartItemId] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<RawBillItem[][]>([]);
  const [lastRemovedItem, setLastRemovedItem] = useState<{ item: RawBillItem; index: number } | null>(null);
  const swipeTouchStartXRef = useRef<number | null>(null);
  const [productSearch, setProductSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'in_stock' | 'low_stock'>('all');
  const [sortOption, setSortOption] = useState<'popular' | 'name_asc' | 'price_asc' | 'price_desc' | 'stock_desc'>('popular');
  const [catalogueLayout, setCatalogueLayout] = useState<'grid' | 'list'>('grid');
  const [quickBillMultiplier, setQuickBillMultiplier] = useState<number>(1);
  const [isMobileCartOpen, setIsMobileCartOpen] = useState(false);

  // Pagination for large catalogues
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState<number>(24);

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
  const [isDomainToolsOpen, setIsDomainToolsOpen] = useState(false);
  const [isQuotationsOpen, setIsQuotationsOpen] = useState(false);
  const [isListeningVoice, setIsListeningVoice] = useState(false);
  const [loyaltyPointsRedeemed, setLoyaltyPointsRedeemed] = useState(0);

  const handleVoiceSearch = () => {
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast('Voice search is not supported in this browser. Type or scan barcode instead.', 'info');
      return;
    }
    try {
      const rec = new SpeechRec();
      rec.lang = settings.billing.voiceLanguage || 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      setIsListeningVoice(true);
      rec.onresult = (evt: any) => {
        const transcript = evt.results?.[0]?.[0]?.transcript || '';
        if (transcript) {
          setProductSearch(transcript.trim());
          setCurrentPage(1);
        }
        setIsListeningVoice(false);
      };
      rec.onerror = () => {
        setIsListeningVoice(false);
        showToast('Could not capture voice input. Try again or type.', 'warning');
      };
      rec.onend = () => setIsListeningVoice(false);
      rec.start();
    } catch {
      setIsListeningVoice(false);
      showToast('Voice search unavailable on this device.', 'info');
    }
  };

  const [isFinalizingInvoice, setIsFinalizingInvoice] = useState(false);
  const [finalizedInvoice, setFinalizedInvoice] = useState<Invoice | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const categoryScrollRef = useRef<HTMLDivElement>(null);

  // Sync place of supply with customer's state if set
  useEffect(() => {
    if (selectedCustomer?.state) {
      setPlaceOfSupply(selectedCustomer.state);
    } else {
      setPlaceOfSupply(settings.tax.sellerState);
    }
  }, [selectedCustomer, settings.tax.sellerState]);

  // Sync item count with parent (for badges)
  useEffect(() => {
    const totalCount = billItems.reduce((acc, it) => acc + it.quantity, 0);
    if (onItemCountChange) onItemCountChange(totalCount);
  }, [billItems, onItemCountChange]);

  // Auto-save active bill draft in IndexedDB
  useEffect(() => {
    const timer = setTimeout(async () => {
      try {
        if (billItems.length > 0 || selectedCustomer) {
          await db.drafts.put({
            id: 'current_draft',
            savedAt: new Date().toISOString(),
            data: {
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
        }
      } catch (e) {
        console.error('Failed to auto-save bill draft:', e);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [
    billItems,
    selectedCustomer,
    billDiscountType,
    billDiscountValue,
    deliveryCharge,
    packagingCharge,
    serviceCharge,
    billNotes,
  ]);

  // Restore draft on mount & listen for external draft updates (Duplicate Bill, New Bill, Bill Customer)
  useEffect(() => {
    const loadDraft = async () => {
      try {
        const draft = await db.drafts.get('current_draft');
        if (draft && draft.data) {
          setBillItems(draft.data.billItems || []);
          setSelectedCustomer(draft.data.selectedCustomer ?? null);
          setBillDiscountType(draft.data.billDiscountType ?? 'percentage');
          setBillDiscountValue(draft.data.billDiscountValue ?? 0);
          setDeliveryCharge(draft.data.deliveryCharge ?? 0);
          setPackagingCharge(draft.data.packagingCharge ?? 0);
          setServiceCharge(draft.data.serviceCharge ?? 0);
          setBillNotes(draft.data.billNotes ?? '');
        } else {
          setBillItems([]);
          setSelectedCustomer(null);
          setBillDiscountType('percentage');
          setBillDiscountValue(0);
          setDeliveryCharge(0);
          setPackagingCharge(0);
          setServiceCharge(0);
          setBillNotes('');
        }
      } catch (e) {
        console.error('Failed to restore draft:', e);
      }
    };
    loadDraft();

    const onDraftUpdated = () => {
      loadDraft();
    };
    window.addEventListener('pocketbill:draft-updated', onDraftUpdated);
    return () => window.removeEventListener('pocketbill:draft-updated', onDraftUpdated);
  }, []);

  // Keyboard shortcut listeners (F2, F4, F6, F8, Ctrl+Enter)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        isPaymentModalOpen ||
        isCustomerModalOpen ||
        isCustomItemOpen ||
        isHeldBillsOpen ||
        isBarcodeScannerOpen
      ) {
        return;
      }

      if (e.key === 'F2') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'F4') {
        e.preventDefault();
        setIsCustomerModalOpen(true);
      } else if (e.key === 'F6' || (e.ctrlKey && e.key.toLowerCase() === 'h')) {
        e.preventDefault();
        handleHoldCurrentBill();
      } else if (e.key === 'F8' || (e.ctrlKey && e.key.toLowerCase() === 'p')) {
        e.preventDefault();
        if (billItems.length > 0) setIsPaymentModalOpen(true);
      } else if (e.ctrlKey && e.key === 'Enter') {
        e.preventDefault();
        if (billItems.length > 0) setIsPaymentModalOpen(true);
      } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'z' || e.code === 'KeyZ')) {
        const targetTag = (e.target as HTMLElement)?.tagName;
        if (!['INPUT', 'TEXTAREA'].includes(targetTag)) {
          e.preventDefault();
          handleUndoAction();
        }
      } else if (!['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName) && billItems.length > 0) {
        const activeIdx = selectedCartItemId
          ? billItems.findIndex((it) => it.id === selectedCartItemId)
          : billItems.length - 1;
        const targetItem = billItems[activeIdx >= 0 ? activeIdx : billItems.length - 1];

        if (e.key === 'ArrowUp') {
          e.preventDefault();
          const prevIdx = Math.max(0, (activeIdx >= 0 ? activeIdx : billItems.length - 1) - 1);
          setSelectedCartItemId(billItems[prevIdx].id);
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          const nextIdx = Math.min(billItems.length - 1, (activeIdx >= 0 ? activeIdx : -1) + 1);
          setSelectedCartItemId(billItems[nextIdx].id);
        } else if (e.key === '+' || e.key === '=') {
          e.preventDefault();
          handleUpdateItem(targetItem.id, { quantity: targetItem.quantity + 1 });
        } else if (e.key === '-') {
          e.preventDefault();
          handleUpdateItem(targetItem.id, { quantity: Math.max(1, targetItem.quantity - 1) });
        } else if (e.key === 'Delete') {
          e.preventDefault();
          handleRemoveItem(targetItem.id);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    billItems,
    selectedCartItemId,
    isPaymentModalOpen,
    isCustomerModalOpen,
    isCustomItemOpen,
    isHeldBillsOpen,
    isBarcodeScannerOpen,
  ]);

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

  // Calculate customer savings vs MRP using integer paise
  const totalSavingsPaise = computedInvoice.items.reduce((acc, it) => {
    const p = products.find((prod) => prod.id === it.productId);
    const mrpPaise = p?.mrpPaise !== undefined ? p.mrpPaise : toPaise(it.mrp ?? p?.mrp ?? 0);
    const unitPaise = it.unitPricePaise !== undefined ? it.unitPricePaise : toPaise(it.unitPrice || 0);
    if (mrpPaise > unitPaise) {
      return acc + Math.round((mrpPaise - unitPaise) * it.quantity);
    }
    return acc;
  }, 0);

  // Unique categories
  const categories = useMemo(() => {
    return ['all', 'favorites', ...Array.from(new Set(products.map((p) => p.category || 'General')))];
  }, [products]);

  // Scroll category bar smoothly
  const handleScrollCategories = (direction: 'left' | 'right') => {
    if (categoryScrollRef.current) {
      const offset = direction === 'left' ? -180 : 180;
      categoryScrollRef.current.scrollBy({ left: offset, behavior: 'smooth' });
    }
  };

  // Filtered & Sorted products for browsing
  const filteredProducts = useMemo(() => {
    let result = products.filter((p) => {
      if (!p.isActive) return false;
      if (selectedCategory === 'favorites' && !p.isFavorite) return false;
      if (selectedCategory !== 'all' && selectedCategory !== 'favorites' && p.category !== selectedCategory) {
        return false;
      }

      // Stock filter
      if (stockFilter === 'in_stock') {
        if (p.trackInventory && p.stockQuantity <= 0) return false;
      } else if (stockFilter === 'low_stock') {
        if (!p.trackInventory || p.stockQuantity <= 0 || p.stockQuantity > (p.lowStockThreshold || 5)) {
          return false;
        }
      }

      // Search query (handles multiplier syntax like 5*sugar)
      let q = productSearch.toLowerCase().trim();
      const multMatch = q.match(/^(\d+(?:\.\d+)?)\s*[*xX]\s*(.+)$/);
      if (multMatch) {
        q = multMatch[2].trim();
      }
      if (!q) return true;

      return (
        matchesTransliterated(p.name, q) ||
        (p.sku && p.sku.toLowerCase().includes(q)) ||
        (p.barcode && p.barcode.includes(q))
      );
    });

    // Sorting
    return result.sort((a, b) => {
      if (sortOption === 'popular') {
        if (a.isFavorite && !b.isFavorite) return -1;
        if (!a.isFavorite && b.isFavorite) return 1;
        return a.name.localeCompare(b.name);
      }
      if (sortOption === 'name_asc') return a.name.localeCompare(b.name);
      if (sortOption === 'price_asc') return a.sellingPrice - b.sellingPrice;
      if (sortOption === 'price_desc') return b.sellingPrice - a.sellingPrice;
      if (sortOption === 'stock_desc') return (b.stockQuantity || 0) - (a.stockQuantity || 0);
      return 0;
    });
  }, [products, selectedCategory, stockFilter, sortOption, productSearch]);

  // Paginated products
  const totalDisplayProducts = filteredProducts.length;
  const paginatedProducts = useMemo(() => {
    if (itemsPerPage === 0) return filteredProducts;
    const start = (currentPage - 1) * itemsPerPage;
    return filteredProducts.slice(start, start + itemsPerPage);
  }, [filteredProducts, currentPage, itemsPerPage]);

  const totalPages = itemsPerPage > 0 ? Math.max(1, Math.ceil(totalDisplayProducts / itemsPerPage)) : 1;

  const pushUndoSnapshot = (snapshot: RawBillItem[]) => {
    setUndoStack((prev) => [...prev.slice(-9), snapshot]);
  };

  // Add Product to bill
  const handleAddProduct = (product: Product, customQty?: number) => {
    const qtyToAdd = customQty !== undefined ? customQty : quickBillMultiplier;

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
    pushUndoSnapshot(billItems);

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
          unitPrice: toRupees(product.sellingPricePaise !== undefined ? product.sellingPricePaise : toPaise(product.sellingPrice || 0)),
          unitPricePaise: product.sellingPricePaise !== undefined ? product.sellingPricePaise : toPaise(product.sellingPrice || 0),
          mrp: product.mrpPaise !== undefined ? toRupees(product.mrpPaise) : (product.mrp || product.sellingPrice),
          mrpPaise: product.mrpPaise !== undefined ? product.mrpPaise : (product.mrp ? toPaise(product.mrp) : (product.sellingPricePaise !== undefined ? product.sellingPricePaise : toPaise(product.sellingPrice || 0))),
          pricingType: product.pricingType || 'exclusive',
          discountType: 'percentage',
          discountValue: 0,
          gstRate: product.gstRate,
        },
      ];
    });

    if (quickBillMultiplier !== 1) {
      setQuickBillMultiplier(1);
    }
    if (isQuickBill) {
      setProductSearch('');
      searchInputRef.current?.focus();
    }
  };

  const addProductRef = useRef(handleAddProduct);
  addProductRef.current = handleAddProduct;

  useEffect(() => {
    try {
      const pending = sessionStorage.getItem('pb_pending_product');
      if (pending) {
        sessionStorage.removeItem('pb_pending_product');
        const product = JSON.parse(pending) as Product;
        addProductRef.current(product);
      }
    } catch {}

    const onAddProductEvent = (e: Event) => {
      const custom = e as CustomEvent<Product>;
      if (custom.detail) {
        try { sessionStorage.removeItem('pb_pending_product'); } catch {}
        addProductRef.current(custom.detail);
      }
    };
    window.addEventListener('pocketbill:add-product', onAddProductEvent);
    return () => window.removeEventListener('pocketbill:add-product', onAddProductEvent);
  }, []);

  // Add custom manual item
  const handleAddCustomItem = (itemData: {
    name: string;
    unitPrice: number;
    unitPricePaise?: number;
    quantity: number;
    unit: string;
    gstRate: TaxRate;
    hsnSac?: string;
  }) => {
    playBeep(settings.ui.soundEffects);
    const pricePaise = itemData.unitPricePaise !== undefined ? itemData.unitPricePaise : toPaise(itemData.unitPrice);
    const priceRupees = toRupees(pricePaise);
    setBillItems((prev) => [
      ...prev,
      {
        id: `custom-${Date.now()}`,
        name: itemData.name,
        unit: itemData.unit,
        quantity: itemData.quantity,
        unitPrice: priceRupees,
        unitPricePaise: pricePaise,
        mrp: priceRupees,
        pricingType: settings.tax.defaultPricingType || 'exclusive',
        discountType: 'percentage',
        discountValue: 0,
        gstRate: itemData.gstRate,
        hsnSac: itemData.hsnSac,
      },
    ]);
    showToast(`Added "${itemData.name}"`, 'success');
  };

  // Barcode / Enter key direct match with multiplier support (e.g. 5*sugar or 3*barcode)
  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      const rawInput = productSearch.trim();
      if (!rawInput) return;

      let qty = quickBillMultiplier;
      let queryStr = rawInput.toLowerCase();
      const multMatch = rawInput.match(/^(\d+(?:\.\d+)?)\s*[*xX]\s*(.+)$/);
      if (multMatch) {
        qty = parseFloat(multMatch[1]);
        queryStr = multMatch[2].trim().toLowerCase();
      }

      const exactMatch = products.find(
        (p) =>
          (p.barcode && p.barcode.toLowerCase() === queryStr) ||
          (p.sku && p.sku.toLowerCase() === queryStr) ||
          p.name.toLowerCase() === queryStr
      );

      if (exactMatch) {
        handleAddProduct(exactMatch, qty);
        setProductSearch('');
        return;
      }

      if (filteredProducts.length === 1) {
        handleAddProduct(filteredProducts[0], qty);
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

      setBillItems([]);
      setSelectedCustomer(null);
      setBillDiscountValue(0);
      setDeliveryCharge(0);
      setPackagingCharge(0);
      setServiceCharge(0);
      setBillNotes('');
      setLoyaltyPointsRedeemed(0);
      await db.drafts.delete('current_draft');

      playBeep(settings.ui.soundEffects);
      showToast('Bill safely parked. Serving next customer.', 'info');
    } catch (e: any) {
      showToast('Failed to park bill: ' + e.message, 'error');
    }
  };

  // Resume Parked Bill
  const handleResumeBill = async (heldBill: any) => {
    const { cartData } = heldBill;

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

    setBillItems(cartData.billItems || []);
    setSelectedCustomer(cartData.selectedCustomer ?? null);
    setBillDiscountType(cartData.billDiscountType ?? 'percentage');
    setBillDiscountValue(cartData.billDiscountValue ?? 0);
    setDeliveryCharge(cartData.deliveryCharge ?? 0);
    setPackagingCharge(cartData.packagingCharge ?? 0);
    setServiceCharge(cartData.serviceCharge ?? 0);
    setBillNotes(cartData.billNotes ?? '');
  };

  // Update Item fields
  const handleUpdateItem = (id: string, updates: Partial<RawBillItem>) => {
    pushUndoSnapshot(billItems);
    setBillItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, ...updates } : it))
    );
  };

  const handleUndoAction = () => {
    if (undoStack.length > 0) {
      const previous = undoStack[undoStack.length - 1];
      setUndoStack((prev) => prev.slice(0, -1));
      setBillItems(previous);
      showToast('Undid last cart change', 'info');
      return;
    }
    if (!lastRemovedItem) return;
    setBillItems((prev) => {
      const copy = [...prev];
      copy.splice(lastRemovedItem.index, 0, lastRemovedItem.item);
      return copy;
    });
    showToast(`Restored "${lastRemovedItem.item.name}"`, 'success');
    setLastRemovedItem(null);
  };

  const handleRemoveItem = (id: string) => {
    const idx = billItems.findIndex((it) => it.id === id);
    if (idx >= 0) {
      const removed = billItems[idx];
      pushUndoSnapshot(billItems);
      setLastRemovedItem({ item: removed, index: idx });
      setBillItems((prev) => prev.filter((it) => it.id !== id));
      showToast(`Removed "${removed.name}"`, 'info', {
        actionLabel: 'Undo',
        onAction: () => {
          setBillItems((prev) => {
            const copy = [...prev];
            copy.splice(idx, 0, removed);
            return copy;
          });
        },
      });
    }
  };

  const handleDuplicateItem = (item: RawBillItem) => {
    pushUndoSnapshot(billItems);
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
    const prevItems = [...billItems];
    const prevCustomer = selectedCustomer;
    const prevDisc = billDiscountValue;
    pushUndoSnapshot(prevItems);
    setBillItems([]);
    setSelectedCustomer(null);
    setBillDiscountValue(0);
    setDeliveryCharge(0);
    setPackagingCharge(0);
    setServiceCharge(0);
    setBillNotes('');
    db.drafts.delete('current_draft');
    showToast('Bill cleared', 'info', {
      actionLabel: 'Undo',
      onAction: () => {
        setBillItems(prevItems);
        setSelectedCustomer(prevCustomer);
        setBillDiscountValue(prevDisc);
      },
    });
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
      const dateStr = now.toISOString().split('T')[0];
      const timeStr = now.toTimeString().split(' ')[0];

      const nextNum = settings.invoice.nextNumber;
      const invoiceNumber = `${settings.invoice.prefix}${String(nextNum).padStart(
        settings.invoice.padLength,
        '0'
      )}`;

      const totalPaidPaise = payments
        .filter((p) => p.method !== 'credit')
        .reduce((acc, p) => acc + p.amountPaise, 0);
      const grandTotalPaise = computedInvoice.grandTotalPaise;

      let paymentStatus: Invoice['paymentStatus'] = 'unpaid';
      if (totalPaidPaise >= grandTotalPaise) paymentStatus = 'paid';
      else if (totalPaidPaise > 0) paymentStatus = 'partially_paid';

      const balanceDuePaise = Math.max(0, grandTotalPaise - totalPaidPaise);
      const changeReturnedPaise =
        cashTenderedPaise > 0 ? Math.max(0, cashTenderedPaise - grandTotalPaise) : 0;

      let invoiceToSave: Invoice | null = null;

      await db.transaction(
        'rw',
        [
          db.invoices,
          db.products,
          db.stockMovements,
          db.customers,
          db.settings,
          db.drafts,
          db.khataTransactions,
          db.cashMovements,
          db.scheduleHRegister,
        ],
        async () => {
          invoiceToSave = {
            invoiceNumber,
            date: dateStr,
            time: timeStr,
            createdAt: now.toISOString(),
            updatedAt: now.toISOString(),
            status: 'finalized',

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
            totalSavingsPaise,
          };

          const invoiceId = await db.invoices.add(invoiceToSave!);
          if (invoiceToSave) {
            (invoiceToSave as Invoice).id = invoiceId;
          }

          // Deduct stock
          if (settings.billing.trackInventory) {
            for (const item of billItems) {
              if (item.productId) {
                const prod = await db.products.get(item.productId);
                if (prod && prod.trackInventory) {
                  const rawCartItem = billItems.find((b) => b.id === item.id);
                  const stockDelta =
                    rawCartItem?.isLooseUnit && rawCartItem.packSize && rawCartItem.packSize > 1
                      ? Number((item.quantity / rawCartItem.packSize).toFixed(4))
                      : item.quantity;
                  const prev = prod.stockQuantity;
                  const updated = prev - stockDelta;
                  await db.products.update(prod.id!, {
                    stockQuantity: updated,
                    updatedAt: now.toISOString(),
                  });

                  await db.stockMovements.add({
                    productId: prod.id!,
                    productName: prod.name,
                    change: -stockDelta,
                    previousStock: prev,
                    newStock: updated,
                    type: 'sale',
                    referenceId: invoiceNumber,
                    date: now.toISOString(),
                  });

                  // Auto-log Pharmacy Schedule H/H1 register entries
                  if (activePack.id === 'pharmacy-retail' && prod.domainFields?.scheduleH) {
                    await db.scheduleHRegister.add({
                      date: dateStr,
                      patientName: selectedCustomer?.name || 'Walk-in Patient',
                      patientPhone: selectedCustomer?.phone,
                      doctorName: String(prod.domainFields?.doctorName || billNotes || 'Self / Rx Verified'),
                      medicineName: prod.name,
                      batchNumber: String(prod.domainFields?.batchNumber || 'FEFO'),
                      quantity: item.quantity,
                      unit: item.unit,
                      invoiceNumber,
                      createdAt: now.toISOString(),
                    });
                  }
                }
              }
            }
          }

          // Handle Khata (Credit) transaction if customer purchased on credit
          const creditAmountPaise = payments
            .filter((p) => p.method === 'credit')
            .reduce((acc, p) => acc + p.amountPaise, 0);
          if (creditAmountPaise > 0 && selectedCustomer?.id) {
            const cust = await db.customers.get(selectedCustomer.id);
            if (cust) {
              const prevBalancePaise = cust.outstandingBalancePaise !== undefined
                ? cust.outstandingBalancePaise
                : toPaise(cust.outstandingBalance || 0);
              const newBalancePaise = prevBalancePaise + creditAmountPaise;

              const prevPurchasesPaise = cust.totalPurchasesPaise !== undefined
                ? cust.totalPurchasesPaise
                : toPaise(cust.totalPurchases || 0);
              const newPurchasesPaise = prevPurchasesPaise + grandTotalPaise;

              const earnedPts = Math.floor(grandTotalPaise / 10000);
              const netPts = Math.max(0, (cust.loyaltyPoints || 0) - loyaltyPointsRedeemed) + earnedPts;
              await db.customers.update(cust.id!, {
                outstandingBalancePaise: newBalancePaise,
                outstandingBalance: toRupees(newBalancePaise),
                totalPurchasesPaise: newPurchasesPaise,
                totalPurchases: toRupees(newPurchasesPaise),
                loyaltyPoints: netPts,
                updatedAt: now.toISOString(),
              });

              await db.khataTransactions.add({
                customerId: cust.id!,
                customerName: cust.name,
                customerPhone: cust.phone,
                type: 'debit',
                amountPaise: creditAmountPaise,
                balanceAfterPaise: newBalancePaise,
                invoiceId,
                invoiceNumber,
                notes: `Credit sale - Invoice #${invoiceNumber}`,
                date: dateStr,
                createdAt: now.toISOString(),
              });
            }
          } else if (selectedCustomer?.id) {
            const cust = await db.customers.get(selectedCustomer.id);
            if (cust) {
              const prevPurchasesPaise = cust.totalPurchasesPaise !== undefined
                ? cust.totalPurchasesPaise
                : toPaise(cust.totalPurchases || 0);
              const newPurchasesPaise = prevPurchasesPaise + grandTotalPaise;
              const earnedPts = Math.floor(grandTotalPaise / 10000);
              const netPts = Math.max(0, (cust.loyaltyPoints || 0) - loyaltyPointsRedeemed) + earnedPts;
              await db.customers.update(cust.id!, {
                totalPurchasesPaise: newPurchasesPaise,
                totalPurchases: toRupees(newPurchasesPaise),
                loyaltyPoints: netPts,
                updatedAt: now.toISOString(),
              });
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
      setLoyaltyPointsRedeemed(0);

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
    <div className="h-full w-full flex flex-col lg:flex-row overflow-hidden bg-[#FAF8F5] dark:bg-neutral-950">
      {/* 1. MOBILE TOP STATUS TOOLBAR (<lg) */}
      <div className="lg:hidden bg-white dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 p-2.5 flex items-center justify-between gap-2 shrink-0">
        <button
          onClick={() => setIsCustomerModalOpen(true)}
          className="flex-1 flex items-center gap-2 px-2.5 h-8.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-xs font-semibold truncate"
          title="Select customer for billing [F4]"
        >
          <User className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
          <span className="truncate">
            {selectedCustomer ? selectedCustomer.name : 'Walk-in Customer'}
          </span>
          {selectedCustomer?.phone && (
            <span className="text-[10px] text-neutral-400">
              ({selectedCustomer.phone})
            </span>
          )}
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            size="sm"
            variant="outline"
            onClick={handleHoldCurrentBill}
            disabled={billItems.length === 0}
            className="h-8.5 px-2 text-xs"
            title="Park current bill and serve next customer [F6]"
          >
            <PauseCircle className="w-3.5 h-3.5 text-amber-600" />
            <span className="hidden sm:inline">Hold</span>
          </Button>

          <button
            onClick={() => setIsHeldBillsOpen(true)}
            className={`flex items-center gap-1 px-2 h-8.5 rounded-lg border text-xs font-semibold ${
              heldBillsCount > 0
                ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 text-amber-800 dark:text-amber-300'
                : 'bg-neutral-50 dark:bg-neutral-800 border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300'
            }`}
            title="View parked bills"
          >
            <PlayCircle className="w-3.5 h-3.5" />
            {heldBillsCount > 0 && (
              <span className="w-4 h-4 rounded-full bg-amber-600 text-white text-[10px] flex items-center justify-center font-bold">
                {heldBillsCount}
              </span>
            )}
          </button>

          {billItems.length > 0 && (
            <button
              onClick={handleClearBill}
              className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-600 transition-colors"
              title="Clear current bill"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* 2. LEFT PANE: PRODUCT DISCOVERY & CATALOGUE */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden border-r border-neutral-200 dark:border-neutral-800 bg-[#FAF8F5] dark:bg-neutral-950">
        <div className="bg-white dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 p-3 sm:p-3.5 space-y-2.5 shrink-0 shadow-2xs">
            {/* Search, Scan, Custom Item & Grid/List Toggle */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Input
                  ref={searchInputRef}
                  prefixText={<Search className="w-4 h-4 text-neutral-400" /> as any}
                  placeholder={
                    isQuickBill
                      ? 'Type name or barcode, press Enter... [F2]'
                      : tLang('pos.search_placeholder')
                  }
                  value={productSearch}
                  onChange={(e) => {
                    setProductSearch(e.target.value);
                    setCurrentPage(1);
                  }}
                  onKeyDown={handleSearchKeyDown}
                />
                {productSearch && (
                  <button
                    type="button"
                    onClick={() => setProductSearch('')}
                    className="absolute right-8 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleVoiceSearch}
                  title="Voice search"
                  className={`absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded ${
                    isListeningVoice
                      ? 'text-rose-600 animate-pulse'
                      : 'text-neutral-400 hover:text-brand-700 dark:hover:text-brand-300'
                  }`}
                >
                  <Mic className="w-3.5 h-3.5" />
                </button>
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsBarcodeScannerOpen(true)}
                className="shrink-0 gap-1.5 h-9"
                title="Camera Barcode Scanner"
              >
                <Camera className="w-3.5 h-3.5 text-neutral-600 dark:text-neutral-300" />
                <span className="hidden sm:inline">{tLang('pos.camera')}</span>
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsCustomItemOpen(true)}
                className="shrink-0 h-9"
                title="Add custom item not in catalogue"
              >
                <Plus className="w-3.5 h-3.5 mr-1" />
                <span className="hidden sm:inline">{tLang('pos.custom')}</span>
              </Button>

              {/* Quick Multiplier Pills (1x, 2x, 5x, 10x) */}
              <div className="hidden md:flex items-center border border-neutral-300 dark:border-neutral-700 rounded-lg p-0.5 bg-neutral-100 dark:bg-neutral-800 h-9">
                {[1, 2, 5, 10].map((mult) => (
                  <button
                    key={mult}
                    type="button"
                    onClick={() => setQuickBillMultiplier(mult)}
                    className={`px-2 py-1 text-[11px] font-bold rounded-md transition-colors ${
                      quickBillMultiplier === mult
                        ? 'bg-brand-700 text-white shadow-xs'
                        : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700'
                    }`}
                    title={`Next item add multiplier: ${mult}x`}
                  >
                    {mult}x
                  </button>
                ))}
              </div>

              {/* Experience Mode Button */}
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsExperienceModalOpen(true)}
                className="shrink-0 h-9 text-xs"
                title="Switch POS Mode (Simple / Standard / Advanced)"
              >
                <Sparkles className="w-3.5 h-3.5 sm:mr-1 text-brand-700 dark:text-brand-400" />
                <span className="hidden xl:inline capitalize">{experienceMode}</span>
              </Button>

              {/* Active Pack Tools Button */}
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsDomainToolsOpen(true)}
                className="shrink-0 h-9 text-xs"
                title="Open Industry Pack Tools"
              >
                <Package className="w-3.5 h-3.5 sm:mr-1 text-emerald-700 dark:text-emerald-400" />
                <span className="hidden xl:inline">Tools</span>
              </Button>

              {/* Grid / List Layout Toggle */}
              <div className="hidden sm:flex items-center border border-neutral-300 dark:border-neutral-700 rounded-lg p-0.5 bg-neutral-100 dark:bg-neutral-800 h-9">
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

            {/* Category Filter Chips with Left/Right Scroll Controls (prevents clipping) */}
            <div className="relative flex items-center">
              <button
                type="button"
                onClick={() => handleScrollCategories('left')}
                className="hidden sm:flex items-center justify-center w-7 h-7 rounded-full bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 shadow-xs text-neutral-500 hover:text-neutral-800 shrink-0 mr-1.5 z-10"
                title="Scroll categories left"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div
                ref={categoryScrollRef}
                className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs no-scrollbar scroll-smooth flex-1"
              >
                {categories.map((cat) => {
                  const isSelected = selectedCategory === cat;
                  const isFav = cat === 'favorites';
                  const label = isFav ? tLang('pos.favourites') : cat === 'all' ? tLang('pos.all_products') : cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(cat);
                        setCurrentPage(1);
                      }}
                      className={`px-3 py-1.5 rounded-lg font-medium transition-colors shrink-0 capitalize ${
                        isSelected
                          ? 'bg-[#162d24] text-white font-bold shadow-xs'
                          : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200 dark:hover:bg-neutral-700'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => handleScrollCategories('right')}
                className="hidden sm:flex items-center justify-center w-7 h-7 rounded-full bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 shadow-xs text-neutral-500 hover:text-neutral-800 shrink-0 ml-1.5 z-10"
                title="Scroll categories right"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Product Catalogue Sub-Toolbar: Stock filters, Sort & Visible Count */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-2 border-t border-neutral-100 dark:border-neutral-800">
              {/* Product Count Display */}
              <div className="text-[11px] text-neutral-500">
                Showing{' '}
                <strong>
                  {itemsPerPage === 0
                    ? totalDisplayProducts
                    : Math.min((currentPage - 1) * itemsPerPage + 1, totalDisplayProducts)}
                  -
                  {itemsPerPage === 0
                    ? totalDisplayProducts
                    : Math.min(currentPage * itemsPerPage, totalDisplayProducts)}
                </strong>{' '}
                of <strong>{totalDisplayProducts}</strong> products
                {selectedCategory !== 'all' ? ` in ${selectedCategory}` : ''}
              </div>

              {/* Stock Filter Pills & Sort Selector */}
              <div className="flex items-center gap-2">
                <div className="flex items-center rounded-lg border border-neutral-200 dark:border-neutral-700 p-0.5 bg-neutral-50 dark:bg-neutral-800 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setStockFilter('all');
                      setCurrentPage(1);
                    }}
                    className={`px-2 py-0.5 rounded font-medium ${
                      stockFilter === 'all'
                        ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 shadow-xs'
                        : 'text-neutral-500'
                    }`}
                  >
                    {tLang('pos.all_stock')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStockFilter('in_stock');
                      setCurrentPage(1);
                    }}
                    className={`px-2 py-0.5 rounded font-medium ${
                      stockFilter === 'in_stock'
                        ? 'bg-white dark:bg-neutral-900 text-emerald-700 dark:text-emerald-300 shadow-xs'
                        : 'text-neutral-500'
                    }`}
                  >
                    {tLang('pos.in_stock')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStockFilter('low_stock');
                      setCurrentPage(1);
                    }}
                    className={`px-2 py-0.5 rounded font-medium ${
                      stockFilter === 'low_stock'
                        ? 'bg-white dark:bg-neutral-900 text-amber-700 dark:text-amber-300 shadow-xs'
                        : 'text-neutral-500'
                    }`}
                  >
                    {tLang('pos.low_stock')}
                  </button>
                </div>

                {/* Sort Option Dropdown */}
                <select
                  value={sortOption}
                  onChange={(e) => setSortOption(e.target.value as any)}
                  className="bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg py-1 px-2 text-[11px] font-medium text-neutral-700 dark:text-neutral-300 focus:ring-1 focus:ring-brand-500"
                >
                  <option value="popular">{tLang('pos.popular_first')}</option>
                  <option value="name_asc">{tLang('pos.name_az')}</option>
                  <option value="price_asc">{tLang('pos.price_low_high')}</option>
                  <option value="price_desc">{tLang('pos.price_high_low')}</option>
                  <option value="stock_desc">Highest Stock</option>
                </select>
              </div>
            </div>
          </div>

        {/* Scrollable Product Catalogue Grid Body (Takes full available height) */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 pb-24 lg:pb-4">
          {totalDisplayProducts === 0 ? (
            <div className="p-10 text-center rounded-xl bg-white dark:bg-neutral-900 border border-dashed border-neutral-200 dark:border-neutral-800 max-w-md mx-auto my-6">
              <Package className="w-10 h-10 text-neutral-300 dark:text-neutral-600 mx-auto mb-2" />
              <p className="font-semibold text-xs text-neutral-700 dark:text-neutral-300">
                {productSearch ? `No products matching "${productSearch}"` : 'No products found'}
              </p>
              <p className="text-[11px] text-neutral-500 mt-1 max-w-xs mx-auto">
                Click "+ Custom" above to bill an item manually, or reset filters.
              </p>
            </div>
          ) : catalogueLayout === 'grid' ? (
            /* Responsive Grid filling available width: 2, 3, 4, 5 columns */
            <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3.5">
                {paginatedProducts.map((p) => {
                  const cartItem = billItems.find((it) => it.productId === p.id);
                  const isOutOfStock = p.trackInventory && p.stockQuantity <= 0;
                  const isLowStock =
                    p.trackInventory && p.stockQuantity > 0 && p.stockQuantity <= (p.lowStockThreshold || 5);
                  const canAdd = !isOutOfStock || settings.billing.allowNegativeStock;
                  const glyph = getCategoryGlyph(p.category);

                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={!canAdd}
                      onClick={() => handleAddProduct(p)}
                      className={`relative p-3 rounded-xl border text-left flex flex-col justify-between transition-all group min-w-[150px] ${
                        cartItem
                          ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/60 ring-2 ring-emerald-500 shadow-xs'
                          : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 hover:border-emerald-400 dark:hover:border-emerald-500 hover:shadow-xs'
                      } ${!canAdd ? 'opacity-50 cursor-not-allowed' : 'active:scale-[0.98]'}`}
                    >
                      {/* Cart Quantity Badge if in cart */}
                      {cartItem && (
                        <span className="absolute -top-1.5 -right-1.5 bg-emerald-700 text-white font-bold text-[11px] px-1.5 py-0.5 rounded-full flex items-center justify-center shadow-xs">
                          {cartItem.quantity} in bill
                        </span>
                      )}

                      <div className="space-y-1.5">
                        {/* Avatar & Stock Status */}
                        <div className="flex items-center justify-between">
                          <span
                            className={`w-7 h-7 rounded-lg flex items-center justify-center text-sm shadow-2xs ${glyph.bg}`}
                          >
                            {glyph.label}
                          </span>

                          {/* Stock status indicator pill */}
                          {p.trackInventory ? (
                            isOutOfStock ? (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300">
                                Out
                              </span>
                            ) : isLowStock ? (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300">
                                Low ({p.stockQuantity})
                              </span>
                            ) : (
                              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                                {p.stockQuantity} {p.unit}
                              </span>
                            )
                          ) : (
                            <span className="text-[10px] text-neutral-400">Retail</span>
                          )}
                        </div>

                        {/* Product Name (3-line wrap without truncation) */}
                        <span className="font-semibold text-xs sm:text-sm text-neutral-900 dark:text-neutral-100 line-clamp-3 leading-snug block">
                          {p.name}
                        </span>
                      </div>

                      {/* Pricing and Unit */}
                      <div className="mt-2.5 pt-2 border-t border-neutral-200/60 dark:border-neutral-800 flex items-baseline justify-between">
                        <span className="font-bold text-sm text-emerald-800 dark:text-emerald-300 tabular-nums">
                          ₹{formatPaiseToRupeeString(p.sellingPricePaise !== undefined ? p.sellingPricePaise : toPaise(p.sellingPrice || 0))}
                        </span>
                        <span className="text-[11px] text-neutral-400 font-medium">
                          /{p.unit}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              /* LIST VIEW */
              <div className="divide-y divide-neutral-100 dark:divide-neutral-800 max-h-[540px] overflow-y-auto rounded-lg border border-neutral-200 dark:border-neutral-800">
                {paginatedProducts.map((p) => {
                  const cartItem = billItems.find((it) => it.productId === p.id);
                  const isOutOfStock = p.trackInventory && p.stockQuantity <= 0;
                  const canAdd = !isOutOfStock || settings.billing.allowNegativeStock;
                  const glyph = getCategoryGlyph(p.category);

                  return (
                    <div
                      key={p.id}
                      className={`p-3 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-800/60 transition-colors ${
                        cartItem ? 'bg-emerald-50/40 dark:bg-emerald-950/20' : ''
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-8 h-8 rounded-lg flex items-center justify-center text-base shrink-0 ${glyph.bg}`}
                        >
                          {glyph.label}
                        </span>
                        <div className="truncate">
                          <span className="font-semibold text-xs sm:text-sm text-neutral-900 dark:text-neutral-100 block truncate">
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
                          <span className="font-bold text-sm text-emerald-800 dark:text-emerald-300 block tabular-nums">
                            ₹{formatPaiseToRupeeString(p.sellingPricePaise !== undefined ? p.sellingPricePaise : toPaise(p.sellingPrice || 0))}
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
                          className="h-8 px-3 text-xs font-semibold"
                        >
                          {cartItem ? `+${cartItem.quantity}` : 'Add'}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Pagination Controls when products exceed itemsPerPage */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between pt-2 border-t border-neutral-100 dark:border-neutral-800 text-xs text-neutral-500">
                <span>
                  Page {currentPage} of {totalPages}
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="px-2.5 py-1 rounded border border-neutral-200 dark:border-neutral-700 disabled:opacity-40 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className="px-2.5 py-1 rounded border border-neutral-200 dark:border-neutral-700 disabled:opacity-40 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
        </div>
      </div>

      {/* 3. RIGHT PANE: DEDICATED DESKTOP POS CART & CHECKOUT TERMINAL */}
      <div className="hidden lg:flex w-[390px] xl:w-[420px] 2xl:w-[460px] shrink-0 flex-col h-full bg-white dark:bg-neutral-900 border-l border-neutral-200 dark:border-neutral-800 shadow-md overflow-hidden">
        {/* Pinned Cart Top Header */}
        <div className="p-3 bg-neutral-50 dark:bg-neutral-850/90 border-b border-neutral-200 dark:border-neutral-800 shrink-0 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <button
              onClick={() => setIsCustomerModalOpen(true)}
              className="flex-1 flex items-center gap-2 px-2.5 h-8.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs font-semibold hover:border-emerald-500 transition-colors truncate"
              title="Select customer for billing [F4]"
            >
              <User className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
              <span className="truncate">
                {selectedCustomer ? selectedCustomer.name : tLang('pos.walk_in')}
              </span>
              {selectedCustomer?.phone && (
                <span className="text-[10px] text-neutral-400 shrink-0">
                  ({selectedCustomer.phone})
                </span>
              )}
            </button>

            <span className="text-xs text-neutral-500 font-semibold shrink-0">
              {isInterState ? (
                <Badge variant="warning" size="xs">IGST</Badge>
              ) : (
                <Badge variant="brand" size="xs">CGST+SGST</Badge>
              )}
            </span>
          </div>

          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-1.5">
              <Button
                size="xs"
                variant="outline"
                onClick={handleHoldCurrentBill}
                disabled={billItems.length === 0}
                className="gap-1 h-7 text-xs font-medium"
                title="Park bill [F6]"
              >
                <PauseCircle className="w-3.5 h-3.5 text-amber-600" />
                <span>Hold [F6]</span>
              </Button>

              <button
                onClick={() => setIsHeldBillsOpen(true)}
                className={`flex items-center gap-1 px-2 h-7 rounded-md border text-xs font-semibold transition-colors ${
                  heldBillsCount > 0
                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                    : 'bg-white dark:bg-neutral-800 border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300'
                }`}
                title="View parked bills"
              >
                <PlayCircle className="w-3.5 h-3.5 text-amber-600" />
                <span>{tLang('pos.parked')}</span>
                {heldBillsCount > 0 && (
                  <span className="w-4 h-4 rounded-full bg-amber-600 text-white text-[10px] flex items-center justify-center font-bold">
                    {heldBillsCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={async () => {
                  if (billItems.length === 0) {
                    setIsQuotationsOpen(true);
                    return;
                  }
                  const now = new Date();
                  const dateStr = now.toISOString().split('T')[0];
                  const quoteNumber = `QT-${dateStr.replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;
                  await db.quotations.add({
                    quoteNumber,
                    date: dateStr,
                    customerId: selectedCustomer?.id,
                    customerName: selectedCustomer?.name,
                    customerPhone: selectedCustomer?.phone,
                    items: computedInvoice.items,
                    grandTotalPaise: computedInvoice.grandTotalPaise,
                    notes: billNotes || undefined,
                    status: 'open',
                    createdAt: now.toISOString(),
                    updatedAt: now.toISOString(),
                  });
                  showToast(`Saved quotation ${quoteNumber}`, 'success');
                }}
                className="flex items-center gap-1 px-2 h-7 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 text-xs font-semibold hover:bg-neutral-100 dark:hover:bg-neutral-700"
                title={billItems.length > 0 ? 'Save cart as Quotation' : 'View saved Quotations'}
              >
                <span>{billItems.length > 0 ? '+ Quote' : 'Quotes'}</span>
              </button>
              {billItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => setIsQuotationsOpen(true)}
                  className="px-1.5 h-7 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 text-[11px] font-semibold hover:bg-neutral-100 dark:hover:bg-neutral-700"
                  title="Open saved Quotations"
                >
                  List
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 text-neutral-500 text-[11px]">
              <span>{tLang('pos.items')}: <strong>{billItems.length}</strong></span>
              <span>•</span>
              <span>{tLang('pos.units')}: <strong>{billItems.reduce((acc, it) => acc + it.quantity, 0)}</strong></span>
              {billItems.length > 0 && (
                <button
                  onClick={handleClearBill}
                  className="p-1 rounded text-neutral-400 hover:text-rose-600 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                  title="Clear bill"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Scrollable Cart Items List */}
        <div className="flex-1 overflow-y-auto p-3 divide-y divide-neutral-100 dark:divide-neutral-800">
              {billItems.length === 0 ? (
                <div className="py-12 text-center text-neutral-400">
                  <ShoppingBag className="w-9 h-9 mx-auto mb-2 opacity-40 text-neutral-400" />
                  <p className="font-semibold text-xs text-neutral-600 dark:text-neutral-300">
                    {tLang('pos.cart_empty')}
                  </p>
                  <p className="text-[11px] text-neutral-400 mt-1 max-w-[200px] mx-auto">
                    Tap product cards on the left or scan barcode to begin billing.
                  </p>
                </div>
              ) : (
                computedInvoice.items.map((item) => {
                  const product = products.find((p) => p.id === item.productId);
                  const mrp = item.mrp || product?.mrp;

                  return (
                    <div
                      key={item.id}
                      onClick={() => setSelectedCartItemId(item.id)}
                      className={`py-2.5 first:pt-1 last:pb-1 space-y-1.5 cursor-pointer transition-colors ${
                        selectedCartItemId === item.id
                          ? 'bg-brand-50/70 dark:bg-brand-950/40 ring-1 ring-brand-500/50 rounded-lg px-2 -mx-1'
                          : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        {/* Name & price */}
                        <div className="flex-1 min-w-0">
                          <span className="font-semibold text-xs text-neutral-900 dark:text-neutral-100 block leading-tight">
                            {item.name}
                          </span>

                          <div className="flex items-center gap-2 text-[11px] text-neutral-500 mt-0.5">
                            {settings.billing.allowPriceEditing ? (
                              <div className="flex items-center gap-0.5">
                                <span>₹</span>
                                <input
                                  type="number"
                                  step="0.01"
                                  className="w-16 h-5 px-1 text-xs border border-neutral-300 dark:border-neutral-700 rounded bg-white dark:bg-neutral-800 font-medium"
                                  value={item.unitPrice}
                                  onChange={(e) => {
                                    const uPaise = parseRupeesToPaise(e.target.value);
                                    handleUpdateItem(item.id, {
                                      unitPricePaise: uPaise,
                                      unitPrice: toRupees(uPaise),
                                    });
                                  }}
                                />
                              </div>
                            ) : (
                              <span>₹{formatPaiseToRupeeString(item.unitPricePaise !== undefined ? item.unitPricePaise : toPaise(item.unitPrice || 0))}/{item.unit}</span>
                            )}

                            {mrp && mrp > item.unitPrice && (
                              <span className="line-through text-neutral-400 text-[10px]">
                                ₹{formatPaiseToRupeeString(item.mrpPaise !== undefined ? item.mrpPaise : toPaise(mrp || 0))}
                              </span>
                            )}

                            {item.gstRate > 0 && (
                              <span className="px-1 py-0.2 bg-neutral-100 dark:bg-neutral-800 text-[10px] rounded text-neutral-500">
                                {item.gstRate}% GST
                              </span>
                            )}

                            {(() => {
                              const packSize = Number(product?.domainFields?.unitsPerPack || 0);
                              if (!product || packSize <= 1) return null;
                              const rawIt = billItems.find((b) => b.id === item.id);
                              const isLoose = Boolean(rawIt?.isLooseUnit);
                              const basePackPaise = product.sellingPricePaise ?? toPaise(product.sellingPrice || 0);
                              return (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const nextLoose = !isLoose;
                                    const nextPaise = nextLoose ? Math.max(1, Math.round(basePackPaise / packSize)) : basePackPaise;
                                    handleUpdateItem(item.id, {
                                      isLooseUnit: nextLoose,
                                      packSize,
                                      unit: nextLoose ? 'pcs' : product.unit,
                                      unitPricePaise: nextPaise,
                                      unitPrice: toRupees(nextPaise),
                                    });
                                  }}
                                  className={`px-1.5 py-0.2 rounded text-[10px] font-bold border ${
                                    isLoose
                                      ? 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
                                      : 'bg-neutral-100 text-neutral-700 border-neutral-300 dark:bg-neutral-800 dark:text-neutral-300 dark:border-neutral-700'
                                  }`}
                                  title={`Toggle Pack (${product.unit}) vs Loose (1/${packSize})`}
                                >
                                  {isLoose ? 'Loose' : product.unit}
                                </button>
                              );
                            })()}
                          </div>
                          {(activePack.id === 'electronics-mobile' || activePack.id === 'garments-apparel' || activePack.id === 'salon-spa') && (
                            <input
                              type="text"
                              placeholder={
                                activePack.id === 'electronics-mobile'
                                  ? 'IMEI / Serial No (optional)'
                                  : activePack.id === 'garments-apparel'
                                  ? 'Size / Color (optional)'
                                  : 'Stylist Name (optional)'
                              }
                              value={item.description || ''}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => handleUpdateItem(item.id, { description: e.target.value })}
                              className="mt-1 w-full h-6 px-1.5 text-[11px] rounded border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200"
                            />
                          )}
                        </div>

                        {/* Quantity Stepper & Line Total */}
                        <div className="flex items-center gap-2 shrink-0">
                          {/* Weight/Measure Calculator trigger for loose units */}
                          {(['kg', 'gm', 'ltr', 'ml', 'mtr'].includes(item.unit)) && (
                            <button
                              type="button"
                              onClick={() => setPriceToQtyItem(item)}
                              className="p-1 rounded text-neutral-400 hover:text-emerald-700 dark:hover:text-emerald-400 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                              title="Calculate quantity from Rupees"
                            >
                              <Calculator className="w-3.5 h-3.5" />
                            </button>
                          )}

                          <div className="flex items-center border border-neutral-300 dark:border-neutral-700 rounded-lg bg-neutral-50 dark:bg-neutral-800 overflow-hidden">
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateItem(item.id, {
                                  quantity: Math.max(0.01, item.quantity - 1),
                                })
                              }
                              className={`${experienceMode === 'simple' ? 'w-11 h-11' : 'w-7 h-7'} flex items-center justify-center text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700 active:scale-95`}
                            >
                              <Minus className="w-3 h-3" />
                            </button>

                            <input
                              type="number"
                              step="any"
                              min="0.01"
                              className={`w-11 ${experienceMode === 'simple' ? 'h-11 text-sm' : 'h-7 text-xs'} text-center font-bold bg-transparent text-neutral-900 dark:text-neutral-100 focus:outline-none`}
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
                              className={`${experienceMode === 'simple' ? 'w-11 h-11' : 'w-7 h-7'} flex items-center justify-center text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700 active:scale-95`}
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>

                          <div className="text-right min-w-[60px]">
                            <span className="font-bold text-xs text-neutral-900 dark:text-neutral-100 tabular-nums block">
                              {formatCurrency(item.lineTotalPaise)}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleRemoveItem(item.id)}
                            className="p-1 text-neutral-400 hover:text-rose-600 rounded transition-colors"
                            title="Remove item"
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

        {/* Pinned Sticky Cart Footer */}
        <div className="shrink-0 p-3 bg-neutral-50 dark:bg-neutral-850/95 border-t border-neutral-200 dark:border-neutral-800 space-y-2">
          {/* BILL ADJUSTMENTS (Discounts & Charges) */}
            {experienceMode !== 'simple' && !isQuickBill && (
              <div className="space-y-2 pt-2 border-t border-neutral-100 dark:border-neutral-800 text-xs">
                {/* Overall Discount */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-neutral-600 dark:text-neutral-400 flex items-center gap-1">
                    <Percent className="w-3.5 h-3.5" />
                    {tLang('pos.overall_discount')}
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
                      className="px-1.5 h-7 rounded border border-neutral-300 dark:border-neutral-700 text-[10px] font-bold bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-100"
                    >
                      {billDiscountType === 'percentage' ? '%' : '₹'}
                    </button>
                  </div>
                </div>

                {selectedCustomer && (selectedCustomer.loyaltyPoints || 0) > 0 && loyaltyPointsRedeemed === 0 && computedInvoice.grandTotalPaise > 100 && (
                  <button
                    type="button"
                    onClick={() => {
                      const maxRedeem = Math.min(
                        selectedCustomer.loyaltyPoints || 0,
                        Math.floor(computedInvoice.grandTotalPaise / 100)
                      );
                      if (maxRedeem > 0) {
                        setBillDiscountType('fixed');
                        setBillDiscountValue(maxRedeem);
                        setLoyaltyPointsRedeemed(maxRedeem);
                        showToast(`Redeemed ${maxRedeem} loyalty points (-₹${maxRedeem})`, 'success');
                      }
                    }}
                    className="w-full py-1 px-2 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 text-[11px] font-semibold hover:bg-amber-100 dark:hover:bg-amber-950/50 text-left"
                  >
                    Redeem {selectedCustomer.loyaltyPoints} Loyalty Points (-₹{Math.min(selectedCustomer.loyaltyPoints || 0, Math.floor(computedInvoice.grandTotalPaise / 100))})
                  </button>
                )}

                {experienceMode === 'advanced' && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-neutral-600 dark:text-neutral-400 flex items-center gap-1">
                        <Truck className="w-3.5 h-3.5" />
                        {tLang('pos.delivery_freight')}
                      </span>
                      <input
                        type="number"
                        min="0"
                        placeholder="₹0"
                        className="w-20 h-7 px-2 text-xs border border-neutral-300 dark:border-neutral-700 rounded bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 text-right"
                        value={deliveryCharge || ''}
                        onChange={(e) => setDeliveryCharge(parseFloat(e.target.value) || 0)}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        min="0"
                        placeholder="Packing ₹"
                        className="h-7 px-2 text-xs border border-neutral-300 dark:border-neutral-700 rounded bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 text-right"
                        value={packagingCharge || ''}
                        onChange={(e) => setPackagingCharge(parseFloat(e.target.value) || 0)}
                      />
                      <input
                        type="number"
                        min="0"
                        placeholder="Service ₹"
                        className="h-7 px-2 text-xs border border-neutral-300 dark:border-neutral-700 rounded bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 text-right"
                        value={serviceCharge || ''}
                        onChange={(e) => setServiceCharge(parseFloat(e.target.value) || 0)}
                      />
                    </div>
                    <input
                      type="text"
                      placeholder="Bill note / remark (optional)"
                      className="w-full h-7 px-2 text-xs border border-neutral-300 dark:border-neutral-700 rounded bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100"
                      value={billNotes}
                      onChange={(e) => setBillNotes(e.target.value)}
                    />
                  </div>
                )}
              </div>
            )}

            {/* TOTALS BREAKDOWN */}
            <div className="space-y-1.5 pt-2 border-t border-neutral-100 dark:border-neutral-800 text-xs">
              <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
                <span>{tLang('pos.taxable_amount')}</span>
                <span className="font-semibold tabular-nums">{formatCurrency(computedInvoice.taxableTotalPaise)}</span>
              </div>

              {computedInvoice.taxTotalPaise > 0 && (
                isInterState ? (
                  <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
                    <span>{tLang('pos.igst')}</span>
                    <span className="font-semibold tabular-nums">{formatCurrency(computedInvoice.igstTotalPaise)}</span>
                  </div>
                ) : (
                  <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
                    <span>{tLang('pos.cgst_sgst')}</span>
                    <span className="font-semibold tabular-nums">
                      {formatCurrency(computedInvoice.cgstTotalPaise + computedInvoice.sgstTotalPaise)}
                    </span>
                  </div>
                )
              )}

              {computedInvoice.roundOffPaise !== 0 && (
                <div className="flex justify-between text-neutral-500">
                  <span>{tLang('pos.round_off')}</span>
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
                <span className="text-[10px] uppercase tracking-wider text-emerald-300 font-bold block">
                  {tLang('pos.grand_total')}
                </span>
                <span className="text-xs text-neutral-300 font-medium">
                  {billItems.length} {tLang('pos.items')}
                </span>
              </div>
              <div className="text-2xl sm:text-3xl font-bold tracking-tight text-white tabular-nums">
                {formatCurrency(computedInvoice.grandTotalPaise)}
              </div>
            </div>

            {/* CHECKOUT ACTION BUTTONS (Vibrant Emerald Primary CTA) */}
            <div className="space-y-2 pt-1">
              {isQuickBill ? (
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    variant="primary"
                    size="lg"
                    onClick={handleQuickCashCheckout}
                    disabled={billItems.length === 0}
                    className="w-full text-xs sm:text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
                  >
                    {tLang('pos.exact_cash')}
                  </Button>
                  <Button
                    variant="outline"
                    size="lg"
                    onClick={() => setIsPaymentModalOpen(true)}
                    disabled={billItems.length === 0}
                    className="w-full text-xs sm:text-sm font-bold bg-brand-700 hover:bg-brand-800 text-white border-brand-700"
                  >
                    {tLang('pos.split_upi')}
                  </Button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsPaymentModalOpen(true)}
                  disabled={billItems.length === 0}
                  className="w-full h-12 rounded-xl flex items-center justify-center gap-2 text-base font-bold shadow-md transition-all active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  <CreditCard className="w-5 h-5 text-white" />
                  <span>{tLang('pos.proceed_payment')}</span>
                  <ArrowRight className="w-4 h-4 ml-1" />
                </button>
              )}
            </div>
          </div>
        </div>

      {/* 3. MOBILE FLOATING CART ACTION BAR (<1024px) */}
      <div className="lg:hidden fixed bottom-14 left-0 right-0 z-30 bg-[#162d24] text-white px-4 py-2.5 shadow-xl border-t border-brand-800 flex items-center justify-between">
        <div>
          <span className="text-[10px] text-emerald-300 font-semibold uppercase block">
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
            className="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold flex items-center gap-1.5 transition-colors"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>Review Cart</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (billItems.length > 0) setIsPaymentModalOpen(true);
            }}
            disabled={billItems.length === 0}
            className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50 shadow-xs flex items-center gap-1"
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Pay Now</span>
          </button>
        </div>
      </div>

      {/* 4. MOBILE CART DRAWER (BOTTOM SHEET) */}
      <BottomSheet
        isOpen={isMobileCartOpen}
        onClose={() => setIsMobileCartOpen(false)}
        title={`Current Bill (${billItems.length} items)`}
      >
        <div className="space-y-4 max-h-[75vh] overflow-y-auto pb-4">
          {/* Cart items list in bottom sheet */}
          <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
            {billItems.length === 0 ? (
              <p className="py-8 text-center text-xs text-neutral-400">Cart is empty</p>
            ) : (
              computedInvoice.items.map((item) => (
                <div
                  key={item.id}
                  onTouchStart={(e) => {
                    swipeTouchStartXRef.current = e.touches[0]?.clientX ?? null;
                  }}
                  onTouchEnd={(e) => {
                    const startX = swipeTouchStartXRef.current;
                    const endX = e.changedTouches[0]?.clientX ?? null;
                    swipeTouchStartXRef.current = null;
                    if (startX !== null && endX !== null) {
                      if (startX - endX > 65) {
                        handleRemoveItem(item.id);
                      } else if (endX - startX > 65) {
                        handleUpdateItem(item.id, { quantity: item.quantity + 1 });
                      }
                    }
                  }}
                  className="py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <span className="font-semibold text-xs text-neutral-900 dark:text-neutral-100 block truncate">
                      {item.name}
                    </span>
                    <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      ₹{formatPaiseToRupeeString(item.unitPricePaise !== undefined ? item.unitPricePaise : toPaise(item.unitPrice || 0))}/{item.unit}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {(['kg', 'gm', 'ltr', 'ml', 'mtr'].includes(item.unit)) && (
                      <button
                        type="button"
                        onClick={() => setPriceToQtyItem(item)}
                        className="p-1.5 rounded text-neutral-500 dark:text-neutral-300 hover:text-emerald-600"
                        title="Calculate quantity from Rupees"
                      >
                        <Calculator className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <div className="flex items-center border border-neutral-300 dark:border-neutral-700 rounded-lg">
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateItem(item.id, {
                            quantity: Math.max(0.01, item.quantity - 1),
                          })
                        }
                        className={`${experienceMode === 'simple' ? 'w-11 h-11' : 'w-8 h-8'} flex items-center justify-center text-neutral-600 dark:text-neutral-300`}
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-8 text-center text-xs font-bold text-neutral-900 dark:text-neutral-100">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateItem(item.id, {
                            quantity: item.quantity + 1,
                          })
                        }
                        className={`${experienceMode === 'simple' ? 'w-11 h-11' : 'w-8 h-8'} flex items-center justify-center text-neutral-600 dark:text-neutral-300`}
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    <span className="font-bold text-xs tabular-nums min-w-[55px] text-right text-neutral-900 dark:text-neutral-100">
                      {formatCurrency(item.lineTotalPaise)}
                    </span>

                    <button
                      type="button"
                      onClick={() => handleRemoveItem(item.id)}
                      className="p-1 text-neutral-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Mobile Discount & Delivery Controls */}
          {experienceMode !== 'simple' && !isQuickBill && billItems.length > 0 && (
            <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-neutral-600 dark:text-neutral-400">{tLang('pos.overall_discount')}</span>
                <div className="flex items-center gap-1 w-28">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    placeholder="0"
                    className="w-full h-8 px-2 text-xs border border-neutral-300 dark:border-neutral-700 rounded bg-white dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 text-right"
                    value={billDiscountValue || ''}
                    onChange={(e) => setBillDiscountValue(parseFloat(e.target.value) || 0)}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setBillDiscountType(billDiscountType === 'percentage' ? 'fixed' : 'percentage')
                    }
                    className="px-2 h-8 rounded border border-neutral-300 dark:border-neutral-700 text-[10px] font-bold bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-100"
                  >
                    {billDiscountType === 'percentage' ? '%' : '₹'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Totals in bottom sheet */}
          <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 space-y-1.5 text-xs">
            <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
              <span>Taxable Total</span>
              <span className="font-semibold text-neutral-900 dark:text-neutral-100">{formatCurrency(computedInvoice.taxableTotalPaise)}</span>
            </div>
            <div className="flex justify-between text-neutral-600 dark:text-neutral-400">
              <span>GST Total</span>
              <span className="font-semibold text-neutral-900 dark:text-neutral-100">{formatCurrency(computedInvoice.taxTotalPaise)}</span>
            </div>
            <div className="p-3 rounded-xl bg-[#162d24] text-white flex justify-between items-center font-bold">
              <span>Grand Total</span>
              <span className="text-xl tabular-nums">
                {formatCurrency(computedInvoice.grandTotalPaise)}
              </span>
            </div>
          </div>

          <Button
            size="lg"
            variant="primary"
            fullWidth
            onClick={() => {
              setIsMobileCartOpen(false);
              setIsPaymentModalOpen(true);
            }}
            disabled={billItems.length === 0}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold h-12"
          >
            Proceed to Payment [F8]
          </Button>
        </div>
      </BottomSheet>

      {/* MODALS */}
      <CustomerSelectModal
        isOpen={isCustomerModalOpen}
        onClose={() => setIsCustomerModalOpen(false)}
        customers={customers}
        selectedCustomer={selectedCustomer}
        onSelectCustomer={(c) => {
          setSelectedCustomer(c);
          setIsCustomerModalOpen(false);
        }}
        onSaveNewCustomer={async (custData) => {
          const now = new Date().toISOString();
          const newId = await db.customers.add({
            ...custData,
            totalPurchases: 0,
            outstandingBalance: 0,
            createdAt: now,
            updatedAt: now,
          } as Customer);
          const created = {
            id: newId,
            ...custData,
            totalPurchases: 0,
            outstandingBalance: 0,
            createdAt: now,
            updatedAt: now,
          } as Customer;
          setSelectedCustomer(created);
          return created;
        }}
        onRepeatLastBill={(cust, items) => {
          pushUndoSnapshot(billItems);
          setSelectedCustomer(cust);
          setBillItems(
            items.map((it: any) => ({
              id: `repeat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              productId: it.productId,
              name: it.name,
              sku: it.sku,
              hsnSac: it.hsnSac,
              unit: it.unit,
              quantity: it.quantity,
              unitPrice: it.unitPrice,
              unitPricePaise: it.unitPricePaise,
              pricingType: it.pricingType || 'inclusive',
              discountType: it.discountType || 'percentage',
              discountValue: it.discountValue || 0,
              gstRate: it.gstRate || 0,
            }))
          );
          showToast(`Repeated last bill for ${cust.name}`, 'success');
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
        defaultPaymentMethod={settings.billing.defaultPaymentMethod || 'cash'}
        selectedCustomer={selectedCustomer}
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
          decimals={settings.billing.quantityDecimals ?? 3}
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

      {isDomainToolsOpen && (
        <React.Suspense fallback={null}>
          <DomainToolsModal
            isOpen={isDomainToolsOpen}
            onClose={() => setIsDomainToolsOpen(false)}
            grandTotalPaise={computedInvoice.grandTotalPaise}
            cartItems={computedInvoice.items.map((it) => ({
              productId: it.productId,
              name: it.name,
              quantity: it.quantity,
              unitPricePaise: it.unitPricePaise,
            }))}
            onApplyQuickItem={(name, priceRupees, qty, unit) =>
              handleAddCustomItem({
                name,
                unitPrice: priceRupees,
                quantity: qty,
                unit,
                gstRate: settings.tax.defaultGstRate || 0,
              })
            }
            onClearCartAfterSendToTable={() => {
              setBillItems([]);
              db.drafts.delete('current_draft');
            }}
            onLoadTableOrderToCart={(order) => {
              pushUndoSnapshot(billItems);
              setBillItems(
                order.items.map((ro) => ({
                  id: `tbl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  productId: ro.productId || undefined,
                  name: ro.name,
                  unit: 'pcs',
                  quantity: ro.quantity,
                  unitPrice: toRupees(ro.unitPricePaise),
                  unitPricePaise: ro.unitPricePaise,
                  pricingType: settings.tax.defaultPricingType || 'inclusive',
                  discountType: 'percentage',
                  discountValue: 0,
                  gstRate: settings.tax.defaultGstRate || 5,
                }))
              );
              showToast(`Loaded ${order.tableNumber} order to bill`, 'success');
            }}
          />
        </React.Suspense>
      )}

      {isQuotationsOpen && (
        <React.Suspense fallback={null}>
          <QuotationsModal
            isOpen={isQuotationsOpen}
            onClose={() => setIsQuotationsOpen(false)}
            onConvertToBill={async (q) => {
              pushUndoSnapshot(billItems);
              if (q.customerId) {
                const c = await db.customers.get(q.customerId);
                if (c) setSelectedCustomer(c);
              }
              setBillItems(
                q.items.map((it) => ({
                  id: `qt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  productId: it.productId,
                  name: it.name,
                  sku: it.sku,
                  hsnSac: it.hsnSac,
                  unit: it.unit,
                  quantity: it.quantity,
                  unitPrice: it.unitPrice,
                  unitPricePaise: it.unitPricePaise,
                  pricingType: it.pricingType,
                  discountType: it.discountType,
                  discountValue: it.discountValue,
                  gstRate: it.gstRate,
                }))
              );
              showToast(`Converted ${q.quoteNumber} to active bill`, 'success');
            }}
          />
        </React.Suspense>
      )}
    </div>
  );
};
