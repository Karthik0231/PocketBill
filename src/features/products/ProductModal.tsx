import { catalogLabel } from '@/lib/domain-packs/catalog';
import { RecipeEditor } from './RecipeEditor';
import { DomainFields } from '@/components/ui/DomainFields';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/database/db';
import { useSettings } from '@/context/SettingsContext';
import React, { useState, useEffect } from 'react';
import { Product, TaxRate, UnitType } from '@/types/models';
import { STANDARD_GST_RATES } from '@/lib/calculations/gst';
import { parseRupeesToPaise, toRupees, toPaise } from '@/lib/calculations/money';
import { auditPriceChange } from '@/lib/security/permissions';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { ChevronDown, ChevronUp, Sliders, Star, Package } from 'lucide-react';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { useDomain } from '@/context/DomainContext';

interface ProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (product: Partial<Product>) => Promise<void | boolean>;
  productToEdit?: Product | null;
}

const COMMON_UNITS: { label: string; value: UnitType }[] = [
  { label: 'Pieces (pcs)', value: 'pcs' },
  { label: 'Kilograms (kg)', value: 'kg' },
  { label: 'Grams (gm)', value: 'gm' },
  { label: 'Litres (ltr)', value: 'ltr' },
  { label: 'Millilitres (ml)', value: 'ml' },
  { label: 'Packets (pkt)', value: 'pkt' },
  { label: 'Boxes (box)', value: 'box' },
  { label: 'Metres (mtr)', value: 'mtr' },
  { label: 'Hours (hr)', value: 'hr' },
];

