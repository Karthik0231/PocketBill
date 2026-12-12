import React, { useState } from 'react';
import { ShoppingCart, LayoutDashboard, Package, FileText, MoreHorizontal, Users, BarChart3, Settings, HelpCircle, Download, CalendarCheck, Heart, ScrollText, UtensilsCrossed, Scissors, Truck } from 'lucide-react';
import { BottomSheet } from '../ui/BottomSheet';
import { usePwa } from '@/context/PwaContext';
import { useDomain } from '@/context/DomainContext';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { BackupBadge } from '@/components/layout/BackupBadge';

interface BottomNavProps {
  currentView: string;
  onSelectView: (view: string) => void;
  activeItemCount?: number;
  onOpenHelp?: () => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  currentView,
  onSelectView,
  activeItemCount = 0,
  onOpenHelp,
}) => {
  const [showMore, setShowMore] = useState(false);
  const { isInstalled, openInstallGuide } = usePwa();
  const { t, activePack } = useDomain();
  const { t: tLang } = useTranslation();
  const isTemple = activePack.id === 'temple-trust';
  const isRestaurant = activePack.id === 'restaurant-qsr';
  const isSalon = activePack.id === 'salon-spa';

  const navItems = [
    { id: 'billing', label: tLang('nav.new_bill'), icon: ShoppingCart, badge: activeItemCount > 0 ? activeItemCount : undefined },
    { id: 'overview', label: tLang('nav.overview'), icon: LayoutDashboard },
    { id: 'products', label: tLang('nav.products'), icon: Package },
    { id: 'invoices', label: tLang('nav.invoices'), icon: FileText },
  ];

  return (
    <>
      <nav className="sm:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-neutral-900/95 border-t border-neutral-200 dark:border-neutral-800 backdrop-blur-md pb-[env(safe-area-inset-bottom)]">
        <div className="flex items-center justify-around h-15 px-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentView === item.id;
            const isBill = item.id === 'billing';

            return (
              <button
                key={item.id}
                onClick={() => onSelectView(item.id)}
                className={`relative flex flex-col items-center justify-center min-w-[56px] min-h-[44px] py-1 px-2 rounded-lg transition-colors ${isActive
                    ? 'text-[#162d24] dark:text-brand-300 font-semibold'
                    : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-800'
                  }`}
              >
                <div className={`relative p-1 rounded-lg ${isBill && isActive ? 'bg-brand-50 dark:bg-brand-950/60' : ''}`}>
                  <Icon className={`w-5 h-5 ${isBill ? 'stroke-[2.2]' : ''}`} />
                  {item.badge !== undefined && (
                    <span className="absolute -top-1 -right-1 bg-brand-600 text-white text-[9px] font-bold w-4 h-4 rounded-full flex items-center justify-center">
                      {item.badge}
                    </span>
                  )}
                </div>
                <span className="text-[10px] mt-0.5 tracking-tight">{item.label}</span>
              </button>
            );
          })}

          {/* More menu button */}
          <button
            onClick={() => setShowMore(true)}
            className={`flex flex-col items-center justify-center min-w-[56px] min-h-[44px] py-1 px-2 rounded-lg transition-colors ${['customers', 'suppliers', 'reports', 'settings', 'help', 'temple_booking', 'temple_donations', 'temple_priest_list', 'temple_seva', 'temple_devotees', 'temple_reports', 'restaurant_floor', 'salon_appointments'].includes(currentView)
                ? 'text-[#162d24] dark:text-brand-300 font-semibold'
                : 'text-neutral-500 dark:text-neutral-400'
              }`}
          >
            <MoreHorizontal className="w-5 h-5" />
            <span className="text-[10px] mt-0.5 tracking-tight">{tLang('pos.more')}</span>
          </button>
        </div>
      </nav>

      {/* More menu drawer */}
      <BottomSheet isOpen={showMore} onClose={() => setShowMore(false)} title={tLang('pos.management_hub')}>
        <div className="grid grid-cols-3 gap-3 py-2">
          <button
            onClick={() => {
              onSelectView('customers');
              setShowMore(false);
            }}
            className={`flex flex-col items-center justify-center p-3 rounded-xl border text-center transition-colors ${currentView === 'customers'
                ? 'border-brand-600 bg-brand-50 dark:bg-brand-950/40 text-[#162d24] dark:text-brand-200'
                : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-800'
              }`}
          >
            <Users className="w-6 h-6 mb-1.5 text-neutral-600 dark:text-neutral-300" />
            <span className="text-xs font-semibold">{tLang('nav.customers')}</span>
          </button>

          <button
            onClick={() => {
              onSelectView('reports');
              setShowMore(false);
            }}
            className={`flex flex-col items-center justify-center p-3 rounded-xl border text-center transition-colors ${currentView === 'reports'
                ? 'border-brand-600 bg-brand-50 dark:bg-brand-950/40 text-[#162d24] dark:text-brand-200'
                : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-800'
              }`}
          >
            <BarChart3 className="w-6 h-6 mb-1.5 text-neutral-600 dark:text-neutral-300" />
            <span className="text-xs font-semibold">{tLang('nav.reports')}</span>
          </button>

          <button
            onClick={() => {
              onSelectView('settings');
              setShowMore(false);
            }}
            className={`flex flex-col items-center justify-center p-3 rounded-xl border text-center transition-colors ${currentView === 'settings'
                ? 'border-brand-600 bg-brand-50 dark:bg-brand-950/40 text-[#162d24] dark:text-brand-200'
                : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-800'
              }`}
          >
            <Settings className="w-6 h-6 mb-1.5 text-neutral-600 dark:text-neutral-300" />
            <span className="text-xs font-semibold">{tLang('nav.settings')}</span>
          </button>

          <button
            onClick={() => {
              onSelectView('suppliers');
              setShowMore(false);
            }}
            className={`flex flex-col items-center justify-center p-3 rounded-xl border text-center transition-colors ${currentView === 'suppliers'
                ? 'border-brand-600 bg-brand-50 dark:bg-brand-950/40 text-[#162d24] dark:text-brand-200'
                : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-800'
              }`}
          >
            <Truck className="w-6 h-6 mb-1.5 text-neutral-600 dark:text-neutral-300" />
            <span className="text-xs font-semibold">{tLang('nav.suppliers')}</span>
          </button>

          {/* Restaurant & Salon items in More Drawer */}
          {isRestaurant && (
            <button
              onClick={() => { onSelectView('restaurant_floor'); setShowMore(false); }}
              className={`flex flex-col items-center justify-center p-3 rounded-xl border text-center transition-colors ${currentView === 'restaurant_floor' ? 'border-brand-600 bg-brand-50 dark:bg-brand-950/40 text-[#162d24] dark:text-brand-200' : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-800'}`}
            >
              <UtensilsCrossed className="w-6 h-6 mb-1.5 text-neutral-600 dark:text-neutral-300" />
              <span className="text-xs font-semibold">{tLang('nav.restaurant_floor')}</span>
            </button>
          )}
          {isSalon && (
            <button
              onClick={() => { onSelectView('salon_appointments'); setShowMore(false); }}
              className={`flex flex-col items-center justify-center p-3 rounded-xl border text-center transition-colors ${currentView === 'salon_appointments' ? 'border-brand-600 bg-brand-50 dark:bg-brand-950/40 text-[#162d24] dark:text-brand-200' : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-800'}`}
            >
              <Scissors className="w-6 h-6 mb-1.5 text-neutral-600 dark:text-neutral-300" />
              <span className="text-xs font-semibold">{tLang('nav.salon_appointments')}</span>
            </button>
          )}

          {/* Temple Pack items in More Drawer */}
          {isTemple && (
            <>
              {[
                { id: 'temple_booking', label: tLang('temple.seva_booking'), icon: CalendarCheck },
                { id: 'temple_seva', label: tLang('temple.sevas'), icon: ScrollText },
                { id: 'temple_donations', label: tLang('temple.donations'), icon: Heart },
                { id: 'temple_devotees', label: tLang('temple.devotees'), icon: Users },
                { id: 'temple_priest_list', label: tLang('temple.daily_list'), icon: ScrollText },
                { id: 'temple_reports', label: tLang('temple.reports'), icon: BarChart3 },
              ].map((tItem) => {
                const TIcon = tItem.icon;
                return (
                  <button
                    key={tItem.id}
                    onClick={() => { onSelectView(tItem.id); setShowMore(false); }}
                    className={`flex flex-col items-center justify-center p-3 rounded-xl border text-center transition-colors ${currentView === tItem.id ? 'border-brand-600 bg-brand-50 dark:bg-brand-950/40 text-[#162d24] dark:text-brand-200' : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-800'}`}
                  >
                    <TIcon className="w-6 h-6 mb-1.5 text-neutral-600 dark:text-neutral-300" />
                    <span className="text-xs font-semibold">{tItem.label}</span>
                  </button>
                );
              })}
            </>
          )}

          {/* Mobile Last Backup Indicator in More Drawer */}
          <div className="col-span-3 flex items-center justify-between p-2.5 rounded-xl border border-border bg-surface-subtle">
            <span className="text-xs font-medium text-content">Database Backup Status:</span>
            <BackupBadge />
          </div>

          {!isInstalled && (
            <button
              onClick={() => {
                setShowMore(false);
                openInstallGuide();
              }}
              className="flex items-center justify-center gap-2 p-3 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 text-center transition-colors col-span-3 font-bold text-xs"
            >
              <Download className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Install PocketBill App (Offline POS)</span>
            </button>
          )}

          <button
            onClick={() => {
              setShowMore(false);
              onSelectView('help');
            }}
            className="flex items-center justify-center gap-2 p-3 rounded-xl border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-center transition-colors col-span-3 bg-neutral-50/50 dark:bg-neutral-850"
          >
            <HelpCircle className="w-4 h-4 text-brand-600 dark:text-brand-400" />
            <span className="text-xs font-bold text-neutral-800 dark:text-neutral-200">
              Shopkeeper User Guide & Assistance
            </span>
          </button>
        </div>
      </BottomSheet>
    </>
  );
};

