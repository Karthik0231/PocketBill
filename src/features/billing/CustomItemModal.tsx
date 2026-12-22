import { useTranslation } from '@/lib/i18n/i18n-context';
import React, { useState } from 'react';
import { TaxRate } from '@/types/models';
import { STANDARD_GST_RATES } from '@/lib/calculations/gst';
import { parseRupeesToPaise, toRupees } from '@/lib/calculations/money';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

interface CustomItemModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddCustomItem: (item: {
    name: string;
    unitPrice: number;
    unitPricePaise?: number;
    quantity: number;
    unit: string;
    gstRate: TaxRate;
    hsnSac?: string;
  }) => void;
}

export const CustomItemModal: React.FC<CustomItemModalProps> = ({
  isOpen,
  onClose,
  onAddCustomItem,
}) => {
  const { t: uiText } = useTranslation();
  const [name, setName] = useState('');
  const [unitPrice, setUnitPrice] = useState<number>(0);
  const [quantity, setQuantity] = useState<number>(1);
  const [unit, setUnit] = useState('pcs');
  const [gstRate, setGstRate] = useState<TaxRate>(18);
  const [hsnSac, setHsnSac] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const pricePaise = parseRupeesToPaise(unitPrice);
    if (!name.trim() || pricePaise <= 0 || quantity <= 0) return;

    onAddCustomItem({
      name: name.trim(),
      unitPrice: toRupees(pricePaise),
      unitPricePaise: pricePaise,
      quantity,
      unit,
      gstRate,
      hsnSac: hsnSac.trim() || undefined,
    });

    setName('');
    setUnitPrice(0);
    setQuantity(1);
    setHsnSac('');
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={uiText('ui.add_custom_item')} maxWidth="sm">
      <form onSubmit={handleSubmit} className="space-y-3">
        <Input
          label={uiText('ui.item_name')}
          placeholder={uiText('ui.e_g_special_express_repair_custom_packaging')}
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoFocus
        />

        <div className="grid grid-cols-2 gap-3">
          <Input
            label={uiText('ui.unit_price')}
            type="number"
            step="0.01"
            min="0"
            prefixText="₹"
            value={unitPrice || ''}
            onChange={(e) => setUnitPrice(toRupees(parseRupeesToPaise(e.target.value)))}
          />

          <Input
            label={uiText('ui.quantity')}
            type="number"
            step="any"
            min="0.01"
            value={quantity}
            onChange={(e) => setQuantity(parseFloat(e.target.value) || 0)}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
              {uiText('ui.unit')}
            </label>
            <input
              type="text"
              className="w-full rounded-lg border border-border-strong bg-surface-raised text-content text-sm h-9 px-3"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
              {uiText('product.gst_rate')}
            </label>
            <select
              className="w-full rounded-lg border border-border-strong bg-surface-raised text-content text-sm h-9 px-3"
              value={gstRate}
              onChange={(e) => setGstRate(parseFloat(e.target.value) as TaxRate)}
            >
              {STANDARD_GST_RATES.map((r) => (
                <option key={r} value={r}>
                  {r === 0 ? '0% (Nil)' : `${r}%`}
                </option>
              ))}
            </select>
          </div>
        </div>

        <Input
          label={uiText('ui.hsn_sac_optional')}
          placeholder="e.g. 9987"
          value={hsnSac}
          onChange={(e) => setHsnSac(e.target.value)}
        />

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            {uiText('btn.cancel')}
          </Button>
          <Button type="submit" variant="primary" size="sm" disabled={!name.trim() || unitPrice <= 0}>
            {uiText('ui.add_to_bill')}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

