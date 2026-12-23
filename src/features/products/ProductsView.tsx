import { availablePortions, catalogLabel, duplicateDevice, recentSales } from '@/lib/domain-packs/catalog';
import { getExpiryAlertLevel } from '@/lib/domain-packs/pharmacy-pack';
import React, { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/database/db';
import { Product } from '@/types/models';
import { formatCurrency, formatPaiseToRupeeString, toPaise, toRupees } from '@/lib/calculations/money';
import { ProductModal } from './ProductModal';
import { StockAdjustModal } from './StockAdjustModal';
import { ProductImportModal } from './ProductImportModal';
import { BulkPriceUpdateModal } from './BulkPriceUpdateModal';
const PurchaseEntryModal = React.lazy(() =>
  import('./PurchaseEntryModal').then((m) => ({ default: m.PurchaseEntryModal }))
);
const BarcodeLabelModal = React.lazy(() =>
  import('./BarcodeLabelModal').then((m) => ({ default: m.BarcodeLabelModal }))
);
import { exportProductsToCsv } from '@/lib/export/csv-export';
import { DataTable, ColumnDef } from '@/components/ui/DataTable';
import { Button } from '@/components/ui/Button';
import { Badge, Pill } from '@/components/ui/Badge';
import { useToast } from '@/context/ToastContext';
import { useDomain } from '@/context/DomainContext';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { useAuth } from '@/context/AuthContext';
import { canViewCostPrice, canEditProductPrices, canAdjustStock } from '@/lib/security/permissions';
import {
  Plus,
  Upload,
  Star,
  Edit2,
  Trash2,
  Sliders,
  AlertTriangle,
  Package,
  Layers,
  CheckCircle2,
  XCircle,
} from 'lucide-react';

export const ProductsView: React.FC = () => {
  const { showToast } = useToast();
  const { t, activePack, overrides } = useDomain();
  const pharmacy = activePack.id === 'pharmacy-retail';
  const [expiryFilter, setExpiryFilter] = useState<'expired' | 'expiry' | null>(null);
  const { t: tLang } = useTranslation();
  const { currentUser } = useAuth();
  const allowCostView = canViewCostPrice(currentUser?.role);
  const allowPriceEdit = canEditProductPrices(currentUser?.role);
  const allowStockAdjust = canAdjustStock(currentUser?.role);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'low_stock' | 'out_of_stock'>('all');
  const [selectedProductIds, setSelectedProductIds] = useState<Set<string | number>>(new Set());

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [adjustingProduct, setAdjustingProduct] = useState<Product | null>(null);
  const [isBulkPriceModalOpen, setIsBulkPriceModalOpen] = useState(false);
  const [bulkPriceItems, setBulkPriceItems] = useState<Product[]>([]);
  const [isPurchaseModalOpen, setIsPurchaseModalOpen] = useState(false);
  const [labelProducts, setLabelProducts] = useState<Product[]>([]);

  const catalogue = useLiveQuery(() => db.products.toArray(), []);
  const products = catalogue ?? [];
  const tracksStock = products.some((product) => product.trackInventory);

  const [filtersOpen, setFiltersOpen] = useState(false);
  const [inactiveDays, setInactiveDays] = useState(0);
  const sales = useLiveQuery(async () => inactiveDays ? recentSales(inactiveDays) : undefined, [inactiveDays]);
  const restaurant = activePack.id === 'restaurant-qsr';
  const ingredients = useMemo(() => {
    const index = new Map<number, Product>();
    if (restaurant) for (const p of products) if (p.id) index.set(p.id, p);
    return index;
  }, [products, restaurant]);
  const attributes = (activePack.productFields ?? []).filter(field => field.visible !== false &&
    !overrides.hiddenProductFields.includes(field.key) &&
    !['barcode', 'sku', 'hsnSac', 'mrp', 'costPrice', 'batchNumber'].includes(field.key));

  // Categories
  const categories = useMemo(() => {
    return ['all', ...Array.from(new Set(products.map((p) => p.category || 'General')))];
  }, [products]);

  // Filtered dataset before table search/sort
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (inactiveDays && (sales?.days !== inactiveDays || !p.trackInventory || !p.isActive ||
        p.stockQuantity <= 0 || sales.sold.has(p.id!))) return false;
      const matchesCategory = selectedCategory === 'all' || (p.category || 'General') === selectedCategory;

      let matchesStock = true;
      if (stockFilter === 'low_stock') {
        matchesStock =
          p.trackInventory && p.stockQuantity <= (p.lowStockThreshold ?? 5) && p.stockQuantity > 0;
      } else if (stockFilter === 'out_of_stock') {
        matchesStock = p.trackInventory && p.stockQuantity <= 0;
      }

      if (pharmacy && expiryFilter) {
        const { level } = getExpiryAlertLevel(String(p.domainFields?.expiryDate ?? ''));
        if (expiryFilter === 'expired' ? level !== 'expired' : level === 'valid' || level === 'expired') return false;
      }
      return matchesCategory && matchesStock;
    });
  }, [products, selectedCategory, stockFilter, expiryFilter, pharmacy, inactiveDays, sales]);

  const handleSaveProduct = async (productData: Partial<Product>) => {
    try {
      const now = new Date().toISOString();
      const saved = await db.transaction('rw', db.products, async () => {
        if (activePack.id === 'electronics-mobile' && await duplicateDevice(productData, editingProduct?.id)) return false;
        if (editingProduct?.id) {
          if (!await db.products.update(editingProduct.id, { ...productData, updatedAt: now })) throw new Error();
        } else {
          await db.products.add({ ...productData, createdAt: now, updatedAt: now } as Product);
        }
        return true;
      });
      if (!saved) {
        showToast(tLang('catalog.duplicate'), 'error');
        return false;
      }
      showToast(tLang(editingProduct?.id ? 'notice.updated' : 'notice.product_added') + ' · ' + productData.name, 'success');
    } catch (e: any) {
      showToast(tLang('common.error'), 'error');
      return false;
    }
  };

  const handleDeleteProduct = async (product: Product) => {
    if (!product.id) return;
    if (window.confirm(`Are you sure you want to delete "${product.name}"?`)) {
      await db.products.delete(product.id);
      showToast(`${tLang('notice.deleted')}: ${product.name}`, 'info');
    }
  };

  const handleToggleFavorite = async (product: Product) => {
    if (!product.id) return;
    await db.products.update(product.id, { isFavorite: !product.isFavorite });
  };

  const handleAdjustStock = async (
    delta: number,
    type: 'manual_adjustment' | 'purchase' | 'damage',
    notes?: string
  ) => {
    if (!adjustingProduct?.id) return;
    const id = adjustingProduct.id;
    await db.transaction('rw', db.products, db.stockMovements, async () => {
      const product = await db.products.get(id);
      if (!product) throw new Error(tLang('common.no_records'));
      if (product.stockQuantity !== adjustingProduct.stockQuantity || product.unit !== adjustingProduct.unit ||
          !Number.isFinite(delta) || !delta) throw new Error(tLang('loss.changed'));
      const cost = product.costPricePaise ?? (product.costPrice == null ? undefined : toPaise(product.costPrice));
      const previousStock = product.stockQuantity;
      const newStock = Math.round((previousStock + delta) * 10000) / 10000;
      if (newStock < 0) throw new Error(tLang('checkout.stock', { name: product.name, available: previousStock }));
      const date = new Date().toISOString();
      await db.products.update(id, { stockQuantity: newStock, updatedAt: date });
      await db.stockMovements.add({
        productId: id, productName: product.name, change: delta, previousStock, newStock, type, notes, date,
        unit: product.unit,
        lossCostPaise: type === 'damage' && cost != null ? Math.round(-delta * cost) : undefined,
      });
    });

    showToast(`${tLang('notice.stock_updated')}: ${adjustingProduct.name}`, 'success');
  };

  // Bulk actions
  const handleBulkDelete = async (selected: Product[]) => {
    if (selected.length === 0) return;
    if (
      window.confirm(
        `Are you sure you want to delete ${selected.length} products? This cannot be undone.`
      )
    ) {
      const ids = selected.map((p) => p.id!).filter(Boolean);
      await db.products.bulkDelete(ids);
      setSelectedProductIds(new Set());
      showToast(`${tLang('notice.products_deleted')}: ${selected.length}`, 'info');
    }
  };

  const handleBulkToggleActive = async (selected: Product[]) => {
    if (selected.length === 0) return;
    for (const p of selected) {
      if (p.id) {
        await db.products.update(p.id, { isActive: !p.isActive });
      }
    }
    setSelectedProductIds(new Set());
    showToast(`${tLang('notice.product_status_changed')}: ${selected.length}`, 'success');
  };

  // Columns definition for DataTable
  const columns: ColumnDef<Product>[] = [
    {
      key: 'favorite',
      header: tLang('products.fav'),
      width: '48px',
      align: 'center',
      render: (p) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleToggleFavorite(p);
          }}
          className={`p-1 transition-colors ${p.isFavorite ? 'text-amber-500 fill-amber-500' : 'text-neutral-300 hover:text-amber-500'
            }`}
          title={p.isFavorite ? 'Remove from favorites' : 'Mark as favorite'}
        >
          <Star className={`w-4 h-4 ${p.isFavorite ? 'fill-amber-500' : ''}`} />
        </button>
      ),
    },
    {
      key: 'name',
      header: `${t('item', tLang('products.details'))}`,
      sortable: true,
      accessor: (p) => p.name,
      render: (p) => (
        <div className="space-y-0.5">
          <span className="font-semibold text-content block">
            {p.name}
          </span>
          <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-neutral-500">
            {p.sku && <span>SKU: {p.sku}</span>}
            {p.barcode && <span>{tLang('ui.barcode')} {p.barcode}</span>}
            {p.hsnSac && <span>{tLang('ui.hsn')} {p.hsnSac}</span>}
          </div>
        </div>
      ),
    },
    ...(restaurant ? [{
      key: 'portions', header: tLang('catalog.portions'), sortable: true,
      accessor: (p: Product) => availablePortions(p, ingredients) ?? '—',
    }] : []),
    ...attributes.map((field, index) => ({
      key: 'domain_' + field.key, header: catalogLabel(field, tLang), sortable: true,
      defaultVisible: index < (activePack.id === 'garments-apparel' ? 2 : 1) && !restaurant,
      accessor: (p: Product) => {
        const value = p.domainFields?.[field.key];
        return typeof value === 'boolean' ? tLang(value ? 'catalog.yes' : 'catalog.no') : value ?? '';
      },
    })),
    ...(pharmacy ? [{
      key: 'batchNumber', header: tLang('service.batch'), sortable: true,
      accessor: (product: Product) => String(product.domainFields?.batchNumber ?? ''),
      render: (product: Product) => {
        const expiry = String(product.domainFields?.expiryDate ?? '');
        const { level } = getExpiryAlertLevel(expiry);
        return <div className="grid gap-0.5 tabular-nums">
          <strong>{String(product.domainFields?.batchNumber || '—')}</strong>
          <span className={level === 'expired' ? 'text-red-600' : level === 'valid' ? 'text-content-muted' : 'text-amber-700'}>
            {expiry} {level === 'expired' && tLang('service.expired')}
          </span>
        </div>;
      },
    }] : []),
    {
      key: 'category',
      header: tLang('product.category'),
      sortable: true,
      accessor: (p) => p.category,
      render: (p) => (
        <span className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-surface-subtle text-neutral-700 dark:text-neutral-300 uppercase">
          {p.category || 'General'}
        </span>
      ),
    },
    {
      key: 'sellingPrice',
      header: tLang('products.price'),
      sortable: true,
      align: 'right',
      accessor: (p) => p.sellingPricePaise ?? Math.round(p.sellingPrice * 100),
      render: (p) => {
        const paise = p.sellingPricePaise ?? Math.round(p.sellingPrice * 100);
        return (
          <div className="text-right">
            <span className="font-bold text-content tabular-nums block">
              ₹{formatPaiseToRupeeString(paise)}
            </span>
            <span className="text-[10px] text-neutral-400">
              {p.pricingType === 'inclusive' ? 'Inc. Tax' : '+ Tax Excl'} /{p.unit}
            </span>
          </div>
        );
      },
    },
    {
      key: 'mrp',
      header: tLang('product.mrp'),
      sortable: true,
      align: 'right',
      accessor: (p) => p.mrpPaise ?? (p.mrp ? Math.round(p.mrp * 100) : 0),
      render: (p) => {
        const mPaise = p.mrpPaise ?? (p.mrp ? Math.round(p.mrp * 100) : undefined);
        const sPaise = p.sellingPricePaise ?? Math.round(p.sellingPrice * 100);
        return (
          <div className="text-right tabular-nums">
            {mPaise !== undefined ? (
              <span className={mPaise > sPaise ? 'text-content-muted' : 'text-content'}>
                ₹{formatPaiseToRupeeString(mPaise)}
              </span>
            ) : (
              <span className="text-neutral-300 dark:text-neutral-600">—</span>
            )}
          </div>
        );
      },
    },
    {
      key: 'costPrice',
      header: tLang('products.cost'),
      sortable: true,
      align: 'right',
      defaultVisible: false,
      accessor: (p) => (allowCostView ? (p.costPricePaise ?? (p.costPrice ? Math.round(p.costPrice * 100) : 0)) : 0),
      render: (p) => {
        if (!allowCostView) {
          return <div className="text-right text-neutral-400 text-[11px]">{tLang('ui.restricted')}</div>;
        }
        const cPaise = p.costPricePaise ?? (p.costPrice ? Math.round(p.costPrice * 100) : undefined);
        return (
          <div className="text-right tabular-nums text-content-muted">
            {cPaise !== undefined ? `₹${formatPaiseToRupeeString(cPaise)}` : '—'}
          </div>
        );
      },
    },
    {
      key: 'gstRate',
      header: tLang('products.tax_slab'),
      sortable: true,
      align: 'center',
      accessor: (p) => p.gstRate,
      render: (p) => (
        <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-surface-subtle text-content">
          {p.gstRate}%
        </span>
      ),
    },
    {
      key: 'stockQuantity',
      header: `${t('stock', tLang('products.stock_level'))}`,
      sortable: true,
      align: 'center',
      accessor: (p) => p.stockQuantity,
      render: (p) => {
        if (!p.trackInventory) {
          return <span className="text-[11px] text-neutral-400">{tLang('ui.not_tracked')}</span>;
        }

        const isOut = p.stockQuantity <= 0;
        const isLow = p.stockQuantity > 0 && p.stockQuantity <= (p.lowStockThreshold ?? 5);

        if (isOut) {
          return (
            <Pill variant="danger" size="sm" tabular>
              {tLang('products.out_of_stock')}
            </Pill>
          );
        }

        if (isLow) {
          return (
            <Pill variant="warning" size="sm" tabular>
              {tLang('products.low_stock')}: {p.stockQuantity} {p.unit}
            </Pill>
          );
        }

        return (
          <Pill variant="success" size="sm" tabular>
            {p.stockQuantity} {p.unit}
          </Pill>
        );
      },
    },
    {
      key: 'isActive',
      header: tLang('products.billing_status'),
      sortable: true,
      align: 'center',
      defaultVisible: false,
      accessor: (p) => (p.isActive ? tLang('common.active') : tLang('common.inactive')),
      render: (p) => (
        <Pill
          variant={p.isActive ? 'success' : 'neutral'}
          size="sm"
          className="text-xs font-semibold"
        >
          {p.isActive ? tLang('common.active') : tLang('common.inactive')}
        </Pill>
      ),
    },
    {
      key: 'actions',
      header: tLang('common.actions'),
      align: 'right',
      width: '120px',
      render: (p) => (
        <div className="flex items-center justify-end gap-1">
          {p.trackInventory && allowStockAdjust && (
            <button
              type="button"
              onClick={() => setAdjustingProduct(p)}
              className="p-1.5 rounded-md text-neutral-500 hover:text-brand-700 hover:bg-surface-subtle transition-colors"
              title={tLang('products.adjust_stock')}
            >
              <Sliders className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setEditingProduct(p);
              setIsModalOpen(true);
            }}
            className="p-1.5 rounded-md text-neutral-500 hover:text-brand-700 hover:bg-surface-subtle transition-colors"
            title={tLang('btn.edit')}
          >
            <Edit2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => handleDeleteProduct(p)}
            className="p-1.5 rounded-md text-neutral-400 hover:text-rose-600 hover:bg-surface-subtle transition-colors"
            title={tLang('btn.delete')}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ];

  if (!catalogue) return <p className="pb-page text-content-muted" role="status">{tLang('ui.loading_catalogue_1')}</p>;

  return (
    <div className="pb-page pb-20">
      {/* Executive Inventory KPI Strip */}
      {products.length > 0 && <div className={`grid grid-cols-2 gap-3 sm:gap-4 ${tracksStock ? 'lg:grid-cols-4' : ''}`}>
        <div className="pb-kpi gap-1.5">
          <span className="pb-label">{tLang('ui.total_products')}</span>
          <div className="text-2xl font-bold text-content tabular-nums">{products.length}</div>
          <span className="text-[11px] text-content-muted">{Math.max(0, categories.length - 1)} {tLang('ui.categories')}</span>
        </div>
        <div className="pb-kpi gap-1.5">
          <span className="pb-label">{tLang('ui.active_skus')}</span>
          <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {products.filter((p) => p.isActive).length}
          </div>
          <span className="text-[11px] text-content-muted">{tLang('ui.available_in_pos')}</span>
        </div>
        {tracksStock && <><div className="pb-kpi gap-1.5">
          <span className="pb-label">{tLang('products.low_stock')}</span>
          <div className="text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
            {products.filter((p) => p.trackInventory && (p.stockQuantity || 0) > 0 && (p.stockQuantity || 0) <= (p.lowStockThreshold ?? 5)).length}
          </div>
          <span className="text-[11px] text-content-muted">{tLang('ui.above_zero_at_or_below_reorder_level')}</span>
        </div>
        <div className="pb-kpi gap-1.5">
          <span className="pb-label">{tLang('products.out_of_stock')}</span>
          <div className="text-2xl font-bold text-rose-600 dark:text-rose-400 tabular-nums">
            {products.filter((p) => p.trackInventory && (p.stockQuantity || 0) <= 0).length}
          </div>
          <span className="text-[11px] text-content-muted">{tLang('ui.tracked_items_with_no_stock_left')}</span>
        </div></>}
      </div>}

      {products.length > 0 && <button type="button" aria-expanded={filtersOpen}
        className="flex w-full items-center gap-2 rounded-lg border border-border bg-surface-raised px-3 py-3 text-sm font-medium sm:hidden"
        onClick={() => setFiltersOpen(!filtersOpen)}>
        <Sliders size={16} className="text-accent" />{tLang('table.filters')}
        <span className="ml-auto tabular-nums text-content-muted">{filteredProducts.length} / {products.length}</span>
        <span aria-hidden="true">{filtersOpen ? '−' : '+'}</span>
      </button>}
      <div className={`${filtersOpen ? 'grid gap-3' : 'hidden'} sm:contents`}>
      {pharmacy && <div className="flex flex-wrap gap-2">
        {(['expired', 'expiry'] as const).map(key => <button key={key} type="button"
          aria-pressed={expiryFilter === key} onClick={() => setExpiryFilter(expiryFilter === key ? null : key)}
          className="rounded-md border border-border px-3 py-2 text-sm text-content aria-pressed:bg-accent aria-pressed:text-accent-text">
          {tLang('service.' + key)}
        </button>)}
      </div>}
      {/* Category & Stock Filter Bar */}
      {(categories.length > 2 || tracksStock || stockFilter !== 'all' || selectedCategory !== 'all') && <div className="flex flex-col lg:flex-row items-stretch sm:items-center justify-between gap-2.5 pb-card p-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-xs no-scrollbar">
          {categories.length > 5 ? <select className="max-w-full bg-surface-raised text-content border border-border rounded-md p-2"
            aria-label={tLang('product.category')} value={selectedCategory} onChange={e => setSelectedCategory(e.target.value)}>
            {categories.map(cat => <option key={cat} value={cat}>{cat === 'all' ? tLang('products.all_categories') : cat}</option>)}
          </select> : categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-colors shrink-0 whitespace-nowrap capitalize ${selectedCategory === cat
                  ? 'bg-accent text-accent-text shadow-sm'
                  : 'bg-surface-subtle text-content-muted hover:text-content hover:bg-border/60'
                }`}
            >
              {cat === 'all' ? tLang('products.all_categories') : cat}
            </button>
          ))}
        </div>

        {(tracksStock || stockFilter !== 'all') && <div className="flex items-center gap-1.5 shrink-0 overflow-x-auto pb-0.5 sm:pb-0 sm:justify-end no-scrollbar">
          <button
            type="button"
            onClick={() =>
              setStockFilter(stockFilter === 'low_stock' ? 'all' : 'low_stock')
            }
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors shrink-0 whitespace-nowrap ${stockFilter === 'low_stock'
                ? 'bg-amber-500/20 border-amber-500 text-amber-900 dark:text-amber-200 shadow-sm'
                : 'bg-surface-subtle border-border text-neutral-600 dark:text-neutral-300'
              }`}
          >
            <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
            <span>{tLang('products.low_stock')}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setStockFilter(stockFilter === 'out_of_stock' ? 'all' : 'out_of_stock')
            }
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors shrink-0 whitespace-nowrap ${stockFilter === 'out_of_stock'
                ? 'bg-rose-500/20 border-rose-500 text-rose-900 dark:text-rose-200 shadow-sm'
                : 'bg-surface-subtle border-border text-neutral-600 dark:text-neutral-300'
              }`}
          >
            <XCircle className="w-3.5 h-3.5 text-rose-500" />
            <span>{tLang('products.out_of_stock')}</span>
          </button>
        </div>}
      </div>}

      {tracksStock && !restaurant && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-medium text-content-muted">{tLang('catalog.dormant')}</span>
          {[7, 30].map(days => (
            <button key={days} type="button" aria-pressed={inactiveDays === days}
              className="rounded-md border border-border px-3 py-2 hover:bg-surface-subtle aria-pressed:bg-accent aria-pressed:text-accent-text"
              onClick={() => { setInactiveDays(inactiveDays === days ? 0 : days); setSelectedProductIds(new Set()); }}>
              {tLang(days === 7 ? 'invoices.last_7_days' : 'invoices.last_30_days')}
            </button>
          ))}
        </div>
      )}
      </div>
      {inactiveDays > 0 && sales?.days !== inactiveDays ? <p role="status">{tLang('common.loading')}</p> : (

      <DataTable<Product>
        data={filteredProducts}
        columns={columns.filter((column) => (tracksStock || column.key !== 'stockQuantity') && (allowCostView || column.key !== 'costPrice'))}
        keyExtractor={(p) => p.id!}
        searchPlaceholder={tLang('products.search_placeholder')}
        searchableFields={['name', 'sku', 'barcode', 'category', p => String(p.domainFields?.batchNumber ?? ''),
          ...attributes.map(field => (p: Product) => String(p.domainFields?.[field.key] ?? ''))]}
        initialSortKey="name"
        initialSortDirection="asc"
        selectable
        selectedIds={selectedProductIds}
        onSelectionChange={setSelectedProductIds}
        exportFileName="products_inventory"
        bulkActions={[
          {
            label: tLang('products.export_csv'),
            onClick: (items) => exportProductsToCsv(items),
          },
          {
            label: tLang('products.update_prices'),
            onClick: (items) => {
              setBulkPriceItems(items);
              setIsBulkPriceModalOpen(true);
            },
          },
          {
            label: tLang('ui.print_labels'),
            onClick: (items) => {
              setLabelProducts(items);
            },
          },
          {
            label: tLang('products.toggle_active'),
            onClick: handleBulkToggleActive,
          },
          {
            label: tLang('products.delete_selected'),
            variant: 'danger',
            onClick: handleBulkDelete,
          },
        ]}
        primaryAction={
          <div className="flex items-center gap-2">
            {allowStockAdjust && products.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsPurchaseModalOpen(true)}
                className="h-9 gap-1.5 text-xs"
                title={tLang('ui.record_purchase_bill_add_stock')}
              >
                <Layers className="w-3.5 h-3.5 text-emerald-600" />
                <span className="hidden sm:inline">{tLang('ui.purchase')}</span>
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsImportModalOpen(true)}
              className="h-9 gap-1.5 text-xs"
              title={tLang('products.import_csv')}
            >
              <Upload className="w-3.5 h-3.5 text-neutral-500" />
              <span className="hidden sm:inline">{tLang('products.import_csv')}</span>
            </Button>

            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setEditingProduct(null);
                setIsModalOpen(true);
              }}
              className="h-9 gap-1.5 text-xs font-semibold"
            >
              <Plus className="w-4 h-4" />
              <span>{tLang('products.add_product')}</span>
            </Button>
          </div>
        }
        emptyState={products.length ? {
          icon: Package,
          title: tLang('ui.no_items_match_these_filters'),
          description: tLang('ui.clear_the_filters_to_see_your_catalogue'),
          action: <Button size="sm" onClick={() => { setSelectedCategory('all'); setStockFilter('all'); setExpiryFilter(null); setInactiveDays(0); }}>{tLang('ui.clear_filters')}</Button>,
        } : {
          icon: Package,
          title: tLang('products.empty_title'),
          description: tLang('products.empty_desc'),
          action: (
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                setEditingProduct(null);
                setIsModalOpen(true);
              }}
            >
              <Plus className="w-4 h-4 mr-1.5" />
              <span>{tLang('products.add_first')}</span>
            </Button>
          ),
        }}
      />
      )}

      {/* Modals */}
      <ProductModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSave={handleSaveProduct}
        productToEdit={editingProduct}
      />

      {adjustingProduct && (
        <StockAdjustModal
          isOpen={!!adjustingProduct}
          onClose={() => setAdjustingProduct(null)}
          product={adjustingProduct}
          onAdjust={handleAdjustStock}
        />
      )}

      <ProductImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onImportComplete={() => {
          setIsImportModalOpen(false);
          showToast(tLang('ui.csv_import_completed_successfully'), 'success');
        }}
      />

      <BulkPriceUpdateModal
        isOpen={isBulkPriceModalOpen}
        onClose={() => {
          setIsBulkPriceModalOpen(false);
          setBulkPriceItems([]);
        }}
        selectedProducts={bulkPriceItems}
        onUpdated={(count) => {
          setSelectedProductIds(new Set());
          showToast(`${tLang('notice.selling_prices_updated')}: ${count}`, 'success');
        }}
      />

      {isPurchaseModalOpen && (
        <React.Suspense fallback={null}>
          <PurchaseEntryModal
            isOpen={isPurchaseModalOpen}
            onClose={() => setIsPurchaseModalOpen(false)}
            products={products}
          />
        </React.Suspense>
      )}

      {labelProducts.length > 0 && (
        <React.Suspense fallback={null}>
          <BarcodeLabelModal
            isOpen={labelProducts.length > 0}
            onClose={() => setLabelProducts([])}
            products={labelProducts}
          />
        </React.Suspense>
      )}
    </div>
  );
};
