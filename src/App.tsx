import React, { useState } from 'react';
import { useSettings } from './context/SettingsContext';
import { TopNav } from './components/layout/TopNav';
import { Sidebar } from './components/layout/Sidebar';
import { BottomNav } from './components/layout/BottomNav';
import { ShortcutsModal } from './components/layout/ShortcutsModal';
import { HelpGuideModal } from './components/layout/HelpGuideModal';

import { OverviewView } from './features/overview/OverviewView';
import { BillingView } from './features/billing/BillingView';
import { ProductsView } from './features/products/ProductsView';
import { CustomersView } from './features/customers/CustomersView';
import { InvoicesView } from './features/invoices/InvoicesView';
import { ReportsView } from './features/reports/ReportsView';
import { SettingsView } from './features/settings/SettingsView';
import { HelpView } from './features/help/HelpView';
import { Customer, Invoice } from './types/models';
import { InvoiceDetailModal } from './features/invoices/InvoiceDetailModal';
import { db } from './lib/database/db';
import { useToast } from './context/ToastContext';

export const App: React.FC = () => {
  const { settings } = useSettings();
  const { showToast } = useToast();

  const [currentView, setCurrentView] = useState<string>('billing');
  const [isQuickBill, setIsQuickBill] = useState(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [activeItemCount, setActiveItemCount] = useState(0);

  // Cross-module states
  const [selectedInvoiceForModal, setSelectedInvoiceForModal] = useState<Invoice | null>(null);

  const handleDuplicateInvoice = async (invoice: Invoice) => {
    // Put draft with invoice items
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
    window.location.reload(); // reload draft
  };

  const handleBillCustomer = (customer: Customer) => {
    // Navigate to billing with customer
    setCurrentView('billing');
    showToast(`Billing customer: ${customer.name}`, 'info');
  };

  return (
    <div
      className={`flex h-screen w-full bg-[#FAF8F5] dark:bg-[#121614] text-neutral-800 dark:text-neutral-100 overflow-hidden ${
        settings.ui?.textSize === 'large' ? 'text-[15px]' : ''
      }`}
    >
      {/* Desktop & Tablet Sidebar */}
      <Sidebar
        currentView={currentView}
        onSelectView={setCurrentView}
        activeItemCount={activeItemCount}
        isQuickBill={isQuickBill}
        onToggleQuickBill={() => setIsQuickBill(!isQuickBill)}
        onOpenHelp={() => setIsHelpOpen(true)}
      />

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <TopNav
          currentView={currentView}
          onOpenShortcuts={() => setIsShortcutsOpen(true)}
          onOpenHelp={() => setIsHelpOpen(true)}
          isQuickBill={isQuickBill}
          onToggleQuickBill={() => setIsQuickBill(!isQuickBill)}
        />

        <main className="flex-1 overflow-y-auto p-3 sm:p-5 lg:p-6 pb-20 sm:pb-6">
          {currentView === 'billing' && (
            <BillingView
              isQuickBill={isQuickBill}
              onToggleQuickBill={() => setIsQuickBill(!isQuickBill)}
              onItemCountChange={setActiveItemCount}
            />
          )}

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

      {/* Shortcuts Modal */}
      <ShortcutsModal
        isOpen={isShortcutsOpen}
        onClose={() => setIsShortcutsOpen(false)}
      />

      {/* Shopkeeper Help & User Guide Modal */}
      <HelpGuideModal
        isOpen={isHelpOpen}
        onClose={() => setIsHelpOpen(false)}
      />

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

