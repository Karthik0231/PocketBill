import { useTranslation } from '@/lib/i18n/i18n-context';
import React, { useState } from 'react';
import { useDomain } from '@/context/DomainContext';
import { ModuleId, TerminologyDict } from '@/types/domain-pack';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Pill } from '@/components/ui/Pill';
import {
  Sliders,
  Eye,
  EyeOff,
  Download,
  Upload,
  RotateCcw,
  LayoutGrid,
  List,
  Table,
  Check,
  X,
  AlertTriangle,
} from 'lucide-react';

interface LayoutCustomizerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const ALL_MODULES: { id: ModuleId; label: string }[] = [
  { id: 'billing', label: 'Billing / POS' },
  { id: 'products', label: 'Products & Inventory' },
  { id: 'customers', label: 'Customers & Accounts' },
  { id: 'invoices', label: 'Invoices History' },
  { id: 'reports', label: 'Reports & Analytics' },
  { id: 'khata', label: 'Khata Ledger' },
  { id: 'settings', label: 'Settings' },
];

export const LayoutCustomizerModal: React.FC<LayoutCustomizerModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { t: uiText } = useTranslation();
  const {
    activePack,
    overrides,
    updateOverrides,
    resetToDomainDefault,
    exportCustomPack,
    importCustomPack,
  } = useDomain();

  const [activeTab, setActiveTab] = useState<'modules' | 'fields' | 'terminology' | 'import-export'>('modules');
  const [importText, setImportText] = useState('');
  const [importStatus, setImportStatus] = useState<{ success?: boolean; message?: string } | null>(null);

  if (!isOpen) return null;

  const handleToggleModuleVisibility = async (modId: ModuleId) => {
    if (modId === 'settings' || modId === 'billing') return; // Cannot hide core modules
    const hidden = overrides.hiddenNavItems.includes(modId)
      ? overrides.hiddenNavItems.filter((m) => m !== modId)
      : [...overrides.hiddenNavItems, modId];
    await updateOverrides({ hiddenNavItems: hidden });
  };

  const handleToggleField = async (target: 'product' | 'customer', fieldKey: string) => {
    if (target === 'product') {
      const hidden = overrides.hiddenProductFields.includes(fieldKey)
        ? overrides.hiddenProductFields.filter((k) => k !== fieldKey)
        : [...overrides.hiddenProductFields, fieldKey];
      await updateOverrides({ hiddenProductFields: hidden });
    } else {
      const hidden = overrides.hiddenCustomerFields.includes(fieldKey)
        ? overrides.hiddenCustomerFields.filter((k) => k !== fieldKey)
        : [...overrides.hiddenCustomerFields, fieldKey];
      await updateOverrides({ hiddenCustomerFields: hidden });
    }
  };

  const handleTerminologyChange = async (key: keyof TerminologyDict, value: string) => {
    await updateOverrides({
      terminologyOverrides: {
        ...overrides.terminologyOverrides,
        [key]: value.trim() ? value : undefined,
      },
    });
  };

  const handleImport = async () => {
    if (!importText.trim()) return;
    const res = await importCustomPack(importText);
    setImportStatus(res);
    if (res.success) {
      setImportText('');
    }
  };

  const handleExportDownload = () => {
    const json = exportCustomPack();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `PocketBill_Pack_${activePack.id}_${Date.now()}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 md:p-6 bg-black/60 backdrop-blur-sm">
      <div className="relative w-full max-w-2xl bg-surface-raised border border-border rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] text-content">
        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-border bg-surface-subtle">
          <div className="flex items-center gap-2">
            <Sliders className="w-5 h-5 text-brand-600" />
            <div>
              <h2 className="text-base sm:text-lg font-bold text-content">
                {uiText('ui.layout_pack_customizer')}
              </h2>
              <p className="text-xs text-content-muted">
                {uiText('ui.active_pack')} <strong>{activePack.name}</strong>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-content-muted hover:text-content hover:bg-surface transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-border bg-surface text-xs font-semibold px-5 sm:px-6 overflow-x-auto gap-2">
          {(['modules', 'fields', 'terminology', 'import-export'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`py-3 px-3 border-b-2 transition-colors whitespace-nowrap capitalize ${
                activeTab === tab
                  ? 'border-brand-600 text-brand-700 dark:text-brand-300'
                  : 'border-transparent text-content-muted hover:text-content'
              }`}
            >
              {tab === 'import-export' ? 'My Pack (Import/Export)' : tab}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-5 text-xs">
          {/* TAB 1: MODULES & LAYOUT */}
          {activeTab === 'modules' && (
            <div className="space-y-5">
              <div className="space-y-2">
                <span className="font-bold text-content block">{uiText('ui.screen_density_experience_mode')}</span>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => updateOverrides({ density: 'comfortable' })}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      overrides.density === 'comfortable'
                        ? 'border-brand-600 bg-brand-50/50 dark:bg-brand-950/20 font-bold text-brand-700 dark:text-brand-300'
                        : 'border-border bg-surface text-content'
                    }`}
                  >
                    {uiText('ui.comfortable_standard_touch_spacing')}
                  </button>
                  <button
                    type="button"
                    onClick={() => updateOverrides({ density: 'compact' })}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      overrides.density === 'compact'
                        ? 'border-brand-600 bg-brand-50/50 dark:bg-brand-950/20 font-bold text-brand-700 dark:text-brand-300'
                        : 'border-border bg-surface text-content'
                    }`}
                  >
                    {uiText('ui.compact_dense_data_view')}
                  </button>
                </div>

                <label className="flex items-center gap-2 cursor-pointer pt-2">
                  <input
                    type="checkbox"
                    checked={overrides.easyMode}
                    onChange={(e) => updateOverrides({ easyMode: e.target.checked })}
                    className="w-4 h-4 accent-brand-600 rounded"
                  />
                  <span className="font-medium text-content">
                    {uiText('ui.easy_mode_larger_buttons_simplified_actions_f')}
                  </span>
                </label>
              </div>

              <div className="space-y-2 pt-2 border-t border-border">
                <span className="font-bold text-content block">{uiText('ui.billing_view_default_layout')}</span>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'grid', label: uiText('ui.grid_of_cards'), icon: LayoutGrid },
                    { id: 'list', label: uiText('ui.list_rows'), icon: List },
                    { id: 'quick-table', label: uiText('ui.quick_entry_table'), icon: Table },
                  ].map((lay) => {
                    const Icon = lay.icon;
                    const isSel = overrides.billingLayout === lay.id;
                    return (
                      <button
                        key={lay.id}
                        type="button"
                        onClick={() => updateOverrides({ billingLayout: lay.id as any })}
                        className={`p-2.5 rounded-lg border flex items-center justify-center gap-2 text-xs font-medium transition-all ${
                          isSel
                            ? 'border-brand-600 bg-brand-50/50 dark:bg-brand-950/20 text-brand-700 dark:text-brand-300 font-bold'
                            : 'border-border bg-surface text-content'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{lay.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-border">
                <span className="font-bold text-content block">{uiText('ui.navigation_modules')}</span>
                <div className="space-y-2">
                  {ALL_MODULES.map((mod) => {
                    const isPackEnabled = activePack.enabledModules.includes(mod.id);
                    const isVisible = isPackEnabled && !overrides.hiddenNavItems.includes(mod.id);
                    return (
                      <div
                        key={mod.id}
                        className="p-3 rounded-lg border border-border bg-surface flex items-center justify-between"
                      >
                        <div>
                          <span className="font-medium text-content">{mod.label}</span>
                          {!isPackEnabled && (
                            <span className="text-[10px] text-content-muted ml-2">
                              {uiText('ui.inactive_in')} {activePack.name})
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={mod.id === 'settings' || mod.id === 'billing'}
                          onClick={() => handleToggleModuleVisibility(mod.id)}
                          className={`p-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                            isVisible
                              ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40'
                              : 'text-content-muted bg-surface-subtle'
                          }`}
                        >
                          {isVisible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                          <span>{isVisible ? 'Visible' : 'Hidden'}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: FORM FIELDS */}
          {activeTab === 'fields' && (
            <div className="space-y-5">
              <div className="space-y-2">
                <span className="font-bold text-content block">{uiText('ui.product_form_fields')}</span>
                <div className="space-y-2">
                  {[
                    { key: 'barcode', label: uiText('product.barcode') },
                    { key: 'hsnSac', label: uiText('product.hsn') },
                    { key: 'mrp', label: uiText('ui.printed_mrp') },
                    { key: 'costPrice', label: uiText('ui.cost_purchase_price') },
                    { key: 'sku', label: uiText('ui.sku_item_code') },
                    { key: 'lowStockThreshold', label: uiText('ui.low_stock_limit_alert') },
                  ].map((field) => {
                    const isHidden = overrides.hiddenProductFields.includes(field.key);
                    return (
                      <div
                        key={field.key}
                        className="p-3 rounded-lg border border-border bg-surface flex items-center justify-between"
                      >
                        <span className="font-medium text-content">{field.label}</span>
                        <button
                          type="button"
                          onClick={() => handleToggleField('product', field.key)}
                          className={`p-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                            !isHidden
                              ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40'
                              : 'text-content-muted bg-surface-subtle'
                          }`}
                        >
                          {!isHidden ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                          <span>{!isHidden ? 'Active' : 'Hidden'}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-border">
                <span className="font-bold text-content block">{uiText('ui.customer_form_fields')}</span>
                <div className="space-y-2">
                  {[
                    { key: 'phone', label: uiText('ui.phone_number') },
                    { key: 'gstin', label: uiText('ui.gstin_15_digits') },
                    { key: 'email', label: uiText('ui.email_address') },
                    { key: 'address', label: uiText('ui.street_address') },
                    { key: 'notes', label: uiText('ui.private_customer_notes') },
                  ].map((field) => {
                    const isHidden = overrides.hiddenCustomerFields.includes(field.key);
                    return (
                      <div
                        key={field.key}
                        className="p-3 rounded-lg border border-border bg-surface flex items-center justify-between"
                      >
                        <span className="font-medium text-content">{field.label}</span>
                        <button
                          type="button"
                          onClick={() => handleToggleField('customer', field.key)}
                          className={`p-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                            !isHidden
                              ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40'
                              : 'text-content-muted bg-surface-subtle'
                          }`}
                        >
                          {!isHidden ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                          <span>{!isHidden ? 'Active' : 'Hidden'}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: TERMINOLOGY */}
          {activeTab === 'terminology' && (
            <div className="space-y-4">
              <p className="text-xs text-content-muted">
                {uiText('ui.rename_terms_to_match_your_workflow_e_g_renam')}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {[
                  { key: 'item', label: uiText('ui.item_singular') },
                  { key: 'itemPlural', label: uiText('ui.items_plural') },
                  { key: 'customer', label: uiText('ui.customer_singular') },
                  { key: 'customerPlural', label: uiText('ui.customers_plural') },
                  { key: 'bill', label: uiText('ui.bill_invoice_singular') },
                  { key: 'billPlural', label: uiText('ui.bills_invoices_plural') },
                  { key: 'stock', label: uiText('ui.stock_inventory') },
                  { key: 'supplier', label: uiText('ui.supplier_vendor') },
                  { key: 'staff', label: uiText('ui.staff_personnel') },
                  { key: 'discount', label: uiText('pos.discount') },
                ].map((term) => (
                  <div key={term.key}>
                    <label className="block text-xs font-semibold text-content mb-1">
                      {term.label}
                    </label>
                    <input
                      type="text"
                      className="w-full rounded-lg border border-border bg-surface text-content text-xs h-9 px-3 focus:outline-none focus:ring-1 focus:ring-brand-500"
                      value={overrides.terminologyOverrides[term.key as keyof TerminologyDict] ?? activePack.terminology[term.key as keyof TerminologyDict] ?? ''}
                      onChange={(e) => handleTerminologyChange(term.key as keyof TerminologyDict, e.target.value)}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 4: MY PACK (IMPORT / EXPORT) */}
          {activeTab === 'import-export' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl border border-border bg-surface-subtle space-y-3">
                <span className="font-bold text-xs text-content block">{uiText('ui.export_active_pack_configuration')}</span>
                <p className="text-xs text-content-muted">
                  {uiText('ui.downloads_current_terminology_field_visibilit')}
                </p>
                <Button variant="outline" size="sm" onClick={handleExportDownload}>
                  <Download className="w-4 h-4 mr-1.5" />
                  <span>{uiText('ui.download_my_pack_json')}</span>
                </Button>
              </div>

              <div className="p-4 rounded-xl border border-border bg-surface space-y-3">
                <span className="font-bold text-xs text-content block">{uiText('ui.import_pack_configuration')}</span>
                <p className="text-xs text-content-muted">
                  {uiText('ui.paste_pack_json_configuration_maximum_size_20')}
                </p>
                <textarea
                  className="w-full font-mono text-[11px] p-2.5 rounded-lg border border-border bg-surface-subtle text-content focus:outline-none focus:ring-1 focus:ring-brand-500"
                  rows={5}
                  placeholder='{"id": "my-pack", "name": "Custom Salon Pack", ...}'
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                />
                <Button variant="primary" size="sm" onClick={handleImport}>
                  <Upload className="w-4 h-4 mr-1.5" />
                  <span>{uiText('ui.validate_import_pack')}</span>
                </Button>

                {importStatus && (
                  <div
                    className={`p-3 rounded-lg text-xs flex items-center gap-2 ${
                      importStatus.success
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                        : 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-800'
                    }`}
                  >
                    {importStatus.success ? <Check className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
                    <span>{importStatus.message}</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-3.5 border-t border-border bg-surface-subtle">
          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              if (window.confirm(uiText('ui.reset_all_layout_and_terminology_customizatio'))) {
                await resetToDomainDefault();
              }
            }}
            className="text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
          >
            <RotateCcw className="w-3.5 h-3.5 mr-1" />
            <span>{uiText('btn.reset')}</span>
          </Button>

          <Button variant="primary" size="sm" onClick={onClose}>
            {uiText('ui.done')}
          </Button>
        </div>
      </div>
    </div>
  );
};

