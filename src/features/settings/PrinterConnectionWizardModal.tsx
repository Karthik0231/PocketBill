import { useTranslation } from '@/lib/i18n/i18n-context';
import React, { useState, useEffect } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import {
  Printer,
  Bluetooth,
  Usb,
  Monitor,
  Check,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Loader2,
  ChevronRight,
  ChevronLeft,
  Sparkles,
} from 'lucide-react';
import { printerService, PrinterCapabilityCheck } from '@/lib/printing/printer-service';
import { BusinessProfile, PrinterConnectionType, PrinterPaperWidth, PrinterSettings } from '@/types/models';
import { useToast } from '@/context/ToastContext';

interface PrinterConnectionWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentSettings: PrinterSettings;
  business: BusinessProfile;
  onSave: (settings: PrinterSettings) => void;
}

export const PrinterConnectionWizardModal: React.FC<PrinterConnectionWizardModalProps> = ({
  isOpen,
  onClose,
  currentSettings,
  business,
  onSave,
}) => {
  const { t: uiText } = useTranslation();
  const { showToast } = useToast();

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [selectedWidth, setSelectedWidth] = useState<PrinterPaperWidth>(currentSettings.paperWidth || '80mm');
  const [selectedMethod, setSelectedMethod] = useState<PrinterConnectionType>(currentSettings.connectionType || 'bluetooth');
  const [printerName, setPrinterName] = useState(currentSettings.printerName || 'My Thermal Printer');
  const [capabilities, setCapabilities] = useState<PrinterCapabilityCheck | null>(null);
  const [connectionStatus, setConnectionStatus] = useState(printerService.getStatus());
  const [errorMessage, setErrorMessage] = useState('');
  const [isConnecting, setIsConnecting] = useState(false);
  const [isTestPrinting, setIsTestPrinting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setCapabilities(printerService.checkCapabilities());
      setConnectionStatus(printerService.getStatus());
      setStep(1);
      setErrorMessage('');
    }
  }, [isOpen]);

  useEffect(() => {
    const unsubscribe = printerService.onStatusChange((status, err) => {
      setConnectionStatus(status);
      if (err) setErrorMessage(err);
      if (status === 'connected') {
        const devName = printerService.getActiveDeviceName();
        if (devName) setPrinterName(devName);
      }
    });
    return unsubscribe;
  }, []);

  const handleStartConnect = async () => {
    setIsConnecting(true);
    setErrorMessage('');

    if (selectedMethod === 'bluetooth') {
      const res = await printerService.connectBluetooth();
      setIsConnecting(false);
      if (res.success) {
        showToast(`${uiText('notice.printer_connected')}: ${res.deviceName || 'Bluetooth'}`, 'success');
        setStep(5);
      } else {
        setErrorMessage(res.error || 'Bluetooth connection failed.');
      }
    } else if (selectedMethod === 'usb') {
      const res = await printerService.connectUsb();
      setIsConnecting(false);
      if (res.success) {
        showToast(`${uiText('notice.printer_connected')}: ${res.deviceName || 'USB'}`, 'success');
        setStep(5);
      } else {
        setErrorMessage(res.error || 'USB connection failed.');
      }
    } else {
      // System print needs no hardware pairing
      setIsConnecting(false);
      setStep(5);
    }
  };

  const handleTestPrint = async () => {
    setIsTestPrinting(true);
    try {
      const draftSettings: PrinterSettings = {
        ...currentSettings,
        printerName,
        connectionType: selectedMethod,
        paperWidth: selectedWidth,
      };
      const res = await printerService.printTestReceipt(business, draftSettings);
      showToast(res.message, 'success');
    } catch (err: any) {
      showToast(`${uiText('notice.test_print_failed')}: ${err.message}`, 'error');
    } finally {
      setIsTestPrinting(false);
    }
  };

  const handleFinish = () => {
    const updated: PrinterSettings = {
      ...currentSettings,
      printerName,
      connectionType: selectedMethod,
      paperWidth: selectedWidth,
      savedDeviceName: printerService.getActiveDeviceName() || printerName,
    };
    onSave(updated);
    showToast(uiText('ui.printer_preferences_saved_successfully'), 'success');
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={uiText('ui.easy_printer_connection_wizard')} maxWidth="md">
      <div className="space-y-5">
        {/* Step Indicator */}
        <div className="flex items-center justify-between border-b border-border pb-3 text-xs">
          {[
            { num: 1, label: uiText('ui.paper') },
            { num: 2, label: uiText('ui.connection') },
            { num: 3, label: uiText('ui.check') },
            { num: 4, label: uiText('ui.connect') },
            { num: 5, label: uiText('ui.test_done') },
          ].map((s) => (
            <div
              key={s.num}
              className={`flex items-center gap-1.5 ${
                step === s.num
                  ? 'text-brand-700 dark:text-brand-400 font-bold'
                  : step > s.num
                  ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                  : 'text-neutral-400'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] ${
                  step === s.num
                    ? 'bg-brand-600 text-white font-bold'
                    : step > s.num
                    ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                    : 'bg-surface-subtle text-neutral-400'
                }`}
              >
                {step > s.num ? <Check className="w-3 h-3" /> : s.num}
              </span>
              <span className="hidden sm:inline">{s.label}</span>
            </div>
          ))}
        </div>

        {/* STEP 1: Paper Type */}
        {step === 1 && (
          <div className="space-y-4">
            <div>
              <h4 className="text-sm font-bold text-content">
                {uiText('ui.step_1_what_type_of_printer_are_you_using')}
              </h4>
              <p className="text-xs text-neutral-500 mt-1">
                {uiText('ui.select_your_printer_s_paper_size_so_receipts')}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => setSelectedWidth('58mm')}
                className={`p-4 rounded-xl border text-left transition-all ${
                  selectedWidth === '58mm'
                    ? 'border-brand-600 bg-brand-50/50 dark:bg-brand-950/30 ring-1 ring-brand-500'
                    : 'border-border hover:border-neutral-300'
                }`}
              >
                <div className="w-8 h-8 rounded-lg bg-surface-subtle flex items-center justify-center mb-2 text-neutral-700 dark:text-neutral-300">
                  <Printer className="w-4 h-4" />
                </div>
                <div className="font-semibold text-xs text-content">
                  {uiText('ui.58mm_pocket_thermal')}
                </div>
                <div className="text-[11px] text-neutral-500 mt-1">
                  {uiText('ui.small_2_inch_wireless_handheld_printer_everyc')}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSelectedWidth('80mm')}
                className={`p-4 rounded-xl border text-left transition-all ${
                  selectedWidth === '80mm'
                    ? 'border-brand-600 bg-brand-50/50 dark:bg-brand-950/30 ring-1 ring-brand-500'
                    : 'border-border hover:border-neutral-300'
                }`}
              >
                <div className="w-8 h-8 rounded-lg bg-surface-subtle flex items-center justify-center mb-2 text-neutral-700 dark:text-neutral-300">
                  <Printer className="w-4 h-4" />
                </div>
                <div className="font-semibold text-xs text-content">
                  {uiText('ui.80mm_countertop_pos')}
                </div>
                <div className="text-[11px] text-neutral-500 mt-1">
                  {uiText('ui.standard_3_inch_counter_receipt_printer_tvs_e')}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSelectedWidth('a4')}
                className={`p-4 rounded-xl border text-left transition-all ${
                  selectedWidth === 'a4'
                    ? 'border-brand-600 bg-brand-50/50 dark:bg-brand-950/30 ring-1 ring-brand-500'
                    : 'border-border hover:border-neutral-300'
                }`}
              >
                <div className="w-8 h-8 rounded-lg bg-surface-subtle flex items-center justify-center mb-2 text-neutral-700 dark:text-neutral-300">
                  <Monitor className="w-4 h-4" />
                </div>
                <div className="font-semibold text-xs text-content">
                  {uiText('ui.a4_office_laser_printer')}
                </div>
                <div className="text-[11px] text-neutral-500 mt-1">
                  {uiText('ui.full_page_tax_invoices_hp_canon_brother_epson')}
                </div>
              </button>
            </div>

            <div className="flex justify-end pt-2">
              <Button size="sm" variant="primary" onClick={() => setStep(2)}>
                {uiText('ui.next_connection_method')} <ChevronRight className="w-4 h-4 ml-1" />
              </Button>
            </div>
          </div>
        )}

        {/* STEP 2: Connection Method */}
        {step === 2 && (
          <div className="space-y-4">
            <div>
              <h4 className="text-sm font-bold text-content">
                {uiText('ui.step_2_how_will_you_connect_to_this_printer')}
              </h4>
              <p className="text-xs text-neutral-500 mt-1">
                {uiText('ui.choose_the_connection_method_supported_by_you')}
              </p>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => setSelectedMethod('bluetooth')}
                className={`w-full p-3.5 rounded-xl border text-left flex items-start gap-3 transition-all ${
                  selectedMethod === 'bluetooth'
                    ? 'border-brand-600 bg-brand-50/50 dark:bg-brand-950/30 ring-1 ring-brand-500'
                    : 'border-border hover:border-neutral-300'
                }`}
              >
                <div className="w-9 h-9 rounded-lg bg-blue-100 dark:bg-blue-950 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0 mt-0.5">
                  <Bluetooth className="w-5 h-5" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-xs text-content">
                      {uiText('ui.bluetooth_wireless_ble_gatt')}
                    </span>
                    <Badge variant="brand" size="xs">{uiText('ui.recommended_for_mobile')}</Badge>
                  </div>
                  <p className="text-[11px] text-neutral-500 mt-0.5">
                    {uiText('ui.fast_1_tap_wireless_printing_for_ble_bluetoot')}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSelectedMethod('usb')}
                className={`w-full p-3.5 rounded-xl border text-left flex items-start gap-3 transition-all ${
                  selectedMethod === 'usb'
                    ? 'border-brand-600 bg-brand-50/50 dark:bg-brand-950/30 ring-1 ring-brand-500'
                    : 'border-border hover:border-neutral-300'
                }`}
              >
                <div className="w-9 h-9 rounded-lg bg-surface-subtle flex items-center justify-center text-neutral-700 dark:text-neutral-300 shrink-0 mt-0.5">
                  <Usb className="w-5 h-5" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-xs text-content">
                      {uiText('ui.usb_cable_webusb_android_otg')}
                    </span>
                    <Badge variant="neutral" size="xs">{uiText('ui.desktop_otg')}</Badge>
                  </div>
                  <p className="text-[11px] text-neutral-500 mt-0.5">
                    {uiText('ui.direct_usb_cable_or_otg_connection_note_on_wi')}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSelectedMethod('system')}
                className={`w-full p-3.5 rounded-xl border text-left flex items-start gap-3 transition-all ${
                  selectedMethod === 'system'
                    ? 'border-brand-600 bg-brand-50/50 dark:bg-brand-950/30 ring-1 ring-brand-500'
                    : 'border-border hover:border-neutral-300'
                }`}
              >
                <div className="w-9 h-9 rounded-lg bg-surface-subtle flex items-center justify-center text-neutral-700 dark:text-neutral-300 shrink-0 mt-0.5">
                  <Monitor className="w-5 h-5" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-xs text-content">
                      {uiText('ui.standard_system_print_dialog')}
                    </span>
                    <Badge variant="success" size="xs">{uiText('ui.100_universal')}</Badge>
                  </div>
                  <p className="text-[11px] text-neutral-500 mt-0.5">
                    {uiText('ui.works_on_all_devices_iphone_ipad_android_wind')}
                  </p>
                </div>
              </button>
            </div>

            <div className="flex items-center justify-between pt-2">
              <Button size="sm" variant="ghost" onClick={() => setStep(1)}>
                <ChevronLeft className="w-4 h-4 mr-1" /> {uiText('btn.back')}
              </Button>
              <Button size="sm" variant="primary" onClick={() => setStep(3)}>
                {uiText('ui.next_check_compatibility')} <ChevronRight className="w-4 h-4 ml-1" />
              </Button>
            </div>
          </div>
        )}

        {/* STEP 3: Compatibility Check */}
        {step === 3 && capabilities && (
          <div className="space-y-4">
            <div>
              <h4 className="text-sm font-bold text-content">
                {uiText('ui.step_3_device_browser_compatibility')}
              </h4>
              <p className="text-xs text-neutral-500 mt-1">
                {uiText('ui.checking_if_your_browser_allows_direct_printe')}
              </p>
            </div>

            <div className="space-y-2 p-3 bg-surface-subtle rounded-xl border border-border text-xs">
              <div className="flex items-center justify-between py-1 border-b border-border">
                <span className="text-content-muted">{uiText('ui.web_bluetooth_wireless')}</span>
                {capabilities.bluetoothSupported ? (
                  <Badge variant="success" size="xs">{uiText('ui.supported_ready')}</Badge>
                ) : (
                  <Badge variant="warning" size="xs">{uiText('ui.not_supported_by_browser')}</Badge>
                )}
              </div>

              <div className="flex items-center justify-between py-1 border-b border-border">
                <span className="text-content-muted">{uiText('ui.webusb_cable')}</span>
                {capabilities.usbSupported ? (
                  <Badge variant="success" size="xs">{uiText('ui.supported_ready')}</Badge>
                ) : (
                  <Badge variant="neutral" size="xs">{uiText('ui.not_available')}</Badge>
                )}
              </div>

              <div className="flex items-center justify-between py-1">
                <span className="text-content-muted">{uiText('ui.system_print_fallback')}</span>
                <Badge variant="success" size="xs">{uiText('ui.100_supported')}</Badge>
              </div>
            </div>

            {/* Platform notes */}
            <div className="p-3 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 rounded-lg text-xs space-y-1 text-blue-800 dark:text-blue-300">
              <span className="font-semibold block flex items-center gap-1">
                <HelpCircle className="w-3.5 h-3.5" /> {uiText('ui.note_for_your_device')}
              </span>
              {capabilities.notes.map((n, i) => (
                <p key={i} className="text-[11px] leading-relaxed">
                  {n}
                </p>
              ))}
            </div>

            <div className="flex items-center justify-between pt-2">
              <Button size="sm" variant="ghost" onClick={() => setStep(2)}>
                <ChevronLeft className="w-4 h-4 mr-1" /> {uiText('btn.back')}
              </Button>
              <Button size="sm" variant="primary" onClick={() => setStep(4)}>
                {uiText('ui.next_connect_printer')} <ChevronRight className="w-4 h-4 ml-1" />
              </Button>
            </div>
          </div>
        )}

        {/* STEP 4: Connect / Pair */}
        {step === 4 && (
          <div className="space-y-4">
            <div>
              <h4 className="text-sm font-bold text-content">
                {uiText('ui.step_4_connect_your_printer')}
              </h4>
              <p className="text-xs text-neutral-500 mt-1">
                {uiText('ui.turn_on_your_printer_and_make_sure_bluetooth')}
              </p>
            </div>

            <div className="p-4 bg-surface-raised border border-border rounded-xl text-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-brand-50 dark:bg-brand-950/80 flex items-center justify-center mx-auto text-brand-600 dark:text-brand-400">
                {selectedMethod === 'bluetooth' ? (
                  <Bluetooth className="w-6 h-6" />
                ) : selectedMethod === 'usb' ? (
                  <Usb className="w-6 h-6" />
                ) : (
                  <Printer className="w-6 h-6" />
                )}
              </div>

              <div>
                <div className="text-xs font-semibold text-content">
                  {selectedMethod === 'bluetooth'
                    ? 'Scan & Pair Bluetooth Thermal Printer'
                    : selectedMethod === 'usb'
                    ? 'Connect USB Thermal Printer'
                    : 'System Print Mode Ready'}
                </div>
                <p className="text-[11px] text-neutral-500 mt-1 max-w-xs mx-auto">
                  {selectedMethod === 'bluetooth'
                    ? 'Click the button below to open the device selector and choose your printer (e.g. MPT-II, Everycom, POS-58).'
                    : selectedMethod === 'usb'
                    ? 'Ensure printer cable is plugged in and click Connect to select your USB printer.'
                    : 'System print will open your phone or PC print dialog automatically on every invoice.'}
                </p>
              </div>

              {selectedMethod !== 'system' ? (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={handleStartConnect}
                  disabled={isConnecting}
                  className="mx-auto"
                >
                  {isConnecting ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      {uiText('ui.searching_devices')}
                    </>
                  ) : (
                    <>{uiText('ui.pair_connect_device')}</>
                  )}
                </Button>
              ) : (
                <Button size="sm" variant="primary" onClick={() => setStep(5)} className="mx-auto">
                  {uiText('ui.proceed_to_test_print')}
                </Button>
              )}

              {errorMessage && (
                <div className="p-2.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-lg text-xs text-rose-700 dark:text-rose-400 flex items-start gap-2 text-left">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold block">{uiText('ui.connection_note')}</span>
                    <span>{errorMessage}</span>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-2">
              <Button size="sm" variant="ghost" onClick={() => setStep(3)}>
                <ChevronLeft className="w-4 h-4 mr-1" /> {uiText('btn.back')}
              </Button>
              {connectionStatus === 'connected' && (
                <Button size="sm" variant="primary" onClick={() => setStep(5)}>
                  {uiText('ui.proceed_to_test_print')} <ChevronRight className="w-4 h-4 ml-1" />
                </Button>
              )}
            </div>
          </div>
        )}

        {/* STEP 5: Test Print & Complete */}
        {step === 5 && (
          <div className="space-y-4">
            <div>
              <h4 className="text-sm font-bold text-content flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                {uiText('ui.step_5_test_print_save')}
              </h4>
              <p className="text-xs text-neutral-500 mt-1">
                {uiText('ui.print_a_quick_test_receipt_to_confirm_paper_a')}
              </p>
            </div>

            <div className="space-y-3 p-4 bg-surface-subtle rounded-xl border border-border text-xs">
              <div className="flex items-center justify-between">
                <span className="text-neutral-500">{uiText('ui.printer_name')}</span>
                <input
                  type="text"
                  value={printerName}
                  onChange={(e) => setPrinterName(e.target.value)}
                  className="px-2 py-1 bg-surface-raised border border-border-strong rounded text-right font-medium text-xs max-w-[200px]"
                />
              </div>

              <div className="flex items-center justify-between">
                <span className="text-neutral-500">{uiText('ui.connection_mode')}</span>
                <Badge variant={selectedMethod === 'bluetooth' ? 'brand' : 'neutral'} size="xs">
                  {selectedMethod.toUpperCase()}
                </Badge>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-neutral-500">{uiText('ui.paper_width')}</span>
                <span className="font-bold text-content">
                  {selectedWidth}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-neutral-500">{uiText('ui.hardware_status')}</span>
                {connectionStatus === 'connected' ? (
                  <Badge variant="success" size="xs">{uiText('ui.connected')}</Badge>
                ) : (
                  <Badge variant="neutral" size="xs">{uiText('ui.ready_system_fallback')}</Badge>
                )}
              </div>
            </div>

            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-xl text-center space-y-2">
              <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 block">
                {uiText('ui.verify_print_output')}
              </span>
              <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                {uiText('ui.click_below_to_send_a_sample_receipt_with_sto')}
              </p>
              <Button
                size="sm"
                variant="outline"
                onClick={handleTestPrint}
                disabled={isTestPrinting}
                className="mx-auto border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100"
              >
                {isTestPrinting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    {uiText('ui.printing_test_receipt')}
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5 mr-1.5" />
                    {uiText('ui.print_test_receipt')}
                  </>
                )}
              </Button>
            </div>

            <div className="flex items-center justify-between pt-2">
              <Button size="sm" variant="ghost" onClick={() => setStep(4)}>
                <ChevronLeft className="w-4 h-4 mr-1" /> {uiText('btn.back')}
              </Button>
              <Button size="sm" variant="primary" onClick={handleFinish}>
                {uiText('ui.save_finish_setup')}
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};

