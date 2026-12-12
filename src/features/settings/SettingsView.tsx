import React, { useState, useEffect, useRef } from 'react';
import { useSettings } from '@/context/SettingsContext';
import { useToast } from '@/context/ToastContext';
import { usePwa } from '@/context/PwaContext';
import { INDIAN_STATES, STANDARD_GST_RATES } from '@/lib/calculations/gst';
import {
  exportDatabaseToJson,
  downloadFile,
  inspectBackupPreview,
  createPreRestoreSafetySnapshot,
  restoreDatabaseAtomically,
  BackupPreview,
  BackupData,
} from '@/lib/export/json-backup';
import { exportInvoicesToCsv, exportProductsToCsv } from '@/lib/export/csv-export';
import { clearDemoData, resetDatabase } from '@/lib/database/seed';
import { db } from '@/lib/database/db';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Pill } from '@/components/ui/Pill';
import { OnboardingWizardModal } from './OnboardingWizardModal';
import { PrinterSetupSection } from './PrinterSetupSection';
import { EncryptedBackupModal } from './EncryptedBackupModal';
import { SecuritySettingsTab } from './SecuritySettingsTab';
import { printShopQrStandee } from '@/lib/printing/receipt-templates';
import { exportDeltaSyncPackage, mergeDeltaSyncPackage } from '@/lib/export/delta-sync';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { useDomain } from '@/context/DomainContext';

const FirstRunWizardModal = React.lazy(() =>
  import('../onboarding/FirstRunWizardModal').then((m) => ({ default: m.FirstRunWizardModal }))
);
const LayoutCustomizerModal = React.lazy(() =>
  import('./LayoutCustomizerModal').then((m) => ({ default: m.LayoutCustomizerModal }))
);
import {
  Store,
  FileText,
  Percent,
  Sliders,
  HardDrive,
  Download,
  Upload,
  RefreshCw,
  Trash2,
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Volume2,
  Database,
  Layers,
  Printer,
  Lock,
  Building2,
} from 'lucide-react';

interface StorageMetrics {
  productsCount: number;
  productsSizeKB: number;
  invoicesCount: number;
  invoicesSizeKB: number;
  customersCount: number;
  khataCount: number;
  customersSizeKB: number;
  logoSizeKB: number;
  totalAppSizeKB: number;
  isPersisted: boolean;
}

