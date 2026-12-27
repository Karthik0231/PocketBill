import { settledCredit } from '@/lib/calculations/customer-ledger';
import { canCancelInvoice } from '@/lib/security/permissions';
import { cancelInvoice } from '@/lib/calculations/cancel-invoice';
import { useAuth } from '@/context/AuthContext';
import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/database/db';
import { BusinessProfile, CreditNote, Invoice, InvoiceSettings, PrinterSettings, DEFAULT_PRINTER_SETTINGS } from '@/types/models';
import { formatCurrency, formatPaiseToRupeeString } from '@/lib/calculations/money';
import { issueCreditNote, refundablePayment } from '@/lib/calculations/credit-note';
import { printReceipt, printDeliveryChallan } from '@/lib/printing/receipt-templates';
import { printerService } from '@/lib/printing/printer-service';
import { downloadInvoicePdf, shareInvoicePdf } from '@/lib/printing/pdf-generator';
import { shareInvoiceViaWhatsApp } from '@/lib/export/whatsapp-share';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { useToast } from '@/context/ToastContext';
import { useTranslation } from '@/lib/i18n/i18n-context';
import {
  Printer,
  FileDown,
  Share2,
  XCircle,
  Copy,
  Calendar,
  User,
  Loader2,
  RotateCcw,
} from 'lucide-react';

interface InvoiceDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  invoice: Invoice | null;
  business: BusinessProfile;
  invoiceSettings: InvoiceSettings;
  printerSettings?: PrinterSettings;
  onDuplicate: (invoice: Invoice) => void;
}

