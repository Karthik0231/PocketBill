import { useAuth } from '@/context/AuthContext';
import { branch } from '@/lib/database/branch';
import React, { useState, useEffect } from 'react';
import {
  Search,
  LayoutDashboard,
  Package,
  Users,
  FileText,
  BarChart3,
  Settings,
  HelpCircle,
  Moon,
  Sun,
  Keyboard,
  ShieldCheck,
  Zap,
  Printer,
  ChevronDown,
  X,
  HardDrive,
  Download,
  Sliders,
  CheckCircle2,
} from 'lucide-react';
import { useSettings } from '@/context/SettingsContext';
import { useToast } from '@/context/ToastContext';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { printerService, PrinterConnectionStatus } from '@/lib/printing/printer-service';
import { exportDatabaseToJson, downloadFile } from '@/lib/export/json-backup';
import { usePwa } from '@/context/PwaContext';
import { Pill } from '@/components/ui/Pill';
import { BackupBadge } from '@/components/layout/BackupBadge';
import { LanguageSelector } from '@/components/common/LanguageSelector';

interface PosTopUtilityBarProps {
  onSearch: () => void;
  onSelectView: (view: string) => void;
  activeItemCount: number;
  isQuickBill: boolean;
  onToggleQuickBill: () => void;
  onOpenShortcuts: () => void;
  onOpenHelp: () => void;
  onOpenExperienceModal: () => void;
}

