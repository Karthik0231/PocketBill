import { useTranslation } from '@/lib/i18n/i18n-context';
import React, { useState, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/database/db';
import {
  Printer,
  Bluetooth,
  Usb,
  Monitor,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Settings2,
  FileText,
  Sparkles,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Eye,
  Loader2,
  Activity,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { AppSettings, PrinterPaperWidth, PrinterSettings } from '@/types/models';
import { printerService, PrinterConnectionStatus } from '@/lib/printing/printer-service';
import { generatePrinterDoctorTestBytes } from '@/lib/printing/indic-rasterizer';
import { PrinterConnectionWizardModal } from './PrinterConnectionWizardModal';
import { useToast } from '@/context/ToastContext';

interface PrinterSetupSectionProps {
  settings: AppSettings;
  onUpdatePrinterSettings: (newPrinterSettings: PrinterSettings) => Promise<void>;
}

export const PrinterSetupSection: React.FC<PrinterSetupSectionProps> = ({
  settings,
  onUpdatePrinterSettings,
}) => {
  const { t: uiText } = useTranslation();
  const { showToast } = useToast();
  const printer = React.useMemo<PrinterSettings>(() => settings.printer || {
    printerName: 'System Default Printer',
    connectionType: 'system',
    paperWidth: '80mm',
    layout: 'standard',
    showLogo: true,
    showBusinessName: true,
    showContactDetails: true,
    showGstin: true,
    showTaxBreakdown: true,
    showInvoiceNumber: true,
    showCustomerDetails: true,
    showQrCode: true,
    footerMessage: 'Thank you for your business! Please visit again.',
    fontSize: 'medium',
    lineSpacing: 'normal',
    autoCut: true,
    autoPrintOnFinalize: false,
  }, [settings.printer]);

  const [formData, setFormData] = useState<PrinterSettings>(printer);
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<PrinterConnectionStatus>(printerService.getStatus());
  const [isTestPrinting, setIsTestPrinting] = useState(false);
  const [showLivePreview, setShowLivePreview] = useState(false);
  const [expandedFaq, setExpandedFaq] = useState<string | null>(null);
  const failedPrintJobs = useLiveQuery(() => db.printQueue.where('status').equals('failed').toArray(), []) || [];

  useEffect(() => {
    setFormData(printer);
  }, [printer]);

  useEffect(() => {
    const unsub = printerService.onStatusChange((status) => {
      setConnectionStatus(status);
    });
    return unsub;
  }, []);

  const handleChange = <K extends keyof PrinterSettings>(key: K, value: PrinterSettings[K]) => {
    const next = { ...formData, [key]: value };
    setFormData(next);
    onUpdatePrinterSettings(next);
  };

  const handleTestPrint = async () => {
    setIsTestPrinting(true);
    try {
      const res = await printerService.printTestReceipt(settings.business, formData);
      showToast(res.message, 'success');
    } catch (err: any) {
      showToast(`${uiText('notice.test_print_failed')}: ${err.message}`, 'error');
    } finally {
      setIsTestPrinting(false);
    }
  };

  const handlePrinterDoctor = async () => {
    setIsTestPrinting(true);
    try {
      const paperWidth = formData.paperWidth === '58mm' ? '58mm' : '80mm';
      const testBytes = generatePrinterDoctorTestBytes(paperWidth);
      if (connectionStatus === 'connected') {
        const sent = await printerService.sendRawBytes(testBytes);
        if (sent) {
          showToast(uiText('ui.printer_doctor_diagnostic_print_sent_to_hardw'), 'success');
        } else {
          showToast(uiText('ui.printer_doctor_unable_to_send_bytes_to_printe'), 'error');
        }
      } else {
        const res = await printerService.printTestReceipt(settings.business, formData);
        showToast(uiText('ui.printer_doctor_system_printer_verified_ok'), 'success');
      }
    } catch (err: any) {
      showToast(`${uiText('notice.printer_diagnostics_failed')}: ${err.message}`, 'error');
    } finally {
      setIsTestPrinting(false);
    }
  };

  const handleDisconnect = async () => {
    await printerService.disconnect();
    showToast(uiText('ui.printer_disconnected'), 'info');
  };

  return (
    <div className="space-y-6">
      {/* 1. Hardware Status Card */}
      <div className="bg-surface-raised border border-border rounded-xl p-4 sm:p-5 shadow-sm">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-brand-50 dark:bg-brand-950 flex items-center justify-center text-brand-600 dark:text-brand-400 shrink-0">
              {formData.connectionType === 'bluetooth' ? (
                <Bluetooth className="w-6 h-6" />
              ) : formData.connectionType === 'usb' ? (
                <Usb className="w-6 h-6" />
              ) : (
                <Printer className="w-6 h-6" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-content">
                  {printerService.getActiveDeviceName() || formData.printerName || 'Default Printer'}
                </h3>
                {connectionStatus === 'connected' ? (
                  <Badge variant="success" size="xs">{uiText('ui.connected')}</Badge>
                ) : connectionStatus === 'connecting' ? (
                  <Badge variant="brand" size="xs">{uiText('ui.connecting')}</Badge>
                ) : connectionStatus === 'searching' ? (
                  <Badge variant="brand" size="xs">{uiText('ui.searching')}</Badge>
                ) : connectionStatus === 'error' ? (
                  <Badge variant="danger" size="xs">{uiText('ui.disconnected_error')}</Badge>
                ) : (
                  <Badge variant="neutral" size="xs">
                    {formData.connectionType === 'system' ? 'System Print Ready' : 'Not Connected'}
                  </Badge>
                )}
              </div>
              <div className="flex items-center gap-2 text-xs text-neutral-500 mt-1">
                <span>{uiText('ui.mode')} <strong className="text-neutral-700 dark:text-neutral-300 capitalize">{formData.connectionType}</strong></span>
                <span>•</span>
                <span>{uiText('ui.width')} <strong className="text-neutral-700 dark:text-neutral-300">{formData.paperWidth}</strong></span>
                <span>•</span>
                <span>{uiText('ui.auto_cut')} <strong className="text-neutral-700 dark:text-neutral-300">{formData.autoCut ? 'Yes' : 'No'}</strong></span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {connectionStatus === 'connected' ? (
              <Button size="xs" variant="outline" onClick={handleDisconnect}>
                {uiText('ui.disconnect')}
              </Button>
            ) : null}

            <Button
              size="xs"
              variant="outline"
              onClick={handlePrinterDoctor}
              disabled={isTestPrinting}
              className="border-border-strong"
              title={uiText('ui.print_self_test_diagnostics_barcode_alignment')}
            >
              <Activity className="w-3.5 h-3.5 mr-1.5 text-blue-500" />
              {uiText('ui.printer_doctor')}
            </Button>

            <Button
              size="xs"
              variant="outline"
              onClick={handleTestPrint}
              disabled={isTestPrinting}
              className="border-border-strong"
            >
              {isTestPrinting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                  {uiText('ui.printing')}
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5 mr-1.5 text-amber-500" />
                  {uiText('ui.test_print')}
                </>
              )}
            </Button>

            <Button
              size="xs"
              variant="primary"
              onClick={() => setIsWizardOpen(true)}
            >
              <Settings2 className="w-3.5 h-3.5 mr-1.5" />
              {uiText('ui.easy_connection_wizard')}
            </Button>
          </div>
        </div>
      </div>

      {/* 2. Paper Width & Layout Preferences */}
      <div className="bg-surface-raised border border-border rounded-xl p-4 sm:p-5 shadow-sm space-y-5">
        <div>
          <h4 className="text-sm font-bold text-content flex items-center gap-2">
            <FileText className="w-4 h-4 text-brand-600" />
            {uiText('ui.receipt_paper_size_layout')}
          </h4>
          <p className="text-xs text-neutral-500 mt-0.5">
            {uiText('ui.select_your_receipt_paper_width_output_automa')}
          </p>
        </div>

        {/* Paper Width Pills */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            { id: '58mm', title: uiText('ui.58mm_pocket_thermal'), desc: '2-inch roll (32 chars) • Mobile & Bluetooth POS' },
            { id: '80mm', title: uiText('ui.80mm_counter_pos'), desc: '3-inch roll (48 chars) • Supermarket & Kirana standard' },
            { id: 'a4', title: uiText('ui.a4_full_tax_invoice'), desc: 'Full sheet page • Office laser & inkjet printers' },
          ].map((w) => (
            <button
              key={w.id}
              type="button"
              onClick={() => handleChange('paperWidth', w.id as PrinterPaperWidth)}
              className={`p-3.5 rounded-xl border text-left transition-all ${
                formData.paperWidth === w.id
                  ? 'border-brand-600 bg-brand-50/50 dark:bg-brand-950/30 ring-1 ring-brand-500 font-semibold'
                  : 'border-border hover:border-neutral-300'
              }`}
            >
              <div className="text-xs font-bold text-content">{w.title}</div>
              <div className="text-[11px] text-neutral-500 mt-1 font-normal leading-relaxed">{w.desc}</div>
            </button>
          ))}
        </div>

        {/* Layout Density & Font Size */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-border">
          <div>
            <label className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 block mb-1.5">
              {uiText('ui.receipt_content_density')}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'standard', label: uiText('table.normal') },
                { id: 'compact', label: uiText('table.compact') },
                { id: 'detailed', label: uiText('ui.detailed') },
              ].map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => handleChange('layout', l.id as any)}
                  className={`py-1.5 px-2 rounded-lg text-xs font-medium border text-center transition-all ${
                    formData.layout === l.id
                      ? 'border-brand-600 bg-brand-50 dark:bg-brand-950/40 text-brand-700 dark:text-brand-300 font-semibold'
                      : 'border-border text-content-muted'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 block mb-1.5">
              {uiText('ui.receipt_font_size')}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'small', label: uiText('ui.small_tighter') },
                { id: 'medium', label: uiText('ui.medium_standard') },
                { id: 'large', label: uiText('ui.large_clearer') },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => handleChange('fontSize', f.id as any)}
                  className={`py-1.5 px-2 rounded-lg text-xs font-medium border text-center transition-all ${
                    formData.fontSize === f.id
                      ? 'border-brand-600 bg-brand-50 dark:bg-brand-950/40 text-brand-700 dark:text-brand-300 font-semibold'
                      : 'border-border text-content-muted'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 3. Receipt Information Visibility Toggles */}
      <div className="bg-surface-raised border border-border rounded-xl p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="text-sm font-bold text-content">
              {uiText('ui.receipt_header_field_toggles')}
            </h4>
            <p className="text-xs text-neutral-500 mt-0.5">
              {uiText('ui.customize_which_details_print_on_customer_bil')}
            </p>
          </div>
          <Button
            size="xs"
            variant="outline"
            onClick={() => setShowLivePreview(!showLivePreview)}
          >
            <Eye className="w-3.5 h-3.5 mr-1" />
            {showLivePreview ? 'Hide Preview' : 'Preview Live Receipt'}
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 text-xs">
          {[
            { key: 'showBusinessName', label: uiText('ui.store_business_name') },
            { key: 'showContactDetails', label: uiText('ui.phone_store_address') },
            { key: 'showGstin', label: uiText('ui.gstin_state_code') },
            { key: 'showInvoiceNumber', label: uiText('ui.invoice_timestamp') },
            { key: 'showCustomerDetails', label: uiText('ui.customer_name_phone') },
            { key: 'showTaxBreakdown', label: uiText('ui.tax_gst_breakdown') },
            { key: 'showQrCode', label: uiText('ui.payment_upi_qr_code') },
            { key: 'autoCut', label: uiText('ui.auto_paper_cut_hardware') },
            { key: 'cashDrawerKick', label: uiText('ui.cash_drawer_kick_pulse') },
            { key: 'autoPrintOnFinalize', label: uiText('ui.auto_print_upon_bill_finalize') },
          ].map((item) => (
            <label
              key={item.key}
              className="flex items-center justify-between p-3 rounded-lg border border-border hover:bg-neutral-50 dark:hover:bg-neutral-850 cursor-pointer"
            >
              <span className="font-medium text-neutral-700 dark:text-neutral-300">{item.label}</span>
              <input
                type="checkbox"
                checked={!!formData[item.key as keyof PrinterSettings]}
                onChange={(e) => handleChange(item.key as keyof PrinterSettings, e.target.checked as any)}
                className="w-4 h-4 rounded text-brand-600 focus:ring-brand-500"
              />
            </label>
          ))}
        </div>

        {/* Footer text */}
        <div className="pt-2">
          <label className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 block mb-1">
            {uiText('ui.receipt_footer_message')}
          </label>
          <input
            type="text"
            value={formData.footerMessage}
            onChange={(e) => handleChange('footerMessage', e.target.value)}
            placeholder={uiText('ui.thank_you_for_your_business_please_visit_agai')}
            className="w-full text-xs h-9 px-3 rounded-lg border border-border-strong bg-surface-raised"
          />
        </div>
      </div>

      {/* Live Preview Box (Optional Toggle) */}
      {showLivePreview && (
        <div className="bg-neutral-100 dark:bg-neutral-850 border border-border-strong rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between pb-2 border-b border-border text-xs font-semibold text-neutral-700 dark:text-neutral-300">
            <span>{uiText('ui.simulated_output')}{formData.paperWidth}):</span>
            <Badge variant="neutral" size="xs">{uiText('ui.live_mockup')}</Badge>
          </div>
          <div className="flex justify-center py-2">
            <div
              className={`bg-white text-neutral-900 p-4 shadow-md border border-neutral-200 rounded text-center text-xs space-y-2 ${
                formData.paperWidth === '58mm'
                  ? 'w-[240px]'
                  : formData.paperWidth === '80mm'
                  ? 'w-[320px]'
                  : 'w-[450px]'
              }`}
            >
              {formData.showBusinessName && (
                <div className="font-bold text-sm uppercase">{settings.business.name}</div>
              )}
              {formData.showContactDetails && (
                <div className="text-[10px] text-neutral-600">
                  {settings.business.address} {uiText('ui.ph_1')} {settings.business.phone}
                </div>
              )}
              {formData.showGstin && settings.business.gstin && (
                <div className="text-[10px] text-neutral-600">
                  GSTIN: {settings.business.gstin}
                </div>
              )}
              <div className="border-b border-dashed border-neutral-300 my-1" />
              <div className="flex justify-between text-[11px]">
                <span>INV-2026-0101</span>
                <span>03/11/2026 11:30</span>
              </div>
              {formData.showCustomerDetails && (
                <div className="flex justify-between text-[11px] text-neutral-600">
                  <span>{uiText('ui.customer_walk_in')}</span>
                  <span>9876543210</span>
                </div>
              )}
              <div className="border-b border-dashed border-neutral-300 my-1" />
              <div className="text-left space-y-1 text-[11px]">
                <div className="flex justify-between">
                  <span>{uiText('ui.basmati_rice_1kg_x2')}</span>
                  <span className="font-medium">₹240.00</span>
                </div>
                <div className="flex justify-between">
                  <span>{uiText('ui.sunflower_oil_1l_x1')}</span>
                  <span className="font-medium">₹135.00</span>
                </div>
              </div>
              <div className="border-b border-dashed border-neutral-300 my-1" />
              <div className="flex justify-between text-xs font-bold pt-1">
                <span>GRAND TOTAL:</span>
                <span>₹375.00</span>
              </div>
              <div className="flex justify-between text-[10px] text-neutral-500">
                <span>{uiText('ui.paid_via_cash')}</span>
                <span>₹375.00</span>
              </div>
              <div className="border-b border-dashed border-neutral-300 my-1" />
              <div className="text-[10px] text-neutral-500 pt-1">
                {formData.footerMessage}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4. Practical Shopkeeper Troubleshooting Guide */}
      {failedPrintJobs.length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-xl p-4 flex items-center justify-between gap-3 text-xs">
          <div>
            <p className="font-bold text-amber-900 dark:text-amber-200">
              {failedPrintJobs.length} {uiText('ui.failed_thermal_print_job_s_in_queue')}
            </p>
            <p className="text-amber-700 dark:text-amber-300">
              {uiText('ui.reconnect_your_bluetooth_usb_printer_and_tap')}
            </p>
          </div>
          <Button
            size="sm"
            variant="primary"
            onClick={async () => {
              const res = await printerService.retryFailedPrintJobs(
                settings.business,
                settings.invoice,
                formData
              );
              showToast(`${uiText('notice.print_attempts_and_successful_prints')}: ${res.retried} · ${res.succeeded}`, res.succeeded > 0 ? 'success' : 'warning');
            }}
          >
            {uiText('ui.retry_failed_prints')}
          </Button>
        </div>
      )}
      <div className="bg-surface-raised border border-border rounded-xl p-4 sm:p-5 shadow-sm space-y-3">
        <h4 className="text-sm font-bold text-content flex items-center gap-1.5">
          <HelpCircle className="w-4 h-4 text-brand-600" />
          {uiText('ui.printer_troubleshooting_practical_help')}
        </h4>
        <p className="text-xs text-neutral-500">
          {uiText('ui.click_any_common_issue_below_for_immediate_10')}
        </p>

        <div className="divide-y divide-border text-xs">
          {[
            {
              id: 'not_appearing',
              q: '1. Bluetooth printer is not appearing in the search list',
              a: 'Ensure printer power is ON. On Android, go to Phone Settings > Bluetooth > Pair New Device first (default PIN is usually 0000 or 1234). Once paired in phone settings, return here and tap Connect.',
            },
            {
              id: 'blank_receipt',
              q: '2. Printer feeds paper but prints completely blank',
              a: 'Thermal paper is sensitive on only one side! Open the printer cover, flip the paper roll upside down so the shiny side faces the thermal print head, and close firmly.',
            },
            {
              id: 'text_cutoff',
              q: '3. Text is cut off or misaligned on the receipt edges',
              a: 'Paper width mismatch. If using a 2-inch handheld printer, switch paper width setting to 58mm. If using a 3-inch counter printer, switch to 80mm.',
            },
            {
              id: 'connection_lost',
              q: '4. Bluetooth connection drops when phone is idle',
              a: 'Thermal printers automatically enter sleep mode after 5 minutes of inactivity to save battery. Press the paper feed button on the printer once to wake it up, or tap Reconnect in PocketBill.',
            },
            {
              id: 'red_light',
              q: '5. Printer has a flashing red light and beeps',
              a: 'Red light indicates printer is out of paper or the cover latch is not fully snapped shut. Insert fresh paper and press the cover down firmly on both sides until it clicks.',
            },
            {
              id: 'iphone_safari',
              q: '6. Using iPhone / iPad (iOS Safari)',
              a: 'Apple does not allow Web Bluetooth in Safari. Choose "Standard System Print Dialog" in settings. You can print wirelessly via AirPrint or any Bluetooth thermal printer paired to your iOS device.',
            },
            {
              id: 'windows_usb_lock',
              q: '7. WebUSB cannot claim interface on Windows PC',
              a: 'Windows assigns a dedicated driver to USB printers that locks the interface from direct browser claiming. Simply set printer connection to "Standard System Print Dialog" to print instantly using your Windows printer driver.',
            },
            {
              id: 'bluetooth_classic_vs_ble',
              q: '8. Bluetooth Classic (SPP 2.0/3.0) vs BLE (Bluetooth 4.0+)',
              a: 'The browser Web Bluetooth standard only connects to modern BLE GATT devices. If your printer is an older Bluetooth 2.0/3.0 SPP model, pair it in your Android/Windows device settings and use "Standard System Print Dialog".',
            },
          ].map((faq) => (
            <div key={faq.id} className="py-2.5">
              <button
                type="button"
                onClick={() => setExpandedFaq(expandedFaq === faq.id ? null : faq.id)}
                className="w-full flex items-center justify-between text-left font-semibold text-content hover:text-brand-600"
              >
                <span>{faq.q}</span>
                {expandedFaq === faq.id ? (
                  <ChevronUp className="w-4 h-4 text-neutral-400" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-neutral-400" />
                )}
              </button>
              {expandedFaq === faq.id && (
                <p className="mt-1.5 text-content-muted leading-relaxed pl-2 border-l-2 border-brand-500 text-[11px]">
                  {faq.a}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Wizard Modal */}
      {isWizardOpen && (
        <PrinterConnectionWizardModal
          isOpen={isWizardOpen}
          onClose={() => setIsWizardOpen(false)}
          currentSettings={formData}
          business={settings.business}
          onSave={(updated) => {
            setFormData(updated);
            onUpdatePrinterSettings(updated);
          }}
        />
      )}
    </div>
  );
};

