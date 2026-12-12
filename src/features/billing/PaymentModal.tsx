import React, { useState, useEffect } from 'react';
import { PaymentEntry, PaymentMethod, Customer } from '@/types/models';
import { formatCurrency, toPaise, toRupees, parseRupeesToPaise } from '@/lib/calculations/money';
import { calculatePayments } from '@/lib/calculations/payments';
import { useSettings } from '@/context/SettingsContext';
import { useToast } from '@/context/ToastContext';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { buildUpiPayUri, generateQrDataUrl } from '@/lib/utils/qr';
import { speakPaymentAnnouncement } from '@/lib/utils/voice';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import {
  Banknote,
  QrCode,
  CreditCard,
  Building,
  Clock,
  Plus,
  Trash2,
  CheckCircle2,
  Copy,
} from 'lucide-react';

interface PaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  grandTotalPaise: number;
  defaultPaymentMethod: PaymentMethod;
  selectedCustomer?: Customer | null;
  onFinalizeBill: (payments: PaymentEntry[], cashTenderedPaise?: number) => Promise<void>;
}

const PAYMENT_METHODS: { id: PaymentMethod; label: string; icon: any }[] = [
  { id: 'cash', label: 'Cash', icon: Banknote },
  { id: 'upi', label: 'UPI / QR', icon: QrCode },
  { id: 'card', label: 'Card (POS)', icon: CreditCard },
  { id: 'bank_transfer', label: 'NetBanking', icon: Building },
  { id: 'credit', label: 'Credit (Pay Later)', icon: Clock },
];

