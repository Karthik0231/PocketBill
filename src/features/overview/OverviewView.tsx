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
  Calendar,
  Sparkles,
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
} from 'lucide-react';
import { useDomain } from '@/context/DomainContext';
import { useTranslation } from '@/lib/i18n/i18n-context';

interface OverviewViewProps {
  onGoToBilling: () => void;
  onViewInvoice: (invoice: Invoice) => void;
  onSelectView?: (view: string) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({ onGoToBilling, onViewInvoice, onSelectView }) => {
  const [filter, setFilter] = useState<'today' | 'yesterday' | '7days' | '30days'>('today');
  const { activePack } = useDomain();
  const { t: tLang } = useTranslation();
  const isTemple = activePack.id === 'temple-trust';
  const isRestaurant = activePack.id === 'restaurant-qsr';
  const isSalon = activePack.id === 'salon-spa';

  const invoices = useLiveQuery(async () => {
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];
    if (filter === 'today') {
      return db.invoices.where('date').equals(todayStr).toArray();
    } else if (filter === 'yesterday') {
      const y = new Date();
      y.setDate(y.getDate() - 1);
      return db.invoices.where('date').equals(y.toISOString().split('T')[0]).toArray();
    }
    const days = filter === '7days' ? 7 : 30;
    const start = new Date();
    start.setDate(start.getDate() - days);
    return db.invoices.where('date').between(start.toISOString().split('T')[0], todayStr, true, true).toArray();
  }, [filter]) || [];

  const recentInvoices = useLiveQuery(() => db.invoices.orderBy('id').reverse().limit(5).toArray(), []) || [];
  const productsCount = useLiveQuery(() => db.products.count(), []) || 0;

  // Date filtering logic
  const now = new Date();
  const todayStr = now.toISOString().split('T')[0];

  const templeBookings = useLiveQuery(async () => {
    if (!isTemple) return [];
    return db.sevaBookings.where('date').equals(todayStr).toArray();
  }, [isTemple, todayStr]) || [];

  const templeDonations = useLiveQuery(async () => {
    if (!isTemple) return [];
    return db.donations.where('date').equals(todayStr).toArray();
  }, [isTemple, todayStr]) || [];

  const todayActiveBookings = templeBookings.filter((b) => b.status === 'booked');
  const todaySevaTotalPaise = todayActiveBookings.reduce((sum, b) => sum + b.amountPaise, 0);
  const todayDonationsTotalPaise = templeDonations.reduce((sum, d) => sum + d.amountPaise, 0);
  const upcomingSevas = todayActiveBookings.slice(0, 5);

  const yest = new Date();
  yest.setDate(yest.getDate() - 1);
  const yestStr = yest.toISOString().split('T')[0];

  const d7 = new Date();
  d7.setDate(d7.getDate() - 7);
  const d7Str = d7.toISOString().split('T')[0];

  const d30 = new Date();
  d30.setDate(d30.getDate() - 30);
  const d30Str = d30.toISOString().split('T')[0];

  const targetDateStr =
    filter === 'today'
      ? todayStr
      : filter === 'yesterday'
        ? yestStr
        : filter === '7days'
          ? d7Str
          : d30Str;

  const validInvoices = invoices.filter((inv) => {
    if (inv.status === 'cancelled') return false;
    if (filter === 'today') return inv.date === todayStr;
    if (filter === 'yesterday') return inv.date === yestStr;
    return inv.date >= targetDateStr;
  });

  // Calculate actual statistics from stored records
  const totalSalesPaise = validInvoices.reduce((acc, inv) => acc + inv.grandTotalPaise, 0);
  const totalBillsCount = validInvoices.length;
  const avgBillValuePaise = totalBillsCount > 0 ? Math.round(totalSalesPaise / totalBillsCount) : 0;

  let cashCollectedPaise = 0;
  let upiCollectedPaise = 0;
  let cardCollectedPaise = 0;
  let otherCollectedPaise = 0;
  let pendingPaymentsPaise = 0;
  let totalItemsCount = 0;

  const productSalesMap = new Map<string, { name: string; quantity: number; revenuePaise: number }>();

