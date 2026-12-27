import { useToast } from '@/context/ToastContext';
import { escapeHtml } from '@/lib/printing/escape';
import React, { useState } from 'react';
import { Printer, Share2 } from 'lucide-react';
import { db } from '@/lib/database/db';
import { useLiveQuery } from 'dexie-react-hooks';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { useSettings } from '@/context/SettingsContext';



export const PriestsDailyListView: React.FC = () => {
  const { showToast } = useToast();
  const { t: tLang, locale } = useTranslation();
  const { settings } = useSettings();
  const [date, setDate] = useState(() => new Date().toLocaleDateString('sv-SE'));
  const [filterSeva, setFilterSeva] = useState('');
  const [filterSlot, setFilterSlot] = useState('');
  const sevas = useLiveQuery(() => db.sevas.toArray(), []) ?? [];
  const records = useLiveQuery(async () => ({
    date, rows: await db.sevaBookings.where('date').equals(date).filter(b => b.status === 'booked').sortBy('tokenNo'),
  }), [date]);
  const loading = records?.date !== date;
  const matching = records?.date === date ? records.rows.filter(b => !filterSeva || String(b.sevaId) === filterSeva) : [];
  const slots = [...new Set(matching.map(b => b.slot))].sort();
  const slot = slots.includes(filterSlot) ? filterSlot : '';
  const bookings = slot ? matching.filter(b => b.slot === slot) : matching;
  const day = date ? new Date(date + 'T00:00:00').toLocaleDateString(locale + '-IN') : '';
  const title = [settings.business.name, tLang('ui.priest_daily_list')].filter(Boolean).join(' — ');

  const printList = () => {
    const columns = ['temple.token', 'ui.devotee', 'temple.seva', 'temple.slot', 'temple.gothra', 'temple.nakshatra', 'temple.sankalpa'];
    const html = `<!DOCTYPE html><html lang="${locale}"><head><title>${escapeHtml(title)}</title>
<style>
body { font-family: Arial, sans-serif; font-size: 12px; padding: 20px; }
h1 { font-size: 16px; margin-bottom: 4px; }
h2 { font-size: 13px; color: #555; margin-bottom: 12px; }
table { width: 100%; border-collapse: collapse; }
tr { break-inside: avoid; }
th, td { overflow-wrap: anywhere; border: 1px solid #ccc; padding: 6px 8px; text-align: left; }
th { background: #f5f5f5; font-weight: bold; }
@media print { @page { margin: 15mm; } }
</style></head><body>
<h1>${escapeHtml(title)}</h1>
        <h2>${escapeHtml(day)}${filterSeva ? ' | ' + escapeHtml(sevas.find(s => String(s.id) === filterSeva)?.name || '') : ''}</h2>
        <table>
          <thead><tr>${columns.map(key => `<th>${escapeHtml(tLang(key))}</th>`).join('')}</tr></thead>
          <tbody>
${bookings.map((b) => `<tr>
<td>${escapeHtml(b.tokenNo)}</td>
<td>${escapeHtml(b.devoteeName)}</td>
<td>${escapeHtml(b.sevaName)}${b.sevaNameKn ? `<br><small>${escapeHtml(b.sevaNameKn)}</small>` : ''}</td>
<td>${escapeHtml(b.slot)}</td>
<td>${escapeHtml(b.gothra || '-')}</td>
<td>${escapeHtml(b.nakshatra || '-')}</td>
<td style="font-size:10px">${escapeHtml(b.sankalpa || '-')}</td>
</tr>`).join('')}
</tbody>
</table>
<p style="margin-top:16px;font-size:10px;color:#888">${escapeHtml(tLang('common.total'))}: ${bookings.length} | ${new Date().toLocaleString(locale + '-IN')}</p>
</body></html>`;
    const win = window.open('', '_blank', 'width=900,height=600');
    if (win) { win.document.write(html); win.document.close(); win.print(); }
    else showToast(tLang('print.blocked'), 'error');
  };

  const shareAsText = async () => {
    const text = [
      title,
      `${tLang('common.date')}: ${day}`,
      '',
      ...bookings.map((b) =>
        `${b.tokenNo}. ${b.devoteeName} | ${b.sevaName} | ${b.slot} | ${tLang('temple.gothra')}: ${b.gothra || '-'} | ${tLang('temple.nakshatra')}: ${b.nakshatra || '-'}`
      ),
      '',
      `${tLang('common.total')}: ${bookings.length}`,
    ].join('\n');

    try {
      if (navigator.share) await navigator.share({ title, text });
      else {
        await navigator.clipboard.writeText(text);
        showToast(tLang('common.copied'), 'success');
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) showToast(tLang('common.error'), 'error');
    }
  };

  return (
    <div className="max-w-5xl mx-auto">
      <div className="flex flex-wrap gap-3 items-center justify-between mb-5">
        <div>
          <h1 className="text-lg font-bold text-content">{tLang('temple.daily_list')}</h1>
          <p className="text-xs text-content-muted mt-0.5">{bookings.length} {tLang('ui.bookings_for')} {day}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button disabled={!bookings.length} onClick={printList}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border text-content text-xs font-medium hover:bg-surface-subtle">
            <Printer className="w-3.5 h-3.5" />
            {tLang('temple.print_list')}
          </button>
          <button disabled={!bookings.length} onClick={shareAsText}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border text-content text-xs font-medium hover:bg-surface-subtle">
            <Share2 className="w-3.5 h-3.5" />
            {tLang('temple.share_text')}
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2 mb-4">
        <input type="date"
          className="max-w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
          aria-label={tLang('common.date')} value={date} onChange={e => { setDate(e.target.value); setFilterSlot(''); }} />
        <select
          className="max-w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
          aria-label={tLang('temple.seva')} value={filterSeva} onChange={e => { setFilterSeva(e.target.value); setFilterSlot(''); }}>
          <option value="">{tLang('ui.all_sevas')}</option>
          {sevas.map((s) => <option key={s.id} value={String(s.id)}>{s.name}</option>)}
        </select>
        <select
          className="max-w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
          aria-label={tLang('temple.slot')} value={slot} onChange={(e) => setFilterSlot(e.target.value)}>
          <option value="">{tLang('ui.all_slots')}</option>
          {slots.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      {loading ? (
        <div className="text-center text-content-muted text-sm py-12">{tLang('common.loading')}</div>
      ) : bookings.length === 0 ? (
        <div className="text-center text-content-muted text-sm py-12">{tLang('ui.no_bookings_found_for_the_selected_filters')}</div>
      ) : (
        <div className="bg-surface rounded-xl border border-border overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-surface-subtle">
              <tr>
                <th className="text-left px-3 py-2 text-xs font-semibold text-content-muted w-10">{tLang('temple.token')}</th>
                <th className="text-left px-3 py-2 text-xs font-semibold text-content-muted">{tLang('ui.devotee')}</th>
                <th className="text-left px-3 py-2 text-xs font-semibold text-content-muted">{tLang('temple.seva')}</th>
                <th className="text-left px-3 py-2 text-xs font-semibold text-content-muted">{tLang('temple.slot')}</th>
                <th className="text-left px-3 py-2 text-xs font-semibold text-content-muted">{tLang('temple.gothra')}</th>
                <th className="text-left px-3 py-2 text-xs font-semibold text-content-muted">{tLang('temple.nakshatra')}</th>
                <th className="text-left px-3 py-2 text-xs font-semibold text-content-muted max-w-xs">{tLang('temple.sankalpa')}</th>
              </tr>
            </thead>
            <tbody>
              {bookings.map((b) => (
                <tr key={b.id} className="border-t border-border hover:bg-surface-subtle/50">
                  <td className="px-3 py-2.5 font-bold text-accent text-sm">{b.tokenNo}</td>
                  <td className="px-3 py-2.5">
                    <p className="font-medium text-content text-sm">{b.devoteeName}</p>
                    {b.devoteePhone && <p className="text-xs text-content-muted">{b.devoteePhone}</p>}
                    {b.names && b.names.length > 0 && (
                      <p className="text-xs text-content-muted">{b.names.join(', ')}</p>
                    )}
                  </td>
                  <td className="px-3 py-2.5">
                    <p className="text-sm text-content">{b.sevaName}</p>
                    {b.sevaNameKn && <p className="text-xs text-content-muted">{b.sevaNameKn}</p>}
                  </td>
                  <td className="px-3 py-2.5 text-xs text-content">{b.slot}</td>
                  <td className="px-3 py-2.5 text-xs text-content-muted">{b.gothra || '-'}</td>
                  <td className="px-3 py-2.5 text-xs text-content-muted">{b.nakshatra || '-'}</td>
                  <td className="px-3 py-2.5 text-xs text-content-muted max-w-xs leading-relaxed">{b.sankalpa || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

