import React, { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/database/db';
import { Customer } from '@/types/models';
import { formatCurrency, toPaise, formatPaiseToRupeeString } from '@/lib/calculations/money';
import { CustomerModal } from './CustomerModal';
import { KhataModal } from './KhataModal';
import { DataTable, ColumnDef } from '@/components/ui/DataTable';
import { Button } from '@/components/ui/Button';
import { Badge, Pill } from '@/components/ui/Badge';
import { useToast } from '@/context/ToastContext';
import { useDomain } from '@/context/DomainContext';
import { useTranslation } from '@/lib/i18n/i18n-context';
import {
  Plus,
  Users,
  Edit2,
  Trash2,
  Phone,
  Mail,
  MapPin,
  BookOpen,
  ShoppingCart,
  AlertCircle,
  LayoutGrid,
  List,
  CheckCircle,
} from 'lucide-react';

interface CustomersViewProps {
  onSelectForBilling?: (customer: Customer) => void;
}

export const CustomersView: React.FC<CustomersViewProps> = ({ onSelectForBilling }) => {
  const { showToast } = useToast();
  const { t } = useDomain();
  const { t: tLang } = useTranslation();
  const [balanceFilter, setBalanceFilter] = useState<'all' | 'has_balance' | 'zero_balance'>('all');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [selectedCustomerIds, setSelectedCustomerIds] = useState<Set<string | number>>(new Set());

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [selectedKhataCustomer, setSelectedKhataCustomer] = useState<Customer | null>(null);

  const customers = useLiveQuery(() => db.customers.toArray(), []) || [];

  // Filtered dataset
  const filteredCustomers = useMemo(() => {
    return customers.filter((c) => {
      const balancePaise = c.outstandingBalancePaise !== undefined ? c.outstandingBalancePaise : toPaise(c.outstandingBalance || 0);
      if (balanceFilter === 'has_balance') return balancePaise > 0;
      if (balanceFilter === 'zero_balance') return balancePaise <= 0;
      return true;
    });
  }, [customers, balanceFilter]);

  const handleSaveCustomer = async (data: Partial<Customer>) => {
    try {
      const now = new Date().toISOString();
      if (editingCustomer?.id) {
        await db.customers.update(editingCustomer.id, {
          ...data,
          updatedAt: now,
        });
        showToast(`Updated customer "${data.name}"`, 'success');
      } else {
        await db.customers.add({
          ...data,
          totalPurchases: 0,
          outstandingBalance: 0,
          createdAt: now,
          updatedAt: now,
        } as Customer);
        showToast(`Added customer "${data.name}"`, 'success');
      }
    } catch (e: any) {
      showToast('Error saving customer: ' + e.message, 'error');
    }
  };

  const handleDeleteCustomer = async (customer: Customer) => {
    if (!customer.id) return;
    if (window.confirm(`Delete customer "${customer.name}"?`)) {
      await db.customers.delete(customer.id);
      showToast(`Deleted "${customer.name}"`, 'info');
    }
  };

  const handleBulkDelete = async (selected: Customer[]) => {
    if (selected.length === 0) return;
    if (
      window.confirm(
        `Are you sure you want to delete ${selected.length} customers? Outstanding ledger history may be affected.`
      )
    ) {
      const ids = selected.map((c) => c.id!).filter(Boolean);
      await db.customers.bulkDelete(ids);
      setSelectedCustomerIds(new Set());
      showToast(`Deleted ${selected.length} customers`, 'info');
    }
  };

  // Columns definition for DataTable
  const columns: ColumnDef<Customer>[] = [
    {
      key: 'name',
      header: `${t('customer', tLang('customer.name'))}`,
      sortable: true,
      accessor: (c) => c.name,
      render: (c) => (
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-neutral-900 dark:text-neutral-100">
              {c.name}
            </span>
            {c.gstin && (
              <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold border border-emerald-200 dark:border-emerald-800">
                GST B2B
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-2.5 text-[11px] text-neutral-500">
            {c.phone && (
              <span className="flex items-center gap-1">
                <Phone className="w-3 h-3 text-neutral-400" />
                {c.phone}
              </span>
            )}
            {c.email && (
              <span className="flex items-center gap-1">
                <Mail className="w-3 h-3 text-neutral-400" />
                {c.email}
              </span>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'gstin',
      header: tLang('customer.gstin'),
      sortable: true,
      accessor: (c) => c.gstin || '',
      render: (c) => (
        <span className="text-xs text-neutral-600 dark:text-neutral-400">
          {c.gstin ? c.gstin : <span className="text-neutral-300 dark:text-neutral-600">—</span>}
        </span>
      ),
    },
    {
      key: 'city',
      header: tLang('customer.address'),
      sortable: true,
      accessor: (c) => `${c.city || ''} ${c.state || ''}`,
      render: (c) => (
        <div className="text-xs text-neutral-600 dark:text-neutral-400 flex items-center gap-1">
          {c.city || c.state ? (
            <>
              <MapPin className="w-3 h-3 text-neutral-400 shrink-0" />
              <span>
                {[c.city, c.state].filter(Boolean).join(', ')}
              </span>
            </>
          ) : (
            <span className="text-neutral-300 dark:text-neutral-600">—</span>
          )}
        </div>
      ),
    },
    {
      key: 'outstandingBalance',
      header: tLang('customers.due_balance'),
      sortable: true,
      align: 'right',
      accessor: (c) => (c.outstandingBalancePaise !== undefined ? c.outstandingBalancePaise : toPaise(c.outstandingBalance || 0)),
      render: (c) => {
        const balPaise = c.outstandingBalancePaise !== undefined
          ? c.outstandingBalancePaise
          : toPaise(c.outstandingBalance || 0);
        if (balPaise > 0) {
          return (
            <div className="text-right">
              <Pill variant="danger" size="sm" tabular className="gap-1 font-bold">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>₹{formatPaiseToRupeeString(balPaise)}</span>
              </Pill>
            </div>
          );
        }
        return (
          <div className="text-right">
            <Pill variant="success" size="sm" className="gap-1 font-semibold">
              <CheckCircle className="w-3.5 h-3.5" />
              <span>{tLang('customers.cleared')}</span>
            </Pill>
          </div>
        );
      },
    },
    {
      key: 'totalPurchases',
      header: tLang('customers.total_purchases'),
      sortable: true,
      align: 'right',
      accessor: (c) => (c.totalPurchasesPaise !== undefined ? c.totalPurchasesPaise : toPaise(c.totalPurchases || 0)),
      render: (c) => {
        const purchasesPaise = c.totalPurchasesPaise !== undefined
          ? c.totalPurchasesPaise
          : toPaise(c.totalPurchases || 0);
        return (
          <span className="font-semibold text-xs text-neutral-800 dark:text-neutral-200 tabular-nums">
            ₹{formatPaiseToRupeeString(purchasesPaise)}
          </span>
        );
      },
    },
    {
      key: 'actions',
      header: tLang('common.actions'),
      align: 'right',
      width: '180px',
      render: (c) => (
        <div className="flex items-center justify-end gap-1.5">
          {onSelectForBilling && (
            <Button
              size="xs"
              variant="outline"
              onClick={() => onSelectForBilling(c)}
              className="h-7 px-2 text-xs gap-1 font-semibold"
              title="Start new bill for this customer"
            >
              <ShoppingCart className="w-3 h-3" />
              <span>{t('bill', 'Bill')}</span>
            </Button>
          )}

          <Button
            size="xs"
            variant="outline"
            onClick={() => setSelectedKhataCustomer(c)}
            className="h-7 px-2 text-xs gap-1"
            title="Open Khata Ledger and record repayments"
          >
            <BookOpen className="w-3 h-3 text-amber-600" />
            <span>{tLang('customers.khata_ledger')}</span>
          </Button>

          <button
            type="button"
            onClick={() => {
              setEditingCustomer(c);
              setIsModalOpen(true);
            }}
            className="p-1.5 rounded-md text-neutral-500 hover:text-brand-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
            title={tLang('btn.edit')}
          >
            <Edit2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => handleDeleteCustomer(c)}
            className="p-1.5 rounded-md text-neutral-400 hover:text-rose-600 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
            title={tLang('btn.delete')}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4 max-w-7xl mx-auto pb-16">
      {/* Top Filter & View Toggle Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 bg-white dark:bg-neutral-900 p-2.5 sm:p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 shadow-xs">
        {/* Balance Status Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-xs no-scrollbar">
          <button
            type="button"
            onClick={() => setBalanceFilter('all')}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors shrink-0 whitespace-nowrap ${
              balanceFilter === 'all'
                ? 'bg-[#162d24] text-white font-semibold shadow-xs'
                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200 dark:hover:bg-neutral-700'
            }`}
          >
            {tLang('customers.all_balances')} ({customers.length})
          </button>

          <button
            type="button"
            onClick={() => setBalanceFilter('has_balance')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors shrink-0 whitespace-nowrap ${
              balanceFilter === 'has_balance'
                ? 'bg-rose-700 text-white font-semibold shadow-xs'
                : 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 hover:bg-rose-100'
            }`}
          >
            <AlertCircle className="w-3.5 h-3.5" />
            <span>
              {tLang('customers.in_credit')} ({customers.filter((c) => (c.outstandingBalancePaise !== undefined ? c.outstandingBalancePaise : toPaise(c.outstandingBalance || 0)) > 0).length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setBalanceFilter('zero_balance')}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors shrink-0 whitespace-nowrap ${
              balanceFilter === 'zero_balance'
                ? 'bg-emerald-700 text-white font-semibold shadow-xs'
                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200'
            }`}
          >
            {tLang('customers.cleared')}
          </button>
        </div>

        {/* View Mode Toggle: Table vs Cards */}
        <div className="flex items-center gap-2 justify-end">
          <div className="flex items-center border border-neutral-300 dark:border-neutral-700 rounded-lg p-0.5 bg-neutral-100 dark:bg-neutral-800 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`p-1.5 rounded-md ${
                viewMode === 'table'
                  ? 'bg-white dark:bg-neutral-900 text-brand-700 dark:text-brand-300 shadow-xs'
                  : 'text-neutral-500 hover:text-neutral-800'
              }`}
              title={tLang('customers.table_view')}
            >
              <List className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`p-1.5 rounded-md ${
                viewMode === 'cards'
                  ? 'bg-white dark:bg-neutral-900 text-brand-700 dark:text-brand-300 shadow-xs'
                  : 'text-neutral-500 hover:text-neutral-800'
              }`}
              title={tLang('customers.card_view')}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* VIEW RENDER: TABLE OR CARDS */}
      {viewMode === 'table' ? (
        <DataTable<Customer>
          data={filteredCustomers}
          columns={columns}
          keyExtractor={(c) => c.id!}
          searchPlaceholder={tLang('customers.search_placeholder')}
          searchableFields={['name', 'phone', 'gstin', 'city', 'email']}
          initialSortKey="name"
          initialSortDirection="asc"
          selectable
          selectedIds={selectedCustomerIds}
          onSelectionChange={setSelectedCustomerIds}
          exportFileName="customers_directory"
          bulkActions={[
            {
              label: tLang('products.delete_selected'),
              variant: 'danger',
              onClick: handleBulkDelete,
            },
          ]}
          primaryAction={
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setEditingCustomer(null);
                setIsModalOpen(true);
              }}
              className="h-9 gap-1.5 text-xs font-semibold"
            >
              <Plus className="w-4 h-4" />
              <span>{tLang('customers.add_customer')}</span>
            </Button>
          }
          emptyState={{
            icon: Users,
            title: tLang('customers.empty_title'),
            description: tLang('customers.empty_desc'),
            action: (
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  setEditingCustomer(null);
                  setIsModalOpen(true);
                }}
              >
                <Plus className="w-4 h-4 mr-1.5" />
                <span>{tLang('customers.add_first')}</span>
              </Button>
            ),
          }}
        />
      ) : (
        /* CARDS GRID VIEW */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredCustomers.length === 0 ? (
            <div className="col-span-full p-12 text-center bg-white dark:bg-neutral-900 rounded-xl border border-neutral-200 dark:border-neutral-800">
              <Users className="w-10 h-10 text-neutral-300 dark:text-neutral-700 mx-auto mb-2" />
              <p className="font-semibold text-xs text-neutral-700 dark:text-neutral-300">
                No customers found matching filter
              </p>
            </div>
          ) : (
            filteredCustomers.map((c) => (
              <div
                key={c.id}
                className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 shadow-xs space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between">
                    <div>
                      <h4 className="font-bold text-sm text-neutral-900 dark:text-neutral-100">
                        {c.name}
                      </h4>
                      {c.gstin && (
                        <span className="inline-block mt-0.5 px-2 py-0.5 rounded text-[10px] font-bold bg-[#162d24] text-white">
                          GST: {c.gstin}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCustomer(c);
                          setIsModalOpen(true);
                        }}
                        className="p-1 text-neutral-400 hover:text-brand-700"
                        title="Edit"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomer(c)}
                        className="p-1 text-neutral-400 hover:text-rose-600"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1 text-xs text-neutral-500">
                    {c.phone && (
                      <div className="flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-neutral-400" />
                        <span>{c.phone}</span>
                      </div>
                    )}
                    {c.city && (
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-neutral-400" />
                        <span>
                          {[c.city, c.state].filter(Boolean).join(', ')}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-neutral-400 block font-medium">
                      Outstanding
                    </span>
                    <span
                      className={`font-bold text-sm tabular-nums ${
                        (c.outstandingBalancePaise !== undefined ? c.outstandingBalancePaise : toPaise(c.outstandingBalance || 0)) > 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-neutral-700 dark:text-neutral-300'
                      }`}
                    >
                      ₹{formatPaiseToRupeeString(c.outstandingBalancePaise !== undefined ? c.outstandingBalancePaise : toPaise(c.outstandingBalance || 0))}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() => setSelectedKhataCustomer(c)}
                      className="h-7 text-xs gap-1"
                    >
                      <BookOpen className="w-3 h-3 text-amber-600" />
                      <span>Khata</span>
                    </Button>
                    {onSelectForBilling && (
                      <Button
                        size="xs"
                        variant="primary"
                        onClick={() => onSelectForBilling(c)}
                        className="h-7 text-xs font-semibold"
                      >
                        Bill
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Modals */}
      <CustomerModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSave={handleSaveCustomer}
        customerToEdit={editingCustomer}
      />

      {selectedKhataCustomer && (
        <KhataModal
          isOpen={!!selectedKhataCustomer}
          onClose={() => setSelectedKhataCustomer(null)}
          customer={selectedKhataCustomer}
          onCustomerUpdated={() => {}}
        />
      )}
    </div>
  );
};
