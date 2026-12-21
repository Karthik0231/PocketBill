import React from 'react';
import { useSettings } from '@/context/SettingsContext';
import { usePwa } from '@/context/PwaContext';
import { Moon, Sun, Keyboard, ShieldCheck, HelpCircle, ShoppingCart, Download } from 'lucide-react';
import { BackupBadge } from '@/components/layout/BackupBadge';
import { LanguageSelector } from '@/components/common/LanguageSelector';
import { useTranslation } from '@/lib/i18n/i18n-context';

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
  const { isInstalled, openInstallGuide } = usePwa();
  const { t: tLang } = useTranslation();

  const toggleTheme = () => {
    const next = settings.ui.theme === 'dark' ? 'light' : 'dark';
    updateSettings({ ui: { ...settings.ui, theme: next } });
  };

  const titles: Record<string, { title: string; shortTitle: string; subtitle: string }> = {
    overview: {
      title: 'Overview & Insights',
      shortTitle: 'Overview',
      subtitle: 'See today’s sales and outstanding balances.',
    },
    products: {
      title: 'Products & Stock Inventory',
      shortTitle: 'Products & Stock',
      subtitle: 'Set prices, track stock and choose what appears at checkout.',
    },
    customers: {
      title: 'Customers & Khata Ledger',
      shortTitle: 'Customers & Khata',
      subtitle: 'Find a customer, review their balance or record a payment.',
    },
    invoices: {
      title: 'Invoice History & Sales Registry',
      shortTitle: 'Invoices',
      subtitle: 'Find a sale, reprint its receipt or issue a refund.',
    },
    reports: {
      title: 'Business Reports & GST Returns',
      shortTitle: 'Reports & GST',
      subtitle: 'Close the day and review sales and tax totals.',
    },
    settings: {
      title: 'System & Business Settings',
      shortTitle: 'Settings',
      subtitle: 'Store profile, tax preferences, printer hardware and backups',
    },
    help: {
      title: 'Shopkeeper User Manual',
      shortTitle: 'User Manual',
      subtitle: 'Operational guides, billing tutorials and keyboard shortcuts',
    },
    temple_booking: {
      title: 'Seva & Pooja Booking',
      shortTitle: 'Seva Booking',
      subtitle: 'Book sevas, sankalpa slips, capacity & tokens',
    },
    temple_seva: {
      title: 'Seva Master Catalogue',
      shortTitle: 'Seva Master',
      subtitle: 'Configure sevas, rates, schedules and slot capacity',
    },
    temple_donations: {
      title: 'Donations & 80G / Hundi',
      shortTitle: 'Donations & Hundi',
      subtitle: 'Record 80G donations, hundi counts & cash receipts',
    },
    temple_devotees: {
      title: 'Devotee Directory',
      shortTitle: 'Devotees',
      subtitle: 'Family records, gothra, nakshatra & reminders',
    },
    temple_priest_list: {
      title: "Priest's Daily Sankalpa List",
      shortTitle: "Priest's List",
      subtitle: 'Daily slot-wise sankalpa schedule & print',
    },
    temple_reports: {
      title: 'Temple & Trust Reports',
      shortTitle: 'Temple Reports',
      subtitle: 'Seva & donation head-wise collections, 80G & hundi reports',
    },
    restaurant_floor: {
      title: tLang('restaurant.title'),
      shortTitle: tLang('nav.restaurant_floor'),
      subtitle: tLang('restaurant.subtitle'),
    },
    salon_appointments: {
      title: tLang('salon.title'),
      shortTitle: tLang('nav.salon_appointments'),
      subtitle: tLang('salon.subtitle'),
    },
    suppliers: {
      title: tLang('suppliers.title'),
      shortTitle: tLang('nav.suppliers'),
      subtitle: tLang('suppliers.subtitle'),
    },
  };

  const info = titles[currentView] || {
    title: 'Management Hub',
    shortTitle: 'Management',
    subtitle: 'PocketBill POS Administration',
  };

  return (
    <header className="h-16 sm:h-20 bg-surface-raised border-b border-border sticky top-0 z-30 flex items-center justify-between px-4 sm:px-6 select-none shrink-0">
      {/* Title & Subtitle */}
      <div className="flex items-center gap-3 min-w-0 pr-3">
        <div className="min-w-0">
          <h1 className="workspace-title text-xl sm:text-3xl font-semibold text-content leading-tight tracking-tight truncate">
            <span className="hidden sm:inline">{info.title}</span>
            <span className="sm:hidden">{info.shortTitle}</span>
          </h1>
          <p className="text-[11px] text-content-muted hidden sm:block truncate mt-0.5">
            {info.subtitle}
          </p>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {/* Back to POS Button */}
        <button
          type="button"
          onClick={onGoToBilling}
          className="flex items-center gap-1.5 px-3 h-9 rounded-lg bg-accent hover:bg-accent-hover text-accent-text font-semibold text-xs transition-colors active:scale-[0.985] shrink-0"
          title="Return to active POS billing terminal [F1]"
        >
          <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">Back to POS</span>
          <span className="sm:hidden">POS</span>
          {activeItemCount > 0 && (
            <span className="ml-0.5 px-1.5 py-0.5 rounded bg-amber-400 text-neutral-950 text-[10px] font-bold tabular-nums">
              {activeItemCount}
            </span>
          )}
        </button>

        {/* Last Backup Badge — Desktop / Tablet from 640px up */}
        <div className="hidden sm:flex items-center">
          <BackupBadge />
        </div>

        {/* Offline Badge — desktop only */}
        <div className="hidden md:flex items-center gap-1 px-2.5 h-9 rounded-lg bg-surface-subtle border border-border text-[11px] text-content font-medium">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
          <span>Local Storage</span>
        </div>

        {/* Install App — desktop only (mobile has it in the More drawer) */}
        {!isInstalled && (
          <button
            type="button"
            onClick={openInstallGuide}
            className="hidden sm:flex items-center gap-1 px-2.5 h-9 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold transition-colors shrink-0 shadow-sm"
            title="Install PocketBill App for offline desktop & mobile launch"
          >
            <Download className="w-3.5 h-3.5 text-emerald-100" />
            <span>Install App</span>
          </button>
        )}

        {/* Keyboard shortcuts — desktop only */}
        <button
          type="button"
          onClick={onOpenShortcuts}
          className="hidden sm:flex p-2 rounded-lg text-content-muted hover:text-content hover:bg-surface-subtle transition-colors"
          title="Keyboard Shortcuts [F1-F12]"
          aria-label="Keyboard shortcuts"
        >
          <Keyboard className="w-4 h-4" />
        </button>

        {/* Help — desktop only (mobile has it in the More drawer) */}
        {onOpenHelp && (
          <button
            type="button"
            onClick={onOpenHelp}
            className="hidden sm:flex p-2 rounded-lg text-content-muted hover:text-content hover:bg-surface-subtle transition-colors"
            title="Shopkeeper Help & User Guide"
            aria-label="Help and User Guide"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
        )}

        {/* Language Switcher */}
        <LanguageSelector variant="light" compact />

        {/* Theme toggle */}
        <button
          type="button"
          onClick={toggleTheme}
          className="p-2 rounded-lg text-content-muted hover:text-content hover:bg-surface-subtle transition-colors"
          title="Toggle light/dark theme"
          aria-label="Toggle theme"
        >
          {settings.ui.theme === 'dark' ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>
    </header>
  );
};
