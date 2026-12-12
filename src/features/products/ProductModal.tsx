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
  onSave: (product: Partial<Product>) => Promise<void>;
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
  const { t: tDomain, activePack } = useDomain();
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
    stockQuantity: 10,
    lowStockThreshold: 5,
    description: '',
    isActive: true,
    isFavorite: false,
    trackInventory: true,
  });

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
        stockQuantity: 10,
        lowStockThreshold: 5,
        description: '',
        isActive: true,
        isFavorite: false,
        trackInventory: true,
      });
      setShowAdvanced(false);
    }
    setErrors({});
  }, [productToEdit, isOpen]);

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (!formData.name?.trim()) errs.name = 'Product name is required';
    const sPaise = parseRupeesToPaise(formData.sellingPrice);
    if (sPaise < 0) {
      errs.sellingPrice = 'Valid selling price is required';
    }
    if ((formData.stockQuantity ?? 0) < 0) {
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
      const sPaise = parseRupeesToPaise(formData.sellingPrice);
      const cPaise = formData.costPrice ? parseRupeesToPaise(formData.costPrice) : undefined;
      const mPaise = formData.mrp ? parseRupeesToPaise(formData.mrp) : undefined;

      if (productToEdit && productToEdit.id) {
        const oldPaise = productToEdit.sellingPricePaise ?? toPaise(productToEdit.sellingPrice || 0);
        if (oldPaise !== sPaise) {
          auditPriceChange(formData.name || 'Product', oldPaise, sPaise);
        }
      }

      await onSave({
        ...formData,
        sellingPricePaise: sPaise,
        sellingPrice: toRupees(sPaise),
        costPricePaise: cPaise,
        costPrice: cPaise !== undefined ? toRupees(cPaise) : undefined,
        mrpPaise: mPaise,
        mrp: mPaise !== undefined ? toRupees(mPaise) : undefined,
        stockQuantity: Number(formData.stockQuantity) || 0,
        lowStockThreshold: Number(formData.lowStockThreshold) || 5,
        gstRate: Number(formData.gstRate) as TaxRate,
      });
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={productToEdit ? `${tLang('btn.edit')} ${tDomain('item')}` : `${tLang('btn.add')} ${tDomain('item')}`}
      maxWidth="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        {/* 1. Essential Information */}
        <div className="space-y-3.5">
          <Input
            label={`${tLang('product.name')} *`}
            placeholder="e.g. Tata Salt 1kg, Basmati Rice, etc."
            value={formData.name || ''}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            error={errors.name}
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
              value={formData.sellingPrice ?? ''}
              onChange={(e) => setFormData({ ...formData, sellingPrice: e.target.value as any })}
              error={errors.sellingPrice}
            />

            <div>
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1.5">
                {tLang('product.unit')}
              </label>
              <select
                className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 text-xs h-10 px-3 focus:outline-none focus:ring-1 focus:ring-brand-500 font-medium"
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
                list="categories-list"
                className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 text-xs h-10 px-3 focus:outline-none focus:ring-1 focus:ring-brand-500"
                value={formData.category || ''}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                placeholder="e.g. Grocery, Snacks, Dairy"
              />
              <datalist id="categories-list">
                <option value="Grocery" />
                <option value="Dairy" />
                <option value="Beverages" />
                <option value="Snacks" />
                <option value="Personal Care" />
                <option value="General" />
              </datalist>
            </div>

            <Input
              label={tLang('product.stock')}
              type="number"
              min="0"
              placeholder="10"
              value={formData.stockQuantity ?? ''}
              onChange={(e) => setFormData({ ...formData, stockQuantity: parseFloat(e.target.value) || 0 })}
              error={errors.stockQuantity}
            />
          </div>
        </div>

        {/* 2. Expandable Advanced / GST Details */}
        <div className="border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-hidden">
          <button
            type="button"
            onClick={() => setShowAdvanced(!showAdvanced)}
            className="w-full p-3.5 bg-neutral-50 dark:bg-neutral-850 hover:bg-neutral-100 dark:hover:bg-neutral-800 flex items-center justify-between text-left transition-colors"
          >
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-brand-700 dark:text-brand-400" />
              <span className="font-bold text-xs text-neutral-900 dark:text-neutral-100">
                GST, MRP, Cost Price & Barcode (Optional)
              </span>
            </div>
            {showAdvanced ? (
              <ChevronUp className="w-4 h-4 text-neutral-500" />
            ) : (
              <ChevronDown className="w-4 h-4 text-neutral-500" />
            )}
          </button>

          {showAdvanced && (
            <div className="p-4 space-y-3.5 bg-white dark:bg-neutral-900 border-t border-neutral-200 dark:border-neutral-800">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Input
                  label="MRP (₹)"
                  type="number"
                  step="0.01"
                  min="0"
                  prefixText="₹"
                  placeholder="Printed MRP"
                  value={formData.mrp ?? ''}
                  onChange={(e) => setFormData({ ...formData, mrp: e.target.value as any })}
                  helperText="Shows customer savings on bill"
                />

                <Input
                  label="Purchase / Cost Price (₹)"
                  type="number"
                  step="0.01"
                  min="0"
                  prefixText="₹"
                  placeholder="Your buying cost"
                  value={formData.costPrice ?? ''}
                  onChange={(e) => setFormData({ ...formData, costPrice: e.target.value as any })}
                  helperText="Used for profit reports"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1.5">
                    GST Tax Rate
                  </label>
                  <select
                    className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 text-xs h-10 px-3 focus:outline-none focus:ring-1 focus:ring-brand-500 font-medium"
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
                    Tax Calculation
                  </label>
                  <div className="flex rounded-lg border border-neutral-300 dark:border-neutral-700 p-0.5 bg-neutral-100 dark:bg-neutral-800 h-10 items-center">
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, pricingType: 'inclusive' })}
                      className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-all ${
                        formData.pricingType === 'inclusive'
                          ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 shadow-xs font-bold'
                          : 'text-neutral-500'
                      }`}
                    >
                      MRP Inclusive
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, pricingType: 'exclusive' })}
                      className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-all ${
                        formData.pricingType === 'exclusive'
                          ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 shadow-xs font-bold'
                          : 'text-neutral-500'
                      }`}
                    >
                      + Extra Tax
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Input
                  label="Barcode / EAN"
                  placeholder="Scan or enter barcode"
                  value={formData.barcode || ''}
                  onChange={(e) => setFormData({ ...formData, barcode: e.target.value })}
                />

                <Input
                  label="HSN / SAC Code"
                  placeholder="e.g. 0901, 1905"
                  value={formData.hsnSac || ''}
                  onChange={(e) => setFormData({ ...formData, hsnSac: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Input
                  label="SKU / Item Code"
                  placeholder="e.g. ITEM-001"
                  value={formData.sku || ''}
                  onChange={(e) => setFormData({ ...formData, sku: e.target.value })}
                />

                <Input
                  label="Low Stock Alert Limit"
                  type="number"
                  min="0"
                  placeholder="5"
                  value={formData.lowStockThreshold ?? ''}
                  onChange={(e) => setFormData({ ...formData, lowStockThreshold: parseFloat(e.target.value) || 5 })}
                />

                <Input
                  label="Units per Box / Strip (for Loose Selling)"
                  type="number"
                  min="1"
                  placeholder="e.g. 10 or 12"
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
                />
              </div>
            </div>
          )}
        </div>

        {/* Pack-Specific Fields (Batch/Expiry, Size/Color, IMEI, etc.) */}
        {activePack.productFields && activePack.productFields.length > 0 && (
          <div className="border-t border-neutral-200 dark:border-neutral-800 pt-3 space-y-2.5">
            <span className="text-xs font-bold uppercase tracking-wider text-brand-700 dark:text-brand-400 block">
              {activePack.name} Fields
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {activePack.productFields.map((field) => {
                const val = formData.domainFields?.[field.key] ?? '';
                if (field.type === 'boolean') {
                  return (
                    <label key={field.key} className="flex items-center gap-2 text-xs font-medium text-neutral-700 dark:text-neutral-300 pt-2">
                      <input
                        type="checkbox"
                        checked={Boolean(val)}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            domainFields: { ...(formData.domainFields || {}), [field.key]: e.target.checked },
                          })
                        }
                        className="w-4 h-4 rounded text-brand-700"
                      />
                      <span>{field.label}</span>
                    </label>
                  );
                }
                if (field.type === 'select' && field.options) {
                  return (
                    <div key={field.key}>
                      <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                        {field.label}
                      </label>
                      <select
                        value={String(val)}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            domainFields: { ...(formData.domainFields || {}), [field.key]: e.target.value },
                          })
                        }
                        className="w-full h-9 px-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs text-neutral-900 dark:text-neutral-100"
                      >
                        <option value="">Select...</option>
                        {field.options.map((opt) => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </select>
                    </div>
                  );
                }
                return (
                  <Input
                    key={field.key}
                    label={field.label}
                    type={field.type === 'date' ? 'date' : field.type === 'number' ? 'number' : 'text'}
                    placeholder={field.placeholder || ''}
                    value={String(val)}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        domainFields: { ...(formData.domainFields || {}), [field.key]: e.target.value },
                      })
                    }
                  />
                );
              })}
            </div>
          </div>
        )}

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
              Pin to Quick Picks
            </span>
          </label>

          <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-neutral-700 dark:text-neutral-300">
            <input
              type="checkbox"
              checked={formData.isActive ?? true}
              onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
              className="w-4 h-4 accent-brand-600 rounded"
            />
            <span>Active in Billing</span>
          </label>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-3 pt-3 border-t border-neutral-200 dark:border-neutral-800">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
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
