import { BusinessProfile, Invoice, InvoiceSettings, PrinterSettings } from '@/types/models';
import { encodeEscPosReceipt, encodeEscPosTestReceipt } from './escpos';
import { renderTextLinesToEscPosRaster } from './indic-rasterizer';
import { printReceipt } from './receipt-templates';
import { db } from '@/lib/database/db';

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
  private usbInterfaceNumber: number | null = null;
  private usbEndpointNumber: number | null = null;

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
      notes.push('iOS Safari blocks direct Web Bluetooth and WebUSB. Choose "Standard System Print Dialog" for AirPrint or Bluetooth paired printers.');
    } else if (isAndroid) {
      notes.push('Android Chrome supports BLE (Bluetooth 4.0+) wireless thermal printing and standard system printing.');
      notes.push('For older Bluetooth 2.0/3.0 Classic printers, pair in Android Settings first, then choose "Standard System Print Dialog".');
    } else {
      notes.push('Chromium browsers on PC support Web Bluetooth (BLE 4.0+) and System Print.');
      notes.push('Windows USB notice: If your USB printer already has a Windows driver installed, the OS locks WebUSB. In that case, choose "Standard System Print Dialog".');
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
   * Note: Web Bluetooth standard strictly supports BLE GATT (Bluetooth 4.0+).
   * Bluetooth Classic (RFCOMM/SPP 2.0/3.0) is not supported by Web Bluetooth specification.
   */
  async connectBluetooth(): Promise<{ success: boolean; deviceName?: string; error?: string }> {
    const nav = navigator as any;
    if (!nav.bluetooth) {
      this.setStatus('error', 'Web Bluetooth is not supported on this browser.');
      return { success: false, error: 'Web Bluetooth is not supported on this browser.' };
    }

    try {
      this.setStatus('searching');

      // Comprehensive ESC/POS BLE Service UUIDs (including Nordic UART and vendor UUIDs)
      const serviceUuids = [
        '000018f0-0000-1000-8000-00805f9b34fb', // Standard ESC/POS Service
        '49535343-fe7d-4ae5-8fa9-9fafd205e455', // ISSC transparent serial
        'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
        '0000ffe0-0000-1000-8000-00805f9b34fb', // HM-10 / HC-05 BLE
        '0000ff00-0000-1000-8000-00805f9b34fb',
        '6e400001-b5a3-f393-e0a9-e50e24dcca9e', // Nordic UART Service (NUS)
        '0000fee7-0000-1000-8000-00805f9b34fb', // Tencent / WeChat BLE POS
        '0000fff0-0000-1000-8000-00805f9b34fb', // Chinese ESC/POS vendor UUID
        '0000af30-0000-1000-8000-00805f9b34fb',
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

      // Dynamically locate interface and OUT bulk/interrupt endpoint
      let targetInterfaceNumber: number | null = null;
      let targetEndpointNumber: number | null = null;

      if (device.configuration && Array.isArray(device.configuration.interfaces)) {
        for (const iface of device.configuration.interfaces) {
          const alternates = iface.alternates || (iface.alternate ? [iface.alternate] : []);
          for (const alt of alternates) {
            const endpoints = alt.endpoints || [];
            const outEp = endpoints.find((ep: any) => ep.direction === 'out');
            if (outEp) {
              targetInterfaceNumber = iface.interfaceNumber;
              targetEndpointNumber = outEp.endpointNumber;
              break;
            }
          }
          if (targetInterfaceNumber !== null) break;
        }
      }

      // Default fallback
      if (targetInterfaceNumber === null || targetEndpointNumber === null) {
        targetInterfaceNumber = 0;
        targetEndpointNumber = 1;
      }

      try {
        await device.claimInterface(targetInterfaceNumber);
      } catch (claimErr: any) {
        const msg = claimErr.message || '';
        if (msg.includes('unable to claim') || claimErr.name === 'NetworkError' || claimErr.name === 'SecurityError') {
          throw new Error('USB interface locked by OS printer driver. On Windows, installed printer drivers claim exclusive access. Use "Standard System Print Dialog" in settings.');
        }
        throw claimErr;
      }

      this.usbDevice = device;
      this.usbInterfaceNumber = targetInterfaceNumber;
      this.usbEndpointNumber = targetEndpointNumber;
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
      this.usbInterfaceNumber = null;
      this.usbEndpointNumber = null;
      this.activeDeviceName = '';
      this.setStatus('disconnected');
    }
  }

  /**
   * Send binary ESC/POS byte payload over connected hardware
   */
  private printTail: Promise<void> = Promise.resolve();

  public sendRawBytes(bytes: Uint8Array): Promise<boolean> {
    // Keep kitchen tickets and receipts from interleaving on the same printer.
    const target = this.bluetoothCharacteristic ?? this.usbDevice;
    const job = this.printTail.then(() => {
      if (!target || target !== (this.bluetoothCharacteristic ?? this.usbDevice)) return false;
      return this.writeReceipt(bytes);
    });
    this.printTail = job.then(() => undefined, () => undefined);
    return job;
  }

  private async writeReceipt(bytes: Uint8Array): Promise<boolean> {
    // 1. Direct Bluetooth
    if (this.bluetoothCharacteristic) {
      if (!this.bluetoothDevice?.gatt?.connected) return false;
      // Write in 128-byte chunks with 20ms delays to avoid buffer overflow on small thermal printers
      const connection = this.bluetoothCharacteristic;
      const chunkSize = 128;
      for (let i = 0; i < bytes.length; i += chunkSize) {
        const chunk = bytes.slice(i, i + chunkSize);
        const channel = this.bluetoothCharacteristic;
        if (channel !== connection || !this.bluetoothDevice?.gatt?.connected) return false;
        if (channel.properties?.writeWithoutResponse && typeof channel.writeValueWithoutResponse === 'function') {
          try {
            await channel.writeValueWithoutResponse(chunk);
          } catch (error) {
            if (!channel.properties.write || !channel.writeValueWithResponse) throw error;
            await channel.writeValueWithResponse(chunk);
          }
        } else if (channel.writeValueWithResponse) {
          await channel.writeValueWithResponse(chunk);
        } else {
          await channel.writeValue(chunk);
        }
        await new Promise((r) => setTimeout(r, 20));
      }
      return true;
    }

    // 2. Direct WebUSB
    if (this.usbDevice && this.usbDevice.opened && this.usbEndpointNumber !== null) {
      const result = await this.usbDevice.transferOut(this.usbEndpointNumber, bytes);
      return result.status === 'ok' && result.bytesWritten === bytes.byteLength;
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

    if (!await printReceipt(mockInvoice, business, mockInvoiceSettings, printerSettings.paperWidth)) {
      return { success: false, method: 'system', message: 'Allow pop-ups to open the print dialog.' };
    }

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
    overrideFormat?: '58mm' | '80mm' | 'a4',
    retry = false
  ): Promise<{ success: boolean; method: string; message?: string }> {
    const targetWidth = overrideFormat || printerSettings.paperWidth;

    // 1. If direct Bluetooth/USB is connected and format is thermal, print raw ESC/POS (or Indic raster bitmap)
    if (this.status === 'connected' && targetWidth !== 'a4') {
      try {
        const hasIndic = /[\u0900-\u0D7F]/.test([
          business.name, business.address, business.tagline, invoice.customerName,
          printerSettings.footerMessage, invoiceSettings.termsAndConditions,
          ...invoice.items.map(item => item.name),
        ].join(' '));
        const lines = hasIndic ? [] as string[] : undefined;
        const encoded = encodeEscPosReceipt(invoice, business, invoiceSettings, {
          ...printerSettings, paperWidth: targetWidth,
        }, lines);
        const rawBytes = lines
          ? renderTextLinesToEscPosRaster(lines, targetWidth, printerSettings.autoCut) ?? encoded
          : encoded;
        const sent = await this.sendRawBytes(rawBytes);
        if (sent) {
          return {
            success: true,
            method: 'direct',
            message: `Sent to ${this.activeDeviceName || printerSettings.printerName}`,
          };
        } else {
          if (!retry) await this.enqueueFailedPrint(invoice, targetWidth, 'Transmission failed');
          return {
            success: false,
            method: 'direct',
            message: 'Direct transmission failed (saved to retry queue). Reconnect printer or use System Print.',
          };
        }
      } catch (err: any) {
        console.warn('Direct hardware print failed:', err);
        if (!retry) await this.enqueueFailedPrint(invoice, targetWidth, err?.message || 'Hardware error');
        return {
          success: false,
          method: 'direct',
          message: `Hardware print error: ${err.message || 'Transmission failed'}. Saved to print queue.`,
        };
      }
    }

    // 2. Standard system browser print dialog (for system printer mode or A4 format)
    if (!await printReceipt(invoice, business, invoiceSettings, targetWidth)) {
      return { success: false, method: 'system', message: 'Allow pop-ups to open the print dialog.' };
    }
    return {
      success: true,
      method: 'system',
      message: 'Opened browser print dialog',
    };
  }

  private async enqueueFailedPrint(
    invoice: Invoice,
    format: '58mm' | '80mm' | 'a4',
    lastError: string
  ): Promise<void> {
    try {
      const now = new Date().toISOString();
      await db.printQueue.add({
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        format,
        status: 'failed',
        attempts: 1,
        lastError,
        createdAt: now,
        updatedAt: now,
      });
    } catch (err) {
      console.warn('Could not write to printQueue:', err);
    }
  }

  async retryFailedPrintJobs(
    business: BusinessProfile,
    invoiceSettings: InvoiceSettings,
    printerSettings: PrinterSettings
  ): Promise<{ retried: number; succeeded: number }> {
    const failed = await db.printQueue.where('status').equals('failed').toArray();
    let succeeded = 0;
    for (const job of failed) {
      if (!job.invoiceId) continue;
      const inv = await db.invoices.get(job.invoiceId);
      if (!inv) continue;
      const res = await this.printInvoice(inv, business, invoiceSettings, printerSettings, job.format, true);
      if (res.success && job.id) {
        succeeded++;
        await db.printQueue.update(job.id, {
          status: 'completed',
          attempts: job.attempts + 1,
          updatedAt: new Date().toISOString(),
        });
      } else if (job.id) {
        await db.printQueue.update(job.id, {
          attempts: job.attempts + 1,
          lastError: res.message,
          updatedAt: new Date().toISOString(),
        });
      }
    }
    return { retried: failed.length, succeeded };
  }
}

export const printerService = PrinterService.getInstance();
