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
  const nav = React.useRef<HTMLElement>(null);
  React.useLayoutEffect(() => {
    const element = nav.current;
    if (!element) return;
    const root = document.documentElement;
    const measure = () => root.style.setProperty('--nav-height', element.offsetHeight + 'px');
    const observer = new ResizeObserver(measure);
    measure();
    observer.observe(element);
    return () => { observer.disconnect(); root.style.removeProperty('--nav-height'); };
  }, []);
  const [showMore, setShowMore] = useState(false);
  const { isInstalled, openInstallGuide } = usePwa();
  const { t, activePack, isModuleEnabled } = useDomain();
  const { t: tLang } = useTranslation();
  const isTemple = activePack.id === 'temple-trust';
  const isRestaurant = activePack.id === 'restaurant-qsr';
  const isSalon = activePack.id === 'salon-spa';

  const navItems = [
    { id: 'billing', label: tLang('nav.new_bill'), icon: ShoppingCart, badge: activeItemCount > 0 ? activeItemCount : undefined },
    { id: 'overview', label: tLang('nav.overview'), icon: LayoutDashboard },
    ...(isTemple ? [{ id: 'temple_booking', label: tLang('temple.seva_booking'), icon: CalendarCheck }]
      : isRestaurant ? [{ id: 'restaurant_floor', label: tLang('nav.restaurant_floor'), icon: UtensilsCrossed }]
      : isSalon ? [{ id: 'salon_appointments', label: tLang('nav.salon_appointments'), icon: Scissors }]
      : [{ id: 'products', label: tLang('nav.products'), icon: Package }]),
    { id: 'invoices', label: tLang('nav.invoices'), icon: FileText },
  ].filter(item => (item.id !== 'products' && item.id !== 'invoices') || isModuleEnabled(item.id));

  return (
    <>
      <nav ref={nav} className="mobile-nav sm:hidden fixed bottom-0 left-0 right-0 z-40 bg-surface-raised border-t border-border pb-[env(safe-area-inset-bottom)]">
        <div className="grid items-center h-16 px-1" style={{ gridTemplateColumns: 'repeat(' + (navItems.length + 1) + ', minmax(0, 1fr))' }}>
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentView === item.id;
            const isBill = item.id === 'billing';

            return (
              <button
                key={item.id}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onSelectView(item.id)}
                className={`relative flex flex-col items-center justify-center min-w-[56px] min-h-[44px] py-1 px-2 rounded-lg transition-colors ${isActive
                    ? 'bg-accent/10 text-accent font-semibold'
                    : 'text-content-muted hover:text-content'
                  }`}
              >
                {isActive && (
                  <span className="absolute top-0 left-3 right-3 h-0.5 rounded-b bg-accent" />
                )}
                <div className={`relative p-1 rounded-lg ${isBill && isActive ? 'bg-accent/10' : ''}`}>
                  <Icon className={`w-5 h-5 ${isBill ? 'stroke-[2.2]' : ''}`} />
                  {item.badge !== undefined && (
                    <span className="absolute -top-1 -right-1 bg-accent text-accent-text text-[9px] font-bold w-4 h-4 rounded-full flex items-center justify-center">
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
            className={`relative flex flex-col items-center justify-center min-w-[56px] min-h-[44px] py-1 px-2 rounded-lg transition-colors ${['customers', 'suppliers', 'reports', 'settings', 'help', 'temple_booking', 'temple_donations', 'temple_priest_list', 'temple_seva', 'temple_devotees', 'temple_reports', 'restaurant_floor', 'salon_appointments'].includes(currentView)
                ? 'text-accent font-semibold'
                : 'text-content-muted'
              }`}
          >
            <MoreHorizontal className="w-5 h-5" />
            <span className="text-[10px] mt-0.5 tracking-tight">{tLang('pos.more')}</span>
          </button>
        </div>
      </nav>

      {/* More menu drawer */}
      <BottomSheet isOpen={showMore} onClose={() => setShowMore(false)} title={tLang('pos.management_hub')}>
        <div className="grid grid-cols-2 min-[420px]:grid-cols-3 gap-3 py-2">
          {(isTemple || isRestaurant || isSalon) && isModuleEnabled('products') && (
                <button type="button" className="flex flex-col items-center justify-center gap-1.5 p-3 border border-border rounded-xl text-xs font-semibold text-content"
                  onClick={() => { onSelectView('products'); setShowMore(false); }}>
                  <Package className="h-5 w-5" />{tLang('nav.products')}
                </button>
              )}
          {isModuleEnabled('customers') && <button
            onClick={() => {
              onSelectView('customers');
              setShowMore(false);
            }}
            className={`flex flex-col items-center justify-center p-3 rounded-xl border text-center transition-colors ${currentView === 'customers'
                ? 'border-brand-600 bg-brand-50 dark:bg-brand-950/40 text-accent'
                : 'border-border hover:bg-surface-subtle'
              }`}
          >
            <Users className="w-6 h-6 mb-1.5 text-neutral-600 dark:text-neutral-300" />
            <span className="text-xs font-semibold">{tLang('nav.customers')}</span>
          </button>}

          {isModuleEnabled('reports') && <button
            onClick={() => {
              onSelectView('reports');
              setShowMore(false);
            }}
            className={`flex flex-col items-center justify-center p-3 rounded-xl border text-center transition-colors ${currentView === 'reports'
                ? 'border-brand-600 bg-brand-50 dark:bg-brand-950/40 text-accent'
                : 'border-border hover:bg-surface-subtle'
              }`}
          >
            <BarChart3 className="w-6 h-6 mb-1.5 text-neutral-600 dark:text-neutral-300" />
            <span className="text-xs font-semibold">{tLang('nav.reports')}</span>
          </button>}

          <button
            onClick={() => {
              onSelectView('settings');
              setShowMore(false);
            }}
            className={`flex flex-col items-center justify-center p-3 rounded-xl border text-center transition-colors ${currentView === 'settings'
                ? 'border-brand-600 bg-brand-50 dark:bg-brand-950/40 text-accent'
                : 'border-border hover:bg-surface-subtle'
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
                ? 'border-brand-600 bg-brand-50 dark:bg-brand-950/40 text-accent'
                : 'border-border hover:bg-surface-subtle'
              }`}
          >
            <Truck className="w-6 h-6 mb-1.5 text-neutral-600 dark:text-neutral-300" />
            <span className="text-xs font-semibold">{tLang('nav.suppliers')}</span>
          </button>

          {/* Restaurant & Salon items in More Drawer */}
          {isRestaurant && (
            <button
              onClick={() => { onSelectView('restaurant_floor'); setShowMore(false); }}
              className={`flex flex-col items-center justify-center p-3 rounded-xl border text-center transition-colors ${currentView === 'restaurant_floor' ? 'border-brand-600 bg-brand-50 dark:bg-brand-950/40 text-accent' : 'border-border hover:bg-surface-subtle'}`}
            >
              <UtensilsCrossed className="w-6 h-6 mb-1.5 text-neutral-600 dark:text-neutral-300" />
              <span className="text-xs font-semibold">{tLang('nav.restaurant_floor')}</span>
            </button>
          )}
          {isSalon && (
            <button
              onClick={() => { onSelectView('salon_appointments'); setShowMore(false); }}
              className={`flex flex-col items-center justify-center p-3 rounded-xl border text-center transition-colors ${currentView === 'salon_appointments' ? 'border-brand-600 bg-brand-50 dark:bg-brand-950/40 text-accent' : 'border-border hover:bg-surface-subtle'}`}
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
                    className={`flex flex-col items-center justify-center p-3 rounded-xl border text-center transition-colors ${currentView === tItem.id ? 'border-brand-600 bg-brand-50 dark:bg-brand-950/40 text-accent' : 'border-border hover:bg-surface-subtle'}`}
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
            <span className="text-xs font-medium text-content">{tLang('ui.database_backup_status')}</span>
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
              <span>{tLang('ui.install_pocketbill_app_offline_pos')}</span>
            </button>
          )}

          <button
            onClick={() => {
              setShowMore(false);
              onSelectView('help');
            }}
            className="flex items-center justify-center gap-2 p-3 rounded-xl border border-border hover:bg-surface-subtle text-center transition-colors col-span-3 bg-neutral-50/50 dark:bg-neutral-850"
          >
            <HelpCircle className="w-4 h-4 text-brand-600 dark:text-brand-400" />
            <span className="text-xs font-bold text-content">
              {tLang('ui.shopkeeper_user_guide_assistance')}
            </span>
          </button>
        </div>
      </BottomSheet>
    </>
  );
};

