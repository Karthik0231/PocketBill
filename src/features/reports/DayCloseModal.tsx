import React, { useState, useEffect } from 'react';
import { db } from '@/lib/database/db';
import { CashDenomination, CashMovement } from '@/types/models';
import { formatCurrency, toPaise, toRupees } from '@/lib/calculations/money';
import { useSettings } from '@/context/SettingsContext';
import { useToast } from '@/context/ToastContext';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import {
  Banknote,
  Coins,
  Calculator,
  Share2,
  CheckCircle,
  AlertTriangle,
  PlusCircle,
  MinusCircle,
  Clock,
} from 'lucide-react';

interface DayCloseModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DayCloseModal: React.FC<DayCloseModalProps> = ({ isOpen, onClose }) => {
  const { settings } = useSettings();
  const { showToast } = useToast();
  const { t: tLang } = useTranslation();

  const todayStr = new Date().toISOString().split('T')[0];

  // Denominations
  const [denoms, setDenoms] = useState<CashDenomination>({
    c500: 0,
    c200: 0,
    c100: 0,
    c50: 0,
    c20: 0,
    c10: 0,
    c5: 0,
    c2: 0,
    c1: 0,
    coins: 0,
  });

  const [openingCashRupees, setOpeningCashRupees] = useState<number>(0);
  const [cashSalesPaise, setCashSalesPaise] = useState<number>(0);
  const [upiSalesPaise, setUpiSalesPaise] = useState<number>(0);
  const [cardSalesPaise, setCardSalesPaise] = useState<number>(0);
  const [totalSalesPaise, setTotalSalesPaise] = useState<number>(0);
  const [invoicesCount, setInvoicesCount] = useState<number>(0);
  const [cashInPaise, setCashInPaise] = useState<number>(0);
  const [cashOutPaise, setCashOutPaise] = useState<number>(0);

  // Petty Cash Entry State
  const [showPettyForm, setShowPettyForm] = useState(false);
  const [pettyType, setPettyType] = useState<'in' | 'out'>('out');
  const [pettyAmountRupees, setPettyAmountRupees] = useState<number>(0);
  const [pettyReason, setPettyReason] = useState('');
  const [pettyMovements, setPettyMovements] = useState<CashMovement[]>([]);

  // Calculate physical total
  const countedCashRupees =
    denoms.c500 * 500 +
    denoms.c200 * 200 +
    denoms.c100 * 100 +
    denoms.c50 * 50 +
    denoms.c20 * 20 +
    denoms.c10 * 10 +
    denoms.c5 * 5 +
    denoms.c2 * 2 +
    denoms.c1 * 1 +
    denoms.coins;

  const countedCashPaise = toPaise(countedCashRupees);

  // Expected Cash = Opening + Cash Sales + Cash In - Cash Out
  const openingCashPaise = toPaise(openingCashRupees);
  const expectedCashPaise = openingCashPaise + cashSalesPaise + cashInPaise - cashOutPaise;
  const differencePaise = countedCashPaise - expectedCashPaise;

