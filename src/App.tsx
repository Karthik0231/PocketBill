import { scoped } from '@/lib/database/branch';
import { useAuth } from '@/context/AuthContext';
import React, { useState, useEffect, lazy, Suspense } from 'react';
import { useSettings } from './context/SettingsContext';
import { useDomain } from './context/DomainContext';
import { PosTopUtilityBar } from './components/layout/PosTopUtilityBar';
import { ManagementSidebar } from './components/layout/ManagementSidebar';
import { ManagementTopNav } from './components/layout/ManagementTopNav';
import { BottomNav } from './components/layout/BottomNav';
import { ShortcutsModal } from './components/layout/ShortcutsModal';
import { HelpGuideModal } from './components/layout/HelpGuideModal';
import { CommandPaletteModal } from './components/layout/CommandPaletteModal';
import { PinLockScreenModal } from './components/layout/PinLockScreenModal';
import { useTranslation } from './lib/i18n/i18n-context';
import { ExperienceModeModal } from './features/billing/ExperienceModeModal';
import { PwaInstallModal } from './components/pwa/PwaInstallModal';

const FirstRunWizardModal = lazy(() =>
  import('./features/onboarding/FirstRunWizardModal').then((m) => ({ default: m.FirstRunWizardModal }))
);
const LayoutCustomizerModal = lazy(() =>
  import('./features/settings/LayoutCustomizerModal').then((m) => ({ default: m.LayoutCustomizerModal }))
);
const GuidedTourModal = lazy(() =>
  import('./features/onboarding/GuidedTourModal').then((m) => ({ default: m.GuidedTourModal }))
);

