import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Search, Plus, CalendarDays, Clock, Users, XCircle, CheckCircle, Printer, MessageSquare } from 'lucide-react';
import { db } from '@/lib/database/db';
import { SevaItem, SevaBooking, Devotee } from '@/types/models';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { useSettings } from '@/context/SettingsContext';
import { useToast } from '@/context/ToastContext';
import {
  bookSevaAtomically,
  cancelSevaBookingAtomically,
  rescheduleSevaBookingAtomically,
  checkSlotCapacity,
  generateDevoteeWhatsAppReminder,
} from '@/lib/domain-packs/temple-service';
import { generateSevaReceiptHtml, generateSevaSlipHtml } from '@/lib/domain-packs/temple-receipt-templates';
import { GOTHRA_LIST, NAKSHATRA_LIST, RASHI_LIST, generateSankalpaText, playTempleBellChime } from '@/lib/domain-packs/temple-pack';
import { formatPaiseToRupeeString, parseRupeesToPaise } from '@/lib/calculations/money';

const TODAY = new Date().toLocaleDateString('sv-SE');

// ---- Devotee search combobox ----
interface DevoteePickerProps {
  value: Devotee | null;
  onSelect: (d: Devotee | null) => void;
  onAddNew: (name: string) => void;
}

const DevoteePicker: React.FC<DevoteePickerProps> = ({ value, onSelect, onAddNew }) => {
  const { t: uiText } = useTranslation();
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Devotee[]>([]);
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (q.length < 2) { setResults([]); return; }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const lq = q.toLowerCase();
      const all = await db.devotees.toArray();
      setResults(all.filter((d) => d.name.toLowerCase().includes(lq) || (d.phone || '').includes(q)).slice(0, 8));
    }, 200);
  }, [q]);

  if (value) {
    return (
      <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-border bg-surface-subtle">
        <div className="flex-1 min-w-0">
          <span className="font-semibold text-sm text-content">{value.name}</span>
          {value.phone && <span className="ml-2 text-xs text-content-muted">{value.phone}</span>}
          {value.gothra && <span className="ml-2 text-xs text-content-muted">{uiText('ui.gothra')} {value.gothra}</span>}
        </div>
        <button onClick={() => onSelect(null)} className="text-content-muted hover:text-content">
          <XCircle className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="relative">
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-content-muted pointer-events-none" />
      <input
        className="w-full pl-9 pr-3 py-2 rounded-lg border border-border bg-surface text-content text-sm placeholder:text-content-muted focus:outline-none focus:ring-2 focus:ring-accent"
        placeholder={uiText('ui.search_devotee_by_name_or_phone')}
        value={q}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 200)}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
      />
      {open && (q.length >= 2) && (
        <div className="absolute z-20 w-full mt-1 bg-surface border border-border rounded-lg shadow-lg overflow-hidden">
          {results.map((d) => (
            <button
              key={d.id}
              onMouseDown={() => { onSelect(d); setQ(''); setOpen(false); }}
              className="w-full text-left px-3 py-2 text-sm text-content hover:bg-surface-subtle flex items-center gap-2"
            >
              <span className="font-medium">{d.name}</span>
              {d.phone && <span className="text-content-muted text-xs">{d.phone}</span>}
            </button>
          ))}
          {results.length === 0 && (
            <div className="px-3 py-2 text-xs text-content-muted">
              {uiText('ui.no_match')}{' '}
              <button
                onMouseDown={() => { onAddNew(q); setQ(''); setOpen(false); }}
                className="text-accent font-semibold underline underline-offset-1"
              >
                {uiText('ui.add_quot')}{q}{uiText('ui.quot_as_new_devotee')}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ---- Combobox for gothra/nakshatra/rashi ----
interface ComboboxProps {
  options: string[];
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}
const Combobox: React.FC<ComboboxProps> = ({ options, value, onChange, placeholder }) => {
  const [open, setOpen] = useState(false);
  const filtered = options.filter((o) => o.toLowerCase().includes(value.toLowerCase()));
  return (
    <div className="relative">
      <input
        className="w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm placeholder:text-content-muted focus:outline-none focus:ring-2 focus:ring-accent"
        value={value}
        placeholder={placeholder}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onChange={(e) => onChange(e.target.value)}
      />
      {open && filtered.length > 0 && value && (
        <div className="absolute z-20 w-full mt-1 bg-surface border border-border rounded-lg shadow-lg max-h-40 overflow-y-auto">
          {filtered.slice(0, 10).map((o) => (
            <button
              key={o}
              onMouseDown={() => { onChange(o); setOpen(false); }}
              className="w-full text-left px-3 py-1.5 text-sm text-content hover:bg-surface-subtle"
            >
              {o}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

// ---- Main SevaBookingView ----
export const SevaBookingView: React.FC = () => {
  const { t: tLang } = useTranslation();
  const { settings } = useSettings();
  const { showToast } = useToast();

  const [sevas, setSevas] = useState<SevaItem[]>([]);
  const [selectedSeva, setSelectedSeva] = useState<SevaItem | null>(null);
  const [selectedDate, setSelectedDate] = useState(TODAY);
  const [selectedSlot, setSelectedSlot] = useState('');
  const [capacity, setCapacity] = useState<{ maxCapacity: number; bookedCount: number; remainingCapacity: number; isFull: boolean; isNearFull: boolean } | null>(null);

  const [devotee, setDevotee] = useState<Devotee | null>(null);
  const [devoteeName, setDevoteeName] = useState('');
  const [devoteePhone, setDevoteePhone] = useState('');
  const [gothra, setGothra] = useState('');
  const [nakshatra, setNakshatra] = useState('');
  const [rashi, setRashi] = useState('');
  const [namesForSankalpa, setNamesForSankalpa] = useState('');
  const [sankalpa, setSankalpa] = useState('');
  const [amountRs, setAmountRs] = useState('');
  const [payMethod, setPayMethod] = useState<'cash' | 'upi'>('cash');
  const [upiRef, setUpiRef] = useState('');
  const [upiConfirmed, setUpiConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);

  // Booking list
  const [todayBookings, setTodayBookings] = useState<SevaBooking[]>([]);
  const [cancelModal, setCancelModal] = useState<{ booking: SevaBooking; mode: 'cancel' | 'reschedule' } | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [rescheduleDate, setRescheduleDate] = useState(TODAY);
  const [rescheduleSlot, setRescheduleSlot] = useState('');

  const loadSevas = useCallback(async () => {
    const all = await db.sevas.filter(seva => !!seva.isActive).toArray();
    setSevas(all);
  }, []);

  const loadTodayBookings = useCallback(async () => {
    const bookings = await db.sevaBookings.where('date').equals(TODAY).toArray();
    bookings.sort((a, b) => a.tokenNo - b.tokenNo);
    setTodayBookings(bookings);
  }, []);

  useEffect(() => {
    loadSevas();
    loadTodayBookings();
  }, [loadSevas, loadTodayBookings]);

  // Update capacity when seva/date/slot change
  useEffect(() => {
    if (!selectedSeva?.id) { setCapacity(null); return; }
    checkSlotCapacity(selectedSeva.id, selectedDate, selectedSlot)
      .then(setCapacity)
      .catch(() => setCapacity(null));
  }, [selectedSeva, selectedDate, selectedSlot]);

  // Auto-generate sankalpa
  useEffect(() => {
    if (!devoteeName.trim() || !selectedSeva) return;
    const names = namesForSankalpa.trim() ? namesForSankalpa.split(',').map((n) => n.trim()).filter(Boolean) : [];
    const text = generateSankalpaText({
      devoteeName: devoteeName.trim(),
      gothra: gothra || 'Kashyapa',
      nakshatra: nakshatra || '',
      rashi: rashi || '',
      sevaName: selectedSeva.name,
      date: selectedDate,
    });
    setSankalpa(text);
  }, [devoteeName, gothra, nakshatra, rashi, selectedSeva, selectedDate, namesForSankalpa]);

  // Fill form from devotee
  useEffect(() => {
    if (!devotee) return;
    setDevoteeName(devotee.name);
    setDevoteePhone(devotee.phone || '');
    setGothra(devotee.gothra || '');
    setNakshatra(devotee.nakshatra || '');
    setRashi(devotee.rashi || '');
  }, [devotee]);

  const slotOptions = selectedSeva?.description
    ? selectedSeva.description.split('\n').map((s) => s.trim()).filter(Boolean)
    : ['Morning 06:00 AM', 'Afternoon 12:00 PM', 'Evening 06:00 PM'];

  const handleSave = async () => {
    if (!selectedSeva?.id) { showToast(tLang('ui.select_a_seva'), 'error'); return; }
    if (!devoteeName.trim()) { showToast(tLang('ui.enter_devotee_name'), 'error'); return; }
    if (capacity?.isFull) { showToast(tLang('temple.full_warning'), 'error'); return; }
    if (!selectedSlot) { showToast(tLang('ui.select_a_slot'), 'error'); return; }
    if (payMethod === 'upi' && !upiConfirmed) { showToast(tLang('ui.confirm_upi_payment_first'), 'error'); return; }

    const amtPaise = selectedSeva.isVariableAmount
      ? parseRupeesToPaise(amountRs)
      : selectedSeva.pricePaise;

    if (amtPaise <= 0 && !selectedSeva.isVariableAmount) { showToast(tLang('ui.amount_is_0'), 'error'); return; }

    setSaving(true);
    try {
      // Ensure devotee record exists
      let dId = devotee?.id;
      if (!dId && devoteeName.trim()) {
        dId = await db.devotees.add({
          name: devoteeName.trim(),
          phone: devoteePhone.trim() || undefined,
          gothra: gothra.trim() || undefined,
          nakshatra: nakshatra.trim() || undefined,
          rashi: rashi.trim() || undefined,
          totalDonationsPaise: 0,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        } as Devotee);
      }

      const names = namesForSankalpa.trim() ? namesForSankalpa.split(',').map((n) => n.trim()).filter(Boolean) : undefined;
      const booking = await bookSevaAtomically({
        sevaId: selectedSeva.id,
        sevaName: selectedSeva.name,
        sevaNameKn: selectedSeva.nameKn,
        sevaNameHi: selectedSeva.nameHi,
        devoteeId: dId,
        devoteeName: devoteeName.trim(),
        devoteePhone: devoteePhone.trim() || undefined,
        gothra: gothra.trim() || undefined,
        nakshatra: nakshatra.trim() || undefined,
        rashi: rashi.trim() || undefined,
        names,
        sankalpa: sankalpa.trim(),
        date: selectedDate,
        slot: selectedSlot,
        amountPaise: amtPaise,
        payments: [{
          id: `pay-${Date.now()}`,
          method: payMethod,
          amountPaise: amtPaise,
          date: new Date().toISOString(),
          reference: payMethod === 'upi' ? (upiRef.trim() || undefined) : undefined,
        }],
      });

      playTempleBellChime();
      showToast(`${tLang('notice.booking_saved_token_number')}: ${booking.tokenNo}`, 'success');

      // Print receipt
      const receiptHtml = generateSevaReceiptHtml(booking, settings, settings.invoice.receiptSize || 'a4');
      const win = window.open('', '_blank', 'width=800,height=600');
      if (win) {
        win.document.write(receiptHtml);
        win.document.close();
        win.print();
      } else showToast(tLang('print.blocked'), 'error');

      // Reset form
      setDevotee(null);
      setDevoteeName('');
      setDevoteePhone('');
      setGothra('');
      setNakshatra('');
      setRashi('');
      setNamesForSankalpa('');
      setSankalpa('');
      setAmountRs('');
      setUpiRef('');
      setUpiConfirmed(false);
      await loadTodayBookings();
    } catch (err: any) {
      showToast('Booking failed: ' + err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  // F8 to save
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'F8') { e.preventDefault(); handleSave(); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  });

  const handleCancel = async () => {
    if (!cancelModal || !cancelReason.trim()) { showToast(tLang('ui.reason_required'), 'error'); return; }
    try {
      if (cancelModal.mode === 'cancel') {
        await cancelSevaBookingAtomically(cancelModal.booking.id!, cancelReason, 'owner');
        showToast(tLang('ui.booking_cancelled'), 'success');
      } else {
        await rescheduleSevaBookingAtomically(cancelModal.booking.id!, rescheduleDate, rescheduleSlot || cancelModal.booking.slot, cancelReason, 'owner');
        showToast(tLang('ui.booking_rescheduled'), 'success');
      }
      setCancelModal(null);
      setCancelReason('');
      await loadTodayBookings();
    } catch (err: any) {
      showToast('Failed: ' + err.message, 'error');
    }
  };

  const printSlip = (booking: SevaBooking) => {
    const html = generateSevaSlipHtml(booking, settings, settings.printer?.paperWidth === '58mm' ? '58mm' : '80mm');
    const win = window.open('', '_blank', 'width=400,height=400');
    if (win) { win.document.write(html); win.document.close(); win.print(); }
    else showToast(tLang('print.blocked'), 'error');
  };

  const sendWaReminder = (booking: SevaBooking) => {
    if (!booking.devoteePhone) { showToast(tLang('ui.no_phone_number'), 'error'); return; }
    const result = generateDevoteeWhatsAppReminder(booking.devoteeName, booking.devoteePhone, booking, settings.business.name);
    window.open(result.waUrl, '_blank');
  };

  return (
    <div className="max-w-6xl mx-auto">
      <div className="mb-5">
        <h1 className="text-lg font-bold text-content">{tLang('temple.seva_booking')}</h1>
        <p className="text-xs text-content-muted mt-0.5">{tLang('ui.book_sevas_and_record_payments_f8_to_save')}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Booking Form */}
        <div className="space-y-4">
          {/* Devotee */}
          <section className="bg-surface rounded-xl border border-border p-4">
            <h3 className="text-xs font-bold text-content-muted uppercase tracking-wide mb-3">{tLang('temple.devotee')}</h3>
            <DevoteePicker
              value={devotee}
              onSelect={(d) => setDevotee(d)}
              onAddNew={(name) => setDevoteeName(name)}
            />
            {!devotee && (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs text-content-muted">{tLang('ui.name_1')}</label>
                  <input
                    className="mt-0.5 w-full px-2.5 py-1.5 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                    value={devoteeName}
                    onChange={(e) => setDevoteeName(e.target.value)}
                    placeholder={tLang('ui.devotee_name')}
                  />
                </div>
                <div>
                  <label className="text-xs text-content-muted">{tLang('ui.phone_1')}</label>
                  <input
                    className="mt-0.5 w-full px-2.5 py-1.5 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                    value={devoteePhone}
                    onChange={(e) => setDevoteePhone(e.target.value)}
                    placeholder={tLang('ui.10_digit_mobile')}
                    type="tel"
                  />
                </div>
              </div>
            )}
            <div className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label className="text-xs text-content-muted">{tLang('temple.gothra')}</label>
                <Combobox options={GOTHRA_LIST} value={gothra} onChange={setGothra} placeholder={tLang('temple.gothra')} />
              </div>
              <div>
                <label className="text-xs text-content-muted">{tLang('temple.nakshatra')}</label>
                <Combobox options={NAKSHATRA_LIST} value={nakshatra} onChange={setNakshatra} placeholder={tLang('ui.nakshatra')} />
              </div>
              <div>
                <label className="text-xs text-content-muted">{tLang('temple.rashi')}</label>
                <Combobox options={RASHI_LIST} value={rashi} onChange={setRashi} placeholder={tLang('temple.rashi')} />
              </div>
            </div>
            <div className="mt-2">
              <label className="text-xs text-content-muted">{tLang('temple.names_for_sankalpa')} {tLang('ui.comma_separated')}</label>
              <input
                className="mt-0.5 w-full px-2.5 py-1.5 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                value={namesForSankalpa}
                onChange={(e) => setNamesForSankalpa(e.target.value)}
                placeholder={tLang('ui.name_1_name_2')}
              />
            </div>
          </section>

          {/* Seva Selection */}
          <section className="bg-surface rounded-xl border border-border p-4">
            <h3 className="text-xs font-bold text-content-muted uppercase tracking-wide mb-3">{tLang('temple.seva')}</h3>
            <div className="grid grid-cols-2 gap-2 mb-2">
              <div>
                <label className="text-xs text-content-muted">{tLang('ui.select_seva')}</label>
                <select
                  className="mt-0.5 w-full px-2.5 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                  value={selectedSeva?.id || ''}
                  onChange={(e) => {
                    const s = sevas.find((sv) => sv.id === Number(e.target.value)) || null;
                    setSelectedSeva(s);
                    setSelectedSlot('');
                    if (s && !s.isVariableAmount) setAmountRs(String(s.pricePaise / 100));
                    else setAmountRs('');
                  }}
                >
                  <option value="">{tLang('ui.select')}</option>
                  {sevas.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}{s.nameKn ? ` / ${s.nameKn}` : ''}{!s.isVariableAmount ? ` — ${formatPaiseToRupeeString(s.pricePaise)}` : ' (Variable)'}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-content-muted">{tLang('common.date')}</label>
                <input
                  type="date"
                  className="mt-0.5 w-full px-2.5 py-1.5 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-content-muted">{tLang('temple.slot')}</label>
                <select
                  className="mt-0.5 w-full px-2.5 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                  value={selectedSlot}
                  onChange={(e) => setSelectedSlot(e.target.value)}
                >
                  <option value="">{tLang('ui.select_slot')}</option>
                  {slotOptions.map((s) => <option key={s} value={s}>{s}</option>)}
                  <option value="__custom__">{tLang('ui.other_type_below')}</option>
                </select>
              </div>
              {selectedSlot === '__custom__' && (
                <div>
                  <label className="text-xs text-content-muted">{tLang('ui.custom_slot')}</label>
                  <input
                    className="mt-0.5 w-full px-2.5 py-1.5 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                    placeholder={tLang('ui.e_g_pradosha')}
                    onChange={(e) => setSelectedSlot(e.target.value)}
                  />
                </div>
              )}
            </div>

            {/* Capacity indicator */}
            {capacity && (
              <div className={`mt-2 px-3 py-1.5 rounded-lg text-xs font-medium ${
                capacity.isFull
                  ? 'bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-700/40'
                  : capacity.isNearFull
                  ? 'bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-700/40'
                  : 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-300 border border-green-200 dark:border-green-700/40'
              }`}>
                {capacity.isFull
                  ? tLang('temple.full_warning')
                  : capacity.isNearFull
                  ? tLang('temple.near_full_warning').replace('{count}', String(capacity.remainingCapacity))
                  : `${capacity.remainingCapacity} of ${capacity.maxCapacity} slots available`}
              </div>
            )}

            {selectedSeva?.isVariableAmount && (
              <div className="mt-2">
                <label className="text-xs text-content-muted">{tLang('ui.amount_rs')}</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  className="mt-0.5 w-full px-2.5 py-1.5 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                  value={amountRs}
                  onChange={(e) => setAmountRs(e.target.value)}
                  placeholder="0.00"
                />
              </div>
            )}
          </section>

          {/* Sankalpa */}
          {sankalpa && (
            <section className="bg-surface rounded-xl border border-border p-4">
              <h3 className="text-xs font-bold text-content-muted uppercase tracking-wide mb-2">{tLang('temple.sankalpa')}</h3>
              <textarea
                className="w-full px-3 py-2 rounded-lg border border-border bg-surface-subtle text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent resize-none font-mono"
                rows={3}
                value={sankalpa}
                onChange={(e) => setSankalpa(e.target.value)}
              />
            </section>
          )}

          {/* Payment */}
          <section className="bg-surface rounded-xl border border-border p-4">
            <h3 className="text-xs font-bold text-content-muted uppercase tracking-wide mb-3">{tLang('ui.payment')}</h3>
            <div className="flex gap-2 mb-3">
              {(['cash', 'upi'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setPayMethod(m)}
                  className={`flex-1 py-2 rounded-lg text-sm font-semibold border transition-all ${
                    payMethod === m
                      ? 'bg-accent text-accent-text border-accent'
                      : 'border-border text-content hover:bg-surface-subtle'
                  }`}
                >
                  {m === 'cash' ? tLang('temple.payment_cash') : tLang('temple.payment_upi')}
                </button>
              ))}
            </div>
            {payMethod === 'upi' && (
              <div className="space-y-2">
                <input
                  className="w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                  value={upiRef}
                  onChange={(e) => setUpiRef(e.target.value)}
                  placeholder={tLang('ui.utr_reference_number')}
                />
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={upiConfirmed}
                    onChange={(e) => setUpiConfirmed(e.target.checked)}
                    className="rounded border-border"
                  />
                  <span className="text-sm text-content">{tLang('ui.customer_has_paid_via_upi_confirm')}</span>
                </label>
              </div>
            )}
          </section>

          <button
            onClick={handleSave}
            disabled={saving || capacity?.isFull}
            className="w-full py-3 rounded-xl bg-accent text-accent-text font-bold text-sm hover:opacity-90 disabled:opacity-50 transition-all shadow-sm"
          >
            {saving ? 'Saving...' : `${tLang('temple.book_seva')} [F8]`}
          </button>
        </div>

        {/* Today's Bookings */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-content">{tLang('temple.today_bookings')}</h3>
            <span className="text-xs text-content-muted">{todayBookings.filter((b) => b.status === 'booked').length}{tLang('common.active')}</span>
          </div>
          <div className="space-y-2 max-h-[70vh] overflow-y-auto pr-1">
            {todayBookings.length === 0 ? (
              <div className="bg-surface rounded-xl border border-border p-6 text-center text-sm text-content-muted">
                {tLang('ui.no_bookings_for_today_yet')}
              </div>
            ) : todayBookings.map((b) => (
              <div
                key={b.id}
                className={`bg-surface rounded-xl border p-3 ${
                  b.status === 'cancelled'
                    ? 'border-border opacity-50'
                    : b.status === 'rescheduled'
                    ? 'border-amber-200 dark:border-amber-700/40'
                    : 'border-border'
                }`}
              >
                <div className="flex items-start gap-2">
                  <div className="w-7 h-7 rounded-full bg-accent/10 text-accent flex items-center justify-center text-xs font-bold shrink-0">
                    {b.tokenNo}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-semibold text-sm text-content">{b.devoteeName}</span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${
                        b.status === 'booked'
                          ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300'
                          : b.status === 'cancelled'
                          ? 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300'
                          : 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300'
                      }`}>
                        {b.status}
                      </span>
                    </div>
                    <p className="text-xs text-content-muted">{b.sevaName} • {b.slot} • {formatPaiseToRupeeString(b.amountPaise)}</p>
                    {b.receiptNo && <p className="text-[10px] text-content-muted font-mono">{b.receiptNo}</p>}
                  </div>
                  {b.status === 'booked' && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button onClick={() => printSlip(b)} className="p-1.5 rounded-lg border border-border text-content-muted hover:bg-surface-subtle" title={tLang('temple.print_slip')}>
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                      {b.devoteePhone && (
                        <button onClick={() => sendWaReminder(b)} className="p-1.5 rounded-lg border border-border text-content-muted hover:bg-surface-subtle" title={tLang('temple.wa_reminder')}>
                          <MessageSquare className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        onClick={() => { setCancelModal({ booking: b, mode: 'reschedule' }); setRescheduleSlot(b.slot); }}
                        className="p-1.5 rounded-lg border border-border text-content-muted hover:bg-surface-subtle"
                        title={tLang('temple.reschedule')}
                      >
                        <CalendarDays className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setCancelModal({ booking: b, mode: 'cancel' })}
                        className="p-1.5 rounded-lg border border-red-200 dark:border-red-700/40 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20"
                        title={tLang('temple.cancel_booking')}
                      >
                        <XCircle className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Cancel / Reschedule Modal */}
      {cancelModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-surface rounded-xl shadow-2xl w-full max-w-sm p-5">
            <h3 className="font-bold text-base text-content mb-3">
              {cancelModal.mode === 'cancel' ? tLang('temple.cancel_booking') : tLang('temple.reschedule')}
            </h3>
            <p className="text-sm text-content-muted mb-3">
              {cancelModal.booking.devoteeName} — {cancelModal.booking.sevaName} {tLang('ui.token')} {cancelModal.booking.tokenNo}
            </p>
            {cancelModal.mode === 'reschedule' && (
              <div className="grid grid-cols-2 gap-2 mb-3">
                <div>
                  <label className="text-xs text-content-muted">{tLang('ui.new_date')}</label>
                  <input
                    type="date"
                    className="mt-0.5 w-full px-2.5 py-1.5 rounded-lg border border-border bg-surface text-content text-sm"
                    value={rescheduleDate}
                    onChange={(e) => setRescheduleDate(e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-xs text-content-muted">{tLang('ui.new_slot')}</label>
                  <input
                    className="mt-0.5 w-full px-2.5 py-1.5 rounded-lg border border-border bg-surface text-content text-sm"
                    value={rescheduleSlot}
                    onChange={(e) => setRescheduleSlot(e.target.value)}
                  />
                </div>
              </div>
            )}
            <div className="mb-3">
              <label className="text-xs text-content-muted">{tLang('temple.reason')}</label>
              <textarea
                className="mt-0.5 w-full px-3 py-2 rounded-lg border border-border bg-surface text-content text-sm focus:outline-none focus:ring-2 focus:ring-accent resize-none"
                rows={2}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
              />
            </div>
            <div className="flex gap-2">
              <button
                onClick={handleCancel}
                className="flex-1 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-bold"
              >{tLang('btn.confirm')}</button>
              <button
                onClick={() => { setCancelModal(null); setCancelReason(''); }}
                className="flex-1 py-2 rounded-lg border border-border text-content text-sm font-medium hover:bg-surface-subtle"
              >{tLang('btn.back')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