export const PosTopUtilityBar: React.FC<PosTopUtilityBarProps> = ({
  onSelectView,
  onSearch,
  activeItemCount,
  isQuickBill,
  onToggleQuickBill,
  onOpenShortcuts,
  onOpenHelp,
  onOpenExperienceModal,
}) => {
  const { settings, updateSettings } = useSettings();
  const { showToast } = useToast();
  const { isInstalled, openInstallGuide } = usePwa();
  const { t: tLang } = useTranslation();

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [printerStatus, setPrinterStatus] = useState<PrinterConnectionStatus>(printerService.getStatus());
  const [activePrinterName, setActivePrinterName] = useState(printerService.getActiveDeviceName());

  useEffect(() => {
    const unsub = printerService.onStatusChange((status) => {
      setPrinterStatus(status);
      setActivePrinterName(printerService.getActiveDeviceName());
    });
    return () => unsub();
  }, []);

  const toggleTheme = () => {
    const next = settings.ui.theme === 'dark' ? 'light' : 'dark';
    updateSettings({ ui: { ...settings.ui, theme: next } });
  };

  const { currentUser } = useAuth();
  const handleQuickBackup = async () => {
    try {
      const json = await exportDatabaseToJson();
      const date = new Date().toISOString().split('T')[0];
      downloadFile(json, `PocketBill_Backup_${date}.json`, 'application/json');
      showToast(tLang('ui.database_backup_downloaded_successfully'), 'success');
    } catch (e: any) {
      showToast('Export failed: ' + e.message, 'error');
    }
  };

  const managementNavItems = [
    { id: 'overview', label: tLang('nav.overview'), icon: LayoutDashboard, desc: 'Sales metrics and daily reports' },
    { id: 'products', label: tLang('nav.products'), icon: Package, desc: 'Catalogue, inventory & pricing' },
    { id: 'customers', label: tLang('nav.customers'), icon: Users, desc: 'Directory, ledger and balances' },
    { id: 'invoices', label: tLang('nav.invoices'), icon: FileText, desc: 'Past bills, refunds & duplicates' },
    { id: 'reports', label: tLang('nav.reports'), icon: BarChart3, desc: 'GSTR-1, tax summary & exports' },
    { id: 'settings', label: tLang('nav.settings'), icon: Settings, desc: 'Store, printer, tax & backup' },
    { id: 'help', label: tLang('nav.help'), icon: HelpCircle, desc: 'Keyboard shortcuts & tutorials' },
  ];

  return (
    <>
      <header className="terminal-toolbar relative z-30 flex shrink-0 items-center gap-2 border-b border-border bg-surface-raised px-2 py-2 text-content sm:px-4">
        <button type="button" onClick={() => onSelectView('settings')} title={tLang('nav.settings')}
          className="flex min-w-0 items-center gap-2 text-left">
          <span aria-hidden="true" className="grid h-8 min-w-8 px-1 shrink-0 place-items-center rounded-md bg-surface-inverse text-xs font-semibold text-surface-raised">
            {branch === 'MAIN' ? settings.business.name?.slice(0, 2).toUpperCase() || 'PB' : branch}
          </span>
          <span className="hidden max-w-40 truncate text-sm font-semibold sm:block">{settings.business.name || 'PocketBill'}</span>
        </button>
        <span className="hidden border-l border-border pl-3 text-xs tabular-nums text-content-muted sm:inline lg:hidden">
          {tLang('invoices.inv_number')} {settings.invoice.prefix}{String(settings.invoice.nextNumber).padStart(settings.invoice.padLength, '0')}
        </span>
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <button type="button" onClick={onToggleQuickBill} aria-pressed={isQuickBill}
            title={tLang('pos.quick_bill')} aria-label={tLang('pos.quick_bill')}
            className={`flex h-8 items-center gap-1 rounded-md border px-2 text-xs font-medium ${isQuickBill ? 'border-accent bg-accent text-accent-text' : 'border-border text-content-muted'}`}>
            <Zap className="h-4 w-4" /><span className="hidden xl:inline">{tLang('pos.quick_bill_short')}</span>
          </button>
          <button type="button" onClick={onOpenExperienceModal} className="flex min-h-8 items-center gap-1 px-2 text-xs text-content-muted"
            title={tLang('pos.experience_mode')} aria-label={tLang('pos.experience_mode')}>
            <Sliders className="h-4 w-4" /><span className="hidden capitalize xl:inline">{settings.billing.experienceMode || 'standard'}</span>
          </button>
        </div>
        <div className="flex items-center gap-1 sm:gap-2">
          <button type="button" onClick={onSearch} className="command-trigger" title={tLang('common.search')} aria-keyshortcuts="Control+k Meta+k">
            <Search size={16} /><kbd className="hidden lg:inline">Ctrl K</kbd>
          </button>
          <button type="button" onClick={() => onSelectView('settings')} title={tLang('pos.printer_setup')}
            className="hidden items-center gap-1.5 text-xs text-content-muted lg:flex">
            <Printer className="h-4 w-4" />
            {printerStatus === 'connected' ? activePrinterName || tLang('pos.printer_setup') : tLang('pos.printer_setup')}
            <span className={`h-1.5 w-1.5 rounded-full ${printerStatus === 'connected' ? 'bg-emerald-500' : 'bg-amber-500'}`} />
          </button>
          <div className="hidden xl:block"><BackupBadge showIconOnlyOnCompact /></div>
          <span title={tLang('pos.offline_status')} className="hidden items-center gap-1 text-xs text-content-muted xl:flex">
            <ShieldCheck className="h-4 w-4" />{tLang('pos.offline_status')}
          </span>
          {!isInstalled && <button type="button" onClick={openInstallGuide} title={tLang('pos.install_app')} className="hidden p-2 md:block">
            <Download className="h-4 w-4" />
          </button>}
          <button type="button" onClick={onOpenShortcuts} title={tLang('help.shortcuts_title')} className="hidden p-2 sm:block"><Keyboard className="h-4 w-4" /></button>
          <button type="button" onClick={onOpenHelp} title={tLang('nav.help')} className="hidden p-2 sm:block"><HelpCircle className="h-4 w-4" /></button>
          <LanguageSelector variant="light" compact />
          <button type="button" onClick={toggleTheme} title={tLang('settings.theme')} className="hidden p-2 sm:block">
            {settings.ui.theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          {/* MANAGEMENT WORKSPACE HUB BUTTON */}
          <div className="relative">
            <button
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              className="management-trigger flex items-center gap-1.5 pl-2.5 pr-2 h-8 rounded-md bg-accent text-accent-text font-semibold text-xs hover:bg-accent-hover transition-colors"
              aria-expanded={isMenuOpen}
              title={tLang('pos.management_hub')}
            >
              <LayoutDashboard size={15} />
              <span className="hidden sm:inline">{tLang('pos.management_hub')}</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isMenuOpen ? 'rotate-180' : ''}`} />
            </button>

            {/* Management Dropdown Menu */}
            {isMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40 bg-neutral-950/20 backdrop-blur-2xs"
                  onClick={() => setIsMenuOpen(false)}
                />
                <div className="absolute right-0 top-full mt-1.5 w-72 bg-surface-raised border border-border rounded-xl shadow-xl z-50 overflow-hidden text-content animate-in fade-in zoom-in-95 duration-100">
                  <div className="p-3 bg-surface-subtle border-b border-border flex items-center justify-between">
                    <div>
                      <span className="font-bold text-xs text-content block">
                        {tLang('ui.management_workspace')}
                      </span>
                      <span className="text-[10px] text-content-muted">
                        {tLang('ui.active_bill_stays_preserved_in_pos')}
                      </span>
                    </div>
                    {activeItemCount > 0 && (
                      <Pill variant="success" size="sm" tabular className="font-bold">
                        {activeItemCount}{tLang('pos.items')}</Pill>
                    )}
                  </div>

                  <div className="p-1.5 space-y-0.5">
                    {!isInstalled && (
                      <button
                        onClick={() => {
                          setIsMenuOpen(false);
                          openInstallGuide();
                        }}
                        className="w-full flex items-center gap-2.5 p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800 text-left hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors mb-1"
                      >
                        <div className="w-8 h-8 rounded-md bg-emerald-700 text-white flex items-center justify-center shrink-0">
                          <Download className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <span className="font-bold text-xs text-emerald-950 dark:text-emerald-100 block leading-tight">
                            {tLang('ui.install_pocketbill_app')}
                          </span>
                          <span className="text-[10px] text-emerald-700 dark:text-emerald-300 block truncate">
                            {tLang('ui.run_offline_with_home_screen_launch')}
                          </span>
                        </div>
                      </button>
                    )}
                    {managementNavItems.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          onClick={() => {
                            setIsMenuOpen(false);
                            onSelectView(item.id);
                          }}
                          className="w-full flex items-center gap-2.5 p-2 rounded-lg text-left hover:bg-surface-subtle transition-colors group"
                        >
                          <div className="w-8 h-8 rounded-md bg-surface-subtle text-neutral-700 dark:text-neutral-300 flex items-center justify-center shrink-0 group-hover:bg-[#162d24] group-hover:text-gold-300 transition-colors">
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <span className="font-semibold text-xs text-content block leading-tight">
                              {item.label}
                            </span>
                            <span className="text-[10px] text-neutral-400 block truncate">
                              {item.desc}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="p-2 bg-surface-subtle/60 border-t border-border flex items-center justify-between">
                    <button
                      disabled={!!currentUser && currentUser.role !== 'owner'} onClick={handleQuickBackup}
                      className="flex items-center gap-1.5 text-[11px] text-neutral-600 dark:text-neutral-300 hover:text-emerald-600 dark:hover:text-emerald-400 font-medium py-1 px-2 rounded hover:bg-neutral-200/50 dark:hover:bg-neutral-800 transition-colors"
                      title={tLang('ui.download_local_json_backup')}
                    >
                      <Download className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{tLang('ui.quick_json_backup')}</span>
                    </button>
                    <span className="text-[10px] text-neutral-400">{tLang('ui.v2_0_offline')}</span>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </header>
    </>
  );
};
