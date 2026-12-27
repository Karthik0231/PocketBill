import React, { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/database/db';
import { Invoice } from '@/types/models';
import { formatCurrency } from '@/lib/calculations/money';
import { exportInvoicesToCsv } from '@/lib/export/csv-export';
import { useSettings } from '@/context/SettingsContext';
import { useToast } from '@/context/ToastContext';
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

// Keep receipt lines, payment details and print metadata out of the searchable register.
function registerRow(inv: Invoice) {
  return {
    id: inv.id!, invoiceNumber: inv.invoiceNumber, date: inv.date, time: inv.time,
    customerName: inv.customerName, customerPhone: inv.customerPhone,
    status: inv.status, paymentStatus: inv.paymentStatus, method: inv.payments[0]?.method,
    taxableTotalPaise: inv.taxableTotalPaise, taxTotalPaise: inv.taxTotalPaise,
    grandTotalPaise: inv.grandTotalPaise, balanceDuePaise: inv.balanceDuePaise,
    lineCount: inv.items.length,
  };
}
type RegisterRow = ReturnType<typeof registerRow>;

export const InvoicesView: React.FC<InvoicesViewProps> = ({ onDuplicateInvoice }) => {
  const { settings } = useSettings();
  const { showToast } = useToast();
  const { t: tLang } = useTranslation();
  const { t } = useDomain();

  const [dateFilter, setDateFilter] = useState<'all' | 'today' | '7days' | '30days' | 'custom'>('today');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [viewingInvoice, setViewingInvoice] = useState<Invoice | null>(null);
  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState<Set<string | number>>(new Set());

  const today = new Date().toLocaleDateString('sv-SE');
  const [rangeStart, setRangeStart] = useState(today);
  const [rangeEnd, setRangeEnd] = useState(today);
  const lookupInvoice = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const number = String(new FormData(event.currentTarget).get('receipt') ?? '').trim();
    if (!number) return;
    try {
      const invoice = await db.invoices.where('invoiceNumber').equals(number).first();
      if (invoice) setViewingInvoice(invoice);
      else showToast(tLang('ui.no_invoices_match_this_view'), 'info');
    } catch { showToast(tLang('common.error'), 'error'); }
  };

  const periodKey = [dateFilter, rangeStart, rangeEnd, today].join('|');
  const register = useLiveQuery(async () => {
    const rows: RegisterRow[] = [];
    if (dateFilter === 'all') {
      // Keyset pagination avoids a million separate cursor callbacks and expensive offsets.
      await db.transaction('r', db.invoices, async () => {
        let before: number | undefined;
        while (true) {
          const batch: Invoice[] = await (before == null ? db.invoices.toCollection() : db.invoices.where('id').below(before))
            .reverse().limit(500).toArray();
          for (const invoice of batch) rows.push(registerRow(invoice));
          if (batch.length < 500) break;
          before = batch[batch.length - 1].id;
        }
      });
    } else {
      const first = new Date(today);
      const days = dateFilter === '7days' ? 7 : dateFilter === '30days' ? 30 : 1;
      first.setUTCDate(first.getUTCDate() - days + 1);
      const start = dateFilter === 'custom' ? rangeStart : first.toISOString().slice(0, 10);
      const end = dateFilter === 'custom' ? rangeEnd : today;
      await db.invoices.where('date').between(start, end, true, true).reverse().each(invoice => {
        rows.push(registerRow(invoice));
      });
    }
    const credit = new Map(rows.filter(row => row.balanceDuePaise > 0 && row.status === 'finalized')
      .map(row => [row.id, row]));
    if (credit.size) {
      const apply = (id: number, amount: number) => {
        const row = credit.get(id);
        if (!row) return;
        row.balanceDuePaise = Math.max(0, row.balanceDuePaise - amount);
        row.paymentStatus = row.balanceDuePaise ? 'partially_paid' : 'paid';
      };
      await db.khataTransactions.each(row => {
        for (const allocation of row.allocations ?? []) apply(allocation.invoiceId, allocation.amountPaise);
      });
      await db.creditNotes.each(note => {
        if (note.refundMethod === 'khata_credit') apply(note.originalInvoiceId, note.totalRefundPaise);
      });
    }
    return { periodKey, rows };
  }, [periodKey]);
  const invoices = register?.periodKey === periodKey ? register.rows : undefined;

  const exportSelected = async (items: RegisterRow[]) => {
    try {
      const records = await db.invoices.bulkGet(items.map(item => item.id));
      if (records.some((record, index) => record?.invoiceNumber !== items[index].invoiceNumber)) {
        showToast(tLang('service.changed'), 'warning');
        return;
      }
      exportInvoicesToCsv(records.filter((row): row is Invoice => !!row));
    } catch { showToast(tLang('common.error'), 'error'); }
  };

  const filteredInvoices = useMemo(() => {
    if (!invoices || statusFilter === 'all') return invoices ?? [];
    return invoices.filter((inv) => {
      // Status filter
      let matchesStatus = true;
      if (statusFilter === 'paid') {
        matchesStatus = inv.paymentStatus === 'paid' && inv.status !== 'cancelled';
      } else if (statusFilter === 'unpaid') {
        matchesStatus = inv.paymentStatus !== 'paid' && inv.status !== 'cancelled';
      } else if (statusFilter === 'cancelled') {
        matchesStatus = inv.status === 'cancelled';
      }

      return matchesStatus;
    });
  }, [invoices, statusFilter]);

  // Columns definition for DataTable
  const columns: ColumnDef<RegisterRow>[] = [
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
        const method = inv.method || 'cash';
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
            {inv.lineCount} {tLang('pos.items')}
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
            onClick={async () => {
                const record = await db.invoices.get(inv.id);
                if (record?.invoiceNumber === inv.invoiceNumber) setViewingInvoice(record);
                else showToast(tLang('service.changed'), 'warning');
              }}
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
      <div aria-busy={!invoices} className="ledger-summary grid grid-cols-2 lg:grid-cols-4">
        <div className="pb-kpi gap-1.5">
          <span className="pb-label">{tLang('ui.total_invoices')}</span>
          <div className="text-2xl font-bold text-content tabular-nums">{filteredInvoices.length}</div>
          <span className="text-[11px] text-content-muted">{tLang('ui.in_selected_view')}</span>
        </div>
        <div className="pb-kpi gap-1.5">
          <span className="pb-label">{tLang('ui.total_billed')}</span>
          <div className="text-2xl font-bold text-content tabular-nums">
            {formatCurrency(filteredInvoices.filter((i) => i.status !== 'cancelled').reduce((s, i) => s + i.grandTotalPaise, 0))}
          </div>
          <span className="text-[11px] text-content-muted">{tLang('ui.excluding_cancelled')}</span>
        </div>
        <div className="pb-kpi gap-1.5">
          <span className="pb-label">{tLang('ui.pending_due')}</span>
          <div className="text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
            {formatCurrency(filteredInvoices.filter((i) => i.status !== 'cancelled').reduce((s, i) => s + i.balanceDuePaise, 0))}
          </div>
          <span className="text-[11px] text-content-muted">{tLang('ui.unsettled_balance')}</span>
        </div>
        <div className="pb-kpi gap-1.5">
          <span className="pb-label">{tLang('ui.paid_bills')}</span>
          <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {filteredInvoices.filter((i) => i.paymentStatus === 'paid' && i.status !== 'cancelled').length}
          </div>
          <span className="text-[11px] text-content-muted">{tLang('ui.fully_settled')}</span>
        </div>
      </div>

      <div className="register-controls">
        <form className="flex gap-2 items-end flex-wrap" onSubmit={lookupInvoice}>
          <label className="min-w-0">
            <span>{tLang('invoices.inv_number')} · {tLang('invoices.all_dates')}</span>
            <input name="receipt" type="search" required autoComplete="off" className="w-full sm:w-44" />
          </label>
          <Button type="submit" variant="outline" size="sm"><Eye size={16} /> {tLang('table.search')}</Button>
        </form>
        <label>
          <span>{tLang('common.date')}</span>
          <select value={dateFilter} onChange={(event) => setDateFilter(event.target.value as typeof dateFilter)}>
            <option value="all">{tLang('invoices.all_dates')}</option>
            <option value="today">{tLang('common.today')}</option>
            <option value="7days">{tLang('invoices.last_7_days')}</option>
            <option value="30days">{tLang('invoices.last_30_days')}</option>
            <option value="custom">{tLang('reports.custom_range')}</option>
          </select>
        </label>
        {dateFilter === 'custom' && <>
          <label><span>{tLang('reports.from_date')}</span>
            <input type="date" value={rangeStart} max={rangeEnd} onChange={(event) => {
              if (event.target.value && event.target.validity.valid) setRangeStart(event.target.value);
            }} />
          </label>
          <label><span>{tLang('reports.to_date')}</span>
            <input type="date" value={rangeEnd} min={rangeStart} onChange={(event) => {
              if (event.target.value && event.target.validity.valid) setRangeEnd(event.target.value);
            }} />
          </label>
        </>}
        <label>
          <span>{tLang('common.status')}</span>
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
            <option value="all">{tLang('invoices.all_statuses')}</option>
            {['paid', 'unpaid', 'cancelled'].map((status) => (
              <option key={status} value={status}>{tLang(`invoices.${status}`)}</option>
            ))}
          </select>
        </label>
        {(statusFilter !== 'all' || dateFilter !== 'all') && (
          <button type="button" className="self-end px-2 py-2 text-xs font-semibold text-accent"
            onClick={() => { setDateFilter('all'); setStatusFilter('all'); }}>{tLang('table.clear')}</button>
        )}
      </div>

      {/* Advanced Reusable DataTable */}
      {!invoices ? <div role="status" className="py-8 text-center text-sm text-content-muted">{tLang('common.loading')}</div> :
      <DataTable<RegisterRow>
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
            onClick: exportSelected,
          },
        ]}
        emptyState={dateFilter !== 'all' || statusFilter !== 'all' ? {
          icon: FileText,
          title: tLang('ui.no_invoices_match_this_view'),
          description: tLang('ui.try_a_different_date_range_or_payment_status'),
          action: <Button size="sm" onClick={() => { setDateFilter('all'); setStatusFilter('all'); }}>{tLang('ui.show_all_invoices')}</Button>,
        } : {
          icon: FileText,
          title: tLang('invoices.empty_title'),
          description: tLang('invoices.empty_desc'),
        }}
      />}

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
        />
      )}
    </div>
  );
};
