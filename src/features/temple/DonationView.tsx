import React, { useState, useEffect, useCallback } from 'react';
import { Download } from 'lucide-react';
import { db } from '@/lib/database/db';
import { TempleDonation, HundiCollection } from '@/types/models';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { useSettings } from '@/context/SettingsContext';
import { useToast } from '@/context/ToastContext';
import { recordDonationAtomically, recordHundiCollectionAtomically } from '@/lib/domain-packs/temple-service';
import { generateDonationReceiptHtml } from '@/lib/domain-packs/temple-receipt-templates';
import { TEMPLE_80G_STATUTORY_NOTE } from '@/lib/domain-packs/temple-pack';
import { formatPaiseToRupeeString, parseRupeesToPaise } from '@/lib/calculations/money';

type DonationHead = TempleDonation['head'];
const HEADS: { id: DonationHead; label: string; key: string }[] = [
  { id: 'general', label: 'General Donation', key: 'temple.head_general' },
  { id: 'annadanam', label: 'Annadanam', key: 'temple.head_annadanam' },
  { id: 'building_fund', label: 'Building Fund', key: 'temple.head_building' },
  { id: 'in_kind', label: 'In-Kind', key: 'temple.head_in_kind' },
  { id: 'custom', label: 'Other / Custom', key: 'temple.head_custom' },
];

const DENOMINATIONS = [
  { key: 'n2000', label: '2000' },
  { key: 'n500', label: '500' },
  { key: 'n200', label: '200' },
  { key: 'n100', label: '100' },
  { key: 'n50', label: '50' },
  { key: 'n20', label: '20' },
  { key: 'n10', label: '10' },
  { key: 'coins', label: 'Coins' },
];

const TODAY = new Date().toLocaleDateString('sv-SE');

