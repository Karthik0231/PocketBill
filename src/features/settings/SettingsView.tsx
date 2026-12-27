import { useAuth } from '@/context/AuthContext';
import { branch } from '@/lib/database/branch';
import { BranchPanel } from './BranchPanel';
import { exportArchive, inspectArchive, restoreArchive } from '@/lib/export/large-backup';
import { auditBackupPerformed } from '@/lib/security/permissions';
import { Modal } from '@/components/ui/Modal';
import { ChevronDown } from 'lucide-react';
import React, { useState, useEffect, useRef } from 'react';
import { useSettings } from '@/context/SettingsContext';
import { useToast } from '@/context/ToastContext';
import { usePwa } from '@/context/PwaContext';
import { INDIAN_STATES, STANDARD_GST_RATES } from '@/lib/calculations/gst';
import {
  exportDatabaseToJson,
  downloadFile,
  inspectBackupPreview,
  saveSafetySnapshotToStore,
  getSafetyArchive,
  restoreDatabaseAtomically,
  BackupPreview,
  BackupData,
} from '@/lib/export/json-backup';
import { exportRegister } from '@/lib/export/csv-export';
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
  const { currentUser, securitySettings, lockScreen } = useAuth();
  const { t } = useTranslation();
  if (currentUser && currentUser.role !== 'owner') {
    return <section className="pb-page space-y-4">
      <h1 className="pb-section-title">{t('nav.settings')}</h1>
      <p role="status">{t('data.owner')}</p>
      {securitySettings.pinLockEnabled && <Button onClick={lockScreen}>{t('ui.security_pin')}</Button>}
    </section>;
  }
  return <OwnerSettings />;
};

