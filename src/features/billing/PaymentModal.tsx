import React, { useState, useEffect } from 'react';
import { PaymentEntry, PaymentMethod, Customer } from '@/types/models';
import { formatCurrency, toPaise, toRupees, parseRupeesToPaise } from '@/lib/calculations/money';
import { calculatePayments } from '@/lib/calculations/payments';
import { useAuth } from '@/context/AuthContext';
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
  prescriptionRequired?: boolean;
  onFinalizeBill: (payments: PaymentEntry[], cashTenderedPaise?: number, prescriber?: string) => Promise<boolean>;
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
  prescriptionRequired,
  onFinalizeBill,
}) => {
  const { isLocked } = useAuth();
  const { settings } = useSettings();
  const { showToast } = useToast();
  const { t: tLang } = useTranslation();
  const [prescriber, setPrescriber] = useState('');
  const [payments, setPayments] = useState<PaymentEntry[]>([]);
  const [cashTenderedRupees, setCashTenderedRupees] = useState<string | null>(null);
  const [isFinalizing, setIsFinalizing] = useState(false);
  const [upiQrUrl, setUpiQrUrl] = useState<string | null>(null);
  const [upiError, setUpiError] = useState<string | null>(null);
  const [upiConfirmed, setUpiConfirmed] = useState(false);
  const [upiRefInput, setUpiRefInput] = useState('');

  // Initialize with full amount allocated to default method
  useEffect(() => {
    if (isOpen) {
      setPrescriber('');
      setUpiConfirmed(false);
      setUpiRefInput('');
      const method = defaultPaymentMethod === 'credit' && !selectedCustomer ? 'cash' : defaultPaymentMethod;
      setPayments([
        {
          id: 'pay-1',
          method: method || 'cash',
          amountPaise: grandTotalPaise,
          date: new Date().toISOString(),
        },
      ]);
      setCashTenderedRupees(null);
    }
  }, [isOpen, grandTotalPaise, defaultPaymentMethod]);

  const cashShare = payments.reduce((sum, entry) => entry.method === 'cash' ? sum + entry.amountPaise : sum, 0);
  const cashTenderedPaise = cashTenderedRupees === null ? cashShare : parseRupeesToPaise(cashTenderedRupees);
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
    let active = true;
    setUpiQrUrl(null);
    generateQrDataUrl(res.uri, { width: 180, margin: 4, errorCorrectionLevel: 'M' })
      .then((url) => { if (active) setUpiQrUrl(url); })
      .catch((err) => {
        if (!active) return;
        console.error('Failed to generate UPI QR:', err);
        setUpiQrUrl(null);
        setUpiError('Failed to render QR code image.');
      });
    return () => { active = false; };
  }, [isOpen, upiPayments.length, totalUpiPaise, upiId, settings.business.name]);

  const handleCopyUpiLink = async () => {
    if (!upiId) return;
    const res = buildUpiPayUri({
      upiId,
      businessName: settings.business.name,
      amountPaise: totalUpiPaise,
    });

    if (res.success) {
      try {
        await navigator.clipboard.writeText(res.uri);
      } catch {
        showToast(tLang('common.error'), 'error');
        return;
      }
      showToast(tLang('ui.upi_payment_uri_copied_to_clipboard'), 'info');
    } else {
      showToast(res.error, 'error');
    }
  };

  const handleUpdatePayment = (index: number, updates: Partial<PaymentEntry>) => {
    if (updates.method || updates.amountPaise !== undefined) {
      setUpiConfirmed(false);
      setCashTenderedRupees(null);
    }
    setPayments((prev) => {
      const copy = [...prev];
      if (updates.method && updates.method !== copy[index].method) {
        copy[index] = { ...copy[index], reference: undefined };
      }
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
    setUpiConfirmed(false);
    setCashTenderedRupees(null);
    setPayments((prev) => prev.filter((_, i) => i !== index));
  };

  const handleQuickCash = (amount: number) => {
    setCashTenderedRupees(String(amount));
  };

  const creditAmountPaise = payments
    .filter((p) => p.method === 'credit')
    .reduce((acc, p) => acc + p.amountPaise, 0);

  const awaitingUpi = totalUpiPaise > 0 && !upiConfirmed;
  const allocationError = awaitingUpi ? tLang('pay.confirm_upi') : !selectedCustomer && (settings.billing.requireCustomer || prescriptionRequired)
    ? tLang('pos.customer_select') + ' · F4'
    : prescriptionRequired && !prescriber.trim() ? tLang('service.doctor')
    : payments.some((entry) => entry.amountPaise < 0 || (grandTotalPaise > 0 && !entry.amountPaise))
    ? tLang('checkout.positive')
    : paymentStats.totalPaidPaise !== grandTotalPaise
      ? tLang('checkout.allocate', { amount: formatCurrency(grandTotalPaise) })
      : cashShare > cashTenderedPaise ? tLang('checkout.cash', { amount: formatCurrency(cashShare) }) : '';

  const handleSubmit = async () => {
    if (isLocked || isFinalizing || !payments.length || allocationError) return;

    // Block Credit (Udhar) for Walk-in Customer
    if (creditAmountPaise > 0 && !selectedCustomer) {
      showToast(tLang('ui.please_select_a_customer_for_credit_udhar_bil'), 'error');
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
      showToast(tLang('ui.please_confirm_upi_receipt_before_recording_p'), 'error');
      return;
    }

    setIsFinalizing(true);
    try {
      const saved = await onFinalizeBill(payments, cashTenderedPaise, prescriber);
      if (!saved) return;

      // Virtual Soundbox Voice Announcement (Indian POS feature)
      if (settings.billing.voiceAnnounce !== false && paymentStats.totalPaidPaise > creditAmountPaise) {
        const primaryMethod = payments.length === 1 ? payments[0].method : 'split';
        speakPaymentAnnouncement({
          amountPaise: paymentStats.totalPaidPaise - creditAmountPaise,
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
      if (!e.repeat && !e.isComposing && (e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        submitRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen]);

  const grandTotalRupees = toRupees(cashShare);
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
    <Modal isOpen={isOpen} onClose={() => { if (!isFinalizing) onClose(); }} title={tLang('pay.title')} maxWidth="lg">
      <div className="payment-editor space-y-4">
        {prescriptionRequired && <Input required label={tLang('service.doctor')}
          value={prescriber} onChange={event => setPrescriber(event.target.value)} autoComplete="off" />}
        {/* Payable Header Card */}
        <div className="bg-accent text-accent-text p-4 rounded-xl flex items-center justify-between shadow-sm">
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
                awaitingUpi || paymentStats.balanceDuePaise > 0 ? 'text-amber-300' : 'text-emerald-400'
              }`}
            >
              {paymentStats.balanceDuePaise > 0
                ? formatCurrency(paymentStats.balanceDuePaise)
                : awaitingUpi ? tLang('pay.confirm_upi') : formatCurrency(0)}
            </div>
          </div>
        </div>

        {/* Payment Entries List (Supports Split Payments!) */}
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs font-semibold text-neutral-700 dark:text-neutral-300">
            <span>{tLang('reports.payment_breakdown')}</span>
            <button
              type="button"
              onClick={handleAddSplitPayment}
              className="text-brand-700 dark:text-brand-400 hover:underline flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{tLang('ui.add_split_payment')}</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {payments.map((p, idx) => (
              <div
                key={p.id}
                className="p-3 rounded-lg border border-border bg-neutral-50/60 dark:bg-neutral-850 space-y-2.5"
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
                          aria-pressed={isSelected}
                          onClick={() => handleUpdatePayment(idx, { method: m.id })}
                          className={`flex flex-col items-center justify-center p-1.5 rounded-lg border text-center transition-all ${
                            isCreditBlocked
                              ? 'opacity-40 cursor-not-allowed border-border text-neutral-400'
                              : isSelected
                              ? 'border-brand-600 bg-brand-50 text-brand-900 dark:bg-brand-950/60 dark:text-brand-200 font-semibold'
                              : 'border-border hover:bg-surface-subtle text-content-muted'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5 mb-0.5" />
                          <span className="text-xs leading-snug break-words">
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
                    label={tLang('common.amount')}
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

                  {['card', 'bank_transfer', 'other'].includes(p.method) && <Input
                    label={tLang('checkout.reference')}
                    value={p.reference || ''}
                    onChange={(e) => handleUpdatePayment(idx, { reference: e.target.value })}
                  />}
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
                <span>{tLang('ui.instant_upi_payment_qr')}</span>
              </span>
              <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                {formatCurrency(totalUpiPaise)}
              </span>
            </div>

            {upiQrUrl ? (
              <div className="flex flex-col sm:flex-row items-center gap-3 bg-surface-raised p-3 rounded-lg border border-sky-100 dark:border-sky-950">
                <div className="bg-white p-1 rounded-lg border border-neutral-200 shadow-sm shrink-0">
                  <img
                    src={upiQrUrl}
                    alt={tLang('ui.upi_payment_qr_code')}
                    className="w-32 h-32 sm:w-36 sm:h-36 block object-contain"
                  />
                </div>
                <div className="space-y-1.5 text-center sm:text-left text-xs">
                  <p className="font-semibold text-content">
                    {tLang('ui.scan_with_any_upi_app')}
                  </p>
                  <p className="text-[11px] text-neutral-500">
                    {tLang('ui.gpay_phonepe_paytm_bhim_cred_amazon_pay')}
                  </p>
                  <div className="inline-block bg-surface-subtle px-2 py-0.5 rounded text-[11px] text-neutral-700 dark:text-neutral-300 font-medium">
                    UPI ID: {upiId}
                  </div>
                  <div>
                    <button
                      type="button"
                      onClick={handleCopyUpiLink}
                      className="text-[11px] text-brand-700 dark:text-brand-400 hover:underline inline-flex items-center gap-1 mt-1 font-medium"
                    >
                      <Copy className="w-3 h-3" />
                      <span>{tLang('ui.copy_upi_payment_string')}</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : upiError ? (
              <div className="p-3 bg-surface-raised rounded-lg border border-amber-300 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
                <strong>{tLang('ui.upi_setup_notice')}</strong> {upiError} {tLang('ui.you_can_still_record_this_payment_manually_af')}
              </div>
            ) : null}

            {/* Explicit Shopkeeper Confirmation Step for UPI */}
            {upiPayments.length > 0 && totalUpiPaise > 0 && (
              <div className="p-3 bg-surface-raised rounded-lg border border-sky-300 dark:border-sky-800 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>{tLang('ui.customer_paid_via_upi')}</span>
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
                          ? 'bg-emerald-700 text-white shadow-sm'
                          : 'bg-surface-subtle border border-border text-content hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{tLang('pay.confirm_upi')}</span>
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
                      {tLang('ui.not_yet')}
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <Input
                    placeholder={tLang('ui.enter_upi_utr_rrn_ref_optional')}
                    value={upiRefInput}
                    onChange={(e) => {
                      const val = e.target.value;
                      setUpiRefInput(val);
                      setUpiConfirmed(false);
                      setPayments((prev) =>
                        prev.map((p) => (p.method === 'upi' ? { ...p, reference: val } : p))
                      );
                    }}
                    className="text-xs py-1"
                  />
                </div>
              </div>
            )}

            {upiPayments.length > 0 && totalUpiPaise > 0 && (
              <div className="p-2 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-md text-[11px] text-amber-800 dark:text-amber-300 leading-snug">
                <strong>{tLang('ui.verification_notice')}</strong> {tLang('pay.verified_notice')}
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
                placeholder={tLang('ui.amount_given_by_customer')}
                aria-label={tLang('pay.tendered')}
                value={cashTenderedRupees ?? toRupees(cashShare)}
                onChange={(e) => setCashTenderedRupees(e.target.value)}
              />
            </div>

            <div className="cash-shortcuts flex items-center gap-1.5 flex-wrap pt-1">
              <span className="text-[10px] text-neutral-500">{tLang('ui.quick_cash_notes')}</span>
              {commonCashNotes.map((note) => (
                <button
                  key={note}
                  type="button"
                  onClick={() => handleQuickCash(note)}
                  className="px-2 py-0.5 rounded bg-surface-raised border border-amber-300 dark:border-amber-800 text-xs font-semibold text-content hover:bg-amber-100 dark:hover:bg-amber-900/40"
                >
                  ₹{note}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="payment-submit sticky bottom-0 bg-surface-raised py-2">
          {allocationError && <p role="alert" className="mb-2 text-sm font-medium text-rose-700 dark:text-rose-300">{allocationError}</p>}
          <Button
            type="button"
            variant="primary"
            size="lg"
            fullWidth
            onClick={handleSubmit}
            disabled={isFinalizing || payments.length === 0 || Boolean(allocationError)}
            className="flex items-center gap-2 text-base font-semibold shadow-md"
          >
            <CheckCircle2 className="w-5 h-5 text-gold-300" />
            <span>
              {isFinalizing ? tLang('common.loading') : `${tLang('pay.complete_payment')} • ${formatCurrency(grandTotalPaise)}`}
            </span>
          </Button>
          <p className="hidden sm:block text-[11px] text-center text-neutral-500 mt-2">
            {tLang('ui.shortcuts')} <strong>Ctrl + Enter</strong> {tLang('ui.to_finalize')} <strong>Esc</strong> {tLang('ui.to_cancel')}
          </p>
        </div>
      </div>
    </Modal>
  );
};

