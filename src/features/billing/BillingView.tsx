import { validSeller, INDIAN_STATES } from '@/lib/calculations/gst';
import { allocateBatches } from '@/lib/calculations/batches';
import { verifiedWeight } from '@/lib/domain-packs/supermarket-pack';
import { FileText } from 'lucide-react';
import { scoped } from '@/lib/database/branch';
import { consumeRecipe } from '@/lib/calculations/recipe';
import { getExpiryAlertLevel } from '@/lib/domain-packs/pharmacy-pack';
import type { CheckoutSource } from '@/types/models';
import { settleCheckout } from '@/lib/domain-packs/checkout';
import { DEFAULT_PRINTER_SETTINGS } from '@/types/models';
import { printerService } from '@/lib/printing/printer-service';
import { calculatePayments } from '@/lib/calculations/payments';
import { useAuth } from '@/context/AuthContext';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/database/db';
import { Customer, HeldBill, Invoice, PaymentEntry, Product, TaxRate } from '@/types/models';
import { formatCurrency, toPaise, toRupees, formatPaiseToRupeeString, parseRupeesToPaise } from '@/lib/calculations/money';
import { calculateInvoice } from '@/lib/calculations/invoice-calculator';
import { determineIsInterState } from '@/lib/calculations/gst';
import { useSettings } from '@/context/SettingsContext';
import { useDomain } from '@/context/DomainContext';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { useToast } from '@/context/ToastContext';
import { playCartAdd, playHoldBill, playPaymentSuccess, playCashDrawer } from '@/lib/utils/sound';
import { createSearchMatcher } from '@/lib/utils/transliteration';
import { CustomerSelectModal } from './CustomerSelectModal';
import { CustomItemModal } from './CustomItemModal';
import { PaymentModal } from './PaymentModal';
import { InvoiceSuccessModal } from './InvoiceSuccessModal';
import { HeldBillsModal } from './HeldBillsModal';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { PriceToQtyModal } from './PriceToQtyModal';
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


