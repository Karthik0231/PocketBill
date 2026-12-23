import { useTranslation } from '@/lib/i18n/i18n-context';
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
  const { t: uiText } = useTranslation();
  const [type, setType] = useState<'purchase' | 'manual_adjustment' | 'damage'>('purchase');
  const [quantity, setQuantity] = useState<number>(1);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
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
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={uiText('ui.stock_adjustment')} maxWidth="sm">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
        <div>
          <span className="text-xs text-neutral-500">{uiText('ui.product_1')}</span>
          <h4 className="text-sm font-semibold text-content">{product.name}</h4>
          <span className="text-xs text-neutral-500">
            {uiText('ui.current_stock')} <strong>{product.stockQuantity} {product.unit}</strong>
          </span>
        </div>

        <div>
          <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
            {uiText('ui.adjustment_type')}
          </label>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setType('purchase')}
              className={`py-1.5 px-2 text-xs font-medium rounded-lg border text-center transition-all ${
                type === 'purchase'
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'border-border-strong text-neutral-700 dark:text-neutral-300 hover:bg-surface-subtle'
              }`}
            >
              {uiText('ui.stock_in')}
            </button>
            <button
              type="button"
              onClick={() => setType('manual_adjustment')}
              className={`py-1.5 px-2 text-xs font-medium rounded-lg border text-center transition-all ${
                type === 'manual_adjustment'
                  ? 'border-brand-600 bg-brand-50 text-brand-800 dark:bg-brand-950/60 dark:text-brand-300'
                  : 'border-border-strong text-neutral-700 dark:text-neutral-300 hover:bg-surface-subtle'
              }`}
            >
              {uiText('ui.correction')}
            </button>
            <button
              type="button"
              onClick={() => setType('damage')}
              className={`py-1.5 px-2 text-xs font-medium rounded-lg border text-center transition-all ${
                type === 'damage'
                  ? 'border-rose-600 bg-rose-50 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                  : 'border-border-strong text-neutral-700 dark:text-neutral-300 hover:bg-surface-subtle'
              }`}
            >
              {uiText('ui.loss_damage')}
            </button>
          </div>
        </div>

        <Input
          label={uiText('ui.quantity') + ' (' + product.unit + ')'}
          type="number"
          step="0.0001"
          min="0.0001" max={type === 'damage' ? product.stockQuantity : undefined}
          value={quantity}
          onChange={(e) => setQuantity(parseFloat(e.target.value) || 0)}
          autoFocus
        />

        <div className="p-3 rounded-lg bg-surface-subtle text-xs flex justify-between items-center">
          <span className="text-content-muted">{uiText('ui.resulting_stock')}</span>
          <span className="font-bold text-sm text-content">
            {newStock} {product.unit}
          </span>
        </div>

        <Input
          label={uiText('ui.adjustment_reason_note')}
          placeholder={type === 'damage' ? uiText('loss.title') : uiText('ui.e_g_stock_shipment_received_supplier_invoice')}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            {uiText('btn.cancel')}
          </Button>
          <Button type="submit" variant="primary" size="sm" disabled={isSubmitting || quantity <= 0}>
            {isSubmitting ? uiText('common.loading') : uiText('btn.confirm')}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

