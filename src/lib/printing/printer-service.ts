import { BusinessProfile, Invoice, InvoiceSettings, PrinterSettings } from '@/types/models';
import { encodeEscPosReceipt, encodeEscPosTestReceipt } from './escpos';
import { printReceipt } from './receipt-templates';

export type PrinterConnectionStatus = 'disconnected' | 'searching' | 'connecting' | 'connected' | 'error';

export interface PrinterCapabilityCheck {
  bluetoothSupported: boolean;
  usbSupported: boolean;
  systemPrintSupported: boolean;
  platform: 'android' | 'ios' | 'desktop' | 'unknown';
  notes: string[];
}

export class PrinterService {
  private static instance: PrinterService;

  // Active hardware handles
  private bluetoothDevice: any = null;
  private bluetoothCharacteristic: any = null;
  private usbDevice: any = null;

  private status: PrinterConnectionStatus = 'disconnected';
  private statusListeners: Array<(status: PrinterConnectionStatus, error?: string) => void> = [];
  private activeDeviceName: string = '';

  private constructor() {}

  static getInstance(): PrinterService {
    if (!PrinterService.instance) {
      PrinterService.instance = new PrinterService();
    }
    return PrinterService.instance;
  }

  getStatus(): PrinterConnectionStatus {
    return this.status;
  }

  getActiveDeviceName(): string {
    return this.activeDeviceName;
  }

  onStatusChange(listener: (status: PrinterConnectionStatus, error?: string) => void): () => void {
    this.statusListeners.push(listener);
    return () => {
      this.statusListeners = this.statusListeners.filter((l) => l !== listener);
    };
  }

  private setStatus(newStatus: PrinterConnectionStatus, error?: string): void {
    this.status = newStatus;
    this.statusListeners.forEach((listener) => listener(newStatus, error));
  }

  /**
   * Diagnostic capability check of current browser environment
   */
  checkCapabilities(): PrinterCapabilityCheck {
    const isBrowser = typeof window !== 'undefined';
    const nav = isBrowser ? navigator : ({} as any);

    const bluetoothSupported = isBrowser && 'bluetooth' in nav && typeof nav.bluetooth?.requestDevice === 'function';
    const usbSupported = isBrowser && 'usb' in nav && typeof nav.usb?.requestDevice === 'function';
    const systemPrintSupported = isBrowser && typeof window.print === 'function';

    const ua = isBrowser ? nav.userAgent.toLowerCase() : '';
    const isIos = /iphone|ipad|ipod/.test(ua);
    const isAndroid = /android/.test(ua);
    const platform = isIos ? 'ios' : isAndroid ? 'android' : 'desktop';

    const notes: string[] = [];

    if (isIos) {
      notes.push('iOS Safari does not support direct Web Bluetooth or WebUSB. Standard System Print (AirPrint / Bluetooth paired printer) works smoothly.');
    } else if (isAndroid) {
      notes.push('Android Chrome supports direct Web Bluetooth wireless printing and standard system printing.');
    } else {
      notes.push('Desktop Chromium browsers (Chrome, Edge) support Web Bluetooth, WebUSB, and System Print.');
    }

    if (isBrowser && typeof window !== 'undefined' && !window.isSecureContext) {
      notes.push('Web Bluetooth and WebUSB require a secure HTTPS context or localhost.');
    }

    return {
      bluetoothSupported,
      usbSupported,
      systemPrintSupported,
      platform,
      notes,
    };
  }

  /**
   * Connect to a Bluetooth ESC/POS Thermal Printer (58mm / 80mm)
   */
  async connectBluetooth(): Promise<{ success: boolean; deviceName?: string; error?: string }> {
    const nav = navigator as any;
    if (!nav.bluetooth) {
      this.setStatus('error', 'Web Bluetooth is not supported on this browser.');
      return { success: false, error: 'Web Bluetooth is not supported on this browser.' };
    }

    try {
      this.setStatus('searching');

      // Common Bluetooth Serial Port Profile (SPP) and vendor BLE thermal printer services
      const serviceUuids = [
        '000018f0-0000-1000-8000-00805f9b34fb', // Standard ESC/POS Service
        '49535343-fe7d-4ae5-8fa9-9fafd205e455', // ISSC transparent serial
        'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
        '0000ffe0-0000-1000-8000-00805f9b34fb', // Common HM-10 / HC-05
        '0000ff00-0000-1000-8000-00805f9b34fb',
      ];

      const device = await nav.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: serviceUuids,
      });

      if (!device) {
        this.setStatus('disconnected');
        return { success: false, error: 'No device selected' };
      }

      this.activeDeviceName = device.name || 'Bluetooth Thermal Printer';
      this.setStatus('connecting');

      // Listen for unexpected disconnects
      device.addEventListener('gattserverdisconnected', () => {
        this.bluetoothDevice = null;
        this.bluetoothCharacteristic = null;
        this.setStatus('disconnected', 'Printer disconnected.');
      });

      const server = await device.gatt.connect();