export const BillingView: React.FC<BillingViewProps> = ({
  isQuickBill,
  onToggleQuickBill,
  onItemCountChange,
}) => {
  const { settings } = useSettings();
  const { t, activePack } = useDomain();
  const { t: tLang } = useTranslation();
  const { showToast } = useToast();

  const { isLocked, currentUser, securitySettings } = useAuth();
  const managerDiscount = currentUser?.role === 'cashier' && securitySettings.requireManagerForDiscounts !== false;
  const managerPrice = currentUser?.role === 'cashier' && securitySettings.requireManagerForPriceOverride !== false;
  // Bound the number of complete records held while building the POS search index.
  const catalogue = useLiveQuery(() => db.transaction('r', db.products, async () => {
    const rows: Product[] = [];
    let after: number | undefined;
    while (true) {
      const query = after === undefined ? db.products.toCollection() : db.products.where('id').above(after);
      const page: Product[] = await query.limit(1000).toArray();
      for (const product of page) {
        if (!product.isActive) continue;
        // Recipes, descriptions and purchase costs are read at the write boundary.
        const { recipe, description, costPrice, costPricePaise, ...sale } = product;
        rows.push(sale);
      }
      if (page.length < 1000) break;
      after = page[page.length - 1].id!;
    }
    return rows;
  }), []);
  const products = catalogue ?? [];
  const productsById = useMemo(() => new Map(products.map(p => [p.id, p])), [catalogue]);
  const heldBillsCount = useLiveQuery(() => db.heldBills.count(), []) || 0;

  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [placeOfSupply, setPlaceOfSupply] = useState(settings.tax.sellerState);

  const [billItems, setBillItems] = useState<RawBillItem[]>([]);
  const prescriptionRequired = activePack.id === 'pharmacy-retail' && billItems.some(item =>
    productsById.get(item.productId)?.domainFields?.scheduleH);
  const [selectedCartItemId, setSelectedCartItemId] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<RawBillItem[][]>([]);
  const [lastRemovedItem, setLastRemovedItem] = useState<{ item: RawBillItem; index: number } | null>(null);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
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

  const experienceMode = settings.billing.experienceMode || 'standard';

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
  const [savingQuote, setSavingQuote] = useState(false);
  const [isQuotationsOpen, setIsQuotationsOpen] = useState(false);
  const [isListeningVoice, setIsListeningVoice] = useState(false);
  const [loyaltyPointsRedeemed, setLoyaltyPointsRedeemed] = useState(0);

  const handleVoiceSearch = () => {
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast(tLang('ui.voice_search_is_not_supported_in_this_browser'), 'info');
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
        showToast(tLang('ui.could_not_capture_voice_input_try_again_or_ty'), 'warning');
      };
      rec.onend = () => setIsListeningVoice(false);
      rec.start();
    } catch {
      setIsListeningVoice(false);
      showToast(tLang('ui.voice_search_unavailable_on_this_device'), 'info');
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

  const [checkoutSource, setCheckoutSource] = useState<CheckoutSource>();
  const [draftReady, setDraftReady] = useState(false);
  const revision = useRef<string | undefined>(undefined);
  const skipAutosave = useRef(false);
  const [draftConflict, setDraftConflict] = useState(false);

  // Called inside the same write transaction as the cart change or invoice.
  async function checkDraft(expected: string | undefined, requireCart = false) {
    const saved = await db.drafts.get('current_draft');
    if ((saved?.revision ?? saved?.savedAt) !== expected || (requireCart && !saved?.data?.billItems?.length)) {
      setDraftConflict(true);
      throw new Error(tLang('draft.changed'));
    }
  }

  useEffect(() => {
    if (!draftReady || draftConflict) return;
    if (skipAutosave.current) {
      skipAutosave.current = false;
      return;
    }
    const hasData = billItems.length || selectedCustomer || billNotes || deliveryCharge ||
      packagingCharge || serviceCharge || billDiscountValue;
    const expected = revision.current;
    if (!hasData && !expected) return;
    const next = hasData ? crypto.randomUUID() : undefined;
    // Dexie queues writes on the same table. Each edit depends on its predecessor.
    revision.current = next;
    void db.transaction('rw', db.drafts, async () => {
      await checkDraft(expected);
      if (!next) return db.drafts.delete('current_draft');
      await db.drafts.put({
        id: 'current_draft', revision: next, savedAt: new Date().toISOString(),
        data: {
          billItems, selectedCustomer, billDiscountType, billDiscountValue, deliveryCharge,
          packagingCharge, serviceCharge, billNotes, checkoutSource, loyaltyPointsRedeemed, autoRoundOff,
        },
      });
    }).catch(() => {
      setDraftConflict(true);
      showToast(tLang('draft.changed'), 'error');
    });
  }, [
    draftReady,
    checkoutSource,
    loyaltyPointsRedeemed,
    autoRoundOff,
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
    let active = true;
    const loadDraft = async () => {
      try {
        const draft = await db.drafts.get('current_draft');
        if (!active) return;
        revision.current = draft?.revision ?? draft?.savedAt;
        skipAutosave.current = true;
        setDraftConflict(false);
        setUndoStack([]);
        setLastRemovedItem(null);
        setCheckoutSource(draft?.data?.checkoutSource);
        setLoyaltyPointsRedeemed(draft?.data?.loyaltyPointsRedeemed ?? 0);
        setAutoRoundOff(draft?.data?.autoRoundOff ?? true);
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
        return;
      }
      setDraftReady(true);
    };
    loadDraft();

    const onDraftUpdated = () => {
      loadDraft();
    };
    window.addEventListener('pocketbill:draft-updated', onDraftUpdated);
    return () => {
      active = false;
      window.removeEventListener('pocketbill:draft-updated', onDraftUpdated);
    };
  }, []);

  // Keyboard shortcut listeners (F2, F4, F6, F8, Ctrl+Enter)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented || e.isComposing || isLocked || !draftReady ||
        document.querySelector('dialog[open], [data-command-palette]') ||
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
        if (billItems.length > 0) openCheckout();
      } else if (e.ctrlKey && e.key === 'Enter') {
        e.preventDefault();
        if (billItems.length > 0) openCheckout();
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
    checkoutSource, selectedCustomer, billNotes, billDiscountType, billDiscountValue, serviceCharge,
    packagingCharge, deliveryCharge, loyaltyPointsRedeemed, autoRoundOff, undoStack,
    billItems, settings, catalogue, placeOfSupply, draftConflict, managerDiscount,
    selectedCartItemId,
    isLocked,
    draftReady,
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

  const committing = useRef(false);
  const checkoutIssue = (() => {
    if (draftConflict) return tLang('draft.changed');
    if (managerDiscount && ((billDiscountValue > 0 && !loyaltyPointsRedeemed) || billItems.some(item => item.discountValue > 0)))
      return tLang('manager.required');
    if (!computedInvoice.validDiscounts) return tLang('pos.discount') + ' · ' + tLang('checkout.limit');
    if (!Number.isSafeInteger(computedInvoice.grandTotalPaise) || computedInvoice.grandTotalPaise <= 0) return tLang('checkout.positive');
    if (settings.tax.gstEnabled && (!validSeller(settings.business.state, settings.business.gstin) ||
      settings.tax.sellerState !== settings.business.state || !INDIAN_STATES.some(s => s.name === placeOfSupply)))
      return tLang('nav.settings') + ' · ' + tLang('ui.gstin_state_code');
    if (settings.billing.trackInventory && !settings.billing.allowNegativeStock) {
      const totals = new Map<number, number>();
      for (const item of billItems) {
        if (!item.productId) continue;
        const product = productsById.get(item.productId);
        if (!product?.trackInventory) continue;
        const qty = (totals.get(item.productId) ?? 0) + item.quantity / (item.isLooseUnit && item.packSize ? item.packSize : 1);
        if (qty > product.stockQuantity + 1e-9) return product.name + ' · ' + tLang('notice.insufficient_stock_available_quantity') + ' ' + product.stockQuantity;
        totals.set(item.productId, qty);
      }
    }
    return '';
  })();
  function openCheckout() {
    if (checkoutIssue) return showToast(checkoutIssue, 'error');
    setIsPaymentModalOpen(true);
  }

  // Calculate customer savings vs MRP using integer paise
  const totalSavingsPaise = computedInvoice.items.reduce((acc, it) => {
    const p = productsById.get(it.productId);
    const mrpPaise = p?.mrpPaise !== undefined ? p.mrpPaise : toPaise(it.mrp ?? p?.mrp ?? 0);
    const unitPaise = it.unitPricePaise !== undefined ? it.unitPricePaise : toPaise(it.unitPrice || 0);
    if (mrpPaise > unitPaise) {
      return acc + Math.round((mrpPaise - unitPaise) * it.quantity);
    }
    return acc;
  }, 0);

  // Unique categories
  const categories = useMemo(() => {
    return ['all', 'favorites', ...Array.from(new Set(products.filter((p) => p.isActive).map((p) => p.category || 'General')))];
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
    // Search query (handles multiplier syntax like 5*sugar)
    let q = productSearch.toLowerCase().trim();
    const multMatch = q.match(/^(\d+(?:\.\d+)?)\s*[*xX]\s*(.+)$/);
    if (multMatch) {
      q = multMatch[2].trim();
    }
    const matches = createSearchMatcher(q);
    const result = products.filter((p) => {
      if (!p.isActive) return false;
      if (selectedCategory === 'favorites' && !p.isFavorite) return false;
      if (selectedCategory !== 'all' && selectedCategory !== 'favorites' && (p.category || 'General') !== selectedCategory) {
        return false;
      }

      // Stock filter
      if (stockFilter === 'in_stock') {
        if (p.trackInventory && p.stockQuantity <= 0) return false;
      } else if (stockFilter === 'low_stock') {
        if (!p.trackInventory || p.stockQuantity <= 0 || p.stockQuantity > (p.lowStockThreshold ?? 5)) {
          return false;
        }
      }

      if (!q) return true;

      return (
        matches(p.name) ||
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
  const batchProductIds = useLiveQuery(async () => activePack.id === 'pharmacy-retail'
    ? new Set(await db.medicineBatches.orderBy('productId').uniqueKeys())
    : undefined, [activePack.id]);

  const handleAddProduct = (product: Product, customQty?: number) => {
    if (!product.isActive) {
      showToast(tLang('common.inactive'), 'warning');
      return;
    }
    if (activePack.id === 'pharmacy-retail' &&
        !(product.trackInventory && product.id && batchProductIds?.has(product.id)) &&
        getExpiryAlertLevel(String(product.domainFields?.expiryDate ?? '')).level === 'expired') {
      showToast(product.name + ' · ' + tLang('service.expired'), 'error');
      return;
    }
    const qtyToAdd = customQty !== undefined ? customQty : quickBillMultiplier;

    if (!Number.isFinite(qtyToAdd) || qtyToAdd <= 0) {
      showToast(tLang('common.error'), 'warning');
      return;
    }
    const inCart = billItems.reduce((total, line) => line.productId === product.id ? total + line.quantity : total, 0);
    // Negative stock check
    if (
      settings.billing.trackInventory &&
      !settings.billing.allowNegativeStock &&
      product.trackInventory &&
      product.stockQuantity + 1e-9 < inCart + qtyToAdd
    ) {
      showToast(`${tLang('notice.insufficient_stock_available_quantity')}: ${product.name} · ${product.stockQuantity}`, 'warning');
      return;
    }

    playCartAdd(settings.ui.soundEffects);
    pushUndoSnapshot(billItems);

    setBillItems((prev) => {
      const existingIdx = prev.findIndex((it) => it.productId === product.id);
      if (existingIdx >= 0) {
        const copy = [...prev];
        const existing = copy[existingIdx];
        copy[existingIdx] = { ...existing, quantity: existing.quantity + qtyToAdd };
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
    return true;
  };

  const addProductRef = useRef(handleAddProduct);
  addProductRef.current = handleAddProduct;

  useEffect(() => {
    if (!draftReady) return;
    try {
      const pending = sessionStorage.getItem(scoped('pb_pending_product'));
      if (pending) {
        sessionStorage.removeItem(scoped('pb_pending_product'));
        const product = JSON.parse(pending) as Product;
        addProductRef.current(product);
      }
    } catch {}

    const onAddProductEvent = (e: Event) => {
      const custom = e as CustomEvent<Product>;
      if (custom.detail) {
        try { sessionStorage.removeItem(scoped('pb_pending_product')); } catch {}
        addProductRef.current(custom.detail);
      }
    };
    window.addEventListener('pocketbill:add-product', onAddProductEvent);
    return () => window.removeEventListener('pocketbill:add-product', onAddProductEvent);
  }, [draftReady]);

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
    playCartAdd(settings.ui.soundEffects);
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
    showToast(`${tLang('notice.added')}: ${itemData.name}`, 'success');
  };

  // Barcode / Enter key direct match with multiplier support (e.g. 5*sugar or 3*barcode)
  const addScaleLabel = (code: string) => {
    const scale = verifiedWeight(code);
    if (!scale) {
      showToast(tLang('ui.not_a_valid_13_digit_weighing_scale_barcode_m'), 'error');
      return false;
    }
    const matches = products.filter(p => p.isActive && (p.barcode === scale.itemCode || p.sku === scale.itemCode));
    const product = matches[0];
    const unit = product?.unit.toLowerCase();
    if (matches.length !== 1 || !['kg', 'gm', 'g'].includes(unit)) {
      showToast(tLang('notice.unknown_barcode') + ' · ' + scale.itemCode + ' (kg / g)', 'warning');
      return false;
    }
    return handleAddProduct(product, unit === 'kg' ? scale.weightKg : scale.weightGrams) === true;
  };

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

      if (activePack.id === 'supermarket-mart' && /^20[0-9]{11}$/.test(queryStr)) {
        if (addScaleLabel(queryStr)) setProductSearch('');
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
      if (handleAddProduct(matched)) showToast(`${tLang('notice.scanned')}: ${matched.name}`, 'success');
    } else if (activePack.id === 'supermarket-mart' && /^20[0-9]{11}$/.test(code)) {
      addScaleLabel(code);
    } else {
      showToast(`${tLang('notice.unknown_barcode')}: ${barcode}`, 'warning');
    }
  };

  const parkActiveBill = () => db.heldBills.add({
    heldAt: new Date().toISOString(),
    customerName: selectedCustomer?.name ?? tLang('pos.walk_in'),
    customerPhone: selectedCustomer?.phone,
    itemsCount: billItems.reduce((sum, item) => sum + item.quantity, 0),
    estimatedTotalPaise: computedInvoice.grandTotalPaise,
    cartData: {
      billItems, selectedCustomer, billDiscountType, billDiscountValue, deliveryCharge,
      packagingCharge, serviceCharge, billNotes, checkoutSource, loyaltyPointsRedeemed, autoRoundOff,
    },
  });

  const handleHoldCurrentBill = async () => {
    if (!billItems.length) {
      showToast(tLang('pos.cart_empty'), 'error');
      return;
    }
    try {
      const expected = revision.current;
      await db.transaction('rw', db.heldBills, db.drafts, async () => {
        await checkDraft(expected, true);
        await parkActiveBill();
        await db.drafts.delete('current_draft');
      });
      window.dispatchEvent(new CustomEvent('pocketbill:draft-updated'));
      playHoldBill(settings.ui.soundEffects);
      showToast(tLang('pos.parked'), 'success');
    } catch {
      showToast(tLang('common.error'), 'error');
    }
  };

  const handleResumeBill = async (bill: HeldBill) => {
    const id = bill.id;
    if (!id) throw new Error(tLang('common.no_records'));
    const expected = revision.current;
    await db.transaction('rw', db.heldBills, db.drafts, async () => {
      await checkDraft(expected);
      const stored = await db.heldBills.get(id);
      if (!stored || !Array.isArray(stored.cartData?.billItems)) throw new Error(tLang('common.no_records'));
      if (billItems.length) await parkActiveBill();
      await db.drafts.put({ id: 'current_draft', savedAt: new Date().toISOString(), data: stored.cartData });
      await db.heldBills.delete(id);
    });
    window.dispatchEvent(new CustomEvent('pocketbill:draft-updated'));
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
      showToast(tLang('ui.undid_last_cart_change'), 'info');
      return;
    }
    if (!lastRemovedItem) return;
    setBillItems((prev) => {
      const copy = [...prev];
      copy.splice(lastRemovedItem.index, 0, lastRemovedItem.item);
      return copy;
    });
    showToast(`${tLang('notice.restored')}: ${lastRemovedItem.item.name}`, 'success');
    setLastRemovedItem(null);
  };

  const handleRemoveItem = (id: string) => {
    const idx = billItems.findIndex((it) => it.id === id);
    if (idx >= 0) {
      const removed = billItems[idx];
      pushUndoSnapshot(billItems);
      const empty = billItems.length === 1;
      if (empty) {
        setDeliveryCharge(0);
        setPackagingCharge(0);
        setServiceCharge(0);
        setBillDiscountValue(0);
        setLoyaltyPointsRedeemed(0);
      }
      setLastRemovedItem({ item: removed, index: idx });
      setBillItems((prev) => prev.filter((it) => it.id !== id));
      showToast(`${tLang('notice.removed')}: ${removed.name}`, 'info', {
        actionLabel: tLang('btn.undo'),
        onAction: () => {
          if (empty) {
            setDeliveryCharge(deliveryCharge);
            setPackagingCharge(packagingCharge);
            setServiceCharge(serviceCharge);
            setBillDiscountValue(billDiscountValue);
            setLoyaltyPointsRedeemed(loyaltyPointsRedeemed);
          }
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

  const changeBillCustomer = (customer: Customer | null) => {
    if (loyaltyPointsRedeemed && customer?.id !== selectedCustomer?.id) {
      setLoyaltyPointsRedeemed(0);
      setBillDiscountValue(0);
    }
    setSelectedCustomer(customer);
  };

  const handleClearBill = () => {
    if (billItems.length === 0 || !window.confirm(tLang('form.discard'))) return;
    const prevItems = [...billItems];
    const prevCustomer = selectedCustomer;
    const prevDisc = billDiscountValue;
    pushUndoSnapshot(prevItems);
    setBillItems([]);
    setCheckoutSource(undefined);
    setLoyaltyPointsRedeemed(0);
    setSelectedCustomer(null);
    setBillDiscountValue(0);
    setDeliveryCharge(0);
    setPackagingCharge(0);
    setServiceCharge(0);
    setBillNotes('');
    showToast(tLang('ui.bill_cleared'), 'info', {
      actionLabel: tLang('btn.undo'),
      onAction: () => {
        setBillItems(prevItems);
        setCheckoutSource(checkoutSource);
        setSelectedCustomer(prevCustomer);
        setBillDiscountValue(prevDisc);
        setLoyaltyPointsRedeemed(loyaltyPointsRedeemed);
        setDeliveryCharge(deliveryCharge);
        setPackagingCharge(packagingCharge);
        setServiceCharge(serviceCharge);
        setBillNotes(billNotes);
      },
    });
  };

  // Finalize Invoice
  const handleFinalizeBill = async (payments: PaymentEntry[], cashTenderedPaise = 0, prescriber = '') => {
    if (committing.current || isFinalizingInvoice || isLocked) return false;
    if (checkoutIssue) { showToast(checkoutIssue, 'error'); return false; }
    if (billItems.length === 0) {
      showToast(tLang('pos.cart_empty'), 'error');
      return false;
    }

    const expectedDraft = revision.current;
    committing.current = true;
    setIsFinalizingInvoice(true);

    try {
      const now = new Date();
      const dateStr = now.toLocaleDateString('sv-SE');
      const timeStr = now.toTimeString().split(' ')[0];

      let invoiceNumber = '';
      const totalPaidPaise = payments
        .filter((p) => p.method !== 'credit')
        .reduce((acc, p) => acc + p.amountPaise, 0);
      const grandTotalPaise = computedInvoice.grandTotalPaise;

      let paymentStatus: Invoice['paymentStatus'] = 'unpaid';
      if (totalPaidPaise >= grandTotalPaise) paymentStatus = 'paid';
      else if (totalPaidPaise > 0) paymentStatus = 'partially_paid';

      const balanceDuePaise = Math.max(0, grandTotalPaise - totalPaidPaise);
      const { changeReturnedPaise } = calculatePayments({ grandTotalPaise, payments, cashTenderedPaise });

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
          db.scheduleHRegister, db.medicineBatches,
          db.runningOrders, db.diningTables, db.salonAppointments,
        ],
        async () => {
          await checkDraft(expectedDraft, true);
          const current = await db.settings.get('current');
          if (!current) throw new Error(tLang('nav.settings'));
          if (current.tax.gstEnabled !== settings.tax.gstEnabled || current.tax.sellerState !== settings.tax.sellerState ||
            current.business.state !== settings.business.state || current.business.gstin !== settings.business.gstin ||
            current.activeDomainPackId !== settings.activeDomainPackId) throw new Error(tLang('service.changed'));
          if (current.billing.requireCustomer && !selectedCustomer?.id) throw new Error(tLang('pos.customer_select'));
          if (billItems.some(item => !Number.isFinite(item.quantity) || item.quantity <= 0)) {
            throw new Error(tLang('checkout.positive'));
          }
          if (loyaltyPointsRedeemed) {
            const customer = selectedCustomer?.id && await db.customers.get(selectedCustomer.id);
            if (!customer || (customer.loyaltyPoints ?? 0) < loyaltyPointsRedeemed ||
                computedInvoice.billDiscountPaise !== loyaltyPointsRedeemed * 100) {
              throw new Error(tLang('checkout.points'));
            }
          }
          const { prefix, nextNumber, padLength } = current.invoice;
          invoiceNumber = prefix + String(nextNumber).padStart(padLength, '0');
          await db.settings.update('current', { 'invoice.nextNumber': nextNumber + 1 });
          if (checkoutSource && !await settleCheckout(checkoutSource, invoiceNumber, now.toISOString())) {
            throw new Error(tLang('service.changed'));
          }
          invoiceToSave = {
            checkoutSource,
            invoiceNumber,
            date: dateStr,
            time: timeStr,
            createdAt: now.toISOString(),
            updatedAt: now.toISOString(),
            status: 'finalized',
            loyaltyPointsEarned: selectedCustomer?.id ? Math.floor(grandTotalPaise / 10000) : 0,
            loyaltyPointsRedeemed,

            customerId: selectedCustomer?.id,
            customerName: selectedCustomer ? selectedCustomer.name : tLang('pos.walk_in'),
            customerPhone: selectedCustomer?.phone,
            customerGstin: selectedCustomer?.gstin,
            customerAddress: selectedCustomer?.address,
            placeOfSupply,
            isInterState,

            items: computedInvoice.items.map(line => ({ ...line })),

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

          if (current.activeDomainPackId === 'restaurant-qsr' && current.billing.trackInventory) {
            for (const line of invoiceToSave.items) {
              if (!line.productId) continue;
              const dish = await db.products.get(line.productId);
              if (!dish?.recipe?.length) continue;
              line.recipeCostPaise = await consumeRecipe(dish, line.quantity, invoiceNumber, now.toISOString(),
                current.billing.allowNegativeStock, tLang('recipe.invalid'),
                (name, available) => tLang('checkout.stock', { name, available }));
            }
          }
          const rawLines = new Map(billItems.map(item => [item.id, item]));
          for (const line of invoiceToSave.items) {
            if (!line.productId) continue;
            const raw = rawLines.get(line.id);
            line.isLooseUnit = raw?.isLooseUnit;
            line.packSize = raw?.packSize;
            const product = await db.products.get(line.productId);
            const unitCost = product?.costPricePaise ?? (product?.costPrice == null ? undefined : toPaise(product.costPrice));
              const units = line.quantity / (raw?.isLooseUnit && raw.packSize ? raw.packSize : 1);
              line.saleCostPaise = line.recipeCostPaise ?? (unitCost == null ? null : Math.round(unitCost * units));
              if (!current.billing.trackInventory || !product?.trackInventory) {
              line.stockQuantitySold = 0;
              continue;
            }
            const quantity = raw?.isLooseUnit && raw.packSize && raw.packSize > 1
              ? Number((line.quantity / raw.packSize).toFixed(4)) : line.quantity;
            if (quantity <= 0) throw new Error(tLang('checkout.positive'));
            line.stockQuantitySold = quantity;
            if (current.activeDomainPackId === 'pharmacy-retail') {
              line.allocations = await allocateBatches(line.productId, quantity, dateStr.slice(0, 7),
                product.name + ' · ' + tLang('service.batch') + ' · ' + tLang('notice.insufficient_stock_available_quantity'));
            }
          }
          const invoiceId = await db.invoices.add(invoiceToSave!);
          if (invoiceToSave) {
            (invoiceToSave as Invoice).id = invoiceId;
          }

          for (const item of invoiceToSave.items) {
            if (item.productId) {
              const prod = await db.products.get(item.productId);
              if (!prod || !prod.isActive) throw new Error(item.name + ' · ' + tLang('common.inactive'));
              if (current.billing.trackInventory && prod.trackInventory) {
                const stockDelta = item.stockQuantitySold!;
                const prev = prod.stockQuantity;
                const updated = Number((prev - stockDelta).toFixed(4));
                if (updated < 0 && !current.billing.allowNegativeStock) {
                  throw new Error(tLang('checkout.stock', { name: prod.name, available: prev }));
                }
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
              }
              if (current.activeDomainPackId === 'pharmacy-retail') {
                const expiry = String(prod.domainFields?.expiryDate ?? '');
                if (!item.allocations?.length && getExpiryAlertLevel(expiry, now).level === 'expired') {
                  throw new Error(prod.name + ' · ' + tLang('service.expired'));
                }
                if (prod.domainFields?.scheduleH) {
                  if (!selectedCustomer?.id) throw new Error(tLang('pos.customer_select'));
                  if (!prescriber.trim()) throw new Error(tLang('service.doctor'));
                  if (!item.allocations?.length && !prod.domainFields.batchNumber) throw new Error(prod.name + ' · ' + tLang('service.batch'));
                  const lots = item.allocations ?? [{ batchNumber: String(prod.domainFields.batchNumber), quantity: item.quantity }];
                  for (const lot of lots) await db.scheduleHRegister.add({
                    date: dateStr, patientName: selectedCustomer.name, patientPhone: selectedCustomer.phone,
                    doctorName: prescriber.trim(), medicineName: prod.name,
                    batchNumber: lot.batchNumber, quantity: item.allocations ? Number((item.quantity * lot.quantity / item.stockQuantitySold!).toFixed(4)) : item.quantity,
                    unit: item.unit, invoiceNumber, createdAt: now.toISOString(),
                  });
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
            if (!cust) throw new Error(tLang('pos.customer_select'));
            if (cust) {
              const prevBalancePaise = cust.outstandingBalancePaise !== undefined
                ? cust.outstandingBalancePaise
                : toPaise(cust.outstandingBalance || 0);
              const newBalancePaise = prevBalancePaise + creditAmountPaise;
              if (cust.creditLimitPaise && cust.creditLimitPaise > 0 && newBalancePaise > cust.creditLimitPaise) {
                throw new Error(tLang('checkout.credit_limit'));
              }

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

      revision.current = undefined;
      playPaymentSuccess(settings.ui.soundEffects);
      playCashDrawer(settings.ui.soundEffects);
      showToast(`${tLang('notice.invoice_finalized')}: ${invoiceNumber}`, 'success');

      setBillItems([]);
      setSelectedCustomer(null);
      setBillDiscountValue(0);
      setDeliveryCharge(0);
      setPackagingCharge(0);
      setServiceCharge(0);
      setBillNotes('');
      setLoyaltyPointsRedeemed(0);

      setCheckoutSource(undefined);
      setFinalizedInvoice(invoiceToSave!);
      // Printing is independent of the committed sale. A printer error must never retry billing.
      if (settings.printer?.autoPrintOnFinalize ?? settings.billing.autoPrintAfterFinalize) {
        void printerService.printInvoice(
          invoiceToSave!, settings.business, settings.invoice, settings.printer ?? DEFAULT_PRINTER_SETTINGS
        ).then(result => {
          if (!result.success) showToast(result.message || tLang('common.error'), 'error');
        }).catch(() => showToast(tLang('common.error'), 'error'));
      }
      setUndoStack([]);
      setLastRemovedItem(null);
      return true;
    } catch (e: any) {
      console.error('Invoice finalization failed:', e);
      showToast(tLang('common.error') + ' · ' + e.message, 'error');
      return false;
    } finally {
      committing.current = false;
      setIsFinalizingInvoice(false);
    }
  };

  // Quick 1-click Cash Checkout for Quick Bill Mode
  const handleQuickCashCheckout = async () => {
    if (billItems.length === 0) {
      showToast(tLang('ui.cart_is_empty'), 'error');
      return;
    }
    if (prescriptionRequired) {
      openCheckout();
      return;
    }
    const cashPayment: PaymentEntry = {
      id: `p-${Date.now()}`,
      method: 'cash',
      amountPaise: computedInvoice.grandTotalPaise,
      date: new Date().toLocaleDateString('sv-SE'),
    };
    await handleFinalizeBill([cashPayment], computedInvoice.grandTotalPaise);
  };

  const saveQuotation = async () => {
    if (!billItems.length) return setIsQuotationsOpen(true);
    if (savingQuote) return;
    if (loyaltyPointsRedeemed) return showToast(tLang('checkout.points'), 'error');
    setSavingQuote(true);
    try {
      const now = new Date();
      const date = now.toLocaleDateString('sv-SE');
      const quoteNumber = 'QT-' + date.replace(/-/g, '') + '-' + now.getTime().toString(36).toUpperCase();
      await db.quotations.add({
        quoteNumber, date, customerId: selectedCustomer?.id, customerName: selectedCustomer?.name,
        customerPhone: selectedCustomer?.phone, items: computedInvoice.items.map((line, index) => ({
          ...line, isLooseUnit: billItems[index]?.isLooseUnit, packSize: billItems[index]?.packSize,
        })),
        grandTotalPaise: computedInvoice.grandTotalPaise, notes: billNotes || undefined,
        adjustments: { billDiscountType, billDiscountValue, deliveryCharge, packagingCharge, serviceCharge, autoRoundOff },
        status: 'open', createdAt: now.toISOString(), updatedAt: now.toISOString(),
      });
      showToast(tLang('notice.quotation_saved') + ' · ' + quoteNumber, 'success');
    } catch { showToast(tLang('common.error'), 'error'); }
    finally { setSavingQuote(false); }
  };

  return (
    <div className="checkout-workspace h-full w-full flex flex-col lg:flex-row overflow-hidden bg-surface">
      {/* 1. MOBILE TOP STATUS TOOLBAR (<lg) */}
      <div className="lg:hidden bg-surface-raised border-b border-border p-2.5 flex items-center justify-between gap-2 shrink-0">
        <button
          onClick={() => setIsCustomerModalOpen(true)}
          className="flex-1 flex items-center gap-2 px-2.5 h-9 rounded-lg border border-border-strong bg-surface-subtle text-xs font-semibold truncate"
          title={tLang('ui.select_customer_for_billing_f4')}
        >
          <User className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
          <span className="truncate">
            {selectedCustomer ? selectedCustomer.name : tLang('pos.walk_in')}
          </span>
          {selectedCustomer?.phone && (
            <span className="text-[10px] text-neutral-400">
              ({selectedCustomer.phone})
            </span>
          )}
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {!billItems.length && <button type="button" className="grid h-10 w-10 place-items-center rounded-lg border border-border"
            title={tLang('ui.open_saved_quotations')} onClick={() => setIsQuotationsOpen(true)}><FileText size={17} /></button>}
          <Button
            size="sm"
            variant="outline"
            onClick={handleHoldCurrentBill}
            disabled={billItems.length === 0}
            className="h-9 px-2 text-xs"
            title={tLang('ui.park_current_bill_and_serve_next_customer_f6')}
          >
            <PauseCircle className="w-3.5 h-3.5 text-amber-600" />
            <span className="hidden sm:inline">{tLang('ui.hold')}</span>
          </Button>

          <button
            onClick={() => setIsHeldBillsOpen(true)}
            className={`flex items-center gap-1 px-2 h-9 rounded-lg border text-xs font-semibold ${
              heldBillsCount > 0
                ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 text-amber-800 dark:text-amber-300'
                : 'bg-surface-subtle border-border-strong text-neutral-600 dark:text-neutral-300'
            }`}
            title={tLang('ui.view_parked_bills')}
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
              title={tLang('ui.clear_current_bill')}
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* 2. LEFT PANE: PRODUCT DISCOVERY & CATALOGUE */}
      <div className="catalogue-workspace min-h-0 flex-1 min-w-0 overflow-hidden">
        <div className="catalogue-tools">
            {/* Search, Scan, Custom Item & Grid/List Toggle */}
            <div className="catalogue-search">
              <div className="relative min-w-0 flex-1">
                <Input
                  data-workspace-search
                  aria-label={tLang('pos.search_placeholder')}
                  className="pr-14"
                  ref={searchInputRef}
                  prefixText={<Search className="w-4 h-4 text-content-muted" />}
                  placeholder={tLang('pos.search_placeholder')}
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
                  title={tLang('ui.voice_search')}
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
                title={tLang('ui.camera_barcode_scanner')}
              >
                <Camera className="w-3.5 h-3.5 text-neutral-600 dark:text-neutral-300" />
                <span className="hidden sm:inline">{tLang('pos.camera')}</span>
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsCustomItemOpen(true)}
                className="shrink-0 h-9"
                title={tLang('ui.add_custom_item_not_in_catalogue')}
              >
                <Plus className="w-3.5 h-3.5 mr-1" />
                <span className="hidden sm:inline">{tLang('pos.custom')}</span>
              </Button>

              {/* Quick Multiplier Pills (1x, 2x, 5x, 10x) */}
              <div className="hidden xl:flex items-center border border-border rounded-lg p-0.5 bg-surface-subtle h-9">
                {[1, 2, 5, 10].map((mult) => (
                  <button
                    key={mult}
                    type="button"
                    onClick={() => setQuickBillMultiplier(mult)}
                    className={`px-2 py-1 text-[11px] font-bold rounded-md transition-colors ${
                      quickBillMultiplier === mult
                        ? 'bg-brand-700 text-white shadow-sm'
                        : 'text-neutral-600 dark:text-neutral-300 hover:bg-border/60 hover:text-content'
                    }`}
                    title={`Next item add multiplier: ${mult}x`}
                  >
                    {mult}x
                  </button>
                ))}
              </div>

              {/* Active Pack Tools Button */}
              {activePack.id !== 'temple-trust' && <Button
                variant="outline"
                size="sm"
                onClick={() => setIsDomainToolsOpen(true)}
                className="shrink-0 h-9 text-xs"
                title={tLang('ui.open_industry_pack_tools')}
              >
                <Package className="w-3.5 h-3.5 sm:mr-1 text-emerald-700 dark:text-emerald-400" />
                <span className="hidden xl:inline">{tLang('ui.tools')}</span>
              </Button>}

              {/* Grid / List Layout Toggle */}
              <div className="hidden sm:flex items-center border border-border-strong rounded-lg p-0.5 bg-surface-subtle h-9">
                <button
                  type="button"
                  onClick={() => setCatalogueLayout('grid')}
                  className={`p-1.5 rounded-md ${
                    catalogueLayout === 'grid'
                      ? 'bg-surface-raised text-brand-700 dark:text-brand-300 shadow-sm'
                      : 'text-neutral-500'
                  }`}
                  title={tLang('ui.grid_view')}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setCatalogueLayout('list')}
                  className={`p-1.5 rounded-md ${
                    catalogueLayout === 'list'
                      ? 'bg-surface-raised text-brand-700 dark:text-brand-300 shadow-sm'
                      : 'text-neutral-500'
                  }`}
                  title={tLang('ui.list_view')}
                >
                  <List className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Category Filter Chips with Left/Right Scroll Controls (prevents clipping) */}
            <div className="catalogue-categories">
              <button
                type="button"
                onClick={() => handleScrollCategories('left')}
                className="hidden sm:flex items-center justify-center w-7 h-7 rounded-full bg-surface-raised border border-border shadow-sm text-neutral-500 hover:text-content shrink-0 mr-1.5 z-10"
                title={tLang('ui.scroll_categories_left')}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div
                ref={categoryScrollRef}
                className="category-options"
              >
                {categories.map((cat) => {
                  const isSelected = selectedCategory === cat;
                  const isFav = cat === 'favorites';
                  const label = isFav ? tLang('pos.favourites') : cat === 'all' ? tLang('pos.all_products') : cat;
                  return (
                    <button
                      key={cat}
                      aria-pressed={isSelected}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(cat);
                        setCurrentPage(1);
                      }}
                      className={`px-3 py-1.5 rounded-lg font-medium transition-colors shrink-0 capitalize ${
                        isSelected
                          ? 'bg-accent text-accent-text font-bold shadow-sm'
                          : 'bg-surface-subtle text-content-muted hover:bg-border/60 hover:text-content'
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
                className="hidden sm:flex items-center justify-center w-7 h-7 rounded-full bg-surface-raised border border-border shadow-sm text-neutral-500 hover:text-content shrink-0 ml-1.5 z-10"
                title={tLang('ui.scroll_categories_right')}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Product Catalogue Sub-Toolbar: Stock filters, Sort & Visible Count */}
            <div className="catalogue-filters">
              <span className="catalogue-count" aria-live="polite">
                {totalDisplayProducts.toLocaleString()} {tLang('pos.items')}
              </span>

              {/* Stock Filter Pills & Sort Selector */}
              <div className="flex items-center gap-2">
                <div className="flex items-center rounded-lg border border-border p-0.5 bg-surface-subtle text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setStockFilter('all');
                      setCurrentPage(1);
                    }}
                    className={`px-2 py-0.5 rounded font-medium ${
                      stockFilter === 'all'
                        ? 'bg-surface-raised text-content shadow-sm'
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
                        ? 'bg-surface-raised text-emerald-700 dark:text-emerald-300 shadow-sm'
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
                        ? 'bg-surface-raised text-amber-700 dark:text-amber-300 shadow-sm'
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
                  className="bg-surface-raised border border-border rounded-lg py-1 px-2 text-[11px] font-medium text-neutral-700 dark:text-neutral-300 focus:ring-1 focus:ring-brand-500"
                >
                  <option value="popular">{tLang('pos.popular_first')}</option>
                  <option value="name_asc">{tLang('pos.name_az')}</option>
                  <option value="price_asc">{tLang('pos.price_low_high')}</option>
                  <option value="price_desc">{tLang('pos.price_high_low')}</option>
                  <option value="stock_desc">{tLang('ui.highest_stock')}</option>
                </select>
              </div>
            </div>
          </div>

        {/* Scrollable Product Catalogue Grid Body (Takes full available height) */}
        <div className="catalogue-results">
          {!catalogue ? <p role="status" className="p-6 text-sm text-content-muted">{tLang('ui.loading_catalogue')}</p> : totalDisplayProducts === 0 ? (
            <div className="p-10 text-center rounded-xl bg-surface-raised border border-dashed border-border max-w-md mx-auto my-6">
              <Package className="w-10 h-10 text-neutral-300 dark:text-neutral-600 mx-auto mb-2" />
              <p className="font-semibold text-xs text-neutral-700 dark:text-neutral-300">
                {productSearch.trim() ? `No matches for “${productSearch.trim()}”` : selectedCategory === 'favorites' ? 'No favourites in this view' : selectedCategory !== 'all' || stockFilter !== 'all' ? 'No items match these filters' : 'No active items to sell'}
              </p>
              <p className="text-[11px] text-neutral-500 mt-1 max-w-xs mx-auto">
                {productSearch || selectedCategory !== 'all' || stockFilter !== 'all' ? (
                  <button type="button" className="font-semibold text-accent underline" onClick={() => {
                    setProductSearch('');
                    setSelectedCategory('all');
                    setStockFilter('all');
                  }}>{tLang('ui.show_all_active_items')}</button>
                ) : 'Add an active item in the catalogue to make it available here.'}
              </p>
            </div>
          ) : catalogueLayout === 'grid' ? (
            /* Responsive Grid filling available width: 2, 3, 4, 5 columns */
            <div className="catalogue-grid">
                {paginatedProducts.map((p) => {
                  const cartItem = billItems.find((it) => it.productId === p.id);
                  const isOutOfStock = p.trackInventory && p.stockQuantity <= 0;
                  const isLowStock =
                    p.trackInventory && p.stockQuantity > 0 && p.stockQuantity <= (p.lowStockThreshold ?? 5);
                  const canAdd = !isOutOfStock || settings.billing.allowNegativeStock;

                  return (
                    <button
                      key={p.id}
                      type="button"
                      data-in-bill={Boolean(cartItem)}
                      disabled={!canAdd}
                      onClick={() => handleAddProduct(p)}
                      className={`relative p-3 rounded-md border text-left flex flex-col justify-between transition-colors group min-w-0 min-h-28 ${
                        cartItem
                          ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/60 ring-2 ring-emerald-500 shadow-sm'
                          : 'border-border bg-surface-raised hover:border-emerald-400 dark:hover:border-emerald-500 hover:shadow-sm'
                      } ${!canAdd ? 'opacity-50 cursor-not-allowed' : 'active:scale-[0.98]'}`}
                    >
                      {/* Cart Quantity Badge if in cart */}
                      {cartItem && (
                        <span className="catalogue-quantity">
                          ×{cartItem.quantity}
                        </span>
                      )}

                      <div className="space-y-1.5">
                        {/* Avatar & Stock Status */}
                        <div className="flex items-center justify-between">
                          <span className="truncate pr-2 text-xs font-medium text-content-muted">{p.sku || p.category}</span>

                          {/* Stock status indicator pill */}
                          {p.trackInventory ? (
                            isOutOfStock ? (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300">
                                {tLang('ui.out')}
                              </span>
                            ) : isLowStock ? (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300">
                                {tLang('ui.low')}{p.stockQuantity})
                              </span>
                            ) : (
                              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                                {p.stockQuantity} {p.unit}
                              </span>
                            )
                          ) : null}
                        </div>

                        {/* Product Name (3-line wrap without truncation) */}
                        <span className="font-semibold text-xs sm:text-sm text-content line-clamp-3 leading-snug block">
                          {p.name}
                        </span>
                      </div>

                      {/* Pricing and Unit */}
                      <div className="catalogue-price">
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
              <div className="divide-y divide-border max-h-[540px] overflow-y-auto rounded-lg border border-border">
                {paginatedProducts.map((p) => {
                  const cartItem = billItems.find((it) => it.productId === p.id);
                  const isOutOfStock = p.trackInventory && p.stockQuantity <= 0;
                  const canAdd = !isOutOfStock || settings.billing.allowNegativeStock;

                  return (
                    <div
                      key={p.id}
                      className={`p-3 flex items-center justify-between hover:bg-surface-subtle/60 transition-colors ${
                        cartItem ? 'bg-emerald-50/40 dark:bg-emerald-950/20' : ''
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">

                        <div className="truncate">
                          <span className="font-semibold text-xs sm:text-sm text-content block truncate">
                            {p.name}
                          </span>
                          <span className="text-[11px] text-neutral-400 flex items-center gap-2">
                            <span>{p.category}</span>
                            {p.trackInventory && (
                              <span>{tLang('ui.stock')} {p.stockQuantity} {p.unit}</span>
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
              <div className="flex items-center justify-between pt-2 border-t border-border text-xs text-neutral-500">
                <span>
                  {tLang('ui.page')} {currentPage} of {totalPages}
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="px-2.5 py-1 rounded border border-border disabled:opacity-40 hover:bg-surface-subtle"
                  >
                    {tLang('ui.previous')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className="px-2.5 py-1 rounded border border-border disabled:opacity-40 hover:bg-surface-subtle"
                  >
                    {tLang('ui.next')}
                  </button>
                </div>
              </div>
            )}
        </div>
      </div>

      {/* 3. RIGHT PANE: DEDICATED DESKTOP POS CART & CHECKOUT TERMINAL */}
      <div className="checkout-receipt hidden lg:flex shrink-0 flex-col h-full bg-surface-raised border-l border-border overflow-hidden">
        {/* Pinned Cart Top Header */}
        <div className="receipt-header">
          <div className="receipt-title"><h2>{checkoutSource ? billNotes || tLang('nav.new_bill') : tLang('nav.new_bill')}</h2>
            <span>{settings.invoice.prefix}{String(settings.invoice.nextNumber).padStart(settings.invoice.padLength, '0')}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <button
              onClick={() => setIsCustomerModalOpen(true)}
              className="flex-1 flex items-center gap-2 px-2.5 h-9 rounded-lg border border-border-strong bg-surface-raised text-xs font-semibold hover:border-emerald-500 transition-colors truncate"
              title={tLang('ui.select_customer_for_billing_f4')}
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
              {!settings.tax.gstEnabled ? <Badge variant="brand" size="xs">{tLang('checkout.nonGst')}</Badge> : isInterState ? (
                <Badge variant="warning" size="xs">{tLang('pos.igst')}</Badge>
              ) : (
                <Badge variant="brand" size="xs">CGST+SGST</Badge>
              )}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                size="xs"
                variant="outline"
                onClick={handleHoldCurrentBill}
                disabled={billItems.length === 0}
                className="gap-1 h-7 text-xs font-medium"
                title={tLang('ui.park_bill_f6')}
              >
                <PauseCircle className="w-3.5 h-3.5 text-amber-600" />
                <span>{tLang('ui.hold_f6')}</span>
              </Button>

              <button
                onClick={() => setIsHeldBillsOpen(true)}
                className={`flex items-center gap-1 px-2 h-7 rounded-md border text-xs font-semibold transition-colors ${
                  heldBillsCount > 0
                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                    : 'bg-surface-raised border-border-strong text-neutral-600 dark:text-neutral-300'
                }`}
                title={tLang('ui.view_parked_bills')}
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
                onClick={saveQuotation}
                className="flex items-center gap-1 px-2 h-7 rounded-md border border-border-strong bg-surface-raised text-neutral-600 dark:text-neutral-300 text-xs font-semibold hover:bg-surface-subtle"
                title={billItems.length > 0 ? tLang('quote.save') : tLang('ui.open_saved_quotations')}
              >
                <span>{billItems.length > 0 ? tLang('quote.save') : tLang('ui.quotations')}</span>
              </button>
              {billItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => setIsQuotationsOpen(true)}
                  className="px-1.5 h-7 rounded-md border border-border-strong bg-surface-raised text-neutral-600 dark:text-neutral-300 text-[11px] font-semibold hover:bg-surface-subtle"
                  title={tLang('ui.open_saved_quotations')}
                >
                  {tLang('ui.list')}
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
                  className="p-1 rounded text-neutral-400 hover:text-rose-600 hover:bg-surface-subtle"
                  title={tLang('ui.clear_bill')}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Scrollable Cart Items List */}
        <div className="receipt-lines flex-1 overflow-y-auto p-3 divide-y divide-border">
              {billItems.length === 0 ? (
                <div className="receipt-empty">
                  <ShoppingBag className="w-9 h-9 mx-auto mb-2 opacity-40 text-neutral-400" />
                  <p className="font-semibold text-xs text-neutral-600 dark:text-neutral-300">
                    {tLang('pos.cart_empty')}
                  </p>
                  <button type="button" className="mt-2 text-xs font-semibold text-primary-600" onClick={() => searchInputRef.current?.focus()}>
                    {tLang('common.search')} <kbd>F2</kbd>
                  </button>
                </div>
              ) : (
                computedInvoice.items.map((item) => {
                  const product = productsById.get(item.productId);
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
                          <span className="font-semibold text-xs text-content block leading-tight">
                            {item.name}
                          </span>

                          <div className="flex items-center gap-2 text-[11px] text-neutral-500 mt-0.5">
                            {settings.billing.allowPriceEditing && !managerPrice ? (
                              <div className="flex items-center gap-0.5">
                                <span>₹</span>
                                <input
                                  type="number"
                                  step="0.01"
                                  className="w-16 h-5 px-1 text-xs border border-border-strong rounded bg-surface-raised font-medium"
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
                              <span className="px-1 py-0.2 bg-surface-subtle text-[10px] rounded text-neutral-500">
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
                              className="mt-1 w-full h-6 px-1.5 text-[11px] rounded border border-border bg-surface-raised text-content"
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
                              className="p-1 rounded text-neutral-400 hover:text-emerald-700 dark:hover:text-emerald-400 hover:bg-surface-subtle"
                              title={tLang('ui.calculate_quantity_from_rupees')}
                            >
                              <Calculator className="w-3.5 h-3.5" />
                            </button>
                          )}

                          <div className="flex items-center border border-border-strong rounded-lg bg-surface-subtle overflow-hidden">
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateItem(item.id, {
                                  quantity: Math.max(0.01, item.quantity - 1),
                                })
                              }
                              className={`${experienceMode === 'simple' ? 'w-11 h-11' : 'w-7 h-7'} flex items-center justify-center text-neutral-600 dark:text-neutral-300 hover:bg-border/60 hover:text-content active:scale-95`}
                            >
                              <Minus className="w-3 h-3" />
                            </button>

                            <input
                              type="number"
                              step="any"
                              min="0.01"
                              className={`w-11 ${experienceMode === 'simple' ? 'h-11 text-sm' : 'h-7 text-xs'} text-center font-bold bg-transparent text-content focus:outline-none`}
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
                              className={`${experienceMode === 'simple' ? 'w-11 h-11' : 'w-7 h-7'} flex items-center justify-center text-neutral-600 dark:text-neutral-300 hover:bg-border/60 hover:text-content active:scale-95`}
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>

                          <div className="text-right min-w-[60px]">
                            <span className="font-bold text-xs text-content tabular-nums block">
                              {formatCurrency(item.lineTotalPaise)}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleRemoveItem(item.id)}
                            className="p-1 text-neutral-400 hover:text-rose-600 rounded transition-colors"
                            title={tLang('ui.remove_item')}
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
        <div className="receipt-totals shrink-0 border-t border-border space-y-2">
          {/* BILL ADJUSTMENTS (Discounts & Charges) */}
            {experienceMode !== 'simple' && !isQuickBill && (
              <div className="space-y-2 pt-2 border-t border-border text-xs">
                {/* Overall Discount */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-content-muted flex items-center gap-1">
                    <Percent className="w-3.5 h-3.5" />
                    {tLang('pos.overall_discount')}
                  </span>
                  <div className="flex items-center gap-1 w-28">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      placeholder="0"
                      className="w-full h-7 px-2 text-xs border border-border-strong rounded bg-surface-raised text-right"
                      aria-label={tLang('pos.overall_discount')} aria-invalid={!computedInvoice.validDiscounts}
                    max={billDiscountType === 'percentage' ? 100 : undefined}
                    value={billDiscountValue || ''}
                      onChange={(e) => { setLoyaltyPointsRedeemed(0); setBillDiscountValue(parseFloat(e.target.value) || 0); }}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        {
                        if (loyaltyPointsRedeemed) {
                          setLoyaltyPointsRedeemed(0);
                          setBillDiscountValue(0);
                        }
                        setBillDiscountType(billDiscountType === 'percentage' ? 'fixed' : 'percentage');
                      }
                      }
                      className="px-1.5 h-7 rounded border border-border-strong text-[10px] font-bold bg-surface-subtle text-content"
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
                        showToast(`${tLang('notice.loyalty_points_redeemed')}: ${maxRedeem} · (-₹${maxRedeem})`, 'success');
                      }
                    }}
                    className="w-full py-1 px-2 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 text-[11px] font-semibold hover:bg-amber-100 dark:hover:bg-amber-950/50 text-left"
                  >
                    {tLang('ui.redeem')} {selectedCustomer.loyaltyPoints} {tLang('ui.loyalty_points')}{Math.min(selectedCustomer.loyaltyPoints || 0, Math.floor(computedInvoice.grandTotalPaise / 100))})
                  </button>
                )}

                {experienceMode === 'advanced' && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-content-muted flex items-center gap-1">
                        <Truck className="w-3.5 h-3.5" />
                        {tLang('pos.delivery_freight')}
                      </span>
                      <input
                        type="number"
                        min="0"
                        placeholder="₹0"
                        className="w-20 h-7 px-2 text-xs border border-border-strong rounded bg-surface-raised text-content text-right"
                        value={deliveryCharge || ''}
                        onChange={(e) => setDeliveryCharge(parseFloat(e.target.value) || 0)}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        min="0"
                        placeholder={tLang('ui.packing')}
                        className="h-7 px-2 text-xs border border-border-strong rounded bg-surface-raised text-content text-right"
                        value={packagingCharge || ''}
                        onChange={(e) => setPackagingCharge(parseFloat(e.target.value) || 0)}
                      />
                      <input
                        type="number"
                        min="0"
                        placeholder={tLang('ui.service')}
                        className="h-7 px-2 text-xs border border-border-strong rounded bg-surface-raised text-content text-right"
                        value={serviceCharge || ''}
                        onChange={(e) => setServiceCharge(parseFloat(e.target.value) || 0)}
                      />
                    </div>
                    <input
                      type="text"
                      placeholder={tLang('ui.bill_note_remark_optional')}
                      className="w-full h-7 px-2 text-xs border border-border-strong rounded bg-surface-raised text-content"
                      value={billNotes}
                      onChange={(e) => setBillNotes(e.target.value)}
                    />
                  </div>
                )}
              </div>
            )}

            {/* TOTALS BREAKDOWN */}
            <div className="space-y-1.5 pt-2 border-t border-border text-xs">
              <div className="flex justify-between text-content-muted">
                <span>{tLang('pos.taxable_amount')}</span>
                <span className="font-semibold tabular-nums">{formatCurrency(computedInvoice.taxableTotalPaise)}</span>
              </div>

              {computedInvoice.taxTotalPaise > 0 && (
                isInterState ? (
                  <div className="flex justify-between text-content-muted">
                    <span>{tLang('pos.igst')}</span>
                    <span className="font-semibold tabular-nums">{formatCurrency(computedInvoice.igstTotalPaise)}</span>
                  </div>
                ) : (
                  <div className="flex justify-between text-content-muted">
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
            <div className="receipt-total">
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
            <div className="checkout-actions">
              {isQuickBill ? (
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    variant="primary"
                    size="lg"
                    onClick={handleQuickCashCheckout}
                    disabled={billItems.length === 0 || Boolean(checkoutIssue) || isFinalizingInvoice}
                    className="w-full text-xs sm:text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm"
                  >
                    {tLang('pos.exact_cash')}
                  </Button>
                  <Button
                    variant="outline"
                    size="lg"
                    onClick={() => openCheckout()}
                    disabled={billItems.length === 0 || Boolean(checkoutIssue) || isFinalizingInvoice}
                    className="w-full text-xs sm:text-sm font-bold bg-brand-700 hover:bg-brand-800 text-white border-brand-700"
                  >
                    {tLang('pos.split_upi')}
                  </Button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => openCheckout()}
                  disabled={billItems.length === 0 || Boolean(checkoutIssue) || isFinalizingInvoice}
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
      <div hidden={!billItems.length} className="mobile-receipt lg:hidden fixed left-0 right-0 z-30 bg-accent text-accent-text px-4 py-2.5 shadow-xl border-t border-brand-800 flex items-center justify-between">
        <div>
          <span className="text-[10px] text-emerald-300 font-semibold uppercase block">
            {tLang('invoices.items')} · {billItems.length}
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
            <span>{tLang('ui.review_cart')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (billItems.length > 0) openCheckout();
            }}
            disabled={billItems.length === 0 || Boolean(checkoutIssue) || isFinalizingInvoice}
            className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50 shadow-sm flex items-center gap-1"
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>{tLang('ui.pay_now')}</span>
          </button>
        </div>
      </div>

      {/* 4. MOBILE CART DRAWER (BOTTOM SHEET) */}
      <BottomSheet
        isOpen={isMobileCartOpen}
        onClose={() => setIsMobileCartOpen(false)}
        title={tLang('ui.review_cart') + ' · ' + billItems.length}
      >
        <div className="phone-cart space-y-4 pb-4">
          {/* Cart items list in bottom sheet */}
          <div className="divide-y divide-border">
            {billItems.length === 0 ? (
              <p className="py-8 text-center text-xs text-neutral-400">{tLang('ui.cart_is_empty')}</p>
            ) : (
              computedInvoice.items.map((item) => (
                <div
                  key={item.id}
                  onTouchStart={(e) => {
                    const touch = e.touches[0];
                      swipeStart.current = e.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
                  }}
                  onTouchEnd={(e) => {
                    const start = swipeStart.current;
                      swipeStart.current = null;
                      const touch = e.changedTouches[0];
                      if (start && touch && Math.abs(touch.clientY - start.y) < 30) {
                        const startX = start.x;
                        const endX = touch.clientX;
                        if (startX - endX > 65) {
                        handleRemoveItem(item.id);
                      } else if (endX - startX > 65) {
                        handleUpdateItem(item.id, { quantity: item.quantity + 1 });
                      }
                    }
                  }}
                  className="cart-line py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <span className="font-semibold text-xs text-content block truncate">
                      {item.name}
                    </span>
                    <span className="text-[11px] text-content-muted">
                      ₹{formatPaiseToRupeeString(item.unitPricePaise !== undefined ? item.unitPricePaise : toPaise(item.unitPrice || 0))}/{item.unit}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {(['kg', 'gm', 'ltr', 'ml', 'mtr'].includes(item.unit)) && (
                      <button
                        type="button"
                        onClick={() => setPriceToQtyItem(item)}
                        className="p-1.5 rounded text-neutral-500 dark:text-neutral-300 hover:text-emerald-600"
                        title={tLang('ui.calculate_quantity_from_rupees')}
                      >
                        <Calculator className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <div className="flex items-center border border-border-strong rounded-lg">
                      <button
                        type="button"
                        disabled={item.quantity <= 1}
                          aria-label={'− ' + item.name}
                          onClick={() =>
                          handleUpdateItem(item.id, {
                            quantity: item.quantity > 1 ? Number((item.quantity - 1).toFixed(4)) : item.quantity,
                          })
                        }
                        className={`${experienceMode === 'simple' ? 'w-11 h-11' : 'w-8 h-8'} flex items-center justify-center text-neutral-600 dark:text-neutral-300`}
                      >
                        <Minus aria-label="−" className="w-3 h-3" />
                      </button>
                      <input type="number" inputMode="decimal" aria-label={tLang('ui.quantity') + ' ' + item.name}
                          key={item.quantity} defaultValue={item.quantity} min="0.0001" step="any"
                          className="w-16 bg-transparent text-center text-base font-semibold"
                          onFocus={e => e.target.select()}
                          onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                          onBlur={e => {
                            const quantity = e.target.valueAsNumber;
                            if (Number.isFinite(quantity) && quantity >= 0.0001 && quantity !== item.quantity) {
                              handleUpdateItem(item.id, { quantity: Number(quantity.toFixed(4)) });
                            } else e.target.value = String(item.quantity);
                          }} />
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateItem(item.id, {
                            quantity: item.quantity + 1,
                          })
                        }
                        className={`${experienceMode === 'simple' ? 'w-11 h-11' : 'w-8 h-8'} flex items-center justify-center text-neutral-600 dark:text-neutral-300`}
                      >
                        <Plus aria-label="+" className="w-3 h-3" />
                      </button>
                    </div>

                    <span className="font-bold text-xs tabular-nums min-w-[55px] text-right text-content">
                      {formatCurrency(item.lineTotalPaise)}
                    </span>

                    <button
                      type="button"
                      aria-label={tLang('btn.delete') + ' ' + item.name}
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
            <div className="pt-2 border-t border-border space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-content-muted">{tLang('pos.overall_discount')}</span>
                <div className="flex items-center gap-1 w-28">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    placeholder="0"
                    className="w-full h-8 px-2 text-xs border border-border-strong rounded bg-surface-raised text-content text-right"
                    aria-label={tLang('pos.overall_discount')} aria-invalid={!computedInvoice.validDiscounts}
                    max={billDiscountType === 'percentage' ? 100 : undefined}
                    value={billDiscountValue || ''}
                    onChange={(e) => { setLoyaltyPointsRedeemed(0); setBillDiscountValue(parseFloat(e.target.value) || 0); }}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      {
                        if (loyaltyPointsRedeemed) {
                          setLoyaltyPointsRedeemed(0);
                          setBillDiscountValue(0);
                        }
                        setBillDiscountType(billDiscountType === 'percentage' ? 'fixed' : 'percentage');
                      }
                    }
                    className="px-2 h-8 rounded border border-border-strong text-[10px] font-bold bg-surface-subtle text-content"
                  >
                    {billDiscountType === 'percentage' ? '%' : '₹'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {billItems.length > 0 && <details className="rounded-lg border border-border p-3 text-sm">
            <summary className="cursor-pointer font-semibold">{tLang('common.details')} · {tLang('ui.quotations')}</summary>
            <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
              {([
                ['pos.delivery_freight', deliveryCharge, setDeliveryCharge],
                ['ui.packing', packagingCharge, setPackagingCharge],
                ['ui.service', serviceCharge, setServiceCharge],
              ] as const).map(([label, value, set]) => (
                <label key={label} className="grid min-w-0 gap-1">{tLang(label)}
                  <input type="number" step="0.01" min="0" inputMode="decimal" value={value || ''}
                    placeholder="0.00" className="w-full rounded-md border border-border bg-surface p-2"
                    onChange={e => set(Math.max(0, e.target.valueAsNumber || 0))} />
                </label>
              ))}
              <label className="flex items-center gap-2"><input type="checkbox" checked={autoRoundOff}
                onChange={e => setAutoRoundOff(e.target.checked)} />{tLang('pos.round_off')}</label>
              <label className="col-span-full grid gap-1">{tLang('common.notes')}
                <input value={billNotes} className="rounded-md border border-border bg-surface p-2"
                  onChange={e => setBillNotes(e.target.value)} />
              </label>
              <Button type="button" className="col-span-full" variant="outline" disabled={savingQuote} onClick={saveQuotation}>
                {tLang('quote.save')}
              </Button>
            </div>
          </details>}
          {/* Totals in bottom sheet */}
          <div className="pt-2 border-t border-border space-y-1.5 text-xs">
            <div className="flex justify-between text-content-muted">
              <span>{tLang('ui.taxable_total')}</span>
              <span className="font-semibold text-content">{formatCurrency(computedInvoice.taxableTotalPaise)}</span>
            </div>
            <div className="flex justify-between text-content-muted">
              <span>{tLang('ui.gst_total')}</span>
              <span className="font-semibold text-content">{formatCurrency(computedInvoice.taxTotalPaise)}</span>
            </div>
            <div className="p-3 rounded-xl bg-accent text-accent-text flex justify-between items-center font-bold">
              <span>{tLang('pos.grand_total')}</span>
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
              openCheckout();
            }}
            disabled={billItems.length === 0 || Boolean(checkoutIssue) || isFinalizingInvoice}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold h-12"
          >{tLang('ui.pay_now')}</Button>
        </div>
      </BottomSheet>

      {/* MODALS */}
      <CustomerSelectModal
        isOpen={isCustomerModalOpen}
        onClose={() => setIsCustomerModalOpen(false)}
        selectedCustomer={selectedCustomer}
        onSelectCustomer={(c) => {
          changeBillCustomer(c);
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
          changeBillCustomer(created);
          return created;
        }}
        onRepeatLastBill={(cust, items) => {
          pushUndoSnapshot(billItems);
          changeBillCustomer(cust);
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
          showToast(`${tLang('notice.previous_bill_repeated_for_customer')}: ${cust.name}`, 'success');
        }}
      />

      <CustomItemModal
        isOpen={isCustomItemOpen}
        onClose={() => setIsCustomItemOpen(false)}
        onAddCustomItem={handleAddCustomItem}
      />

      {draftConflict && !isPaymentModalOpen && <button type="button" onClick={() => window.location.reload()}
        className="fixed inset-x-4 top-16 z-50 mx-auto max-w-md rounded-lg bg-rose-800 p-3 text-sm text-white">
        {tLang('draft.changed')}
      </button>}
      {!draftConflict && billItems.length > 0 && checkoutIssue && !isPaymentModalOpen && <div role="alert" className="fixed inset-x-4 top-16 z-40 mx-auto max-w-md rounded-lg bg-rose-800 p-2 text-center text-sm text-white pointer-events-none">{checkoutIssue}</div>}
      <PaymentModal
        isOpen={isPaymentModalOpen}
        onClose={() => setIsPaymentModalOpen(false)}
        grandTotalPaise={computedInvoice.grandTotalPaise}
        defaultPaymentMethod={settings.billing.defaultPaymentMethod || 'cash'}
        selectedCustomer={selectedCustomer}
        prescriptionRequired={prescriptionRequired}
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

      {isDomainToolsOpen && (
        <React.Suspense fallback={null}>
          <DomainToolsModal
            isOpen={isDomainToolsOpen}
            onClose={() => setIsDomainToolsOpen(false)}
            grandTotalPaise={computedInvoice.grandTotalPaise}
            cartItems={checkoutSource ? [] : computedInvoice.items.map((it) => ({
              productId: it.productId,
              name: it.name,
              quantity: it.quantity,
              unitPricePaise: it.unitPricePaise, unit: it.unit, gstRate: it.gstRate, pricingType: it.pricingType,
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
              window.dispatchEvent(new CustomEvent('pocketbill:draft-updated'));
            }}
            onScaleLabel={addScaleLabel}
            onLoadTableOrderToCart={() => window.dispatchEvent(new CustomEvent('pocketbill:draft-updated'))}
          />
        </React.Suspense>
      )}

      {isQuotationsOpen && (
        <React.Suspense fallback={null}>
          <QuotationsModal
            isOpen={isQuotationsOpen}
            onClose={() => setIsQuotationsOpen(false)}
            onConvertToBill={async (q) => {
              if (billItems.length || checkoutSource) {
                showToast(tLang('service.busy'), 'error');
                return false;
              }
              const customer = q.customerId ? await db.customers.get(q.customerId) : null;
              if (q.id) await db.quotations.update(q.id, { status: 'converted', updatedAt: new Date().toISOString() });
              changeBillCustomer(customer ?? null);
              setBillDiscountType(q.adjustments?.billDiscountType ?? 'percentage');
              setBillDiscountValue(q.adjustments?.billDiscountValue ?? 0);
              setDeliveryCharge(q.adjustments?.deliveryCharge ?? 0);
              setPackagingCharge(q.adjustments?.packagingCharge ?? 0);
              setServiceCharge(q.adjustments?.serviceCharge ?? 0);
              setAutoRoundOff(q.adjustments?.autoRoundOff ?? true);
              setLoyaltyPointsRedeemed(0);
              setUndoStack([]);
              setLastRemovedItem(null);
              setBillNotes(q.notes ?? '');
              setBillItems(
                q.items.map((it) => ({
                  isLooseUnit: it.isLooseUnit, packSize: it.packSize,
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
              showToast(`${tLang('notice.quotation_converted_to_bill')}: ${q.quoteNumber}`, 'success');
            }}
          />
        </React.Suspense>
      )}
    </div>
  );
};