export const ProductModal: React.FC<ProductModalProps> = ({
  isOpen,
  onClose,
  onSave,
  productToEdit,
}) => {
  const { t: tLang } = useTranslation();
  const { t: tDomain, activePack, overrides } = useDomain();
  const { settings } = useSettings();
  const fields = (activePack.productFields ?? []).filter((field) =>
    field.visible !== false && !overrides.hiddenProductFields.includes(field.key)
  );
  const required = (key: string) => fields.some((field) => field.key === key && field.required);
  const extraFields = fields.filter((field) => !['barcode', 'sku', 'hsnSac', 'mrp', 'costPrice', 'unitsPerPack'].includes(field.key));
  const [formData, setFormData] = useState<Partial<Product>>({
    name: '',
    sku: '',
    barcode: '',
    category: 'General',
    unit: 'pcs',
    sellingPrice: 0,
    costPrice: 0,
    gstRate: 0,
    pricingType: 'inclusive',
    hsnSac: '',
    stockQuantity: 0,
    lowStockThreshold: 5,
    description: '',
    isActive: true,
    isFavorite: false,
    trackInventory: settings.billing.trackInventory,
  });

  const categories = useLiveQuery(async () => {
    if (!isOpen) return [];
    return db.products.orderBy('category').uniqueKeys();
  }, [isOpen]) ?? [];
  const [dirty, setDirty] = useState(false);
  const dismiss = () => {
    if (!isSaving && (!dirty || window.confirm(tLang('form.discard')))) onClose();
  };
  const needsAdvanced = fields.some((field) =>
    field.required && ['barcode', 'sku', 'mrp', 'costPrice', 'hsnSac'].includes(field.key)
  );
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (productToEdit) {
      const sellPaise = productToEdit.sellingPricePaise !== undefined
        ? productToEdit.sellingPricePaise
        : toPaise(productToEdit.sellingPrice || 0);
      const mrpPaise = productToEdit.mrpPaise !== undefined
        ? productToEdit.mrpPaise
        : (productToEdit.mrp ? toPaise(productToEdit.mrp) : undefined);
      const costPaise = productToEdit.costPricePaise !== undefined
        ? productToEdit.costPricePaise
        : (productToEdit.costPrice ? toPaise(productToEdit.costPrice) : undefined);

      setFormData({
        ...productToEdit,
        sellingPrice: toRupees(sellPaise),
        sellingPricePaise: sellPaise,
        mrp: mrpPaise !== undefined ? toRupees(mrpPaise) : undefined,
        mrpPaise,
        costPrice: costPaise !== undefined ? toRupees(costPaise) : undefined,
        costPricePaise: costPaise,
      });
      setShowAdvanced(false);
      // Auto expand if product has advanced data filled
      if (productToEdit.barcode || productToEdit.hsnSac || costPaise || (productToEdit.gstRate && productToEdit.gstRate > 0)) {
        setShowAdvanced(true);
      }
    } else {
      setFormData({
        name: '',
        sku: '',
        barcode: '',
        category: 'General',
        unit: 'pcs',
        sellingPrice: 0,
        sellingPricePaise: 0,
        costPrice: 0,
        costPricePaise: 0,
        gstRate: 0,
        pricingType: 'inclusive',
        hsnSac: '',
        stockQuantity: 0,
        lowStockThreshold: 5,
        description: '',
        isActive: true,
        isFavorite: false,
        trackInventory: settings.billing.trackInventory,
      });
      setShowAdvanced(false);
    }
    setDirty(false);
    setErrors({});
  }, [productToEdit, isOpen]);

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (!formData.name?.trim()) errs.name = 'Product name is required';
    const sPaise = parseRupeesToPaise(formData.sellingPrice);
    if (sPaise < 0) {
      errs.sellingPrice = 'Valid selling price is required';
    }
    if (settings.billing.trackInventory && formData.trackInventory && !settings.billing.allowNegativeStock && (formData.stockQuantity ?? 0) < 0) {
      errs.stockQuantity = 'Stock cannot be negative';
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setIsSaving(true);
    try {
      if (formData.recipe?.length && activePack.id === 'restaurant-qsr') {
        const parts = await db.products.bulkGet(formData.recipe.map(line => line.productId));
        if (parts.some((p, index) => !p?.isActive || !p.trackInventory || p.recipe?.length || p.unit !== formData.recipe![index].unit)) {
          setErrors({ recipe: tLang('recipe.invalid') });
          return;
        }
      }
      const sPaise = parseRupeesToPaise(formData.sellingPrice);
      const cPaise = formData.costPrice ? parseRupeesToPaise(formData.costPrice) : undefined;
      const mPaise = formData.mrp ? parseRupeesToPaise(formData.mrp) : undefined;

      if (productToEdit && productToEdit.id) {
        const oldPaise = productToEdit.sellingPricePaise ?? toPaise(productToEdit.sellingPrice || 0);
        if (oldPaise !== sPaise) {
          auditPriceChange(formData.name || 'Product', oldPaise, sPaise);
        }
      }

      const saved = await onSave({
        ...formData,
        sellingPricePaise: sPaise,
        sellingPrice: toRupees(sPaise),
        costPricePaise: cPaise,
        costPrice: cPaise !== undefined ? toRupees(cPaise) : undefined,
        mrpPaise: mPaise,
        mrp: mPaise !== undefined ? toRupees(mPaise) : undefined,
        stockQuantity: Number(formData.stockQuantity) || 0,
        lowStockThreshold: Number(formData.lowStockThreshold ?? 5),
        gstRate: Number(formData.gstRate) as TaxRate,
      });
      if (saved !== false) onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={dismiss}
      title={productToEdit ? `${tLang('btn.edit')} ${tDomain('item')}` : `${tLang('btn.add')} ${tDomain('item')}`}
      maxWidth="lg"
    >
      <form onChange={() => setDirty(true)} onSubmit={handleSubmit} className="record-form space-y-4 text-xs">
        {/* 1. Essential Information */}
        <div className="space-y-3.5">
          <Input
            label={`${tLang('product.name')} *`}
            placeholder={tLang('ui.e_g_tata_salt_1kg_basmati_rice_etc')}
            value={formData.name || ''}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            error={errors.name}
            required
            autoFocus
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Input
              label={`${tLang('product.selling_price')} (₹) *`}
              type="number"
              step="0.01"
              min="0"
              prefixText="₹"
              placeholder="0.00"
              required
              value={formData.sellingPrice ?? ''}
              onChange={(e) => setFormData({ ...formData, sellingPrice: e.target.value as any })}
              error={errors.sellingPrice}
            />

            <div>
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1.5">
                {tLang('product.unit')}
              </label>
              <select
                aria-label={tLang('product.unit')}
                className="w-full rounded-lg border border-border-strong bg-surface-raised text-content text-xs h-10 px-3 focus:outline-none focus:ring-1 focus:ring-brand-500 font-medium"
                value={formData.unit || 'pcs'}
                onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
              >
                {COMMON_UNITS.map((u) => (
                  <option key={u.value} value={u.value}>
                    {u.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1.5">
                {tLang('product.category')}
              </label>
              <input
                type="text"
                aria-label={tLang('product.category')}
                list="categories-list"
                className="w-full rounded-lg border border-border-strong bg-surface-raised text-content text-xs h-10 px-3 focus:outline-none focus:ring-1 focus:ring-brand-500"
                value={formData.category || ''}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                placeholder={tLang('ui.e_g_grocery_snacks_dairy')}
              />
              <datalist id="categories-list">
                {categories.map((category) => <option key={String(category)} value={String(category)} />)}
              </datalist>
            </div>

            {settings.billing.trackInventory && (
              <div className="grid gap-2">
                <label className="flex items-center gap-2 font-semibold">
                  <input type="checkbox" disabled={!!formData.recipe?.length} checked={Boolean(formData.trackInventory)}
                    onChange={(event) => setFormData({ ...formData, trackInventory: event.target.checked })} />
                  {tLang('checkout.track')}
                </label>
                {formData.trackInventory && <Input
              step="0.0001"
              label={tLang('product.stock')}
              type="number"
              min={settings.billing.allowNegativeStock ? undefined : 0}
              placeholder="0"
              value={formData.stockQuantity ?? ''}
              onChange={(e) => setFormData({ ...formData, stockQuantity: parseFloat(e.target.value) || 0 })}
              error={errors.stockQuantity}
            />}
              </div>
            )}
          </div>
        </div>

        {activePack.id === 'restaurant-qsr' && settings.billing.trackInventory && (
          formData.trackInventory
            ? <p className="text-content-muted">{tLang('recipe.switch')}</p>
            : <RecipeEditor dishId={formData.id} lines={formData.recipe ?? []}
                onChange={recipe => { setDirty(true); setFormData({ ...formData, recipe }); }} />
        )}

        {errors.recipe && <p role="alert" className="text-rose-600">{errors.recipe}</p>}
        {/* 2. Expandable Advanced / GST Details */}
        <div className="border border-border rounded-xl overflow-hidden">
          <button
            type="button"
            aria-expanded={showAdvanced || needsAdvanced}
            disabled={needsAdvanced}
            onClick={() => setShowAdvanced(!showAdvanced)}
            className="w-full p-3.5 bg-surface-subtle hover:bg-surface-subtle flex items-center justify-between text-left transition-colors"
          >
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-brand-700 dark:text-brand-400" />
              <span className="font-bold text-xs text-content">
                {tLang('ui.gst_mrp')} {tLang('product.barcode')}
              </span>
            </div>
            {showAdvanced || needsAdvanced ? (
              <ChevronUp className="w-4 h-4 text-neutral-500" />
            ) : (
              <ChevronDown className="w-4 h-4 text-neutral-500" />
            )}
          </button>

          {(showAdvanced || needsAdvanced) && (
            <div className="p-4 space-y-3.5 bg-surface-raised border-t border-border">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Input
                  label={tLang('ui.mrp')}
                  type="number"
                  step="0.01"
                  min="0"
                  prefixText="₹"
                  placeholder={tLang('ui.printed_mrp')}
                  required={required('mrp')}
                  value={formData.mrp ?? ''}
                  onChange={(e) => setFormData({ ...formData, mrp: e.target.value as any })}
                  helperText={tLang('ui.shows_customer_savings_on_bill')}
                />

                <Input
                  label={tLang('ui.purchase_cost_price')}
                  type="number"
                  step="0.01"
                  min="0"
                  prefixText="₹"
                  placeholder={tLang('ui.your_buying_cost')}
                  required={required('costPrice')}
                  value={formData.costPrice ?? ''}
                  onChange={(e) => setFormData({ ...formData, costPrice: e.target.value as any })}
                  helperText={tLang('ui.used_for_profit_reports')}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1.5">
                    {tLang('ui.gst_tax_rate')}
                  </label>
                  <select
                    className="w-full rounded-lg border border-border-strong bg-surface-raised text-content text-xs h-10 px-3 focus:outline-none focus:ring-1 focus:ring-brand-500 font-medium"
                    value={formData.gstRate ?? 0}
                    onChange={(e) => setFormData({ ...formData, gstRate: parseFloat(e.target.value) as TaxRate })}
                  >
                    {STANDARD_GST_RATES.map((rate) => (
                      <option key={rate} value={rate}>
                        {rate === 0 ? '0% (Exempt / Nil)' : `${rate}% GST`}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1.5">
                    {tLang('ui.tax_calculation')}
                  </label>
                  <div className="flex rounded-lg border border-border-strong p-0.5 bg-surface-subtle h-10 items-center">
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, pricingType: 'inclusive' })}
                      className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-all ${
                        formData.pricingType === 'inclusive'
                          ? 'bg-surface-raised text-content shadow-sm font-bold'
                          : 'text-neutral-500'
                      }`}
                    >
                      {tLang('ui.mrp_inclusive')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, pricingType: 'exclusive' })}
                      className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-all ${
                        formData.pricingType === 'exclusive'
                          ? 'bg-surface-raised text-content shadow-sm font-bold'
                          : 'text-neutral-500'
                      }`}
                    >
                      {tLang('ui.extra_tax')}
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Input
                  label={tLang('product.barcode')}
                  placeholder={tLang('ui.scan_or_enter_barcode')}
                  required={required('barcode')}
                  value={formData.barcode || ''}
                  onChange={(e) => setFormData({ ...formData, barcode: e.target.value })}
                />

                <Input
                  label={tLang('product.hsn')}
                  placeholder="e.g. 0901, 1905"
                  required={required('hsnSac')}
                  value={formData.hsnSac || ''}
                  onChange={(e) => setFormData({ ...formData, hsnSac: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Input
                  label={tLang('ui.sku_item_code')}
                  placeholder={tLang('ui.e_g_item_001')}
                  required={required('sku')}
                  value={formData.sku || ''}
                  onChange={(e) => setFormData({ ...formData, sku: e.target.value })}
                />

                {settings.billing.trackInventory && formData.trackInventory && <Input
                  step="0.0001"
                  label={tLang('products.low_stock')}
                  type="number"
                  min="0"
                  placeholder="5"
                  value={formData.lowStockThreshold ?? ''}
                  onChange={(e) => setFormData({ ...formData, lowStockThreshold: e.target.value === '' ? undefined : Number(e.target.value) })}
                />}

                {settings.billing.trackInventory && formData.trackInventory && <Input
                  label={tLang('ui.units_per_box_strip_for_loose_selling')}
                  type="number"
                  min="1"
                  placeholder={tLang('ui.e_g_10_or_12')}
                  value={formData.domainFields?.unitsPerPack ? String(formData.domainFields.unitsPerPack) : ''}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      domainFields: {
                        ...(formData.domainFields || {}),
                        unitsPerPack: Math.max(1, parseInt(e.target.value, 10) || 1),
                      },
                    })
                  }
                />}
              </div>
            </div>
          )}
        </div>

        <DomainFields fields={extraFields.map(field => ({ ...field, label: catalogLabel(field, tLang) }))} values={formData.domainFields}
          onChange={(domainFields) => setFormData({ ...formData, domainFields })} />

        {/* Favorite & Active Toggles */}
        <div className="flex items-center gap-6 pt-1">
          <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-neutral-700 dark:text-neutral-300">
            <input
              type="checkbox"
              checked={formData.isFavorite ?? false}
              onChange={(e) => setFormData({ ...formData, isFavorite: e.target.checked })}
              className="w-4 h-4 accent-amber-500 rounded"
            />
            <span className="flex items-center gap-1">
              <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
              {tLang('ui.pin_to_quick_picks')}
            </span>
          </label>

          <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-neutral-700 dark:text-neutral-300">
            <input
              type="checkbox"
              checked={formData.isActive ?? true}
              onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
              className="w-4 h-4 accent-brand-600 rounded"
            />
            <span>{tLang('ui.active_in_billing')}</span>
          </label>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
          <Button type="button" variant="outline" size="sm" onClick={dismiss}>
            {tLang('btn.cancel')}
          </Button>
          <Button type="submit" variant="primary" size="sm" disabled={isSaving}>
            {isSaving ? tLang('common.loading') : productToEdit ? tLang('btn.save') : `${tLang('btn.add')} ${tDomain('item')}`}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
