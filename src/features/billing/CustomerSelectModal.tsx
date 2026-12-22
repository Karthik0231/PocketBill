import { useLiveQuery } from 'dexie-react-hooks';
import { useToast } from '@/context/ToastContext';
import React, { useState } from 'react';
import { db } from '@/lib/database/db';
import { Customer } from '@/types/models';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Search, UserPlus, UserCheck, RotateCcw } from 'lucide-react';
import { CustomerModal } from '../customers/CustomerModal';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { useDomain } from '@/context/DomainContext';

interface CustomerSelectModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedCustomer: Customer | null;
  onSelectCustomer: (customer: Customer | null) => void;
  onSaveNewCustomer: (customer: Partial<Customer>) => Promise<Customer>;
  onRepeatLastBill?: (customer: Customer, items: any[]) => void;
}

export const CustomerSelectModal: React.FC<CustomerSelectModalProps> = ({
  isOpen,
  onClose,
  selectedCustomer,
  onSelectCustomer,
  onSaveNewCustomer,
  onRepeatLastBill,
}) => {
  const { t: tLang } = useTranslation();
  const { t: tDomain } = useDomain();
  const [search, setSearch] = useState('');
  const [isAddOpen, setIsAddOpen] = useState(false);

  const { showToast } = useToast();
  const [after, setAfter] = useState<number[]>([]);
  const pageSize = 40;
  const cursor = after[after.length - 1];
  const results = useLiveQuery(async () => {
    if (!isOpen) return;
    const q = search.trim().toLowerCase();
    const rows: Customer[] = [];
    let key: number | undefined = cursor;
    do {
      const source = key == null ? db.customers.toCollection() : db.customers.where('id').above(key);
      const limit = q ? 1000 : pageSize + 1;
      const batch: Customer[] = await source.limit(limit).toArray();
      for (const row of batch) {
        if (!q || row.name.toLowerCase().includes(q) || row.phone?.includes(q) || row.gstin?.toLowerCase().includes(q)) {
          rows.push(row);
          if (rows.length > pageSize) break;
        }
      }
      if (batch.length < limit) break;
      key = batch[batch.length - 1].id;
    } while (rows.length <= pageSize && key != null);
    return { rows, cursor, search };
  }, [isOpen, cursor, search]);
  const ready = results && results.search === search && results.cursor === cursor;
  const filtered = ready ? results.rows.slice(0, pageSize) : [];

  const handleSelectWalkIn = () => {
    onSelectCustomer(null);
    onClose();
  };

  const handleSelect = (c: Customer) => {
    onSelectCustomer(c);
    onClose();
  };

  const handleCreateCustomer = async (data: Partial<Customer>) => {
    const created = await onSaveNewCustomer(data);
    onSelectCustomer(created);
    setIsAddOpen(false);
    onClose();
  };

  return (
    <>
      <Modal isOpen={isOpen} onClose={onClose} title={tLang('pos.customer_select') || `Select ${tDomain('customer')}`} maxWidth="md">
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Input
                prefixText={<Search className="w-4 h-4 text-neutral-400" /> as any}
                placeholder={tLang('customers.search_placeholder')}
                value={search}
                onChange={(e) => { setSearch(e.target.value); setAfter([]); }}
                autoFocus
              />
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsAddOpen(true)}
              className="shrink-0"
            >
              <UserPlus className="w-4 h-4 mr-1.5" />
              <span>{tLang('btn.add')}</span>
            </Button>
          </div>

          {/* Walk-in option */}
          <button
            onClick={handleSelectWalkIn}
            className={`w-full flex items-center justify-between p-3 rounded-lg border text-left transition-colors ${!selectedCustomer
                ? 'border-brand-600 bg-brand-50/60 dark:bg-brand-950/40 text-content'
                : 'border-border hover:bg-neutral-50 dark:hover:bg-neutral-850'
              }`}
          >
            <div>
              <span className="font-semibold text-sm">{tLang('pos.walk_in')}</span>
              <p className="text-xs text-neutral-500">{tLang('ui.walk_in')} {tDomain('customer')}</p>
            </div>
            {!selectedCustomer && <UserCheck className="w-5 h-5 text-brand-600 dark:text-brand-400" />}
          </button>

          {/* List of existing customers */}
          <div className="max-h-64 overflow-y-auto divide-y divide-border border border-border rounded-lg">
            {filtered.length === 0 ? (
              <div className="p-4 text-center text-xs text-neutral-500">
                {tLang(ready ? 'table.empty' : 'common.loading')}
              </div>
            ) : (
              filtered.map((c) => {
                const isSelected = selectedCustomer?.id === c.id;
                return (
                  <div key={c.id}
                    className={`w-full flex items-center justify-between p-3 text-left transition-colors ${isSelected
                        ? 'bg-brand-50/80 dark:bg-brand-950/50'
                        : 'hover:bg-neutral-50 dark:hover:bg-neutral-850'
                      }`}
                  >
                    <button type="button" className="flex-1 min-w-0 text-left break-words" onClick={() => handleSelect(c)}>
                      <div className="font-semibold text-xs sm:text-sm text-content">
                        {c.name}
                      </div>
                      <div className="text-[11px] text-neutral-500 flex items-center gap-2 mt-0.5">
                        {c.phone && <span>{tLang('ui.ph')} {c.phone}</span>}
                        {c.gstin && <span>{tLang('ui.gst')} {c.gstin}</span>}
                        {(c.loyaltyPoints || 0) > 0 && (
                          <span className="px-1.5 py-0.2 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-semibold">
                            {c.loyaltyPoints} {tLang('ui.pts')}
                          </span>
                        )}
                      </div>
                    </button>
                    <div className="flex items-center gap-2">
                      {onRepeatLastBill && c.id && (
                        <button
                          type="button"
                          onClick={async (e) => {
                            e.stopPropagation();
                            const lastInv = await db.invoices
                              .where('customerId')
                              .equals(c.id!)
                              .reverse()
                              .filter(invoice => invoice.status !== 'cancelled' && invoice.items.length > 0)
                              .first();
                            if (lastInv && lastInv.status !== 'cancelled' && lastInv.items.length > 0) {
                              onRepeatLastBill(c, lastInv.items);
                              onClose();
                            } else showToast(tLang('table.empty'), 'info');
                          }}
                          title={tLang('ui.repeat_last_bill_for_this_customer')}
                          className="px-2 py-1 rounded border border-border hover:bg-surface-subtle text-[10px] font-semibold text-neutral-600 dark:text-neutral-300 flex items-center gap-1"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>{tLang('ui.repeat')}</span>
                        </button>
                      )}
                      {isSelected && <UserCheck className="w-4 h-4 text-brand-600 dark:text-brand-400" />}
                    </div>
                  </div>
                );
              })
            )}
          </div>
          {(after.length > 0 || (ready && results.rows.length > pageSize)) && (
            <div className="flex items-center justify-between gap-2">
              <Button size="sm" variant="outline" disabled={!after.length} onClick={() => setAfter(after.slice(0, -1))}>{tLang('ui.previous')}</Button>
              <span>{after.length + 1}</span>
              <Button size="sm" variant="outline" disabled={!ready || results.rows.length <= pageSize}
                onClick={() => setAfter([...after, filtered[pageSize - 1].id!])}>{tLang('ui.next')}</Button>
            </div>
          )}
        </div>
      </Modal>

      {/* Quick Add Customer sub-modal */}
      <CustomerModal
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        onSave={handleCreateCustomer}
      />
    </>
  );
};

