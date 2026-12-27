import { useAuth } from '@/context/AuthContext';
import { branch } from '@/lib/database/branch';
import { Search } from 'lucide-react';
import React from 'react';
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Users,
  FileText,
  BarChart3,
  Settings,
  HardDrive,
  Download,
  HelpCircle,
  ChevronLeft,
  ChevronRight,
  CalendarCheck,
  Heart,
  ScrollText,
  Building2,
  UtensilsCrossed,
  Scissors,
  Truck,
} from 'lucide-react';
import { useSettings } from '@/context/SettingsContext';
import { useDomain } from '@/context/DomainContext';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { exportDatabaseToJson, downloadFile } from '@/lib/export/json-backup';
import { useToast } from '@/context/ToastContext';
import { usePwa } from '@/context/PwaContext';

interface ManagementSidebarProps {
  onSearch: () => void;
  currentView: string;
  onSelectView: (view: string) => void;
  activeItemCount?: number;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  onOpenHelp?: () => void;
}

export const ManagementSidebar: React.FC<ManagementSidebarProps> = ({
  currentView,
  onSearch,
  onSelectView,
  activeItemCount = 0,
  isCollapsed,
  onToggleCollapse,
  onOpenHelp,
}) => {
  const { settings } = useSettings();
  const { t, isModuleEnabled, activePack } = useDomain();
  const { t: tLang } = useTranslation();
  const { showToast } = useToast();
  const { isInstalled, openInstallGuide } = usePwa();

  const isTemple = activePack.id === 'temple-trust';
  const isRestaurant = activePack.id === 'restaurant-qsr';
  const isSalon = activePack.id === 'salon-spa';

  const baseNavItems = [
    { id: 'overview', label: tLang('nav.overview'), icon: LayoutDashboard },
    { id: 'products', label: tLang('nav.products'), icon: Package },
    { id: 'suppliers', label: tLang('nav.suppliers'), icon: Truck },
    { id: 'customers', label: tLang('nav.customers'), icon: Users },
    { id: 'invoices', label: tLang('nav.invoices'), icon: FileText },
    { id: 'reports', label: tLang('nav.reports'), icon: BarChart3 },
    { id: 'settings', label: tLang('nav.settings'), icon: Settings },
    { id: 'help', label: tLang('nav.help'), icon: HelpCircle },
  ].filter((item) => {
    if (item.id === 'overview' || item.id === 'help' || item.id === 'settings' || item.id === 'suppliers') return true;
    return isModuleEnabled(item.id as any);
  });

  const templeNavItems = isTemple
    ? [
        { id: 'temple_booking', label: tLang('temple.seva_booking'), icon: CalendarCheck },
        { id: 'temple_seva', label: tLang('temple.seva_master'), icon: Building2 },
        { id: 'temple_donations', label: tLang('temple.donations'), icon: Heart },
        { id: 'temple_devotees', label: tLang('temple.devotees'), icon: Users },
        { id: 'temple_priest_list', label: tLang('temple.daily_list'), icon: ScrollText },
        { id: 'temple_reports', label: tLang('temple.reports'), icon: BarChart3 },
      ]
    : [];

  const restaurantNavItems = isRestaurant
    ? [{ id: 'restaurant_floor', label: tLang('nav.restaurant_floor'), icon: UtensilsCrossed }]
    : [];

  const salonNavItems = isSalon
    ? [{ id: 'salon_appointments', label: tLang('nav.salon_appointments'), icon: Scissors }]
    : [];

  const navItems = [
    ...baseNavItems.filter((i) => i.id === 'overview'),
    ...templeNavItems,
    ...restaurantNavItems,
    ...salonNavItems,
    ...baseNavItems.filter((i) => i.id !== 'overview'),
  ];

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

  return (
    <aside
      className={`workspace-rail hidden sm:flex flex-col bg-surface-raised border-r border-border shrink-0 select-none transition-all duration-200 ${
        isCollapsed ? 'w-[72px]' : 'w-52 lg:w-60'
      }`}
    >
      {/* Top Brand Header */}
      <div className="h-16 flex items-center gap-2 px-3 border-b border-border shrink-0">
        {!isCollapsed ? (
          <>
            <button
              type="button"
              onClick={() => onSelectView('settings')}
              className="flex items-center gap-2.5 flex-1 min-w-0 text-left p-1.5 rounded-xl hover:bg-surface-subtle transition-colors group"
              title={tLang('ui.click_to_change_business_name_logo_or_industr')}
            >
              <div className="w-9 h-9 rounded-xl bg-accent text-accent-text flex items-center justify-center font-bold text-xs tracking-wide shadow-sm shrink-0">
                {settings.business.name ? settings.business.name.slice(0, 2).toUpperCase() : 'PB'}
              </div>
              <div className="min-w-0 flex-1">
                <span className="font-bold text-sm text-content leading-tight block truncate">
                  {settings.business.name || tLang('pos.management_hub')}
                </span>
                <span className="text-[10px] text-content-muted font-semibold uppercase tracking-wider flex items-center gap-1.5 mt-0.5 truncate">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span className="truncate">{branch} · {settings.billing?.industry || tLang('settings.tab_business')}</span>
                </span>
              </div>
            </button>
            <button
              type="button"
              onClick={onToggleCollapse}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-content-muted hover:text-content hover:bg-surface-subtle border border-transparent hover:border-border transition-colors shrink-0"
              title={tLang('ui.collapse_sidebar')}
              aria-label={tLang('ui.collapse_sidebar')}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="w-10 h-10 mx-auto rounded-xl bg-accent text-accent-text flex items-center justify-center font-bold text-xs shadow-sm hover:bg-accent-hover transition-colors"
            title={tLang('ui.expand_sidebar')}
            aria-label={tLang('ui.expand_sidebar')}
          >
            {settings.business.name ? settings.business.name.slice(0, 2).toUpperCase() : 'PB'}
          </button>
        )}
      </div>

      {/* Primary POS Action */}
      <div className="p-3 border-b border-border shrink-0">
        <button
          type="button"
          onClick={() => onSelectView('billing')}
          className={`w-full flex items-center justify-center gap-2 rounded-xl font-semibold text-xs transition-all h-10 bg-accent hover:bg-accent-hover text-accent-text shadow-sm active:scale-[0.985] ${
            isCollapsed ? 'px-0' : 'px-3.5'
          }`}
          title={tLang('ui.open_dedicated_pos_billing_terminal_f1')}
        >
          <ShoppingCart className="w-4 h-4 shrink-0" />
          {!isCollapsed && (
            <div className="flex items-center justify-between flex-1 min-w-0">
              <span className="truncate">{tLang('nav.billing')}</span>
              {activeItemCount > 0 ? (
                <span className="ml-2 px-1.5 py-0.5 rounded-md bg-amber-400 text-neutral-950 text-[10px] font-bold tabular-nums leading-none">
                  {activeItemCount}
                </span>
              ) : (
                <kbd className="ml-2 px-1.5 py-0.5 rounded-md bg-black/10 text-accent-text text-[10px] font-mono font-semibold leading-none">
                  F1
                </kbd>
              )}
            </div>
          )}
        </button>
      </div>

      <button type="button" className="rail-search" onClick={onSearch} title={tLang('common.search')}>
        <Search size={16} />
        {!isCollapsed && <><span>{tLang('common.search')}</span><kbd>Ctrl K</kbd></>}
      </button>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto p-3 space-y-5 min-h-0">
        <div className="space-y-1">
          {!isCollapsed && (
            <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-widest text-content-muted">
              {tLang('pos.management_hub')}
            </p>
          )}
          {navItems
            .filter((i) => !['settings', 'help'].includes(i.id))
            .map((item) => {
              const Icon = item.icon;
              const isActive = currentView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectView(item.id)}
                  title={item.label}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative w-full flex items-center h-10 rounded-xl text-[13px] transition-colors ${
                    isCollapsed ? 'justify-center px-0' : 'px-3 gap-2.5'
                  } ${
                    isActive
                      ? 'bg-surface-subtle text-accent font-semibold'
                      : 'text-content-muted hover:bg-surface-subtle hover:text-content font-medium'
                  }`}
                >
                  {isActive && !isCollapsed && (
                    <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-accent" />
                  )}
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-accent' : 'text-content-muted'}`} />
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
        </div>

        <div className="space-y-1 pt-2 border-t border-border">
          {!isCollapsed && (
            <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-widest text-content-muted">
              {tLang('nav.settings')}
            </p>
          )}
          {navItems
            .filter((i) => ['settings', 'help'].includes(i.id))
            .map((item) => {
              const Icon = item.icon;
              const isActive = currentView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectView(item.id)}
                  title={item.label}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative w-full flex items-center h-10 rounded-xl text-[13px] transition-colors ${
                    isCollapsed ? 'justify-center px-0' : 'px-3 gap-2.5'
                  } ${
                    isActive
                      ? 'bg-surface-subtle text-accent font-semibold'
                      : 'text-content-muted hover:bg-surface-subtle hover:text-content font-medium'
                  }`}
                >
                  {isActive && !isCollapsed && (
                    <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-accent" />
                  )}
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-accent' : 'text-content-muted'}`} />
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
        </div>
      </nav>

      {/* Bottom Utility Footer */}
      <div className="p-3 border-t border-border bg-surface-subtle/40 shrink-0">
        {isCollapsed ? (
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={onToggleCollapse}
              className="w-9 h-9 rounded-lg flex items-center justify-center text-content-muted hover:text-content hover:bg-surface-raised border border-transparent hover:border-border transition-colors"
              title={tLang('ui.expand_sidebar')}
              aria-label={tLang('ui.expand_sidebar')}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={!!currentUser && currentUser.role !== 'owner'} onClick={handleQuickBackup}
              title={tLang('ui.download_full_json_backup_of_local_database')}
              aria-label={tLang('btn.download_backup')}
              className="w-9 h-9 rounded-lg flex items-center justify-center text-content-muted hover:text-content hover:bg-surface-raised border border-transparent hover:border-border transition-colors"
            >
              <Download className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {!isInstalled && (
              <button
                type="button"
                onClick={openInstallGuide}
                className="w-full h-9 flex items-center justify-center gap-1.5 px-3 rounded-lg bg-surface-raised border border-border hover:border-accent/40 text-content text-xs font-semibold transition-colors shadow-sm"
                title={tLang('ui.install_pocketbill_onto_your_pc_or_tablet')}
              >
                <Download className="w-3.5 h-3.5 text-accent" />
                <span>{tLang('pos.install_app')}</span>
              </button>
            )}
            <div className="flex items-center justify-between gap-2 px-2 py-2 rounded-lg bg-surface-raised border border-border">
              <div className="flex items-center gap-2 min-w-0">
                <HardDrive className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-content truncate">
                    {tLang('ui.local_storage')}
                  </div>
                  <div className="text-[10px] text-content-muted truncate">
                    {tLang('pos.offline_status')}
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={!!currentUser && currentUser.role !== 'owner'} onClick={handleQuickBackup}
                title={tLang('ui.download_full_json_backup_of_local_database')}
                aria-label={tLang('btn.download_backup')}
                className="p-1.5 rounded-md text-content-muted hover:text-accent hover:bg-surface-subtle transition-colors shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};