export const PaymentModal: React.FC<PaymentModalProps> = ({
  isOpen,
  onClose,
  grandTotalPaise,
  defaultPaymentMethod,
  selectedCustomer,
  onFinalizeBill,
}) => {
  const { settings } = useSettings();
  const { showToast } = useToast();
  const { t: tLang } = useTranslation();
  const [payments, setPayments] = useState<PaymentEntry[]>([]);
  const [cashTenderedRupees, setCashTenderedRupees] = useState<number>(0);
  const [isFinalizing, setIsFinalizing] = useState(false);
  const [upiQrUrl, setUpiQrUrl] = useState<string | null>(null);
  const [upiError, setUpiError] = useState<string | null>(null);
  const [upiConfirmed, setUpiConfirmed] = useState(false);
  const [upiRefInput, setUpiRefInput] = useState('');

  // Initialize with full amount allocated to default method
  useEffect(() => {
    if (isOpen) {
      setUpiConfirmed(false);
      setUpiRefInput('');
      const grandTotalRupees = toRupees(grandTotalPaise);
      setPayments([
        {
          id: 'pay-1',
          method: defaultPaymentMethod || 'cash',
          amountPaise: grandTotalPaise,
          date: new Date().toISOString(),
        },
      ]);
      setCashTenderedRupees(defaultPaymentMethod === 'cash' ? grandTotalRupees : 0);
    }
  }, [isOpen, grandTotalPaise, defaultPaymentMethod]);

  const cashTenderedPaise = toPaise(cashTenderedRupees);
  const paymentStats = calculatePayments({
    grandTotalPaise,
    payments,
    cashTenderedPaise,
  });

  const upiPayments = payments.filter((p) => p.method === 'upi');
  const totalUpiPaise = upiPayments.reduce((acc, p) => acc + p.amountPaise, 0);
  const upiId = settings.business.bankDetails?.upiId?.trim();

  // Generate dynamic offline UPI QR code whenever UPI is active
  useEffect(() => {
    if (!isOpen || upiPayments.length === 0) {
      setUpiQrUrl(null);
      setUpiError(null);
      return;
    }

    if (!upiId) {
      setUpiQrUrl(null);
      setUpiError('UPI ID not configured in Settings → Business Profile.');
      return;
    }

    if (totalUpiPaise <= 0) {
      setUpiQrUrl(null);
      setUpiError('UPI allocation must be greater than ₹0.00.');
      return;
    }

    const res = buildUpiPayUri({
      upiId,
      businessName: settings.business.name,
      amountPaise: totalUpiPaise,
    });

    if (!res.success) {
      setUpiQrUrl(null);
      setUpiError(res.error);
      return;
    }

    setUpiError(null);
    generateQrDataUrl(res.uri, { width: 180, margin: 4, errorCorrectionLevel: 'M' })
      .then((url) => setUpiQrUrl(url))
      .catch((err) => {
        console.error('Failed to generate UPI QR:', err);
        setUpiQrUrl(null);
        setUpiError('Failed to render QR code image.');
      });
  }, [isOpen, upiPayments.length, totalUpiPaise, upiId, settings.business.name]);

  const handleCopyUpiLink = () => {
    if (!upiId) return;
    const res = buildUpiPayUri({
      upiId,
      businessName: settings.business.name,
      amountPaise: totalUpiPaise,
    });

    if (res.success) {
      navigator.clipboard.writeText(res.uri);
      showToast('UPI payment URI copied to clipboard', 'info');
    } else {
      showToast(res.error, 'error');
    }
  };

  const handleUpdatePayment = (index: number, updates: Partial<PaymentEntry>) => {
    setPayments((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], ...updates };
      return copy;
    });
  };

  const handleAddSplitPayment = () => {
    const unallocatedPaise = paymentStats.balanceDuePaise;
    setPayments((prev) => [
      ...prev,
      {
        id: `pay-${Date.now()}`,
        method: 'upi',
        amountPaise: unallocatedPaise > 0 ? unallocatedPaise : 0,
        date: new Date().toISOString(),
      },
    ]);
  };

  const handleRemovePayment = (index: number) => {
    if (payments.length <= 1) return;
    setPayments((prev) => prev.filter((_, i) => i !== index));
  };

  const handleQuickCash = (amount: number) => {
    setCashTenderedRupees(amount);
  };

  const creditAmountPaise = payments
    .filter((p) => p.method === 'credit')
    .reduce((acc, p) => acc + p.amountPaise, 0);

  const handleSubmit = async () => {
    if (isFinalizing || payments.length === 0) return;

    // Block Credit (Udhar) for Walk-in Customer
    if (creditAmountPaise > 0 && !selectedCustomer) {
      showToast('Please select a customer for Credit (Udhar) billing.', 'error');
      return;
    }

    // Enforce Customer Credit Limit if configured
    if (creditAmountPaise > 0 && selectedCustomer?.creditLimitPaise && selectedCustomer.creditLimitPaise > 0) {
      const prevBal = selectedCustomer.outstandingBalancePaise !== undefined
        ? selectedCustomer.outstandingBalancePaise
        : toPaise(selectedCustomer.outstandingBalance || 0);
      if (prevBal + creditAmountPaise > selectedCustomer.creditLimitPaise) {
        showToast(
          `Credit limit exceeded! Current due ${formatCurrency(prevBal)} + ${formatCurrency(creditAmountPaise)} exceeds limit ${formatCurrency(selectedCustomer.creditLimitPaise)}.`,
          'error'
        );
        return;
      }
    }

    // If UPI is selected with active amount, ensure shopkeeper explicitly confirmed receipt
    if (upiPayments.length > 0 && totalUpiPaise > 0 && !upiConfirmed) {
      showToast('Please confirm UPI receipt before recording payment, or switch to cash/credit.', 'error');
      return;
    }

    setIsFinalizing(true);
    try {
      await onFinalizeBill(payments, cashTenderedPaise);

      // Virtual Soundbox Voice Announcement (Indian POS feature)
      if (settings.billing.voiceAnnounce !== false) {
        const primaryMethod = payments.length === 1 ? payments[0].method : 'split';
        speakPaymentAnnouncement({
          amountPaise: paymentStats.totalPaidPaise,
          paymentMethod: primaryMethod,
          businessName: settings.business.name,
          language: settings.billing.voiceLanguage || 'en-IN',
        });
      }

      onClose();
    } finally {
      setIsFinalizing(false);
    }
  };

  // Ctrl+Enter shortcut to finalize payment
  const submitRef = React.useRef(handleSubmit);
  submitRef.current = handleSubmit;
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        submitRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen]);

  const grandTotalRupees = toRupees(grandTotalPaise);
  const commonCashNotes = [
    Math.ceil(grandTotalRupees),
    Math.ceil(grandTotalRupees / 10) * 10,
    Math.ceil(grandTotalRupees / 50) * 50,
    Math.ceil(grandTotalRupees / 100) * 100,
    500,
    1000,
    2000,
  ].filter((v, i, a) => v >= grandTotalRupees && a.indexOf(v) === i);

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={tLang('pay.title')} maxWidth="lg">
      <div className="space-y-4">
        {/* Payable Header Card */}
        <div className="bg-[#162d24] text-white p-4 rounded-xl flex items-center justify-between shadow-xs">
          <div>
            <span className="text-xs uppercase tracking-wider text-brand-300 font-semibold">
              {tLang('pos.total_payable')}
            </span>
            <div className="text-2xl sm:text-3xl font-bold tracking-tight text-white mt-0.5">
              {formatCurrency(grandTotalPaise)}
            </div>
          </div>
          <div className="text-right">
            <span className="text-xs text-brand-200">{tLang('pos.balance_due')}</span>
            <div
              className={`text-base font-bold ${
                paymentStats.balanceDuePaise > 0 ? 'text-amber-300' : 'text-emerald-400'
              }`}
            >
              {paymentStats.balanceDuePaise > 0
                ? formatCurrency(paymentStats.balanceDuePaise)
                : '₹0.00 (Settled)'}
            </div>
          </div>
        </div>

        {/* Payment Entries List (Supports Split Payments!) */}
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs font-semibold text-neutral-700 dark:text-neutral-300">
            <span>Payment Method Breakdown</span>
            <button
              type="button"
              onClick={handleAddSplitPayment}
              className="text-brand-700 dark:text-brand-400 hover:underline flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Split Payment</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {payments.map((p, idx) => (
              <div
                key={p.id}
                className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-850 space-y-2.5"
              >
                <div className="flex items-center gap-2">
                  {/* Method Picker */}
                  <div className="grid grid-cols-5 gap-1 flex-1">
                    {PAYMENT_METHODS.map((m) => {
                      const Icon = m.icon;
                      const isSelected = p.method === m.id;
                      const isCreditBlocked = m.id === 'credit' && !selectedCustomer;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          disabled={isCreditBlocked}
                          title={isCreditBlocked ? 'Select a customer to enable Credit (Udhar)' : undefined}
                          onClick={() => handleUpdatePayment(idx, { method: m.id })}
                          className={`flex flex-col items-center justify-center p-1.5 rounded-lg border text-center transition-all ${
                            isCreditBlocked
                              ? 'opacity-40 cursor-not-allowed border-neutral-200 dark:border-neutral-800 text-neutral-400'
                              : isSelected
                              ? 'border-brand-600 bg-brand-50 text-brand-900 dark:bg-brand-950/60 dark:text-brand-200 font-semibold'
                              : 'border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-600 dark:text-neutral-400'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5 mb-0.5" />
                          <span className="text-[10px] truncate max-w-[50px]">
                            {tLang('pay.' + (m.id === 'bank_transfer' ? 'netbanking' : m.id)) || m.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {payments.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemovePayment(idx)}
                      className="p-1.5 text-neutral-400 hover:text-rose-600 hover:bg-rose-50 rounded"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <Input
                    label="Amount (₹)"
                    type="number"
                    step="0.01"
                    min="0"
                    prefixText="₹"
                    value={toRupees(p.amountPaise) || ''}
                    onChange={(e) =>
                      handleUpdatePayment(idx, {
                        amountPaise: parseRupeesToPaise(e.target.value),
                      })
                    }
                  />

                  <Input
                    label="Reference / Trx ID (Optional)"
                    placeholder="e.g. UPI Ref / Card Last 4"
                    value={p.reference || ''}
                    onChange={(e) => handleUpdatePayment(idx, { reference: e.target.value })}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Dynamic UPI QR Code Display (Active when UPI is among methods) */}
        {upiPayments.length > 0 && (
          <div className="p-3.5 rounded-xl border border-sky-200 dark:border-sky-900/60 bg-sky-50/50 dark:bg-sky-950/20 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-semibold text-sky-900 dark:text-sky-200">
              <span className="flex items-center gap-1.5">
                <QrCode className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                <span>Instant UPI Payment QR</span>
              </span>
              <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                {formatCurrency(totalUpiPaise)}
              </span>
            </div>

            {upiQrUrl ? (
              <div className="flex flex-col sm:flex-row items-center gap-3 bg-white dark:bg-neutral-900 p-3 rounded-lg border border-sky-100 dark:border-sky-950">
                <div className="bg-white p-1 rounded-lg border border-neutral-200 shadow-xs shrink-0">
                  <img
                    src={upiQrUrl}
                    alt="UPI Payment QR Code"
                    className="w-32 h-32 sm:w-36 sm:h-36 block object-contain"
                  />
                </div>
                <div className="space-y-1.5 text-center sm:text-left text-xs">
                  <p className="font-semibold text-neutral-800 dark:text-neutral-200">
                    Scan with any UPI App
                  </p>
                  <p className="text-[11px] text-neutral-500">
                    GPay, PhonePe, Paytm, BHIM, Cred, Amazon Pay
                  </p>
                  <div className="inline-block bg-neutral-100 dark:bg-neutral-800 px-2 py-0.5 rounded text-[11px] text-neutral-700 dark:text-neutral-300 font-medium">
                    UPI ID: {upiId}
                  </div>
                  <div>
                    <button
                      type="button"
                      onClick={handleCopyUpiLink}
                      className="text-[11px] text-brand-700 dark:text-brand-400 hover:underline inline-flex items-center gap-1 mt-1 font-medium"
                    >
                      <Copy className="w-3 h-3" />
                      <span>Copy UPI payment string</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : upiError ? (
              <div className="p-3 bg-white dark:bg-neutral-900 rounded-lg border border-amber-300 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
                <strong>UPI Setup Notice:</strong> {upiError} You can still record this payment manually after receiving cash or bank confirmation.
              </div>
            ) : null}

            {/* Explicit Shopkeeper Confirmation Step for UPI */}
            {upiPayments.length > 0 && upiId && (
              <div className="p-3 bg-surface-raised rounded-lg border border-sky-300 dark:border-sky-800 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>Customer paid via UPI?</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setUpiConfirmed(true);
                        // Assign reference to UPI payment entry
                        setPayments((prev) =>
                          prev.map((p) => (p.method === 'upi' ? { ...p, reference: upiRefInput || p.reference } : p))
                        );
                      }}
                      className={`px-3 py-1 rounded-md text-xs font-bold transition-all flex items-center gap-1.5 ${
                        upiConfirmed
                          ? 'bg-emerald-700 text-white shadow-xs'
                          : 'bg-surface-subtle border border-border text-content hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Yes, Confirmed</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setUpiConfirmed(false)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all ${
                        !upiConfirmed
                          ? 'bg-neutral-200 dark:bg-neutral-700 text-content'
                          : 'bg-surface-subtle border border-border text-content-muted'
                      }`}
                    >
                      Not Yet
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <Input
                    placeholder="Enter UPI UTR / RRN Ref (Optional)"
                    value={upiRefInput}
                    onChange={(e) => {
                      const val = e.target.value;
                      setUpiRefInput(val);
                      setPayments((prev) =>
                        prev.map((p) => (p.method === 'upi' ? { ...p, reference: val } : p))
                      );
                    }}
                    className="text-xs py-1"
                  />
                </div>
              </div>
            )}

            {upiPayments.length > 0 && upiId && (
              <div className="p-2 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-md text-[11px] text-amber-800 dark:text-amber-300 leading-snug">
                <strong>Verification Notice:</strong> {tLang('pay.verified_notice')}
              </div>
            )}
          </div>
        )}

        {/* Cash Tendered & Change Return helper (Active if cash is among methods) */}
        {payments.some((p) => p.method === 'cash') && (
          <div className="p-3.5 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/20 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-amber-900 dark:text-amber-200">
              <span>{tLang('pay.tendered')}</span>
              {paymentStats.changeReturnedPaise > 0 && (
                <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                  {tLang('pay.change_return')}: {formatCurrency(paymentStats.changeReturnedPaise)}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Input
                type="number"
                step="any"
                min="0"
                prefixText="₹"
                placeholder="Amount given by customer"
                value={cashTenderedRupees || ''}
                onChange={(e) => setCashTenderedRupees(toRupees(parseRupeesToPaise(e.target.value)))}
              />
            </div>

            <div className="flex items-center gap-1.5 flex-wrap pt-1">
              <span className="text-[10px] text-neutral-500">Quick cash notes:</span>
              {commonCashNotes.map((note) => (
                <button
                  key={note}
                  type="button"
                  onClick={() => handleQuickCash(note)}
                  className="px-2 py-0.5 rounded bg-white dark:bg-neutral-800 border border-amber-300 dark:border-amber-800 text-xs font-semibold text-neutral-800 dark:text-neutral-100 hover:bg-amber-100 dark:hover:bg-amber-900/40"
                >
                  ₹{note}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Finalize Button */}
        <div className="pt-2">
          <Button
            type="button"
            variant="primary"
            size="lg"
            fullWidth
            onClick={handleSubmit}
            disabled={isFinalizing || payments.length === 0}
            className="flex items-center gap-2 text-base font-semibold shadow-md"
          >
            <CheckCircle2 className="w-5 h-5 text-gold-300" />
            <span>
              {isFinalizing ? tLang('common.loading') : `${tLang('pay.complete_payment')} • ${formatCurrency(grandTotalPaise)}`}
            </span>
          </Button>
          <p className="text-[11px] text-center text-neutral-500 mt-2">
            Shortcuts: <strong>Ctrl + Enter</strong> to finalize • <strong>Esc</strong> to cancel
          </p>
        </div>
      </div>
    </Modal>
  );
};

