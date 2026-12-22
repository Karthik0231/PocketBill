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

  const sectionKeys: Record<string, string> = {
    temple_booking: 'temple.seva_booking',
    temple_seva: 'temple.seva_master',
    temple_donations: 'temple.donations',
    temple_devotees: 'temple.devotees',
    temple_priest_list: 'temple.daily_list',
    temple_priests_list: 'temple.daily_list',
    temple_reports: 'temple.reports',
  };
  const section = tLang(sectionKeys[currentView] ?? `nav.${currentView}`);

  return (
    <header className="workspace-toolbar sticky top-0 z-30 flex shrink-0 items-center justify-between gap-2 border-b border-border bg-surface-raised px-3 py-2 sm:px-5">
      <div className="min-w-0">
        <span className="hidden text-xs text-content-muted lg:inline">PocketBill / </span>
        <h1 className="inline break-words text-sm font-semibold text-content">{section}</h1>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {/* Back to POS Button */}
        <button
          type="button"
          onClick={onGoToBilling}
          className="flex items-center gap-1.5 px-3 h-9 rounded-lg bg-accent hover:bg-accent-hover text-accent-text font-semibold text-xs transition-colors active:scale-[0.985] shrink-0"
          title={tLang('nav.billing')}
        >
          <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">{tLang('nav.billing')}</span>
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
            title={tLang('pos.install_app')}
          >
            <Download className="w-3.5 h-3.5 text-emerald-100" />
            <span>{tLang('pos.install_app')}</span>
          </button>
        )}

        {/* Keyboard shortcuts — desktop only */}
        <button
          type="button"
          onClick={onOpenShortcuts}
          className="hidden sm:flex p-2 rounded-lg text-content-muted hover:text-content hover:bg-surface-subtle transition-colors"
          title={tLang('help.shortcuts_title')}
          aria-label={tLang('help.shortcuts_title')}
        >
          <Keyboard className="w-4 h-4" />
        </button>

        {/* Help — desktop only (mobile has it in the More drawer) */}
        {onOpenHelp && (
          <button
            type="button"
            onClick={onOpenHelp}
            className="hidden sm:flex p-2 rounded-lg text-content-muted hover:text-content hover:bg-surface-subtle transition-colors"
            title={tLang('nav.help')}
            aria-label={tLang('nav.help')}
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
