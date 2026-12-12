import React, { useState, useEffect, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/database/db';
import {
  AppointmentSlot,
  generateDailyAppointmentSlots,
  calculateStylistCommission,
} from '@/lib/domain-packs/salon-pack';
import { formatCurrency } from '@/lib/calculations/money';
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

interface StoredSlot extends AppointmentSlot {
  servicePricePaise?: number;
}

const STYLISTS_STORAGE_KEY = 'pocketbill_salon_stylists';

export const SalonAppointmentsView: React.FC<SalonAppointmentsViewProps> = ({ onNavigate }) => {
  const { showToast } = useToast();
  const today = new Date().toISOString().split('T')[0];

  const [selectedDate, setSelectedDate] = useState(today);
  const [stylists, setStylists] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STYLISTS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return ['Stylist 1', 'Stylist 2'];
  });
  const [newStylist, setNewStylist] = useState('');
  const [commissionPct, setCommissionPct] = useState(20);

  const [slots, setSlots] = useState<StoredSlot[]>([]);
  const [bookingTarget, setBookingTarget] = useState<{ slotTime: string; stylistName: string } | null>(null);
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [selectedServiceId, setSelectedServiceId] = useState<string>('');

  const services = useLiveQuery(() => db.products.where('isActive').equals(1).limit(200).toArray(), []) || [];

  const slotsKey = `pocketbill_salon_slots_${selectedDate}`;

  useEffect(() => {
    try {
      localStorage.setItem(STYLISTS_STORAGE_KEY, JSON.stringify(stylists));
    } catch {
      // ignore
    }
  }, [stylists]);

  useEffect(() => {
    const baseSlots = generateDailyAppointmentSlots(stylists, 9, 20);
    let savedMap = new Map<string, StoredSlot>();
    try {
      const raw = localStorage.getItem(slotsKey);
      if (raw) {
        const parsed: StoredSlot[] = JSON.parse(raw);
        savedMap = new Map(parsed.map((s) => [`${s.slotTime}__${s.stylistName}`, s]));
      }
    } catch {
      // ignore
    }
    const merged: StoredSlot[] = baseSlots.map((slot) => {
      const saved = savedMap.get(`${slot.slotTime}__${slot.stylistName}`);
      return saved || slot;
    });
    setSlots(merged);
  }, [stylists, slotsKey]);

  const persistSlots = (next: StoredSlot[]) => {
    setSlots(next);
    try {
      localStorage.setItem(slotsKey, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleAddStylist = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newStylist.trim();
    if (!name) return;
    if (stylists.some((s) => s.toLowerCase() === name.toLowerCase())) {
      showToast(`${name} already exists`, 'error');
      return;
    }
    setStylists([...stylists, name]);
    setNewStylist('');
    showToast(`Added stylist ${name}`, 'success');
  };

  const handleRemoveStylist = (name: string) => {
    if (stylists.length <= 1) {
      showToast('Keep at least one stylist', 'error');
      return;
    }
    setStylists(stylists.filter((s) => s !== name));
  };

  const handleBookSlot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingTarget) return;
    if (!clientName.trim()) {
      showToast('Enter client name', 'error');
      return;
    }
    const svc = services.find((s) => String(s.id) === selectedServiceId);
    const next = slots.map((s) => {
      if (s.slotTime === bookingTarget.slotTime && s.stylistName === bookingTarget.stylistName) {
        return {
          ...s,
          clientName: clientName.trim(),
          clientPhone: clientPhone.trim() || undefined,
          serviceName: svc?.name || 'General Service',
          servicePricePaise: svc?.sellingPrice || 0,
          status: 'booked' as const,
        };
      }
      return s;
    });
    persistSlots(next);
    showToast(`Booked ${bookingTarget.slotTime} with ${bookingTarget.stylistName}`, 'success');
    setBookingTarget(null);
    setClientName('');
    setClientPhone('');
  };

  const cycleStatus = (slot: StoredSlot) => {
    const order: AppointmentSlot['status'][] = ['available', 'booked', 'in-service', 'completed'];
    const idx = order.indexOf(slot.status);
    const nextStatus = order[(idx + 1) % order.length];
    const next = slots.map((s) => {
      if (s.slotTime === slot.slotTime && s.stylistName === slot.stylistName) {
        if (nextStatus === 'available') {
          return {
            slotTime: s.slotTime,
            stylistName: s.stylistName,
            status: 'available' as const,
          };
        }
        return { ...s, status: nextStatus };
      }
      return s;
    });
    persistSlots(next);
  };

  const handleBillAppointment = async (slot: StoredSlot) => {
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
            <span>Salon Appointments &amp; Stylists</span>
          </h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Schedule stylist slots, track in-service status, calculate commissions, and bill services in POS.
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
              placeholder="Add stylist name"
              className="w-36"
            />
            <Button type="submit" size="sm" className="gap-1">
              <Plus className="w-4 h-4" />
              <span>Add</span>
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
            {stylists.length > 1 && (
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
          <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-400">Commission %</span>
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
              Book {bookingTarget.slotTime} with {bookingTarget.stylistName}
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
              Confirm Appointment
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
                            + Book Slot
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