const OverviewView = lazy(() =>
  import('./features/overview/OverviewView').then((m) => ({ default: m.OverviewView }))
);
const BillingView = lazy(() =>
  import('./features/billing/BillingView').then((m) => ({ default: m.BillingView }))
);
const ProductsView = lazy(() =>
  import('./features/products/ProductsView').then((m) => ({ default: m.ProductsView }))
);
const CustomersView = lazy(() =>
  import('./features/customers/CustomersView').then((m) => ({ default: m.CustomersView }))
);
const InvoicesView = lazy(() =>
  import('./features/invoices/InvoicesView').then((m) => ({ default: m.InvoicesView }))
);
const ReportsView = lazy(() =>
  import('./features/reports/ReportsView').then((m) => ({ default: m.ReportsView }))
);
const SettingsView = lazy(() =>
  import('./features/settings/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const HelpView = lazy(() =>
  import('./features/help/HelpView').then((m) => ({ default: m.HelpView }))
);
const SevaView = lazy(() =>
  import('./features/temple/SevaView').then((m) => ({ default: m.SevaView }))
);
const SevaBookingView = lazy(() =>
  import('./features/temple/SevaBookingView').then((m) => ({ default: m.SevaBookingView }))
);
const DonationView = lazy(() =>
  import('./features/temple/DonationView').then((m) => ({ default: m.DonationView }))
);
const DevoteeView = lazy(() =>
  import('./features/temple/DevoteeView').then((m) => ({ default: m.DevoteeView }))
);
const PriestsDailyListView = lazy(() =>
  import('./features/temple/PriestsDailyListView').then((m) => ({ default: m.PriestsDailyListView }))
);
const TempleReportsView = lazy(() =>
  import('./features/temple/TempleReportsView').then((m) => ({ default: m.TempleReportsView }))
);
const RestaurantFloorView = lazy(() =>
  import('./features/restaurant/RestaurantFloorView').then((m) => ({ default: m.RestaurantFloorView }))
);
const SalonAppointmentsView = lazy(() =>
  import('./features/salon/SalonAppointmentsView').then((m) => ({ default: m.SalonAppointmentsView }))
);
const SuppliersView = lazy(() =>
  import('./features/suppliers/SuppliersView').then((m) => ({ default: m.SuppliersView }))
);
import { Customer, ExperienceMode, Invoice } from './types/models';
import { InvoiceDetailModal } from './features/invoices/InvoiceDetailModal';
import { db } from './lib/database/db';
import { useToast } from './context/ToastContext';

const VIEW_TO_PATH: Record<string, string> = {
  billing: '/pos',
  overview: '/overview',
  products: '/products',
  customers: '/customers',
  invoices: '/invoices',
  reports: '/reports',
  settings: '/settings',
  help: '/help',
  temple_booking: '/temple/booking',
  temple_seva: '/temple/seva',
  temple_donations: '/temple/donations',
  temple_devotees: '/temple/devotees',
  temple_priest_list: '/temple/priest-list',
  temple_reports: '/temple/reports',
  restaurant_floor: '/restaurant/floor',
  salon_appointments: '/salon/appointments',
  suppliers: '/suppliers',
};

const PATH_TO_VIEW: Record<string, string> = Object.fromEntries(
  Object.entries(VIEW_TO_PATH).map(([view, path]) => [path, view])
);

function resolveViewFromPath(pathname: string): string {
  const clean = (pathname || '/').replace(/\/+$/, '') || '/';
  if (clean === '/') return 'billing';
  return PATH_TO_VIEW[clean] || 'billing';
}

class ViewErrorBoundary extends React.Component<
  { viewKey: string; children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { viewKey: string; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected view error' };
  }

  componentDidUpdate(prevProps: { viewKey: string }) {
    if (prevProps.viewKey !== this.props.viewKey && this.state.hasError) {
      this.setState({ hasError: false, message: '' });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="max-w-md mx-auto mt-12 p-6 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50/60 dark:bg-rose-950/30 text-center space-y-3">
          <h3 className="font-bold text-sm text-rose-900 dark:text-rose-200">Unable to load this screen</h3>
          <p className="text-xs text-rose-700 dark:text-rose-300">{this.state.message}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 rounded-lg bg-brand-700 hover:bg-brand-800 text-white text-xs font-semibold"
          >
            Reload App
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export const App: React.FC = () => {
  const { settings, updateSettings, isLoading: loadingSettings } = useSettings();
  const { showToast } = useToast();
  const { locale, setLocale, supportedLocales, t: tLang } = useTranslation();
  const { isLocked } = useAuth();
  const { activePack, isModuleEnabled } = useDomain();
  const isTemple = activePack.id === 'temple-trust';
  const isRestaurant = activePack.id === 'restaurant-qsr';
  const isSalon = activePack.id === 'salon-spa';

  const [currentView, setCurrentView] = useState<string>(() =>
    resolveViewFromPath(typeof window !== 'undefined' ? window.location.pathname : '/')
  );

  const navigateTo = React.useCallback((view: string) => {
    setCurrentView(view);
    const targetPath = VIEW_TO_PATH[view] || '/pos';
    if (typeof window !== 'undefined' && window.location.pathname !== targetPath) {
      window.history.pushState({ view }, '', targetPath);
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setCurrentView(resolveViewFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  useEffect(() => {
    if (loadingSettings) return;
    const unavailable = (currentView.startsWith('temple_') && !isTemple) ||
      (currentView === 'restaurant_floor' && !isRestaurant) ||
      (currentView === 'salon_appointments' && !isSalon);
    if (!unavailable) return;
    setCurrentView('overview');
    window.history.replaceState({ view: 'overview' }, '', VIEW_TO_PATH.overview);
  }, [currentView, loadingSettings, isTemple, isRestaurant, isSalon]);

  const [isQuickBill, setIsQuickBill] = useState(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isExperienceModalOpen, setIsExperienceModalOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [activeItemCount, setActiveItemCount] = useState(0);
  const [isFirstRunWizardOpen, setIsFirstRunWizardOpen] = useState(false);
  const [isCustomizerOpen, setIsCustomizerOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isTourOpen, setIsTourOpen] = useState(false);

  const startNewBill = React.useCallback(async () => {
    try {
      const current = await db.drafts.get('current_draft');
      if ((current || activeItemCount) && !window.confirm(tLang('form.discard'))) return;
      await db.drafts.delete('current_draft');
      window.dispatchEvent(new CustomEvent('pocketbill:draft-updated'));
      navigateTo('billing');
      showToast(tLang('nav.new_bill'), 'info');
    } catch {
      showToast(tLang('common.error'), 'error');
    }
  }, [activeItemCount, navigateTo, showToast, tLang]);

  // Global keyboard shortcuts (Ctrl+K palette, Ctrl+B quick bill, Ctrl+L language, ? shortcuts)
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (isLocked || e.defaultPrevented || e.isComposing || e.repeat || document.querySelector('dialog[open]')) return;
      if (isFirstRunWizardOpen || isTourOpen || isCommandPaletteOpen || isHelpOpen || isCustomizerOpen || isExperienceModalOpen) {
        if (e.key !== 'Escape') return;
      }
      const editing = (e.target as HTMLElement)?.closest('input, textarea, select, [contenteditable=true]');
      if (!editing && !e.ctrlKey && !e.metaKey && !e.altKey && e.key === '/') {
        e.preventDefault();
        const search = document.querySelector<HTMLInputElement>('main [data-workspace-search]');
        if (search) {
          search.focus();
          search.select();
        } else setIsCommandPaletteOpen(true);
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && !editing) {
        const destinations = ['billing', 'overview', 'products', 'customers', 'invoices', 'reports', 'suppliers', 'settings'] as const;
        const destination = destinations[Number(e.key) - 1];
        if (!destination) return;
        if (['products', 'customers', 'invoices', 'reports'].includes(destination) &&
          !isModuleEnabled(destination as Parameters<typeof isModuleEnabled>[0])) return;
        e.preventDefault();
        navigateTo(destination);
        return;
      }
      // F1: Jump to POS Billing Terminal
      if (e.key === 'F1') {
        e.preventDefault();
        navigateTo('billing');
        return;
      }

      // Ctrl+N / Cmd+N: Start New Bill
      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'n' || e.code === 'KeyN')) {
        e.preventDefault();
        void startNewBill();
        return;
      }

      // Ctrl+K / Cmd+K: Command Palette
      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'k' || e.code === 'KeyK')) {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
        return;
      }

      // Ctrl+B: Toggle Quick Bill
      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'b' || e.code === 'KeyB')) {
        e.preventDefault();
        setIsQuickBill((prev) => !prev);
        showToast(tLang(!isQuickBill ? 'notice.quick_billing_enabled' : 'notice.quick_billing_disabled'), 'info');
        return;
      }

      // Ctrl+L: Cycle Languages (en -> hi -> kn)
      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'l' || e.code === 'KeyL')) {
        e.preventDefault();
        const next = supportedLocales[(supportedLocales.findIndex((entry) => entry.code === locale) + 1) % supportedLocales.length];
        setLocale(next.code);
        showToast(next.name, 'info');
        return;
      }

      // Question mark (?) opens shortcuts modal when not inside an input
      if (e.key === '?' && !editing) {
        e.preventDefault();
        setIsShortcutsOpen(true);
        return;
      }

      // Escape: close top-level global drawers/modals
      if (e.key === 'Escape') {
        if (isCommandPaletteOpen) setIsCommandPaletteOpen(false);
        else if (isShortcutsOpen) setIsShortcutsOpen(false);
        else if (isHelpOpen) setIsHelpOpen(false);
        else if (isExperienceModalOpen) setIsExperienceModalOpen(false);
        else if (isCustomizerOpen) setIsCustomizerOpen(false);
        else if (isTourOpen) setIsTourOpen(false);
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [isLocked, startNewBill, isModuleEnabled, isFirstRunWizardOpen, navigateTo, supportedLocales, isQuickBill, locale, setLocale, showToast, isCommandPaletteOpen, isShortcutsOpen, isHelpOpen, isExperienceModalOpen, isCustomizerOpen, isTourOpen]);

  // Request persistent storage gracefully on startup to protect IndexedDB data
  useEffect(() => {
    if (navigator.storage && navigator.storage.persisted && navigator.storage.persist) {
      navigator.storage.persisted().then((persisted) => {
        if (!persisted) {
          navigator.storage.persist().catch((err) => {
            console.warn('Storage persist request declined or unsupported:', err);
          });
        }
      }).catch(() => {});
    }
  }, []);

  // Auto-open first-run wizard ONLY on clean/empty databases
  useEffect(() => {
    if (loadingSettings) return;
    let cancelled = false;
    async function checkFirstRun() {
      if (settings.onboardingCompleted) return;

      const [pCount, iCount, cCount] = await Promise.all([
        db.products.count(),
        db.invoices.count(),
        db.customers.count(),
      ]);

      // If database already contains any products, invoices, or customers, do not auto-open
      if (pCount > 0 || iCount > 0 || cCount > 0) {
        return;
      }

      if (!cancelled) setIsFirstRunWizardOpen(true);
    }

    checkFirstRun();
    return () => { cancelled = true; };
  }, [loadingSettings, settings.onboardingCompleted]);

  // Cross-module states
  const [selectedInvoiceForModal, setSelectedInvoiceForModal] = useState<Invoice | null>(null);

  const handleDuplicateInvoice = async (invoice: Invoice) => {
    await db.drafts.put({
      id: 'current_draft',
      savedAt: new Date().toISOString(),
      data: {
        billItems: invoice.items.map((it) => ({
          id: `item-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
          productId: it.productId,
          name: it.name,
          sku: it.sku,
          hsnSac: it.hsnSac,
          unit: it.unit,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          pricingType: it.pricingType,
          discountType: it.discountType,
          discountValue: it.discountValue,
          gstRate: it.gstRate,
        })),
        selectedCustomer: invoice.customerId
          ? await db.customers.get(invoice.customerId)
          : null,
      },
    });
    navigateTo('billing');
    window.dispatchEvent(new CustomEvent('pocketbill:draft-updated'));
    showToast(`${tLang('notice.invoice_copied_to_current_bill')}: ${invoice.invoiceNumber}`, 'success');
  };

  const handleBillCustomer = async (customer: Customer) => {
    try {
      const existing = await db.drafts.get('current_draft');
      await db.drafts.put({
        id: 'current_draft',
        savedAt: new Date().toISOString(),
        data: {
          ...(existing?.data || { billItems: [] }),
          selectedCustomer: customer,
        },
      });
      window.dispatchEvent(new CustomEvent('pocketbill:draft-updated'));
    } catch (err) {
      console.error('Failed to attach customer to draft:', err);
    }
    navigateTo('billing');
    showToast(`${tLang('notice.customer')}: ${customer.name}`, 'info');
  };

  const isPosWorkspace = currentView === 'billing';

  return (
    <div
      className={`h-[100dvh] w-full bg-surface text-content overflow-hidden ${
        settings.ui?.textSize === 'large' ? 'text-[15px]' : ''
      }`}
    >
      {/* 1. DEDICATED POS TERMINAL WORKSPACE */}
      {isPosWorkspace ? (
        <div className="flex flex-col h-full w-full overflow-hidden">
          {/* POS Terminal Top Utility Strip */}
          <PosTopUtilityBar
            onSearch={() => setIsCommandPaletteOpen(true)}
            onSelectView={navigateTo}
            activeItemCount={activeItemCount}
            isQuickBill={isQuickBill}
            onToggleQuickBill={() => setIsQuickBill(!isQuickBill)}
            onOpenShortcuts={() => setIsShortcutsOpen(true)}
            onOpenHelp={() => setIsHelpOpen(true)}
            onOpenExperienceModal={() => setIsExperienceModalOpen(true)}
          />

          {/* Full-Screen Billing Terminal Body */}
          <main className="flex-1 min-h-0 overflow-hidden relative">
            <Suspense
              fallback={
                <div className="h-full w-full flex items-center justify-center bg-surface text-content-muted">
                  <div className="animate-spin rounded-full h-8 w-8 border-2 border-emerald-600 border-t-transparent" />
                </div>
              }
            >
              <BillingView
                isQuickBill={isQuickBill}
                onToggleQuickBill={() => setIsQuickBill(!isQuickBill)}
                onItemCountChange={setActiveItemCount}
              />
            </Suspense>
          </main>

          {/* Mobile Bottom Navigation for phone screens */}
          <BottomNav
            currentView={currentView}
            onSelectView={navigateTo}
            activeItemCount={activeItemCount}
            onOpenHelp={() => setIsHelpOpen(true)}
          />
        </div>
      ) : (
        /* 2. DEDICATED MANAGEMENT WORKSPACE */
        <div className="flex h-full w-full overflow-hidden">
          {/* Collapsible Management Sidebar Rail */}
          <ManagementSidebar
            onSearch={() => setIsCommandPaletteOpen(true)}
            currentView={currentView}
            onSelectView={navigateTo}
            activeItemCount={activeItemCount}
            isCollapsed={isSidebarCollapsed}
            onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
            onOpenHelp={() => setIsHelpOpen(true)}
          />

          {/* Management Content Area */}
          <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
            <ManagementTopNav
              onSearch={() => setIsCommandPaletteOpen(true)}
              currentView={currentView}
              onGoToBilling={() => navigateTo('billing')}
              activeItemCount={activeItemCount}
              onOpenShortcuts={() => setIsShortcutsOpen(true)}
              onOpenHelp={() => setIsHelpOpen(true)}
            />

            <main key={currentView} data-view={currentView} className="management-content flex-1 min-h-0 overflow-y-auto p-3 sm:p-5 lg:p-6 pb-20 sm:pb-6">
              <ViewErrorBoundary viewKey={currentView}>
              <Suspense
                fallback={
                  <div className="h-64 w-full flex items-center justify-center text-content-muted">
                    <div className="animate-spin rounded-full h-8 w-8 border-2 border-emerald-600 border-t-transparent" />
                  </div>
                }
              >
                {currentView === 'overview' && (
                  <OverviewView
                    onGoToBilling={() => navigateTo('billing')}
                    onViewInvoice={(inv) => setSelectedInvoiceForModal(inv)}
                    onSelectView={navigateTo}
                  />
                )}

                {currentView === 'products' && <ProductsView />}

                {currentView === 'customers' && (
                  <CustomersView onSelectForBilling={handleBillCustomer} />
                )}

                {currentView === 'invoices' && (
                  <InvoicesView onDuplicateInvoice={handleDuplicateInvoice} />
                )}

                {currentView === 'reports' && <ReportsView />}

                {currentView === 'settings' && <SettingsView />}

                {currentView === 'help' && <HelpView />}

                {/* Temple Pack Screens — lazy-loaded, only when temple pack active */}
                {isTemple && currentView === 'temple_seva' && <SevaView />}
                {isTemple && currentView === 'temple_booking' && <SevaBookingView />}
                {isTemple && currentView === 'temple_donations' && <DonationView />}
                {isTemple && currentView === 'temple_devotees' && <DevoteeView />}
                {isTemple && (currentView === 'temple_priests_list' || currentView === 'temple_priest_list') && <PriestsDailyListView />}
                {isTemple && currentView === 'temple_reports' && <TempleReportsView />}
                {isRestaurant && currentView === 'restaurant_floor' && <RestaurantFloorView onNavigate={navigateTo} />}
                {isSalon && currentView === 'salon_appointments' && <SalonAppointmentsView onNavigate={navigateTo} />}
                {currentView === 'suppliers' && <SuppliersView />}
              </Suspense>
              </ViewErrorBoundary>
            </main>

            {/* Mobile Bottom Navigation */}
            <BottomNav
              currentView={currentView}
              onSelectView={navigateTo}
              activeItemCount={activeItemCount}
              onOpenHelp={() => setIsHelpOpen(true)}
            />
          </div>
        </div>
      )}

      {/* Global Shortcuts Modal */}
      <ShortcutsModal
        isOpen={isShortcutsOpen}
        onClose={() => setIsShortcutsOpen(false)}
      />

      {/* Shopkeeper Help & User Guide Modal */}
      <HelpGuideModal
        isOpen={isHelpOpen}
        onClose={() => setIsHelpOpen(false)}
      />

      {/* Billing Experience Mode Selector Modal */}
      <ExperienceModeModal
        isOpen={isExperienceModalOpen}
        onClose={() => setIsExperienceModalOpen(false)}
        currentMode={settings.billing.experienceMode || 'standard'}
        onSelectMode={(mode: ExperienceMode) => {
          updateSettings({
            billing: {
              ...settings.billing,
              experienceMode: mode,
            },
          });
          setIsExperienceModalOpen(false);
          showToast(`${tLang('notice.billing_mode')}: ${mode.toUpperCase()}`, 'info');
        }}
      />

      {/* PWA First-Visit Offer Banner & Persistent Install Modal */}

      <PwaInstallModal />

      {/* Lazy-loaded First-Run Wizard */}
      {isFirstRunWizardOpen && (
        <Suspense fallback={null}>
          <FirstRunWizardModal
            isOpen={isFirstRunWizardOpen}
            onClose={() => setIsFirstRunWizardOpen(false)}
            onFinish={() => setIsFirstRunWizardOpen(false)}
          />
        </Suspense>
      )}

      {/* Lazy-loaded Layout Customizer */}
      {isCustomizerOpen && (
        <Suspense fallback={null}>
          <LayoutCustomizerModal
            isOpen={isCustomizerOpen}
            onClose={() => setIsCustomizerOpen(false)}
          />
        </Suspense>
      )}

      {/* Global Invoice Preview Modal */}
      {selectedInvoiceForModal && (
        <InvoiceDetailModal
          isOpen={!!selectedInvoiceForModal}
          onClose={() => setSelectedInvoiceForModal(null)}
          invoice={selectedInvoiceForModal}
          business={settings.business}
          invoiceSettings={settings.invoice}
          onDuplicate={handleDuplicateInvoice}
          onCancelInvoice={async () => {
            setSelectedInvoiceForModal(null);
          }}
        />
      )}
      {/* Global Command Palette (Ctrl+K) */}
      <CommandPaletteModal
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        onSelectView={(v) => navigateTo(v)}
        onToggleQuickBill={() => setIsQuickBill((prev) => !prev)}
        onNewBill={startNewBill}
        onAddProductToBill={(product) => {
          try {
            sessionStorage.setItem(scoped('pb_pending_product'), JSON.stringify(product));
          } catch {}
          window.dispatchEvent(new CustomEvent('pocketbill:add-product', { detail: product }));
          navigateTo('billing');
        }}
        onOpenShortcuts={() => setIsShortcutsOpen(true)}
        onOpenHelp={() => setIsHelpOpen(true)}
        onOpenTour={() => setIsTourOpen(true)}
      />

      {/* Guided Tour for First-Time Users */}
      {isTourOpen && (
        <Suspense fallback={null}>
          <GuidedTourModal
            isOpen={isTourOpen}
            onClose={() => setIsTourOpen(false)}
            onNavigate={(v) => navigateTo(v)}
          />
        </Suspense>
      )}

      {/* POS Security PIN Lock Screen */}
      <PinLockScreenModal />
    </div>
  );
};
