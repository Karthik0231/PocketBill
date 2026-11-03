import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/database/db';
import { Invoice } from '@/types/models';
import { formatCurrency, toRupees, toPaise } from '@/lib/calculations/money';
import { exportInvoicesToCsv } from '@/lib/export/csv-export';
import { useSettings } from '@/context/SettingsContext';
import { useToast } from '@/context/ToastContext';
import { InvoiceDetailModal } from './InvoiceDetailModal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import {
  Search,
  Download,
  FileText,
  Eye,
} from 'lucide-react';

interface InvoicesViewProps {
  onDuplicateInvoice?: (invoice: Invoice) => void;
}

export const InvoicesView: React.FC<InvoicesViewProps> = ({ onDuplicateInvoice }) => {
  const { settings } = useSettings();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | '7days' | '30days'>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [viewingInvoice, setViewingInvoice] = useState<Invoice | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 25;

  const invoices = useLiveQuery(() => db.invoices.reverse().toArray(), []) || [];

  // Filter invoices
  const filteredInvoices = invoices.filter((inv) => {
    // Search
    const q = search.toLowerCase();
    const matchesSearch =
      !q ||
      inv.invoiceNumber.toLowerCase().includes(q) ||
      (inv.customerName && inv.customerName.toLowerCase().includes(q)) ||
      (inv.customerPhone && inv.customerPhone.includes(q));

    // Date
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

    // Status
    let matchesStatus = true;
    if (statusFilter === 'paid') matchesStatus = inv.paymentStatus === 'paid' && inv.status !== 'cancelled';
    else if (statusFilter === 'unpaid') matchesStatus = inv.paymentStatus !== 'paid' && inv.status !== 'cancelled';
    else if (statusFilter === 'cancelled') matchesStatus = inv.status === 'cancelled';

    return matchesSearch && matchesDate && matchesStatus;
  });

  const totalPages = Math.max(1, Math.ceil(filteredInvoices.length / pageSize));
  const paginatedInvoices = filteredInvoices.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const handleCancelInvoice = async (invoice: Invoice, reason: string) => {
    if (!invoice.id) return;

    let alreadyCancelled = false;

    await db.transaction(
      'rw',
      [db.invoices, db.products, db.stockMovements, db.customers, db.khataTransactions, db.cashMovements],
      async () => {
        // Check if already cancelled to prevent duplicate inventory restoration
        const current = await db.invoices.get(invoice.id!);
        if (!current || current.status === 'cancelled') {
          alreadyCancelled = true;
          return;
        }

        const now = new Date();
        const todayStr = now.toISOString().split('T')[0];
        const totalPaid = invoice.totalPaidPaise || invoice.payments.reduce((acc, p) => acc + (p.amountPaise || 0), 0);

        // 1. Mark invoice cancelled
        await db.invoices.update(invoice.id!, {
          status: 'cancelled',
          isCancelled: true,
          cancelReason: reason,
          cancelledAt: now.toISOString(),
          paymentStatus: totalPaid > 0 ? 'refunded' : 'unpaid',
          refundedPaise: totalPaid,
        });

        // 2. Restore stock
        if (settings.billing.trackInventory) {
          for (const it of invoice.items) {
            if (it.productId) {
              const p = await db.products.get(it.productId);
              if (p && p.trackInventory) {
                const prev = p.stockQuantity;
                const restored = Math.round((prev + it.quantity) * 10000) / 10000;
                await db.products.update(p.id!, { stockQuantity: restored });

                await db.stockMovements.add({
                  productId: p.id!,
                  productName: p.name,
                  change: it.quantity,
                  previousStock: prev,
                  newStock: restored,
                  type: 'cancellation_restored',
                  referenceId: invoice.invoiceNumber,
                  notes: `Invoice cancelled: ${reason}`,
                  date: now.toISOString(),
                });
              }
            }
          }
        }

        // 3. Rollback customer ledger & record Khata reversal if applicable
        if (invoice.customerId) {
          const c = await db.customers.get(invoice.customerId);
          if (c) {
            const newOutstandingRupees = Math.max(
              0,
              (c.outstandingBalance || 0) - toRupees(invoice.balanceDuePaise)
            );
            await db.customers.update(c.id!, {
              totalPurchases: Math.max(0, (c.totalPurchases || 0) - toRupees(invoice.grandTotalPaise)),
              outstandingBalance: newOutstandingRupees,
            });

            if (invoice.balanceDuePaise > 0) {
              await db.khataTransactions.add({
                customerId: invoice.customerId,
                customerName: invoice.customerName,
                customerPhone: invoice.customerPhone,
                type: 'credit',
                amountPaise: invoice.balanceDuePaise,
                balanceAfterPaise: toPaise(newOutstandingRupees),
                invoiceNumber: invoice.invoiceNumber,
                paymentMethod: 'other',
                notes: `Reversal for cancelled invoice #${invoice.invoiceNumber}: ${reason}`,
                date: todayStr,
                createdAt: now.toISOString(),
              });
            }
          }
        }

        // 4. Record cash refund in drawer movements if cash was tendered
        const cashPaidPaise = invoice.payments
          .filter((p) => p.method === 'cash')
          .reduce((acc, p) => acc + p.amountPaise, 0);

        if (cashPaidPaise > 0) {
          await db.cashMovements.add({
            type: 'out',
            amountPaise: cashPaidPaise,
            reason: `Cash refund for cancelled invoice #${invoice.invoiceNumber}`,
            date: todayStr,
            createdAt: now.toISOString(),
          });
        }
      }
    );

    if (alreadyCancelled) {
      showToast(`Invoice #${invoice.invoiceNumber} was already cancelled`, 'warning');
    } else {
      showToast(`Invoice #${invoice.invoiceNumber} cancelled and stock restored`, 'info');
    }
  };

  const handleDuplicate = (invoice: Invoice) => {
    if (onDuplicateInvoice) {
      onDuplicateInvoice(invoice);
      showToast(`Loaded items from #${invoice.invoiceNumber} into New Bill`, 'success');
    }
  };

  return (
    <div className="space-y-4 max-w-7xl mx-auto">
      {/* Top Search & Filter Bar */}
      <div className="bg-white dark:bg-neutral-900 p-3.5 sm:p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Input
            prefixText={<Search className="w-4 h-4 text-neutral-400" /> as any}
            placeholder="Search invoice #, customer name, mobile..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="flex items-center gap-2">
          {/* Status Filter */}
          <div className="flex items-center rounded-lg border border-neutral-300 dark:border-neutral-700 p-0.5 bg-neutral-100 dark:bg-neutral-800 text-xs font-medium">
            {['all', 'paid', 'unpaid', 'cancelled'].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-2 py-1 rounded-md capitalize transition-all ${
                  statusFilter === st
                    ? 'bg-white dark:bg-neutral-900 shadow-xs text-neutral-900 dark:text-neutral-100 font-semibold'
                    : 'text-neutral-500'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          {/* Date Filter */}
          <div className="flex items-center rounded-lg border border-neutral-300 dark:border-neutral-700 p-0.5 bg-neutral-100 dark:bg-neutral-800 text-xs font-medium">
            <button
              onClick={() => setDateFilter('all')}
              className={`px-2 py-1 rounded-md transition-all ${dateFilter === 'all' ? 'bg-white dark:bg-neutral-900 shadow-xs text-neutral-900 dark:text-neutral-100 font-semibold' : 'text-neutral-500'
                }`}
            >
              All
            </button>
            <button
              onClick={() => setDateFilter('today')}
              className={`px-2 py-1 rounded-md transition-all ${dateFilter === 'today' ? 'bg-white dark:bg-neutral-900 shadow-xs text-neutral-900 dark:text-neutral-100 font-semibold' : 'text-neutral-500'
                }`}
            >
              Today
            </button>
            <button
              onClick={() => setDateFilter('7days')}
              className={`px-2 py-1 rounded-md transition-all ${dateFilter === '7days' ? 'bg-white dark:bg-neutral-900 shadow-xs text-neutral-900 dark:text-neutral-100 font-semibold' : 'text-neutral-500'
                }`}
            >
              7D
            </button>
            <button
              onClick={() => setDateFilter('30days')}
              className={`px-2 py-1 rounded-md transition-all ${dateFilter === '30days' ? 'bg-white dark:bg-neutral-900 shadow-xs text-neutral-900 dark:text-neutral-100 font-semibold' : 'text-neutral-500'
                }`}
            >
              30D
            </button>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => exportInvoicesToCsv(invoices)}
            title="Export all invoices to CSV"
          >
            <Download className="w-3.5 h-3.5 mr-1.5" />
            <span>CSV</span>
          </Button>
        </div>
      </div>

      {/* Invoices List Table */}
      <div className="bg-white dark:bg-neutral-900 rounded-xl border border-neutral-200 dark:border-neutral-800 overflow-hidden shadow-xs">
        {filteredInvoices.length === 0 ? (
          <div className="p-12 text-center">
            <FileText className="w-12 h-12 text-neutral-300 dark:text-neutral-700 mx-auto mb-3" />
            <p className="text-sm font-semibold text-neutral-700 dark:text-neutral-300">No invoices found</p>
            <p className="text-xs text-neutral-500 mt-1">Finalized bills will appear here with full history</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-[#FAF8F5] dark:bg-neutral-850 text-neutral-600 dark:text-neutral-400 font-semibold">
                  <th className="py-3 px-3 sm:px-4">Invoice #</th>
                  <th className="py-3 px-3 sm:px-4">Date & Time</th>
                  <th className="py-3 px-3 sm:px-4">Customer</th>
                  <th className="py-3 px-3 sm:px-4 text-center">Payment</th>
                  <th className="py-3 px-3 sm:px-4 text-right">Taxable</th>
                  <th className="py-3 px-3 sm:px-4 text-right">GST</th>
                  <th className="py-3 px-3 sm:px-4 text-right">Grand Total</th>
                  <th className="py-3 px-3 sm:px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {paginatedInvoices.map((inv) => (
                  <tr
                    key={inv.id}
                    className="hover:bg-neutral-50/70 dark:hover:bg-neutral-850/60 transition-colors cursor-pointer"
                    onClick={() => setViewingInvoice(inv)}
                  >
                    <td className="py-3 px-3 sm:px-4 font-bold text-neutral-900 dark:text-neutral-100">
                      {inv.invoiceNumber}
                      {inv.status === 'cancelled' && (
                        <span className="block text-[10px] text-rose-500 font-normal">Cancelled</span>
                      )}
                    </td>

                    <td className="py-3 px-3 sm:px-4 text-neutral-500 text-xs">
                      <div>{inv.date}</div>
                      <div className="text-[10px] text-neutral-400">{inv.time}</div>
                    </td>

                    <td className="py-3 px-3 sm:px-4">
                      <div className="font-medium text-neutral-900 dark:text-neutral-100">
                        {inv.customerName || 'Walk-in'}
                      </div>
                      {inv.customerPhone && (
                        <div className="text-[11px] text-neutral-400">{inv.customerPhone}</div>
                      )}
                    </td>

                    <td className="py-3 px-3 sm:px-4 text-center">
                      {inv.status === 'cancelled' ? (
                        <Badge variant="danger" size="xs">Cancelled</Badge>
                      ) : inv.paymentStatus === 'paid' ? (
                        <Badge variant="success" size="xs">Paid</Badge>
                      ) : inv.paymentStatus === 'partially_paid' ? (
                        <Badge variant="warning" size="xs">Partial</Badge>
                      ) : (
                        <Badge variant="danger" size="xs">Unpaid</Badge>
                      )}
                      <div className="text-[10px] text-neutral-400 mt-0.5">
                        {inv.payments.map((p) => p.method).join(', ')}
                      </div>
                    </td>

                    <td className="py-3 px-3 sm:px-4 text-right text-neutral-600 dark:text-neutral-400">
                      {formatCurrency(inv.taxableTotalPaise)}
                    </td>

                    <td className="py-3 px-3 sm:px-4 text-right text-neutral-600 dark:text-neutral-400">
                      {formatCurrency(inv.taxTotalPaise)}
                    </td>

                    <td className="py-3 px-3 sm:px-4 text-right font-bold text-neutral-900 dark:text-neutral-100">
                      {formatCurrency(inv.grandTotalPaise)}
                    </td>

                    <td className="py-3 px-3 sm:px-4 text-right" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => setViewingInvoice(inv)}
                        className="p-1.5 rounded-md hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-500 hover:text-neutral-800"
                        title="View & Print"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {filteredInvoices.length > pageSize && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-t border-neutral-200 dark:border-neutral-800 text-xs">
            <span className="text-neutral-500">
              Showing {(currentPage - 1) * pageSize + 1} to {Math.min(currentPage * pageSize, filteredInvoices.length)} of {filteredInvoices.length} invoices
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="xs"
                disabled={currentPage === 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <span className="text-neutral-600 dark:text-neutral-400 font-medium">
                Page {currentPage} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="xs"
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Invoice Detail / Print / Cancel Modal */}
      {viewingInvoice && (
        <InvoiceDetailModal
          isOpen={!!viewingInvoice}
          onClose={() => setViewingInvoice(null)}
          invoice={viewingInvoice}
          business={settings.business}
          invoiceSettings={settings.invoice}
          printerSettings={settings.printer}
          onDuplicate={handleDuplicate}
          onCancelInvoice={handleCancelInvoice}
        />
      )}
    </div>
  );
};
