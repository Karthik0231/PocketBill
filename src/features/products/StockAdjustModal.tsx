import React, { useState } from 'react';
import { Product } from '@/types/models';
import { auditStockEdit } from '@/lib/security/permissions';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

interface StockAdjustModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: Product;
  onAdjust: (adjustment: number, type: 'manual_adjustment' | 'purchase' | 'damage', notes?: string) => Promise<void>;
}

export const StockAdjustModal: React.FC<StockAdjustModalProps> = ({
  isOpen,
  onClose,
  product,
  onAdjust,
}) => {
  const [type, setType] = useState<'purchase' | 'manual_adjustment' | 'damage'>('purchase');
  const [quantity, setQuantity] = useState<number>(1);
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isAddition = type === 'purchase' || type === 'manual_adjustment';
  const newStock = isAddition
    ? Math.round((product.stockQuantity + (quantity || 0)) * 10000) / 10000
    : Math.max(0, Math.round((product.stockQuantity - (quantity || 0)) * 10000) / 10000);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quantity || quantity <= 0) return;

    setIsSubmitting(true);
    try {
      const delta = type === 'damage' ? -quantity : quantity;
      await onAdjust(delta, type, notes);
      auditStockEdit(product.name, product.stockQuantity, newStock, `${type}: ${notes || 'Manual'}`);
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Stock Adjustment" maxWidth="sm">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <span className="text-xs text-neutral-500">Product:</span>
          <h4 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">{product.name}</h4>
          <span className="text-xs text-neutral-500">
            Current Stock: <strong>{product.stockQuantity} {product.unit}</strong>
          </span>
        </div>

        <div>
          <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
            Adjustment Type
          </label>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setType('purchase')}
              className={`py-1.5 px-2 text-xs font-medium rounded-lg border text-center transition-all ${
                type === 'purchase'
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800'
              }`}
            >
              + Stock In
            </button>
            <button
              type="button"
              onClick={() => setType('manual_adjustment')}
              className={`py-1.5 px-2 text-xs font-medium rounded-lg border text-center transition-all ${
                type === 'manual_adjustment'
                  ? 'border-brand-600 bg-brand-50 text-brand-800 dark:bg-brand-950/60 dark:text-brand-300'
                  : 'border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800'
              }`}
            >
              Correction
            </button>
            <button
              type="button"
              onClick={() => setType('damage')}
              className={`py-1.5 px-2 text-xs font-medium rounded-lg border text-center transition-all ${
                type === 'damage'
                  ? 'border-rose-600 bg-rose-50 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                  : 'border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800'
              }`}
            >
              - Loss/Damage
            </button>
          </div>
        </div>

        <Input
          label={`Adjustment Quantity (${product.unit}) *`}
          type="number"
          step="any"
          min="0.01"
          value={quantity}
          onChange={(e) => setQuantity(parseFloat(e.target.value) || 0)}
          autoFocus
        />

        <div className="p-3 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-xs flex justify-between items-center">
          <span className="text-neutral-600 dark:text-neutral-400">Resulting Stock:</span>
          <span className="font-bold text-sm text-neutral-900 dark:text-neutral-100">
            {newStock} {product.unit}
          </span>
        </div>

        <Input
          label="Adjustment Reason / Note"
          placeholder="e.g. Stock shipment received / supplier invoice #481"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="sm" disabled={isSubmitting || quantity <= 0}>
            {isSubmitting ? 'Updating...' : 'Confirm Adjustment'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

