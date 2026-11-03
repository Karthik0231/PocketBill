import React from 'react';
import { useSettings } from '@/context/SettingsContext';
import { Moon, Sun, Keyboard, ShieldCheck, HelpCircle, ShoppingCart } from 'lucide-react';

interface ManagementTopNavProps {
  currentView: string;
  onGoToBilling: () => void;
  activeItemCount?: number;
  onOpenShortcuts: () => void;
  onOpenHelp?: () => void;
}

export const ManagementTopNav: React.FC<ManagementTopNavProps> = ({
  currentView,
  onGoToBilling,
  activeItemCount = 0,
  onOpenShortcuts,
  onOpenHelp,
}) => {
  const { settings, updateSettings } = useSettings();

  const toggleTheme = () => {
    const next = settings.ui.theme === 'dark' ? 'light' : 'dark';
    updateSettings({ ui: { ...settings.ui, theme: next } });
  };

  const titles: Record<string, { title: string; subtitle: string }> = {
    overview: { title: 'Overview & Insights', subtitle: 'Business performance, daily summaries and metrics' },
    products: { title: 'Products & Stock Inventory', subtitle: 'Item catalogue, HSN codes, GST rates & stock levels' },
    customers: { title: 'Customers & Khata Ledger', subtitle: 'Customer directory, Udhar balances and transactions' },
    invoices: { title: 'Invoice History & Sales Registry', subtitle: 'View past invoices, reprint receipts and process refunds' },
    reports: { title: 'Business Reports & GST Returns', subtitle: 'Day close, GSTR-1 summaries, and tax breakdown' },
    settings: { title: 'System & Business Settings', subtitle: 'Store profile, tax preferences, printer hardware and backups' },
    help: { title: 'Shopkeeper User Manual', subtitle: 'Operational guides, billing tutorials and keyboard shortcuts' },
  };

  const info = titles[currentView] || { title: 'Management Hub', subtitle: 'PocketBill POS Administration' };

  return (
    <header className="h-13 bg-white/95 dark:bg-neutral-900/95 border-b border-neutral-200 dark:border-neutral-800 sticky top-0 z-30 flex items-center justify-between px-3.5 sm:px-6 backdrop-blur-xs select-none">
      {/* Title & Subtitle */}
      <div className="flex items-center gap-3">
        <div>
          <h1 className="text-sm sm:text-base font-bold text-neutral-900 dark:text-neutral-100 leading-tight">
            {info.title}
          </h1>
          <p className="text-[11px] text-neutral-500 dark:text-neutral-400 font-medium hidden sm:block">
            {info.subtitle}
          </p>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-1.5 sm:gap-2">
        {/* Prominent Back to POS Button */}
        <button
          onClick={onGoToBilling}
          className="flex items-center gap-2 px-3 h-8.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-xs shadow-xs transition-all active:scale-[0.98]"
          title="Return to active POS billing terminal [F1]"
        >
          <ShoppingCart className="w-4 h-4 text-emerald-100" />
          <span className="hidden sm:inline">Back to POS Terminal</span>
          <span className="sm:hidden">POS</span>
          {activeItemCount > 0 && (
            <span className="bg-amber-400 text-neutral-950 font-extrabold text-[10px] px-1.5 py-0.2 rounded-full">
              {activeItemCount}
            </span>
          )}
        </button>

        {/* Offline Badge */}
        <div className="hidden md:flex items-center gap-1 px-2.5 h-8.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-[11px] text-emerald-800 dark:text-emerald-300 font-medium">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
          <span>Local Storage</span>
        </div>

        {/* Keyboard shortcuts */}
        <button
          onClick={onOpenShortcuts}
          className="p-2 rounded-lg text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
          title="Keyboard Shortcuts [F1-F12]"
        >
          <Keyboard className="w-4 h-4" />
        </button>

        {/* User Guide & Help */}
        {onOpenHelp && (
          <button
            onClick={onOpenHelp}
            className="p-2 rounded-lg text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
            title="Shopkeeper Help & User Guide"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
        )}

        {/* Theme toggle */}
        <button
          onClick={toggleTheme}
          className="p-2 rounded-lg text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
          title="Toggle light/dark theme"
        >
          {settings.ui.theme === 'dark' ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>
    </header>
  );
};

