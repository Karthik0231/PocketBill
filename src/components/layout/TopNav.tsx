import React from 'react';
import { useSettings } from '@/context/SettingsContext';
import { Moon, Sun, Keyboard, ShieldCheck, Zap, HelpCircle } from 'lucide-react';

interface TopNavProps {
  currentView: string;
  onOpenShortcuts: () => void;
  onOpenHelp?: () => void;
  isQuickBill: boolean;
  onToggleQuickBill: () => void;
}

export const TopNav: React.FC<TopNavProps> = ({
  currentView,
  onOpenShortcuts,
  onOpenHelp,
  isQuickBill,
  onToggleQuickBill,
}) => {
  const { settings, updateSettings } = useSettings();

  const toggleTheme = () => {
    const next = settings.ui.theme === 'dark' ? 'light' : 'dark';
    updateSettings({ ui: { ...settings.ui, theme: next } });
  };

  const titles: Record<string, string> = {
    overview: 'Overview & Insights',
    billing: isQuickBill ? '⚡ Quick Bill Mode' : 'New Bill POS',
    products: 'Product Catalog',
    customers: 'Customer Directory',
    invoices: 'Invoice History',
    reports: 'Business Reports & GST',
    settings: 'App & Business Settings',
  };

  return (
    <header className="h-14 bg-white/95 dark:bg-neutral-900/95 border-b border-neutral-200 dark:border-neutral-800 sticky top-0 z-30 flex items-center justify-between px-3.5 sm:px-6 backdrop-blur-xs">
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-[#162d24] flex items-center justify-center text-gold-300 font-bold text-sm shadow-xs border border-brand-800">
            PB
          </div>
          <div>
            <h1 className="text-sm sm:text-base font-bold text-neutral-900 dark:text-neutral-100 leading-none">
              {titles[currentView] || 'PocketBill'}
            </h1>
            <span className="text-[10px] text-neutral-500 dark:text-neutral-400 font-medium">
              {settings.business.name}
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2">
        {/* Quick Bill mode toggle button */}
        <button
          onClick={onToggleQuickBill}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all ${
            isQuickBill
              ? 'bg-amber-500/10 border-amber-500/40 text-amber-700 dark:text-amber-300'
              : 'bg-neutral-100 dark:bg-neutral-800 border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700'
          }`}
          title="Toggle instant Quick Bill mode"
        >
          <Zap className={`w-3.5 h-3.5 ${isQuickBill ? 'text-amber-500 fill-amber-500' : ''}`} />
          <span className="hidden sm:inline">Quick Bill</span>
        </button>

        {/* Offline Badge */}
        <div className="hidden md:flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-[10px] text-emerald-700 dark:text-emerald-300 font-medium">
          <ShieldCheck className="w-3 h-3 text-emerald-500" />
          <span>Local Storage</span>
        </div>

        {/* Keyboard shortcuts */}
        <button
          onClick={onOpenShortcuts}
          className="p-2 rounded-lg text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
          title="Keyboard Shortcuts"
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
          {settings.ui.theme === 'dark' ? (
            <Sun className="w-4 h-4 text-amber-400" />
          ) : (
            <Moon className="w-4 h-4" />
          )}
        </button>
      </div>
    </header>
  );
};

