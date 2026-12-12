import React, { useState } from 'react';
import { BusinessProfile, Invoice, InvoiceSettings, PrinterSettings, DEFAULT_PRINTER_SETTINGS } from '@/types/models';
import { formatCurrency, formatPaiseToRupeeString } from '@/lib/calculations/money';
import { printReceipt } from '@/lib/printing/receipt-templates';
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
} from 'lucide-react';

interface InvoiceDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  invoice: Invoice | null;
  business: BusinessProfile;
  invoiceSettings: InvoiceSettings;
  printerSettings?: PrinterSettings;
  onDuplicate: (invoice: Invoice) => void;
  onCancelInvoice: (invoice: Invoice, reason: string) => Promise<void>;
}

export const InvoiceDetailModal: React.FC<InvoiceDetailModalProps> = ({
  isOpen,
  onClose,
  invoice,
  business,
  invoiceSettings,
  printerSettings = DEFAULT_PRINTER_SETTINGS,
  onDuplicate,
  onCancelInvoice,
}) => {
  const { showToast } = useToast();
  const { t: tLang } = useTranslation();
  const [cancelReason, setCancelReason] = useState('');
  const [showCancelPrompt, setShowCancelPrompt] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);

  if (!invoice) return null;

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
    } catch (err: any) {
      showToast('Print failed: ' + err.message, 'error');
    } finally {
      setIsPrinting(false);
    }
  };

  const handleDownload = async () => {
    try {
      await downloadInvoicePdf(invoice, business, invoiceSettings);
      showToast('PDF downloaded', 'success');
    } catch (e: any) {
      showToast('Download error: ' + e.message, 'error');
    }
  };

  const handleShare = async () => {
    try {
      await shareInvoicePdf(invoice, business, invoiceSettings);
    } catch (e: any) {
      showToast('Share error: ' + e.message, 'error');
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelReason.trim()) {
      showToast('Please state a reason for cancellation', 'error');
      return;
    }
    setIsCancelling(true);
    try {
      await onCancelInvoice(invoice, cancelReason);
      setShowCancelPrompt(false);
      onClose();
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
            <span className="text-xs text-neutral-500">Status:</span>
            {invoice.status === 'cancelled' ? (
              <Badge variant="danger" size="sm">Cancelled</Badge>
            ) : invoice.paymentStatus === 'paid' ? (
              <Badge variant="success" size="sm">Paid</Badge>
            ) : invoice.paymentStatus === 'partially_paid' ? (
              <Badge variant="warning" size="sm">Partially Paid</Badge>
            ) : (
              <Badge variant="danger" size="sm">Unpaid</Badge>
            )}
          </div>

          <div className="text-xs text-neutral-500 flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5" />
            <span>{invoice.date} {invoice.time}</span>
          </div>
        </div>

        {/* Customer details */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 border border-neutral-200 dark:border-neutral-800 rounded-lg text-xs">
          <div>
            <span className="text-neutral-500 flex items-center gap-1">
              <User className="w-3 h-3" /> Customer:
            </span>
            <div className="font-semibold text-neutral-900 dark:text-neutral-100 mt-0.5">
              {invoice.customerName || 'Walk-in Customer'}
            </div>
            {invoice.customerPhone && <div className="text-neutral-500">{invoice.customerPhone}</div>}
          </div>

          <div>
            <span className="text-neutral-500">Tax Info:</span>
            <div className="text-neutral-900 dark:text-neutral-100 mt-0.5">
              {invoice.customerGstin ? `GSTIN: ${invoice.customerGstin}` : 'Consumer (Unregistered)'}
            </div>
            <div className="text-neutral-500">POS: {invoice.placeOfSupply || business.state}</div>
          </div>
        </div>

        {/* Items Table */}
        <div className="border border-neutral-200 dark:border-neutral-800 rounded-lg overflow-hidden">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-neutral-50 dark:bg-neutral-850 border-b border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400">
                <th className="p-2.5">Item</th>
                <th className="p-2.5 text-right">Qty</th>
                <th className="p-2.5 text-right">Price</th>
                <th className="p-2.5 text-right">GST</th>
                <th className="p-2.5 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {invoice.items.map((it) => (
                <tr key={it.id}>
                  <td className="p-2.5">
                    <div className="font-medium">{it.name}</div>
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
        <div className="p-3 bg-neutral-50 dark:bg-neutral-850 rounded-lg space-y-1 text-xs">
          <div className="flex justify-between">
            <span className="text-neutral-500">Taxable Amount:</span>
            <span className="font-semibold">{formatCurrency(invoice.taxableTotalPaise)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-neutral-500">Total Tax (GST):</span>
            <span className="font-semibold">{formatCurrency(invoice.taxTotalPaise)}</span>
          </div>
          {invoice.roundOffPaise !== 0 && (
            <div className="flex justify-between">
              <span className="text-neutral-500">Round Off:</span>
              <span className="font-semibold">
                {invoice.roundOffPaise > 0 ? '+' : ''}{formatCurrency(invoice.roundOffPaise)}
              </span>
            </div>
          )}
          <div className="flex justify-between text-sm font-bold pt-2 border-t border-neutral-200 dark:border-neutral-700 text-[#162d24] dark:text-emerald-400">
            <span>Grand Total:</span>
            <span className="font-bold">{formatCurrency(invoice.grandTotalPaise)}</span>
          </div>
          <div className="flex justify-between text-xs pt-1">
            <span className="text-neutral-500">Paid Amount:</span>
            <span className="font-medium">{formatCurrency(invoice.totalPaidPaise)}</span>
          </div>
          {invoice.balanceDuePaise > 0 && (
            <div className="flex justify-between text-xs font-semibold text-rose-600">
              <span>Balance Due:</span>
              <span className="font-bold">{formatCurrency(invoice.balanceDuePaise)}</span>
            </div>
          )}
        </div>

        {/* Actions Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-200 dark:border-neutral-800">
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="xs"
              onClick={() => handlePrint('80mm')}
              disabled={isPrinting}
              title="80mm Thermal Receipt"
            >
              <Printer className="w-3.5 h-3.5 mr-1" />
              <span>80mm</span>
            </Button>
            <Button
              variant="outline"
              size="xs"
              onClick={() => handlePrint('58mm')}
              disabled={isPrinting}
              title="58mm Pocket Thermal"
            >
              <Printer className="w-3.5 h-3.5 mr-1" />
              <span>58mm</span>
            </Button>
            <Button
              variant="outline"
              size="xs"
              onClick={() => handlePrint('a4')}
              disabled={isPrinting}
              title="A4 GST Tax Invoice"
            >
              <Printer className="w-3.5 h-3.5 mr-1" />
              <span>A4 Print</span>
            </Button>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="xs"
              onClick={() => shareInvoiceViaWhatsApp(invoice, business, invoiceSettings)}
              className="text-emerald-700 dark:text-emerald-400 border-emerald-300 dark:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
              title="Share via WhatsApp"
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
              title="Copy items into new bill"
            >
              <Copy className="w-3.5 h-3.5 mr-1" />
              <span>{tLang('invoices.duplicate')}</span>
            </Button>
          </div>
        </div>

        {/* Cancellation Section */}
        {invoice.status !== 'cancelled' && (
          <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800">
            {!showCancelPrompt ? (
              <button
                type="button"
                onClick={() => setShowCancelPrompt(true)}
                className="text-xs text-rose-600 dark:text-rose-400 hover:underline flex items-center gap-1"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>{tLang('invoices.cancel_invoice')}</span>
              </button>
            ) : (
              <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-lg space-y-2">
                <span className="text-xs font-semibold text-rose-800 dark:text-rose-300 block">
                  {tLang('btn.confirm')} {tLang('invoices.cancel_invoice')}
                </span>
                <p className="text-[11px] text-rose-600 dark:text-rose-400">
                  This will mark the invoice as cancelled and automatically return all billed quantities back to stock.
                </p>
                <input
                  type="text"
                  placeholder={tLang('common.reason')}
                  className="w-full text-xs h-8 px-2 rounded border border-rose-300 dark:border-rose-800 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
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
