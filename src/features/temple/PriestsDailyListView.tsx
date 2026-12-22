import { useToast } from '@/context/ToastContext';
import { escapeHtml } from '@/lib/printing/escape';
import React, { useState, useEffect, useCallback } from 'react';
import { Printer, Share2 } from 'lucide-react';
import { db } from '@/lib/database/db';
import { SevaBooking, SevaItem } from '@/types/models';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { useSettings } from '@/context/SettingsContext';

const TODAY = new Date().toLocaleDateString('sv-SE');

export const PriestsDailyListView: React.FC = () => {
  const { showToast } = useToast();
  const { t: tLang } = useTranslation();
  const { settings } = useSettings();
  const [date, setDate] = useState(TODAY);
  const [filterSeva, setFilterSeva] = useState('');
  const [filterSlot, setFilterSlot] = useState('');
  const [bookings, setBookings] = useState<SevaBooking[]>([]);
  const [sevas, setSevas] = useState<SevaItem[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [all, allSevas] = await Promise.all([
        db.sevaBookings.where('date').equals(date).toArray(),
        db.sevas.toArray(),
      ]);
      setSevas(allSevas);
      let filtered = all.filter((b) => b.status === 'booked');
      if (filterSeva) filtered = filtered.filter((b) => String(b.sevaId) === filterSeva);
      if (filterSlot) filtered = filtered.filter((b) => b.slot === filterSlot);
      filtered.sort((a, b) => a.tokenNo - b.tokenNo);
      setBookings(filtered);
    } finally {
      setLoading(false);
    }
  }, [date, filterSeva, filterSlot]);

  useEffect(() => { load(); }, [load]);

  const slots = [...new Set(bookings.map((b) => b.slot))].sort();

  const printList = () => {
    const temple = settings.business.name || 'Temple';
    const html = `<!DOCTYPE html><html><head><title>Priest Daily List</title>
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
<h1>${escapeHtml(temple)} — ${tLang('temple.daily_list')}</h1>
<h2>${escapeHtml(date)}${filterSeva ? ` | Seva: ${escapeHtml(sevas.find((s) => String(s.id) === filterSeva)?.name || '')}` : ''}</h2>
<table>
<thead><tr><th>Token</th><th>Devotee</th><th>Seva</th><th>Slot</th><th>Gothra</th><th>Nakshatra</th><th>Sankalpa</th></tr></thead>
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
<p style="margin-top:16px;font-size:10px;color:#888">Total: ${bookings.length} bookings | Printed: ${new Date().toLocaleString()}</p>
</body></html>`;
    const win = window.open('', '_blank', 'width=900,height=600');
    if (win) { win.document.write(html); win.document.close(); win.print(); }
    else showToast(tLang('print.blocked'), 'error');
  };

  const shareAsText = () => {
    const temple = settings.business.name || 'Temple';
    const text = [
      `${temple} - Priest Daily List`,
      `Date: ${date}`,
      '',
      ...bookings.map((b) =>
        `${b.tokenNo}. ${b.devoteeName} | ${b.sevaName} | ${b.slot} | Gothra: ${b.gothra || '-'} | Nakshatra: ${b.nakshatra || '-'}`
      ),
      '',
      `Total: ${bookings.length}`,
    ].join('\n');

    if (navigator.share) {
      navigator.share({ title: tLang('ui.priest_daily_list'), text }).catch(() => {});
    } else {
      navigator.clipboard.writeText(text).then(() => {});
    }
  };

  return (
    <div className="max-w-5xl mx-auto">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-lg font-bold text-content">{tLang('temple.daily_list')}</h1>
          <p className="text-xs text-content-muted mt-0.5">{bookings.length} {tLang('ui.bookings_for')} {date}</p>
        </div>
        <div className="flex gap-2">
          <button onClick={printList}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border text-content text-xs font-medium hover:bg-surface-subtle">
            <Printer className="w-3.5 h-3.5" />
            {tLang('temple.print_list')}
          </button>
          <button onClick={shareAsText}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border text-content text-xs font-medium hover:bg-surface-subtle">
            <Share2 className="w-3.5 h-3.5" />
            {tLang('temple.share_text')}
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2 mb-4">
        <input type="date"
          className="px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
          value={date} onChange={(e) => setDate(e.target.value)} />
        <select
          className="px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
          value={filterSeva} onChange={(e) => setFilterSeva(e.target.value)}>
          <option value="">{tLang('ui.all_sevas')}</option>
          {sevas.map((s) => <option key={s.id} value={String(s.id)}>{s.name}</option>)}
        </select>
        <select
          className="px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
          value={filterSlot} onChange={(e) => setFilterSlot(e.target.value)}>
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