// ---- Record Donation Tab ----
const RecordDonationTab: React.FC = () => {
  const { t: tLang } = useTranslation();
  const { settings } = useSettings();
  const { showToast } = useToast();

  const [head, setHead] = useState<DonationHead>('general');
  const [headCustomName, setHeadCustomName] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [devoteeName, setDevoteeName] = useState('');
  const [devoteePhone, setDevoteePhone] = useState('');
  const [devoteeAddress, setDevoteeAddress] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [amountRs, setAmountRs] = useState('');
  const [inKindDetails, setInKindDetails] = useState('');
  const [payMethod, setPayMethod] = useState<'cash' | 'upi' | 'cheque'>('cash');
  const [payRef, setPayRef] = useState('');
  const [is80G, setIs80G] = useState(true);
  const [date, setDate] = useState(TODAY);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!isAnonymous && !devoteeName.trim()) { showToast(tLang('ui.enter_donor_name_or_mark_anonymous'), 'error'); return; }
    if (head !== 'in_kind' && (!amountRs || isNaN(parseFloat(amountRs)))) { showToast(tLang('ui.enter_a_valid_amount'), 'error'); return; }

    const amtPaise = head === 'in_kind' ? 0 : parseRupeesToPaise(amountRs);

    setSaving(true);
    try {
      const donation = await recordDonationAtomically({
        head,
        headCustomName: head === 'custom' ? headCustomName.trim() : undefined,
        isAnonymous,
        devoteeName: isAnonymous ? tLang('temple.anonymous_donor') : devoteeName.trim(),
        devoteePhone: devoteePhone.trim() || undefined,
        devoteeAddress: devoteeAddress.trim() || undefined,
        panNumber: panNumber.trim() || undefined,
        amountPaise: amtPaise,
        inKindDetails: head === 'in_kind' ? inKindDetails.trim() : undefined,
        paymentMethod: payMethod,
        paymentReference: payRef.trim() || undefined,
        date,
        is80GEligible: is80G,
      });

      showToast(tLang('ui.donation_recorded'), 'success');

      // Print 80G receipt
      if (is80G) {
        const html = generateDonationReceiptHtml(donation, settings, settings.invoice.receiptSize || 'a4');
        const win = window.open('', '_blank', 'width=800,height=600');
        if (win) { win.document.write(html); win.document.close(); win.print(); }
    else showToast(tLang('print.blocked'), 'error');
      }

      // Reset
      setDevoteeName(''); setDevoteePhone(''); setDevoteeAddress('');
      setPanNumber(''); setAmountRs(''); setInKindDetails(''); setPayRef('');
      setIsAnonymous(false); setIs80G(true); setHead('general');
    } catch (err: any) {
      showToast('Failed: ' + err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-lg space-y-4">
      {/* CA Advisory — always visible */}
      <div className="px-3 py-2 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700/40 text-xs text-amber-800 dark:text-amber-300">
        {tLang('temple.ca_advisory')}
      </div>

      {/* Head */}
      <div>
        <label className="block text-xs font-medium text-content-muted mb-1">{tLang('ui.donation_head')}</label>
        <div className="flex flex-wrap gap-1.5">
          {HEADS.map((h) => (
            <button
              key={h.id}
              onClick={() => setHead(h.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                head === h.id ? 'bg-accent text-accent-text border-accent' : 'border-border text-content hover:bg-surface-subtle'
              }`}
            >
              {tLang(h.key as any)}
            </button>
          ))}
        </div>
        {head === 'custom' && (
          <input
            className="mt-2 w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
            value={headCustomName}
            onChange={(e) => setHeadCustomName(e.target.value)}
            placeholder={tLang('ui.custom_head_name')}
          />
        )}
      </div>

      {/* Anonymous */}
      <label className="flex items-center gap-2 cursor-pointer">
        <input type="checkbox" checked={isAnonymous} onChange={(e) => setIsAnonymous(e.target.checked)} className="rounded border-border" />
        <span className="text-sm text-content">{tLang('temple.anonymous_donor')}</span>
      </label>

      {/* Donor info */}
      {!isAnonymous && (
        <div className="grid grid-cols-2 gap-2">
          <div className="col-span-2">
            <label className="text-xs text-content-muted">{tLang('ui.donor_name')}</label>
            <input className="mt-0.5 w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
              value={devoteeName} onChange={(e) => setDevoteeName(e.target.value)} placeholder={tLang('ui.full_name')} />
          </div>
          <div>
            <label className="text-xs text-content-muted">{tLang('ui.phone_1')}</label>
            <input className="mt-0.5 w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
              value={devoteePhone} onChange={(e) => setDevoteePhone(e.target.value)} type="tel" placeholder={tLang('ui.mobile')} />
          </div>
          <div>
            <label className="text-xs text-content-muted">{tLang('temple.pan')}</label>
            <input className="mt-0.5 w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
              value={panNumber} onChange={(e) => setPanNumber(e.target.value.toUpperCase())} placeholder="ABCDE1234F" />
          </div>
          <div className="col-span-2">
            <label className="text-xs text-content-muted">{tLang('customer.address')}</label>
            <input className="mt-0.5 w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
              value={devoteeAddress} onChange={(e) => setDevoteeAddress(e.target.value)} placeholder={tLang('ui.street_city')} />
          </div>
        </div>
      )}

      {/* Amount */}
      {head !== 'in_kind' ? (
        <div>
          <label className="text-xs text-content-muted">{tLang('ui.amount_rs')}</label>
          <input type="number" min="0" step="0.01"
            className="mt-0.5 w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
            value={amountRs} onChange={(e) => setAmountRs(e.target.value)} placeholder="0.00" />
        </div>
      ) : (
        <div>
          <label className="text-xs text-content-muted">{tLang('temple.in_kind_details')}</label>
          <textarea className="mt-0.5 w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent resize-none"
            rows={2} value={inKindDetails} onChange={(e) => setInKindDetails(e.target.value)} placeholder={tLang('ui.e_g_10_kg_rice_5_lt_oil')} />
        </div>
      )}

      {/* Payment Method */}
      <div>
        <label className="text-xs text-content-muted">{tLang('ui.payment_method')}</label>
        <div className="flex gap-1.5 mt-1">
          {(['cash', 'upi', 'cheque'] as const).map((m) => (
            <button key={m} onClick={() => setPayMethod(m)}
              className={`flex-1 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                payMethod === m ? 'bg-accent text-accent-text border-accent' : 'border-border text-content hover:bg-surface-subtle'
              }`}>
              {tLang(`temple.payment_${m}` as any)}
            </button>
          ))}
        </div>
        {(payMethod === 'upi' || payMethod === 'cheque') && (
          <input className="mt-2 w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
            value={payRef} onChange={(e) => setPayRef(e.target.value)}
            placeholder={payMethod === 'upi' ? 'UTR / Reference' : 'Cheque No. / Bank'} />
        )}
      </div>

      {/* Date */}
      <div>
        <label className="text-xs text-content-muted">{tLang('common.date')}</label>
        <input type="date" className="mt-0.5 w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
          value={date} onChange={(e) => setDate(e.target.value)} />
      </div>

      {/* 80G */}
      <label className="flex items-center gap-2 cursor-pointer">
        <input type="checkbox" checked={is80G} onChange={(e) => setIs80G(e.target.checked)} className="rounded border-border" />
        <span className="text-sm text-content">{tLang('temple.is_80g_eligible')} {tLang('ui.issue_80g_receipt')}</span>
      </label>

      <button
        onClick={handleSave}
        disabled={saving}
        className="w-full py-2.5 rounded-xl bg-accent text-accent-text font-bold text-sm hover:opacity-90 disabled:opacity-50"
      >
        {saving ? 'Saving...' : tLang('temple.record_donation')}
      </button>
    </div>
  );
};

// ---- Hundi Count Tab ----
const HundiCountTab: React.FC = () => {
  const { t: tLang } = useTranslation();
  const { showToast } = useToast();
  const [date, setDate] = useState(TODAY);
  const [boxNumber, setBoxNumber] = useState('1');
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [declaredRs, setDeclaredRs] = useState('');
  const [verifier1, setVerifier1] = useState('');
  const [verifier2, setVerifier2] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const totalPaise = DENOMINATIONS.reduce((sum, d) => {
    const count = parseInt(counts[d.key] || '0', 10) || 0;
    const value = d.key === 'coins' ? 0 : parseInt(d.label, 10);
    return sum + count * value * 100;
  }, 0);

  const coinsPaise = (() => {
    const count = parseInt(counts['coins'] || '0', 10) || 0;
    return count * 100; // treating coin entry as rupees
  })();
  const grandTotalPaise = totalPaise + coinsPaise - (parseInt(counts['coins'] || '0', 10) || 0) * 100 + (parseInt(counts['coins'] || '0', 10) || 0) * 100;

  // simpler: sum all note denominations * count * 100 paise per rupee
  const computedTotalPaise = DENOMINATIONS.reduce((sum, d) => {
    const count = parseInt(counts[d.key] || '0', 10) || 0;
    if (d.key === 'coins') {
      // treat as rupees entered directly
      return sum + count * 100;
    }
    return sum + count * parseInt(d.label, 10) * 100;
  }, 0);

  const declaredPaise = parseRupeesToPaise(declaredRs);
  const shortageOrSurplus = declaredPaise > 0 ? computedTotalPaise - declaredPaise : 0;

  const handleSave = async () => {
    if (!verifier1.trim() || !verifier2.trim()) { showToast(tLang('ui.both_verifier_names_required'), 'error'); return; }
    setSaving(true);
    try {
      const denoms: Record<string, number> = {};
      for (const d of DENOMINATIONS) {
        denoms[d.key] = parseInt(counts[d.key] || '0', 10) || 0;
      }
      await recordHundiCollectionAtomically({
        date,
        boxNumber,
        denominations: denoms,
        declaredAmountPaise: declaredPaise || undefined,
        verifier1Name: verifier1.trim(),
        verifier2Name: verifier2.trim(),
        notes: notes.trim() || undefined,
      });
      showToast(tLang('ui.hundi_collection_recorded'), 'success');
      setCounts({}); setDeclaredRs(''); setVerifier1(''); setVerifier2(''); setNotes('');
    } catch (err: any) {
      showToast('Failed: ' + err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-lg space-y-4">
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="text-xs text-content-muted">{tLang('common.date')}</label>
          <input type="date" className="mt-0.5 w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
            value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div>
          <label className="text-xs text-content-muted">{tLang('temple.hundi_box')}</label>
          <input className="mt-0.5 w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
            value={boxNumber} onChange={(e) => setBoxNumber(e.target.value)} />
        </div>
      </div>

      {/* Denomination table */}
      <div className="bg-surface rounded-xl border border-border overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-surface-subtle">
            <tr>
              <th className="text-left px-3 py-2 text-xs font-semibold text-content-muted">{tLang('temple.denomination')}</th>
              <th className="text-right px-3 py-2 text-xs font-semibold text-content-muted">{tLang('temple.counted')}</th>
              <th className="text-right px-3 py-2 text-xs font-semibold text-content-muted">{tLang('common.amount')}</th>
            </tr>
          </thead>
          <tbody>
            {DENOMINATIONS.map((d) => {
              const count = parseInt(counts[d.key] || '0', 10) || 0;
              const amount = d.key === 'coins' ? count * 100 : count * parseInt(d.label, 10) * 100;
              return (
                <tr key={d.key} className="border-t border-border">
                  <td className="px-3 py-2 font-mono text-content">{d.key === 'coins' ? 'Coins (Rs)' : `Rs ${d.label}`}</td>
                  <td className="px-3 py-2 text-right">
                    <input
                      type="number"
                      min="0"
                      className="w-20 px-2 py-1 rounded border border-border bg-surface text-content text-right text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                      value={counts[d.key] || ''}
                      onChange={(e) => setCounts((prev) => ({ ...prev, [d.key]: e.target.value }))}
                    />
                  </td>
                  <td className="px-3 py-2 text-right font-mono text-content">{formatPaiseToRupeeString(amount)}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot className="bg-surface-subtle border-t-2 border-border">
            <tr>
              <td colSpan={2} className="px-3 py-2 font-bold text-sm text-content">{tLang('temple.total_counted')}</td>
              <td className="px-3 py-2 text-right font-bold font-mono text-content">{formatPaiseToRupeeString(computedTotalPaise)}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      <div>
        <label className="text-xs text-content-muted">{tLang('temple.declared_amount')} {tLang('ui.rs_optional')}</label>
        <input type="number" min="0" step="0.01"
          className="mt-0.5 w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
          value={declaredRs} onChange={(e) => setDeclaredRs(e.target.value)} placeholder="0.00" />
        {declaredPaise > 0 && (
          <p className={`mt-1 text-xs font-medium ${shortageOrSurplus < 0 ? 'text-red-600' : shortageOrSurplus > 0 ? 'text-green-600' : 'text-content-muted'}`}>
            {tLang('temple.shortage_surplus')}: {shortageOrSurplus < 0 ? '-' : '+'}{formatPaiseToRupeeString(Math.abs(shortageOrSurplus))}
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="text-xs text-content-muted">{tLang('temple.verifier_1')}</label>
          <input className="mt-0.5 w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
            value={verifier1} onChange={(e) => setVerifier1(e.target.value)} />
        </div>
        <div>
          <label className="text-xs text-content-muted">{tLang('temple.verifier_2')}</label>
          <input className="mt-0.5 w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
            value={verifier2} onChange={(e) => setVerifier2(e.target.value)} />
        </div>
      </div>

      <div>
        <label className="text-xs text-content-muted">{tLang('common.notes')}</label>
        <input className="mt-0.5 w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
          value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>

      <button onClick={handleSave} disabled={saving}
        className="w-full py-2.5 rounded-xl bg-accent text-accent-text font-bold text-sm hover:opacity-90 disabled:opacity-50">
        {saving ? 'Saving...' : tLang('temple.hundi_count')}
      </button>
    </div>
  );
};

// ---- 80G Register Tab ----
const EightyGRegisterTab: React.FC = () => {
  const { t: tLang } = useTranslation();
  const { showToast } = useToast();
  const [from, setFrom] = useState(() => `${new Date().getFullYear()}-04-01`);
  const [to, setTo] = useState(TODAY);
  const [donations, setDonations] = useState<TempleDonation[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const all = await db.donations.where('date').between(from, to, true, true).toArray();
      setDonations(all.filter((d) => d.is80GEligible));
    } catch (e: any) {
      showToast('Failed to load: ' + e.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [from, to, showToast]);

  useEffect(() => { load(); }, [load]);

  const exportCsv = () => {
    const rows = [
      ['Receipt No', 'Date', 'Donor Name', 'Phone', 'PAN', 'Head', 'Amount (Rs)', 'Payment'].join(','),
      ...donations.map((d) => [
        d.receiptNumber, d.date, d.devoteeName, d.devoteePhone || '', d.panNumber || '',
        d.head, (d.amountPaise / 100).toFixed(2), d.paymentMethod,
      ].join(',')),
    ].join('\n');
    const blob = new Blob([rows], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `80G_Register_${from}_${to}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  const totalPaise = donations.reduce((s, d) => s + d.amountPaise, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input type="date" className="px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
          value={from} onChange={(e) => setFrom(e.target.value)} />
        <span className="text-content-muted text-sm">to</span>
        <input type="date" className="px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
          value={to} onChange={(e) => setTo(e.target.value)} />
        <button onClick={load} className="px-3 py-2 rounded-lg border border-border text-content text-sm font-medium hover:bg-surface-subtle">
          {tLang('ui.apply')}
        </button>
        {donations.length > 0 && (
          <button onClick={exportCsv} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-surface-subtle border border-border text-content text-xs font-medium hover:bg-surface">
            <Download className="w-3.5 h-3.5" />
            {tLang('temple.export_csv')}
          </button>
        )}
      </div>

      {loading ? (
        <div className="text-center text-content-muted text-sm py-8">{tLang('common.loading')}</div>
      ) : (
        <div className="bg-surface rounded-xl border border-border overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-surface-subtle">
              <tr>
                <th className="text-left px-3 py-2 text-xs font-semibold text-content-muted">{tLang('ui.receipt')}</th>
                <th className="text-left px-3 py-2 text-xs font-semibold text-content-muted">{tLang('common.date')}</th>
                <th className="text-left px-3 py-2 text-xs font-semibold text-content-muted">{tLang('ui.donor')}</th>
                <th className="text-left px-3 py-2 text-xs font-semibold text-content-muted">PAN</th>
                <th className="text-left px-3 py-2 text-xs font-semibold text-content-muted">{tLang('ui.head')}</th>
                <th className="text-right px-3 py-2 text-xs font-semibold text-content-muted">{tLang('common.amount')}</th>
              </tr>
            </thead>
            <tbody>
              {donations.map((d) => (
                <tr key={d.id} className="border-t border-border">
                  <td className="px-3 py-2 font-mono text-xs text-content-muted">{d.receiptNumber}</td>
                  <td className="px-3 py-2 text-xs text-content">{d.date}</td>
                  <td className="px-3 py-2 text-sm text-content">{d.devoteeName}</td>
                  <td className="px-3 py-2 text-xs font-mono text-content-muted">{d.panNumber || '-'}</td>
                  <td className="px-3 py-2 text-xs text-content">{d.head}</td>
                  <td className="px-3 py-2 text-right font-mono text-content">{formatPaiseToRupeeString(d.amountPaise)}</td>
                </tr>
              ))}
              {donations.length === 0 && (
                <tr><td colSpan={6} className="px-3 py-6 text-center text-xs text-content-muted">{tLang('ui.no_80g_donations_in_this_period')}</td></tr>
              )}
            </tbody>
            {donations.length > 0 && (
              <tfoot className="bg-surface-subtle border-t-2 border-border">
                <tr>
                  <td colSpan={5} className="px-3 py-2 font-bold text-sm text-content">{tLang('ui.total_1')}{donations.length} {tLang('ui.donations')}</td>
                  <td className="px-3 py-2 text-right font-bold font-mono text-content">{formatPaiseToRupeeString(totalPaise)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
    </div>
  );
};

// ---- Main DonationView ----
export const DonationView: React.FC = () => {
  const { t: tLang } = useTranslation();
  const [tab, setTab] = useState<'donate' | 'hundi' | '80g'>('donate');

  return (
    <div className="max-w-4xl mx-auto">
      <div className="mb-5">
        <h1 className="text-lg font-bold text-content">{tLang('temple.donations')}</h1>
        <p className="text-xs text-content-muted mt-0.5">{tLang('ui.record_donations_hundi_counts_and_issue_80g_r')}</p>
      </div>

      <div className="flex gap-1 mb-5 bg-surface-subtle rounded-lg p-1 w-fit">
        {([
          { id: 'donate', label: tLang('temple.record_donation') },
          { id: 'hundi', label: tLang('temple.hundi_count') },
          { id: '80g', label: tLang('temple.80g_register') },
        ] as const).map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-1.5 rounded-md text-xs font-semibold transition-all ${
              tab === t.id ? 'bg-surface shadow-sm text-content' : 'text-content-muted hover:text-content'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'donate' && <RecordDonationTab />}
      {tab === 'hundi' && <HundiCountTab />}
      {tab === '80g' && <EightyGRegisterTab />}
    </div>
  );
};