const OwnerSettings: React.FC = () => {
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
  const [pendingBackupData, setPendingBackupData] = useState<BackupData | File | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);
  const [safetyDate, setSafetyDate] = useState('');
  useEffect(() => {
    if (activeTab !== 'data') return;
    let stale = false;
    getSafetyArchive().then(archive => {
      if (!stale) setSafetyDate(archive?.createdAt ?? '');
    }).catch(() => { if (!stale) setSafetyDate(''); });
    return () => { stale = true; };
  }, [activeTab, isRestoring]);

  useEffect(() => {
    if (!isRestoring) return;
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [isRestoring]);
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

  const [choosingPack, setChoosingPack] = useState(false);
  const previousNumber = useRef(settings.invoice.nextNumber);
  const isInitializedRef = useRef(false);
  useEffect(() => {
    const priorNumber = previousNumber.current;
    previousNumber.current = settings.invoice.nextNumber;

    if (!isInitializedRef.current) {
      setFormData(settings);
      isInitializedRef.current = true;
    } else {
      // Sync external immediate-save slices (theme, printer, backup timestamp, industry) without wiping unsaved edits
      setFormData((prev) => ({
        ...prev,
        ui: { ...settings.ui, soundEffects: prev.ui.soundEffects, textSize: prev.ui.textSize },
        invoice: prev.invoice.nextNumber === priorNumber
          ? { ...prev.invoice, nextNumber: settings.invoice.nextNumber } : prev.invoice,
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
    if (activeTab === 'data') loadStorageMetrics();
  }, [activeTab]);

  const handleRequestPersistence = async () => {
    if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persist) {
      const isGranted = await navigator.storage.persist();
      if (isGranted) {
        showToast(tLang('ui.persistent_storage_granted_browser_will_prote'), 'success');
      } else {
        showToast(tLang('ui.browser_could_not_grant_persistence_regular_j'), 'info');
      }
      loadStorageMetrics();
    } else {
      showToast(tLang('ui.storage_persistence_api_not_supported_on_this'), 'warning');
    }
  };

  const [exporting, setExporting] = useState(false);
  const exportCsv = async (kind: 'Invoices' | 'Products') => {
    if (exporting) return;
    setExporting(true);
    try {
      const count = await exportRegister(kind);
      const invoices = kind === 'Invoices';
      if (!count) showToast(tLang(invoices ? 'ui.no_invoices_found_to_export' : 'ui.no_products_found_to_export'), 'info');
      else showToast(tLang(invoices ? 'notice.invoices_exported_to_csv' : 'notice.products_exported_to_csv') + ': ' + count, 'success');
    } catch {
      showToast(tLang('common.error'), 'error');
    } finally {
      setExporting(false);
    }
  };

  const cancelRestore = () => {
    if (isRestoring) return;
    setPreviewModalOpen(false);
    setPendingBackupData(null);
    setBackupPreview(null);
  };

  const handleSave = async () => {
    const invalid = document.querySelector<HTMLInputElement>('.settings-layout input:invalid');
    if (invalid) {
      invalid.reportValidity();
      return;
    }
    try {
      const { business, invoice, tax, billing, ui } = formData;
      await updateSettings({ business, invoice, tax, billing, ui });
      showToast(tLang('ui.settings_saved_successfully'), 'success');
    } catch (e: any) {
      showToast('Error saving settings: ' + e.message, 'error');
    }
  };

  useEffect(() => {
    const save = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 's' || document.querySelector('dialog[open]')) return;
      const button = document.querySelector<HTMLButtonElement>('.settings-save button');
      if (button) {
        event.preventDefault();
        if (!event.repeat) button.click();
      }
    };
    window.addEventListener('keydown', save);
    return () => window.removeEventListener('keydown', save);
  }, []);

  const handleArchive = async () => {
    setExporting(true);
    try {
      const file = await exportArchive();
      const now = new Date().toISOString();
      downloadFile(file, 'PocketBill_' + branch + '_' + now.slice(0, 10) + '.pbar', file.type);
      await db.settings.update('current', { lastBackupAt: now });
      auditBackupPerformed('PocketBill archive');
      showToast(tLang('ui.local_database_backup_exported_successfully'), 'success');
    } catch {
      showToast(tLang('archive.failure'), 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleExportBackup = async () => {
    try {
      const json = await exportDatabaseToJson();
      const dateStr = new Date().toISOString().split('T')[0];
      downloadFile(json, `PocketBill_${branch}_Backup_${dateStr}.json`, 'application/json');
      showToast(tLang('ui.backup_json_downloaded_successfully'), 'success');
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

    if (file.name.toLowerCase().endsWith('.pbar')) {
      e.target.value = '';
      try {
        setBackupPreview(await inspectArchive(file));
        setPendingBackupData(file);
        setRestoreProgress(null);
        setPreviewModalOpen(true);
      } catch {
        showToast(tLang('archive.failure'), 'error');
      }
      return;
    }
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
      const snapshot = await exportArchive();
      await saveSafetySnapshotToStore(snapshot);
      downloadFile(snapshot, 'PocketBill_SafetySnapshot_' + branch + '_' + Date.now() + '.pbar', snapshot.type);

      const res = pendingBackupData instanceof File
        ? await restoreArchive(pendingBackupData, setRestoreProgress).then(() => ({ success: true, message: tLang('notice.restored') }))
        : await restoreDatabaseAtomically(pendingBackupData, 1000, setRestoreProgress);

      if (res.success) {
        if (await db.staffUsers.filter(user => !!user.restoredOwner).first()) {
          window.location.reload();
          return;
        }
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
      showToast(tLang('archive.failure'), 'error');
    } finally {
      setIsRestoring(false);
    }
  };

  const handleClearDemoData = async () => {
    if (window.confirm(tLang('ui.remove_unchanged_unused_sample_products_and_c'))) {
      const count = await clearDemoData();
      showToast('Sample records removed · ' + count, 'info');
    }
  };

  const handleFactoryReset = async () => {
    if (
      window.confirm(tLang('ui.factory_reset_this_will_wipe_all_local_produc'))
    ) {
      try {
        await resetDatabase();
      } catch {
        showToast(tLang('data.linked'), 'error');
        return;
      }
      const fresh = await db.settings.get('current');
      if (fresh) setFormData(fresh);
      showToast(tLang('ui.application_reset_to_factory_defaults'), 'info');
    }
  };

  const tabs = [
          { id: 'business', label: tLang('settings.tab_business'), icon: Store },
          { id: 'printer', label: tLang('settings.tab_printer'), icon: Printer },
          { id: 'invoice', label: tLang('settings.tab_invoice'), icon: FileText },
          { id: 'tax', label: tLang('settings.tab_tax'), icon: Percent },
          { id: 'billing', label: tLang('settings.tab_billing'), icon: Sliders },
          { id: 'security', label: tLang('ui.security_pin'), icon: ShieldCheck },
          { id: 'data', label: tLang('settings.tab_data'), icon: HardDrive },
        ] as const;
  const openSection = (id: typeof activeTab) => {
    const invalid = document.querySelector<HTMLInputElement>('.settings-layout input:invalid');
    if (invalid) invalid.reportValidity();
    else setActiveTab(id);
  };

  return (
    <div className="pb-page settings-page">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button className="settings-identity" type="button" onClick={() => setChoosingPack(true)} aria-haspopup="dialog">
          <Building2 size={21}/>
          <span><span className="block text-xs text-content-muted">{tLang('ui.current_industry')}</span>
          <strong>{activePack.name}</strong></span>
          <ChevronDown size={16}/>
        </button>
        <div className="flex flex-wrap items-center gap-2">

          <Button
            size="sm"
            variant="outline"
            onClick={() => setIsCustomizerOpen(true)}
            className="gap-1.5 border-border text-content hover:bg-surface-subtle font-semibold"
          >
            <Sliders className="w-3.5 h-3.5 text-brand-600" />
            <span>{tLang('ui.customize_pack_layout')}</span>
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={() => setIsFirstRunWizardOpen(true)}
            className="gap-1.5 border-brand-300 dark:border-brand-800 text-brand-800 dark:text-brand-300 bg-brand-50/50 dark:bg-brand-950/20 hover:bg-brand-100 font-semibold"
          >
            <Sparkles className="w-3.5 h-3.5 text-brand-600" />
            <span>{tLang('ui.setup_wizard')}</span>
          </Button>
        </div>
        <Modal isOpen={choosingPack} onClose={() => setChoosingPack(false)} title={tLang('ui.business_domain_industry_pack')} size="xl">
          <p className="text-sm text-content-muted mb-4">{tLang('ui.click_to_switch_your_business_pack_this_adapt')}</p>
          <div className="grid sm:grid-cols-2 gap-2">
            {allPacks.map(pack => (
              <button key={pack.id} type="button" aria-pressed={activePack.id === pack.id}
                className="pack-choice" onClick={async () => {
                  try {
                    if (activePack.id === pack.id) return setChoosingPack(false);
                    const [products, invoices] = await Promise.all([db.products.count(), db.invoices.count()]);
                    const preview = [activePack.name + ' / ' + pack.name, tLang('pack.shared'),
                      tLang('nav.products') + ' ' + products, tLang('nav.invoices') + ' ' + invoices];
                    if (!window.confirm(preview.join('\n'))) return;
                    await setActivePackId(pack.id);
                    setChoosingPack(false);
                    showToast(`${tLang('notice.business_type_changed')}: ${pack.name}`, 'success');
                  } catch { showToast(tLang('common.error'), 'error'); }
                }}>
                <span className="flex justify-between font-semibold mb-1">{pack.name}
                  {activePack.id === pack.id && <CheckCircle2 size={17} />}
                </span>
                <span className="text-xs text-content-muted">{pack.description}</span>
              </button>
            ))}
          </div>
        </Modal>
      </div>

      <div className="settings-layout">
      {/* Settings Navigation Tabs */}
      <label className="flex items-center gap-3 text-sm font-semibold sm:hidden">
        <Sliders size={18} className="shrink-0 text-accent" />
        <select className="min-w-0 flex-1 rounded-lg border border-border-strong bg-surface-raised p-3"
          aria-label={tLang('nav.settings')} value={activeTab} onChange={e => openSection(e.target.value as typeof activeTab)}>
          {tabs.map(tab => <option key={tab.id} value={tab.id}>{tab.label}</option>)}
        </select>
      </label>
      <nav aria-label={tLang('nav.settings')} className="settings-nav">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              aria-current={activeTab === tab.id ? 'page' : undefined}
              onClick={() => openSection(tab.id)}
              className="flex items-center gap-3 px-3 py-2 rounded-lg font-medium transition-colors shrink-0 text-content-muted hover:bg-surface-subtle"

            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>
        <div className="min-w-0">
      {/* Tab Content */}
      {activeTab === 'printer' ? (
        <PrinterSetupSection
          settings={formData}
          onUpdatePrinterSettings={async (newPrinterSettings) => {
            await updateSettings({ printer: newPrinterSettings });

          }}
        />
      ) : (
        <div className="bg-surface-raised border border-border rounded-xl p-4 sm:p-6 shadow-sm space-y-6">
          {/* Tab 1: Business Profile */}
        {activeTab === 'business' && (
          <div className="space-y-4">

            <BranchPanel dirty={JSON.stringify(formData) !== JSON.stringify(settings)} />
                <h3 className="pb-section-title pb-3 border-b border-border">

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
                type="tel"
                autoComplete="tel"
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
                type="email"
                autoComplete="email"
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
                maxLength={15}
                autoCapitalize="characters"
                value={formData.business.gstin || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    business: { ...formData.business, gstin: e.target.value.toUpperCase() },
                  })
                }
              />

              {activePack.id === 'temple-trust' && <>
                <Input label="PAN" maxLength={10} pattern="[A-Z]{5}[0-9]{4}[A-Z]"
                  placeholder="ABCDE1234F" value={formData.business.trustPan || ''}
                  onChange={e => setFormData({ ...formData, business: {
                    ...formData.business, trustPan: e.target.value.toUpperCase(),
                  } })} />
                <Input label={tLang('ui.80g_urn')} value={formData.business.registration80G || ''}
                  onChange={e => setFormData({ ...formData, business: {
                    ...formData.business, registration80G: e.target.value.toUpperCase(),
                  } })} />
              </>}

              <div>
                <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                  {tLang('settings.state')}
                </label>
                <select
                  className="w-full rounded-lg border border-border-strong bg-surface-raised text-content text-sm h-9 px-3"
                  value={formData.business.state}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      business: { ...formData.business, state: e.target.value },
                      tax: { ...formData.tax, sellerState: e.target.value },
                    })
                  }
                >
                  <option value="">—</option>
                  {INDIAN_STATES.map((s) => (
                    <option key={s.code} value={s.name}>
                      {s.name} ({s.code})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <h4 className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 pt-3 border-t border-border">
              {tLang('settings.bank_details')}
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Input
                label={tLang('ui.bank_name')}
                placeholder={tLang('ui.e_g_hdfc_bank')}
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
                label={tLang('ui.account_number')}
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
                label={tLang('ui.ifsc_code')}
                placeholder="e.g. HDFC0001234"
                maxLength={11}
                autoCapitalize="characters"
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
                label={tLang('settings.upi_id')}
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
                {tLang('ui.print_a_counter_upi_qr_standee_poster_for_cus')}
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
                <span>{tLang('ui.print_shop_upi_standee')}</span>
              </Button>
            </div>
          </div>
        )}

        {/* Tab 2: Invoice & Print Settings */}
        {activeTab === 'invoice' && (
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-content pb-2 border-b border-border">
              {tLang('ui.invoice_formatting_numbering')}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <Input
                label={tLang('ui.invoice_prefix')}
                value={formData.invoice.prefix}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    invoice: { ...formData.invoice, prefix: e.target.value },
                  })
                }
              />

              <Input
                label={tLang('ui.next_invoice_sequence')}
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
                  {tLang('ui.default_receipt_format')}
                </label>
                <select
                  className="w-full rounded-lg border border-border-strong bg-surface-raised text-content text-sm h-9 px-3"
                  value={formData.invoice.receiptSize}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      invoice: { ...formData.invoice, receiptSize: e.target.value as any },
                    })
                  }
                >
                  <option value="80mm">{tLang('ui.80mm_thermal_standard_pos')}</option>
                  <option value="58mm">{tLang('ui.58mm_thermal_compact_pocket_pos')}</option>
                  <option value="a4">{tLang('ui.a4_full_sheet_tax_invoice')}</option>
                </select>
              </div>
            </div>

            <Input
              label={tLang('ui.invoice_footer_note')}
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
                {tLang('ui.terms_conditions')}
              </label>
              <textarea
                rows={3}
                className="w-full rounded-lg border border-border-strong bg-surface-raised text-content text-xs p-3"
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
                <span>{tLang('ui.show_hsn_sac_codes')}</span>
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
                <span>{tLang('ui.show_gstin_on_receipt')}</span>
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
                <span>{tLang('ui.print_bank_upi_info')}</span>
              </label>
            </div>
          </div>
        )}

        {/* Tab 3: GST Settings */}
        {activeTab === 'tax' && (
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-content pb-2 border-b border-border">
              {tLang('ui.goods_and_services_tax_gst_engine_settings')}
            </h3>

            <div className="p-3.5 bg-brand-50/60 dark:bg-brand-950/30 border border-brand-200 dark:border-brand-900 rounded-lg text-xs space-y-1">
              <span className="font-semibold text-brand-900 dark:text-brand-300 block">
                {tLang('ui.statutory_notice')}
              </span>
              <p className="text-content-muted">
                {tLang('ui.tax_calculation_rules_are_configurable_please')}
              </p>
            </div>

            <div className="flex items-center justify-between py-2 border-b border-border">
              <div>
                <span className="text-xs font-semibold text-content">
                  {tLang('ui.enable_gst_calculations')}
                </span>
                <p className="text-[11px] text-neutral-500">
                  {tLang('ui.when_disabled_bills_are_created_without_tax_b')}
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
                  {tLang('ui.default_product_pricing_mode')}
                </label>
                <select
                  className="w-full rounded-lg border border-border-strong bg-surface-raised text-content text-sm h-9 px-3"
                  value={formData.tax.defaultPricingType}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      tax: { ...formData.tax, defaultPricingType: e.target.value as any },
                    })
                  }
                >
                  <option value="exclusive">{tLang('ui.tax_exclusive_gst_calculated_on_top')}</option>
                  <option value="inclusive">{tLang('ui.tax_inclusive_gst_included_in_retail_price')}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                  {tLang('ui.default_gst_slab')}
                </label>
                <select
                  className="w-full rounded-lg border border-border-strong bg-surface-raised text-content text-sm h-9 px-3"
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
              <h3 className="text-sm font-semibold text-content pb-1">
                {tLang('ui.point_of_sale_experience_level')}
              </h3>
              <p className="text-xs text-neutral-500 mb-3">
                {tLang('ui.configure_your_billing_screen_complexity_to_m')}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  { id: 'simple', title: tLang('ui.simple_mode_1'), badge: 'Kiosk / Fast Food', desc: 'Minimal controls, large touch counter, instant payment. Hides discounts & charges.' },
                  { id: 'standard', title: tLang('ui.standard_mode'), badge: 'Retail / Kirana', desc: 'Complete product catalogue, customer Khata, bill discounts, round-off, and GST summary.' },
                  { id: 'advanced', title: tLang('ui.advanced_mode_1'), badge: 'Wholesale / B2B', desc: 'Inline price edits, Interstate IGST toggles, delivery/packaging fees, and HSN codes.' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={async () => {
                      try {
                        await updateSettings({ billing: { ...settings.billing, experienceMode: m.id as typeof settings.billing.experienceMode } });
                        showToast(`${tLang('notice.billing_mode')}: ${m.title}`, 'info');
                      } catch { showToast(tLang('common.error'), 'error'); }
                    }}
                    className={`p-3.5 rounded-xl border text-left transition-all ${
                      (formData.billing.experienceMode || 'standard') === m.id
                        ? 'border-brand-600 bg-brand-50/60 dark:bg-brand-950/40 ring-1 ring-brand-500'
                        : 'border-border hover:border-neutral-300'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-xs text-content">{m.title}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-surface-subtle text-neutral-600 dark:text-neutral-300 font-semibold">{m.badge}</span>
                    </div>
                    <p className="text-[11px] text-neutral-500 leading-relaxed mt-1">{m.desc}</p>
                  </button>
                ))}
              </div>
            </div>

            <h3 className="text-sm font-semibold text-content pb-2 border-b border-border pt-2">
              {tLang('ui.point_of_sale_operation_controls')}
            </h3>

            <div className="space-y-3 divide-y divide-border text-xs">
              <div className="flex items-center justify-between py-2">
                <div>
                  <span className="font-semibold text-content">
                    {tLang('ui.track_inventory_automatically')}
                  </span>
                  <p className="text-neutral-500">{tLang('ui.auto_deduct_stock_when_invoice_is_finalized')}</p>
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
                  <span className="font-semibold text-content">
                    {tLang('ui.allow_negative_stock')}
                  </span>
                  <p className="text-neutral-500">{tLang('ui.allow_billing_even_when_stock_reaches_0')}</p>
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
                  <span className="font-semibold text-content">
                    {tLang('ui.allow_price_editing_in_pos')}
                  </span>
                  <p className="text-neutral-500">{tLang('ui.cashier_can_edit_unit_prices_during_billing')}</p>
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
                  <span className="font-semibold text-content flex items-center gap-1.5">
                    <Volume2 className="w-4 h-4 text-brand-600" />
                    <span>{tLang('ui.virtual_digital_voice_soundbox')}</span>
                  </span>
                  <p className="text-neutral-500">{tLang('ui.offline_speech_voice_announces_payment_amount')}</p>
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
                    <span className="font-semibold text-content">
                      {tLang('ui.soundbox_voice_language')}
                    </span>
                    <p className="text-neutral-500">{tLang('ui.language_for_spoken_payment_announcements')}</p>
                  </div>
                  <select
                    className="rounded-lg border border-border-strong bg-surface-raised text-content text-xs h-8 px-2.5"
                    value={formData.billing.voiceLanguage || 'en-IN'}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        billing: { ...formData.billing, voiceLanguage: e.target.value },
                      })
                    }
                  >
                    <option value="en-IN">{tLang('ui.english_india')}</option>
                    <option value="hi-IN">{tLang('ui.hindi')}</option>
                    <option value="ta-IN">{tLang('ui.tamil')}</option>
                    <option value="te-IN">{tLang('ui.telugu')}</option>
                    <option value="mr-IN">{tLang('ui.marathi')}</option>
                  </select>
                </div>
              )}

              <div className="flex items-center justify-between py-2">
                <div>
                  <span className="font-semibold text-content">
                    {tLang('ui.display_mrp_customer_savings_on_bill')}
                  </span>
                  <p className="text-neutral-500">{tLang('ui.prints_you_saved_xx_x_prominently_on_receipts')}</p>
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
                  <span className="font-semibold text-content">
                    {tLang('ui.audio_feedback')}
                  </span>
                  <p className="text-neutral-500">{tLang('ui.chime_on_bill_checkout_and_item_add')}</p>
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

              <div className="flex items-center justify-between py-2 border-t border-border">
                <div>
                  <span className="font-semibold text-content">
                    {tLang('ui.application_text_size_accessibility')}
                  </span>
                  <p className="text-neutral-500">{tLang('ui.increase_font_sizes_across_pos_and_forms_for')}</p>
                </div>
                <select
                  className="rounded-lg border border-border-strong bg-surface-raised text-content text-xs h-8 px-2.5 font-medium"
                  value={formData.ui.textSize || 'normal'}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      ui: { ...formData.ui, textSize: e.target.value as any },
                    })
                  }
                >
                  <option value="normal">{tLang('ui.normal_standard')}</option>
                  <option value="large">{tLang('ui.large_high_readability')}</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {/* Tab 5: Storage Intelligence, Data Management & Backup */}
        {activeTab === 'data' && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-border">
              <div>
                <h3 className="text-sm font-semibold text-content">
                  {tLang('ui.storage_intelligence_data_management')}
                </h3>
                <p className="text-xs text-neutral-500">
                  {tLang('ui.inspect_real_indexeddb_storage_footprint_conf')}
                </p>
              </div>

              {storageMetrics && (
                <div className="flex items-center gap-2">
                  {storageMetrics.isPersisted ? (
                    <Pill variant="success" size="sm" className="gap-1.5 font-semibold">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{tLang('ui.persistent_storage_active')}</span>
                    </Pill>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={handleRequestPersistence}
                      className="text-xs py-1 h-7 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800 bg-amber-50/50 hover:bg-amber-100"
                      title={tLang('ui.ask_browser_to_protect_indexeddb_data_from_au')}
                    >
                      <ShieldAlert className="w-3.5 h-3.5 text-amber-600 mr-1" />
                      <span>{tLang('ui.enable_persistent_storage')}</span>
                    </Button>
                  )}
                </div>
              )}
            </div>

            {/* PWA App Installation & Offline Status Card */}
            <div className="p-4 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-700 text-white font-bold flex items-center justify-center shrink-0 shadow-sm">
                  PB
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="font-bold text-sm text-content">
                      {tLang('ui.pocketbill_offline_app_pwa')}
                    </h4>
                    {isInstalled ? (
                      <Pill variant="success" size="sm" className="gap-1 font-bold">
                        <CheckCircle2 className="w-3 h-3 text-emerald-700 dark:text-emerald-300" />
                        <span>{tLang('ui.installed')}</span>
                      </Pill>
                    ) : (
                      <Pill variant="warning" size="sm" className="gap-1 font-bold">
                        <span>{tLang('ui.web_browser_mode')}</span>
                      </Pill>
                    )}
                  </div>
                  <p className="text-xs text-content-muted mt-0.5">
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
                  <span>{tLang('pos.install_app')}</span>
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={openInstallGuide}
                  className="gap-1.5 shrink-0 text-xs"
                >
                  <span>{tLang('ui.installation_guide')}</span>
                </Button>
              )}
            </div>

            {/* Storage Usage Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 bg-surface-subtle rounded-xl border border-border space-y-1">
                <p className="text-[11px] text-neutral-500 font-medium">{tLang('ui.product_catalog')}</p>
                <p className="text-lg font-bold text-content">
                  {storageMetrics?.productsCount || 0}{tLang('pos.items')}</p>
                <p className="text-[10px] text-neutral-400">
                  ~{storageMetrics?.productsSizeKB || 0} {tLang('ui.kb_data')}
                </p>
              </div>

              <div className="p-3 bg-surface-subtle rounded-xl border border-border space-y-1">
                <p className="text-[11px] text-neutral-500 font-medium">{tLang('ui.invoices_bills')}</p>
                <p className="text-lg font-bold text-content">
                  {storageMetrics?.invoicesCount || 0} {tLang('ui.bills')}
                </p>
                <p className="text-[10px] text-neutral-400">
                  ~{storageMetrics?.invoicesSizeKB || 0} {tLang('ui.kb_data')}
                </p>
              </div>

              <div className="p-3 bg-surface-subtle rounded-xl border border-border space-y-1">
                <p className="text-[11px] text-neutral-500 font-medium">{tLang('ui.customers_khata')}</p>
                <p className="text-lg font-bold text-content">
                  {storageMetrics?.customersCount || 0}{tLang('nav.customers')}</p>
                <p className="text-[10px] text-neutral-400">
                  {storageMetrics?.khataCount || 0} {tLang('ui.txns')}{storageMetrics?.customersSizeKB || 0} {tLang('ui.kb')}
                </p>
              </div>

              <div className="p-3 bg-surface-subtle rounded-xl border border-border space-y-1">
                <p className="text-[11px] text-neutral-500 font-medium">{tLang('ui.est_pocketbill_footprint')}</p>
                <p className="text-lg font-bold text-brand-700 dark:text-brand-400">
                  ~{storageMetrics?.totalAppSizeKB || 0} KB
                </p>
                <p className="text-[10px] text-neutral-400">
                  {tLang('ui.logo')}{storageMetrics?.logoSizeKB || 0} KB
                </p>
              </div>
            </div>

            {/* Browser Storage Quota Bar */}
            {storageEstimate && (
              <div className="p-3.5 rounded-xl border border-border bg-surface-raised space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5">
                    <HardDrive className="w-4 h-4 text-emerald-600" />
                    <span>{tLang('ui.browser_reported_storage_quota')}</span>
                  </span>
                  <span className="text-neutral-500">
                    {storageEstimate.usageMB} {tLang('ui.mb_used_of')}{storageEstimate.quotaMB} {tLang('ui.mb_available')}
                    {Math.max(0.01, (storageEstimate.usageMB / storageEstimate.quotaMB) * 100).toFixed(2)}%)
                  </span>
                </div>
                <div className="w-full bg-surface-subtle h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-emerald-500 h-full rounded-full transition-all"
                    style={{
                      width: `${Math.min(100, Math.max(1, (storageEstimate.usageMB / storageEstimate.quotaMB) * 100))}%`,
                    }}
                  />
                </div>
                <p className="text-[11px] text-neutral-400">
                  {tLang('ui.note_browser_reported_quota_includes_cached')}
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
                    <strong>{tLang('ui.backup_notice')}</strong> {tLang('ui.no_backup_saved_in_the_last_24_hours_export_a')}
                  </span>
                </div>
                <Button size="xs" variant="primary" onClick={handleExportBackup} className="shrink-0 bg-red-700 hover:bg-red-800 text-white font-semibold">
                  {tLang('ui.backup_now')}
                </Button>
              </div>
            )}

            {/* Offline Data Notice */}
            <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <span className="font-bold">{tLang('ui.zero_cloud_offline_invariant')}</span>
                <p>
                  {tLang('ui.all_business_data_lives_100_on_your_device_cl')}
                </p>
              </div>
            </div>

            {/* iOS Safari Storage Purge Notice */}
            <div className="p-3 bg-surface-subtle border border-border rounded-xl flex items-start gap-2.5 text-xs text-neutral-700 dark:text-neutral-300">
              <ShieldAlert className="w-4 h-4 text-neutral-500 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <span className="font-semibold text-content">{tLang('ui.ios_mobile_safari_storage_notice')}</span>
                <p className="text-neutral-500">
                  {tLang('ui.apple_webkit_may_automatically_purge_indexedd')}
                </p>
              </div>
            </div>

            {/* Backup & Export Hub */}
            <div className="space-y-2 pt-1">
              <span className="text-xs font-bold uppercase tracking-wider text-neutral-700 dark:text-neutral-300 block">
                {tLang('ui.data_backup_spreadsheet_exports')}
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 border border-border rounded-xl bg-surface-raised space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-content">
                      {tLang('ui.full_system_json_backup')}
                    </span>
                    <span className="text-[10px] text-neutral-400">{tLang('ui.v2_0_compatible')}</span>
                  </div>
                  <p className="text-[11px] text-neutral-500">
                    {tLang('ui.saves_all_products_customers_invoices_khata_l')}
                  </p>
                  <Button
                    variant="primary"
                    size="sm"
                    fullWidth
                    onClick={handleExportBackup}
                    className="gap-1.5"
                  >
                    <Download className="w-4 h-4" />
                    <span>{tLang('ui.download_full_backup_json')}</span>
                  </Button>
                  <Button variant="outline" size="sm" fullWidth disabled={exporting}
                    onClick={handleArchive} className="gap-1.5" data-archive-export>
                    <Download size={15} />
                    {tLang(exporting ? 'common.loading' : 'archive.title')}
                  </Button>
                  <p className="text-xs text-content-muted">{tLang('archive.help')}</p>
                </div>

                <div className="p-3.5 border border-border rounded-xl bg-surface-raised space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-content">
                      {tLang('ui.restore_system_from_backup')}
                    </span>
                    <span className="text-[10px] text-neutral-400">PBAR / JSON</span>
                  </div>
                  <p className="text-[11px] text-neutral-500">
                    {tLang('archive.restore')}
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,.pbenc,.pbar"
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
                    <span>{tLang('btn.restore')} · JSON / PBENC / PBAR</span>
                  </Button>
                  {safetyDate && <Button size="sm" variant="outline" fullWidth className="gap-2" onClick={async () => {
                    try {
                      const saved = await getSafetyArchive();
                      if (!saved) throw new Error();
                      downloadFile(saved.data, 'PocketBill_SafetySnapshot_' + branch + '_' + saved.createdAt.slice(0, 10) + '.pbar', saved.data.type);
                    } catch { showToast(tLang('archive.failure'), 'error'); }
                  }}>
                    <Download size={15} /> {tLang('archive.snapshot')} · {new Date(safetyDate).toLocaleString()}
                  </Button>}
                </div>

                <div className="p-3.5 border border-border rounded-xl bg-surface-raised space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-content flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-brand-600" />
                      <span>{tLang('ui.aes_256_encrypted_backup')}</span>
                    </span>
                    <span className="text-[10px] text-brand-600 font-semibold">{tLang('ui.protected')}</span>
                  </div>
                  <p className="text-[11px] text-neutral-500">
                    {tLang('ui.encrypts_all_business_tables_with_pbkdf2_200k')}
                  </p>
                  <Button
                    variant="primary"
                    size="sm"
                    fullWidth
                    onClick={() => {
                      setEncryptedModalMode('export');
                      setIsEncryptedModalOpen(true);
                    }}
                    className="gap-1.5 bg-accent hover:bg-accent-hover text-white"
                  >
                    <Lock className="w-4 h-4 text-gold-300" />
                    <span>{tLang('ui.export_encrypted_pbenc')}</span>
                  </Button>

                  <Button
                    variant="outline"
                    size="sm"
                    fullWidth
                    onClick={async () => {
                      const today = new Date().toLocaleDateString('sv-SE');
                      const pkg = await exportDeltaSyncPackage(today, settings.business.name || 'Counter');
                      downloadFile(
                        JSON.stringify(pkg, null, 2),
                        `PocketBill_${branch}_CounterSync_${today}.json`,
                        'application/json'
                      );
                      showToast(`${tLang('notice.bills_exported_for_synchronization')}: ${pkg.invoices.length}`, 'success');
                    }}
                    className="gap-1.5 mt-1"
                  >
                    <Download className="w-4 h-4" />
                    <span>{tLang('ui.export_today_s_counter_sync_json')}</span>
                  </Button>
                </div>

                <div className="p-3.5 border border-border rounded-xl bg-surface-raised space-y-2">
                  <span className="text-xs font-bold text-content block">
                    {tLang('ui.export_invoices_to_csv')}
                  </span>
                  <p className="text-[11px] text-neutral-500">
                    {tLang('ui.spreadsheet_of_all_invoices_with_customer_det')}
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    fullWidth
                    disabled={exporting} onClick={() => exportCsv('Invoices')}
                    className="gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{tLang('ui.invoices_spreadsheet_csv')}</span>
                  </Button>
                </div>

                <div className="p-3.5 border border-border rounded-xl bg-surface-raised space-y-2">
                  <span className="text-xs font-bold text-content block">
                    {tLang('ui.export_products_to_csv')}
                  </span>
                  <p className="text-[11px] text-neutral-500">
                    {tLang('ui.inventory_list_with_selling_price_cost_price')}
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    fullWidth
                    disabled={exporting} onClick={() => exportCsv('Products')}
                    className="gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{tLang('ui.products_spreadsheet_csv')}</span>
                  </Button>
                </div>
              </div>
            </div>

            {/* Clear Data & Reset */}
            <div className="pt-3 border-t border-border space-y-2.5">
              <span className="text-xs font-bold text-rose-600 block">{tLang('ui.danger_zone')}</span>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleClearDemoData}
                  className="text-content-muted text-xs"
                >
                  <Trash2 className="w-3.5 h-3.5 mr-1" />
                  <span>{tLang('ui.clear_demo_products_customers')}</span>
                </Button>

                <Button
                  variant="danger"
                  size="sm"
                  onClick={handleFactoryReset}
                  className="text-xs"
                >
                  <RefreshCw className="w-3.5 h-3.5 mr-1" />
                  <span>{tLang('ui.factory_reset_database')}</span>
                </Button>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'security' && <SecuritySettingsTab />}

        {/* Global Save Button */}
        {activeTab !== 'data' && activeTab !== 'security' && (
          <div className="settings-save flex justify-end gap-3 items-center"><kbd className="hidden sm:inline text-xs text-content-muted">Ctrl + S</kbd>
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={handleSave}
              className="flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 text-gold-300" />
              <span>{tLang('btn.save')}</span>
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

      </div>
      </div>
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
        <Modal isOpen onClose={cancelRestore} title={tLang('ui.restore_dry_run_preview')}>
          <div className="space-y-4">
            <div>
              <Pill variant="warning" size="sm" className="font-bold">
                {pendingBackupData instanceof File ? 'PBAR' : tLang('ui.pre_validation_complete')}
              </Pill>
            </div>

            <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 rounded-xl text-xs space-y-1">
              <p className="font-bold text-amber-950 dark:text-amber-200">
                {tLang('ui.review_incoming_data_counts')}
              </p>
              <p className="text-amber-900/90 dark:text-amber-300">
                {tLang('ui.backup_file_date')} <strong>{new Date(backupPreview.exportedAt).toLocaleString()}</strong> {tLang('ui.db_v')}{backupPreview.version}{tLang('ui.size')} {importFileSizeMB} {tLang('ui.mb_no_changes_have_been_written_to_indexeddb')}
              </p>
              <p className="text-[11px] text-amber-800 dark:text-amber-400">
                {tLang('ui.safety_snapshot_will_be_saved_in_separate_ind')}<code className="font-mono">{tLang('ui.pocketbill_safetysnapshots')}</code>{tLang('ui.and_auto_downloaded_before_any_overwrite')}
              </p>
            </div>

            {/* Live Progress Bar during active restore */}
            {isRestoring && restoreProgress && (
              <div className="p-3 bg-brand-50 dark:bg-brand-950/40 border border-brand-300 dark:border-brand-800 rounded-xl text-xs space-y-2">
                <div className="flex items-center justify-between font-semibold text-brand-900 dark:text-brand-200">
                  <span className="capitalize">
                    {restoreProgress.phase}{tLang('ui.table_quot')}{restoreProgress.table}{tLang('ui.quot')}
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
                  {restoreProgress.processed.toLocaleString()} / {restoreProgress.total.toLocaleString()} {tLang('ui.records')}
                </div>
              </div>
            )}

            {/* Per-Table Diff Comparison Table */}
            <div className="max-h-56 overflow-y-auto border border-border rounded-xl">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-surface-subtle border-b border-border text-content-muted">
                  <tr>
                    <th className="p-2 font-semibold">{tLang('customers.table_view')}</th>
                    <th className="p-2 font-semibold text-right">{tLang('ui.current_records')}</th>
                    <th className="p-2 font-semibold text-right text-emerald-700 dark:text-emerald-400">{tLang('ui.after_restore')}</th>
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
                onClick={cancelRestore}
                disabled={isRestoring}
              >{tLang('btn.cancel')}</Button>
              <Button
                variant="primary"
                size="sm"
                onClick={handleConfirmRestore}
                disabled={isRestoring}
                className="gap-2 bg-rose-700 hover:bg-rose-800 text-white font-bold"
              >
                {isRestoring ? tLang('common.loading') : tLang('btn.restore')}
              </Button>
            </div>
          </div>
        </Modal>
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
