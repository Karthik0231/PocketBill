import React, { useEffect, useState } from 'react';
import { db } from '@/lib/database/db';
import { HeldBill } from '@/types/models';
import { formatCurrency } from '@/lib/calculations/money';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/context/ToastContext';
import { PauseCircle, PlayCircle, Trash2, Clock, User, ShoppingBag } from 'lucide-react';

interface HeldBillsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onResumeBill: (billData: any) => void;
}

export const HeldBillsModal: React.FC<HeldBillsModalProps> = ({
  isOpen,
  onClose,
  onResumeBill,
}) => {
  const { showToast } = useToast();
  const [heldBills, setHeldBills] = useState<HeldBill[]>([]);
  const [loading, setLoading] = useState(true);

  const loadHeldBills = async () => {
    try {
      setLoading(true);
      const bills = await db.heldBills.reverse().sortBy('heldAt');
      setHeldBills(bills);
    } catch (err) {
      console.error('Failed to load held bills:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadHeldBills();
    }
  }, [isOpen]);

  const handleResume = async (bill: HeldBill) => {
    try {
      if (bill.id) {
        await db.heldBills.delete(bill.id);
      }
      onResumeBill(bill.cartData);
      showToast('Held bill resumed', 'success');
      onClose();
    } catch (err) {
      console.error('Failed to resume bill:', err);
      showToast('Could not resume bill', 'error');
    }
  };

  const handleDelete = async (billId?: number) => {
    if (!billId) return;
    try {
      await db.heldBills.delete(billId);
      setHeldBills((prev) => prev.filter((b) => b.id !== billId));
      showToast('Parked bill discarded', 'info');
    } catch (err) {
      console.error('Failed to discard held bill:', err);
      showToast('Could not discard bill', 'error');
    }
  };

  const formatElapsedTime = (isoString: string) => {
    const diffSecs = Math.floor((Date.now() - new Date(isoString).getTime()) / 1000);
    if (diffSecs < 60) return `${diffSecs}s ago`;
    const diffMins = Math.floor(diffSecs / 60);
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMins / 60);
    return `${diffHours}h ago`;
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Parked / Held Bills" size="lg">
      <div className="space-y-4">
        <p className="text-xs text-neutral-500">
          Bills held while customers pick extra items or step away. Resume any bill to restore its cart.
        </p>

        {loading ? (
          <div className="py-12 text-center text-sm text-neutral-400">Loading held bills...</div>
        ) : heldBills.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <PauseCircle className="w-10 h-10 mx-auto text-neutral-300 dark:text-neutral-600" />
            <p className="text-sm font-medium text-neutral-600 dark:text-neutral-400">
              No bills currently parked
            </p>
            <p className="text-xs text-neutral-400">
              Use "Hold Bill" (F6) during billing to park the current cart and serve the next customer.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5 max-h-[60vh] overflow-y-auto pr-1">
            {heldBills.map((bill) => (
              <div
                key={bill.id}
                className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/60 hover:border-brand-300 dark:hover:border-brand-800 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-neutral-900 dark:text-neutral-100 flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-neutral-400" />
                      {bill.customerName || 'Walk-in Customer'}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400 border border-amber-200 dark:border-amber-900/50">
                      <Clock className="w-3 h-3" />
                      {formatElapsedTime(bill.heldAt)}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 text-xs text-neutral-500">
                    <span className="flex items-center gap-1">
                      <ShoppingBag className="w-3 h-3 text-neutral-400" />
                      {bill.itemsCount} {bill.itemsCount === 1 ? 'item' : 'items'}
                    </span>
                    {bill.customerPhone && (
                      <span>Phone: {bill.customerPhone}</span>
                    )}
                    {bill.note && (
                      <span className="italic">"{bill.note}"</span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3 pt-2 sm:pt-0 border-t sm:border-t-0 border-neutral-100 dark:border-neutral-800">
                  <div className="text-left sm:text-right">
                    <p className="text-[11px] text-neutral-400">Est. Total</p>
                    <p className="text-sm font-bold text-brand-700 dark:text-brand-400">
                      {formatCurrency(bill.estimatedTotalPaise)}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleDelete(bill.id)}
                      className="text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/30 p-2"
                      title="Discard Bill"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => handleResume(bill)}
                      className="gap-1.5 bg-brand-700 hover:bg-brand-800 text-white font-medium"
                    >
                      <PlayCircle className="w-4 h-4" />
                      <span>Resume</span>
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="pt-2 flex justify-end">
          <Button variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </Modal>
  );
};

