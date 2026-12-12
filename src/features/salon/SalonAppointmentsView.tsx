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
  servicePricePaise?: number;
}

export const SalonAppointmentsView: React.FC<SalonAppointmentsViewProps> = ({ onNavigate }) => {
  const { showToast } = useToast();
  const { t: tLang } = useTranslation();
  const today = new Date().toISOString().split('T')[0];

  const [selectedDate, setSelectedDate] = useState(today);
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
    useLiveQuery(() => db.products.where('isActive').equals(1).limit(200).toArray(), []) || [];

  // Seed default stylists into Dexie once (migrating any legacy localStorage stylists)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const count = await db.salonStylists.count();
      if (count > 0 || cancelled) return;
      let initialNames = ['Stylist 1', 'Stylist 2'];
      try {
        const legacy = localStorage.getItem('pocketbill_salon_stylists');
        if (legacy) {
          const parsed = JSON.parse(legacy);
          if (Array.isArray(parsed) && parsed.length > 0) initialNames = parsed;
        }
      } catch {
        // ignore storage access issues
      }
      const now = new Date().toISOString();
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
    () => (stylistRecords.length > 0 ? stylistRecords.map((s) => s.name) : ['Stylist 1']),
    [stylistRecords]
  );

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
        servicePricePaise: saved.servicePricePaise,
        status: saved.status as AppointmentSlot['status'],
        appointmentId: saved.id,
      };
    });
  }, [stylists, appointments]);

  const handleAddStylist = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newStylist.trim();
    if (!name) return;
    if (stylistRecords.some((s) => s.name.toLowerCase() === name.toLowerCase())) {
      showToast(`${name} already exists`, 'error');
      return;
    }
    await db.salonStylists.add({
      name,
      commissionPercent: commissionPct,
      isActive: true,
      createdAt: new Date().toISOString(),
    });
    setNewStylist('');
    showToast(`Added stylist ${name}`, 'success');
  };

  const handleRemoveStylist = async (name: string) => {
    if (stylistRecords.length <= 1) {
      showToast('Keep at least one stylist', 'error');
      return;
    }
    const target = stylistRecords.find((s) => s.name === name);
    if (target?.id) {
      await db.salonStylists.update(target.id, { isActive: false });
    }
  };

  const handleBookSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingTarget) return;
    if (!clientName.trim()) {
      showToast('Enter client name', 'error');
      return;
    }
    const svc = services.find((s) => String(s.id) === selectedServiceId);
    const now = new Date().toISOString();
    await db.salonAppointments.add({
      date: selectedDate,
      slotTime: bookingTarget.slotTime,
      stylistName: bookingTarget.stylistName,
      clientName: clientName.trim(),
      clientPhone: clientPhone.trim() || undefined,
      serviceId: svc?.id,
      serviceName: svc?.name || 'General Service',
      servicePricePaise: svc?.sellingPrice || 0,
      status: 'booked',
      createdAt: now,
      updatedAt: now,
    });
    showToast(`Booked ${bookingTarget.slotTime} with ${bookingTarget.stylistName}`, 'success');
    setBookingTarget(null);
    setClientName('');
    setClientPhone('');
  };

  const cycleStatus = async (slot: MergedSlot) => {
    if (!slot.appointmentId) return;
    const order: AppointmentSlot['status'][] = ['booked', 'in-service', 'completed', 'available'];
    const idx = order.indexOf(slot.status);
    const nextStatus = order[(idx + 1) % order.length];
    if (nextStatus === 'available') {
      await db.salonAppointments.update(slot.appointmentId, {
        status: 'cancelled',
        updatedAt: new Date().toISOString(),
      });
    } else {
      await db.salonAppointments.update(slot.appointmentId, {
        status: nextStatus,
        updatedAt: new Date().toISOString(),
      });
    }
  };

  const handleBillAppointment = async (slot: MergedSlot) => {
    const svc = services.find((s) => s.name === slot.serviceName);
    await db.drafts.put({
      id: 'current_draft',
      savedAt: new Date().toISOString(),
      data: {
        billItems: svc
          ? [
              {
                id: `item-${Date.now()}`,
                productId: svc.id!,
                name: svc.name,
                sku: svc.sku || '',
                hsnSac: svc.hsnSac || '',
                unit: svc.unit || 'service',
                quantity: 1,
                unitPrice: svc.sellingPrice,
                pricingType: svc.pricingType,
                discountType: 'percentage',
                discountValue: 0,
                gstRate: svc.gstRate,
              },
            ]
          : [],
        selectedCustomer: null,
        notes: `Stylist: ${slot.stylistName}${slot.clientName ? ` | Client: ${slot.clientName}` : ''}`,
      },
    });
    window.dispatchEvent(new CustomEvent('pocketbill:draft-updated'));
    showToast('Loaded service into POS billing', 'success');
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
    <div className="h-full overflow-y-auto bg-neutral-50 dark:bg-neutral-950 p-4 md:p-6 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-neutral-900 dark:text-neutral-50 flex items-center gap-2">
            <Scissors className="w-5 h-5 text-brand-600" />
            <span>{tLang('salon.title')}</span>
          </h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            {tLang('salon.subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg px-2.5 py-1.5">
            <Calendar className="w-4 h-4 text-neutral-500" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="text-xs bg-transparent text-neutral-900 dark:text-neutral-100 outline-none"
            />
          </div>
          <form onSubmit={handleAddStylist} className="flex items-center gap-1.5">
            <Input
              value={newStylist}
              onChange={(e) => setNewStylist(e.target.value)}
              placeholder="Stylist name"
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
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {commissionSummary.map(([stylistName, stat]) => (
          <div
            key={stylistName}
            className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-3.5 flex items-center justify-between"
          >
            <div>
              <div className="flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-brand-600" />
                <span className="font-bold text-sm text-neutral-900 dark:text-neutral-100">{stylistName}</span>
              </div>
              <div className="text-[11px] text-neutral-500 mt-1">
                {stat.completedCount} completed | Rev {formatCurrency(stat.revenuePaise)}
              </div>
              <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400 mt-0.5 flex items-center gap-1">
                <IndianRupee className="w-3 h-3" />
                <span>Comm ({commissionPct}%): {formatCurrency(stat.commissionPaise)}</span>
              </div>
            </div>
            {stylistRecords.length > 1 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleRemoveStylist(stylistName)}
                className="text-neutral-400 hover:text-red-600 h-7 w-7 p-0"
                title={`Remove ${stylistName}`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>
        ))}
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-3.5 flex items-center justify-between">
          <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">
            {tLang('salon.commission_pct')}
          </span>
          <input
            type="number"
            min={0}
            max={100}
            value={commissionPct}
            onChange={(e) => setCommissionPct(Math.max(0, Math.min(100, parseInt(e.target.value, 10) || 0)))}
            className="w-16 px-2 py-1 text-xs font-bold text-center border border-neutral-300 dark:border-neutral-700 rounded bg-neutral-50 dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100"
          />
        </div>
      </div>

      {/* Booking Modal / Inline Form */}
      {bookingTarget && (
        <form
          onSubmit={handleBookSlot}
          className="bg-white dark:bg-neutral-900 border-2 border-brand-500 rounded-xl p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
              {bookingTarget.slotTime} — {bookingTarget.stylistName}
            </span>
            <Button type="button" variant="ghost" size="sm" onClick={() => setBookingTarget(null)}>
              Cancel
            </Button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="Client name *"
              required
            />
            <Input
              value={clientPhone}
              onChange={(e) => setClientPhone(e.target.value)}
              placeholder="Phone number (optional)"
            />
            <select
              value={selectedServiceId}
              onChange={(e) => setSelectedServiceId(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100"
            >
              <option value="">General Service</option>
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({formatCurrency(s.sellingPrice)})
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

      {/* Appointment Grid */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950">
              <th className="p-3 text-xs font-bold text-neutral-600 dark:text-neutral-400 w-28">Time</th>
              {stylists.map((st) => (
                <th key={st} className="p-3 text-xs font-bold text-neutral-800 dark:text-neutral-200 min-w-[180px]">
                  {st}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from(new Set(slots.map((s) => s.slotTime))).map((time) => (
              <tr key={time} className="border-b border-neutral-100 dark:border-neutral-800/60">
                <td className="p-3 text-xs font-semibold text-neutral-600 dark:text-neutral-400 whitespace-nowrap">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {time}
                  </span>
                </td>
                {stylists.map((st) => {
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
                            onClick={() => setBookingTarget({ slotTime: slot.slotTime, stylistName: slot.stylistName })}
                            className="w-full text-left text-neutral-500 dark:text-neutral-400 hover:text-brand-600 font-medium"
                          >
                            {tLang('salon.book_slot')}
                          </button>
                        ) : (
                          <>
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-bold text-neutral-900 dark:text-neutral-100 truncate">
                                {slot.clientName}
                              </span>
                              <button
                                type="button"
                                onClick={() => cycleStatus(slot)}
                                className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-white/80 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700"
                                title="Click to advance status"
                              >
                                {slot.status}
                              </button>
                            </div>
                            <div className="text-[11px] text-neutral-600 dark:text-neutral-400 truncate">
                              {slot.serviceName}
                            </div>
                            <div className="flex items-center justify-between pt-1">
                              <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                                {slot.servicePricePaise ? formatCurrency(slot.servicePricePaise) : ''}
                              </span>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleBillAppointment(slot)}
                                className="h-6 px-2 text-[10px] gap-1"
                              >
                                <Receipt className="w-3 h-3" />
                                <span>Bill</span>
                              </Button>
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
      </div>
    </div>
  );
};