      // Find first accessible primary service and writable characteristic
      let writeChar: any = null;
      for (const uuid of serviceUuids) {
        try {
          const service = await server.getPrimaryService(uuid);
          const chars = await service.getCharacteristics();
          for (const c of chars) {
            if (c.properties.write || c.properties.writeWithoutResponse) {
              writeChar = c;
              break;
            }
          }
          if (writeChar) break;
        } catch {
          // Try next service UUID
        }
      }

      if (!writeChar) {
        // Fallback: enumerate all primary services
        const services = await server.getPrimaryServices();
        for (const s of services) {
          try {
            const chars = await s.getCharacteristics();
            for (const c of chars) {
              if (c.properties.write || c.properties.writeWithoutResponse) {
                writeChar = c;
                break;
              }
            }
            if (writeChar) break;
          } catch {
            // continue
          }
        }
      }

      if (!writeChar) {
        device.gatt.disconnect();
        this.setStatus('error', 'Printer paired but no writable serial characteristic found.');
        return { success: false, error: 'No writable print characteristic discovered on device.' };
      }

      this.bluetoothDevice = device;
      this.bluetoothCharacteristic = writeChar;
      this.setStatus('connected');

      return { success: true, deviceName: this.activeDeviceName };
    } catch (err: any) {
      if (err.name === 'NotFoundError' || err.message?.includes('cancelled')) {
        this.setStatus('disconnected');
        return { success: false, error: 'Device selection cancelled by user.' };
      }
      this.setStatus('error', err.message || 'Bluetooth connection failed.');
      return { success: false, error: err.message || 'Connection failed' };
    }
  }

  /**
   * Connect to a USB Thermal Printer via WebUSB
   */
  async connectUsb(): Promise<{ success: boolean; deviceName?: string; error?: string }> {
    const nav = navigator as any;
    if (!nav.usb) {
      this.setStatus('error', 'WebUSB is not supported on this browser.');
      return { success: false, error: 'WebUSB is not supported on this browser.' };
    }

    try {
      this.setStatus('searching');
      // Request printer class (Class 7) or allow user to pick USB printer
      const device = await nav.usb.requestDevice({
        filters: [{ classCode: 7 }],
      });

      if (!device) {
        this.setStatus('disconnected');
        return { success: false, error: 'No USB device selected.' };
      }

      this.setStatus('connecting');
      await device.open();
      if (device.configuration === null) {
        await device.selectConfiguration(1);
      }
      // Claim first available interface
      await device.claimInterface(0);

      this.usbDevice = device;
      this.activeDeviceName = device.productName || 'USB Thermal Printer';
      this.setStatus('connected');

      return { success: true, deviceName: this.activeDeviceName };
    } catch (err: any) {
      if (err.name === 'NotFoundError' || err.message?.includes('cancelled')) {
        this.setStatus('disconnected');
        return { success: false, error: 'USB selection cancelled.' };
      }
      this.setStatus('error', err.message || 'USB connection failed.');
      return { success: false, error: err.message || 'USB connection failed.' };
    }
  }

  /**
   * Disconnect any active hardware printer
   */
  async disconnect(): Promise<void> {
    try {
      if (this.bluetoothDevice && this.bluetoothDevice.gatt?.connected) {
        this.bluetoothDevice.gatt.disconnect();
      }
      if (this.usbDevice) {
        await this.usbDevice.close();
      }
    } catch {
      // ignore
    } finally {
      this.bluetoothDevice = null;
      this.bluetoothCharacteristic = null;
      this.usbDevice = null;
      this.activeDeviceName = '';
      this.setStatus('disconnected');
    }
  }

  /**
   * Send binary ESC/POS byte payload over connected hardware
   */
  private async sendRawBytes(bytes: Uint8Array): Promise<boolean> {
    // 1. Direct Bluetooth
    if (this.bluetoothCharacteristic && this.bluetoothDevice?.gatt?.connected) {
      // Write in 128-byte chunks with 20ms delays to avoid buffer overflow on small thermal printers
      const chunkSize = 128;
      for (let i = 0; i < bytes.length; i += chunkSize) {
        const chunk = bytes.slice(i, i + chunkSize);
        if (this.bluetoothCharacteristic.writeValueWithoutResponse) {
          await this.bluetoothCharacteristic.writeValueWithoutResponse(chunk);
        } else {
          await this.bluetoothCharacteristic.writeValue(chunk);
        }
        await new Promise((r) => setTimeout(r, 20));
      }
      return true;
    }

    // 2. Direct WebUSB
    if (this.usbDevice && this.usbDevice.opened) {
      // Find OUT endpoint on interface 0
      const iface = this.usbDevice.configuration?.interfaces[0];
      const alt = iface?.alternate;
      const endpoint = alt?.endpoints.find((ep: any) => ep.direction === 'out');
      if (endpoint) {
        await this.usbDevice.transferOut(endpoint.endpointNumber, bytes);
        return true;
      }
    }

    return false;
  }

  /**
   * Print a standardized Test Receipt
   */
  async printTestReceipt(
    business: BusinessProfile,
    printerSettings: PrinterSettings
  ): Promise<{ success: boolean; method: string; message: string }> {
    // 1. Try direct hardware print if connected
    if (this.status === 'connected') {
      try {
        const rawBytes = encodeEscPosTestReceipt(business, printerSettings);
        const sent = await this.sendRawBytes(rawBytes);
        if (sent) {
          return {
            success: true,
            method: printerSettings.connectionType,
            message: `Test receipt printed on ${this.activeDeviceName || printerSettings.printerName}`,
          };
        }
      } catch (err: any) {
        console.warn('Hardware direct test print failed, falling back to system print:', err);
      }
    }

    // 2. Universal System Print Fallback
    const mockInvoice: Invoice = {
      id: 999999,
      invoiceNumber: 'TEST-0001',
      date: new Date().toISOString().split('T')[0],
      time: new Date().toTimeString().split(' ')[0],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      status: 'finalized',
      customerName: 'Test Customer',
      isInterState: false,
      billDiscountType: 'percentage',
      billDiscountValue: 0,
      deliveryChargePaise: 0,
      packagingChargePaise: 0,
      serviceChargePaise: 0,
      autoRoundOff: true,
      subtotalGrossPaise: 35000,
      totalLineDiscountsPaise: 0,
      billDiscountPaise: 0,
      totalDiscountPaise: 0,
      taxableTotalPaise: 33333,
      cgstTotalPaise: 833,
      sgstTotalPaise: 834,
      igstTotalPaise: 0,
      taxTotalPaise: 1667,
      additionalChargesPaise: 0,
      roundOffPaise: 0,
      grandTotalPaise: 35000,
      taxSummary: [],
      items: [
        {
          id: 't-1',
          name: 'Test Product A (58mm/80mm OK)',
          unit: 'pcs',
          quantity: 1,
          unitPrice: 150,
          pricingType: 'inclusive',
          discountType: 'percentage',
          discountValue: 0,
          gstRate: 5,
          lineGrossPaise: 15000,
          lineDiscountPaise: 0,
          taxablePaise: 14286,
          cgstPaise: 357,
          sgstPaise: 357,
          igstPaise: 0,
          totalTaxPaise: 714,
          lineTotalPaise: 15000,
        },
        {
          id: 't-2',
          name: 'PocketBill Verified Item',
          unit: 'pcs',
          quantity: 1,
          unitPrice: 200,
          pricingType: 'inclusive',
          discountType: 'percentage',
          discountValue: 0,
          gstRate: 5,
          lineGrossPaise: 20000,
          lineDiscountPaise: 0,
          taxablePaise: 19047,
          cgstPaise: 476,
          sgstPaise: 477,
          igstPaise: 0,
          totalTaxPaise: 953,
          lineTotalPaise: 20000,
        },
      ],
      payments: [{ id: 'p-test', method: 'cash', amountPaise: 35000, date: new Date().toISOString().split('T')[0] }],
      totalPaidPaise: 35000,
      balanceDuePaise: 0,
      changeReturnedPaise: 0,
      paymentStatus: 'paid',
    };

    const mockInvoiceSettings: InvoiceSettings = {
      prefix: 'TEST-',
      nextNumber: 1,
      padLength: 4,
      invoiceFooterText: 'Test Print Successful - PocketBill POS',
      termsAndConditions: 'Printer configured and verified.',
      defaultNotes: '',
      receiptSize: printerSettings.paperWidth,
      showHsn: true,
      showGstin: true,
      showBankDetails: false,
      showUpiQr: false,
    };

    printReceipt(mockInvoice, business, mockInvoiceSettings, printerSettings.paperWidth);

    return {
      success: true,
      method: 'system',
      message: 'Opened print dialog for test receipt.',
    };
  }

  /**
   * Unified invoice printer dispatcher
   */
  async printInvoice(
    invoice: Invoice,
    business: BusinessProfile,
    invoiceSettings: InvoiceSettings,
    printerSettings: PrinterSettings,
    overrideFormat?: '58mm' | '80mm' | 'a4'
  ): Promise<{ success: boolean; method: string; message?: string }> {
    const targetWidth = overrideFormat || printerSettings.paperWidth;

    // 1. If direct Bluetooth/USB is connected and format is thermal, print raw ESC/POS
    if (this.status === 'connected' && targetWidth !== 'a4') {
      try {
        const rawBytes = encodeEscPosReceipt(invoice, business, invoiceSettings, {
          ...printerSettings,
          paperWidth: targetWidth,
        });
        const sent = await this.sendRawBytes(rawBytes);
        if (sent) {
          return {
            success: true,
            method: 'direct',
            message: `Sent to ${this.activeDeviceName || printerSettings.printerName}`,
          };
        }
      } catch (err: any) {
        console.warn('Direct hardware print failed, falling back to system dialog:', err);
      }
    }

    // 2. Fallback: standard system browser print dialog
    printReceipt(invoice, business, invoiceSettings, targetWidth);
    return {
      success: true,
      method: 'system',
      message: 'Opened browser print dialog',
    };
  }
}

export const printerService = PrinterService.getInstance();
