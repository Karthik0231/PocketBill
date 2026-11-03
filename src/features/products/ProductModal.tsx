import React, { useState, useEffect } from 'react';
import { Product, TaxRate, UnitType } from '@/types/models';
import { STANDARD_GST_RATES } from '@/lib/calculations/gst';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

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
  const [formData, setFormData] = useState<Partial<Product>>({
    name: '',
    sku: '',
    barcode: '',
    category: 'General',
    unit: 'pcs',
    sellingPrice: 0,
    costPrice: 0,
    gstRate: 18,
    pricingType: 'exclusive',
    hsnSac: '',
    stockQuantity: 10,
    lowStockThreshold: 5,
    description: '',
    isActive: true,
    isFavorite: false,
    trackInventory: true,
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (productToEdit) {
      setFormData(productToEdit);
    } else {
      setFormData({
        name: '',
        sku: '',
        barcode: '',
        category: 'General',
        unit: 'pcs',
        sellingPrice: 0,
        costPrice: 0,
        gstRate: 18,
        pricingType: 'exclusive',
        hsnSac: '',
        stockQuantity: 10,
        lowStockThreshold: 5,
        description: '',
        isActive: true,
        isFavorite: false,
        trackInventory: true,
      });
    }
    setErrors({});
  }, [productToEdit, isOpen]);

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (!formData.name?.trim()) errs.name = 'Product name is required';
    if (formData.sellingPrice === undefined || formData.sellingPrice < 0) {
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
      await onSave({
        ...formData,
        sellingPrice: Number(formData.sellingPrice) || 0,
        costPrice: formData.costPrice ? Number(formData.costPrice) : undefined,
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
      title={productToEdit ? 'Edit Product' : 'Add New Product'}
      maxWidth="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Name */}
        <Input
          label="Product Name *"
          placeholder="e.g. Arabica Roasted Coffee Beans (500g)"
          value={formData.name || ''}
          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
          error={errors.name}
          autoFocus
        />

        {/* Category & Unit */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
              Category
            </label>
            <input
              type="text"
              list="categories-list"
              className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 text-sm h-9 px-3 focus:outline-none focus:ring-1 focus:ring-brand-500"
              value={formData.category || ''}
              onChange={(e) => setFormData({ ...formData, category: e.target.value })}
              placeholder="e.g. Groceries, Beverages"
            />
            <datalist id="categories-list">
              <option value="Beverages" />
              <option value="Groceries" />
              <option value="Dry Fruits" />
              <option value="Confectionery" />
              <option value="Home & Kitchen" />
              <option value="Personal Care" />
              <option value="Electronics" />
              <option value="General" />
            </datalist>
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
              Unit of Measure
            </label>
            <select
              className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 text-sm h-9 px-3 focus:outline-none focus:ring-1 focus:ring-brand-500"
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

        {/* Pricing & GST */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <Input
            label="Selling Price (₹) *"
            type="number"
            step="0.01"
            min="0"
            prefixText="₹"
            value={formData.sellingPrice ?? ''}
            onChange={(e) => setFormData({ ...formData, sellingPrice: parseFloat(e.target.value) || 0 })}
            error={errors.sellingPrice}
          />

          <Input
            label="MRP (₹)"
            type="number"
            step="0.01"
            min="0"
            prefixText="₹"
            placeholder={formData.sellingPrice ? String(formData.sellingPrice) : '0'}
            value={formData.mrp ?? ''}
            onChange={(e) => setFormData({ ...formData, mrp: parseFloat(e.target.value) || undefined })}
            helperText="Maximum Retail Price"
          />

          <Input
            label="Cost Price (₹)"
            type="number"
            step="0.01"
            min="0"
            prefixText="₹"
            value={formData.costPrice ?? ''}
            onChange={(e) => setFormData({ ...formData, costPrice: parseFloat(e.target.value) || 0 })}
            helperText="For profit calculation"
          />

          <div>
            <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
              GST Rate
            </label>
            <select
              className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 text-sm h-9 px-3 focus:outline-none focus:ring-1 focus:ring-brand-500"
              value={formData.gstRate ?? 18}
              onChange={(e) => setFormData({ ...formData, gstRate: parseFloat(e.target.value) as TaxRate })}
            >
              {STANDARD_GST_RATES.map((rate) => (
                <option key={rate} value={rate}>
                  {rate === 0 ? '0% (Exempt / Nil)' : `${rate}% GST`}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Pricing Mode & HSN */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
              Tax Application
            </label>
            <div className="flex rounded-lg border border-neutral-300 dark:border-neutral-700 p-0.5 bg-neutral-100 dark:bg-neutral-800">
              <button
                type="button"
                onClick={() => setFormData({ ...formData, pricingType: 'exclusive' })}
                className={`flex-1 py-1 text-xs font-medium rounded-md transition-all ${
                  formData.pricingType === 'exclusive'
                    ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 shadow-xs'
                    : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
                }`}
              >
                + Tax Exclusive
              </button>
              <button
                type="button"
                onClick={() => setFormData({ ...formData, pricingType: 'inclusive' })}
                className={`flex-1 py-1 text-xs font-medium rounded-md transition-all ${
                  formData.pricingType === 'inclusive'
                    ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 shadow-xs'
                    : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
                }`}
              >
                Tax Inclusive
              </button>
            </div>
          </div>

          <Input
            label="HSN / SAC Code"
            placeholder="e.g. 0901, 1905"
            value={formData.hsnSac || ''}
            onChange={(e) => setFormData({ ...formData, hsnSac: e.target.value })}
          />
        </div>

        {/* SKU & Barcode */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="SKU Code"
            placeholder="e.g. COF-001"
            value={formData.sku || ''}
            onChange={(e) => setFormData({ ...formData, sku: e.target.value })}
          />

          <Input
            label="Barcode / EAN"
            placeholder="Scan or enter barcode"
            value={formData.barcode || ''}
            onChange={(e) => setFormData({ ...formData, barcode: e.target.value })}
          />
        </div>

        {/* Inventory options */}
        <div className="border border-neutral-200 dark:border-neutral-800 rounded-lg p-3 bg-neutral-50 dark:bg-neutral-800/50 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                Track Inventory
              </span>
              <p className="text-[11px] text-neutral-500">Auto deduct stock upon billing</p>
            </div>
            <input
              type="checkbox"
              checked={formData.trackInventory ?? true}
              onChange={(e) => setFormData({ ...formData, trackInventory: e.target.checked })}
              className="w-4 h-4 accent-brand-600 rounded"
            />
          </div>

          {formData.trackInventory && (
            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-neutral-200 dark:border-neutral-700">
              <Input
                label="Current Stock Quantity"
                type="number"
                min="0"
                value={formData.stockQuantity ?? ''}
                onChange={(e) => setFormData({ ...formData, stockQuantity: parseFloat(e.target.value) || 0 })}
                error={errors.stockQuantity}
              />
              <Input
                label="Low Stock Warning Limit"
                type="number"
                min="0"
                value={formData.lowStockThreshold ?? ''}
                onChange={(e) => setFormData({ ...formData, lowStockThreshold: parseFloat(e.target.value) || 0 })}
              />
            </div>
          )}
        </div>

        {/* Quick Toggles */}
        <div className="flex items-center gap-6 pt-1">
          <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-neutral-700 dark:text-neutral-300">
            <input
              type="checkbox"
              checked={formData.isFavorite ?? false}
              onChange={(e) => setFormData({ ...formData, isFavorite: e.target.checked })}
              className="w-4 h-4 accent-gold-500 rounded"
            />
            <span>Add to Favourites (Quick Access)</span>
          </label>

          <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-neutral-700 dark:text-neutral-300">
            <input
              type="checkbox"
              checked={formData.isActive ?? true}
              onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
              className="w-4 h-4 accent-brand-600 rounded"
            />
            <span>Active Product</span>
          </label>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-2 pt-4 border-t border-neutral-200 dark:border-neutral-800">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="sm" disabled={isSaving}>
            {isSaving ? 'Saving...' : productToEdit ? 'Update Product' : 'Add Product'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

