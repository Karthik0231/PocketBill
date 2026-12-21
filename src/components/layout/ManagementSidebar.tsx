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
  currentView: string;
  onSelectView: (view: string) => void;
  activeItemCount?: number;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  onOpenHelp?: () => void;
}

export const ManagementSidebar: React.FC<ManagementSidebarProps> = ({
  currentView,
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
        { id: 'temple_priests_list', label: tLang('temple.daily_list'), icon: ScrollText },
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

  return (
    <aside
      className={`hidden sm:flex flex-col bg-surface-raised border-r border-border shrink-0 select-none justify-between transition-all duration-200 ${
        isCollapsed ? 'w-16' : 'w-60'
      }`}
    >
      <div className="flex flex-col min-h-0 flex-1">
        {/* Clean Brand Header & Collapse Toggle */}
        <div className="h-14 flex items-center gap-2 px-3 border-b border-border bg-surface-raised">
          {!isCollapsed ? (
            <button
              type="button"
              onClick={() => onSelectView('settings')}
              className="flex items-center gap-2.5 flex-1 min-w-0 text-left px-1.5 py-1 rounded-lg hover:bg-surface-subtle transition-colors group"
              title="Click to change business name, logo, or industry pack in Settings"
            >
              <div className="w-8 h-8 rounded-lg bg-accent text-accent-text flex items-center justify-center font-bold text-xs shrink-0">
                {settings.business.name ? settings.business.name.slice(0, 2).toUpperCase() : 'PB'}
              </div>
              <div className="min-w-0 flex-1">
                <span className="font-bold text-[13px] text-content leading-tight block truncate">
                  {settings.business.name || tLang('pos.management_hub')}
                </span>
                <span className="text-[10px] text-content-muted font-medium uppercase tracking-wider flex items-center gap-1.5 truncate mt-0.5">
                  <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span className="truncate">{settings.billing?.industry || 'Store'}</span>
                </span>
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onSelectView('settings')}
              className="w-8 h-8 mx-auto rounded-lg bg-accent text-accent-text flex items-center justify-center font-bold text-xs shrink-0"
              title="Click to change business in Settings"
            >
              {settings.business.name ? settings.business.name.slice(0, 2).toUpperCase() : 'PB'}
            </button>
          )}

          {!isCollapsed && (
            <button
              onClick={onToggleCollapse}
              className="p-1.5 rounded-md text-content-muted hover:text-content hover:bg-surface-subtle transition-colors shrink-0"
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* RETURN TO POS TERMINAL ACTION BUTTON */}
        <div className="p-2.5 border-b border-border">
          <button
            onClick={() => onSelectView('billing')}
            className={`w-full flex items-center justify-center gap-2 rounded-lg font-semibold text-xs transition-colors ${
              isCollapsed ? 'h-9.5 px-0' : 'h-9.5 px-3'
            } bg-accent hover:bg-accent-hover text-accent-text active:scale-[0.985]`}
            title="Open Dedicated POS Billing Terminal [F1]"
          >
            <ShoppingCart className="w-4 h-4 shrink-0" />
            {!isCollapsed && (
              <div className="flex items-center justify-between flex-1 min-w-0">
                <span className="truncate">{tLang('nav.billing')}</span>
                {activeItemCount > 0 ? (
                  <span className="ml-2 px-1.5 py-0.5 rounded bg-amber-400 text-neutral-950 text-[10px] font-bold tabular-nums">
                    {activeItemCount}
                  </span>
                ) : (
                  <span className="ml-2 px-1.5 py-0.5 rounded bg-white/15 text-white text-[10px] font-semibold">
                    F1
                  </span>
                )}
              </div>
            )}
          </button>
        </div>

        {/* Management Nav Items */}
        <nav className="p-2 space-y-0.5 overflow-y-auto flex-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentView === item.id;

            return (
              <button
                key={item.id}
                onClick={() => onSelectView(item.id)}
                title={isCollapsed ? item.label : undefined}
                className={`relative w-full flex items-center ${
                  isCollapsed ? 'justify-center px-0 h-9.5' : 'px-3 h-9.5'
                } rounded-lg text-[13px] transition-colors ${
                  isActive
                    ? 'bg-surface-subtle text-content font-semibold'
                    : 'text-content-muted hover:bg-surface-subtle/60 hover:text-content font-medium'
                }`}
              >
                {isActive && !isCollapsed && (
                  <span className="absolute left-0 top-2 bottom-2 w-0.5 rounded-r bg-accent" />
                )}
                <div className={`flex items-center min-w-0 ${isCollapsed ? 'justify-center' : 'gap-2.5'}`}>
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-accent' : 'text-content-muted'}`} />
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                </div>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Footer Info */}
      <div className="p-2.5 border-t border-border bg-surface-subtle/40">
        {isCollapsed ? (
          <div className="flex flex-col items-center gap-2">
            <button
              onClick={onToggleCollapse}
              className="p-1.5 rounded-md text-content-muted hover:text-content hover:bg-surface-raised"
              title="Expand sidebar"
              aria-label="Expand sidebar"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            {!isInstalled && (
              <button
                onClick={openInstallGuide}
                title="Install PocketBill App"
                className="p-1.5 rounded-md text-emerald-700 dark:text-emerald-400 hover:bg-surface-raised transition-colors"
                aria-label="Install PocketBill App"
              >
                <Download className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={handleQuickBackup}
              title="Download full JSON backup of local database"
              aria-label="Download backup"
              className="p-1.5 rounded-md text-content-muted hover:text-content hover:bg-surface-raised transition-colors"
            >
              <Download className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div>
            {!isInstalled && (
              <button
                type="button"
                onClick={openInstallGuide}
                className="w-full mb-2 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold transition-all shadow-xs"
                title="Install PocketBill onto your PC or tablet"
              >
                <Download className="w-3.5 h-3.5 text-emerald-100" />
                <span>{tLang('pos.install_app')}</span>
              </button>
            )}
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-1.5 text-xs text-content truncate">
                <HardDrive className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span className="font-semibold truncate">{settings.business.name}</span>
              </div>
              <button
                onClick={handleQuickBackup}
                title="Download full JSON backup of local database"
                aria-label="Download backup"
                className="p-1 rounded text-content-muted hover:text-content hover:bg-surface-raised transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-[11px] text-content-muted">
              IndexedDB Persistent • {tLang('pos.offline_status')}
            </p>
          </div>
        )}
      </div>
    </aside>
  );
};

