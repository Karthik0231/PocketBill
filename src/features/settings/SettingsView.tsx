import React, { useState, useEffect, useRef } from 'react';
import { useSettings } from '@/context/SettingsContext';
import { useToast } from '@/context/ToastContext';
import { INDIAN_STATES, STANDARD_GST_RATES } from '@/lib/calculations/gst';
import { exportDatabaseToJson, restoreDatabaseFromJson, downloadFile } from '@/lib/export/json-backup';
import { clearDemoData, resetDatabase } from '@/lib/database/seed';
import { db } from '@/lib/database/db';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { OnboardingWizardModal } from './OnboardingWizardModal';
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
  Sparkles,
  Volume2,
} from 'lucide-react';

export const SettingsView: React.FC = () => {
  const { settings, updateSettings } = useSettings();
  const { showToast } = useToast();

  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'business' | 'invoice' | 'tax' | 'billing' | 'data'>('business');
  const [formData, setFormData] = useState(settings);
  const [storageEstimate, setStorageEstimate] = useState<{ usageMB: number; quotaMB: number } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setFormData(settings);
  }, [settings]);

  useEffect(() => {
    if (navigator.storage && navigator.storage.estimate) {
      navigator.storage.estimate().then((est) => {
        if (est.usage !== undefined && est.quota !== undefined) {
          setStorageEstimate({
            usageMB: Math.round((est.usage / (1024 * 1024)) * 100) / 100,
            quotaMB: Math.round(est.quota / (1024 * 1024)),
          });
        }
      });
    }
  }, []);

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
    } catch (e: any) {
      showToast('Backup export failed: ' + e.message, 'error');
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      const content = event.target?.result as string;
      const res = await restoreDatabaseFromJson(content);
      if (res.success) {
        showToast(res.message, 'success');
        // reload settings
        const fresh = await db.settings.get('current');
        if (fresh) setFormData(fresh);
      } else {
        showToast('Restore failed: ' + res.message, 'error');
      }
    };
    reader.readAsText(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleClearDemoData = async () => {
    if (window.confirm('Are you sure you want to delete all demo products and customers? Your settings will be preserved.')) {
      await clearDemoData();
      showToast('Demo data cleared', 'info');
    }
  };

  const handleFactoryReset = async () => {
    if (
      window.confirm('⚠️ FACTORY RESET: This will wipe all local products, customers, and invoice history from IndexedDB. Are you sure?')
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

        <Button
          size="sm"
          variant="outline"
          onClick={() => setIsOnboardingOpen(true)}
          className="gap-1.5 border-brand-300 dark:border-brand-800 text-brand-800 dark:text-brand-300 bg-brand-50/50 dark:bg-brand-950/20 hover:bg-brand-100 font-semibold shrink-0"
        >
          <Sparkles className="w-3.5 h-3.5 text-brand-600" />
          <span>Change Store Type / Industry Preset</span>
        </Button>
      </div>

      {/* Settings Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
        {[
          { id: 'business', label: 'Business Profile', icon: Store },
          { id: 'invoice', label: 'Invoice & Print', icon: FileText },
          { id: 'tax', label: 'GST & Taxes', icon: Percent },
          { id: 'billing', label: 'POS Preferences', icon: Sliders },
          { id: 'data', label: 'Backup & Storage', icon: HardDrive },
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

      {/* Main Settings Card */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 sm:p-6 shadow-xs space-y-6">
        {/* Tab 1: Business Profile */}
        {activeTab === 'business' && (
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 pb-2 border-b border-neutral-100 dark:border-neutral-800">
              Business Information
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Input
                label="Business Name *"
                value={formData.business.name}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    business: { ...formData.business, name: e.target.value },
                  })
                }
              />

              <Input
                label="Tagline / Subtitle"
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
              label="Store Address"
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
                label="Phone Number"
                value={formData.business.phone}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    business: { ...formData.business, phone: e.target.value },
                  })
                }
              />

              <Input
                label="Email Address"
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
                label="Seller GSTIN (15 Digits)"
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
                  Registered State (Seller State)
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
              Bank & UPI Details (For A4 Invoices)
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
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 pb-2 border-b border-neutral-100 dark:border-neutral-800">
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
            </div>
          </div>
        )}

        {/* Tab 5: Data Management, Backup & Restore */}
        {activeTab === 'data' && (
          <div className="space-y-5">
            <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 pb-2 border-b border-neutral-100 dark:border-neutral-800">
              Offline Storage & Database Safety
            </h3>

            {/* Warning banner */}
            <div className="p-3.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-800 dark:text-amber-300 space-y-1">
                <span className="font-bold block">Local Data Notice</span>
                <p>
                  PocketBill stores all your products, customers, and invoices exclusively inside your browser's IndexedDB. No data is ever transmitted to any cloud or external server.
                </p>
                <p className="font-semibold">
                  Regularly export a JSON backup to protect against browser data cleaning!
                </p>
              </div>
            </div>

            {/* Storage usage indicator */}
            {storageEstimate && (
              <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-850 flex items-center justify-between text-xs">
                <div>
                  <span className="text-neutral-500">Local Browser Storage Used:</span>
                  <div className="font-bold text-neutral-900 dark:text-neutral-100 mt-0.5">
                    {storageEstimate.usageMB} MB / ~{storageEstimate.quotaMB} MB available
                  </div>
                </div>
                <HardDrive className="w-5 h-5 text-emerald-500" />
              </div>
            )}

            {/* Backup & Restore Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div className="p-4 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-2">
                <span className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 block">
                  Export JSON Backup
                </span>
                <p className="text-[11px] text-neutral-500">
                  Download complete snapshot of products, customers, invoices, and settings.
                </p>
                <Button
                  variant="primary"
                  size="sm"
                  fullWidth
                  onClick={handleExportBackup}
                  className="flex items-center gap-1.5"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Backup (.json)</span>
                </Button>
              </div>

              <div className="p-4 border border-neutral-200 dark:border-neutral-800 rounded-xl space-y-2">
                <span className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 block">
                  Restore from JSON Backup
                </span>
                <p className="text-[11px] text-neutral-500">
                  Upload a previously saved PocketBill JSON backup file.
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json"
                  className="hidden"
                  onChange={handleImportFile}
                />
                <Button
                  variant="outline"
                  size="sm"
                  fullWidth
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-1.5"
                >
                  <Upload className="w-4 h-4" />
                  <span>Select Backup File</span>
                </Button>
              </div>
            </div>

            {/* Clear Data & Reset */}
            <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 space-y-3">
              <span className="text-xs font-semibold text-rose-600 block">Danger Zone</span>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleClearDemoData}
                  className="text-neutral-600 dark:text-neutral-400"
                >
                  <Trash2 className="w-3.5 h-3.5 mr-1" />
                  <span>Clear Demo Products & Customers</span>
                </Button>

                <Button
                  variant="danger"
                  size="sm"
                  onClick={handleFactoryReset}
                >
                  <RefreshCw className="w-3.5 h-3.5 mr-1" />
                  <span>Factory Reset Database</span>
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Global Save Button */}
        {activeTab !== 'data' && (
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
  );
};
