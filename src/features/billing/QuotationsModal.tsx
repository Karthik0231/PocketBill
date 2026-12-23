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
  onConvertToBill: (quote: Quotation) => Promise<boolean | void>;
}

export const QuotationsModal: React.FC<QuotationsModalProps> = ({
  isOpen,
  onClose,
  onConvertToBill,
}) => {
  const { showToast } = useToast();
  const { t: tLang } = useTranslation();
  const [query, setQuery] = React.useState('');
  const [page, setPage] = React.useState(0);
  const results = useLiveQuery(async () => {
    const term = query.trim().toLowerCase();
    const list = db.quotations.reverse();
    if (term) list.filter(row => [row.quoteNumber, row.customerName, row.customerPhone]
      .some(value => value?.toLowerCase().includes(term)));
    const count = await list.clone().count();
    const last = Math.max(0, Math.ceil(count / 20) - 1);
    const current = Math.min(last, page);
    return { last, current, rows: await list.offset(current * 20).limit(20).toArray() };
  }, [query, page]);
  const quotations = results?.rows;

  if (!isOpen) return null;

  const handleShareWhatsApp = (q: Quotation) => {
    const lines = [
      `*${tLang('ui.quotations')} ${q.quoteNumber}*`,
      `${tLang('common.date')} ${q.date}`,
      q.customerName ? `${tLang('customer.name')} ${q.customerName}` : '',
      '',
      ...q.items.map((it) => `- ${it.name} x${it.quantity} ${it.unit}: ${formatCurrency(it.lineTotalPaise)}`),
      '',
      `*${tLang('common.total')} ${formatCurrency(q.grandTotalPaise)}*`,
      tLang('quote.info'),
    ].filter(Boolean);
    const url = `https://api.whatsapp.com/send?text=${encodeURIComponent(lines.join('\n'))}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={tLang('ui.quotations')} maxWidth="lg">
      <div className="space-y-3 text-xs">
        <input type="search" aria-label={tLang('common.search')} placeholder={tLang('common.search')}
          className="w-full rounded-lg border border-border bg-surface p-3" value={query}
          onChange={e => { setQuery(e.target.value); setPage(0); }} />
        {results && results.last > 0 && <div className="flex items-center justify-between">
          <Button size="sm" disabled={!results.current} onClick={() => setPage(results.current - 1)}>{tLang('ui.previous')}</Button>
          {results.current + 1} / {results.last + 1}
          <Button size="sm" disabled={results.current === results.last} onClick={() => setPage(results.current + 1)}>{tLang('ui.next')}</Button>
        </div>}
        {Boolean(quotations?.length) && <p className="text-content-muted">{tLang('ui.share_an_estimate_or_open_it_at_checkout_stoc')}</p>}

        {!quotations ? <p role="status">{tLang('ui.loading_quotations')}</p> : quotations.length === 0 ? (
          <div className="py-10 text-center text-neutral-400 space-y-2">
            <FileText className="w-9 h-9 mx-auto opacity-40" />
            <p>{tLang('ui.your_saved_quotations_will_appear_here_add_it')}</p>
          </div>
        ) : (
          <div className="max-h-[55vh] overflow-y-auto divide-y divide-border border border-border rounded-xl">
            {quotations.map((q) => (
              <div key={q.id} className="p-3 bg-surface-raised flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-content">{q.quoteNumber}</span>
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${q.status === 'converted'
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                      }`}>
                      {tLang(q.status === 'converted' ? 'quote.used' : q.status === 'expired' ? 'service.expired' : 'ui.open')}
                    </span>
                  </div>
                  <p className="text-neutral-500 mt-0.5">
                    {q.date} {tLang('ui.middot')} {q.customerName || tLang('pos.walk_in')} {tLang('ui.middot')} {q.items.length} {tLang('pos.items')} {tLang('ui.middot')} <strong>{formatCurrency(q.grandTotalPaise)}</strong>
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <Button size="xs" variant="outline" onClick={() => handleShareWhatsApp(q)} title={tLang('ui.share_via_whatsapp')}>
                    <Share2 className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    size="xs"
                    data-convert-quote
                    variant="primary"
                    onClick={async () => {
                      try {
                        if (await onConvertToBill(q) !== false) onClose();
                      } catch { showToast(tLang('common.error'), 'error'); }
                    }}
                    className="gap-1"
                  >
                    <span>{q.status === 'converted' ? tLang('quote.again') : tLang('quote.checkout')}</span>
                    <ArrowRight className="w-3 h-3" />
                  </Button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (q.id && window.confirm(tLang('ui.delete_quotation') + ' · ' + q.quoteNumber + '?')) {
                        await db.quotations.delete(q.id);
                        showToast(`${tLang('notice.deleted')}: ${q.quoteNumber}`, 'info');
                      }
                    }}
                    className="p-1.5 text-neutral-400 hover:text-rose-600"
                    title={tLang('ui.delete_quotation')}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="flex justify-end pt-2">
          <Button variant="outline" size="sm" onClick={onClose}>{tLang('btn.close')}</Button>
        </div>
      </div>
    </Modal>
  );
};
