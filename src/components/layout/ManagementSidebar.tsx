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
  ArrowLeft,
} from 'lucide-react';
import { useSettings } from '@/context/SettingsContext';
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
  const { showToast } = useToast();
  const { isInstalled, openInstallGuide } = usePwa();

  const navItems = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'products', label: 'Products & Stock', icon: Package },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'invoices', label: 'Invoice History', icon: FileText },
    { id: 'reports', label: 'Reports & GST', icon: BarChart3 },
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'help', label: 'Help & User Guide', icon: HelpCircle },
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
      className={`hidden sm:flex flex-col bg-white dark:bg-neutral-900 border-r border-neutral-200 dark:border-neutral-800 shrink-0 select-none justify-between transition-all duration-200 ${
        isCollapsed ? 'w-16' : 'w-56 lg:w-60'
      }`}
    >
      <div>
        {/* Brand Header & Collapse Toggle */}
        <div className="h-13 flex items-center justify-between px-3 border-b border-neutral-200 dark:border-neutral-800">
          {!isCollapsed ? (
            <div className="flex items-center gap-2 overflow-hidden">
              <div className="w-7 h-7 rounded-md bg-[#162d24] flex items-center justify-center text-gold-300 font-bold text-xs shadow-2xs border border-brand-800 shrink-0">
                PB
              </div>
              <div className="overflow-hidden">
                <span className="font-bold text-xs text-neutral-900 dark:text-neutral-100 tracking-tight block truncate">
                  Management Hub
                </span>
                <span className="text-[9px] text-brand-700 dark:text-brand-400 font-semibold uppercase tracking-wider block">
                  Back Office
                </span>
              </div>
            </div>
          ) : (
            <div className="w-8 h-8 mx-auto rounded-md bg-[#162d24] flex items-center justify-center text-gold-300 font-bold text-xs border border-brand-800">
              PB
            </div>
          )}

          <button
            onClick={onToggleCollapse}
            className={`p-1 rounded-md text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors ${
              isCollapsed ? 'hidden' : 'block'
            }`}
            title="Collapse sidebar rail"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>

        {/* RETURN TO POS TERMINAL ACTION BUTTON */}
        <div className="p-2 border-b border-neutral-100 dark:border-neutral-800">
          <button
            onClick={() => onSelectView('billing')}
            className={`w-full flex items-center justify-center gap-2 rounded-lg font-bold text-xs transition-all shadow-xs ${
              isCollapsed ? 'h-10 px-0' : 'h-10 px-3'
            } bg-emerald-700 hover:bg-emerald-600 text-white`}
            title="Open Dedicated POS Billing Terminal [F1]"
          >
            <ShoppingCart className="w-4 h-4 text-emerald-100 shrink-0" />
            {!isCollapsed && (
              <div className="flex items-center justify-between flex-1">
                <span>Billing Terminal</span>
                {activeItemCount > 0 ? (
                  <span className="bg-amber-400 text-neutral-950 font-bold text-[10px] px-1.5 py-0.5 rounded-full">
                    {activeItemCount} in cart
                  </span>
                ) : (
                  <span className="text-[10px] text-emerald-200 font-semibold">POS</span>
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
                  isCollapsed ? 'justify-center px-0 h-10' : 'justify-between px-3 h-9.5'
                } rounded-lg text-xs font-medium transition-all ${
                  isActive
                    ? 'bg-[#162d24] text-white shadow-xs font-semibold'
                    : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 hover:text-neutral-900 dark:hover:text-neutral-100'
                }`}
              >
                <div className={`flex items-center ${isCollapsed ? 'justify-center' : 'gap-2.5'}`}>
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-gold-300' : ''}`} />
                  {!isCollapsed && <span>{item.label}</span>}
                </div>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Footer Info & Expand Button if collapsed */}
      <div className="p-2.5 border-t border-neutral-200 dark:border-neutral-800 bg-[#FAF8F5]/80 dark:bg-neutral-900/60">
        {isCollapsed ? (
          <div className="flex flex-col items-center gap-2">
            <button
              onClick={onToggleCollapse}
              className="p-1.5 rounded-md text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 hover:bg-neutral-200 dark:hover:bg-neutral-800"
              title="Expand sidebar"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            {!isInstalled && (
              <button
                onClick={openInstallGuide}
                title="Install PocketBill App"
                className="p-1.5 rounded-md text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-950/60 transition-colors"
              >
                <Download className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={handleQuickBackup}
              title="Download full JSON backup of local database"
              className="p-1.5 rounded-md text-neutral-400 hover:text-emerald-600 hover:bg-neutral-200 dark:hover:bg-neutral-800 transition-colors"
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
                <span>Install App</span>
              </button>
            )}
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-1.5 text-[11px] text-neutral-600 dark:text-neutral-300 truncate">
                <HardDrive className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span className="font-semibold truncate">{settings.business.name}</span>
              </div>
              <button
                onClick={handleQuickBackup}
                title="Download full JSON backup of local database"
                className="p-1 rounded text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-neutral-200/60 dark:hover:bg-neutral-800 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-[10px] text-neutral-400 dark:text-neutral-500">
              IndexedDB Persistent • 100% Offline
            </p>
          </div>
        )}
      </div>
    </aside>
  );
};

