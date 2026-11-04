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
        showToast(`Connected to ${res.deviceName || 'Bluetooth printer'}!`, 'success');
        setStep(5);
      } else {
        setErrorMessage(res.error || 'Bluetooth connection failed.');
      }
    } else if (selectedMethod === 'usb') {
      const res = await printerService.connectUsb();
      setIsConnecting(false);
      if (res.success) {
        showToast(`Connected to ${res.deviceName || 'USB printer'}!`, 'success');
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
      showToast(`Test print failed: ${err.message}`, 'error');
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
    showToast('Printer preferences saved successfully', 'success');
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Easy Printer Connection Wizard" maxWidth="md">
      <div className="space-y-5">
        {/* Step Indicator */}
        <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3 text-xs">
          {[
            { num: 1, label: 'Paper' },
            { num: 2, label: 'Connection' },
            { num: 3, label: 'Check' },
            { num: 4, label: 'Connect' },
            { num: 5, label: 'Test & Done' },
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
                    : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-400'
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
              <h4 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
                Step 1: What type of printer are you using?
              </h4>
              <p className="text-xs text-neutral-500 mt-1">
                Select your printer's paper size so receipts format cleanly without text cutoff.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => setSelectedWidth('58mm')}
                className={`p-4 rounded-xl border text-left transition-all ${
                  selectedWidth === '58mm'
                    ? 'border-brand-600 bg-brand-50/50 dark:bg-brand-950/30 ring-1 ring-brand-500'
                    : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-300'
                }`}
              >
                <div className="w-8 h-8 rounded-lg bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center mb-2 text-neutral-700 dark:text-neutral-300">
                  <Printer className="w-4 h-4" />
                </div>
                <div className="font-semibold text-xs text-neutral-900 dark:text-neutral-100">
                  58mm Pocket Thermal
                </div>
                <div className="text-[11px] text-neutral-500 mt-1">
                  Small 2-inch wireless handheld printer (Everycom, BluPrint, PT-210)
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSelectedWidth('80mm')}
                className={`p-4 rounded-xl border text-left transition-all ${
                  selectedWidth === '80mm'
                    ? 'border-brand-600 bg-brand-50/50 dark:bg-brand-950/30 ring-1 ring-brand-500'
                    : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-300'
                }`}
              >
                <div className="w-8 h-8 rounded-lg bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center mb-2 text-neutral-700 dark:text-neutral-300">
                  <Printer className="w-4 h-4" />
                </div>
                <div className="font-semibold text-xs text-neutral-900 dark:text-neutral-100">
                  80mm Countertop POS
                </div>
                <div className="text-[11px] text-neutral-500 mt-1">
                  Standard 3-inch counter receipt printer (TVS, Epson, Posiflex)
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSelectedWidth('a4')}
                className={`p-4 rounded-xl border text-left transition-all ${
                  selectedWidth === 'a4'
                    ? 'border-brand-600 bg-brand-50/50 dark:bg-brand-950/30 ring-1 ring-brand-500'
                    : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-300'
                }`}
              >
                <div className="w-8 h-8 rounded-lg bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center mb-2 text-neutral-700 dark:text-neutral-300">
                  <Monitor className="w-4 h-4" />
                </div>
                <div className="font-semibold text-xs text-neutral-900 dark:text-neutral-100">
                  A4 Office / Laser Printer
                </div>
                <div className="text-[11px] text-neutral-500 mt-1">
                  Full-page tax invoices (HP, Canon, Brother, Epson Inkjet)
                </div>
              </button>
            </div>

            <div className="flex justify-end pt-2">
              <Button size="sm" variant="primary" onClick={() => setStep(2)}>
                Next: Connection Method <ChevronRight className="w-4 h-4 ml-1" />
              </Button>
            </div>
          </div>
        )}

        {/* STEP 2: Connection Method */}
        {step === 2 && (
          <div className="space-y-4">
            <div>
              <h4 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
                Step 2: How will you connect to this printer?
              </h4>
              <p className="text-xs text-neutral-500 mt-1">
                Choose the connection method supported by your device and operating system.
              </p>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => setSelectedMethod('bluetooth')}
                className={`w-full p-3.5 rounded-xl border text-left flex items-start gap-3 transition-all ${
                  selectedMethod === 'bluetooth'
                    ? 'border-brand-600 bg-brand-50/50 dark:bg-brand-950/30 ring-1 ring-brand-500'
                    : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-300'
                }`}
              >
                <div className="w-9 h-9 rounded-lg bg-blue-100 dark:bg-blue-950 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0 mt-0.5">
                  <Bluetooth className="w-5 h-5" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-xs text-neutral-900 dark:text-neutral-100">
                      Bluetooth Wireless (BLE GATT)
                    </span>
                    <Badge variant="brand" size="xs">Recommended for Mobile</Badge>
                  </div>
                  <p className="text-[11px] text-neutral-500 mt-0.5">
                    Fast 1-tap wireless printing for BLE (Bluetooth 4.0+) thermal printers. For older Bluetooth 2.0/3.0 Classic printers, pair in device settings and choose System Print.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSelectedMethod('usb')}
                className={`w-full p-3.5 rounded-xl border text-left flex items-start gap-3 transition-all ${
                  selectedMethod === 'usb'
                    ? 'border-brand-600 bg-brand-50/50 dark:bg-brand-950/30 ring-1 ring-brand-500'
                    : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-300'
                }`}
              >
                <div className="w-9 h-9 rounded-lg bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center text-neutral-700 dark:text-neutral-300 shrink-0 mt-0.5">
                  <Usb className="w-5 h-5" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-xs text-neutral-900 dark:text-neutral-100">
                      USB Cable (WebUSB / Android OTG)
                    </span>
                    <Badge variant="neutral" size="xs">Desktop / OTG</Badge>
                  </div>
                  <p className="text-[11px] text-neutral-500 mt-0.5">
                    Direct USB cable or OTG connection. Note: On Windows, existing printer drivers lock WebUSB; if locked, choose System Print.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSelectedMethod('system')}
                className={`w-full p-3.5 rounded-xl border text-left flex items-start gap-3 transition-all ${
                  selectedMethod === 'system'
                    ? 'border-brand-600 bg-brand-50/50 dark:bg-brand-950/30 ring-1 ring-brand-500'
                    : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-300'
                }`}
              >
                <div className="w-9 h-9 rounded-lg bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center text-neutral-700 dark:text-neutral-300 shrink-0 mt-0.5">
                  <Monitor className="w-5 h-5" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-xs text-neutral-900 dark:text-neutral-100">
                      Standard System Print Dialog
                    </span>
                    <Badge variant="success" size="xs">100% Universal</Badge>
                  </div>
                  <p className="text-[11px] text-neutral-500 mt-0.5">
                    Works on all devices (iPhone, iPad, Android, Windows, Mac). Uses your device's built-in print preview.
                  </p>
                </div>
              </button>
            </div>

            <div className="flex items-center justify-between pt-2">
              <Button size="sm" variant="ghost" onClick={() => setStep(1)}>
                <ChevronLeft className="w-4 h-4 mr-1" /> Back
              </Button>
              <Button size="sm" variant="primary" onClick={() => setStep(3)}>
                Next: Check Compatibility <ChevronRight className="w-4 h-4 ml-1" />
              </Button>
            </div>
          </div>
        )}

        {/* STEP 3: Compatibility Check */}
        {step === 3 && capabilities && (
          <div className="space-y-4">
            <div>
              <h4 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
                Step 3: Device & Browser Compatibility
              </h4>
              <p className="text-xs text-neutral-500 mt-1">
                Checking if your browser allows direct printer access.
              </p>
            </div>

            <div className="space-y-2 p-3 bg-neutral-50 dark:bg-neutral-850 rounded-xl border border-neutral-200 dark:border-neutral-800 text-xs">
              <div className="flex items-center justify-between py-1 border-b border-neutral-200 dark:border-neutral-800">
                <span className="text-neutral-600 dark:text-neutral-400">Web Bluetooth Wireless:</span>
                {capabilities.bluetoothSupported ? (
                  <Badge variant="success" size="xs">Supported (Ready)</Badge>
                ) : (
                  <Badge variant="warning" size="xs">Not Supported by Browser</Badge>
                )}
              </div>

              <div className="flex items-center justify-between py-1 border-b border-neutral-200 dark:border-neutral-800">
                <span className="text-neutral-600 dark:text-neutral-400">WebUSB Cable:</span>
                {capabilities.usbSupported ? (
                  <Badge variant="success" size="xs">Supported (Ready)</Badge>
                ) : (
                  <Badge variant="neutral" size="xs">Not Available</Badge>
                )}
              </div>

              <div className="flex items-center justify-between py-1">
                <span className="text-neutral-600 dark:text-neutral-400">System Print Fallback:</span>
                <Badge variant="success" size="xs">100% Supported</Badge>
              </div>
            </div>

            {/* Platform notes */}
            <div className="p-3 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 rounded-lg text-xs space-y-1 text-blue-800 dark:text-blue-300">
              <span className="font-semibold block flex items-center gap-1">
                <HelpCircle className="w-3.5 h-3.5" /> Note for your device:
              </span>
              {capabilities.notes.map((n, i) => (
                <p key={i} className="text-[11px] leading-relaxed">
                  {n}
                </p>
              ))}
            </div>

            <div className="flex items-center justify-between pt-2">
              <Button size="sm" variant="ghost" onClick={() => setStep(2)}>
                <ChevronLeft className="w-4 h-4 mr-1" /> Back
              </Button>
              <Button size="sm" variant="primary" onClick={() => setStep(4)}>
                Next: Connect Printer <ChevronRight className="w-4 h-4 ml-1" />
              </Button>
            </div>
          </div>
        )}

        {/* STEP 4: Connect / Pair */}
        {step === 4 && (
          <div className="space-y-4">
            <div>
              <h4 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">
                Step 4: Connect Your Printer
              </h4>
              <p className="text-xs text-neutral-500 mt-1">
                Turn on your printer and make sure Bluetooth/USB is active.
              </p>
            </div>

            <div className="p-4 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl text-center space-y-3">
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
                <div className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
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
                      Searching Devices...
                    </>
                  ) : (
                    <>Pair & Connect Device</>
                  )}
                </Button>
              ) : (
                <Button size="sm" variant="primary" onClick={() => setStep(5)} className="mx-auto">
                  Proceed to Test Print
                </Button>
              )}

              {errorMessage && (
                <div className="p-2.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-lg text-xs text-rose-700 dark:text-rose-400 flex items-start gap-2 text-left">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold block">Connection Note:</span>
                    <span>{errorMessage}</span>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-2">
              <Button size="sm" variant="ghost" onClick={() => setStep(3)}>
                <ChevronLeft className="w-4 h-4 mr-1" /> Back
              </Button>
              {connectionStatus === 'connected' && (
                <Button size="sm" variant="primary" onClick={() => setStep(5)}>
                  Proceed to Test Print <ChevronRight className="w-4 h-4 ml-1" />
                </Button>
              )}
            </div>
          </div>
        )}

        {/* STEP 5: Test Print & Complete */}
        {step === 5 && (
          <div className="space-y-4">
            <div>
              <h4 className="text-sm font-bold text-neutral-900 dark:text-neutral-100 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                Step 5: Test Print & Save
              </h4>
              <p className="text-xs text-neutral-500 mt-1">
                Print a quick test receipt to confirm paper alignment and font readability.
              </p>
            </div>

            <div className="space-y-3 p-4 bg-neutral-50 dark:bg-neutral-850 rounded-xl border border-neutral-200 dark:border-neutral-800 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-neutral-500">Printer Name:</span>
                <input
                  type="text"
                  value={printerName}
                  onChange={(e) => setPrinterName(e.target.value)}
                  className="px-2 py-1 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded text-right font-medium text-xs max-w-[200px]"
                />
              </div>

              <div className="flex items-center justify-between">
                <span className="text-neutral-500">Connection Mode:</span>
                <Badge variant={selectedMethod === 'bluetooth' ? 'brand' : 'neutral'} size="xs">
                  {selectedMethod.toUpperCase()}
                </Badge>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-neutral-500">Paper Width:</span>
                <span className="font-bold text-neutral-800 dark:text-neutral-200">
                  {selectedWidth}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-neutral-500">Hardware Status:</span>
                {connectionStatus === 'connected' ? (
                  <Badge variant="success" size="xs">Connected</Badge>
                ) : (
                  <Badge variant="neutral" size="xs">Ready (System Fallback)</Badge>
                )}
              </div>
            </div>

            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-xl text-center space-y-2">
              <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 block">
                Verify Print Output
              </span>
              <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                Click below to send a sample receipt with store name, test items, and tax summary.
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
                    Printing Test Receipt...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5 mr-1.5" />
                    Print Test Receipt
                  </>
                )}
              </Button>
            </div>

            <div className="flex items-center justify-between pt-2">
              <Button size="sm" variant="ghost" onClick={() => setStep(4)}>
                <ChevronLeft className="w-4 h-4 mr-1" /> Back
              </Button>
              <Button size="sm" variant="primary" onClick={handleFinish}>
                Save & Finish Setup
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};

