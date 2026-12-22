import React, { useState, useEffect, useCallback } from 'react';
import { Download } from 'lucide-react';
import { db } from '@/lib/database/db';
import { SevaBooking, TempleDonation, HundiCollection } from '@/types/models';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { formatPaiseToRupeeString } from '@/lib/calculations/money';

type ReportTab = 'by_seva' | 'by_head' | 'hundi' | 'donor_register' | '80g' | 'cash_book';

const TODAY = new Date().toLocaleDateString('sv-SE');
const FY_START = `${new Date().getFullYear()}-04-01`;

const exportCsv = (rows: string[][], filename: string) => {
  const content = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([content], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
};

export const TempleReportsView: React.FC = () => {
  const { t: tLang } = useTranslation();
  const [tab, setTab] = useState<ReportTab>('by_seva');
  const [from, setFrom] = useState(FY_START);
  const [to, setTo] = useState(TODAY);
  const [bookings, setBookings] = useState<SevaBooking[]>([]);
  const [donations, setDonations] = useState<TempleDonation[]>([]);
  const [hundis, setHundis] = useState<HundiCollection[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [b, d, h] = await Promise.all([
        db.sevaBookings.where('date').between(from, to, true, true).toArray(),
        db.donations.where('date').between(from, to, true, true).toArray(),
        db.hundiCollections.where('date').between(from, to, true, true).toArray(),
      ]);
      setBookings(b.filter((x) => x.status === 'booked'));
      setDonations(d);
      setHundis(h);
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => { load(); }, [load]);

  // ---- By Seva ----
  const bySeva = (() => {
    const map = new Map<string, { name: string; count: number; totalPaise: number }>();
    for (const b of bookings) {
      const existing = map.get(b.sevaName) || { name: b.sevaName, count: 0, totalPaise: 0 };
      map.set(b.sevaName, { ...existing, count: existing.count + 1, totalPaise: existing.totalPaise + b.amountPaise });
    }
    return [...map.values()].sort((a, b) => b.totalPaise - a.totalPaise);
  })();

  // ---- By Head ----
  const byHead = (() => {
    const map = new Map<string, { head: string; count: number; totalPaise: number }>();
    for (const d of donations) {
      const key = d.head === 'custom' ? (d.headCustomName || 'Custom') : d.head;
      const existing = map.get(key) || { head: key, count: 0, totalPaise: 0 };
      map.set(key, { ...existing, count: existing.count + 1, totalPaise: existing.totalPaise + d.amountPaise });
    }
    return [...map.values()].sort((a, b) => b.totalPaise - a.totalPaise);
  })();

  const totalBookingsPaise = bookings.reduce((s, b) => s + b.amountPaise, 0);
  const totalDonationsPaise = donations.reduce((s, d) => s + d.amountPaise, 0);
  const totalHundiPaise = hundis.reduce((s, h) => s + h.totalAmountPaise, 0);

  const TABS: { id: ReportTab; label: string }[] = [
    { id: 'by_seva', label: tLang('temple.collection_by_seva') },
    { id: 'by_head', label: tLang('temple.collection_by_head') },
    { id: 'hundi', label: tLang('temple.hundi_reconciliation') },
    { id: 'donor_register', label: tLang('temple.donor_register') },
    { id: '80g', label: tLang('temple.80g_register') },
    { id: 'cash_book', label: tLang('temple.cash_book') },
  ];

  return (
    <div className="max-w-5xl mx-auto">
      <div className="mb-5">
        <h1 className="text-lg font-bold text-content">{tLang('temple.reports')}</h1>
      </div>

      {/* Date Range */}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <input type="date" className="px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
          value={from} onChange={(e) => setFrom(e.target.value)} />
        <span className="text-content-muted text-sm">to</span>
        <input type="date" className="px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
          value={to} onChange={(e) => setTo(e.target.value)} />
        <button onClick={load} className="px-3 py-2 rounded-lg border border-border text-content text-sm font-medium hover:bg-surface-subtle">
          {tLang('ui.apply')}
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-3 gap-3 mb-5">
        <div className="bg-surface rounded-xl border border-border p-3">
          <p className="text-xs text-content-muted">{tLang('ui.seva_collection')}</p>
          <p className="font-bold text-base text-content mt-0.5">{formatPaiseToRupeeString(totalBookingsPaise)}</p>
          <p className="text-xs text-content-muted">{bookings.length} {tLang('ui.bookings')}</p>
        </div>
        <div className="bg-surface rounded-xl border border-border p-3">
          <p className="text-xs text-content-muted">{tLang('temple.donations')}</p>
          <p className="font-bold text-base text-content mt-0.5">{formatPaiseToRupeeString(totalDonationsPaise)}</p>
          <p className="text-xs text-content-muted">{donations.length}{tLang('temple.donations')}</p>
        </div>
        <div className="bg-surface rounded-xl border border-border p-3">
          <p className="text-xs text-content-muted">{tLang('temple.hundi')}</p>
          <p className="font-bold text-base text-content mt-0.5">{formatPaiseToRupeeString(totalHundiPaise)}</p>
          <p className="text-xs text-content-muted">{hundis.length} {tLang('ui.counts')}</p>
        </div>
      </div>

      {/* Tab nav */}
      <div className="flex flex-wrap gap-1 mb-4 bg-surface-subtle rounded-lg p-1">
        {TABS.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all whitespace-nowrap ${
              tab === t.id ? 'bg-surface shadow-sm text-content' : 'text-content-muted hover:text-content'
            }`}>
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="text-center text-content-muted text-sm py-12">{tLang('common.loading')}</div>
      ) : (
        <>
          {/* By Seva */}
          {tab === 'by_seva' && (
            <div className="bg-surface rounded-xl border border-border overflow-hidden">
              <div className="flex items-center justify-between p-3 border-b border-border">
                <span className="text-xs font-semibold text-content-muted uppercase tracking-wide">{tLang('temple.collection_by_seva')}</span>
                <button onClick={() => exportCsv(
                  [['Seva', 'Bookings', 'Amount'], ...bySeva.map((r) => [r.name, String(r.count), (r.totalPaise / 100).toFixed(2)])],
                  'collection-by-seva.csv'
                )} className="flex items-center gap-1 text-xs text-content-muted hover:text-content">
                  <Download className="w-3.5 h-3.5" /> {tLang('temple.export_csv')}
                </button>
              </div>
              <table className="w-full text-sm">
                <thead className="bg-surface-subtle">
                  <tr>
                    <th className="text-left px-3 py-2 text-xs font-semibold text-content-muted">{tLang('ui.seva')}</th>
                    <th className="text-right px-3 py-2 text-xs font-semibold text-content-muted">{tLang('ui.bookings_1')}</th>
                    <th className="text-right px-3 py-2 text-xs font-semibold text-content-muted">{tLang('common.amount')}</th>
                  </tr>
                </thead>
                <tbody>
                  {bySeva.map((r) => (
                    <tr key={r.name} className="border-t border-border">
                      <td className="px-3 py-2 text-content">{r.name}</td>
                      <td className="px-3 py-2 text-right text-content">{r.count}</td>
                      <td className="px-3 py-2 text-right font-mono text-content">{formatPaiseToRupeeString(r.totalPaise)}</td>
                    </tr>
                  ))}
                  {bySeva.length === 0 && (
                    <tr><td colSpan={3} className="px-3 py-6 text-center text-xs text-content-muted">{tLang('ui.no_bookings_in_this_period')}</td></tr>
                  )}
                </tbody>
                {bySeva.length > 0 && (
                  <tfoot className="bg-surface-subtle border-t-2 border-border">
                    <tr>
                      <td className="px-3 py-2 font-bold text-content">{tLang('common.total')}</td>
                      <td className="px-3 py-2 text-right font-bold text-content">{bookings.length}</td>
                      <td className="px-3 py-2 text-right font-bold font-mono text-content">{formatPaiseToRupeeString(totalBookingsPaise)}</td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}

          {/* By Head */}
          {tab === 'by_head' && (
            <div className="bg-surface rounded-xl border border-border overflow-hidden">
              <div className="flex items-center justify-between p-3 border-b border-border">
                <span className="text-xs font-semibold text-content-muted uppercase tracking-wide">{tLang('temple.collection_by_head')}</span>
                <button onClick={() => exportCsv(
                  [['Head', 'Count', 'Amount'], ...byHead.map((r) => [r.head, String(r.count), (r.totalPaise / 100).toFixed(2)])],
                  'collection-by-head.csv'
                )} className="flex items-center gap-1 text-xs text-content-muted hover:text-content">
                  <Download className="w-3.5 h-3.5" /> {tLang('temple.export_csv')}
                </button>
              </div>
              <table className="w-full text-sm">
                <thead className="bg-surface-subtle">
                  <tr>
                    <th className="text-left px-3 py-2 text-xs font-semibold text-content-muted">{tLang('ui.head')}</th>
                    <th className="text-right px-3 py-2 text-xs font-semibold text-content-muted">{tLang('ui.count')}</th>
                    <th className="text-right px-3 py-2 text-xs font-semibold text-content-muted">{tLang('common.amount')}</th>
                  </tr>
                </thead>
                <tbody>
                  {byHead.map((r) => (
                    <tr key={r.head} className="border-t border-border">
                      <td className="px-3 py-2 text-content capitalize">{r.head.replace(/_/g, ' ')}</td>
                      <td className="px-3 py-2 text-right text-content">{r.count}</td>
                      <td className="px-3 py-2 text-right font-mono text-content">{formatPaiseToRupeeString(r.totalPaise)}</td>
                    </tr>
                  ))}
                  {byHead.length === 0 && (
                    <tr><td colSpan={3} className="px-3 py-6 text-center text-xs text-content-muted">{tLang('ui.no_donations_in_this_period')}</td></tr>
                  )}
                </tbody>
                {byHead.length > 0 && (
                  <tfoot className="bg-surface-subtle border-t-2 border-border">
                    <tr>
                      <td className="px-3 py-2 font-bold text-content">{tLang('common.total')}</td>
                      <td className="px-3 py-2 text-right font-bold text-content">{donations.length}</td>
                      <td className="px-3 py-2 text-right font-bold font-mono text-content">{formatPaiseToRupeeString(totalDonationsPaise)}</td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}

          {/* Hundi Reconciliation */}
          {tab === 'hundi' && (
            <div className="bg-surface rounded-xl border border-border overflow-hidden">
              <div className="flex items-center justify-between p-3 border-b border-border">
                <span className="text-xs font-semibold text-content-muted uppercase tracking-wide">{tLang('temple.hundi_reconciliation')}</span>
                <button onClick={() => exportCsv(
                  [['Date', 'Box', 'Counted', 'Declared', 'Surplus/Shortage', 'V1', 'V2'],
                   ...hundis.map((h) => [h.date, h.boxNumber, (h.totalAmountPaise / 100).toFixed(2),
                     h.declaredAmountPaise ? (h.declaredAmountPaise / 100).toFixed(2) : '',
                     h.shortageOrSurplusPaise !== undefined ? (h.shortageOrSurplusPaise / 100).toFixed(2) : '',
                     h.verifier1Name, h.verifier2Name])],
                  'hundi-reconciliation.csv'
                )} className="flex items-center gap-1 text-xs text-content-muted hover:text-content">
                  <Download className="w-3.5 h-3.5" /> {tLang('temple.export_csv')}
                </button>
              </div>
              <table className="w-full text-sm">
                <thead className="bg-surface-subtle">
                  <tr>
                    <th className="text-left px-3 py-2 text-xs font-semibold text-content-muted">{tLang('common.date')}</th>
                    <th className="text-left px-3 py-2 text-xs font-semibold text-content-muted">{tLang('ui.box')}</th>
                    <th className="text-right px-3 py-2 text-xs font-semibold text-content-muted">{tLang('temple.counted')}</th>
                    <th className="text-right px-3 py-2 text-xs font-semibold text-content-muted">{tLang('ui.declared')}</th>
                    <th className="text-right px-3 py-2 text-xs font-semibold text-content-muted">+/-</th>
                    <th className="text-left px-3 py-2 text-xs font-semibold text-content-muted">{tLang('ui.verifiers')}</th>
                  </tr>
                </thead>
                <tbody>
                  {hundis.map((h) => (
                    <tr key={h.id} className="border-t border-border">
                      <td className="px-3 py-2 text-xs text-content">{h.date}</td>
                      <td className="px-3 py-2 text-xs text-content">{h.boxNumber}</td>
                      <td className="px-3 py-2 text-right font-mono text-content">{formatPaiseToRupeeString(h.totalAmountPaise)}</td>
                      <td className="px-3 py-2 text-right font-mono text-content-muted">{h.declaredAmountPaise ? formatPaiseToRupeeString(h.declaredAmountPaise) : '-'}</td>
                      <td className={`px-3 py-2 text-right font-mono text-xs ${
                        (h.shortageOrSurplusPaise || 0) < 0 ? 'text-red-600' : (h.shortageOrSurplusPaise || 0) > 0 ? 'text-green-600' : 'text-content-muted'
                      }`}>
                        {h.shortageOrSurplusPaise !== undefined && h.shortageOrSurplusPaise !== 0
                          ? `${h.shortageOrSurplusPaise > 0 ? '+' : ''}${formatPaiseToRupeeString(h.shortageOrSurplusPaise)}`
                          : '-'}
                      </td>
                      <td className="px-3 py-2 text-xs text-content-muted">{h.verifier1Name}, {h.verifier2Name}</td>
                    </tr>
                  ))}
                  {hundis.length === 0 && (
                    <tr><td colSpan={6} className="px-3 py-6 text-center text-xs text-content-muted">{tLang('ui.no_hundi_collections_in_this_period')}</td></tr>
                  )}
                </tbody>
                {hundis.length > 0 && (
                  <tfoot className="bg-surface-subtle border-t-2 border-border">
                    <tr>
                      <td colSpan={2} className="px-3 py-2 font-bold text-content">{tLang('ui.total_1')}{hundis.length})</td>
                      <td className="px-3 py-2 text-right font-bold font-mono text-content">{formatPaiseToRupeeString(totalHundiPaise)}</td>
                      <td colSpan={3}></td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}

          {/* Donor Register */}
          {tab === 'donor_register' && (
            <div className="bg-surface rounded-xl border border-border overflow-hidden">
              <div className="flex items-center justify-between p-3 border-b border-border">
                <span className="text-xs font-semibold text-content-muted uppercase tracking-wide">{tLang('temple.donor_register')}</span>
                <button onClick={() => exportCsv(
                  [['Receipt', 'Date', 'Donor', 'Phone', 'Head', 'Amount', 'Payment'],
                   ...donations.map((d) => [d.receiptNumber, d.date, d.devoteeName, d.devoteePhone || '', d.head, (d.amountPaise / 100).toFixed(2), d.paymentMethod])],
                  'donor-register.csv'
                )} className="flex items-center gap-1 text-xs text-content-muted hover:text-content">
                  <Download className="w-3.5 h-3.5" /> {tLang('temple.export_csv')}
                </button>
              </div>
              <table className="w-full text-sm">
                <thead className="bg-surface-subtle">
                  <tr>
                    <th className="text-left px-3 py-2 text-xs font-semibold text-content-muted">{tLang('ui.receipt')}</th>
                    <th className="text-left px-3 py-2 text-xs font-semibold text-content-muted">{tLang('common.date')}</th>
                    <th className="text-left px-3 py-2 text-xs font-semibold text-content-muted">{tLang('ui.donor')}</th>
                    <th className="text-left px-3 py-2 text-xs font-semibold text-content-muted">{tLang('ui.head')}</th>
                    <th className="text-right px-3 py-2 text-xs font-semibold text-content-muted">{tLang('common.amount')}</th>
                    <th className="text-left px-3 py-2 text-xs font-semibold text-content-muted">{tLang('ui.method')}</th>
                  </tr>
                </thead>
                <tbody>
                  {donations.map((d) => (
                    <tr key={d.id} className="border-t border-border">
                      <td className="px-3 py-2 font-mono text-xs text-content-muted">{d.receiptNumber}</td>
                      <td className="px-3 py-2 text-xs text-content">{d.date}</td>
                      <td className="px-3 py-2 text-sm text-content">{d.devoteeName}</td>
                      <td className="px-3 py-2 text-xs text-content capitalize">{d.head.replace(/_/g, ' ')}</td>
                      <td className="px-3 py-2 text-right font-mono text-content">{formatPaiseToRupeeString(d.amountPaise)}</td>
                      <td className="px-3 py-2 text-xs text-content-muted">{d.paymentMethod}</td>
                    </tr>
                  ))}
                  {donations.length === 0 && (
                    <tr><td colSpan={6} className="px-3 py-6 text-center text-xs text-content-muted">{tLang('ui.no_donations_in_this_period')}</td></tr>
                  )}
                </tbody>
                {donations.length > 0 && (
                  <tfoot className="bg-surface-subtle border-t-2 border-border">
                    <tr>
                      <td colSpan={4} className="px-3 py-2 font-bold text-content">{tLang('ui.total_1')}{donations.length})</td>
                      <td className="px-3 py-2 text-right font-bold font-mono text-content">{formatPaiseToRupeeString(totalDonationsPaise)}</td>
                      <td></td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}

          {/* 80G Register */}
          {tab === '80g' && (
            <div className="bg-surface rounded-xl border border-border overflow-hidden">
              <div className="flex items-center justify-between p-3 border-b border-border">
                <span className="text-xs font-semibold text-content-muted uppercase tracking-wide">{tLang('temple.80g_register')}</span>
                <button onClick={() => {
                  const eligible = donations.filter((d) => d.is80GEligible);
                  exportCsv(
                    [['Receipt', 'Date', 'Donor', 'PAN', 'Amount'],
                     ...eligible.map((d) => [d.receiptNumber, d.date, d.devoteeName, d.panNumber || '', (d.amountPaise / 100).toFixed(2)])],
                    '80g-register.csv'
                  );
                }} className="flex items-center gap-1 text-xs text-content-muted hover:text-content">
                  <Download className="w-3.5 h-3.5" /> {tLang('temple.export_csv')}
                </button>
              </div>
              <div className="px-3 py-2 bg-amber-50 dark:bg-amber-900/20 border-b border-amber-200 dark:border-amber-700/40 text-xs text-amber-800 dark:text-amber-300">
                {tLang('temple.ca_advisory')}
              </div>
              <table className="w-full text-sm">
                <thead className="bg-surface-subtle">
                  <tr>
                    <th className="text-left px-3 py-2 text-xs font-semibold text-content-muted">{tLang('ui.receipt')}</th>
                    <th className="text-left px-3 py-2 text-xs font-semibold text-content-muted">{tLang('common.date')}</th>
                    <th className="text-left px-3 py-2 text-xs font-semibold text-content-muted">{tLang('ui.donor')}</th>
                    <th className="text-left px-3 py-2 text-xs font-semibold text-content-muted">PAN</th>
                    <th className="text-right px-3 py-2 text-xs font-semibold text-content-muted">{tLang('common.amount')}</th>
                  </tr>
                </thead>
                <tbody>
                  {donations.filter((d) => d.is80GEligible).map((d) => (
                    <tr key={d.id} className="border-t border-border">
                      <td className="px-3 py-2 font-mono text-xs text-content-muted">{d.receiptNumber}</td>
                      <td className="px-3 py-2 text-xs text-content">{d.date}</td>
                      <td className="px-3 py-2 text-sm text-content">{d.devoteeName}</td>
                      <td className="px-3 py-2 text-xs font-mono text-content-muted">{d.panNumber || '-'}</td>
                      <td className="px-3 py-2 text-right font-mono text-content">{formatPaiseToRupeeString(d.amountPaise)}</td>
                    </tr>
                  ))}
                  {donations.filter((d) => d.is80GEligible).length === 0 && (
                    <tr><td colSpan={5} className="px-3 py-6 text-center text-xs text-content-muted">{tLang('ui.no_80g_donations')}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* Cash Book */}
          {tab === 'cash_book' && (
            <div className="bg-surface rounded-xl border border-border overflow-hidden">
              <div className="flex items-center justify-between p-3 border-b border-border">
                <span className="text-xs font-semibold text-content-muted uppercase tracking-wide">{tLang('temple.cash_book')}</span>
                <button onClick={() => {
                  const cashBookings = bookings.filter((b) => b.payments.some((p) => p.method === 'cash'));
                  const cashDonations = donations.filter((d) => d.paymentMethod === 'cash');
                  exportCsv(
                    [['Date', 'Type', 'Description', 'Amount'],
                     ...cashBookings.map((b) => [b.date, 'Seva Booking', `${b.sevaName} - ${b.devoteeName}`, (b.amountPaise / 100).toFixed(2)]),
                     ...cashDonations.map((d) => [d.date, 'Donation', `${d.head} - ${d.devoteeName}`, (d.amountPaise / 100).toFixed(2)]),
                     ...hundis.map((h) => [h.date, 'Hundi', `Box ${h.boxNumber}`, (h.totalAmountPaise / 100).toFixed(2)])],
                    'cash-book.csv'
                  );
                }} className="flex items-center gap-1 text-xs text-content-muted hover:text-content">
                  <Download className="w-3.5 h-3.5" /> {tLang('temple.export_csv')}
                </button>
              </div>
              <table className="w-full text-sm">
                <thead className="bg-surface-subtle">
                  <tr>
                    <th className="text-left px-3 py-2 text-xs font-semibold text-content-muted">{tLang('common.date')}</th>
                    <th className="text-left px-3 py-2 text-xs font-semibold text-content-muted">{tLang('ui.type')}</th>
                    <th className="text-left px-3 py-2 text-xs font-semibold text-content-muted">{tLang('ui.description')}</th>
                    <th className="text-right px-3 py-2 text-xs font-semibold text-content-muted">{tLang('common.amount')}</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ...bookings
                      .filter((b) => b.payments.some((p) => p.method === 'cash'))
                      .map((b) => ({ date: b.date, type: 'Seva', desc: `${b.sevaName} — ${b.devoteeName}`, paise: b.amountPaise })),
                    ...donations
                      .filter((d) => d.paymentMethod === 'cash')
                      .map((d) => ({ date: d.date, type: 'Donation', desc: `${d.head} — ${d.devoteeName}`, paise: d.amountPaise })),
                    ...hundis.map((h) => ({ date: h.date, type: 'Hundi', desc: `Box ${h.boxNumber}`, paise: h.totalAmountPaise })),
                  ]
                    .sort((a, b) => a.date.localeCompare(b.date))
                    .map((row, i) => (
                      <tr key={i} className="border-t border-border">
                        <td className="px-3 py-2 text-xs text-content">{row.date}</td>
                        <td className="px-3 py-2 text-xs text-content">{row.type}</td>
                        <td className="px-3 py-2 text-xs text-content">{row.desc}</td>
                        <td className="px-3 py-2 text-right font-mono text-content">{formatPaiseToRupeeString(row.paise)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
};

