import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { documentJournal } from '@/lib/calculations/document-journal';
import { formatCurrency } from '@/lib/calculations/money';
import { branch } from '@/lib/database/branch';
import { csvCell } from '@/lib/export/csv-export';
import { downloadFile } from '@/lib/export/json-backup';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/context/ToastContext';

export function DocumentJournal({ start, end }: { start: string; end: string }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const result = useLiveQuery(async () => {
    if (!open) return;
    try { return await documentJournal(start, end); } catch { return null; }
  }, [start, end, open, retry]);
  const headers = ['journal.account', 'journal.debit', 'journal.credit'];
  async function exportRows() {
    setBusy(true);
    try {
      const parts: Blob[] = [];
      let buffer = '\uFEFF' + ['common.date', 'journal.reference', ...headers].map(key => csvCell(t(key))).join(',');
      await documentJournal(start, end, (date, ref, account, debit, credit) => {
        buffer += '\r\n' + [date, ref, t(account), (debit / 100).toFixed(2), (credit / 100).toFixed(2)].map(csvCell).join(',');
        if (buffer.length >= 65536) { parts.push(new Blob([buffer])); buffer = ''; }
      });
      downloadFile(new Blob([...parts, buffer]), branch + '-' + start + '-' + end + '.csv', 'text/csv');
    } catch { showToast(t('common.error'), 'error'); }
    finally { setBusy(false); }
  }
  const rows = result?.totals ?? [];
  const sum = (side: 'debit' | 'credit') => rows.reduce((total, row) => total + row[side], 0);
  return (
    <details className="pb-card p-4" onToggle={event => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer text-sm font-semibold">{t('journal.title')} · {branch}</summary>
      <p className="my-3 text-xs text-content-muted">{t('journal.scope')}</p>
      {open && (result === null ? <Button onClick={() => setRetry(retry + 1)}>{t('common.error')} ↻</Button>
        : !result ? <p role="status">{t('common.loading')}</p> : !result.documents ? <p>{t('ui.no_match')}</p> :
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm tabular-nums">
              <thead className="bg-surface-subtle text-xs text-content-muted">
                <tr>{headers.map(key => <th key={key} className="p-2 first:text-left">{t(key)}</th>)}</tr>
              </thead>
              <tbody>{rows.map(row => (
                <tr key={row.account} className="border-b border-border hover:bg-surface-subtle">
                  <th scope="row" className="p-2 text-left font-medium">{t(row.account)}</th>
                  <td className="p-2">{row.debit ? formatCurrency(row.debit) : '—'}</td>
                  <td className="p-2">{row.credit ? formatCurrency(row.credit) : '—'}</td>
                </tr>
              ))}</tbody>
              <tfoot className="font-semibold"><tr>
                <th className="p-2 text-left">{t('common.total')} ({result.documents})</th>
                <td className="p-2">{formatCurrency(sum('debit'))}</td>
                <td className="p-2">{formatCurrency(sum('credit'))}</td>
              </tr></tfoot>
            </table>
          </div>
          <Button size="sm" className="mt-3" disabled={busy} onClick={exportRows}>
            {busy ? t('common.loading') : t('btn.export_csv')}
          </Button>
        </>)}
    </details>
  );
}
