import { periodCollections } from '@/lib/calculations/customer-ledger';
import { eachPosting } from '@/lib/calculations/posted-sales';
import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/database/db';
import { formatCurrency } from '@/lib/calculations/money';
import { Invoice } from '@/types/models';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import {
  TrendingUp,
  Receipt,
  Banknote,
  QrCode,
  Clock,
  ArrowRight,
  ShoppingBag,
  Package,
  Users,
  CheckCircle2,
  CalendarCheck,
  Heart,
  ScrollText,
  Truck,
  UtensilsCrossed,
  Scissors,
  BarChart3,
  CreditCard,
  Wallet,
} from 'lucide-react';
import { useDomain } from '@/context/DomainContext';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { useSettings } from '@/context/SettingsContext';
import { playUiTick } from '@/lib/utils/sound';

interface OverviewViewProps {
  onGoToBilling: () => void;
  onViewInvoice: (invoice: Invoice) => void;
  onSelectView?: (view: string) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  onGoToBilling,
  onViewInvoice,
  onSelectView,
}) => {
  const [filter, setFilter] = useState<'today' | 'yesterday' | '7days' | '30days'>('today');
  const { activePack, isModuleEnabled } = useDomain();
  const { t: tLang, locale } = useTranslation();
  const { settings } = useSettings();
  const soundEnabled = settings.ui.soundEffects !== false;
  const isTemple = activePack.id === 'temple-trust';
  const isRestaurant = activePack.id === 'restaurant-qsr';
  const isSalon = activePack.id === 'salon-spa';

  const todayStr = new Date().toLocaleDateString('sv-SE');
  const days = filter === '30days' ? 30 : filter === '7days' ? 7 : 1;
  const endDate = new Date(todayStr);
  if (filter === 'yesterday') endDate.setUTCDate(endDate.getUTCDate() - 1);
  const end = endDate.toISOString().slice(0, 10);
  const startDate = new Date(endDate);
  startDate.setUTCDate(startDate.getUTCDate() - days + 1);
  const start = startDate.toISOString().slice(0, 10);
  const recentInvoices =
    useLiveQuery(() => db.invoices.orderBy('id').reverse().limit(6).toArray(), []) || [];
  const productsCount = useLiveQuery(() => db.products.count(), []) || 0;
  const customersCount = useLiveQuery(() => db.customers.count(), []) || 0;



  const queue = useLiveQuery(async () => {
    if (isRestaurant) {
      const tables = await db.diningTables.filter(table => table.status !== 'available').toArray();
      return { title: 'service.tables', view: 'restaurant_floor', action: 'nav.restaurant_floor',
        labels: tables.map(table => table.tableNumber) };
    }
    if (isSalon) {
      const visits = await db.salonAppointments.where('date').equals(todayStr)
        .filter(visit => !visit.invoiceNumber && visit.status !== 'cancelled').sortBy('slotTime');
      return { title: 'service.visits', view: 'salon_appointments', action: 'nav.salon_appointments',
        labels: visits.map(visit => visit.slotTime + ' · ' + visit.stylistName) };
    }
    if (activePack.id === 'electronics-mobile') {
      const jobs = await db.jobCards.where('status').anyOf(['received', 'in-progress', 'ready']).toArray();
      return { title: 'repair.title', view: 'billing', action: 'nav.new_bill',
        labels: jobs.map(job => job.jobNumber + ' · ' + job.deviceModel) };
    }
    return null;
  }, [activePack.id, todayStr]);

  const templeBookings =
    useLiveQuery(async () => {
      if (!isTemple) return [];
      return db.sevaBookings.where('date').equals(todayStr).toArray();
    }, [isTemple, todayStr]) || [];

  const templeDonations =
    useLiveQuery(async () => {
      if (!isTemple) return [];
      return db.donations.where('date').equals(todayStr).toArray();
    }, [isTemple, todayStr]) || [];

  const todayActiveBookings = templeBookings.filter((b) => b.status === 'booked');
  const todaySevaTotalPaise = todayActiveBookings.reduce((sum, b) => sum + b.amountPaise, 0);
  const todayDonationsTotalPaise = templeDonations.reduce((sum, d) => sum + d.amountPaise, 0);
  const upcomingSevas = todayActiveBookings.slice(0, 5);

  const metrics = useLiveQuery(async () => {
    let totalSalesPaise = 0;
    let totalBillsCount = 0;
    const dailySales = Array.from({ length: days }, (_, index) => {
      const day = new Date(start);
      day.setUTCDate(day.getUTCDate() + index);
      return { date: day.toISOString().slice(0, 10), amount: 0 };
    });
    if (days === 1) {
      dailySales.length = 0;
      for (let hour = 0; hour < 24; hour++) dailySales.push({ date: String(hour).padStart(2, '0'), amount: 0 });
    }
    const byDate = new Map(dailySales.map((day) => [day.date, day]));
    let cashCollectedPaise = 0;
    let upiCollectedPaise = 0;
    let cardCollectedPaise = 0;
    let otherCollectedPaise = 0;
    let pendingPaymentsPaise = 0;
    let totalItemsCount = 0;

    const productSalesMap = new Map<string, { name: string; quantity: number; revenuePaise: number }>();

    let refunds = 0;
    await eachPosting(start, end, inv => {
      if (inv.status === 'return') refunds -= inv.grandTotalPaise;
      if (inv.status === 'cancelled') return;
      totalSalesPaise += inv.grandTotalPaise;
      if (inv.status !== 'return') totalBillsCount++;
      const day = byDate.get(days === 1 ? inv.time?.slice(0, 2) : inv.date);
      if (day) day.amount += inv.grandTotalPaise;
      if (inv.status !== 'return') pendingPaymentsPaise += inv.balanceDuePaise;
      inv.payments.forEach((p) => {
        if (p.method === 'cash') cashCollectedPaise += p.amountPaise;
        else if (p.method === 'upi') upiCollectedPaise += p.amountPaise;
        else if (p.method === 'card') cardCollectedPaise += p.amountPaise;
        else if (p.method !== 'credit') otherCollectedPaise += p.amountPaise;
      });
      inv.items.forEach((it) => {
        totalItemsCount += it.quantity;
        const key = it.productId ? String(it.productId) : it.name;
        const exist = productSalesMap.get(key) || { name: it.name, quantity: 0, revenuePaise: 0 };
        exist.quantity += it.quantity;
        exist.revenuePaise += it.lineTotalPaise;
        productSalesMap.set(key, exist);
      });
    });

    const avgBillValuePaise = totalBillsCount ? Math.round(totalSalesPaise / totalBillsCount) : 0;
    const topProducts = Array.from(productSalesMap.values()).filter(row => row.quantity > 1e-9)
      .sort((a, b) => b.revenuePaise - a.revenuePaise)
      .slice(0, 5);

    const collections = await periodCollections(start, end);
    pendingPaymentsPaise -= collections.settled;
    cashCollectedPaise += collections.payments.cash;
    upiCollectedPaise += collections.payments.upi;
    cardCollectedPaise += collections.payments.card;
    otherCollectedPaise += collections.payments.bank_transfer + collections.payments.other;
    const collectedTotal = cashCollectedPaise + upiCollectedPaise + cardCollectedPaise + otherCollectedPaise;

    return {
      maxDailySales: Math.max(1, ...dailySales.map((day) => day.amount)),
      dailySales,
      refunds, totalSalesPaise,
      totalBillsCount,
      avgBillValuePaise,
      cashCollectedPaise,
      upiCollectedPaise,
      cardCollectedPaise,
      otherCollectedPaise,
      pendingPaymentsPaise,
      totalItemsCount,
      topProducts,
      collectedTotal,
    };
  }, [start, end, days]);

  if (!metrics) return <div className="pb-page text-sm text-content-muted" role="status">{tLang('common.loading')}</div>;

  const pct = (part: number) =>
    metrics.collectedTotal > 0 ? Math.min(100, Math.max(0, Math.round((part / metrics.collectedTotal) * 100))) : 0;

  const periodLabels: Array<{ id: 'today' | 'yesterday' | '7days' | '30days'; label: string }> = [
    { id: 'today', label: tLang('common.today') },
    { id: 'yesterday', label: tLang('common.yesterday') },
    { id: '7days', label: tLang('invoices.last_7_days') },
    { id: '30days', label: tLang('invoices.last_30_days') },
  ];

  const handleNavigate = (view: string) => {
    playUiTick(soundEnabled);
    onSelectView?.(view);
  };

  return (
    <div className="pb-page">
      {/* Executive Header */}
      <div className="overview-heading flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h2 className="workspace-title text-3xl sm:text-4xl font-semibold text-content tracking-tight">
            {settings.business.name || tLang('nav.overview')}
          </h2>
          <p className="text-xs text-content-muted mt-0.5">
            {new Date().toLocaleDateString(locale === 'en' ? 'en-IN' : locale, { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 rounded-xl bg-surface-subtle border border-border">
            {periodLabels.map((item) => (
              <button
                key={item.id}
                aria-pressed={filter === item.id}
                type="button"
                onClick={() => {
                  playUiTick(soundEnabled);
                  setFilter(item.id);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  filter === item.id
                    ? 'bg-surface-raised text-content shadow-sm border border-border'
                    : 'text-content-muted hover:text-content border border-transparent'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <Button
            size="sm"
            onClick={() => {
              playUiTick(soundEnabled);
              onGoToBilling();
            }}
            className="gap-1.5 h-9"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>{tLang('nav.new_bill')}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {queue && onSelectView && <section className="operations-strip" aria-label={tLang(queue.title)}>
        <div>
          <span className="pb-label">{tLang(queue.title)}</span>
          <strong>{queue.labels.length.toLocaleString(locale)}</strong>
        </div>
        <div className="flex flex-wrap gap-2">
          {queue.labels.slice(0, 5).map((label, index) => <span className="operations-entry" key={index}>{label}</span>)}
        </div>
        <Button variant="outline" size="sm" onClick={() => handleNavigate(queue.view)}>
          {tLang(queue.action)}<ArrowRight className="h-4 w-4" />
        </Button>
      </section>}

      {/* Temple Pack Live Summary */}
      {isTemple && (
        <div className="pb-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-content">{tLang('temple.today_summary')}</h3>
              <p className="text-xs text-content-muted">{tLang('ui.sevas_donations_and_daily_sankalpa_schedule')}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => handleNavigate('temple_booking')}>
                <CalendarCheck className="w-3.5 h-3.5" />
                <span>{tLang('temple.book_seva')}</span>
              </Button>
              <Button size="sm" variant="outline" onClick={() => handleNavigate('temple_donations')}>
                <Heart className="w-3.5 h-3.5" />
                <span>{tLang('temple.record_donation')}</span>
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="pb-inset p-3.5">
              <span className="pb-label">{tLang('ui.seva_collections')}</span>
              <div className="mt-1 text-xl font-bold font-mono text-content tabular-nums">
                {formatCurrency(todaySevaTotalPaise)}
              </div>
              <span className="text-[11px] text-content-muted">{todayActiveBookings.length} {tLang('ui.bookings')}</span>
            </div>
            <div className="pb-inset p-3.5">
              <span className="pb-label">{tLang('ui.80g_general_donations')}</span>
              <div className="mt-1 text-xl font-bold font-mono text-content tabular-nums">
                {formatCurrency(todayDonationsTotalPaise)}
              </div>
              <span className="text-[11px] text-content-muted">{templeDonations.length} {tLang('ui.receipts')}</span>
            </div>
            <div className="pb-inset p-3.5">
              <span className="pb-label">{tLang('ui.combined_inflow')}</span>
              <div className="mt-1 text-xl font-bold font-mono text-accent tabular-nums">
                {formatCurrency(todaySevaTotalPaise + todayDonationsTotalPaise)}
              </div>
              <span className="text-[11px] text-content-muted">{tLang('ui.today_s_total')}</span>
            </div>
          </div>

          {upcomingSevas.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="pb-label">{tLang('temple.upcoming_sevas')}</span>
                <button
                  type="button"
                  onClick={() => handleNavigate('temple_priest_list')}
                  className="text-xs text-accent font-semibold hover:underline flex items-center gap-1"
                >
                  <ScrollText className="w-3.5 h-3.5" />
                  <span>{tLang('temple.daily_list')}</span>
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {upcomingSevas.map((b) => (
                  <div key={b.id} className="pb-inset p-3 flex items-center justify-between text-xs">
                    <div className="min-w-0 pr-2">
                      <div className="font-semibold text-content truncate">
                        #{b.tokenNo} {b.sevaName}
                      </div>
                      <div className="text-[11px] text-content-muted truncate">
                        {b.devoteeName} • {b.slot}
                      </div>
                    </div>
                    <Badge variant="success" size="xs">
                      {formatCurrency(b.amountPaise)}
                    </Badge>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Executive 4-Card KPI Bento Grid */}
      <div className="ledger-summary grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
        <div className="pb-kpi gap-3">
          <div className="flex items-center justify-between">
            <span className="pb-label">{tLang('ui.total_revenue')}</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl font-bold text-content tabular-nums tracking-tight">
              {formatCurrency(metrics.totalSalesPaise)}
              {metrics.refunds > 0 && <div className="text-xs font-normal">{tLang('reports.gross_sales')} {formatCurrency(metrics.totalSalesPaise + metrics.refunds)} · {tLang('ui.partial_return_credit_note')} {formatCurrency(-metrics.refunds)}</div>}
            </div>
            <p className="text-[11px] text-content-muted mt-1">
              {metrics.totalItemsCount} {tLang('ui.units_sold_across')} {metrics.totalBillsCount} {tLang('ui.bills')}
            </p>
          </div>
        </div>

        <div className="pb-kpi gap-3">
          <div className="flex items-center justify-between">
            <span className="pb-label">{tLang('ui.invoices_issued')}</span>
            <div className="w-8 h-8 rounded-lg bg-accent/10 text-accent flex items-center justify-center">
              <Receipt className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl font-bold text-content tabular-nums tracking-tight">
              {metrics.totalBillsCount}
            </div>
            <p className="text-[11px] text-content-muted mt-1">
              {tLang('ui.avg_bill')} <span className="font-semibold text-content tabular-nums">{formatCurrency(metrics.avgBillValuePaise)}</span>
            </p>
          </div>
        </div>

        <div className="pb-kpi gap-3">
          <div className="flex items-center justify-between">
            <span className="pb-label">{tLang('ui.collected')}</span>
            <div className="w-8 h-8 rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl font-bold text-content tabular-nums tracking-tight">
              {formatCurrency(metrics.collectedTotal)}
            </div>
            <p className="text-[11px] text-content-muted mt-1">{tLang('pay.cash')}{pct(metrics.cashCollectedPaise)}{tLang('ui.upi')} {pct(metrics.upiCollectedPaise)}%
            </p>
          </div>
        </div>

        <div className="pb-kpi gap-3">
          <div className="flex items-center justify-between">
            <span className="pb-label">{tLang('ui.pending_udhar')}</span>
            <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl font-bold text-content tabular-nums tracking-tight">
              {formatCurrency(metrics.pendingPaymentsPaise)}
            </div>
            <p className="text-[11px] text-content-muted mt-1">
              {productsCount} {tLang('ui.skus')} {customersCount} {tLang('nav.customers')}</p>
          </div>
        </div>
      </div>

      {(days > 1 || metrics.totalBillsCount > 0) && (
        <section className="pb-card space-y-4 p-5">
          <h3 className="pb-section-title">{tLang('reports.net_revenue')}</h3>
          <div className="flex h-24 items-end gap-1 border-b border-border" role="list">
            {metrics.dailySales.map((day) => {
              const date = days === 1 ? day.date + ':00' : new Date(day.date).toLocaleDateString(locale, { timeZone: 'UTC', day: 'numeric', month: 'short' });
              const label = `${date}: ${formatCurrency(day.amount)}`;
              return (
                <div key={day.date} role="listitem" aria-label={label} title={label}
                  className="min-w-0 flex-1 bg-accent" style={{ height: `${day.amount / metrics.maxDailySales * 100}%`, minHeight: 1 }} />
              );
            })}
          </div>
          <div className="flex justify-between text-xs tabular-nums text-content-muted">
            {days === 1 ? ['00:00', '06:00', '12:00', '18:00', '23:00'].map(hour => <time key={hour}>{hour}</time>) : [start, end].map((date) => <time key={date} dateTime={date}>{new Date(date).toLocaleDateString(locale, { timeZone: 'UTC', day: 'numeric', month: 'short' })}</time>)}
          </div>
        </section>
      )}

      {/* Payment Mix Stacked Bar */}
      <div className="pb-card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="pb-section-title">{tLang('reports.payment_breakdown')}</h3>
            <p className="text-[11px] text-content-muted">{tLang('ui.distribution_of_settled_collections')}</p>
          </div>
          <span className="text-xs font-bold text-content tabular-nums">
            {formatCurrency(metrics.collectedTotal)}
          </span>
        </div>

        <div className="h-3 w-full rounded-full bg-surface-subtle overflow-hidden flex border border-border">
          {metrics.cashCollectedPaise > 0 && (
            <div
              className="h-full bg-emerald-600 dark:bg-emerald-500 transition-all"
              style={{ width: `${pct(metrics.cashCollectedPaise)}%` }}
              title={`Cash: ${formatCurrency(metrics.cashCollectedPaise)}`}
            />
          )}
          {metrics.upiCollectedPaise > 0 && (
            <div
              className="h-full bg-sky-600 dark:bg-sky-400 transition-all"
              style={{ width: `${pct(metrics.upiCollectedPaise)}%` }}
              title={`UPI: ${formatCurrency(metrics.upiCollectedPaise)}`}
            />
          )}
          {metrics.cardCollectedPaise > 0 && (
            <div
              className="h-full bg-amber-500 transition-all"
              style={{ width: `${pct(metrics.cardCollectedPaise)}%` }}
              title={`Card: ${formatCurrency(metrics.cardCollectedPaise)}`}
            />
          )}
          {metrics.otherCollectedPaise > 0 && (
            <div
              className="h-full bg-neutral-400 transition-all"
              style={{ width: `${pct(metrics.otherCollectedPaise)}%` }}
              title={`Other: ${formatCurrency(metrics.otherCollectedPaise)}`}
            />
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div className="flex items-center gap-2 text-xs">
            <Banknote className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div>
              <div className="text-content-muted text-[11px]">{tLang('ui.cash')}{pct(metrics.cashCollectedPaise)}%)</div>
              <div className="font-bold text-content tabular-nums">{formatCurrency(metrics.cashCollectedPaise)}</div>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <QrCode className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
            <div>
              <div className="text-content-muted text-[11px]">{tLang('ui.upi_1')}{pct(metrics.upiCollectedPaise)}%)</div>
              <div className="font-bold text-content tabular-nums">{formatCurrency(metrics.upiCollectedPaise)}</div>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <CreditCard className="w-4 h-4 text-amber-500 shrink-0" />
            <div>
              <div className="text-content-muted text-[11px]">{tLang('ui.card')}{pct(metrics.cardCollectedPaise)}%)</div>
              <div className="font-bold text-content tabular-nums">{formatCurrency(metrics.cardCollectedPaise)}</div>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <CheckCircle2 className="w-4 h-4 text-content-muted shrink-0" />
            <div>
              <div className="text-content-muted text-[11px]">{tLang('ui.other_1')}{pct(metrics.otherCollectedPaise)}%)</div>
              <div className="font-bold text-content tabular-nums">{formatCurrency(metrics.otherCollectedPaise)}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Actions Grid */}
      {onSelectView && (
        <div className="flex flex-wrap gap-x-5 gap-y-1 border-y border-border py-2">
          {[
            { id: 'products', label: tLang('nav.products'), icon: Package },
            { id: 'customers', label: tLang('nav.customers'), icon: Users },
            { id: 'suppliers', label: tLang('nav.suppliers'), icon: Truck },
            { id: 'reports', label: tLang('nav.reports'), icon: BarChart3 },
            ...(isRestaurant
              ? [{ id: 'restaurant_floor', label: tLang('nav.restaurant_floor'), icon: UtensilsCrossed }]
              : []),
            ...(isSalon
              ? [{ id: 'salon_appointments', label: tLang('nav.salon_appointments'), icon: Scissors }]
              : []),
          ].filter(action => !['products', 'customers', 'reports'].includes(action.id) ||
            isModuleEnabled(action.id as Parameters<typeof isModuleEnabled>[0])).map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.id}
                type="button"
                onClick={() => handleNavigate(action.id)}
                className="flex items-center gap-2 py-2 text-left text-content hover:text-accent group"
              >
                <div className="flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4 text-content-muted group-hover:text-accent transition-colors" />
                </div>
                <span className="text-xs font-semibold text-content truncate">{action.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Split Analytics Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Top Selling Products */}
        <div className="lg:col-span-5 pb-card p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <h3 className="pb-section-title">{tLang('ui.top_selling_items')}</h3>
            <span className="pb-label">{tLang('ui.by_revenue')}</span>
          </div>

          {metrics.topProducts.length === 0 ? (
            <div className="py-10 text-center text-xs text-content-muted">
              {tLang('ui.no_sales_recorded_in_this_period')}
            </div>
          ) : (
            <div className="space-y-3.5">
              {metrics.topProducts.map((p, idx) => {
                const maxRev = metrics.topProducts[0]?.revenuePaise || 1;
                const widthPct = Math.max(6, Math.round((p.revenuePaise / maxRev) * 100));
                return (
                  <div key={p.name + idx} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-5 h-5 rounded-md bg-surface-subtle border border-border text-[10px] font-bold flex items-center justify-center text-content-muted shrink-0">
                          {idx + 1}
                        </span>
                        <span className="font-semibold text-content truncate">{p.name}</span>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="font-bold text-content tabular-nums">
                          {formatCurrency(p.revenuePaise)}
                        </span>
                        <span className="text-[10px] text-content-muted ml-1.5">
                          ({p.quantity})
                        </span>
                      </div>
                    </div>
                    <div className="h-1.5 rounded-full bg-surface-subtle overflow-hidden">
                      <div
                        className="h-full rounded-full bg-accent transition-all"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent Transactions */}
        <div className="lg:col-span-7 pb-card p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <h3 className="pb-section-title">{tLang('ui.recent_transactions')}</h3>
            {onSelectView && (
              <button
                type="button"
                onClick={() => handleNavigate('invoices')}
                className="text-xs font-semibold text-accent hover:underline flex items-center gap-1"
              >
                <span>{tLang('ui.view_all')}</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            )}
          </div>

          {recentInvoices.length === 0 ? (
            <div className="py-10 text-center text-xs text-content-muted">
              {tLang('ui.no_invoices_created_yet')}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border text-content-muted">
                    <th className="py-2 pr-3 font-semibold">{tLang('ui.invoice')}</th>
                    <th className="py-2 px-3 font-semibold">{tLang('invoices.customer')}</th>
                    <th className="py-2 px-3 font-semibold">{tLang('common.status')}</th>
                    <th className="py-2 pl-3 font-semibold text-right">{tLang('common.amount')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {recentInvoices.map((inv) => (
                    <tr
                      key={inv.id}
                      tabIndex={0}
                      onKeyDown={event => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          onViewInvoice(inv);
                        }
                      }}
                      onClick={() => {
                        playUiTick(soundEnabled);
                        onViewInvoice(inv);
                      }}
                      className="hover:bg-surface-subtle/70 cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 pr-3">
                        <div className="font-bold text-content">{inv.invoiceNumber}</div>
                        <div className="text-[10px] text-content-muted">{inv.date} • {inv.time}</div>
                      </td>
                      <td className="py-2.5 px-3 text-content truncate max-w-[160px]">
                        {inv.customerName || 'Walk-in'}
                      </td>
                      <td className="py-2.5 px-3">
                        {inv.status === 'cancelled' ? (
                          <Badge variant="danger" size="xs">{tLang('invoices.cancelled')}</Badge>
                        ) : inv.paymentStatus === 'paid' ? (
                          <Badge variant="success" size="xs">{tLang('invoices.paid')}</Badge>
                        ) : inv.paymentStatus === 'partially_paid' ? (
                          <Badge variant="warning" size="xs">{tLang('ui.partial')}</Badge>
                        ) : (
                          <Badge variant="danger" size="xs">{tLang('invoices.unpaid')}</Badge>
                        )}
                      </td>
                      <td className="py-2.5 pl-3 text-right">
                        <div className="font-bold text-content tabular-nums">
                          {formatCurrency(inv.grandTotalPaise)}
                        </div>
                        <div className="text-[10px] text-content-muted uppercase">
                          {inv.payments.map((p) => p.method).join(', ') || 'due'}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
