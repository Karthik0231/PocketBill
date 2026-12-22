import { escapeHtml } from '@/lib/printing/escape';
import React, { useState, useEffect } from 'react';
import { db } from '@/lib/database/db';
import { Customer, KhataTransaction, PaymentMethod } from '@/types/models';
import { formatCurrency, toPaise, toRupees, formatPaiseToRupeeString, parseRupeesToPaise } from '@/lib/calculations/money';
import { useSettings } from '@/context/SettingsContext';
import { useToast } from '@/context/ToastContext';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { useDomain } from '@/context/DomainContext';
import { buildUpiPayUri } from '@/lib/utils/qr';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import {
  BookOpen,
  ArrowUpRight,
  ArrowDownLeft,
  Share2,
  CheckCircle2,
  PlusCircle,
  Clock,
  Phone,
  Printer,
} from 'lucide-react';

interface KhataModalProps {
  isOpen: boolean;
  onClose: () => void;
  customer: Customer;
  onCustomerUpdated: () => void;
}

export const KhataModal: React.FC<KhataModalProps> = ({
  isOpen,
  onClose,
  customer,
  onCustomerUpdated,
}) => {
  const { t: tLang } = useTranslation();
  const { t: tDomain } = useDomain();
  const { settings } = useSettings();
  const { showToast } = useToast();

  const [transactions, setTransactions] = useState<KhataTransaction[]>([]);
  const [loading, setLoading] = useState(true);

  // Settlement Form State
  const [showCollectForm, setShowCollectForm] = useState(false);
  const [collectAmountRupees, setCollectAmountRupees] = useState<number>(0);
  const [collectMethod, setCollectMethod] = useState<PaymentMethod>('cash');
  const [collectNote, setCollectNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const outstandingPaise = customer.outstandingBalancePaise !== undefined
    ? customer.outstandingBalancePaise
    : toPaise(customer.outstandingBalance || 0);

  const loadTransactions = async () => {
    if (!customer.id) return;
    try {
      setLoading(true);
      const list = await db.khataTransactions
        .where('customerId')
        .equals(customer.id)
        .reverse()
        .sortBy('createdAt');
      setTransactions(list);
    } catch (err) {
      console.error('Failed to load khata transactions:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadTransactions();
      const currentDuePaise = customer.outstandingBalancePaise !== undefined
        ? customer.outstandingBalancePaise
        : toPaise(customer.outstandingBalance || 0);
      setCollectAmountRupees(toRupees(currentDuePaise));
      setShowCollectForm(false);
    }
  }, [isOpen, customer]);

  const handleCollectPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const paidPaise = parseRupeesToPaise(collectAmountRupees);
    if (!customer.id || paidPaise <= 0) return;

    try {
      setIsSubmitting(true);
      const newBalancePaise = Math.max(0, outstandingPaise - paidPaise);
      const newBalanceRupees = toRupees(newBalancePaise);

      await db.transaction('rw', [db.khataTransactions, db.customers, db.cashMovements], async () => {
        // 1. Record credit entry in ledger
        const tx: KhataTransaction = {
          customerId: customer.id!,
          customerName: customer.name,
          customerPhone: customer.phone,
          type: 'credit', // payment received from customer
          amountPaise: paidPaise,
          balanceAfterPaise: newBalancePaise,
          paymentMethod: collectMethod,
          notes: collectNote || 'Payment collected towards outstanding balance',
          date: new Date().toLocaleDateString('sv-SE'),
          createdAt: new Date().toISOString(),
        };

        await db.khataTransactions.add(tx);

        // 2. Update customer record with integer paise and rupees
        await db.customers.update(customer.id!, {
          outstandingBalancePaise: newBalancePaise,
          outstandingBalance: newBalanceRupees,
          updatedAt: new Date().toISOString(),
        });

        // 3. Also record in cash movements if paid in cash
        if (collectMethod === 'cash') {
          await db.cashMovements.add({
            type: 'in',
            amountPaise: paidPaise,
            reason: `Khata collection: ${customer.name}`,
            date: new Date().toLocaleDateString('sv-SE'),
            createdAt: new Date().toISOString(),
          });
        }
      });

      showToast(`${tLang('notice.payment_received')}: ${formatCurrency(paidPaise)} · ${customer.name}`, 'success');
      setShowCollectForm(false);
      setCollectNote('');
      await loadTransactions();
      onCustomerUpdated();
    } catch (err) {
      console.error('Failed to collect payment:', err);
      showToast(tLang('ui.error_recording_payment'), 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSendWhatsAppReminder = () => {
    const rawPhone = customer.phone ? customer.phone.replace(/\D/g, '') : '';
    let targetPhone = rawPhone;
    if (targetPhone.length === 10) {
      targetPhone = '91' + targetPhone;
    }

    const upiId = settings.business.bankDetails?.upiId?.trim();
    let upiNote = '';
    const duePaise = customer.outstandingBalancePaise !== undefined
      ? customer.outstandingBalancePaise
      : toPaise(customer.outstandingBalance || 0);
    const dueRupeesStr = formatPaiseToRupeeString(duePaise);

    if (upiId) {
      const upiRes = buildUpiPayUri({
        upiId,
        businessName: settings.business.name,
        amountPaise: duePaise > 0 ? duePaise : undefined,
        note: `Payment to ${settings.business.name}`,
      });
      if (upiRes.success) {
        upiNote = `\n*Payment Details:*\n• Amount: *₹${dueRupeesStr}*\n• UPI ID: *${upiId}*\n• Instant Pay Link: ${upiRes.uri}`;
      } else {
        upiNote = `\n*Payment Details:*\n• Amount: *₹${dueRupeesStr}*\n• UPI ID: *${upiId}*`;
      }
    }

    const text = `Namaste *${customer.name}*,

This is a gentle reminder from *${settings.business.name}* regarding your pending ledger/khata balance:

*Outstanding Due:* *₹${dueRupeesStr}*
${upiNote}

Kindly clear this at your earliest convenience. Thank you for your continued patronage!
Address: ${settings.business.address}
Phone: ${settings.business.phone}`;

    const url = targetPhone
      ? `https://wa.me/${targetPhone}?text=${encodeURIComponent(text)}`
      : `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;

    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`${tDomain('customer')} ${tLang('customers.khata_ledger')}: ${customer.name}`} size="lg">
      <div className="space-y-4">
        {/* Outstanding Balance Banner */}
        <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-400">
              {tLang('customers.due_balance')}
            </p>
            <p className="text-2xl font-extrabold text-amber-950 dark:text-amber-100">
              {formatCurrency(outstandingPaise)}
            </p>
            {customer.phone && (
              <p className="text-xs text-neutral-500 mt-0.5 flex items-center gap-1">
                <Phone className="w-3 h-3 text-neutral-400" />
                {customer.phone}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                const win = window.open('', '_blank', 'width=720,height=900');
                if (!win) return showToast(tLang('print.blocked'), 'error');
                const rowsHtml = transactions
                  .map(
                    (tx) =>
                      `<tr>
                        <td style="padding:6px;border-bottom:1px solid #ddd;">${escapeHtml(tx.date)}</td>
                        <td style="padding:6px;border-bottom:1px solid #ddd;">${escapeHtml(tx.notes || (tx.type === 'debit' ? 'Bill Credit' : 'Payment'))}</td>
                        <td style="padding:6px;border-bottom:1px solid #ddd;text-align:right;">${tx.type === 'debit' ? formatCurrency(tx.amountPaise) : '-'}</td>
                        <td style="padding:6px;border-bottom:1px solid #ddd;text-align:right;">${tx.type === 'credit' ? formatCurrency(tx.amountPaise) : '-'}</td>
                        <td style="padding:6px;border-bottom:1px solid #ddd;text-align:right;font-weight:bold;">${formatCurrency(tx.balanceAfterPaise)}</td>
                      </tr>`
                  )
                  .join('');
                win.document.write(`<!doctype html><html><head><title>Khata Statement - ${escapeHtml(customer.name)}</title><style>@page{margin:12mm} tr{break-inside:avoid} td{overflow-wrap:anywhere}</style></head><body style="font-family:sans-serif;padding:24px;color:#111;">
                  <h2 style="margin:0;">${escapeHtml(settings.business.name)}</h2>
                  <p style="margin:4px 0 16px;font-size:12px;color:#555;">${escapeHtml(settings.business.address || '')} ${escapeHtml(settings.business.phone ? '| ' + settings.business.phone : '')}</p>
                  <h3 style="margin:0 0 4px;">Customer Khata Statement: ${escapeHtml(customer.name)}</h3>
                  <p style="margin:0 0 16px;font-size:13px;">Phone: ${escapeHtml(customer.phone || 'N/A')} | Current Due Balance: <strong>${formatCurrency(outstandingPaise)}</strong></p>
                  <table style="width:100%;border-collapse:collapse;font-size:12px;">
                    <thead><tr style="background:#f5f5f5;"><th style="padding:8px;text-align:left;">Date</th><th style="padding:8px;text-align:left;">Particulars</th><th style="padding:8px;text-align:right;">Debit (+)</th><th style="padding:8px;text-align:right;">Credit (-)</th><th style="padding:8px;text-align:right;">Balance</th></tr></thead>
                    <tbody>${rowsHtml || '<tr><td colspan="5" style="padding:12px;text-align:center;">No transactions</td></tr>'}</tbody>
                  </table>
                </body></html>`);
                win.document.close();
                win.focus();
                win.print();
              }}
              className="gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{tLang('ui.print_statement')}</span>
            </Button>

            <Button
              size="sm"
              variant="outline"
              onClick={handleSendWhatsAppReminder}
              disabled={outstandingPaise <= 0}
              className="gap-1.5 border-emerald-300 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>WhatsApp</span>
            </Button>

            <Button
              size="sm"
              onClick={() => setShowCollectForm(!showCollectForm)}
              className="gap-1.5 bg-brand-700 hover:bg-brand-800 text-white font-medium"
            >
              <PlusCircle className="w-4 h-4" />
              <span>{tLang('customers.collect_payment')}</span>
            </Button>
          </div>
        </div>

        {/* Collect Payment Form Drawer */}
        {showCollectForm && (
          <form
            onSubmit={handleCollectPayment}
            className="p-4 rounded-xl border border-brand-200 dark:border-brand-900/60 bg-brand-50/40 dark:bg-brand-950/20 space-y-3"
          >
            <p className="text-xs font-bold text-brand-900 dark:text-brand-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-brand-700 dark:text-brand-400" />
              <span>{tLang('customers.collect_payment')}</span>
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                  {tLang('common.amount')} (₹)
                </label>
                <Input
                  type="number"
                  min="1"
                  step="0.01"
                  value={collectAmountRupees || ''}
                  onChange={(e) => setCollectAmountRupees(e.target.value as any)}
                  placeholder="e.g. 500"
                  required
                  className="font-bold text-base"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                  {tLang('pay.title')}
                </label>
                <div className="flex gap-2">
                  {(['cash', 'upi', 'card', 'bank_transfer'] as PaymentMethod[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setCollectMethod(mode)}
                      className={`flex-1 py-1.5 text-xs font-semibold rounded-lg border uppercase transition-colors ${
                        collectMethod === mode
                          ? 'bg-brand-700 text-white border-brand-700'
                          : 'bg-surface-raised border-border text-neutral-700 dark:text-neutral-300'
                      }`}
                    >
                      {mode === 'bank_transfer' ? 'Bank' : mode}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                {tLang('common.notes')}
              </label>
              <Input
                type="text"
                value={collectNote}
                onChange={(e) => setCollectNote(e.target.value)}
                placeholder={tLang('ui.e_g_cleared_diwali_udhar_gpay_ref_1234')}
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowCollectForm(false)}
              >
                {tLang('btn.cancel')}
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isSubmitting || collectAmountRupees <= 0}
                className="bg-brand-700 hover:bg-brand-800 text-white"
              >
                {tLang('btn.save')}
              </Button>
            </div>
          </form>
        )}

        {/* Ledger Transaction History */}
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-neutral-500">
            {tLang('customers.khata_ledger')}
          </p>

          {loading ? (
            <div className="py-8 text-center text-xs text-neutral-400">{tLang('ui.loading_ledger')}</div>
          ) : transactions.length === 0 ? (
            <div className="py-8 text-center space-y-1">
              <BookOpen className="w-8 h-8 mx-auto text-neutral-300 dark:text-neutral-600" />
              <p className="text-xs text-neutral-500">{tLang('ui.no_ledger_transactions_recorded_yet')}</p>
              <p className="text-[11px] text-neutral-400">
                {tLang('ui.credit_sales_from_billing_and_customer_repaym')}
              </p>
            </div>
          ) : (
            <div className="space-y-2 max-h-[45vh] overflow-y-auto pr-1">
              {transactions.map((tx) => (
                <div
                  key={tx.id}
                  className="p-3 rounded-lg border border-border bg-surface-raised/50 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`p-1.5 rounded-lg ${
                        tx.type === 'debit'
                          ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400 border border-rose-200 dark:border-rose-900/40'
                          : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/40'
                      }`}
                    >
                      {tx.type === 'debit' ? (
                        <ArrowUpRight className="w-4 h-4" />
                      ) : (
                        <ArrowDownLeft className="w-4 h-4" />
                      )}
                    </div>
                    <div className="space-y-0.5">
                      <p className="font-semibold text-content">
                        {tx.type === 'debit' ? 'Credit Purchase (Udhar)' : 'Payment Received'}
                        {tx.invoiceNumber ? ` • Invoice #${tx.invoiceNumber}` : ''}
                      </p>
                      <p className="text-[11px] text-neutral-400 flex items-center gap-1.5">
                        <Clock className="w-3 h-3" />
                        {tx.date} • {tx.paymentMethod ? tx.paymentMethod.toUpperCase() : 'Credit'}
                        {tx.notes ? ` • ${tx.notes}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="text-right">
                    <p
                      className={`font-bold text-sm ${
                        tx.type === 'debit'
                          ? 'text-rose-700 dark:text-rose-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {tx.type === 'debit' ? '+' : '-'}
                      {formatCurrency(tx.amountPaise)}
                    </p>
                    <p className="text-[10px] text-neutral-400">
                      {tLang('ui.balance')} {formatCurrency(tx.balanceAfterPaise)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="pt-2 flex justify-end border-t border-border">
          <Button variant="outline" size="sm" onClick={onClose}>{tLang('btn.close')}</Button>
        </div>
      </div>
    </Modal>
  );
};

