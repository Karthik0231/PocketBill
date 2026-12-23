import { deleteUnusedCustomers } from '@/lib/calculations/customer-ledger';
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
        const { name, phone, email, address, city, state, gstin, notes, creditLimitPaise, domainFields } = data;
        if (!name || !await db.customers.update(editingCustomer.id, {
          name, phone, email, address, city, state, gstin, notes, creditLimitPaise, domainFields,
          updatedAt: now,
        })) throw new Error();
        showToast(`${tLang('notice.customer_updated')}: ${data.name}`, 'success');
      } else {
        await db.customers.add({
          ...data,
          totalPurchases: 0,
          outstandingBalance: 0,
          createdAt: now,
          updatedAt: now,
        } as Customer);
        showToast(`${tLang('notice.customer_added')}: ${data.name}`, 'success');
      }
    } catch (e: any) {
      showToast(tLang('common.error'), 'error');
      return false;
    }
  };

  const handleBulkDelete = async (selected: Customer[]) => {
    if (!selected.length || !window.confirm(tLang('btn.delete') + ' · ' +
      (selected.length === 1 ? selected[0].name : selected.length) + '?')) return;
    try {
      if (!await deleteUnusedCustomers(selected.map(c => c.id!))) {
        showToast(tLang('ledger.protected'), 'error');
        return;
      }
      setSelectedCustomerIds(new Set());
      showToast(tLang('notice.customers_deleted') + ' · ' + selected.length, 'info');
    } catch {
      showToast(tLang('common.error'), 'error');
    }
  };

  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const cards = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (viewMode !== 'cards' || !q) return filteredCustomers;
    return filteredCustomers.filter(c => [c.name, c.phone, c.email, c.city, c.gstin]
      .some(value => value?.toLowerCase().includes(q)));
  }, [filteredCustomers, query, viewMode]);
  const pageSize = 24;
  const lastPage = Math.max(0, Math.ceil(cards.length / pageSize) - 1);
  const currentPage = Math.min(page, lastPage);

  const columns: ColumnDef<Customer>[] = [
    {
      key: 'name',
      header: `${t('customer', tLang('customer.name'))}`,
      sortable: true,
      accessor: (c) => c.name,
      render: (c) => (
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-content">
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
        <span className="text-xs text-content-muted">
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
        <div className="text-xs text-content-muted flex items-center gap-1">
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
          <span className="font-semibold text-xs text-content tabular-nums">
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
              title={tLang('ui.start_new_bill_for_this_customer')}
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
            title={tLang('ui.open_khata_ledger_and_record_repayments')}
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
            className="p-1.5 rounded-md text-neutral-500 hover:text-brand-700 hover:bg-surface-subtle transition-colors"
            title={tLang('btn.edit')}
          >
            <Edit2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => handleBulkDelete([c])}
            className="p-1.5 rounded-md text-neutral-400 hover:text-rose-600 hover:bg-surface-subtle transition-colors"
            title={tLang('btn.delete')}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="pb-page pb-20">
      {/* Executive Customer & Khata KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="pb-kpi gap-1.5">
          <span className="pb-label">{tLang('ui.total_customers')}</span>
          <div className="text-2xl font-bold text-content tabular-nums">{customers.length}</div>
          <span className="text-[11px] text-content-muted">{tLang('ui.registered_directory')}</span>
        </div>
        <div className="pb-kpi gap-1.5">
          <span className="pb-label">{tLang('ui.accounts_with_udhar')}</span>
          <div className="text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
            {customers.filter((c) => (c.outstandingBalancePaise !== undefined ? c.outstandingBalancePaise : toPaise(c.outstandingBalance || 0)) > 0).length}
          </div>
          <span className="text-[11px] text-content-muted">{tLang('ui.pending_collection')}</span>
        </div>
        <div className="pb-kpi gap-1.5">
          <span className="pb-label">{tLang('ui.total_receivable')}</span>
          <div className="text-2xl font-bold text-rose-600 dark:text-rose-400 tabular-nums">
            {formatCurrency(
              customers.reduce(
                (sum, c) => sum + (c.outstandingBalancePaise !== undefined ? c.outstandingBalancePaise : toPaise(c.outstandingBalance || 0)),
                0
              )
            )}
          </div>
          <span className="text-[11px] text-content-muted">{tLang('ui.across_all_khata_accounts')}</span>
        </div>
      </div>

      {/* Top Filter & View Toggle Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pb-card p-3">
        {/* Balance Status Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-xs no-scrollbar">
          <button
            type="button"
            onClick={() => setBalanceFilter('all')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors shrink-0 whitespace-nowrap ${
              balanceFilter === 'all'
                ? 'bg-accent text-accent-text shadow-sm'
                : 'bg-surface-subtle text-content-muted hover:text-content hover:bg-border/60'
            }`}
          >
            {tLang('customers.all_balances')} ({customers.length})
          </button>

          <button
            type="button"
            onClick={() => setBalanceFilter('has_balance')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors shrink-0 whitespace-nowrap ${
              balanceFilter === 'has_balance'
                ? 'bg-rose-700 text-white font-semibold shadow-sm'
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
                ? 'bg-emerald-700 text-white font-semibold shadow-sm'
                : 'bg-surface-subtle text-content-muted hover:bg-border/60 hover:text-content'
            }`}
          >
            {tLang('customers.cleared')}
          </button>
        </div>

        {/* View Mode Toggle: Table vs Cards */}
        <div className="flex items-center gap-2 justify-end">
          <div className="flex items-center border border-border-strong rounded-lg p-0.5 bg-surface-subtle text-xs">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`p-1.5 rounded-md ${
                viewMode === 'table'
                  ? 'bg-surface-raised text-brand-700 dark:text-brand-300 shadow-sm'
                  : 'text-neutral-500 hover:text-content'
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
                  ? 'bg-surface-raised text-brand-700 dark:text-brand-300 shadow-sm'
                  : 'text-neutral-500 hover:text-content'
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
          emptyState={customers.length && balanceFilter !== 'all' ? {
            icon: Users,
            title: tLang('ui.no_customers_match_this_balance_filter'),
            description: tLang('ui.show_the_full_customer_directory_to_continue'),
            action: <Button size="sm" onClick={() => setBalanceFilter('all')}>{tLang('ui.show_all_customers')}</Button>,
          } : {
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
          <div className="col-span-full flex flex-wrap items-center gap-3">
            <input type="search" className="min-w-0 flex-auto rounded-lg border border-border bg-surface-raised p-2 text-sm"
              aria-label={tLang('common.search')} placeholder={tLang('customers.search_placeholder')}
              value={query} onChange={e => { setQuery(e.target.value); setPage(0); }} />
            <Button size="sm" variant="outline" disabled={!currentPage}
              onClick={() => setPage(currentPage - 1)}>{tLang('ui.previous')}</Button>
            <span className="text-xs tabular-nums">{currentPage + 1} / {lastPage + 1}</span>
            <Button size="sm" variant="outline" disabled={currentPage === lastPage}
              onClick={() => setPage(currentPage + 1)}>{tLang('ui.next')}</Button>
            <Button size="sm" onClick={() => { setEditingCustomer(null); setIsModalOpen(true); }}>
              {tLang('customers.add_customer')}
            </Button>
          </div>
          {cards.length === 0 ? (
            <div className="col-span-full p-12 text-center bg-surface-raised rounded-xl border border-border">
              <Users className="w-10 h-10 text-neutral-300 dark:text-neutral-700 mx-auto mb-2" />
              <p className="font-semibold text-xs text-neutral-700 dark:text-neutral-300">
                {customers.length ? tLang('ui.no_match') : tLang('customers.empty_title')}
              </p>
            </div>
          ) : (
            cards.slice(currentPage * pageSize, (currentPage + 1) * pageSize).map((c) => (
              <div
                key={c.id}
                className="bg-surface-raised border border-border rounded-xl p-4 shadow-sm space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between">
                    <div>
                      <h4 className="font-bold text-sm text-content">
                        {c.name}
                      </h4>
                      {c.gstin && (
                        <span className="inline-block mt-0.5 px-2 py-0.5 rounded text-[10px] font-bold bg-accent text-accent-text">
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
                        title={tLang('btn.edit')}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleBulkDelete([c])}
                        className="p-1 text-neutral-400 hover:text-rose-600"
                        title={tLang('btn.delete')}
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

                <div className="pt-2 border-t border-border flex items-center justify-between">
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-neutral-400 block font-medium">
                      {tLang('ui.outstanding')}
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
                      <span>{tLang('ui.khata')}</span>
                    </Button>
                    {onSelectForBilling && (
                      <Button
                        size="xs"
                        variant="primary"
                        onClick={() => onSelectForBilling(c)}
                        className="h-7 text-xs font-semibold"
                      >
                        {tLang('ui.bill')}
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
