import { useAuth } from '@/context/AuthContext';
import { useTranslation } from '@/lib/i18n/i18n-context';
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
  const { t: uiText } = useTranslation();
  const { settings } = useSettings();
  const { showToast } = useToast();

  const navItems = [
    { id: 'billing', label: uiText('ui.new_bill_pos'), icon: ShoppingCart, badge: activeItemCount > 0 ? activeItemCount : undefined },
    { id: 'overview', label: uiText('nav.overview'), icon: LayoutDashboard },
    { id: 'products', label: uiText('nav.products'), icon: Package },
    { id: 'customers', label: uiText('nav.customers'), icon: Users },
    { id: 'invoices', label: uiText('nav.invoices'), icon: FileText },
    { id: 'reports', label: uiText('nav.reports'), icon: BarChart3 },
    { id: 'settings', label: uiText('nav.settings'), icon: Settings },
    { id: 'help', label: uiText('ui.help_user_guide'), icon: HelpCircle },
  ];

  const { currentUser } = useAuth();
  const handleQuickBackup = async () => {
    try {
      const json = await exportDatabaseToJson();
      const date = new Date().toISOString().split('T')[0];
      downloadFile(json, `PocketBill_Backup_${date}.json`, 'application/json');
      showToast(uiText('ui.local_database_backup_exported_successfully'), 'success');
    } catch (e: any) {
      showToast('Export failed: ' + e.message, 'error');
    }
  };

  return (
    <aside className="hidden sm:flex flex-col w-56 lg:w-64 bg-surface-raised border-r border-border shrink-0 select-none justify-between">
      <div>
        {/* Brand Header */}
        <div className="h-14 flex items-center px-4 border-b border-border">
          <div className="w-8 h-8 rounded-lg bg-[#162d24] flex items-center justify-center text-gold-300 font-bold text-sm shadow-sm border border-brand-800 mr-2.5">
            PB
          </div>
          <div className="overflow-hidden">
            <span className="font-bold text-sm text-content tracking-tight block truncate">
              PocketBill
            </span>
            <span className="text-[10px] text-brand-700 dark:text-brand-400 font-semibold uppercase tracking-wider block">
              {uiText('ui.pos_invoicing')}
            </span>
          </div>
        </div>

        {/* Quick Bill Action */}
        <div className="p-3">
          <button
            onClick={onToggleQuickBill}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold border transition-all ${
              isQuickBill
                ? 'bg-amber-500/15 border-amber-500/50 text-amber-800 dark:text-amber-300 shadow-sm'
                : 'bg-amber-50/50 dark:bg-neutral-800/80 border-amber-200/60 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:bg-amber-100/60 dark:hover:bg-neutral-800'
            }`}
          >
            <div className="flex items-center gap-2">
              <Zap className={`w-4 h-4 ${isQuickBill ? 'text-amber-500 fill-amber-500' : 'text-amber-600 dark:text-amber-400'}`} />
              <span>{uiText('pos.quick_bill')}</span>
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
                    ? 'bg-accent text-accent-text shadow-sm font-semibold'
                    : isBill
                    ? 'text-brand-900 dark:text-brand-200 hover:bg-brand-50 dark:hover:bg-neutral-800/80'
                    : 'text-content-muted hover:bg-surface-subtle hover:text-neutral-900 dark:hover:text-neutral-100'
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
      </div>

      {/* Bottom Footer Info & Quick Backup */}
      <div className="p-3 border-t border-border bg-[#FAF8F5]/80 dark:bg-neutral-900/60">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5 text-[11px] text-content-muted">
            <HardDrive className="w-3.5 h-3.5 text-emerald-500" />
            <span className="font-medium truncate max-w-[120px]">{settings.business.name}</span>
          </div>
          <button
            disabled={!!currentUser && currentUser.role !== 'owner'} onClick={handleQuickBackup}
            title={uiText('ui.download_full_json_backup_of_local_database')}
            className="p-1 rounded text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-neutral-200/60 dark:hover:bg-neutral-800 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
        </div>
        <p className="text-[10px] text-neutral-400 dark:text-neutral-500">
          {uiText('ui.100_offline_indexeddb_persistent')}
        </p>
      </div>
    </aside>
  );
};

