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
import { Pill } from '@/components/ui/Pill';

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
        isCollapsed ? 'w-16' : 'w-56 lg:w-60'
      }`}
    >
      <div>
        {/* Brand Header & Collapse Toggle */}
        <div className="h-14 flex items-center justify-between px-3 border-b border-border bg-surface-subtle/40">
          {!isCollapsed ? (
            <button
              type="button"
              onClick={() => onSelectView('settings')}
              className="flex items-center gap-2.5 overflow-hidden text-left hover:bg-surface-raised p-1.5 -ml-1 rounded-lg transition-all border border-transparent hover:border-border group"
              title="Click to change business name, logo, or industry pack in Settings"
            >
              <div className="w-8 h-8 rounded-lg bg-emerald-800 dark:bg-emerald-900 border border-emerald-600/40 text-emerald-100 flex items-center justify-center font-black text-xs shadow-2xs shrink-0 group-hover:scale-105 transition-transform">
                {settings.business.name ? settings.business.name.slice(0, 2).toUpperCase() : 'PB'}
              </div>
              <div className="overflow-hidden min-w-0">
                <span className="font-bold text-xs text-content tracking-tight block truncate group-hover:text-emerald-700 dark:group-hover:text-emerald-400">
                  {settings.business.name || tLang('pos.management_hub')}
                </span>
                <span className="text-[10px] text-content-muted font-medium flex items-center gap-1 block truncate">
                  <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"></span>
                  <span className="uppercase tracking-wider font-semibold">
                    {settings.billing?.industry ? settings.billing.industry : 'Store'}
                  </span>
                </span>
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onSelectView('settings')}
              className="w-8 h-8 mx-auto rounded-lg bg-emerald-800 dark:bg-emerald-900 border border-emerald-600/40 text-emerald-100 flex items-center justify-center font-black text-xs shadow-2xs hover:scale-105 transition-transform"
              title="Click to change business in Settings"
            >
              {settings.business.name ? settings.business.name.slice(0, 2).toUpperCase() : 'PB'}
            </button>
          )}

          <button
            onClick={onToggleCollapse}
            className="p-1.5 rounded-lg border border-border bg-surface hover:bg-surface-subtle text-content-muted hover:text-content transition-colors shrink-0 shadow-2xs"
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {isCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* RETURN TO POS TERMINAL ACTION BUTTON */}
        <div className="p-2 border-b border-border">
          <button
            onClick={() => onSelectView('billing')}
            className={`w-full flex items-center justify-center gap-2 rounded-lg font-bold text-xs transition-all shadow-xs ${
              isCollapsed ? 'h-10 px-0' : 'h-10 px-3'
            } bg-emerald-700 hover:bg-emerald-600 text-white active:scale-[0.98]`}
            title="Open Dedicated POS Billing Terminal [F1]"
          >
            <ShoppingCart className="w-4 h-4 text-emerald-100 shrink-0" />
            {!isCollapsed && (
              <div className="flex items-center justify-between flex-1">
                <span>{tLang('nav.billing')}</span>
                {activeItemCount > 0 ? (
                  <Pill variant="warning" size="sm" tabular className="font-bold">
                    {activeItemCount}
                  </Pill>
                ) : (
                  <Pill variant="neutral" size="sm" className="bg-emerald-800 text-emerald-100 border-emerald-600 text-[11px] font-semibold">
                    POS
                  </Pill>
                )}
              </div>
            )}
          </button>
        </div>

        {/* Management Nav Items */}
        <nav className="p-2 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentView === item.id;

            return (
              <button
                key={item.id}
                onClick={() => onSelectView(item.id)}
                title={isCollapsed ? item.label : undefined}
                className={`w-full flex items-center ${
                  isCollapsed ? 'justify-center px-0 h-10' : 'justify-between px-3 h-10'
                } rounded-lg text-xs font-medium transition-all ${
                  isActive
                    ? 'bg-accent text-accent-text shadow-xs font-semibold'
                    : 'text-content hover:bg-surface-subtle hover:text-content'
                }`}
              >
                <div className={`flex items-center ${isCollapsed ? 'justify-center' : 'gap-2.5'}`}>
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-accent-text' : 'text-content-muted'}`} />
                  {!isCollapsed && <span>{item.label}</span>}
                </div>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Footer Info & Expand Button if collapsed */}
      <div className="p-2.5 border-t border-border bg-surface-subtle">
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

