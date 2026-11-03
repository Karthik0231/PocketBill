import React from 'react';
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Users,
  FileText,
  BarChart3,
  Settings,
  Zap,
  HardDrive,
  Download,
  HelpCircle,
} from 'lucide-react';
import { useSettings } from '@/context/SettingsContext';
import { exportDatabaseToJson, downloadFile } from '@/lib/export/json-backup';
import { useToast } from '@/context/ToastContext';

interface SidebarProps {
  currentView: string;
  onSelectView: (view: string) => void;
  activeItemCount?: number;
  isQuickBill: boolean;
  onToggleQuickBill: () => void;
  onOpenHelp?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentView,
  onSelectView,
  activeItemCount = 0,
  isQuickBill,
  onToggleQuickBill,
  onOpenHelp,
}) => {
  const { settings } = useSettings();
  const { showToast } = useToast();

  const navItems = [
    { id: 'billing', label: 'New Bill (POS)', icon: ShoppingCart, badge: activeItemCount > 0 ? activeItemCount : undefined },
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'products', label: 'Products & Stock', icon: Package },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'invoices', label: 'Invoice History', icon: FileText },
    { id: 'reports', label: 'Reports & GST', icon: BarChart3 },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const handleQuickBackup = async () => {
    try {
      const json = await exportDatabaseToJson();
      const date = new Date().toISOString().split('T')[0];
      downloadFile(json, `PocketBill_Backup_${date}.json`, 'application/json');
      showToast('Local database backup exported successfully!', 'success');
    } catch (e: any) {
      showToast('Export failed: ' + e.message, 'error');
    }
  };

  return (
    <aside className="hidden sm:flex flex-col w-56 lg:w-64 bg-white dark:bg-neutral-900 border-r border-neutral-200 dark:border-neutral-800 shrink-0 select-none justify-between">
      <div>
        {/* Brand Header */}
        <div className="h-14 flex items-center px-4 border-b border-neutral-200 dark:border-neutral-800">
          <div className="w-8 h-8 rounded-lg bg-[#162d24] flex items-center justify-center text-gold-300 font-bold text-sm shadow-xs border border-brand-800 mr-2.5">
            PB
          </div>
          <div className="overflow-hidden">
            <span className="font-bold text-sm text-neutral-900 dark:text-neutral-100 tracking-tight block truncate">
              PocketBill
            </span>
            <span className="text-[10px] text-brand-700 dark:text-brand-400 font-semibold uppercase tracking-wider block">
              POS & Invoicing
            </span>
          </div>
        </div>

        {/* Quick Bill Action */}
        <div className="p-3">
          <button
            onClick={onToggleQuickBill}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold border transition-all ${
              isQuickBill
                ? 'bg-amber-500/15 border-amber-500/50 text-amber-800 dark:text-amber-300 shadow-xs'
                : 'bg-amber-50/50 dark:bg-neutral-800/80 border-amber-200/60 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:bg-amber-100/60 dark:hover:bg-neutral-800'
            }`}
          >
            <div className="flex items-center gap-2">
              <Zap className={`w-4 h-4 ${isQuickBill ? 'text-amber-500 fill-amber-500' : 'text-amber-600 dark:text-amber-400'}`} />
              <span>Quick Bill Mode</span>
            </div>
            <span className={`text-[10px] px-1.5 py-0.5 rounded ${isQuickBill ? 'bg-amber-500 text-white font-bold' : 'bg-neutral-200 dark:bg-neutral-700'}`}>
              {isQuickBill ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>

        {/* Navigation List */}
        <nav className="px-2 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentView === item.id;
            const isBill = item.id === 'billing';

            return (
              <button
                key={item.id}
                onClick={() => onSelectView(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs lg:text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-[#162d24] text-white shadow-xs font-semibold'
                    : isBill
                    ? 'text-brand-900 dark:text-brand-200 hover:bg-brand-50 dark:hover:bg-neutral-800/80'
                    : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 hover:text-neutral-900 dark:hover:text-neutral-100'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Icon className={`w-4 h-4 lg:w-4.5 lg:h-4.5 ${isActive ? 'text-gold-300' : ''}`} />
                  <span>{item.label}</span>
                </div>
                {item.badge !== undefined && (
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                      isActive ? 'bg-white/20 text-white' : 'bg-brand-600 text-white'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
        {/* Help & User Guide */}
        {onOpenHelp && (
          <div className="px-2 pt-2">
            <button
              onClick={onOpenHelp}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 hover:text-neutral-900 dark:hover:text-neutral-100 transition-colors"
            >
              <HelpCircle className="w-4 h-4 text-brand-600 dark:text-brand-400" />
              <span>Help & User Guide</span>
            </button>
          </div>
        )}
      </div>

      {/* Bottom Footer Info & Quick Backup */}
      <div className="p-3 border-t border-neutral-200 dark:border-neutral-800 bg-[#FAF8F5]/80 dark:bg-neutral-900/60">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5 text-[11px] text-neutral-500 dark:text-neutral-400">
            <HardDrive className="w-3.5 h-3.5 text-emerald-500" />
            <span className="font-medium truncate max-w-[120px]">{settings.business.name}</span>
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
          100% Offline • IndexedDB Persistent
        </p>
      </div>
    </aside>
  );
};

