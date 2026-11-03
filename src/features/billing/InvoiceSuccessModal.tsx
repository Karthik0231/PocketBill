import React, { useState } from 'react';
import { BusinessProfile, Invoice, InvoiceSettings, PrinterSettings, DEFAULT_PRINTER_SETTINGS } from '@/types/models';
import { formatCurrency } from '@/lib/calculations/money';
import { printerService } from '@/lib/printing/printer-service';
import { downloadInvoicePdf, shareInvoicePdf } from '@/lib/printing/pdf-generator';
import { shareInvoiceViaWhatsApp } from '@/lib/export/whatsapp-share';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import {
  CheckCircle2,
  Printer,
  FileDown,
  Share2,
  PlusCircle,
  Loader2,
} from 'lucide-react';
import { useToast } from '@/context/ToastContext';

interface InvoiceSuccessModalProps {
  isOpen: boolean;
  onClose: () => void;
  invoice: Invoice | null;
  business: BusinessProfile;
  invoiceSettings: InvoiceSettings;
  printerSettings?: PrinterSettings;
  onNewBill: () => void;
}

export const InvoiceSuccessModal: React.FC<InvoiceSuccessModalProps> = ({
  isOpen,
  onClose,
  invoice,
  business,
  invoiceSettings,
  printerSettings = DEFAULT_PRINTER_SETTINGS,
  onNewBill,
}) => {
  const { showToast } = useToast();
  const [isPrinting, setIsPrinting] = useState(false);
  if (!invoice) return null;

  const defaultWidth = printerSettings.paperWidth || '80mm';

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
    } catch (e: any) {
      showToast('Print failed: ' + e.message, 'error');
    } finally {
      setIsPrinting(false);
    }
  };

  const handleDownload = async () => {
    try {
      await downloadInvoicePdf(invoice, business, invoiceSettings);
      showToast('PDF downloaded successfully', 'success');
    } catch (e: any) {
      showToast('PDF generation failed: ' + e.message, 'error');
    }
  };

  const handleShare = async () => {
    try {
      await shareInvoicePdf(invoice, business, invoiceSettings);
    } catch (e: any) {
      showToast('Share failed: ' + e.message, 'error');
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Invoice Finalized Successfully" maxWidth="sm">
      <div className="space-y-4 text-center">
        <div className="w-14 h-14 bg-emerald-100 dark:bg-emerald-950/80 rounded-full flex items-center justify-center mx-auto text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="w-8 h-8" />
        </div>

        <div>
          <span className="text-xs uppercase tracking-wider text-neutral-500 font-semibold block">
            Invoice Number
          </span>
          <h3 className="text-xl font-bold tracking-tight text-[#162d24] dark:text-emerald-400">
            {invoice.invoiceNumber}
          </h3>
          <div className="text-2xl font-bold tracking-tight text-neutral-900 dark:text-neutral-100 mt-1">
            {formatCurrency(invoice.grandTotalPaise)}
          </div>
          <p className="text-xs text-neutral-500 mt-1">
            {invoice.customerName || 'Walk-in Customer'} • {invoice.payments.map((p) => p.method.toUpperCase()).join(', ')}
          </p>
        </div>

        {/* 1-Tap Primary Print Button */}
        <div className="pt-2">
          <Button
            variant="primary"
            size="md"
            fullWidth
            onClick={() => handlePrint()}
            disabled={isPrinting}
            className="flex items-center justify-center gap-2 h-11 text-sm font-bold shadow-sm"
          >
            {isPrinting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Printing Receipt...</span>
              </>
            ) : (
              <>
                <Printer className="w-4 h-4" />
                <span>Print Receipt ({defaultWidth.toUpperCase()})</span>
                {printerService.getStatus() === 'connected' && (
                  <span className="text-[10px] bg-emerald-600/60 px-1.5 py-0.5 rounded font-normal ml-1">
                    Direct
                  </span>
                )}
              </>
            )}
          </Button>
        </div>

        {/* Alternative Size Options */}
        <div className="border-t border-neutral-200 dark:border-neutral-800 pt-3 space-y-1.5">
          <span className="text-[11px] font-medium text-neutral-500 block text-left">
            Other Print Formats:
          </span>
          <div className="grid grid-cols-3 gap-2">
            <button
              onClick={() => handlePrint('80mm')}
              disabled={isPrinting}
              className="flex flex-col items-center justify-center p-2 rounded-lg border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors disabled:opacity-50"
            >
              <span className="text-xs font-semibold">80mm POS</span>
              <span className="text-[9px] text-neutral-400">Counter</span>
            </button>

            <button
              onClick={() => handlePrint('58mm')}
              disabled={isPrinting}
              className="flex flex-col items-center justify-center p-2 rounded-lg border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors disabled:opacity-50"
            >
              <span className="text-xs font-semibold">58mm Pocket</span>
              <span className="text-[9px] text-neutral-400">Mobile</span>
            </button>

            <button
              onClick={() => handlePrint('a4')}
              disabled={isPrinting}
              className="flex flex-col items-center justify-center p-2 rounded-lg border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors disabled:opacity-50"
            >
              <span className="text-xs font-semibold">A4 Full Bill</span>
              <span className="text-[9px] text-neutral-400">Tax Invoice</span>
            </button>
          </div>
        </div>

        {/* PDF & Share */}
        <div className="space-y-2 pt-1">
          <Button
            variant="outline"
            size="sm"
            fullWidth
            onClick={() => shareInvoiceViaWhatsApp(invoice, business, invoiceSettings)}
            className="flex items-center justify-center gap-1.5 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 bg-emerald-50/50 dark:bg-emerald-950/30 hover:bg-emerald-100 font-semibold"
          >
            <Share2 className="w-4 h-4 text-emerald-600" />
            <span>Share Bill on WhatsApp</span>
          </Button>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              fullWidth
              onClick={handleDownload}
              className="flex items-center gap-1.5"
            >
              <FileDown className="w-4 h-4" />
              <span>Download PDF</span>
            </Button>

            <Button
              variant="outline"
              size="sm"
              fullWidth
              onClick={handleShare}
              className="flex items-center gap-1.5"
            >
              <Share2 className="w-4 h-4" />
              <span>Share</span>
            </Button>
          </div>
        </div>

        <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800">
          <Button variant="primary" size="md" fullWidth onClick={onNewBill}>
            <PlusCircle className="w-4 h-4 mr-2" />
            <span>Start Next Bill</span>
          </Button>
        </div>
      </div>
    </Modal>
  );
};
