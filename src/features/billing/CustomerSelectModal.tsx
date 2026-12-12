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
  customers: Customer[];
  selectedCustomer: Customer | null;
  onSelectCustomer: (customer: Customer | null) => void;
  onSaveNewCustomer: (customer: Partial<Customer>) => Promise<Customer>;
  onRepeatLastBill?: (customer: Customer, items: any[]) => void;
}

export const CustomerSelectModal: React.FC<CustomerSelectModalProps> = ({
  isOpen,
  onClose,
  customers,
  selectedCustomer,
  onSelectCustomer,
  onSaveNewCustomer,
  onRepeatLastBill,
}) => {
  const { t: tLang } = useTranslation();
  const { t: tDomain } = useDomain();
  const [search, setSearch] = useState('');
  const [isAddOpen, setIsAddOpen] = useState(false);

  const filtered = customers.filter((c) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return c.name.toLowerCase().includes(q) || (c.phone && c.phone.includes(q)) || (c.gstin && c.gstin.toLowerCase().includes(q));
  });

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
                onChange={(e) => setSearch(e.target.value)}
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
              <span>{tLang('common.add')}</span>
            </Button>
          </div>

          {/* Walk-in option */}
          <button
            onClick={handleSelectWalkIn}
            className={`w-full flex items-center justify-between p-3 rounded-lg border text-left transition-colors ${!selectedCustomer
                ? 'border-brand-600 bg-brand-50/60 dark:bg-brand-950/40 text-neutral-900 dark:text-neutral-100'
                : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-850'
              }`}
          >
            <div>
              <span className="font-semibold text-sm">{tLang('pos.walk_in')}</span>
              <p className="text-xs text-neutral-500">Walk-in {tDomain('customer')}</p>
            </div>
            {!selectedCustomer && <UserCheck className="w-5 h-5 text-brand-600 dark:text-brand-400" />}
          </button>

          {/* List of existing customers */}
          <div className="max-h-64 overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-lg">
            {filtered.length === 0 ? (
              <div className="p-4 text-center text-xs text-neutral-500">
                {tLang('common.no_results')}
              </div>
            ) : (
              filtered.map((c) => {
                const isSelected = selectedCustomer?.id === c.id;
                return (
                  <button
                    key={c.id}
                    onClick={() => handleSelect(c)}
                    className={`w-full flex items-center justify-between p-3 text-left transition-colors ${isSelected
                        ? 'bg-brand-50/80 dark:bg-brand-950/50'
                        : 'hover:bg-neutral-50 dark:hover:bg-neutral-850'
                      }`}
                  >
                    <div>
                      <div className="font-semibold text-xs sm:text-sm text-neutral-900 dark:text-neutral-100">
                        {c.name}
                      </div>
                      <div className="text-[11px] text-neutral-500 flex items-center gap-2 mt-0.5">
                        {c.phone && <span>Ph: {c.phone}</span>}
                        {c.gstin && <span>• GST: {c.gstin}</span>}
                        {(c.loyaltyPoints || 0) > 0 && (
                          <span className="px-1.5 py-0.2 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-semibold">
                            {c.loyaltyPoints} pts
                          </span>
                        )}
                      </div>
                    </div>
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
                              .first();
                            if (lastInv && lastInv.status !== 'cancelled' && lastInv.items.length > 0) {
                              onRepeatLastBill(c, lastInv.items);
                              onClose();
                            }
                          }}
                          title="Repeat last bill for this customer"
                          className="px-2 py-1 rounded border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-[10px] font-semibold text-neutral-600 dark:text-neutral-300 flex items-center gap-1"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Repeat</span>
                        </button>
                      )}
                      {isSelected && <UserCheck className="w-4 h-4 text-brand-600 dark:text-brand-400" />}
                    </div>
                  </button>
                );
              })
            )}
          </div>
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