  const loadDayData = async () => {
    try {
      // 1. Load today's invoices
      const todayInvoices = await db.invoices
        .where('date')
        .equals(todayStr)
        .toArray();

      const activeInvoices = todayInvoices.filter((inv) => inv.status !== 'cancelled');
      setInvoicesCount(activeInvoices.length);

      let grossCashTotal = 0;
      let upiTotal = 0;
      let cardTotal = 0;
      let grossTotal = 0;

      for (const inv of activeInvoices) {
        grossTotal += inv.grandTotalPaise;
        for (const payment of inv.payments) {
          if (payment.method === 'upi') upiTotal += payment.amountPaise;
          else if (payment.method === 'card') cardTotal += payment.amountPaise;
        }
      }

      // Gross cash received from all invoices generated today (cash drawer refunds tracked via cashMovements)
      for (const inv of todayInvoices) {
        for (const payment of inv.payments) {
          if (payment.method === 'cash') grossCashTotal += payment.amountPaise;
        }
      }

      setCashSalesPaise(grossCashTotal);
      setUpiSalesPaise(upiTotal);
      setCardSalesPaise(cardTotal);
      setTotalSalesPaise(grossTotal);

      // 2. Load today's cash movements
      const movements = await db.cashMovements
        .where('date')
        .equals(todayStr)
        .reverse()
        .sortBy('createdAt');

      setPettyMovements(movements);

      let cin = 0;
      let cout = 0;
      for (const m of movements) {
        if (m.type === 'in') cin += m.amountPaise;
        else if (m.type === 'out') cout += m.amountPaise;
      }
      setCashInPaise(cin);
      setCashOutPaise(cout);
    } catch (err) {
      console.error('Failed to load day data:', err);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadDayData();
    }
  }, [isOpen]);

  const handleUpdateDenom = (key: keyof CashDenomination, val: number) => {
    setDenoms((prev) => ({
      ...prev,
      [key]: Math.max(0, val || 0),
    }));
  };

  const handleAddPettyMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pettyAmountRupees <= 0 || !pettyReason.trim()) return;

    try {
      const movement: CashMovement = {
        type: pettyType,
        amountPaise: toPaise(pettyAmountRupees),
        reason: pettyReason.trim(),
        date: todayStr,
        createdAt: new Date().toISOString(),
      };

      await db.cashMovements.add(movement);
      showToast(`Recorded ${pettyType === 'in' ? 'cash in' : 'petty expense'}`, 'success');
      setPettyAmountRupees(0);
      setPettyReason('');
      setShowPettyForm(false);
      await loadDayData();
    } catch (err) {
      console.error('Failed to save petty cash:', err);
      showToast('Error recording petty cash', 'error');
    }
  };

  const handleShareDayReportWhatsApp = () => {
    const text = `*DAY-END CASH DRAWER REPORT (GALLA)*
*${settings.business.name.toUpperCase()}*
*Date:* ${todayStr}
━━━━━━━━━━━━━━━━━━
*Bills Finalized:* ${invoicesCount}
*Total Turnover:* ${formatCurrency(totalSalesPaise)}
• UPI Sales: ${formatCurrency(upiSalesPaise)}
• Card Sales: ${formatCurrency(cardSalesPaise)}
• Cash Sales: ${formatCurrency(cashSalesPaise)}
━━━━━━━━━━━━━━━━━━
*CASH RECONCILIATION:*
• Opening Cash: ${formatCurrency(openingCashPaise)}
• Cash Sales: +${formatCurrency(cashSalesPaise)}
• Cash In / Recoveries: +${formatCurrency(cashInPaise)}
• Cash Out / Expenses: -${formatCurrency(cashOutPaise)}
*EXPECTED CASH:* *${formatCurrency(expectedCashPaise)}*
━━━━━━━━━━━━━━━━━━
*PHYSICAL CASH COUNTED:* *${formatCurrency(countedCashPaise)}*
${
  differencePaise === 0
    ? '*Difference: EXACT MATCH (₹0)*'
    : differencePaise > 0
    ? `*Difference: SURPLUS (+${formatCurrency(differencePaise)})*`
    : `*Difference: SHORTAGE (${formatCurrency(differencePaise)})*`
}
━━━━━━━━━━━━━━━━━━
PocketBill POS Report`;

    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank');
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={tLang('reports.day_close')} size="xl">
      <div className="space-y-5">
        {/* Top Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="p-3 bg-neutral-50 dark:bg-neutral-900 rounded-xl border border-neutral-200 dark:border-neutral-800">
            <p className="text-[11px] text-neutral-500 font-medium">{tLang('nav.invoices')}</p>
            <p className="text-xl font-bold text-neutral-900 dark:text-neutral-100">{invoicesCount}</p>
          </div>
          <div className="p-3 bg-neutral-50 dark:bg-neutral-900 rounded-xl border border-neutral-200 dark:border-neutral-800">
            <p className="text-[11px] text-neutral-500 font-medium">{tLang('reports.net_revenue')}</p>
            <p className="text-xl font-bold text-brand-700 dark:text-brand-400">{formatCurrency(totalSalesPaise)}</p>
          </div>
          <div className="p-3 bg-neutral-50 dark:bg-neutral-900 rounded-xl border border-neutral-200 dark:border-neutral-800">
            <p className="text-[11px] text-neutral-500 font-medium">{tLang('reports.cash_collected')}</p>
            <p className="text-xl font-bold text-amber-700 dark:text-amber-400">{formatCurrency(cashSalesPaise)}</p>
          </div>
          <div className="p-3 bg-neutral-50 dark:bg-neutral-900 rounded-xl border border-neutral-200 dark:border-neutral-800">
            <p className="text-[11px] text-neutral-500 font-medium">{tLang('pay.upi')}</p>
            <p className="text-xl font-bold text-sky-700 dark:text-sky-400">{formatCurrency(upiSalesPaise)}</p>
          </div>
        </div>

        {/* Cash Counting Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Note Denomination Counter */}
          <div className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5">
                <Banknote className="w-4 h-4 text-emerald-600" />
                <span>Physical Denomination Counter</span>
              </span>
              <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                Counted: {formatCurrency(countedCashPaise)}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 bg-neutral-50/60 dark:bg-neutral-900/40 p-3 rounded-xl border border-neutral-200 dark:border-neutral-800">
              {[
                { label: '₹500', key: 'c500', mul: 500 },
                { label: '₹200', key: 'c200', mul: 200 },
                { label: '₹100', key: 'c100', mul: 100 },
                { label: '₹50', key: 'c50', mul: 50 },
                { label: '₹20', key: 'c20', mul: 20 },
                { label: '₹10', key: 'c10', mul: 10 },
                { label: '₹5', key: 'c5', mul: 5 },
                { label: '₹2', key: 'c2', mul: 2 },
                { label: '₹1', key: 'c1', mul: 1 },
              ].map((item) => (
                <div key={item.key} className="bg-white dark:bg-neutral-900 p-2 rounded-lg border border-neutral-200 dark:border-neutral-800">
                  <div className="flex justify-between text-[11px] text-neutral-500 font-semibold mb-1">
                    <span>{item.label}</span>
                    <span>= ₹{denoms[item.key as keyof CashDenomination] * item.mul}</span>
                  </div>
                  <Input
                    type="number"
                    min="0"
                    value={denoms[item.key as keyof CashDenomination] || ''}
                    onChange={(e) => handleUpdateDenom(item.key as keyof CashDenomination, parseInt(e.target.value) || 0)}
                    placeholder="0"
                    className="text-center font-bold text-sm h-8"
                  />
                </div>
              ))}

              <div className="bg-white dark:bg-neutral-900 p-2 rounded-lg border border-neutral-200 dark:border-neutral-800">
                <div className="flex justify-between text-[11px] text-neutral-500 font-semibold mb-1">
                  <span>Coins (₹)</span>
                  <span>= ₹{denoms.coins}</span>
                </div>
                <Input
                  type="number"
                  min="0"
                  value={denoms.coins || ''}
                  onChange={(e) => handleUpdateDenom('coins', parseFloat(e.target.value) || 0)}
                  placeholder="0"
                  className="text-center font-bold text-sm h-8"
                />
              </div>
            </div>
          </div>

          {/* Drawer Reconciliation & Petty Cash */}
          <div className="lg:col-span-5 space-y-3">
            <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/60 space-y-3">
              <span className="text-xs font-bold uppercase tracking-wider text-neutral-700 dark:text-neutral-300 block">
                Drawer Reconciliation
              </span>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-neutral-600 dark:text-neutral-400">Opening Cash (morning)</span>
                  <div className="w-24">
                    <Input
                      type="number"
                      min="0"
                      value={openingCashRupees || ''}
                      onChange={(e) => setOpeningCashRupees(parseFloat(e.target.value) || 0)}
                      placeholder="0"
                      className="text-right text-xs h-7 font-semibold"
                    />
                  </div>
                </div>

                <div className="flex justify-between py-1 border-t border-neutral-100 dark:border-neutral-800">
                  <span className="text-neutral-600 dark:text-neutral-400">+ Cash Sales Today</span>
                  <span className="font-semibold text-neutral-800 dark:text-neutral-200">
                    +{formatCurrency(cashSalesPaise)}
                  </span>
                </div>

                <div className="flex justify-between py-1 border-t border-neutral-100 dark:border-neutral-800">
                  <span className="text-neutral-600 dark:text-neutral-400">+ Cash In (Recoveries/Deposit)</span>
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    +{formatCurrency(cashInPaise)}
                  </span>
                </div>

                <div className="flex justify-between py-1 border-t border-neutral-100 dark:border-neutral-800">
                  <span className="text-neutral-600 dark:text-neutral-400">- Cash Out (Petty Expenses)</span>
                  <span className="font-semibold text-rose-700 dark:text-rose-400">
                    -{formatCurrency(cashOutPaise)}
                  </span>
                </div>

                <div className="flex justify-between py-1.5 border-t border-neutral-200 dark:border-neutral-700 font-bold">
                  <span>Expected Drawer Cash:</span>
                  <span className="text-brand-700 dark:text-brand-400">{formatCurrency(expectedCashPaise)}</span>
                </div>

                {/* Status Box */}
                <div
                  className={`p-3 rounded-xl border mt-2 flex items-center justify-between ${
                    differencePaise === 0
                      ? 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-300 text-emerald-900 dark:text-emerald-300'
                      : differencePaise > 0
                      ? 'bg-amber-50 dark:bg-amber-950/20 border-amber-300 text-amber-900 dark:text-amber-300'
                      : 'bg-rose-50 dark:bg-rose-950/20 border-rose-300 text-rose-900 dark:text-rose-300'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold">
                    {differencePaise === 0 ? (
                      <>
                        <CheckCircle className="w-4 h-4 text-emerald-600" />
                        <span>Drawer Matches Exactly</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-4 h-4" />
                        <span>{differencePaise > 0 ? 'Cash Surplus' : 'Cash Shortage'}</span>
                      </>
                    )}
                  </div>
                  <span className="font-extrabold text-sm">
                    {differencePaise > 0 ? '+' : ''}
                    {formatCurrency(differencePaise)}
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Petty Cash Logger */}
            <div className="p-3 bg-neutral-50 dark:bg-neutral-900 rounded-xl border border-neutral-200 dark:border-neutral-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-neutral-700 dark:text-neutral-300">
                  Petty Cash & Expenses
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setShowPettyForm(!showPettyForm)}
                  className="text-xs py-1 h-7 gap-1"
                >
                  {showPettyForm ? 'Close' : '+ Record Expense / In'}
                </Button>
              </div>

              {showPettyForm && (
                <form onSubmit={handleAddPettyMovement} className="space-y-2 pt-2 border-t border-neutral-200 dark:border-neutral-700">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setPettyType('out')}
                      className={`flex-1 py-1 text-xs font-semibold rounded-md border ${
                        pettyType === 'out' ? 'bg-rose-600 text-white border-rose-600' : 'bg-white dark:bg-neutral-800'
                      }`}
                    >
                      Cash Out (Expense)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPettyType('in')}
                      className={`flex-1 py-1 text-xs font-semibold rounded-md border ${
                        pettyType === 'in' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white dark:bg-neutral-800'
                      }`}
                    >
                      Cash In (Added)
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      type="number"
                      min="1"
                      placeholder="Amount ₹"
                      value={pettyAmountRupees || ''}
                      onChange={(e) => setPettyAmountRupees(parseFloat(e.target.value) || 0)}
                      required
                      className="h-8 text-xs font-bold"
                    />
                    <Input
                      type="text"
                      placeholder="Reason (e.g. Tea / Courier)"
                      value={pettyReason}
                      onChange={(e) => setPettyReason(e.target.value)}
                      required
                      className="h-8 text-xs"
                    />
                  </div>
                  <Button type="submit" size="sm" className="w-full h-8 text-xs bg-brand-700 text-white">
                    Save Entry
                  </Button>
                </form>
              )}

              {pettyMovements.length > 0 && (
                <div className="space-y-1 max-h-24 overflow-y-auto pr-1">
                  {pettyMovements.map((m) => (
                    <div key={m.id} className="flex justify-between items-center text-[11px] py-1 border-b border-neutral-100 dark:border-neutral-800">
                      <span className="text-neutral-600 dark:text-neutral-400">{m.reason}</span>
                      <span className={m.type === 'in' ? 'text-emerald-600 font-semibold' : 'text-rose-600 font-semibold'}>
                        {m.type === 'in' ? '+' : '-'}{formatCurrency(m.amountPaise)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
          <Button
            variant="outline"
            size="sm"
            onClick={handleShareDayReportWhatsApp}
            className="gap-1.5 border-emerald-400 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>Share Galla Report on WhatsApp</span>
          </Button>

          <Button size="sm" onClick={onClose} className="bg-brand-700 hover:bg-brand-800 text-white font-medium">
            {tLang('common.close')}
          </Button>
        </div>
      </div>
    </Modal>
  );
};

