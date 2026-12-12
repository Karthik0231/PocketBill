import React from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/database/db';
import { Quotation } from '@/types/models';
import { formatCurrency } from '@/lib/calculations/money';
import { useToast } from '@/context/ToastContext';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { FileText, ArrowRight, Share2, Trash2 } from 'lucide-react';

interface QuotationsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConvertToBill: (quote: Quotation) => void;
}

export const QuotationsModal: React.FC<QuotationsModalProps> = ({
  isOpen,
  onClose,
  onConvertToBill,
}) => {
  const { showToast } = useToast();
  const { t: tLang } = useTranslation();
  const quotations = useLiveQuery(() => db.quotations.reverse().limit(50).toArray(), []) || [];

  if (!isOpen) return null;

  const handleShareWhatsApp = (q: Quotation) => {
    const lines = [
      `*Quotation / Estimate: ${q.quoteNumber}*`,
      `Date: ${q.date}`,
      q.customerName ? `Customer: ${q.customerName}` : '',
      '',
      ...q.items.map((it) => `- ${it.name} x${it.quantity} ${it.unit}: ${formatCurrency(it.lineTotalPaise)}`),
      '',
      `*Estimated Total: ${formatCurrency(q.grandTotalPaise)}*`,
      '(Estimate only, not a tax invoice)',
    ].filter(Boolean);
    const url = `https://api.whatsapp.com/send?text=${encodeURIComponent(lines.join('\n'))}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Quotations & Estimates" maxWidth="lg">
      <div className="space-y-3 text-xs">
        <p className="text-neutral-500">
          Saved estimates do not deduct inventory. Convert any quotation to an active POS bill in 1 click.
        </p>

        {quotations.length === 0 ? (
          <div className="py-10 text-center text-neutral-400 space-y-2">
            <FileText className="w-9 h-9 mx-auto opacity-40" />
            <p>No quotations saved yet. Add items to cart and click "Quote" to save an estimate.</p>
          </div>
        ) : (
          <div className="max-h-[55vh] overflow-y-auto divide-y divide-neutral-200 dark:divide-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-xl">
            {quotations.map((q) => (
              <div key={q.id} className="p-3 bg-white dark:bg-neutral-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-neutral-900 dark:text-neutral-100">{q.quoteNumber}</span>
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${q.status === 'converted'
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                      }`}>
                      {q.status}
                    </span>
                  </div>
                  <p className="text-neutral-500 mt-0.5">
                    {q.date} • {q.customerName || 'Walk-in'} • {q.items.length} items • <strong>{formatCurrency(q.grandTotalPaise)}</strong>
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <Button size="xs" variant="outline" onClick={() => handleShareWhatsApp(q)} title="Share via WhatsApp">
                    <Share2 className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    size="xs"
                    variant="primary"
                    onClick={async () => {
                      if (q.id) {
                        await db.quotations.update(q.id, { status: 'converted', updatedAt: new Date().toISOString() });
                      }
                      onConvertToBill(q);
                      onClose();
                    }}
                    className="gap-1"
                  >
                    <span>Convert to Bill</span>
                    <ArrowRight className="w-3 h-3" />
                  </Button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (q.id) {
                        await db.quotations.delete(q.id);
                        showToast(`Deleted ${q.quoteNumber}`, 'info');
                      }
                    }}
                    className="p-1.5 text-neutral-400 hover:text-rose-600"
                    title="Delete quotation"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="flex justify-end pt-2">
          <Button variant="outline" size="sm" onClick={onClose}>{tLang('common.close')}</Button>
        </div>
      </div>
    </Modal>
  );
};
