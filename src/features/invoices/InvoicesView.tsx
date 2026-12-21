import React, { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/database/db';
import { Invoice } from '@/types/models';
import { formatCurrency, toRupees } from '@/lib/calculations/money';
import { exportInvoicesToCsv } from '@/lib/export/csv-export';
import { useSettings } from '@/context/SettingsContext';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { assertCanCancelInvoice, auditInvoiceCancel } from '@/lib/security/permissions';
import { InvoiceDetailModal } from './InvoiceDetailModal';
import { DataTable, ColumnDef } from '@/components/ui/DataTable';
import { Button } from '@/components/ui/Button';
import { Badge, Pill } from '@/components/ui/Badge';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { useDomain } from '@/context/DomainContext';
import {
  FileText,
  Eye,
  Calendar,
  XCircle,
  Share2,
  Printer,
  CheckCircle2,
  Clock,
  AlertCircle,
} from 'lucide-react';

interface InvoicesViewProps {
  onDuplicateInvoice?: (invoice: Invoice) => void;
}

export const InvoicesView: React.FC<InvoicesViewProps> = ({ onDuplicateInvoice }) => {
  const { settings } = useSettings();
  const { currentUser } = useAuth();
  const { showToast } = useToast();
  const { t: tLang } = useTranslation();
  const { t } = useDomain();

  const [dateFilter, setDateFilter] = useState<'all' | 'today' | '7days' | '30days'>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [viewingInvoice, setViewingInvoice] = useState<Invoice | null>(null);
  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState<Set<string | number>>(new Set());

  const invoices = useLiveQuery(() => {
    if (dateFilter === 'today') {
      const today = new Date().toISOString().split('T')[0];
      return db.invoices.where('date').equals(today).reverse().toArray();
    }
    return db.invoices.reverse().toArray();
  }, [dateFilter]) || [];

  // Filter dataset by date and status
  const filteredInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      // Date filter
      let matchesDate = true;
      const today = new Date().toISOString().split('T')[0];
      if (dateFilter === 'today') {
        matchesDate = inv.date === today;
      } else if (dateFilter === '7days') {
        const d = new Date();
        d.setDate(d.getDate() - 7);
        matchesDate = inv.date >= d.toISOString().split('T')[0];
      } else if (dateFilter === '30days') {
        const d = new Date();
        d.setDate(d.getDate() - 30);
        matchesDate = inv.date >= d.toISOString().split('T')[0];
      }

      // Status filter
      let matchesStatus = true;
      if (statusFilter === 'paid') {
        matchesStatus = inv.paymentStatus === 'paid' && inv.status !== 'cancelled';
      } else if (statusFilter === 'unpaid') {
        matchesStatus = inv.paymentStatus !== 'paid' && inv.status !== 'cancelled';
      } else if (statusFilter === 'cancelled') {
        matchesStatus = inv.status === 'cancelled';
      }

      return matchesDate && matchesStatus;
    });
  }, [invoices, dateFilter, statusFilter]);

  const handleCancelInvoice = async (invoice: Invoice, reason: string) => {
    if (!invoice.id) return;

    try {
      assertCanCancelInvoice(currentUser?.role, invoice.invoiceNumber);
    } catch (err: any) {
      showToast(err?.message || 'Unauthorized action', 'error');
      return;
    }

    let alreadyCancelled = false;

    await db.transaction(
      'rw',
      [db.invoices, db.products, db.stockMovements, db.customers, db.khataTransactions, db.cashMovements],
      async () => {
        const current = await db.invoices.get(invoice.id!);
        if (!current || current.status === 'cancelled') {
          alreadyCancelled = true;
          return;
        }

        const now = new Date();
        const todayStr = now.toISOString().split('T')[0];
        const totalPaid =
          invoice.totalPaidPaise ||
          invoice.payments.reduce((acc, p) => acc + (p.amountPaise || 0), 0);

        // 1. Mark invoice cancelled
        await db.invoices.update(invoice.id!, {
          status: 'cancelled',
          isCancelled: true,
          cancelReason: reason,
          cancelledAt: now.toISOString(),
          paymentStatus: totalPaid > 0 ? 'refunded' : 'unpaid',
          refundedPaise: totalPaid,
          updatedAt: now.toISOString(),
        });

        // 2. Atomically restore inventory
        if (settings.billing.trackInventory) {
          for (const item of invoice.items) {
            if (item.productId) {
              const prod = await db.products.get(item.productId);
              if (prod && prod.trackInventory) {
                const prev = prod.stockQuantity;
                const restored = prev + item.quantity;
                await db.products.update(prod.id!, {
                  stockQuantity: restored,
                  updatedAt: now.toISOString(),
                });

                await db.stockMovements.add({
                  productId: prod.id!,
                  productName: prod.name,
                  change: item.quantity,
                  previousStock: prev,
                  newStock: restored,
                  type: 'cancellation_restored',
                  referenceId: invoice.invoiceNumber,
                  notes: `Cancellation: ${reason}`,
                  date: now.toISOString(),
                });
              }
            }
          }
        }

        // 3. Atomically reverse Khata / Customer credit
        const creditPayment = invoice.payments.find((p) => p.method === 'credit');
        if (creditPayment && invoice.customerId) {
          const cust = await db.customers.get(invoice.customerId);
          if (cust) {
            const prevBal = cust.outstandingBalance || 0;
            const newBal = Math.max(0, prevBal - toRupees(creditPayment.amountPaise));

            await db.customers.update(cust.id!, {
              outstandingBalance: newBal,
              updatedAt: now.toISOString(),
            });

            await db.khataTransactions.add({
              customerId: cust.id!,
              customerName: cust.name,
              customerPhone: cust.phone,
              type: 'credit',
              amountPaise: creditPayment.amountPaise,
              balanceAfterPaise: Math.round(newBal * 100),
              invoiceId: invoice.id,
              invoiceNumber: invoice.invoiceNumber,
              notes: `Credit reversal for cancelled invoice #${invoice.invoiceNumber}`,
              date: todayStr,
              createdAt: now.toISOString(),
            });
          }
        }

        // 4. Record refund petty cash outflow
        const cashPayment = invoice.payments.find((p) => p.method === 'cash');
        if (cashPayment && cashPayment.amountPaise > 0) {
          await db.cashMovements.add({
            type: 'out',
            amountPaise: cashPayment.amountPaise,
            reason: `Cash refund for cancelled invoice #${invoice.invoiceNumber}`,
            date: todayStr,
            createdAt: now.toISOString(),
          });
        }
      }
    );

    if (alreadyCancelled) {
      showToast('Invoice was already cancelled', 'warning');
      return;
    }

    showToast(`Invoice #${invoice.invoiceNumber} cancelled & inventory restored`, 'success');
    auditInvoiceCancel(invoice.invoiceNumber, invoice.grandTotalPaise, reason);
    setViewingInvoice(null);
  };

  // Columns definition for DataTable
  const columns: ColumnDef<Invoice>[] = [
    {
      key: 'invoiceNumber',
      header: tLang('invoices.inv_number'),
      sortable: true,
      accessor: (inv) => inv.invoiceNumber,
      render: (inv) => (
        <div className="flex items-center gap-2">
          <span
            className={`font-bold px-2 py-0.5 rounded-md text-xs border ${inv.status === 'cancelled'
                ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-900 text-rose-700 dark:text-rose-300 line-through'
                : 'bg-surface-subtle border-border text-content'
              }`}
          >
            #{inv.invoiceNumber}
          </span>
          {inv.status === 'cancelled' && (
            <span className="text-[10px] font-bold text-rose-600 uppercase">{tLang('invoices.cancelled')}</span>
          )}
        </div>
      ),
    },
    {
      key: 'date',
      header: tLang('common.date'),
      sortable: true,
      accessor: (inv) => `${inv.date} ${inv.time || ''}`,
      render: (inv) => (
        <div className="text-xs space-y-0.5">
          <span className="text-content font-medium block">
            {inv.date}
          </span>
          <span className="text-[11px] text-neutral-400 block">{inv.time || '—'}</span>
        </div>
      ),
    },
    {
      key: 'customerName',
      header: `${t('customer', tLang('invoices.customer'))}`,
      sortable: true,
      accessor: (inv) => inv.customerName || tLang('pos.walk_in'),
      render: (inv) => (
        <div className="text-xs space-y-0.5">
          <span className="font-semibold text-content block">
            {inv.customerName || tLang('pos.walk_in')}
          </span>
          {inv.customerPhone && (
            <span className="text-[11px] text-neutral-400 block">{inv.customerPhone}</span>
          )}
        </div>
      ),
    },
    {
      key: 'paymentStatus',
      header: tLang('invoices.payment_status'),
      sortable: true,
      accessor: (inv) => inv.paymentStatus,
      render: (inv) => {
        const method = inv.payments[0]?.method || 'cash';
        const isPaid = inv.paymentStatus === 'paid';
        const isCancelled = inv.status === 'cancelled';

        if (isCancelled) {
          return (
            <Pill variant="danger" size="sm" className="gap-1 font-semibold">
              <XCircle className="w-3 h-3" />
              <span>{tLang('invoices.cancelled')}</span>
            </Pill>
          );
        }

        return (
          <div className="space-y-1">
            <Pill
              variant={isPaid ? 'success' : 'warning'}
              size="sm"
              className="gap-1 font-semibold"
            >
              {isPaid ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
              <span>{isPaid ? tLang('invoices.paid') : tLang('invoices.unpaid')}</span>
            </Pill>
            <span className="text-[11px] text-content-muted uppercase font-semibold block">
              {method}
            </span>
          </div>
        );
      },
    },
    {
      key: 'taxableTotalPaise',
      header: `${tLang('pos.taxable_amount')} (₹)`,
      sortable: true,
      align: 'right',
      defaultVisible: false,
      accessor: (inv) => inv.taxableTotalPaise,
      render: (inv) => (
        <span className="text-xs tabular-nums text-content-muted">
          {formatCurrency(inv.taxableTotalPaise)}
        </span>
      ),
    },
    {
      key: 'taxTotalPaise',
      header: `${tLang('invoices.tax')} (₹)`,
      sortable: true,
      align: 'right',
      accessor: (inv) => inv.taxTotalPaise,
      render: (inv) => (
        <span className="text-xs tabular-nums text-content-muted">
          {formatCurrency(inv.taxTotalPaise)}
        </span>
      ),
    },
    {
      key: 'grandTotalPaise',
      header: tLang('invoices.amount'),
      sortable: true,
      align: 'right',
      accessor: (inv) => inv.grandTotalPaise,
      render: (inv) => (
        <div className="text-right">
          <span
            className={`font-bold text-sm tabular-nums block ${inv.status === 'cancelled'
                ? 'text-neutral-400 line-through'
                : 'text-content'
              }`}
          >
            {formatCurrency(inv.grandTotalPaise)}
          </span>
          <span className="text-[10px] text-neutral-400">
            {inv.items.length} {tLang('pos.items')}
          </span>
        </div>
      ),
    },
    {
      key: 'actions',
      header: tLang('common.actions'),
      align: 'right',
      width: '100px',
      render: (inv) => (
        <div className="flex items-center justify-end gap-1">
          <Button
            size="xs"
            variant="outline"
            onClick={() => setViewingInvoice(inv)}
            className="h-7 px-2 text-xs gap-1 font-semibold"
            title={tLang('invoices.view_details')}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{tLang('common.view')}</span>
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="pb-page pb-20">
      {/* Executive Invoice KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="pb-kpi gap-1.5">
          <span className="pb-label">Total Invoices</span>
          <div className="text-2xl font-bold text-content tabular-nums">{filteredInvoices.length}</div>
          <span className="text-[11px] text-content-muted">In selected view</span>
        </div>
        <div className="pb-kpi gap-1.5">
          <span className="pb-label">Total Billed</span>
          <div className="text-2xl font-bold text-content tabular-nums">
            {formatCurrency(filteredInvoices.filter((i) => i.status !== 'cancelled').reduce((s, i) => s + i.grandTotalPaise, 0))}
          </div>
          <span className="text-[11px] text-content-muted">Excluding cancelled</span>
        </div>
        <div className="pb-kpi gap-1.5">
          <span className="pb-label">Pending Due</span>
          <div className="text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
            {formatCurrency(filteredInvoices.filter((i) => i.status !== 'cancelled').reduce((s, i) => s + i.balanceDuePaise, 0))}
          </div>
          <span className="text-[11px] text-content-muted">Unsettled balance</span>
        </div>
        <div className="pb-kpi gap-1.5">
          <span className="pb-label">Paid Bills</span>
          <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {filteredInvoices.filter((i) => i.paymentStatus === 'paid' && i.status !== 'cancelled').length}
          </div>
          <span className="text-[11px] text-content-muted">Fully settled</span>
        </div>
      </div>

      {/* Date & Status Filter Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pb-card p-3">
        {/* Date Filters */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-xs no-scrollbar">
          <button
            type="button"
            onClick={() => setDateFilter('all')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors shrink-0 whitespace-nowrap ${dateFilter === 'all'
                ? 'bg-accent text-accent-text shadow-sm'
                : 'bg-surface-subtle text-content-muted hover:text-content hover:bg-border/60'
              }`}
          >
            {tLang('invoices.all_dates')} ({invoices.length})
          </button>
          <button
            type="button"
            onClick={() => setDateFilter('today')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors shrink-0 whitespace-nowrap ${dateFilter === 'today'
                ? 'bg-accent text-accent-text shadow-sm'
                : 'bg-surface-subtle text-content-muted hover:text-content hover:bg-border/60'
              }`}
          >
            {tLang('invoices.today')}
          </button>
          <button
            type="button"
            onClick={() => setDateFilter('7days')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors shrink-0 whitespace-nowrap ${dateFilter === '7days'
                ? 'bg-accent text-accent-text shadow-sm'
                : 'bg-surface-subtle text-content-muted hover:text-content hover:bg-border/60'
              }`}
          >
            {tLang('invoices.last_7_days')}
          </button>
          <button
            type="button"
            onClick={() => setDateFilter('30days')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors shrink-0 whitespace-nowrap ${dateFilter === '30days'
                ? 'bg-accent text-accent-text shadow-sm'
                : 'bg-surface-subtle text-content-muted hover:text-content hover:bg-border/60'
              }`}
          >
            {tLang('invoices.last_30_days')}
          </button>
        </div>

        {/* Status Filters */}
        <div className="flex items-center gap-1.5 shrink-0 overflow-x-auto pb-0.5 sm:pb-0 sm:justify-end text-xs no-scrollbar">
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'paid' ? 'all' : 'paid')}
            className={`px-2.5 py-1.5 rounded-lg border font-semibold transition-colors shrink-0 whitespace-nowrap ${statusFilter === 'paid'
                ? 'bg-emerald-700 text-white border-emerald-800 shadow-sm'
                : 'bg-surface-subtle border-border text-neutral-600 dark:text-neutral-300'
              }`}
          >
            {tLang('invoices.paid')}
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'unpaid' ? 'all' : 'unpaid')}
            className={`px-2.5 py-1.5 rounded-lg border font-semibold transition-colors shrink-0 whitespace-nowrap ${statusFilter === 'unpaid'
                ? 'bg-amber-700 text-white border-amber-800 shadow-sm'
                : 'bg-surface-subtle border-border text-neutral-600 dark:text-neutral-300'
              }`}
          >
            {tLang('invoices.unpaid')}
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'cancelled' ? 'all' : 'cancelled')}
            className={`px-2.5 py-1.5 rounded-lg border font-semibold transition-colors shrink-0 whitespace-nowrap ${statusFilter === 'cancelled'
                ? 'bg-rose-700 text-white border-rose-800 shadow-sm'
                : 'bg-surface-subtle border-border text-neutral-600 dark:text-neutral-300'
              }`}
          >
            {tLang('invoices.cancelled')}
          </button>
        </div>
      </div>

      {/* Advanced Reusable DataTable */}
      <DataTable<Invoice>
        data={filteredInvoices}
        columns={columns}
        keyExtractor={(inv) => inv.id!}
        searchPlaceholder={tLang('invoices.search_placeholder')}
        searchableFields={['invoiceNumber', 'customerName', 'customerPhone', 'status']}
        initialSortKey="date"
        initialSortDirection="desc"
        selectable
        selectedIds={selectedInvoiceIds}
        onSelectionChange={setSelectedInvoiceIds}
        exportFileName="invoices_history"
        bulkActions={[
          {
            label: tLang('products.export_csv'),
            onClick: (items) => exportInvoicesToCsv(items),
          },
        ]}
        emptyState={dateFilter !== 'all' || statusFilter !== 'all' ? {
          icon: FileText,
          title: 'No invoices match this view',
          description: 'Try a different date range or payment status.',
          action: <Button size="sm" onClick={() => { setDateFilter('all'); setStatusFilter('all'); }}>Show all invoices</Button>,
        } : {
          icon: FileText,
          title: tLang('invoices.empty_title'),
          description: tLang('invoices.empty_desc'),
        }}
      />

      {/* Invoice Detail Modal */}
      {viewingInvoice && (
        <InvoiceDetailModal
          isOpen={!!viewingInvoice}
          onClose={() => setViewingInvoice(null)}
          invoice={viewingInvoice}
          business={settings.business}
          invoiceSettings={settings.invoice}
          printerSettings={settings.printer}
          onDuplicate={(inv) => {
            if (onDuplicateInvoice) onDuplicateInvoice(inv);
            setViewingInvoice(null);
          }}
          onCancelInvoice={handleCancelInvoice}
        />
      )}
    </div>
  );
};