export const InvoiceDetailModal: React.FC<InvoiceDetailModalProps> = ({
  isOpen,
  onClose,
  invoice,
  business,
  invoiceSettings,
  printerSettings = DEFAULT_PRINTER_SETTINGS,
  onDuplicate,
}) => {
  const { currentUser, securitySettings } = useAuth();
  const canCancel = canCancelInvoice(currentUser?.role);
  const canReturn = canCancel || securitySettings.requireManagerForRefunds === false;
  const { showToast } = useToast();
  const { t: tLang } = useTranslation();
  const [cancelReason, setCancelReason] = useState('');
  const [showCancelPrompt, setShowCancelPrompt] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [showReturnPanel, setShowReturnPanel] = useState(false);
  const [returnQuantities, setReturnQuantities] = useState<Record<string, number>>({});
  const [returnBatch, setReturnBatch] = useState<Record<string, number>>({});
  const [returnMethod, setReturnMethod] = useState<CreditNote['refundMethod']>('cash');
  const [disposition, setDisposition] = useState<NonNullable<CreditNote['disposition']>>('restock');
  const [returnReason, setReturnReason] = useState('');
  const [isIssuingCn, setIsIssuingCn] = useState(false);

  const existingCreditNotes = useLiveQuery<CreditNote[]>(
    () => (invoice?.id ? db.creditNotes.where('originalInvoiceId').equals(invoice.id).toArray() : Promise.resolve([])),
    [invoice?.id]
  ) || [];
  const [isPrinting, setIsPrinting] = useState(false);

  const collections = useLiveQuery(async () => invoice?.customerId && invoice.id ?
    (await settledCredit(invoice.customerId)).get(invoice.id) ?? 0 : 0, [invoice?.id, invoice?.customerId]) ?? 0;
  if (!invoice) return null;
  const due = Math.max(0, invoice.balanceDuePaise - collections - existingCreditNotes
    .filter(note => note.refundMethod === 'khata_credit').reduce((sum, note) => sum + note.totalRefundPaise, 0));
  const refundable = refundablePayment(invoice, existingCreditNotes, collections);
  const method = refundable <= 0 && due ? 'khata_credit' : !due && returnMethod === 'khata_credit' ? 'cash' : returnMethod;
  const returned = existingCreditNotes.flatMap(note => note.items);
  const remaining = (line: Invoice['items'][number]) => Math.max(0, Number((line.quantity -
    returned.filter(item => item.invoiceItemId ? item.invoiceItemId === line.id :
      line.productId ? item.productId === line.productId : item.name === line.name)
      .reduce((sum, item) => sum + item.quantity, 0)).toFixed(6)));
  const fullyReturned = invoice.items.every(line => !remaining(line));

  const handlePrint = async (format?: '80mm' | '58mm' | 'a4') => {
    if (isPrinting) return;
    setIsPrinting(true);
    try {
      const res = await printerService.printInvoice(
        invoice,
        business,
        invoiceSettings,
        printerSettings,
        format
      );
      if (res.message) showToast(res.message, res.success ? 'success' : 'error');
    } catch {
      showToast(tLang('common.print') + ' · ' + tLang('common.error'), 'error');
    } finally {
      setIsPrinting(false);
    }
  };

  const handleDownload = async () => {
    try {
      await downloadInvoicePdf(invoice, business, invoiceSettings);
      showToast(tLang('ui.pdf_downloaded'), 'success');
    } catch {
      showToast(tLang('common.download') + ' · ' + tLang('common.error'), 'error');
    }
  };

  const handleShare = async () => {
    try {
      await shareInvoicePdf(invoice, business, invoiceSettings);
    } catch {
      showToast(tLang('common.share') + ' · ' + tLang('common.error'), 'error');
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelReason.trim()) {
      showToast(tLang('ui.please_state_a_reason_for_cancellation'), 'error');
      return;
    }
    setIsCancelling(true);
    try {
      const changed = await cancelInvoice(invoice, cancelReason, currentUser?.role);
      if (changed) showToast(tLang('notice.invoice_cancelled_and_stock_restored') + ' · ' + invoice.invoiceNumber, 'success');
      else showToast(tLang('ui.invoice_was_already_cancelled'), 'warning');
      setShowCancelPrompt(false);
      onClose();
    } catch {
      showToast(existingCreditNotes.length ? tLang('ui.partial_return_credit_note') : tLang('common.error'), 'error');
    } finally {
      setIsCancelling(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Invoice #${invoice.invoiceNumber}`}
      maxWidth="lg"
    >
      <div className="space-y-4">
        {/* Status banner */}
        <div className="flex items-center justify-between p-3 rounded-lg bg-neutral-100 dark:bg-neutral-850">
          <div className="flex items-center gap-2">
            <span className="text-xs text-neutral-500">{tLang('ui.status')}</span>
            {invoice.status === 'cancelled' ? (
              <Badge variant="danger" size="sm">{tLang('invoices.cancelled')}</Badge>
            ) : due === 0 ? (
              <Badge variant="success" size="sm">{tLang('ui.paid')}</Badge>
            ) : collections > 0 || invoice.paymentStatus === 'partially_paid' ? (
              <Badge variant="warning" size="sm">{tLang('ui.partially_paid')}</Badge>
            ) : (
              <Badge variant="danger" size="sm">{tLang('ui.unpaid')}</Badge>
            )}
          </div>

          <div className="text-xs text-neutral-500 flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5" />
            <span>{invoice.date} {invoice.time}</span>
          </div>
        </div>

        {/* Customer details */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 border border-border rounded-lg text-xs">
          <div>
            <span className="text-neutral-500 flex items-center gap-1">
              <User className="w-3 h-3" /> {tLang('ui.customer')}
            </span>
            <div className="font-semibold text-content mt-0.5">
              {invoice.customerName || 'Walk-in Customer'}
            </div>
            {invoice.customerPhone && <div className="text-neutral-500">{invoice.customerPhone}</div>}
          </div>

          <div>
            <span className="text-neutral-500">{tLang('ui.tax_info')}</span>
            <div className="text-content mt-0.5">
              {invoice.customerGstin ? `GSTIN: ${invoice.customerGstin}` : tLang('return.consumer')}
            </div>
            <div className="text-neutral-500">POS: {invoice.placeOfSupply || business.state}</div>
          </div>
        </div>

        {/* Items Table */}
        <div className="border border-border rounded-lg overflow-hidden">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-surface-subtle border-b border-border text-content-muted">
                <th className="p-2.5">{tLang('ui.item')}</th>
                <th className="p-2.5 text-right">{tLang('ui.qty')}</th>
                <th className="p-2.5 text-right">{tLang('ui.price')}</th>
                <th className="p-2.5 text-right">GST</th>
                <th className="p-2.5 text-right">{tLang('common.total')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {invoice.items.map((it) => (
                <tr key={it.id}>
                  <td className="p-2.5">
                    <div className="font-medium">{it.name}
                        {it.allocations?.map(lot => <small key={lot.batchId} className="block">
                          {lot.batchNumber} · {lot.expiryDate} · {lot.quantity}
                        </small>)}</div>
                    {it.hsnSac && <span className="text-[10px] text-neutral-400">HSN: {it.hsnSac}</span>}
                  </td>
                  <td className="p-2.5 text-right">{it.quantity} {it.unit}</td>
                  <td className="p-2.5 text-right font-medium">₹{formatPaiseToRupeeString(it.unitPricePaise ?? Math.round(it.unitPrice * 100))}</td>
                  <td className="p-2.5 text-right">{it.gstRate}%</td>
                  <td className="p-2.5 text-right font-semibold">{formatCurrency(it.lineTotalPaise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totals Breakdown */}
        <div className="p-3 bg-surface-subtle rounded-lg space-y-1 text-xs">
          <div className="flex justify-between">
            <span className="text-neutral-500">{tLang('ui.taxable_amount')}</span>
            <span className="font-semibold">{formatCurrency(invoice.taxableTotalPaise)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-neutral-500">{tLang('ui.total_tax_gst')}</span>
            <span className="font-semibold">{formatCurrency(invoice.taxTotalPaise)}</span>
          </div>
          {invoice.roundOffPaise !== 0 && (
            <div className="flex justify-between">
              <span className="text-neutral-500">{tLang('ui.round_off')}</span>
              <span className="font-semibold">
                {invoice.roundOffPaise > 0 ? '+' : ''}{formatCurrency(invoice.roundOffPaise)}
              </span>
            </div>
          )}
          <div className="flex justify-between text-sm font-bold pt-2 border-t border-border text-accent">
            <span>{tLang('ui.grand_total')}</span>
            <span className="font-bold">{formatCurrency(invoice.grandTotalPaise)}</span>
          </div>
          <div className="flex justify-between text-xs pt-1">
            <span className="text-neutral-500">{tLang('ui.paid_amount')}</span>
            <span className="font-medium">{formatCurrency(invoice.totalPaidPaise)}</span>
          </div>
          {due > 0 && (
            <div className="flex justify-between text-xs font-semibold text-rose-600">
              <span>{tLang('ui.balance_due')}</span>
              <span className="font-bold">{formatCurrency(due)}</span>
            </div>
          )}
        </div>

        {/* Actions Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border">
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="xs"
              onClick={() => handlePrint('80mm')}
              disabled={isPrinting}
              title={tLang('ui.80mm_thermal_receipt')}
            >
              <Printer className="w-3.5 h-3.5 mr-1" />
              <span>{tLang('ui.80mm')}</span>
            </Button>
            <Button
              variant="outline"
              size="xs"
              onClick={() => handlePrint('58mm')}
              disabled={isPrinting}
              title={tLang('ui.58mm_pocket_thermal')}
            >
              <Printer className="w-3.5 h-3.5 mr-1" />
              <span>{tLang('ui.58mm')}</span>
            </Button>
            <Button
              variant="outline"
              size="xs"
              onClick={() => handlePrint('a4')}
              disabled={isPrinting}
              title={tLang('ui.a4_gst_tax_invoice')}
            >
              <Printer className="w-3.5 h-3.5 mr-1" />
              <span>{tLang('ui.a4_print')}</span>
            </Button>
            <Button
              variant="outline"
              size="xs"
              onClick={() => printDeliveryChallan(invoice, business)}
              title={tLang('ui.print_delivery_challan_quantities_only')}
            >
              <Printer className="w-3.5 h-3.5 mr-1" />
              <span>{tLang('ui.challan')}</span>
            </Button>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="xs"
              onClick={() => shareInvoiceViaWhatsApp(invoice, business, invoiceSettings)}
              className="text-emerald-700 dark:text-emerald-400 border-emerald-300 dark:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
              title={tLang('ui.share_via_whatsapp')}
            >
              <Share2 className="w-3.5 h-3.5 mr-1 text-emerald-600" />
              <span>WhatsApp</span>
            </Button>
            <Button variant="outline" size="xs" onClick={handleDownload}>
              <FileDown className="w-3.5 h-3.5 mr-1" />
              <span>PDF</span>
            </Button>
            <Button variant="outline" size="xs" onClick={handleShare}>
              <Share2 className="w-3.5 h-3.5 mr-1" />
              <span>{tLang('common.share')}</span>
            </Button>
            <Button
              variant="outline"
              size="xs"
              onClick={() => {
                onDuplicate(invoice);
                onClose();
              }}
              title={tLang('ui.copy_items_into_new_bill')}
            >
              <Copy className="w-3.5 h-3.5 mr-1" />
              <span>{tLang('invoices.duplicate')}</span>
            </Button>
          </div>
        </div>

        {/* Existing Credit Notes for this Invoice */}
        {existingCreditNotes.length > 0 && (
          <div className="p-3 rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/20 space-y-1.5 text-xs">
            <span className="font-bold text-amber-800 dark:text-amber-300 block">
              {tLang('ui.credit_notes_issued')}{existingCreditNotes.length})
            </span>
            {existingCreditNotes.map((cn) => (
              <div key={cn.id} className="flex items-center justify-between text-neutral-700 dark:text-neutral-300">
                <span>{cn.creditNoteNumber} · {tLang('return.' + (cn.disposition ?? 'restock'))} • {cn.date} ({cn.reason})</span>
                <span className="font-bold">-{formatCurrency(cn.totalRefundPaise)}</span>
              </div>
            ))}
          </div>
        )}

        {/* Cancellation & Partial Return Section */}
        {invoice.status !== 'cancelled' && (
          <div className="pt-2 border-t border-border space-y-3">
            {!canReturn && <p className="text-xs text-content-muted">{tLang('manager.required')}</p>}
            {!showCancelPrompt && !showReturnPanel && (
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={!canReturn || fullyReturned} onClick={() => setShowReturnPanel(true)}
                  className="text-xs text-amber-700 dark:text-amber-400 hover:underline flex items-center gap-1 font-medium"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{tLang('ui.partial_return_credit_note')}{fullyReturned && ' · 0'}</span>
                </button>
                <button
                  type="button"
                  disabled={!canCancel || collections > 0 || existingCreditNotes.length > 0} onClick={() => setShowCancelPrompt(true)}
                  className="text-xs text-rose-600 dark:text-rose-400 hover:underline flex items-center gap-1"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>{tLang('invoices.cancel_invoice')}</span>
                </button>
              </div>
            )}

            {canReturn && showReturnPanel && (
              <div className="p-3 bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-lg space-y-2.5 text-xs">
                <span className="font-semibold text-amber-900 dark:text-amber-200 block">
                  {tLang('ui.select_quantities_to_return_credit_note')}
                </span>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {invoice.items.map((it) => (
                    <div key={it.id} className="flex flex-wrap items-center justify-between gap-2">
                      <span className="truncate flex-1 text-content">
                        {it.name} {tLang('ui.billed')} {it.quantity} {it.unit})
                      </span>
                      {it.allocations?.length ? <select className="order-last w-full rounded border border-border bg-surface p-2"
                        aria-label={tLang('service.batch') + ' ' + it.name}
                        value={returnBatch[it.id] ?? (it.allocations.length === 1 ? it.allocations[0].batchId : '')}
                        onChange={e => setReturnBatch(prev => ({ ...prev, [it.id]: Number(e.target.value) }))}>
                        <option value="">{tLang('service.batch')}</option>
                        {it.allocations.map(a => <option key={a.batchId} value={a.batchId}>
                          {a.batchNumber} · {a.expiryDate} · {Number((a.quantity * it.quantity / it.stockQuantitySold!).toFixed(4))} {it.unit}
                        </option>)}
                      </select> : null}
                      <input
                        type="number"
                        min="0"
                        aria-label={tLang('ui.quantity') + ' ' + it.name}
                        disabled={!remaining(it)} max={remaining(it)}
                        step="any"
                        placeholder="0"
                        value={returnQuantities[it.id] || ''}
                        onChange={(e) =>
                          setReturnQuantities((prev) => ({
                            ...prev,
                            [it.id]: Math.min(remaining(it), Math.max(0, parseFloat(e.target.value) || 0)),
                          }))
                        }
                        className="w-20 h-7 px-2 rounded border border-amber-300 dark:border-amber-800 bg-surface-raised text-content text-right"
                      />
                    </div>
                  ))}
                </div>
                <label className="block font-medium">{tLang('return.stock')}
                  <select className="mt-1 block w-full rounded border border-border bg-surface-raised p-2"
                    value={disposition} onChange={e => setDisposition(e.target.value as typeof disposition)}>
                    {(['restock', 'damaged', 'quarantine'] as const).map(value =>
                      <option key={value} value={value}>{tLang('return.' + value)}</option>)}
                  </select>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    aria-label={tLang('return.method')}
                    value={method}
                    onChange={(e) => setReturnMethod(e.target.value as CreditNote['refundMethod'])}
                    className="h-8 px-2 rounded border border-amber-300 dark:border-amber-800 bg-surface-raised text-content"
                  >
                    <option disabled={refundable <= 0} value="cash">{tLang('ui.cash_refund')}</option>
                    <option disabled={refundable <= 0} value="upi">{tLang('ui.upi_refund')}</option>
                    {due > 0 && invoice.customerId && <option value="khata_credit">{tLang('ui.adjust_in_customer_khata')}</option>}
                    <option disabled={refundable <= 0} value="other">{tLang('ui.other')}</option>
                  </select>
                  <input
                    type="text"
                    placeholder={tLang('ui.return_reason_e_g_damaged')}
                    value={returnReason}
                    onChange={(e) => setReturnReason(e.target.value)}
                    className="h-8 px-2 rounded border border-amber-300 dark:border-amber-800 bg-surface-raised text-content"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="ghost" size="xs" onClick={() => setShowReturnPanel(false)}>
                    {tLang('btn.back')}
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="xs"
                    disabled={isIssuingCn || fullyReturned || (!due && refundable <= 0) ||
                      invoice.items.some(it => returnQuantities[it.id] > 0 && (it.allocations?.length ?? 0) > 1 && !returnBatch[it.id]) ||
                      !invoice.items.some(it => returnQuantities[it.id] > 0) || invoice.items.some(it => returnQuantities[it.id] > remaining(it))}
                    onClick={async () => {
                      setIsIssuingCn(true);
                      try {
                        const returnLines = Object.entries(returnQuantities)
                          .filter(([, q]) => q > 0)
                          .map(([itemId, quantity]) => ({ itemId, quantity, batchId: returnBatch[itemId] }));
                        const cn = await issueCreditNote({
                          actorRole: currentUser?.role,
                          requireManager: securitySettings.requireManagerForRefunds,
                          invoice,
                          returnLines,
                          disposition, refundMethod: method,
                          reason: returnReason,
                        });
                        showToast(`${tLang('notice.credit_note_issued')}: ${cn.creditNoteNumber} · ${formatCurrency(cn.totalRefundPaise)}`, 'success');
                        setShowReturnPanel(false);
                        setDisposition('restock');
                        setReturnQuantities({});
                        setReturnBatch({});
                        setReturnReason('');
                      } catch (err: any) {
                        showToast(err.message?.startsWith('Refund exceeds') ? tLang('return.limit') : tLang('service.changed'), 'error');
                      } finally {
                        setIsIssuingCn(false);
                      }
                    }}
                  >
                    {isIssuingCn ? tLang('ui.processing') : tLang('return.issue')}
                  </Button>
                </div>
              </div>
            )}

            {canCancel && showCancelPrompt && (
              <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-lg space-y-2">
                <span className="text-xs font-semibold text-rose-800 dark:text-rose-300 block">
                  {tLang('btn.confirm')} {tLang('invoices.cancel_invoice')}
                </span>
                <p className="text-[11px] text-rose-600 dark:text-rose-400">
                  {tLang('ui.this_will_mark_the_invoice_as_cancelled_and_a')}
                </p>
                <input
                  type="text"
                  placeholder={tLang('common.reason')}
                  className="w-full text-xs h-8 px-2 rounded border border-rose-300 dark:border-rose-800 bg-surface-raised text-content"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                />
                <div className="flex items-center justify-end gap-2 pt-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => setShowCancelPrompt(false)}
                  >
                    {tLang('btn.back')}
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    size="xs"
                    disabled={isCancelling || !cancelReason.trim()}
                    onClick={handleConfirmCancel}
                  >
                    {isCancelling ? tLang('common.loading') : tLang('btn.confirm')}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
};
