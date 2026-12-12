import React, { useState, useEffect } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import {
  calculateQuantityFromRupees,
  formatFriendlyQuantity,
} from '@/lib/calculations/price-to-qty';
import { parseRupeesToPaise, toRupees } from '@/lib/calculations/money';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { Calculator, ArrowRight } from 'lucide-react';

interface PriceToQtyModalProps {
  isOpen: boolean;
  onClose: () => void;
  productName: string;
  unit: string;
  unitPriceRupees: number;
  decimals?: number;
  onApplyQuantity: (quantity: number) => void;
}

export const PriceToQtyModal: React.FC<PriceToQtyModalProps> = ({
  isOpen,
  onClose,
  productName,
  unit,
  unitPriceRupees,
  decimals = 3,
  onApplyQuantity,
}) => {
  const { t: tLang } = useTranslation();
  const [targetRupees, setTargetRupees] = useState<number>(50);

  useEffect(() => {
    if (isOpen) {
      setTargetRupees(50);
    }
  }, [isOpen]);

  const calculation = calculateQuantityFromRupees(targetRupees, unitPriceRupees, decimals);

  const quickPills = [10, 20, 50, 100, 200, 500];

  const handleApply = () => {
    if (calculation.quantity > 0) {
      onApplyQuantity(calculation.quantity);
      onClose();
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="₹ to Quantity Calculator" size="sm">
      <div className="space-y-4">
        <div className="p-3 bg-neutral-50 dark:bg-neutral-900 rounded-xl border border-neutral-200 dark:border-neutral-800 space-y-1">
          <p className="text-xs text-neutral-500 font-medium">Selected Product</p>
          <div className="flex items-center justify-between">
            <span className="font-semibold text-sm text-neutral-800 dark:text-neutral-100">
              {productName}
            </span>
            <span className="text-xs font-semibold text-brand-700 dark:text-brand-400">
              ₹{unitPriceRupees} / {unit}
            </span>
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
            Customer Requested Rupee Amount (₹)
          </label>
          <Input
            type="number"
            min="0.01"
            step="0.01"
            autoFocus
            value={targetRupees || ''}
            onChange={(e) => setTargetRupees(toRupees(parseRupeesToPaise(e.target.value)))}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && calculation.quantity > 0) {
                e.preventDefault();
                handleApply();
              }
            }}
            placeholder="e.g. 50"
            className="text-lg font-bold"
          />

          {/* Quick preset buttons */}
          <div className="flex flex-wrap gap-1.5 pt-1">
            {quickPills.map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => setTargetRupees(val)}
                className={`px-2.5 py-1 text-xs rounded-lg border font-medium transition-colors ${
                  targetRupees === val
                    ? 'bg-brand-700 text-white border-brand-700'
                    : 'bg-white dark:bg-neutral-800 border-neutral-200 dark:border-neutral-700 hover:border-brand-500 text-neutral-700 dark:text-neutral-300'
                }`}
              >
                ₹{val}
              </button>
            ))}
          </div>
        </div>

        {/* Calculated Result Box */}
        <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/20 text-center space-y-1">
          <p className="text-xs text-emerald-800 dark:text-emerald-300 font-medium">
            Calculated Quantity for ₹{targetRupees}
          </p>
          <p className="text-2xl font-extrabold text-emerald-900 dark:text-emerald-200">
            {calculation.formattedDisplay} {unit}
          </p>
          <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
            ({formatFriendlyQuantity(calculation.quantity, unit)} = ₹{calculation.exactAmountRupees})
          </p>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-neutral-100 dark:border-neutral-800">
          <Button variant="outline" size="sm" onClick={onClose}>
            {tLang('common.cancel')}
          </Button>
          <Button
            size="sm"
            onClick={handleApply}
            disabled={calculation.quantity <= 0}
            className="gap-1.5 bg-brand-700 hover:bg-brand-800 text-white font-medium"
          >
            <span>{tLang('common.save')}</span>
            <ArrowRight className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </Modal>
  );
};

