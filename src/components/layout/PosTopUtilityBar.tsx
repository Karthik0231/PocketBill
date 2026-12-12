import React, { useState, useEffect } from 'react';
import {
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

  const handleQuickBackup = async () => {
    try {
      const json = await exportDatabaseToJson();
      const date = new Date().toISOString().split('T')[0];
      downloadFile(json, `PocketBill_Backup_${date}.json`, 'application/json');
      showToast('Database backup downloaded successfully', 'success');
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
      <header className="h-12 bg-[#162d24] text-white px-3 sm:px-4 flex items-center justify-between select-none shrink-0 z-30 shadow-xs border-b border-emerald-950">
        {/* Left: Terminal Brand & Store Info (Clickable to jump directly to Settings) */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onSelectView('settings')}
            className="flex items-center gap-2 min-w-0 text-left hover:bg-emerald-900/60 p-1 -ml-1 rounded-lg transition-colors cursor-pointer group"
            title="Click to change store name, logo, or domain pack in Settings"
          >
            <div className="w-7 h-7 rounded-md bg-emerald-800 border border-emerald-600/60 flex items-center justify-center font-bold text-xs text-white shadow-2xs shrink-0 group-hover:border-emerald-400">
              {settings.business.name ? settings.business.name.slice(0, 2).toUpperCase() : 'PB'}
            </div>
            <div className="hidden sm:block leading-tight min-w-0">
              <span className="font-bold text-xs tracking-tight text-white block truncate max-w-[140px] md:max-w-xs group-hover:text-emerald-200">
                {settings.business.name || 'PocketBill POS'}
              </span>
              <span className="text-[10px] text-emerald-300/90 font-medium flex items-center gap-1">
                <span className="uppercase tracking-wider font-semibold">
                  {settings.billing?.industry ? settings.billing.industry : 'Store'}
                </span>
                <span className="text-emerald-400/40 hidden sm:inline">•</span>
                <span className="hidden sm:inline text-emerald-300/70 group-hover:text-white group-hover:underline">
                  Change
                </span>
              </span>
            </div>
          </button>

          <div className="hidden xl:flex items-center gap-1.5 ml-2 pl-3 border-l border-emerald-800/60 text-xs">
            <span className="text-[11px] text-emerald-300/70">Next Invoice:</span>
            <span className="font-semibold text-gold-300 text-xs">
              #{settings.invoice.prefix}{String(settings.invoice.nextNumber).padStart(settings.invoice.padLength, '0')}
            </span>
          </div>
        </div>

        {/* Center: Quick Bill Mode & Experience Mode Badges */}
        <div className="flex items-center gap-2">
          {/* Quick Bill Mode Toggle with Tooltip */}
          <div className="relative group">
            <button
              onClick={onToggleQuickBill}
              className={`flex items-center gap-1.5 px-3 h-8 rounded-lg text-xs font-semibold transition-all border ${isQuickBill
                ? 'bg-amber-400 text-neutral-950 border-amber-300 shadow-xs ring-1 ring-amber-300'
                : 'bg-emerald-900/60 text-emerald-200 border-emerald-700/60 hover:bg-emerald-800/80'
                }`}
              title="Toggle Quick Bill mode for high-speed barcode and keyboard checkout"
            >
              <Zap className={`w-3.5 h-3.5 ${isQuickBill ? 'text-neutral-950 fill-neutral-950' : 'text-amber-400'}`} />
              <span className="hidden sm:inline">{tLang('pos.quick_bill_short')}</span>
              <Pill
                variant={isQuickBill ? 'neutral' : 'brand'}
                size="sm"
                className={`text-[11px] font-bold px-2 py-0.5 min-h-[22px] ${isQuickBill ? 'bg-neutral-950 text-amber-300 border-neutral-950' : 'bg-emerald-800 text-emerald-200 border-emerald-700'
                  }`}
              >
                {isQuickBill ? 'ON' : 'OFF'}
              </Pill>
            </button>
            <div className="absolute top-full left-1/2 -translate-x-1/2 mt-1 hidden group-hover:block w-48 p-2 bg-neutral-900 text-neutral-100 text-[10px] rounded shadow-lg border border-neutral-700 z-50 pointer-events-none">
              {isQuickBill
                ? 'Quick Bill ON: Instant keyboard search, Enter to add, speed multipliers active.'
                : 'Quick Bill OFF: Standard catalogue browsing and detailed item editing.'}
            </div>
          </div>

          {/* Experience Mode Button */}
          <button
            onClick={onOpenExperienceModal}
            className="hidden md:flex items-center gap-1 px-2 h-7 rounded-md bg-emerald-900/60 hover:bg-emerald-800 text-emerald-200 border border-emerald-700/50 text-[11px] font-medium transition-colors"
            title="Configure POS interface complexity"
          >
            <Sliders className="w-3 h-3 text-gold-300" />
            <span className="capitalize">{settings.billing.experienceMode || 'standard'}</span>
          </button>
        </div>

        {/* Right: Hardware Status, Utilities & Management Workspace Switcher */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Printer status pill */}
          <button
            onClick={() => onSelectView('settings')}
            className={`hidden lg:flex items-center gap-1.5 px-2 h-7 rounded-md text-[11px] font-medium transition-colors border ${printerStatus === 'connected'
              ? 'bg-emerald-800/70 text-emerald-100 border-emerald-600'
              : 'bg-emerald-950/60 text-emerald-300/80 border-emerald-800/60 hover:bg-emerald-900/60'
              }`}
            title="Printer connection status. Click to open printer setup."
          >
            <Printer className="w-3.5 h-3.5 text-gold-300" />
            <span>{printerStatus === 'connected' ? activePrinterName || 'Printer Ready' : tLang('pos.printer_setup')}</span>
            <span
              className={`w-1.5 h-1.5 rounded-full ${printerStatus === 'connected' ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
            />
          </button>

          {/* Last Backup Badge — Desktop / Tablet from 640px up */}
          <div className="hidden sm:flex items-center">
            <BackupBadge showIconOnlyOnCompact />
          </div>

          {/* Offline local storage badge */}
          <div
            className="hidden md:flex items-center gap-1 px-2 h-7 rounded-md bg-emerald-950/60 border border-emerald-800/60 text-[11px] text-emerald-300/90 font-medium"
            title="Data stored safely in browser IndexedDB. Zero cloud latency."
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>{tLang('pos.offline_status')}</span>
          </div>

          {/* Persistent Install App Button on desktop */}
          {!isInstalled && (
            <button
              type="button"
              onClick={openInstallGuide}
              className="hidden md:flex items-center gap-1 px-2 h-7 rounded-md bg-emerald-800/80 hover:bg-emerald-700 text-emerald-100 border border-emerald-600/70 text-[11px] font-semibold transition-colors"
              title="Install PocketBill onto this PC / tablet"
            >
              <Download className="w-3.5 h-3.5 text-gold-300" />
              <span>{tLang('pos.install_app')}</span>
            </button>
          )}

          {/* Keyboard Shortcuts (Desktop) */}
          <button
            onClick={onOpenShortcuts}
            className="hidden sm:flex p-1.5 rounded-md text-emerald-200 hover:text-white hover:bg-emerald-800/80 transition-colors"
            title="Keyboard Shortcuts [F1-F12]"
          >
            <Keyboard className="w-4 h-4" />
          </button>

          {/* Help Manual (Desktop) */}
          <button
            onClick={onOpenHelp}
            className="hidden sm:flex p-1.5 rounded-md text-emerald-200 hover:text-white hover:bg-emerald-800/80 transition-colors"
            title="Shopkeeper Help & User Guide"
          >
            <HelpCircle className="w-4 h-4" />
          </button>

          {/* Language Switcher */}
          <LanguageSelector variant="dark" compact />

          {/* Theme toggle (Desktop) */}
          <button
            onClick={toggleTheme}
            className="hidden sm:flex p-1.5 rounded-md text-emerald-200 hover:text-white hover:bg-emerald-800/80 transition-colors"
            title="Toggle Light/Dark Theme"
          >
            {settings.ui.theme === 'dark' ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4" />}
          </button>

          {/* MANAGEMENT WORKSPACE HUB BUTTON */}
          <div className="relative">
            <button
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              className="flex items-center gap-1.5 pl-2.5 pr-2 h-7 rounded-md bg-gold-400 text-neutral-950 font-bold text-xs hover:bg-gold-300 transition-all shadow-xs border border-gold-300"
              title="Access Management Workspace (Inventory, Customers, Invoices, Reports)"
            >
              <span>{tLang('pos.management_hub')}</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isMenuOpen ? 'rotate-180' : ''}`} />
            </button>

            {/* Management Dropdown Menu */}
            {isMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40 bg-neutral-950/20 backdrop-blur-2xs"
                  onClick={() => setIsMenuOpen(false)}
                />
                <div className="absolute right-0 top-full mt-1.5 w-72 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl shadow-xl z-50 overflow-hidden text-neutral-800 dark:text-neutral-100 animate-in fade-in zoom-in-95 duration-100">
                  <div className="p-3 bg-neutral-50 dark:bg-neutral-850 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
                    <div>
                      <span className="font-bold text-xs text-neutral-900 dark:text-neutral-100 block">
                        Management Workspace
                      </span>
                      <span className="text-[10px] text-neutral-500 dark:text-neutral-400">
                        Active bill stays preserved in POS
                      </span>
                    </div>
                    {activeItemCount > 0 && (
                      <Pill variant="success" size="sm" tabular className="font-bold">
                        {activeItemCount} items
                      </Pill>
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
                            Install PocketBill App
                          </span>
                          <span className="text-[10px] text-emerald-700 dark:text-emerald-300 block truncate">
                            Run offline with home-screen launch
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
                          className="w-full flex items-center gap-2.5 p-2 rounded-lg text-left hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors group"
                        >
                          <div className="w-8 h-8 rounded-md bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 flex items-center justify-center shrink-0 group-hover:bg-[#162d24] group-hover:text-gold-300 transition-colors">
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <span className="font-semibold text-xs text-neutral-900 dark:text-neutral-100 block leading-tight">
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

                  <div className="p-2 bg-neutral-50 dark:bg-neutral-850/60 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
                    <button
                      onClick={handleQuickBackup}
                      className="flex items-center gap-1.5 text-[11px] text-neutral-600 dark:text-neutral-300 hover:text-emerald-600 dark:hover:text-emerald-400 font-medium py-1 px-2 rounded hover:bg-neutral-200/50 dark:hover:bg-neutral-800 transition-colors"
                      title="Download local JSON backup"
                    >
                      <Download className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Quick JSON Backup</span>
                    </button>
                    <span className="text-[10px] text-neutral-400">v2.0 Offline</span>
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