export const SettingsView: React.FC = () => {
  const { settings, updateSettings } = useSettings();
  const { showToast } = useToast();
  const { t: tLang } = useTranslation();
  const { activePack, allPacks, setActivePackId } = useDomain();
  const { isInstalled, openInstallGuide, promptInstall, canDirectInstall } = usePwa();

  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);
  const [isFirstRunWizardOpen, setIsFirstRunWizardOpen] = useState(false);
  const [isCustomizerOpen, setIsCustomizerOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'business' | 'printer' | 'invoice' | 'tax' | 'billing' | 'security' | 'data'>('business');
  const [formData, setFormData] = useState(settings);
  const [storageEstimate, setStorageEstimate] = useState<{ usageMB: number; quotaMB: number } | null>(null);
  const [storageMetrics, setStorageMetrics] = useState<StorageMetrics | null>(null);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [backupPreview, setBackupPreview] = useState<BackupPreview | null>(null);
  const [pendingBackupData, setPendingBackupData] = useState<BackupData | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);
  const [snapshotDownloaded, setSnapshotDownloaded] = useState(false);
  const [restoreProgress, setRestoreProgress] = useState<{
    phase: string;
    table: string;
    processed: number;
    total: number;
    percentage: number;
  } | null>(null);
  const [importFileSizeMB, setImportFileSizeMB] = useState<number>(0);
  const [isEncryptedModalOpen, setIsEncryptedModalOpen] = useState(false);
  const [encryptedModalMode, setEncryptedModalMode] = useState<'export' | 'decrypt'>('export');
  const [encryptedFileContent, setEncryptedFileContent] = useState<string>('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const isInitializedRef = useRef(false);
  useEffect(() => {
    if (!isInitializedRef.current) {
      setFormData(settings);
      isInitializedRef.current = true;
    } else {
      // Sync external immediate-save slices (theme, printer, backup timestamp, industry) without wiping unsaved edits
      setFormData((prev) => ({
        ...prev,
        ui: settings.ui,
        printer: settings.printer,
        lastBackupAt: settings.lastBackupAt,
        lastBackupDate: settings.lastBackupDate,
        billing: {
          ...prev.billing,
          industry: settings.billing?.industry,
          experienceMode: settings.billing?.experienceMode,
        },
      }));
    }
  }, [settings]);

  const loadStorageMetrics = async () => {
    try {
      const [productCount, invoiceCount, customerCount, khataCount, settingsRows] = await Promise.all([
        db.products.count(),
        db.invoices.count(),
        db.customers.count(),
        db.khataTransactions.count(),
        db.settings.toArray(),
      ]);

      // Sample-based size calculation avoids pulling 25,000 records into JS heap
      const [sampleProducts, sampleInvoices, sampleCustomers] = await Promise.all([
        db.products.limit(20).toArray(),
        db.invoices.limit(20).toArray(),
        db.customers.limit(20).toArray(),
      ]);

      const avgProductBytes = sampleProducts.length > 0 ? (new Blob([JSON.stringify(sampleProducts)]).size / sampleProducts.length) : 300;
      const avgInvoiceBytes = sampleInvoices.length > 0 ? (new Blob([JSON.stringify(sampleInvoices)]).size / sampleInvoices.length) : 800;
      const avgCustomerBytes = sampleCustomers.length > 0 ? (new Blob([JSON.stringify(sampleCustomers)]).size / sampleCustomers.length) : 250;

      const productsSize = Math.round((avgProductBytes * productCount) / 1024);
      const invoicesSize = Math.round((avgInvoiceBytes * invoiceCount) / 1024);
      const customersSize = Math.round((avgCustomerBytes * customerCount + khataCount * 120) / 1024);
      const logoSize = settingsRows[0]?.business?.logo
        ? Math.round(new Blob([settingsRows[0].business.logo]).size / 1024)
        : 0;
      const totalSize = productsSize + invoicesSize + customersSize + logoSize;

      let isPersisted = false;
      if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persisted) {
        isPersisted = await navigator.storage.persisted();
      }

      setStorageMetrics({
        productsCount: productCount,
        productsSizeKB: productsSize,
        invoicesCount: invoiceCount,
        invoicesSizeKB: invoicesSize,
        customersCount: customerCount,
        khataCount: khataCount,
        customersSizeKB: customersSize,
        logoSizeKB: logoSize,
        totalAppSizeKB: totalSize,
        isPersisted,
      });

      if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.estimate) {
        const est = await navigator.storage.estimate();
        if (est.usage !== undefined && est.quota !== undefined) {
          setStorageEstimate({
            usageMB: Math.round((est.usage / (1024 * 1024)) * 100) / 100,
            quotaMB: Math.round(est.quota / (1024 * 1024)),
          });
        }
      }
    } catch (err) {
      console.warn('Failed to calculate storage metrics:', err);
    }
  };

  useEffect(() => {
    loadStorageMetrics();
  }, [activeTab]);

  const handleRequestPersistence = async () => {
    if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persist) {
      const isGranted = await navigator.storage.persist();
      if (isGranted) {
        showToast('Persistent storage granted! Browser will protect PocketBill data.', 'success');
      } else {
        showToast('Browser could not grant persistence. Regular JSON backups recommended.', 'info');
      }
      loadStorageMetrics();
    } else {
      showToast('Storage persistence API not supported on this browser.', 'warning');
    }
  };

  const handleExportInvoicesCsv = async () => {
    const list = await db.invoices.toArray();
    if (list.length === 0) {
      showToast('No invoices found to export', 'info');
      return;
    }
    exportInvoicesToCsv(list);
    showToast(`Exported ${list.length} invoices to CSV`, 'success');
  };

  const handleExportProductsCsv = async () => {
    const list = await db.products.toArray();
    if (list.length === 0) {
      showToast('No products found to export', 'info');
      return;
    }
    exportProductsToCsv(list);
    showToast(`Exported ${list.length} products to CSV`, 'success');
  };

  const handleSave = async () => {
    try {
      await updateSettings(formData);
      showToast('Settings saved successfully', 'success');
    } catch (e: any) {
      showToast('Error saving settings: ' + e.message, 'error');
    }
  };

  const handleExportBackup = async () => {
    try {
      const json = await exportDatabaseToJson();
      const dateStr = new Date().toISOString().split('T')[0];
      downloadFile(json, `PocketBill_Backup_${dateStr}.json`, 'application/json');
      showToast('Backup JSON downloaded successfully', 'success');
      loadStorageMetrics();
    } catch (e: any) {
      showToast('Backup export failed: ' + e.message, 'error');
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const sizeInMB = file.size / (1024 * 1024);
    setImportFileSizeMB(Math.round(sizeInMB * 10) / 10);

    if (sizeInMB > 50) {
      const proceed = window.confirm(
        `Warning: Selected backup file is ${sizeInMB.toFixed(1)} MB (over 50 MB limit). Restoring large backups will parse the entire file into memory before writing, which may cause low-RAM phones to freeze. Do you want to continue?`
      );
      if (!proceed) {
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
      }
    }

    const reader = new FileReader();
    reader.onload = async (event) => {
      const content = event.target?.result as string;

      // Check if file is a Multi-Counter Delta Sync package
      if (content.includes('"pocketbill_delta_sync_v1"')) {
        try {
          const parsed = JSON.parse(content);
          const merged = await mergeDeltaSyncPackage(parsed);
          showToast(
            `Synced: +${merged.invoicesAdded} bills, +${merged.customersAdded} customers, +${merged.purchasesAdded} purchases`,
            'success'
          );
          await loadStorageMetrics();
        } catch (err: any) {
          showToast('Delta sync failed: ' + (err?.message || 'Invalid file'), 'error');
        }
        return;
      }

      // Check if file is AES-256 encrypted
      if (file.name.endsWith('.pbenc') || (content.includes('"cipherText"') && content.includes('"salt"'))) {
        setEncryptedFileContent(content);
        setEncryptedModalMode('decrypt');
        setIsEncryptedModalOpen(true);
        return;
      }

      const previewRes = await inspectBackupPreview(content);
      if (!previewRes.success || !previewRes.preview || !previewRes.parsedData) {
        showToast('Invalid backup file: ' + (previewRes.message || 'Cannot inspect contents'), 'error');
        return;
      }

      setBackupPreview(previewRes.preview);
      setPendingBackupData(previewRes.parsedData);
      setSnapshotDownloaded(false);
      setRestoreProgress(null);
      setPreviewModalOpen(true);
    };
    reader.readAsText(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleConfirmRestore = async () => {
    if (!pendingBackupData) return;
    setIsRestoring(true);
    setRestoreProgress({
      phase: 'starting',
      table: 'initializing',
      processed: 0,
      total: 100,
      percentage: 0,
    });

    try {
      // 1. Create emergency safety snapshot in separate local store and offer download
      const snapshot = await createPreRestoreSafetySnapshot();
      downloadFile(snapshot, `PocketBill_SafetySnapshot_BeforeRestore_${Date.now()}.json`, 'application/json');
      setSnapshotDownloaded(true);

      // 2. Perform atomic restore inside single read-write transaction with live progress
      const res = await restoreDatabaseAtomically(pendingBackupData, 1000, (prog) => {
        setRestoreProgress(prog);
      });

      if (res.success) {
        showToast(res.message, 'success');
        setPreviewModalOpen(false);
        setPendingBackupData(null);
        setBackupPreview(null);
        setRestoreProgress(null);
        const fresh = await db.settings.get('current');
        if (fresh) setFormData(fresh);
        loadStorageMetrics();
      } else {
        showToast('Restore aborted: ' + res.message, 'error');
      }
    } catch (err: any) {
      showToast('Unexpected restore failure: ' + (err?.message || err), 'error');
    } finally {
      setIsRestoring(false);
    }
  };

  const handleClearDemoData = async () => {
    if (window.confirm('Are you sure you want to delete all demo products and customers? Your settings will be preserved.')) {
      await clearDemoData();
      showToast('Demo data cleared', 'info');
    }
  };

  const handleFactoryReset = async () => {
    if (
      window.confirm('FACTORY RESET: This will wipe all local products, customers, and invoice history from IndexedDB. Are you sure?')
    ) {
      await resetDatabase();
      const fresh = await db.settings.get('current');
      if (fresh) setFormData(fresh);
      showToast('Application reset to factory defaults', 'info');
    }
  };

  return (
    <div className="space-y-4 max-w-5xl mx-auto pb-12">
      {/* Top Banner with Preset Wizard */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-3 sm:p-4 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-bold text-sm sm:text-base text-neutral-900 dark:text-neutral-100 flex items-center gap-1.5">
            <Store className="w-4 h-4 text-brand-700 dark:text-brand-400" />
            <span>Store Configuration & Preferences</span>
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Current Industry: <strong className="capitalize">{formData.billing.industry || 'Kirana'}</strong> • Mode: <strong className="capitalize">{formData.billing.experienceMode || 'Standard'}</strong>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setIsCustomizerOpen(true)}
            className="gap-1.5 border-border text-content hover:bg-surface-subtle font-semibold"
          >
            <Sliders className="w-3.5 h-3.5 text-brand-600" />
            <span>Customize Pack & Layout</span>
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={() => setIsFirstRunWizardOpen(true)}
            className="gap-1.5 border-brand-300 dark:border-brand-800 text-brand-800 dark:text-brand-300 bg-brand-50/50 dark:bg-brand-950/20 hover:bg-brand-100 font-semibold"
          >
            <Sparkles className="w-3.5 h-3.5 text-brand-600" />
            <span>Setup Wizard</span>
          </Button>
        </div>
      </div>

      {/* Settings Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 text-xs -mx-1 px-1">
        {[
          { id: 'business', label: tLang('settings.tab_business'), icon: Store },
          { id: 'printer', label: tLang('settings.tab_printer'), icon: Printer },
          { id: 'invoice', label: tLang('settings.tab_invoice'), icon: FileText },
          { id: 'tax', label: tLang('settings.tab_tax'), icon: Percent },
          { id: 'billing', label: tLang('settings.tab_billing'), icon: Sliders },
          { id: 'security', label: 'Security & PIN', icon: ShieldCheck },
          { id: 'data', label: tLang('settings.tab_data'), icon: HardDrive },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-medium transition-all shrink-0 ${activeTab === tab.id
                  ? 'bg-[#162d24] text-white shadow-xs font-semibold'
                  : 'bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100'
                }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {activeTab === 'printer' ? (
        <PrinterSetupSection
          settings={formData}
          onUpdatePrinterSettings={async (newPrinterSettings) => {
            const updated = { ...formData, printer: newPrinterSettings };
            setFormData(updated);
            await updateSettings(updated);
          }}
        />
      ) : (
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 sm:p-6 shadow-xs space-y-6">
          {/* Tab 1: Business Profile */}
        {activeTab === 'business' && (
          <div className="space-y-4">
            {/* Domain & Industry Pack Selector */}
            <div className="p-4 rounded-xl border border-brand-200 dark:border-brand-900/60 bg-brand-50/40 dark:bg-brand-950/20 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h4 className="font-bold text-sm text-neutral-900 dark:text-neutral-100 flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                    <span>Business Domain & Industry Pack</span>
                  </h4>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    Click to switch your business pack. This adapts product terminology, invoices, and specialized counters.
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setIsFirstRunWizardOpen(true)}
                  className="shrink-0 text-xs gap-1 border-brand-300 dark:border-brand-800 text-brand-800 dark:text-brand-300 bg-white dark:bg-neutral-900"
                >
                  <Sparkles className="w-3.5 h-3.5 text-brand-600" />
                  <span>Setup Wizard</span>
                </Button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 pt-1">
                {allPacks.map((pack) => {
                  const isCurrent = activePack.id === pack.id;
                  return (
                    <button
                      key={pack.id}
                      type="button"
                      onClick={async () => {
                        await setActivePackId(pack.id);
                        setFormData((prev) => ({
                          ...prev,
                          billing: { ...prev.billing, industry: pack.id as import('@/types/models').IndustryType },
                        }));
                        showToast(`Switched business pack to ${pack.name}`, 'success');
                      }}
                      className={`p-2.5 rounded-lg border text-left flex flex-col justify-between transition-all ${
                        isCurrent
                          ? 'border-brand-600 dark:border-brand-500 bg-brand-50 dark:bg-brand-950/50 ring-2 ring-brand-500 shadow-xs'
                          : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 hover:border-brand-400'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-xs text-neutral-900 dark:text-neutral-100 line-clamp-1">
                          {pack.name}
                        </span>
                        {isCurrent && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400 shrink-0 ml-1" />
                        )}
                      </div>
                      <span className="text-[10px] text-neutral-500 line-clamp-1 mt-1">
                        {pack.description || pack.id}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 pb-2 border-b border-neutral-100 dark:border-neutral-800">
              {tLang('settings.tab_business')}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Input
                label={tLang('settings.business_name')}
                value={formData.business.name}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    business: { ...formData.business, name: e.target.value },
                  })
                }
              />

              <Input
                label={tLang('settings.tagline')}
                value={formData.business.tagline || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    business: { ...formData.business, tagline: e.target.value },
                  })
                }
              />
            </div>

            <Input
              label={tLang('settings.address')}
              value={formData.business.address}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  business: { ...formData.business, address: e.target.value },
                })
              }
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Input
                label={tLang('settings.phone')}
                value={formData.business.phone}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    business: { ...formData.business, phone: e.target.value },
                  })
                }
              />

              <Input
                label={tLang('settings.email')}
                value={formData.business.email || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    business: { ...formData.business, email: e.target.value },
                  })
                }
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Input
                label={tLang('settings.gstin')}
                value={formData.business.gstin || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    business: { ...formData.business, gstin: e.target.value.toUpperCase() },
                  })
                }
              />

              <div>
                <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                  {tLang('settings.state')}
                </label>
                <select
                  className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 text-sm h-9 px-3"
                  value={formData.business.state}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      business: { ...formData.business, state: e.target.value },
                      tax: { ...formData.tax, sellerState: e.target.value },
                    })
                  }
                >
                  {INDIAN_STATES.map((s) => (
                    <option key={s.code} value={s.name}>
                      {s.name} ({s.code})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <h4 className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 pt-3 border-t border-neutral-100 dark:border-neutral-800">
              {tLang('settings.bank_details')}
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Input
                label="Bank Name"
                placeholder="e.g. HDFC Bank"
                value={formData.business.bankDetails?.bankName || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    business: {
                      ...formData.business,
                      bankDetails: {
                        ...formData.business.bankDetails!,
                        bankName: e.target.value,
                      },
                    },
                  })
                }
              />

              <Input
                label="Account Number"
                placeholder="e.g. 50200012345678"
                value={formData.business.bankDetails?.accountNumber || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    business: {
                      ...formData.business,
                      bankDetails: {
                        ...formData.business.bankDetails!,
                        accountNumber: e.target.value,
                      },
                    },
                  })
                }
              />

              <Input
                label="IFSC Code"
                placeholder="e.g. HDFC0001234"
                value={formData.business.bankDetails?.ifsc || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    business: {
                      ...formData.business,
                      bankDetails: {
                        ...formData.business.bankDetails!,
                        ifsc: e.target.value.toUpperCase(),
                      },
                    },
                  })
                }
              />

              <Input
                label="UPI ID / VPA"
                placeholder="e.g. storename@okaxis"
                value={formData.business.bankDetails?.upiId || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    business: {
                      ...formData.business,
                      bankDetails: {
                        ...formData.business.bankDetails!,
                        upiId: e.target.value,
                      },
                    },
                  })
                }
              />
            </div>

            <div className="pt-2 flex items-center justify-between gap-3">
              <span className="text-xs text-neutral-500">
                Print a counter UPI QR standee poster for customers to scan &amp; pay.
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={async () => {
                  const res = await printShopQrStandee(formData.business);
                  if (!res.success && res.error) {
                    showToast(res.error, 'warning');
                  }
                }}
              >
                <Printer className="w-3.5 h-3.5 mr-1.5" />
                <span>Print Shop UPI Standee</span>
              </Button>
            </div>
          </div>
        )}

        {/* Tab 2: Invoice & Print Settings */}
        {activeTab === 'invoice' && (
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 pb-2 border-b border-neutral-100 dark:border-neutral-800">
              Invoice Formatting & Numbering
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <Input
                label="Invoice Prefix"
                value={formData.invoice.prefix}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    invoice: { ...formData.invoice, prefix: e.target.value },
                  })
                }
              />

              <Input
                label="Next Invoice Sequence #"
                type="number"
                min="1"
                value={formData.invoice.nextNumber}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    invoice: { ...formData.invoice, nextNumber: parseInt(e.target.value) || 1 },
                  })
                }
              />

              <div>
                <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                  Default Receipt Format
                </label>
                <select
                  className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 text-sm h-9 px-3"
                  value={formData.invoice.receiptSize}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      invoice: { ...formData.invoice, receiptSize: e.target.value as any },
                    })
                  }
                >
                  <option value="80mm">80mm Thermal (Standard POS)</option>
                  <option value="58mm">58mm Thermal (Compact Pocket POS)</option>
                  <option value="a4">A4 Full Sheet (Tax Invoice)</option>
                </select>
              </div>
            </div>

            <Input
              label="Invoice Footer Note"
              value={formData.invoice.invoiceFooterText}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  invoice: { ...formData.invoice, invoiceFooterText: e.target.value },
                })
              }
            />

            <div>
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                Terms & Conditions
              </label>
              <textarea
                rows={3}
                className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 text-xs p-3"
                value={formData.invoice.termsAndConditions}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    invoice: { ...formData.invoice, termsAndConditions: e.target.value },
                  })
                }
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2">
              <label className="flex items-center gap-2 text-xs text-neutral-700 dark:text-neutral-300">
                <input
                  type="checkbox"
                  checked={formData.invoice.showHsn}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      invoice: { ...formData.invoice, showHsn: e.target.checked },
                    })
                  }
                  className="w-4 h-4 accent-brand-600 rounded"
                />
                <span>Show HSN / SAC Codes</span>
              </label>

              <label className="flex items-center gap-2 text-xs text-neutral-700 dark:text-neutral-300">
                <input
                  type="checkbox"
                  checked={formData.invoice.showGstin}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      invoice: { ...formData.invoice, showGstin: e.target.checked },
                    })
                  }
                  className="w-4 h-4 accent-brand-600 rounded"
                />
                <span>Show GSTIN on Receipt</span>
              </label>

              <label className="flex items-center gap-2 text-xs text-neutral-700 dark:text-neutral-300">
                <input
                  type="checkbox"
                  checked={formData.invoice.showBankDetails}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      invoice: { ...formData.invoice, showBankDetails: e.target.checked },
                    })
                  }
                  className="w-4 h-4 accent-brand-600 rounded"
                />
                <span>Print Bank / UPI Info</span>
              </label>
            </div>
          </div>
        )}

        {/* Tab 3: GST Settings */}
        {activeTab === 'tax' && (
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 pb-2 border-b border-neutral-100 dark:border-neutral-800">
              Goods and Services Tax (GST) Engine Settings
            </h3>

            <div className="p-3.5 bg-brand-50/60 dark:bg-brand-950/30 border border-brand-200 dark:border-brand-900 rounded-lg text-xs space-y-1">
              <span className="font-semibold text-brand-900 dark:text-brand-300 block">
                Statutory Notice:
              </span>
              <p className="text-neutral-600 dark:text-neutral-400">
                Tax calculation rules are configurable. Please verify applicable GST rates, invoice numbering rules, and thresholds with your tax advisor.
              </p>
            </div>

            <div className="flex items-center justify-between py-2 border-b border-neutral-100 dark:border-neutral-800">
              <div>
                <span className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                  Enable GST Calculations
                </span>
                <p className="text-[11px] text-neutral-500">
                  When disabled, bills are created without tax breakdowns
                </p>
              </div>
              <input
                type="checkbox"
                checked={formData.tax.gstEnabled}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    tax: { ...formData.tax, gstEnabled: e.target.checked },
                  })
                }
                className="w-4 h-4 accent-brand-600 rounded"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                  Default Product Pricing Mode
                </label>
                <select
                  className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 text-sm h-9 px-3"
                  value={formData.tax.defaultPricingType}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      tax: { ...formData.tax, defaultPricingType: e.target.value as any },
                    })
                  }
                >
                  <option value="exclusive">Tax Exclusive (+ GST calculated on top)</option>
                  <option value="inclusive">Tax Inclusive (GST included in retail price)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                  Default GST Slab
                </label>
                <select
                  className="w-full rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 text-sm h-9 px-3"
                  value={formData.tax.defaultGstRate}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      tax: { ...formData.tax, defaultGstRate: parseFloat(e.target.value) },
                    })
                  }
                >
                  {STANDARD_GST_RATES.map((r) => (
                    <option key={r} value={r}>
                      {r === 0 ? '0% Nil' : `${r}%`}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}

        {/* Tab 4: Billing Preferences */}
        {activeTab === 'billing' && (
          <div className="space-y-5">
            <div>
              <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 pb-1">
                Point of Sale Experience Level
              </h3>
              <p className="text-xs text-neutral-500 mb-3">
                Configure your billing screen complexity to match your store counter workflow:
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  { id: 'simple', title: 'Simple Mode', badge: 'Kiosk / Fast Food', desc: 'Minimal controls, large touch counter, instant payment. Hides discounts & charges.' },
                  { id: 'standard', title: 'Standard Mode', badge: 'Retail / Kirana', desc: 'Complete product catalogue, customer Khata, bill discounts, round-off, and GST summary.' },
                  { id: 'advanced', title: 'Advanced Mode', badge: 'Wholesale / B2B', desc: 'Inline price edits, Interstate IGST toggles, delivery/packaging fees, and HSN codes.' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      const next = {
                        ...formData,
                        billing: { ...formData.billing, experienceMode: m.id as any },
                      };
                      setFormData(next);
                      updateSettings(next);
                      showToast(`POS Mode set to ${m.title}`, 'info');
                    }}
                    className={`p-3.5 rounded-xl border text-left transition-all ${
                      (formData.billing.experienceMode || 'standard') === m.id
                        ? 'border-brand-600 bg-brand-50/60 dark:bg-brand-950/40 ring-1 ring-brand-500'
                        : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-300'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-xs text-neutral-900 dark:text-neutral-100">{m.title}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 font-semibold">{m.badge}</span>
                    </div>
                    <p className="text-[11px] text-neutral-500 leading-relaxed mt-1">{m.desc}</p>
                  </button>
                ))}
              </div>
            </div>

            <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 pb-2 border-b border-neutral-100 dark:border-neutral-800 pt-2">
              Point of Sale Operation Controls
            </h3>

            <div className="space-y-3 divide-y divide-neutral-100 dark:divide-neutral-800 text-xs">
              <div className="flex items-center justify-between py-2">
                <div>
                  <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                    Track Inventory Automatically
                  </span>
                  <p className="text-neutral-500">Auto-deduct stock when invoice is finalized</p>
                </div>
                <input
                  type="checkbox"
                  checked={formData.billing.trackInventory}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      billing: { ...formData.billing, trackInventory: e.target.checked },
                    })
                  }
                  className="w-4 h-4 accent-brand-600 rounded"
                />
              </div>

              <div className="flex items-center justify-between py-2">
                <div>
                  <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                    Allow Negative Stock
                  </span>
                  <p className="text-neutral-500">Allow billing even when stock reaches 0</p>
                </div>
                <input
                  type="checkbox"
                  checked={formData.billing.allowNegativeStock}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      billing: { ...formData.billing, allowNegativeStock: e.target.checked },
                    })
                  }
                  className="w-4 h-4 accent-brand-600 rounded"
                />
              </div>

              <div className="flex items-center justify-between py-2">
                <div>
                  <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                    Allow Price Editing in POS
                  </span>
                  <p className="text-neutral-500">Cashier can edit unit prices during billing</p>
                </div>
                <input
                  type="checkbox"
                  checked={formData.billing.allowPriceEditing}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      billing: { ...formData.billing, allowPriceEditing: e.target.checked },
                    })
                  }
                  className="w-4 h-4 accent-brand-600 rounded"
                />
              </div>

              <div className="flex items-center justify-between py-2">
                <div>
                  <span className="font-semibold text-neutral-900 dark:text-neutral-100 flex items-center gap-1.5">
                    <Volume2 className="w-4 h-4 text-brand-600" />
                    <span>Virtual Digital Voice Soundbox</span>
                  </span>
                  <p className="text-neutral-500">Offline speech voice announces payment amount on successful checkout</p>
                </div>
                <input
                  type="checkbox"
                  checked={formData.billing.voiceAnnounce ?? true}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      billing: { ...formData.billing, voiceAnnounce: e.target.checked },
                    })
                  }
                  className="w-4 h-4 accent-brand-600 rounded"
                />
              </div>

              {formData.billing.voiceAnnounce !== false && (
                <div className="flex items-center justify-between py-2 pl-6">
                  <div>
                    <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                      Soundbox Voice Language
                    </span>
                    <p className="text-neutral-500">Language for spoken payment announcements</p>
                  </div>
                  <select
                    className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 text-xs h-8 px-2.5"
                    value={formData.billing.voiceLanguage || 'en-IN'}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        billing: { ...formData.billing, voiceLanguage: e.target.value },
                      })
                    }
                  >
                    <option value="en-IN">English (India)</option>
                    <option value="hi-IN">Hindi (हिंदी)</option>
                    <option value="ta-IN">Tamil (தமிழ்)</option>
                    <option value="te-IN">Telugu (తెలుగు)</option>
                    <option value="mr-IN">Marathi (मराठी)</option>
                  </select>
                </div>
              )}

              <div className="flex items-center justify-between py-2">
                <div>
                  <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                    Display MRP & Customer Savings on Bill
                  </span>
                  <p className="text-neutral-500">Prints "You Saved ₹XX (X%)" prominently on receipts</p>
                </div>
                <input
                  type="checkbox"
                  checked={formData.billing.showSavingsOnReceipt ?? true}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      billing: {
                        ...formData.billing,
                        showSavingsOnReceipt: e.target.checked,
                        showMrpOnReceipt: e.target.checked,
                      },
                    })
                  }
                  className="w-4 h-4 accent-brand-600 rounded"
                />
              </div>

              <div className="flex items-center justify-between py-2">
                <div>
                  <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                    Audio Feedback
                  </span>
                  <p className="text-neutral-500">Chime on bill checkout and item add</p>
                </div>
                <input
                  type="checkbox"
                  checked={formData.ui.soundEffects}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      ui: { ...formData.ui, soundEffects: e.target.checked },
                    })
                  }
                  className="w-4 h-4 accent-brand-600 rounded"
                />
              </div>

              <div className="flex items-center justify-between py-2 border-t border-neutral-100 dark:border-neutral-800">
                <div>
                  <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                    Application Text Size (Accessibility)
                  </span>
                  <p className="text-neutral-500">Increase font sizes across POS and forms for easier counter viewing</p>
                </div>
                <select
                  className="rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 text-xs h-8 px-2.5 font-medium"
                  value={formData.ui.textSize || 'normal'}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      ui: { ...formData.ui, textSize: e.target.value as any },
                    })
                  }
                >
                  <option value="normal">Normal (Standard)</option>
                  <option value="large">Large (High Readability)</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {/* Tab 5: Storage Intelligence, Data Management & Backup */}
        {activeTab === 'data' && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-neutral-100 dark:border-neutral-800">
              <div>
                <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                  Storage Intelligence & Data Management
                </h3>
                <p className="text-xs text-neutral-500">
                  Inspect real IndexedDB storage footprint, configure browser persistence, and export safety backups.
                </p>
              </div>

              {storageMetrics && (
                <div className="flex items-center gap-2">
                  {storageMetrics.isPersisted ? (
                    <Pill variant="success" size="sm" className="gap-1.5 font-semibold">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Persistent Storage Active</span>
                    </Pill>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={handleRequestPersistence}
                      className="text-xs py-1 h-7 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800 bg-amber-50/50 hover:bg-amber-100"
                      title="Ask browser to protect IndexedDB data from automatic cleanup under storage pressure"
                    >
                      <ShieldAlert className="w-3.5 h-3.5 text-amber-600 mr-1" />
                      <span>Enable Persistent Storage</span>
                    </Button>
                  )}
                </div>
              )}
            </div>

            {/* PWA App Installation & Offline Status Card */}
            <div className="p-4 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-700 text-white font-bold flex items-center justify-center shrink-0 shadow-xs">
                  PB
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="font-bold text-sm text-neutral-900 dark:text-neutral-100">
                      PocketBill Offline App (PWA)
                    </h4>
                    {isInstalled ? (
                      <Pill variant="success" size="sm" className="gap-1 font-bold">
                        <CheckCircle2 className="w-3 h-3 text-emerald-700 dark:text-emerald-300" />
                        <span>Installed</span>
                      </Pill>
                    ) : (
                      <Pill variant="warning" size="sm" className="gap-1 font-bold">
                        <span>Web Browser Mode</span>
                      </Pill>
                    )}
                  </div>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                    {isInstalled
                      ? 'PocketBill is running as an installed standalone app with direct hardware and offline storage access.'
                      : 'Install PocketBill to launch full-screen directly from your desktop or phone home screen without internet.'}
                  </p>
                </div>
              </div>

              {!isInstalled ? (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={canDirectInstall ? promptInstall : openInstallGuide}
                  className="gap-1.5 shrink-0 bg-emerald-700 hover:bg-emerald-600 text-white font-bold"
                >
                  <Download className="w-4 h-4" />
                  <span>Install App</span>
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={openInstallGuide}
                  className="gap-1.5 shrink-0 text-xs"
                >
                  <span>Installation Guide</span>
                </Button>
              )}
            </div>

            {/* Storage Usage Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 bg-neutral-50 dark:bg-neutral-850 rounded-xl border border-neutral-200 dark:border-neutral-800 space-y-1">
                <p className="text-[11px] text-neutral-500 font-medium">Product Catalog</p>
                <p className="text-lg font-bold text-neutral-900 dark:text-neutral-100">
                  {storageMetrics?.productsCount || 0} items
                </p>
                <p className="text-[10px] text-neutral-400">
                  ~{storageMetrics?.productsSizeKB || 0} KB data
                </p>
              </div>

              <div className="p-3 bg-neutral-50 dark:bg-neutral-850 rounded-xl border border-neutral-200 dark:border-neutral-800 space-y-1">
                <p className="text-[11px] text-neutral-500 font-medium">Invoices & Bills</p>
                <p className="text-lg font-bold text-neutral-900 dark:text-neutral-100">
                  {storageMetrics?.invoicesCount || 0} bills
                </p>
                <p className="text-[10px] text-neutral-400">
                  ~{storageMetrics?.invoicesSizeKB || 0} KB data
                </p>
              </div>

              <div className="p-3 bg-neutral-50 dark:bg-neutral-850 rounded-xl border border-neutral-200 dark:border-neutral-800 space-y-1">
                <p className="text-[11px] text-neutral-500 font-medium">Customers & Khata</p>
                <p className="text-lg font-bold text-neutral-900 dark:text-neutral-100">
                  {storageMetrics?.customersCount || 0} customers
                </p>
                <p className="text-[10px] text-neutral-400">
                  {storageMetrics?.khataCount || 0} txns (~{storageMetrics?.customersSizeKB || 0} KB)
                </p>
              </div>

              <div className="p-3 bg-neutral-50 dark:bg-neutral-850 rounded-xl border border-neutral-200 dark:border-neutral-800 space-y-1">
                <p className="text-[11px] text-neutral-500 font-medium">Est. PocketBill Footprint</p>
                <p className="text-lg font-bold text-brand-700 dark:text-brand-400">
                  ~{storageMetrics?.totalAppSizeKB || 0} KB
                </p>
                <p className="text-[10px] text-neutral-400">
                  Logo: ~{storageMetrics?.logoSizeKB || 0} KB
                </p>
              </div>
            </div>

            {/* Browser Storage Quota Bar */}
            {storageEstimate && (
              <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5">
                    <HardDrive className="w-4 h-4 text-emerald-600" />
                    <span>Browser-Reported Storage Quota</span>
                  </span>
                  <span className="text-neutral-500">
                    {storageEstimate.usageMB} MB used of ~{storageEstimate.quotaMB} MB available (
                    {Math.max(0.01, (storageEstimate.usageMB / storageEstimate.quotaMB) * 100).toFixed(2)}%)
                  </span>
                </div>
                <div className="w-full bg-neutral-100 dark:bg-neutral-800 h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-emerald-500 h-full rounded-full transition-all"
                    style={{
                      width: `${Math.min(100, Math.max(1, (storageEstimate.usageMB / storageEstimate.quotaMB) * 100))}%`,
                    }}
                  />
                </div>
                <p className="text-[11px] text-neutral-400">
                  * Note: Browser-reported quota includes cached PWA application shell, fonts, and IndexedDB data.
                </p>
              </div>
            )}

            {/* 24-Hour Backup Alert */}
            {(() => {
              const lastBackup = settings.lastBackupAt || settings.lastBackupDate;
              return (!lastBackup || (Date.now() - new Date(lastBackup).getTime()) > 24 * 60 * 60 * 1000);
            })() && (
              <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl flex items-center justify-between gap-3 text-xs text-red-800 dark:text-red-300">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
                  <span>
                    <strong>Backup Notice:</strong> No backup saved in the last 24 hours. Export an encrypted or standard backup now to ensure complete offline safety.
                  </span>
                </div>
                <Button size="xs" variant="primary" onClick={handleExportBackup} className="shrink-0 bg-red-700 hover:bg-red-800 text-white font-semibold">
                  Backup Now
                </Button>
              </div>
            )}

            {/* Offline Data Notice */}
            <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <span className="font-bold">Zero-Cloud Offline Invariant:</span>
                <p>
                  All business data lives 100% on your device. Clearing browser history or website cookies may delete local IndexedDB tables. Download regular JSON safety backups to your phone, pendrive, or PC!
                </p>
              </div>
            </div>

            {/* iOS Safari Storage Purge Notice */}
            <div className="p-3 bg-neutral-50 dark:bg-neutral-850 border border-neutral-200 dark:border-neutral-800 rounded-xl flex items-start gap-2.5 text-xs text-neutral-700 dark:text-neutral-300">
              <ShieldAlert className="w-4 h-4 text-neutral-500 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <span className="font-semibold text-neutral-900 dark:text-neutral-100">iOS / Mobile Safari Storage Notice:</span>
                <p className="text-neutral-500">
                  Apple WebKit may automatically purge IndexedDB data after 7 days without user interaction. To ensure permanent data safety, enable Persistent Storage above, add PocketBill to your Home Screen, and export regular offline backups.
                </p>
              </div>
            </div>

            {/* Backup & Export Hub */}
            <div className="space-y-2 pt-1">
              <span className="text-xs font-bold uppercase tracking-wider text-neutral-700 dark:text-neutral-300 block">
                Data Backup & Spreadsheet Exports
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 border border-neutral-200 dark:border-neutral-800 rounded-xl bg-white dark:bg-neutral-900 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-neutral-900 dark:text-neutral-100">
                      Full System JSON Backup
                    </span>
                    <span className="text-[10px] text-neutral-400">v2.0 Compatible</span>
                  </div>
                  <p className="text-[11px] text-neutral-500">
                    Saves all products, customers, invoices, Khata ledgers, and cash drawer history in one file.
                  </p>
                  <Button
                    variant="primary"
                    size="sm"
                    fullWidth
                    onClick={handleExportBackup}
                    className="gap-1.5"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download Full Backup (.json)</span>
                  </Button>
                </div>

                <div className="p-3.5 border border-neutral-200 dark:border-neutral-800 rounded-xl bg-white dark:bg-neutral-900 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-neutral-900 dark:text-neutral-100">
                      Restore System from Backup
                    </span>
                    <span className="text-[10px] text-neutral-400">Safe Merge</span>
                  </div>
                  <p className="text-[11px] text-neutral-500">
                    Upload a previously saved PocketBill JSON backup to restore all business data.
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,.pbenc"
                    className="hidden"
                    onChange={handleImportFile}
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    fullWidth
                    onClick={() => fileInputRef.current?.click()}
                    className="gap-1.5"
                  >
                    <Upload className="w-4 h-4" />
                    <span>Select & Restore File (.json / .pbenc)</span>
                  </Button>
                </div>

                <div className="p-3.5 border border-neutral-200 dark:border-neutral-800 rounded-xl bg-white dark:bg-neutral-900 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-neutral-900 dark:text-neutral-100 flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-brand-600" />
                      <span>AES-256 Encrypted Backup</span>
                    </span>
                    <span className="text-[10px] text-brand-600 font-semibold">Protected</span>
                  </div>
                  <p className="text-[11px] text-neutral-500">
                    Encrypts all business tables with PBKDF2 (200k rounds) and AES-GCM before file download.
                  </p>
                  <Button
                    variant="primary"
                    size="sm"
                    fullWidth
                    onClick={() => {
                      setEncryptedModalMode('export');
                      setIsEncryptedModalOpen(true);
                    }}
                    className="gap-1.5 bg-[#162d24] hover:bg-[#1f3f33] text-white"
                  >
                    <Lock className="w-4 h-4 text-gold-300" />
                    <span>Export Encrypted (.pbenc)</span>
                  </Button>

                  <Button
                    variant="outline"
                    size="sm"
                    fullWidth
                    onClick={async () => {
                      const today = new Date().toISOString().split('T')[0];
                      const pkg = await exportDeltaSyncPackage(today, settings.business.name || 'Counter');
                      downloadFile(
                        JSON.stringify(pkg, null, 2),
                        `PocketBill_CounterSync_${today}.json`,
                        'application/json'
                      );
                      showToast(`Exported ${pkg.invoices.length} bills for counter/phone sync`, 'success');
                    }}
                    className="gap-1.5 mt-1"
                  >
                    <Download className="w-4 h-4" />
                    <span>Export Today&apos;s Counter Sync (.json)</span>
                  </Button>
                </div>

                <div className="p-3.5 border border-neutral-200 dark:border-neutral-800 rounded-xl bg-white dark:bg-neutral-900 space-y-2">
                  <span className="text-xs font-bold text-neutral-900 dark:text-neutral-100 block">
                    Export Invoices to CSV
                  </span>
                  <p className="text-[11px] text-neutral-500">
                    Spreadsheet of all invoices with customer details, taxable breakdown, and GST.
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    fullWidth
                    onClick={handleExportInvoicesCsv}
                    className="gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Invoices Spreadsheet (.csv)</span>
                  </Button>
                </div>

                <div className="p-3.5 border border-neutral-200 dark:border-neutral-800 rounded-xl bg-white dark:bg-neutral-900 space-y-2">
                  <span className="text-xs font-bold text-neutral-900 dark:text-neutral-100 block">
                    Export Products to CSV
                  </span>
                  <p className="text-[11px] text-neutral-500">
                    Inventory list with selling price, cost price, GST rates, HSN, and stock quantity.
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    fullWidth
                    onClick={handleExportProductsCsv}
                    className="gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Products Spreadsheet (.csv)</span>
                  </Button>
                </div>
              </div>
            </div>

            {/* Clear Data & Reset */}
            <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 space-y-2.5">
              <span className="text-xs font-bold text-rose-600 block">Danger Zone</span>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleClearDemoData}
                  className="text-neutral-600 dark:text-neutral-400 text-xs"
                >
                  <Trash2 className="w-3.5 h-3.5 mr-1" />
                  <span>Clear Demo Products & Customers</span>
                </Button>

                <Button
                  variant="danger"
                  size="sm"
                  onClick={handleFactoryReset}
                  className="text-xs"
                >
                  <RefreshCw className="w-3.5 h-3.5 mr-1" />
                  <span>Factory Reset Database</span>
                </Button>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'security' && <SecuritySettingsTab />}

        {/* Global Save Button */}
        {activeTab !== 'data' && activeTab !== 'security' && (
          <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 flex justify-end">
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={handleSave}
              className="flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 text-gold-300" />
              <span>Save Changes</span>
            </Button>
          </div>
        )}
      </div>
      )}

      <OnboardingWizardModal
        isOpen={isOnboardingOpen}
        onClose={() => {
          setIsOnboardingOpen(false);
          // refresh formData
          db.settings.get('current').then((st) => {
            if (st) setFormData(st);
          });
        }}
      />

      {isFirstRunWizardOpen && (
        <React.Suspense fallback={null}>
          <FirstRunWizardModal
            isOpen={isFirstRunWizardOpen}
            onClose={() => setIsFirstRunWizardOpen(false)}
            onFinish={() => {
              setIsFirstRunWizardOpen(false);
              db.settings.get('current').then((st) => {
                if (st) setFormData(st);
              });
            }}
          />
        </React.Suspense>
      )}

      {isCustomizerOpen && (
        <React.Suspense fallback={null}>
          <LayoutCustomizerModal
            isOpen={isCustomizerOpen}
            onClose={() => setIsCustomizerOpen(false)}
          />
        </React.Suspense>
      )}

      {/* Restore Dry-Run Preview Modal */}
      {previewModalOpen && backupPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-surface-raised border border-border rounded-2xl max-w-lg w-full p-5 shadow-2xl space-y-4 text-content">
            <div className="flex items-center justify-between pb-2 border-b border-border">
              <div className="flex items-center gap-2">
                <HardDrive className="w-5 h-5 text-amber-600" />
                <h3 className="text-base font-bold text-content">Restore Dry-Run Preview</h3>
              </div>
              <Pill variant="warning" size="sm" className="font-bold">
                Pre-Validation Complete
              </Pill>
            </div>

            <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 rounded-xl text-xs space-y-1">
              <p className="font-bold text-amber-950 dark:text-amber-200">
                Review Incoming Data Counts
              </p>
              <p className="text-amber-900/90 dark:text-amber-300">
                Backup file date: <strong>{new Date(backupPreview.exportedAt).toLocaleString()}</strong> (DB v{backupPreview.version}, size: {importFileSizeMB} MB).
                No changes have been written to IndexedDB.
              </p>
              <p className="text-[11px] text-amber-800 dark:text-amber-400">
                Safety snapshot will be saved in separate IndexedDB database (<code className="font-mono">PocketBill_SafetySnapshots</code>) and auto-downloaded before any overwrite.
              </p>
            </div>

            {/* Live Progress Bar during active restore */}
            {isRestoring && restoreProgress && (
              <div className="p-3 bg-brand-50 dark:bg-brand-950/40 border border-brand-300 dark:border-brand-800 rounded-xl text-xs space-y-2">
                <div className="flex items-center justify-between font-semibold text-brand-900 dark:text-brand-200">
                  <span className="capitalize">
                    {restoreProgress.phase}: Table &quot;{restoreProgress.table}&quot;
                  </span>
                  <span>{restoreProgress.percentage}%</span>
                </div>
                <div className="w-full bg-brand-200 dark:bg-brand-900 rounded-full h-2 overflow-hidden">
                  <div
                    className="bg-brand-600 dark:bg-brand-400 h-2 transition-all duration-150"
                    style={{ width: `${restoreProgress.percentage}%` }}
                  />
                </div>
                <div className="text-[11px] text-brand-700 dark:text-brand-300 text-right tabular-nums">
                  {restoreProgress.processed.toLocaleString()} / {restoreProgress.total.toLocaleString()} records
                </div>
              </div>
            )}

            {/* Per-Table Diff Comparison Table */}
            <div className="max-h-56 overflow-y-auto border border-border rounded-xl">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-surface-subtle border-b border-border text-content-muted">
                  <tr>
                    <th className="p-2 font-semibold">Table</th>
                    <th className="p-2 font-semibold text-right">Current Records</th>
                    <th className="p-2 font-semibold text-right text-emerald-700 dark:text-emerald-400">After Restore</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {Object.entries(backupPreview.tableCounts).map(([table, counts]) => (
                    <tr key={table} className="hover:bg-surface-subtle/50">
                      <td className="p-2 font-medium capitalize">{table}</td>
                      <td className="p-2 text-right tabular-nums text-content-muted">{counts.current}</td>
                      <td className="p-2 text-right tabular-nums font-bold text-content">
                        {counts.incoming}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-border">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setPreviewModalOpen(false);
                  setPendingBackupData(null);
                  setBackupPreview(null);
                }}
                disabled={isRestoring}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={handleConfirmRestore}
                disabled={isRestoring}
                className="gap-2 bg-rose-700 hover:bg-rose-800 text-white font-bold"
              >
                {isRestoring ? 'Restoring Atomically...' : 'Confirm & Restore Overwrite'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* AES-256 Encrypted Backup / Decrypt Modal */}
      <EncryptedBackupModal
        isOpen={isEncryptedModalOpen}
        onClose={() => setIsEncryptedModalOpen(false)}
        mode={encryptedModalMode}
        encryptedContentToDecrypt={encryptedFileContent}
        onDecryptedSuccess={async (decryptedJson) => {
          const previewRes = await inspectBackupPreview(decryptedJson);
          if (previewRes.success && previewRes.preview && previewRes.parsedData) {
            setBackupPreview(previewRes.preview);
            setPendingBackupData(previewRes.parsedData);
            setSnapshotDownloaded(false);
            setRestoreProgress(null);
            setPreviewModalOpen(true);
          } else {
            showToast('Decrypted backup content is invalid: ' + (previewRes.message || ''), 'error');
          }
        }}
        onToast={showToast}
      />
    </div>
  );
};
