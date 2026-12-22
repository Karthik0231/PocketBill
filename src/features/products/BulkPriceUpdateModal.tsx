import { useTranslation } from '@/lib/i18n/i18n-context';
import React, { useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Product } from '@/types/models';
import { db } from '@/lib/database/db';
import { formatCurrency, parseRupeesToPaise } from '@/lib/calculations/money';
import { Percent, IndianRupee, AlertCircle, Loader2 } from 'lucide-react';

interface BulkPriceUpdateModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedProducts: Product[];
  onUpdated: (count: number) => void;
}

export const BulkPriceUpdateModal: React.FC<BulkPriceUpdateModalProps> = ({
  isOpen,
  onClose,
  selectedProducts,
  onUpdated,
}) => {
  const { t: uiText } = useTranslation();
  const [mode, setMode] = useState<'percent' | 'fixed'>('percent');
  const [percentValue, setPercentValue] = useState<string>('5');
  const [fixedRupeesValue, setFixedRupeesValue] = useState<string>('10');
  const [direction, setDirection] = useState<'increase' | 'decrease'>('increase');
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen || selectedProducts.length === 0) return null;

  const handleApply = async () => {
    setError(null);
    setIsProcessing(true);

    try {
      await db.transaction('rw', db.products, async () => {
        for (const p of selectedProducts) {
          if (!p.id) continue;
          const currentPaise = p.sellingPricePaise ?? Math.round(p.sellingPrice * 100);
          let newPricePaise = currentPaise;

          if (mode === 'percent') {
            const pct = parseFloat(percentValue);
            if (isNaN(pct) || pct < 0) throw new Error('Invalid percentage value');
            const factor = direction === 'increase' ? 1 + pct / 100 : 1 - pct / 100;
            newPricePaise = Math.max(0, Math.round(currentPaise * factor));
          } else {
            const deltaPaise = parseRupeesToPaise(fixedRupeesValue);
            if (deltaPaise <= 0) throw new Error('Invalid fixed rupee amount');
            newPricePaise =
              direction === 'increase'
                ? currentPaise + deltaPaise
                : Math.max(0, currentPaise - deltaPaise);
          }

          await db.products.update(p.id, {
            sellingPricePaise: newPricePaise,
            sellingPrice: newPricePaise / 100,
            updatedAt: new Date().toISOString(),
          });
        }
      });

      onUpdated(selectedProducts.length);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Bulk update failed');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Bulk Update Selling Prices (${selectedProducts.length} items)`}
      maxWidth="md"
    >
      <div className="space-y-4">
        <p className="text-xs text-neutral-500">
          {uiText('ui.adjust_selling_prices_across_all')} {selectedProducts.length} {uiText('ui.selected_catalog_items_simultaneously')}
        </p>

        {error && (
          <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Direction Toggle */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setDirection('increase')}
            className={`py-2 px-3 rounded-lg text-xs font-semibold border transition-all ${
              direction === 'increase'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-500 ring-1 ring-emerald-500'
                : 'border-border text-neutral-600 dark:text-neutral-300'
            }`}
          >
            {uiText('ui.increase_prices')}
          </button>
          <button
            type="button"
            onClick={() => setDirection('decrease')}
            className={`py-2 px-3 rounded-lg text-xs font-semibold border transition-all ${
              direction === 'decrease'
                ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-500 ring-1 ring-rose-500'
                : 'border-border text-neutral-600 dark:text-neutral-300'
            }`}
          >
            {uiText('ui.discount_decrease_prices')}
          </button>
        </div>

        {/* Mode Selector */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setMode('percent')}
            className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium border transition-all ${
              mode === 'percent'
                ? 'bg-brand-50 dark:bg-brand-950/40 text-brand-700 dark:text-brand-300 border-brand-500 font-bold'
                : 'border-border text-neutral-600 dark:text-neutral-300'
            }`}
          >
            <Percent className="w-3.5 h-3.5" />
            <span>{uiText('ui.by_percentage')}</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('fixed')}
            className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium border transition-all ${
              mode === 'fixed'
                ? 'bg-brand-50 dark:bg-brand-950/40 text-brand-700 dark:text-brand-300 border-brand-500 font-bold'
                : 'border-border text-neutral-600 dark:text-neutral-300'
            }`}
          >
            <IndianRupee className="w-3.5 h-3.5" />
            <span>{uiText('ui.by_fixed_amount_rs')}</span>
          </button>
        </div>

        {/* Input Value */}
        {mode === 'percent' ? (
          <Input
            label={`Percentage to ${direction} (%)`}
            type="number"
            min="0.1"
            step="0.5"
            value={percentValue}
            onChange={(e) => setPercentValue(e.target.value)}
          />
        ) : (
          <Input
            label={`Fixed amount to ${direction} (in Rupees)`}
            type="number"
            min="0.5"
            step="1"
            value={fixedRupeesValue}
            onChange={(e) => setFixedRupeesValue(e.target.value)}
          />
        )}

        {/* Sample Preview */}
        <div className="p-3 bg-surface-subtle rounded-xl border border-border space-y-1 text-xs">
          <span className="font-semibold text-neutral-700 dark:text-neutral-300">{uiText('ui.sample_effect')}</span>
          <div className="text-neutral-500">
            {uiText('ui.a_product_currently_at_rs_100_00_will_become')}{' '}
            <span className="font-bold text-content">
              Rs{' '}
              {mode === 'percent'
                ? (
                    100 *
                    (direction === 'increase'
                      ? 1 + (parseFloat(percentValue) || 0) / 100
                      : 1 - (parseFloat(percentValue) || 0) / 100)
                  ).toFixed(2)
                : direction === 'increase'
                ? (100 + (parseFloat(fixedRupeesValue) || 0)).toFixed(2)
                : Math.max(0, 100 - (parseFloat(fixedRupeesValue) || 0)).toFixed(2)}
            </span>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
          <Button variant="outline" size="sm" onClick={onClose} disabled={isProcessing}>
            {uiText('btn.cancel')}
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={handleApply}
            disabled={isProcessing}
            className="gap-1.5"
          >
            {isProcessing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{uiText('ui.updating')}</span>
              </>
            ) : (
              <span>{uiText('ui.apply_price_update')}</span>
            )}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