  validInvoices.forEach((inv) => {
    pendingPaymentsPaise += inv.balanceDuePaise;

    inv.payments.forEach((p) => {
      if (p.method === 'cash') cashCollectedPaise += p.amountPaise;
      else if (p.method === 'upi') upiCollectedPaise += p.amountPaise;
      else if (p.method === 'card') cardCollectedPaise += p.amountPaise;
      else otherCollectedPaise += p.amountPaise;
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

  const topProducts = Array.from(productSalesMap.values())
    .sort((a, b) => b.revenuePaise - a.revenuePaise)
    .slice(0, 5);

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-20 sm:pb-8">
      {/* Date Filter & CTA Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white dark:bg-neutral-900 p-3 sm:p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 shadow-xs">
        <div className="flex items-center gap-1.5 overflow-x-auto text-xs no-scrollbar">
          <Calendar className="w-4 h-4 text-neutral-400 mr-1" />
          {[
            { id: 'today', label: tLang('common.today') },
            { id: 'yesterday', label: tLang('common.yesterday') },
            { id: '7days', label: tLang('invoices.last_7_days') },
            { id: '30days', label: tLang('invoices.last_30_days') },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id as any)}
              className={`px-3 py-1.5 rounded-lg font-medium transition-all shrink-0 ${filter === tab.id
                ? 'bg-[#162d24] text-white shadow-xs font-semibold'
                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200'
                }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <Button
          variant="primary"
          size="sm"
          onClick={onGoToBilling}
          className="flex items-center gap-1.5 shadow-sm"
        >
          <ShoppingBag className="w-4 h-4" />
          <span>{tLang('nav.new_bill')}</span>
          <ArrowRight className="w-3.5 h-3.5 ml-0.5" />
        </Button>
      </div>

      {/* Temple Pack Today Highlights */}
      {isTemple && (
        <div className="bg-white dark:bg-neutral-900 rounded-xl border border-neutral-200 dark:border-neutral-800 p-4 sm:p-5 space-y-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-100 dark:border-neutral-800 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <CalendarCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <h2 className="font-bold text-sm sm:text-base text-neutral-900 dark:text-white">
                  Temple Seva & Donation Operations (Today)
                </h2>
              </div>
              <p className="text-xs text-neutral-500 mt-0.5">
                Real-time seva bookings, daily tokens, and hundi/trust donations
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="primary"
                size="sm"
                onClick={() => onSelectView?.('temple_booking')}
                className="flex items-center gap-1.5"
              >
                <CalendarCheck className="w-3.5 h-3.5" />
                <span>{tLang('temple.book_seva')}</span>
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onSelectView?.('temple_donations')}
                className="flex items-center gap-1.5"
              >
                <Heart className="w-3.5 h-3.5 text-rose-500" />
                <span>{tLang('temple.record_donation')}</span>
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/60 dark:border-emerald-800/40">
              <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 block">
                {tLang('temple.today_bookings')}
              </span>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-xl font-bold font-mono text-emerald-950 dark:text-emerald-100">
                  {formatCurrency(todaySevaTotalPaise)}
                </span>
                <span className="text-xs text-emerald-700 dark:text-emerald-400">
                  ({todayActiveBookings.length} {tLang('temple.sevas')})
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-800/40">
              <span className="text-xs font-semibold text-amber-800 dark:text-amber-300 block">
                Today&apos;s Donations (80G & General)
              </span>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-xl font-bold font-mono text-amber-950 dark:text-amber-100">
                  {formatCurrency(todayDonationsTotalPaise)}
                </span>
                <span className="text-xs text-amber-700 dark:text-amber-400">
                  ({templeDonations.length} receipts)
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200 dark:border-neutral-700">
              <span className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 block">
                Combined Temple Inflow
              </span>
              <div className="mt-1">
                <span className="text-xl font-bold font-mono text-neutral-900 dark:text-white">
                  {formatCurrency(todaySevaTotalPaise + todayDonationsTotalPaise)}
                </span>
              </div>
            </div>
          </div>

          {upcomingSevas.length > 0 && (
            <div className="pt-2">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-neutral-700 dark:text-neutral-300 uppercase tracking-wide">
                  {tLang('temple.upcoming_sevas')}
                </span>
                <button
                  onClick={() => onSelectView?.('temple_priests_list')}
                  className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold hover:underline flex items-center gap-1"
                >
                  <ScrollText className="w-3 h-3" />
                  <span>{tLang('temple.daily_list')}</span>
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {upcomingSevas.map((b) => (
                  <div
                    key={b.id}
                    className="p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 flex items-center justify-between text-xs"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="font-semibold text-neutral-900 dark:text-neutral-100 truncate">
                        #{b.tokenNo} - {b.sevaName}
                      </div>
                      <div className="text-[11px] text-neutral-500 truncate">
                        {b.devoteeName} ({b.slot})
                      </div>
                    </div>
                    <Badge variant="neutral" size="sm" className="shrink-0 font-mono">
                      {formatCurrency(b.amountPaise)}
                    </Badge>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* New Business Welcome & Launchpad (if 0 bills recorded) */}
      {recentInvoices.length === 0 && (
        <div className="p-4 sm:p-5 rounded-xl bg-gradient-to-r from-brand-50 to-emerald-50 dark:from-brand-950/40 dark:to-neutral-900 border border-brand-200 dark:border-brand-800 space-y-3">
          <div className="flex items-center gap-2 text-brand-900 dark:text-brand-300 font-bold text-sm">
            <Sparkles className="w-4 h-4 text-brand-600" />
            <span>Welcome to PocketBill! Ready to create your first bill?</span>
          </div>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed max-w-2xl">
            PocketBill is 100% offline-first. Your data lives securely in your local browser storage.
            Follow these 3 quick steps to get your store billing in under 1 minute:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 text-xs">
            <div className="p-3 bg-white dark:bg-neutral-900 rounded-lg border border-neutral-200 dark:border-neutral-800">
              <span className="font-bold text-brand-800 dark:text-brand-300 block mb-1">1. Check Products</span>
              <span className="text-neutral-500">You currently have {productsCount} products in catalogue. Add your store items in Products & Stock.</span>
            </div>
            <div className="p-3 bg-white dark:bg-neutral-900 rounded-lg border border-neutral-200 dark:border-neutral-800">
              <span className="font-bold text-brand-800 dark:text-brand-300 block mb-1">2. Start New Bill</span>
              <span className="text-neutral-500">Tap product cards on the left or scan barcodes to build your cart instantly.</span>
            </div>
            <div className="p-3 bg-white dark:bg-neutral-900 rounded-lg border border-neutral-200 dark:border-neutral-800">
              <span className="font-bold text-brand-800 dark:text-brand-300 block mb-1">3. Collect & Print</span>
              <span className="text-neutral-500">Choose Cash, UPI or Credit (Udhar) and print a clean 58mm/80mm thermal receipt.</span>
            </div>
          </div>
        </div>
      )}

      {/* Primary KPI Metrics Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Total Sales */}
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-neutral-500 mb-1">
            <span className="text-xs font-medium">{tLang('reports.net_revenue')}</span>
            <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="text-xl sm:text-2xl font-bold text-[#162d24] dark:text-emerald-400 tabular-nums">
            {formatCurrency(totalSalesPaise)}
          </div>
          <span className="text-[11px] text-neutral-400 mt-0.5 block">
            {totalBillsCount} {totalBillsCount === 1 ? 'bill generated' : 'bills generated'}
          </span>
        </div>

        {/* Avg Bill Value */}
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-neutral-500 mb-1">
            <span className="text-xs font-medium">Avg Bill Value</span>
            <Receipt className="w-4 h-4 text-brand-600 dark:text-brand-400" />
          </div>
          <div className="text-xl sm:text-2xl font-bold text-neutral-900 dark:text-neutral-100 tabular-nums">
            {formatCurrency(avgBillValuePaise)}
          </div>
          <span className="text-[11px] text-neutral-400 mt-0.5 block">
            {totalItemsCount} total items sold
          </span>
        </div>

        {/* Cash Collected */}
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-neutral-500 mb-1">
            <span className="text-xs font-medium">{tLang('reports.cash_collected')}</span>
            <Banknote className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-xl sm:text-2xl font-bold text-neutral-900 dark:text-neutral-100 tabular-nums">
            {formatCurrency(cashCollectedPaise)}
          </div>
          <span className="text-[11px] text-neutral-400 mt-0.5 block">Physical cash collected</span>
        </div>

        {/* Digital Collected (UPI + Card) */}
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-neutral-500 mb-1">
            <span className="text-xs font-medium">{tLang('pay.upi')} &amp; {tLang('pay.card')}</span>
            <QrCode className="w-4 h-4 text-sky-500" />
          </div>
          <div className="text-xl sm:text-2xl font-bold text-neutral-900 dark:text-neutral-100 tabular-nums">
            {formatCurrency(upiCollectedPaise + cardCollectedPaise)}
          </div>
          <span className="text-[11px] text-neutral-400 mt-0.5 block">
            UPI: {formatCurrency(upiCollectedPaise)} • Card: {formatCurrency(cardCollectedPaise)}
          </span>
        </div>
      </div>

      {/* Secondary Metrics / Pending Balance Alert */}
      {pendingPaymentsPaise > 0 && (
        <div className="p-3.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span className="text-xs font-semibold text-amber-900 dark:text-amber-200">
              {tLang('reports.credit_issued')}:
            </span>
          </div>
          <span className="text-sm font-bold text-rose-600 dark:text-rose-400 tabular-nums">
            {formatCurrency(pendingPaymentsPaise)}
          </span>
        </div>
      )}

      {/* Split Grids: Top Products & Recent Invoices */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Top Selling Products (5 cols) */}
        <div className="lg:col-span-5 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-neutral-100 dark:border-neutral-800 mb-3">
            <span className="font-semibold text-xs sm:text-sm text-neutral-900 dark:text-neutral-100 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-gold-400" />
              Top Selling Items
            </span>
            <span className="text-[11px] text-neutral-400">By Revenue</span>
          </div>

          {topProducts.length === 0 ? (
            <div className="p-8 text-center text-xs text-neutral-400">
              {tLang('common.no_records')}
            </div>
          ) : (
            <div className="space-y-2.5">
              {topProducts.map((p, idx) => (
                <div key={idx} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 max-w-[200px]">
                    <span className="w-5 h-5 rounded-full bg-neutral-100 dark:bg-neutral-800 text-[10px] font-bold flex items-center justify-center text-neutral-500">
                      {idx + 1}
                    </span>
                    <span className="truncate font-medium text-neutral-800 dark:text-neutral-200">
                      {p.name}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="font-bold text-neutral-900 dark:text-neutral-100 tabular-nums">
                      {formatCurrency(p.revenuePaise)}
                    </span>
                    <span className="text-[10px] text-neutral-400 block">{p.quantity} units</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Invoices (7 cols) */}
        <div className="lg:col-span-7 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-neutral-100 dark:border-neutral-800 mb-3">
            <span className="font-semibold text-xs sm:text-sm text-neutral-900 dark:text-neutral-100">
              Recent Transactions
            </span>
            <span className="text-[11px] text-neutral-400">Last 5 Invoices</span>
          </div>

          {recentInvoices.length === 0 ? (
            <div className="p-8 text-center text-xs text-neutral-400">
              No bills recorded yet
            </div>
          ) : (
            <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {recentInvoices.map((inv) => (
                <div
                  key={inv.id}
                  onClick={() => onViewInvoice(inv)}
                  className="py-2.5 flex items-center justify-between text-xs hover:bg-neutral-50/60 dark:hover:bg-neutral-850 cursor-pointer rounded px-1 transition-colors"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-neutral-900 dark:text-neutral-100">
                        {inv.invoiceNumber}
                      </span>
                      {inv.paymentStatus === 'paid' ? (
                        <Badge variant="success" size="xs">Paid</Badge>
                      ) : inv.paymentStatus === 'partially_paid' ? (
                        <Badge variant="warning" size="xs">Partial</Badge>
                      ) : (
                        <Badge variant="danger" size="xs">Unpaid</Badge>
                      )}
                    </div>
                    <span className="text-[11px] text-neutral-500">
                      {inv.customerName || 'Walk-in'} • {inv.time}
                    </span>
                  </div>

                  <div className="text-right">
                    <span className="font-bold text-neutral-900 dark:text-neutral-100 tabular-nums">
                      {formatCurrency(inv.grandTotalPaise)}
                    </span>
                    <span className="text-[10px] text-neutral-400 block">
                      {inv.payments.map((p) => p.method).join(', ')}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Quick Actions Strip */}
      {onSelectView && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Button variant="outline" size="sm" onClick={() => onSelectView('suppliers')} className="gap-1.5">
            <Truck className="w-4 h-4 text-brand-600" />
            <span>{tLang('nav.suppliers')}</span>
          </Button>
          {isRestaurant && (
            <Button variant="outline" size="sm" onClick={() => onSelectView('restaurant_floor')} className="gap-1.5">
              <UtensilsCrossed className="w-4 h-4 text-brand-600" />
              <span>{tLang('nav.restaurant_floor')}</span>
            </Button>
          )}
          {isSalon && (
            <Button variant="outline" size="sm" onClick={() => onSelectView('salon_appointments')} className="gap-1.5">
              <Scissors className="w-4 h-4 text-brand-600" />
              <span>{tLang('nav.salon_appointments')}</span>
            </Button>
          )}
        </div>
      )}
    </div>
  );
};
