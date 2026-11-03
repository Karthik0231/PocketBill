import React, { useState } from 'react';
import { useSettings } from './context/SettingsContext';
import { PosTopUtilityBar } from './components/layout/PosTopUtilityBar';
import { ManagementSidebar } from './components/layout/ManagementSidebar';
import { ManagementTopNav } from './components/layout/ManagementTopNav';
import { BottomNav } from './components/layout/BottomNav';
import { ShortcutsModal } from './components/layout/ShortcutsModal';
import { HelpGuideModal } from './components/layout/HelpGuideModal';
import { ExperienceModeModal } from './features/billing/ExperienceModeModal';
import { PwaInstallBanner } from './components/pwa/PwaInstallBanner';
import { PwaInstallModal } from './components/pwa/PwaInstallModal';

import { OverviewView } from './features/overview/OverviewView';
import { BillingView } from './features/billing/BillingView';
import { ProductsView } from './features/products/ProductsView';
import { CustomersView } from './features/customers/CustomersView';
import { InvoicesView } from './features/invoices/InvoicesView';
import { ReportsView } from './features/reports/ReportsView';
import { SettingsView } from './features/settings/SettingsView';
import { HelpView } from './features/help/HelpView';
import { Customer, ExperienceMode, Invoice } from './types/models';
import { InvoiceDetailModal } from './features/invoices/InvoiceDetailModal';
import { db } from './lib/database/db';
import { useToast } from './context/ToastContext';

export const App: React.FC = () => {
  const { settings, updateSettings } = useSettings();
  const { showToast } = useToast();

  const [currentView, setCurrentView] = useState<string>('billing');
  const [isQuickBill, setIsQuickBill] = useState(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isExperienceModalOpen, setIsExperienceModalOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [activeItemCount, setActiveItemCount] = useState(0);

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
    setCurrentView('billing');
    window.location.reload();
  };

  const handleBillCustomer = (customer: Customer) => {
    setCurrentView('billing');
    showToast(`Billing customer: ${customer.name}`, 'info');
  };

  const isPosWorkspace = currentView === 'billing';

  return (
    <div
      className={`h-screen w-full bg-[#FAF8F5] dark:bg-[#121614] text-neutral-800 dark:text-neutral-100 overflow-hidden ${
        settings.ui?.textSize === 'large' ? 'text-[15px]' : ''
      }`}
    >
      {/* 1. DEDICATED POS TERMINAL WORKSPACE */}
      {isPosWorkspace ? (
        <div className="flex flex-col h-full w-full overflow-hidden">
          {/* POS Terminal Top Utility Strip */}
          <PosTopUtilityBar
            onSelectView={setCurrentView}
            activeItemCount={activeItemCount}
            isQuickBill={isQuickBill}
            onToggleQuickBill={() => setIsQuickBill(!isQuickBill)}
            onOpenShortcuts={() => setIsShortcutsOpen(true)}
            onOpenHelp={() => setIsHelpOpen(true)}
            onOpenExperienceModal={() => setIsExperienceModalOpen(true)}
          />

          {/* Full-Screen Billing Terminal Body */}
          <main className="flex-1 min-h-0 overflow-hidden relative">
            <BillingView
              isQuickBill={isQuickBill}
              onToggleQuickBill={() => setIsQuickBill(!isQuickBill)}
              onItemCountChange={setActiveItemCount}
            />
          </main>

          {/* Mobile Bottom Navigation for phone screens */}
          <BottomNav
            currentView={currentView}
            onSelectView={setCurrentView}
            activeItemCount={activeItemCount}
            onOpenHelp={() => setIsHelpOpen(true)}
          />
        </div>
      ) : (
        /* 2. DEDICATED MANAGEMENT WORKSPACE */
        <div className="flex h-full w-full overflow-hidden">
          {/* Collapsible Management Sidebar Rail */}
          <ManagementSidebar
            currentView={currentView}
            onSelectView={setCurrentView}
            activeItemCount={activeItemCount}
            isCollapsed={isSidebarCollapsed}
            onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
            onOpenHelp={() => setIsHelpOpen(true)}
          />

          {/* Management Content Area */}
          <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
            <ManagementTopNav
              currentView={currentView}
              onGoToBilling={() => setCurrentView('billing')}
              activeItemCount={activeItemCount}
              onOpenShortcuts={() => setIsShortcutsOpen(true)}
              onOpenHelp={() => setIsHelpOpen(true)}
            />

            <main className="flex-1 overflow-y-auto p-3 sm:p-5 lg:p-6 pb-20 sm:pb-6">
              {currentView === 'overview' && (
                <OverviewView
                  onGoToBilling={() => setCurrentView('billing')}
                  onViewInvoice={(inv) => setSelectedInvoiceForModal(inv)}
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
            </main>

            {/* Mobile Bottom Navigation */}
            <BottomNav
              currentView={currentView}
              onSelectView={setCurrentView}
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
          showToast(`Switched to ${mode.toUpperCase()} billing mode`, 'info');
        }}
      />

      {/* PWA First-Visit Offer Banner & Persistent Install Modal */}
      <PwaInstallBanner />
      <PwaInstallModal />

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
    </div>
  );
};
