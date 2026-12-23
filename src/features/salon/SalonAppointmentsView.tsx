import { scoped } from '@/lib/database/branch';
import { pricePaise, serviceLine, stageCheckout } from '@/lib/domain-packs/checkout';
import React, { useState, useEffect, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/database/db';
import { SalonAppointment } from '@/types/models';
import {
  AppointmentSlot,
  generateDailyAppointmentSlots,
  calculateStylistCommission,
} from '@/lib/domain-packs/salon-pack';
import { formatCurrency } from '@/lib/calculations/money';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/context/ToastContext';
import {
  Scissors,
  Calendar,
  Plus,
  UserCheck,
  Clock,
  Receipt,
  Trash2,
  IndianRupee,
} from 'lucide-react';

interface SalonAppointmentsViewProps {
  onNavigate?: (view: 'billing') => void;
}

interface MergedSlot extends AppointmentSlot {
  appointmentId?: number;
  invoiceNumber?: string;
  serviceId?: number;
  servicePricePaise?: number;
}

export const SalonAppointmentsView: React.FC<SalonAppointmentsViewProps> = ({ onNavigate }) => {
  const { showToast } = useToast();
  const { t: tLang } = useTranslation();
  const today = new Date().toLocaleDateString('sv-SE');

  const [selectedDate, setSelectedDate] = useState(today);
  const [staffFilter, setStaffFilter] = useState('');
  const [newStylist, setNewStylist] = useState('');
  const [commissionPct, setCommissionPct] = useState(20);

  const [bookingTarget, setBookingTarget] = useState<{ slotTime: string; stylistName: string } | null>(null);
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [selectedServiceId, setSelectedServiceId] = useState<string>('');

  const stylistRecords =
    useLiveQuery(() => db.salonStylists.filter((s) => s.isActive).toArray(), []) || [];
  const appointments =
    useLiveQuery(
      () => db.salonAppointments.where('date').equals(selectedDate).toArray(),
      [selectedDate]
    ) || [];
  const services =
    useLiveQuery(() => db.products.filter(product => !!product.isActive).toArray(), []) || [];

  // Migrate staff from older installations.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const count = await db.salonStylists.count();
      if (count > 0 || cancelled) return;
      let initialNames: string[] = [];
      try {
        const legacy = localStorage.getItem(scoped('pocketbill_salon_stylists'));
        if (legacy) {
          const parsed = JSON.parse(legacy);
          if (Array.isArray(parsed) && parsed.length > 0) initialNames = parsed;
        }
      } catch {
        // ignore storage access issues
      }
      const now = new Date().toISOString();
      if (!initialNames.length || cancelled) return;
      await db.salonStylists.bulkAdd(
        initialNames.map((name) => ({
          name: String(name),
          commissionPercent: 20,
          isActive: true,
          createdAt: now,
        }))
      );
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const stylists = useMemo(
    () => stylistRecords.map((s) => s.name),
    [stylistRecords]
  );

  const visibleStaff = staffFilter && stylists.includes(staffFilter) ? [staffFilter] : stylists;

  const slots: MergedSlot[] = useMemo(() => {
    const baseSlots = generateDailyAppointmentSlots(stylists, 9, 20);
    const apptMap = new Map<string, SalonAppointment>();
    for (const appt of appointments) {
      if (appt.status !== 'cancelled') {
        apptMap.set(`${appt.slotTime}__${appt.stylistName}`, appt);
      }
    }
    return baseSlots.map((slot) => {
      const saved = apptMap.get(`${slot.slotTime}__${slot.stylistName}`);
      if (!saved) return slot;
      return {
        slotTime: saved.slotTime,
        stylistName: saved.stylistName,
        clientName: saved.clientName,
        clientPhone: saved.clientPhone,
        serviceName: saved.serviceName,
        servicePricePaise: saved.priceRecordedInPaise ? saved.servicePricePaise : Math.round(saved.servicePricePaise * 100),
        status: saved.status as AppointmentSlot['status'],
        appointmentId: saved.id,
        serviceId: saved.serviceId, invoiceNumber: saved.invoiceNumber,
      };
    });
  }, [stylists, appointments]);

  const handleAddStylist = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newStylist.trim();
    if (!name) return;
    if (stylistRecords.some((s) => s.name.toLowerCase() === name.toLowerCase())) {
      showToast(`${tLang('notice.name_already_exists')}: ${name}`, 'error');
      return;
    }
    await db.salonStylists.add({
      name,
      commissionPercent: commissionPct,
      isActive: true,
      createdAt: new Date().toISOString(),
    });
    setNewStylist('');
    showToast(`${tLang('notice.stylist_added')}: ${name}`, 'success');
  };

  const handleRemoveStylist = async (name: string) => {
    if (stylistRecords.length <= 1) {
      showToast(tLang('ui.keep_at_least_one_stylist'), 'error');
      return;
    }
    const target = stylistRecords.find((s) => s.name === name);
    if (target?.id) {
      if (!window.confirm(tLang('form.discard'))) return;
      const pending = await db.salonAppointments.filter(visit => visit.stylistName === name &&
        visit.status !== 'cancelled' && !visit.invoiceNumber && visit.date >= today).first();
      if (pending) return showToast(tLang('service.busy'), 'warning');
      await db.salonStylists.update(target.id, { isActive: false });
    }
  };

  const handleBookSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingTarget) return;
    if (!clientName.trim()) {
      showToast(tLang('ui.enter_client_name'), 'error');
      return;
    }
    const svc = services.find((s) => String(s.id) === selectedServiceId);
    const now = new Date().toISOString();
    if (!svc || selectedDate < today) return showToast(tLang('service.changed'), 'error');
    const booked = await db.transaction('rw', db.salonAppointments, async () => {
      const existing = await db.salonAppointments.where('date').equals(selectedDate)
        .filter(visit => visit.status !== 'cancelled' && visit.slotTime === bookingTarget.slotTime &&
          visit.stylistName === bookingTarget.stylistName).first();
      if (existing) return false;
      await db.salonAppointments.add({
        date: selectedDate,
        slotTime: bookingTarget.slotTime,
        stylistName: bookingTarget.stylistName,
        clientName: clientName.trim(),
        clientPhone: clientPhone.trim() || undefined,
        serviceId: svc?.id,
        serviceName: svc.name,
        servicePricePaise: pricePaise(svc),
        priceRecordedInPaise: true,
        status: 'booked',
        createdAt: now,
        updatedAt: now,
      });
      return true;
    });
    if (!booked) return showToast(tLang('service.changed'), 'error');
    showToast(`${tLang('notice.appointment_booked')}: ${bookingTarget.slotTime} · ${bookingTarget.stylistName}`, 'success');
    setBookingTarget(null);
    setClientName('');
    setClientPhone('');
  };

  const cycleStatus = async (slot: MergedSlot) => {
    if (!slot.appointmentId) return;
    const order: AppointmentSlot['status'][] = ['booked', 'in-service', 'completed', 'available'];
    const idx = order.indexOf(slot.status);
    const nextStatus = order[(idx + 1) % order.length];
    if (nextStatus === 'available' && !window.confirm(tLang('form.discard'))) return;
    await db.transaction('rw', db.salonAppointments, async () => {
      const visit = await db.salonAppointments.get(slot.appointmentId!);
      if (!visit || visit.invoiceNumber || visit.status !== slot.status) return;
      await db.salonAppointments.update(slot.appointmentId!, {
        status: nextStatus === 'available' ? 'cancelled' : nextStatus,
        updatedAt: new Date().toISOString(),
      });
    });
  };

  const handleBillAppointment = async (slot: MergedSlot) => {
    if (!slot.appointmentId) return;
    const result = await db.transaction('rw',
      [db.salonAppointments, db.products, db.drafts, db.heldBills], async () => {
        const visit = await db.salonAppointments.get(slot.appointmentId!);
        if (!visit?.id || visit.status === 'cancelled' || visit.invoiceNumber || !visit.serviceId) return 'changed';
        const service = await db.products.get(visit.serviceId);
        if (!service?.isActive) return 'changed';
        const amount = visit.priceRecordedInPaise ? visit.servicePricePaise : Math.round(visit.servicePricePaise * 100);
        return stageCheckout({ kind: 'appointment', id: visit.id },
          [serviceLine(service, 1, amount)], [visit.stylistName, visit.clientName].join(' · '));
      });
    if (result !== 'billing') {
      showToast(tLang('service.' + result), 'warning');
      return;
    }
    window.dispatchEvent(new CustomEvent('pocketbill:draft-updated'));
    showToast(tLang('ui.loaded_service_into_pos_billing'), 'success');
    onNavigate?.('billing');
  };

  const commissionSummary = useMemo(() => {
    const map = new Map<string, { completedCount: number; revenuePaise: number; commissionPaise: number }>();
    for (const st of stylists) {
      map.set(st, { completedCount: 0, revenuePaise: 0, commissionPaise: 0 });
    }
    for (const slot of slots) {
      if (slot.status === 'completed' && slot.servicePricePaise) {
        const cur = map.get(slot.stylistName) || { completedCount: 0, revenuePaise: 0, commissionPaise: 0 };
        cur.completedCount += 1;
        cur.revenuePaise += slot.servicePricePaise;
        cur.commissionPaise += calculateStylistCommission(slot.servicePricePaise, commissionPct);
        map.set(slot.stylistName, cur);
      }
    }
    return Array.from(map.entries());
  }, [slots, stylists, commissionPct]);

  return (
    <div className="pb-page salon-page">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-content tracking-tight flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-accent/10 text-accent flex items-center justify-center shrink-0">
              <Scissors className="w-5 h-5" />
            </div>
            <span>{tLang('salon.title')}</span>
          </h1>
          <p className="text-xs text-content-muted mt-1">
            {tLang('salon.subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-surface-raised border border-border rounded-lg px-2.5 py-1.5">
            <Calendar className="w-4 h-4 text-neutral-500" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => { setSelectedDate(e.target.value || today); setBookingTarget(null); }}
              className="text-xs bg-transparent text-content outline-none"
            />
          </div>
          <form onSubmit={handleAddStylist} className="staff-setup">
            <Input
              value={newStylist}
              onChange={(e) => setNewStylist(e.target.value)}
              placeholder={tLang('ui.stylist_name')}
              className="w-36"
            />
            <Button type="submit" size="sm" className="gap-1">
              <Plus className="w-4 h-4" />
              <span>{tLang('salon.add_stylist')}</span>
            </Button>
          </form>
        </div>
      </div>

      {/* Commission Summary Strip */}
      <div className="staff-strip">
        {commissionSummary.map(([stylistName, stat]) => (
          <div
            key={stylistName}
            className="bg-surface-raised border border-border rounded-xl p-3.5 flex items-center justify-between"
          >
            <div>
              <div className="flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-brand-600" />
                <span className="font-bold text-sm text-content">{stylistName}</span>
              </div>
              <div className="text-[11px] text-neutral-500 mt-1">
                {stat.completedCount} {tLang('ui.completed_rev')} {formatCurrency(stat.revenuePaise)}
              </div>
              <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400 mt-0.5 flex items-center gap-1">
                <IndianRupee className="w-3 h-3" />
                <span>{tLang('ui.comm')}{commissionPct}%): {formatCurrency(stat.commissionPaise)}</span>
              </div>
            </div>
            {stylistRecords.length > 1 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleRemoveStylist(stylistName)}
                className="text-content-muted hover:text-red-600 h-9 w-9 !p-0 shrink-0"
                title={`Remove ${stylistName}`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>
        ))}
        <div className="bg-surface-raised border border-border rounded-xl p-3.5 flex items-center justify-between">
          <span className="text-xs font-semibold text-content-muted">
            {tLang('salon.commission_pct')}
          </span>
          <input
            type="number"
            min={0}
            max={100}
            value={commissionPct}
            onChange={(e) => setCommissionPct(Math.max(0, Math.min(100, parseInt(e.target.value, 10) || 0)))}
            className="w-16 px-2 py-1 text-xs font-bold text-center border border-border-strong rounded bg-surface text-content"
          />
        </div>
      </div>

      {/* Booking Modal / Inline Form */}
      {bookingTarget && (
        <form
          onSubmit={handleBookSlot}
          className="bg-surface-raised border-2 border-brand-500 rounded-xl p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-content">
              {bookingTarget.slotTime} — {bookingTarget.stylistName}
            </span>
            <Button type="button" variant="ghost" size="sm" onClick={() => setBookingTarget(null)}>{tLang('btn.cancel')}</Button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              autoFocus value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder={tLang('ui.client_name')}
              required
            />
            <Input
              type="tel" autoComplete="tel" inputMode="tel" pattern="[+]?[0-9 ]{7,18}"
              value={clientPhone}
              onChange={(e) => setClientPhone(e.target.value)}
              placeholder={tLang('ui.phone_number_optional')}
            />
            <select
              required value={selectedServiceId}
              onChange={(e) => setSelectedServiceId(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg border border-border-strong bg-white dark:bg-neutral-950 text-content"
            >
              <option value="">{tLang('nav.products')}</option>
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({formatCurrency(pricePaise(s))})
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end">
            <Button type="submit" size="sm">
              {tLang('salon.confirm_appointment')}
            </Button>
          </div>
        </form>
      )}

      {!stylists.length && <div className="py-5 text-center text-sm text-content-muted">
        {tLang('salon.first_stylist')}
      </div>}
      {stylists.length > 1 && <div className="flex flex-wrap gap-1.5">
        {['', ...stylists].map(staff => <button type="button" key={staff}
          aria-pressed={staff ? staff === staffFilter : visibleStaff.length === stylists.length}
          onClick={() => setStaffFilter(staff)}
          className="rounded-md px-3 py-2 border border-border text-xs font-semibold aria-pressed:bg-accent aria-pressed:text-accent-text">
          {staff || tLang('common.all')}
        </button>)}
      </div>}
      {/* Appointment Grid */}
      {stylists.length > 0 && <div className="schedule-grid bg-surface-raised border border-border rounded-xl overflow-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-border bg-surface">
              <th className="p-3 text-xs font-bold text-content-muted w-28">{tLang('ui.time')}</th>
              {visibleStaff.map((st) => (
                <th key={st} className="p-3 text-xs font-bold text-content min-w-[180px]">
                  {st}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from(new Set(slots.map((s) => s.slotTime))).map((time) => (
              <tr key={time} className="border-b border-border/60">
                <td className="p-3 text-xs font-semibold text-content-muted whitespace-nowrap">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {time}
                  </span>
                </td>
                {visibleStaff.map((st) => {
                  const slot = slots.find((s) => s.slotTime === time && s.stylistName === st);
                  if (!slot) return <td key={st} className="p-2" />;
                  const statusBadge =
                    slot.status === 'booked'
                      ? 'bg-amber-50 border-amber-300 dark:bg-amber-950/30 dark:border-amber-700'
                      : slot.status === 'in-service'
                      ? 'bg-blue-50 border-blue-300 dark:bg-blue-950/30 dark:border-blue-700'
                      : slot.status === 'completed'
                      ? 'bg-emerald-50 border-emerald-300 dark:bg-emerald-950/30 dark:border-emerald-700'
                      : 'bg-neutral-50 border-neutral-200 dark:bg-neutral-950 dark:border-neutral-800 hover:border-brand-400';

                  return (
                    <td key={st} className="p-2 align-top">
                      <div className={`p-2.5 rounded-lg border text-xs space-y-1.5 ${statusBadge}`}>
                        {slot.status === 'available' ? (
                          <button
                            type="button"
                            disabled={selectedDate < today} onClick={() => setBookingTarget({ slotTime: slot.slotTime, stylistName: slot.stylistName })}
                            className="w-full text-left text-content-muted hover:text-brand-600 font-medium"
                          >
                            {tLang('salon.book_slot')}
                          </button>
                        ) : (
                          <>
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-bold text-content truncate">
                                {slot.clientName}
                              </span>
                              <button
                                type="button"
                                disabled={!!slot.invoiceNumber} onClick={() => cycleStatus(slot)}
                                className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-white/80 dark:bg-neutral-900 border border-border-strong"
                                title={tLang('ui.click_to_advance_status')}
                              >
                                {slot.status}
                              </button>
                            </div>
                            <div className="text-[11px] text-content-muted truncate">
                              {slot.serviceName}
                            </div>
                            <div className="flex items-center justify-between pt-1">
                              <span className="font-semibold text-content">
                                {slot.servicePricePaise ? formatCurrency(slot.servicePricePaise) : ''}
                              </span>
                              {slot.invoiceNumber ? <strong>{slot.invoiceNumber}</strong> : <Button disabled={!slot.serviceId}
                                variant="outline"
                                size="sm"
                                onClick={() => handleBillAppointment(slot)}
                                className="h-6 px-2 text-[10px] gap-1"
                              >
                                <Receipt className="w-3 h-3" />
                                <span>{tLang('nav.new_bill')}</span>
                              </Button>}
                            </div>
                          </>
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>}
    </div>
  );
};
