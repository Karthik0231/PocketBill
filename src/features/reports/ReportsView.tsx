import { periodCollections } from '@/lib/calculations/customer-ledger';
import { eachPosting } from '@/lib/calculations/posted-sales';
import { DocumentJournal } from './DocumentJournal';
import type { Product } from '@/types/models';
import { useToast } from '@/context/ToastContext';
import { reorderQuantity, stockUnits, nextVisit, recordVisit, type Visit } from '@/lib/calculations/report-period';
import { localDay, reportPeriod } from '@/lib/calculations/report-period';
import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/database/db';
import { formatCurrency, formatPaiseToRupeeString, parseRupeesToPaise } from '@/lib/calculations/money';
import { downloadFile } from '@/lib/export/json-backup';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Download, Calendar, Layers, Banknote, ShieldAlert, Share2, TrendingUp, PlusCircle } from 'lucide-react';
import { DayCloseModal } from './DayCloseModal';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { useAuth } from '@/context/AuthContext';
import { canViewReports, canViewCostPrice } from '@/lib/security/permissions';

async function salesSummary(start: string, end: string, allowCostMargin: boolean) {
  let activeCount = 0;
  let cancelledCount = 0;
  const visits = new Map<number, Visit>();
  const shortfalls = new Map<number, { name: string; amount: number }>();
  const sold = new Map<number, number>();
  let costLines = 0;
  // Aggregated totals
  let grossSalesPaise = 0;
  let totalDiscountsPaise = 0;
  let taxableSalesPaise = 0;
  let cgstPaise = 0;
  let sgstPaise = 0;
  let igstPaise = 0;
  let totalTaxPaise = 0;
  let grandTotalPaise = 0;
  let totalCollectedPaise = 0;
  let outstandingPaise = 0;

  // Rate-wise GST aggregation map
  const rateWiseMap = new Map<number, { taxablePaise: number; cgstPaise: number; sgstPaise: number; igstPaise: number; totalTaxPaise: number }>();

  // Payment method breakdown
  const paymentMethodMap = { cash: 0, upi: 0, card: 0, bank_transfer: 0, credit: 0, other: 0 };

  // HSN/SAC summary aggregation for Indian GSTR-1 filing
  const hsnMap = new Map<
    string,
    {
      hsn: string;
      gstRate: number;
      qty: number;
      taxablePaise: number;
      cgstPaise: number;
      sgstPaise: number;
      igstPaise: number;
      totalTaxPaise: number;
      totalValuePaise: number;
    }
  >();
  let estimatedCogsPaise = 0;
  let itemsWithCostCount = 0;
  let refunds = 0;
    await eachPosting(start, end, inv => {
      if (inv.status === 'return') refunds -= inv.grandTotalPaise;
    if (inv.status === 'cancelled') {
      cancelledCount++;
      return;
    }
    if (inv.status !== 'return') activeCount++;
    if (inv.customerId) recordVisit(visits, inv.customerId, inv.customerName, inv.date);
    grossSalesPaise += inv.subtotalGrossPaise;
    totalDiscountsPaise += inv.totalDiscountPaise;
    taxableSalesPaise += inv.taxableTotalPaise;
    cgstPaise += inv.cgstTotalPaise;
    sgstPaise += inv.sgstTotalPaise;
    igstPaise += inv.igstTotalPaise;
    totalTaxPaise += inv.taxTotalPaise;
    grandTotalPaise += inv.grandTotalPaise;
    totalCollectedPaise += inv.totalPaidPaise;
    if (inv.status !== 'return') outstandingPaise += inv.balanceDuePaise;

    // Rate breakdown
    inv.taxSummary.forEach((ts) => {
      const cur = rateWiseMap.get(ts.gstRate) || {
        taxablePaise: 0,
        cgstPaise: 0,
        sgstPaise: 0,
        igstPaise: 0,
        totalTaxPaise: 0,
      };
      cur.taxablePaise += ts.taxablePaise;
      cur.cgstPaise += ts.cgstPaise;
      cur.sgstPaise += ts.sgstPaise;
      cur.igstPaise += ts.igstPaise;
      cur.totalTaxPaise += ts.totalTaxPaise;
      rateWiseMap.set(ts.gstRate, cur);
    });

    inv.payments.forEach((p) => {
      const m = p.method as keyof typeof paymentMethodMap;
      if (paymentMethodMap[m] !== undefined) {
        paymentMethodMap[m] += p.amountPaise;
      } else {
        paymentMethodMap.other += p.amountPaise;
      }
    });
    (inv.items || []).forEach((it) => {
      const hsn = (it.hsnSac || 'UNSPECIFIED').trim() || 'UNSPECIFIED';
      const key = `${hsn}__${it.gstRate}`;
      const existing = hsnMap.get(key) || {
        hsn,
        gstRate: it.gstRate,
        qty: 0,
        taxablePaise: 0,
        cgstPaise: 0,
        sgstPaise: 0,
        igstPaise: 0,
        totalTaxPaise: 0,
        totalValuePaise: 0,
      };
      existing.qty += it.quantity;
      existing.taxablePaise += it.taxablePaise;
      existing.cgstPaise += it.cgstPaise;
      existing.sgstPaise += it.sgstPaise;
      existing.igstPaise += it.igstPaise;
      existing.totalTaxPaise += it.totalTaxPaise;
      existing.totalValuePaise += it.lineTotalPaise;
      hsnMap.set(key, existing);
      costLines++;
      if (it.productId) {
        const units = stockUnits(it);
        sold.set(it.productId, (sold.get(it.productId) ?? 0) + units);
        const cost = it.saleCostPaise ?? ('recipeCostPaise' in it ? it.recipeCostPaise : undefined);
        if (allowCostMargin && cost != null) {
          estimatedCogsPaise += cost;
          itemsWithCostCount++;
          if (inv.status !== 'return' && cost > it.taxablePaise) {
            const amount = (shortfalls.get(it.productId)?.amount ?? 0) + cost - it.taxablePaise;
            shortfalls.set(it.productId, { name: it.name, amount });
          }
        }
      }
    });
  });
  const collections = await periodCollections(start, end);
  outstandingPaise -= collections.settled;
  totalCollectedPaise += collections.total;
  for (const method of Object.keys(collections.payments) as (keyof typeof collections.payments)[]) {
    paymentMethodMap[method] += collections.payments[method];
  }
  const rateWiseList = Array.from(rateWiseMap.entries())
    .map(([rate, vals]) => ({ rate, ...vals }))
    .sort((a, b) => a.rate - b.rate);
  const hsnList = Array.from(hsnMap.values()).sort((a, b) => a.hsn.localeCompare(b.hsn));
  return {
    refunds, costLines,
    shortfalls: [...shortfalls.values()].sort((a, b) => b.amount - a.amount),
    forecasts: [...visits.values()].map(v => ({ name: v.name, date: nextVisit(v) }))
      .filter(v => v.date).sort((a, b) => a.date!.localeCompare(b.date!)),
    start, end, allowCostMargin, sold, activeCount, cancelledCount, grossSalesPaise, totalDiscountsPaise,
    taxableSalesPaise, cgstPaise, sgstPaise, igstPaise, totalTaxPaise, grandTotalPaise,
    totalCollectedPaise, outstandingPaise, paymentMethodMap, rateWiseList, hsnList, estimatedCogsPaise, itemsWithCostCount,
  };
}

export const ReportsView: React.FC = () => {
  const { t: tLang } = useTranslation();
  const { currentUser } = useAuth();
  const [isDayCloseOpen, setIsDayCloseOpen] = useState(false);
  const [period, setPeriod] = useState<'today' | '7days' | 'this_month' | 'custom'>('this_month');
  const [startDate, setStartDate] = useState(() => reportPeriod('this_month', '', '').start);
  const [endDate, setEndDate] = useState(() => localDay());
  const { start, end } = reportPeriod(period, startDate, endDate);
  const allowed = canViewReports(currentUser?.role);
  const allowCostMargin = canViewCostPrice(currentUser?.role);
  const summary = useLiveQuery(() => allowed ? salesSummary(start, end, allowCostMargin) : undefined,
    [allowed, start, end, allowCostMargin]);
  const inputGstPaise = useLiveQuery(async () => {
    let amount = 0;
    if (allowed) await db.purchaseEntries.where('date').between(start, end, true, true).each(p => { amount += p.taxTotalPaise; });
    return amount;
  }, [start, end, allowed]) ?? 0;
  const operatingExpensesPaise = useLiveQuery(async () => {
    let amount = 0;
    if (allowed) await db.cashMovements.where('date').between(start, end, true, true).each(entry => {
      if (entry.type === 'out' && !entry.purpose && !/^(Supplier payment:|Return refund )/.test(entry.reason)) {
        amount += entry.amountPaise;
      }
    });
    return amount;
  }, [start, end, allowed]) ?? 0;

  const losses = useLiveQuery(async () => {
    if (!allowed || !allowCostMargin) return;
    const rows = new Map<string, { name: string; quantity: number; cost: number; missing: number }>();
    let total = 0;
    let missing = 0;
    await db.stockMovements.where('type').equals('damage').each(m => {
      const date = m.date.length === 10 ? m.date : localDay(new Date(m.date));
      if (date < start || date > end) return;
      const key = m.productId + ':' + (m.unit ?? '');
      const row = rows.get(key) ?? { name: m.productName, quantity: 0, cost: 0, missing: 0 };
      row.quantity -= m.change;
      if (m.lossCostPaise == null) { row.missing++; missing++; }
      else { row.cost += m.lossCostPaise; total += m.lossCostPaise; }
      rows.set(key, row);
    });
    return { rows: Array.from(rows).sort((a, b) => b[1].cost - a[1].cost), total, missing, start, end };
  }, [start, end, allowed, allowCostMargin]);
  const [lossPage, setLossPage] = useState(0);
  React.useEffect(() => setLossPage(0), [start, end]);

  const [expenseCategory, setExpenseCategory] = useState('Shop Rent');
  const [expenseAmountRupees, setExpenseAmountRupees] = useState('');
  const [showExpenseForm, setShowExpenseForm] = useState(false);
  const inventory = useLiveQuery(() => allowed ? db.products.filter(p =>
    p.isActive && p.trackInventory).toArray() : [], [allowed]) ?? [];
  const [coverage, setCoverage] = useState(7);
  const [reorderPage, setReorderPage] = useState(0);
  const [exporting, setExporting] = useState(false);
  const { showToast } = useToast();
  if (!canViewReports(currentUser?.role)) {
    return (
      <div className="max-w-lg mx-auto mt-12 p-6 rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/60 dark:bg-amber-950/20 text-center space-y-2">
        <ShieldAlert className="w-8 h-8 mx-auto text-amber-600 dark:text-amber-400" />
        <h3 className="font-bold text-sm text-content">{tLang('ui.access_restricted')}</h3>
        <p className="text-xs text-content-muted">
          {tLang('ui.only_manager_or_owner_roles_can_view_financia')}
        </p>
      </div>
    );
  }

  if (!summary || summary.start !== start || summary.end !== end || summary.allowCostMargin !== allowCostMargin) {
    return <div role="status" className="pb-page text-sm text-content-muted">{tLang('common.loading')}</div>;
  }
  const {
    sold, activeCount, cancelledCount, grossSalesPaise, totalDiscountsPaise, taxableSalesPaise, cgstPaise,
    sgstPaise, igstPaise, totalTaxPaise, grandTotalPaise, totalCollectedPaise, outstandingPaise, paymentMethodMap,
    rateWiseList, hsnList, estimatedCogsPaise, itemsWithCostCount,
  } = summary;
  const days = Math.max(1, 1 + (Date.parse(end) - Date.parse(start)) / 86400000);
  const suggested = (p: Product) => reorderQuantity(p.stockQuantity, p.lowStockThreshold ?? 5, sold.get(p.id!) ?? 0, days, coverage);
  const dormant = inventory.filter(p => p.stockQuantity > 0 && !sold.has(p.id!) &&
    (!p.createdAt || localDay(new Date(p.createdAt)) <= start));
  const stockValue = (p: Product) => Math.round(p.stockQuantity * (p.costPricePaise ?? (p.costPrice ?? 0) * 100));
  if (allowCostMargin) dormant.sort((a, b) => stockValue(b) - stockValue(a));
  const lowStockItems = inventory.filter(p => p.stockQuantity <= (p.lowStockThreshold ?? 5) || suggested(p) > 0);
  const page = Math.min(reorderPage, Math.max(0, Math.ceil(lowStockItems.length / 15) - 1));
  const pageItems = lowStockItems.slice(page * 15, page * 15 + 15);
  const completeCost = summary.costLines > 0 && summary.costLines === itemsWithCostCount;
  const grossProfitPaise = taxableSalesPaise - estimatedCogsPaise;
  const grossMarginPct = taxableSalesPaise > 0 ? Math.round((grossProfitPaise / taxableSalesPaise) * 1000) / 10 : 0;

  // Export report to CSV
  const handleExportGstCsv = () => {
    const headers = ['GST Rate (%)', 'Taxable Amount (₹)', 'CGST (₹)', 'SGST (₹)', 'IGST (₹)', 'Total Tax (₹)'];
    const rows = rateWiseList.map((r) => [
      `${r.rate}%`,
      formatPaiseToRupeeString(r.taxablePaise),
      formatPaiseToRupeeString(r.cgstPaise),
      formatPaiseToRupeeString(r.sgstPaise),
      formatPaiseToRupeeString(r.igstPaise),
      formatPaiseToRupeeString(r.totalTaxPaise),
    ]);

    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    downloadFile(csv, `GST_Summary_Report_${new Date().toLocaleDateString('sv-SE')}.csv`, 'text/csv');
  };

  // Export GSTR-1 B2B / B2CS / HSN CSV
  const handleExportGstr1Csv = async () => {
    const headers = [
      'Section',
      'Invoice Number',
      'Date',
      'Customer Name',
      'Customer GSTIN',
      'Place of Supply',
      'HSN/SAC',
      'GST Rate (%)',
      'Qty',
      'Taxable (₹)',
      'CGST (₹)',
      'SGST (₹)',
      'IGST (₹)',
      'Invoice Total (₹)',
    ];
    setExporting(true);
    try {
      const parts = [new Blob([headers.join(',')])];
      let rows: string[][] = [];
      const flush = () => {
        if (!rows.length) return;
        parts.push(new Blob(['\r\n' + rows.map(row => row.join(',')).join('\r\n')]));
        rows = [];
      };
      await eachPosting(start, end, inv => {
        if (inv.status === 'cancelled') return;
        const section = inv.status === 'return' ? 'CREDIT_NOTE' : inv.customerGstin && inv.customerGstin.trim().length === 15 ? 'B2B' : 'B2CS';
        (inv.items || []).forEach((it) => {
          rows.push([
            section,
            inv.invoiceNumber,
            inv.date,
            `"${(inv.customerName || 'Walk-in').replace(/"/g, '""')}"`,
            inv.customerGstin || '',
            `"${(inv.placeOfSupply || '').replace(/"/g, '""')}"`,
            it.hsnSac || '',
            String(it.gstRate),
            String(it.quantity),
            formatPaiseToRupeeString(it.taxablePaise),
            formatPaiseToRupeeString(it.cgstPaise),
            formatPaiseToRupeeString(it.sgstPaise),
            formatPaiseToRupeeString(it.igstPaise),
            formatPaiseToRupeeString(it.lineTotalPaise),
          ]);
          if (rows.length >= 1000) flush();
        });
      });
      flush();
      const csv = new Blob(parts, { type: 'text/csv' });
      downloadFile(csv, `GSTR1_Data_${new Date().toLocaleDateString('sv-SE')}.csv`, 'text/csv');
    } catch {
      showToast(tLang('common.error'), 'error');
    } finally {
      setExporting(false);
    }
  };
  return (
    <div className="pb-page pb-20 sm:pb-8">
      {/* Date Filter Bar */}
      <div className="report-actions pb-card p-3 sm:p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto text-xs pb-0.5 no-scrollbar">
          <Calendar className="w-4 h-4 text-content-muted mr-1 shrink-0" />
          {[
            { id: 'today', label: tLang('invoices.today') },
            { id: '7days', label: tLang('invoices.last_7_days') },
            { id: 'this_month', label: tLang('reports.this_month') },
            { id: 'custom', label: tLang('reports.custom_range') },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setPeriod(tab.id as any)}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-all shrink-0 whitespace-nowrap ${period === tab.id
                  ? 'bg-accent text-accent-text shadow-sm'
                  : 'bg-surface-subtle text-content-muted hover:text-content hover:bg-border/60'
                }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {period === 'custom' && (
          <div className="flex flex-wrap items-center gap-2 text-xs pb-0.5">
            <Input
              type="date"
              aria-label={tLang('reports.from_date')}
                max={endDate}
                value={startDate}
              onChange={(e) => e.target.value && e.target.validity.valid && setStartDate(e.target.value)}
              className="h-8 text-xs shrink-0"
            />
            <span className="text-neutral-400 shrink-0">–</span>
            <Input
              type="date"
              aria-label={tLang('reports.to_date')}
                min={startDate}
                value={endDate}
              onChange={(e) => e.target.value && e.target.validity.valid && setEndDate(e.target.value)}
              className="h-8 text-xs shrink-0"
            />
          </div>
        )}

        <div className="flex items-center gap-2 overflow-x-auto pb-0.5 sm:pb-0 no-scrollbar">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsDayCloseOpen(true)}
            className="flex items-center gap-1.5 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 bg-emerald-50/50 dark:bg-emerald-950/20 hover:bg-emerald-100 shrink-0 whitespace-nowrap"
            title={tLang('ui.daily_cash_drawer_reconciliation_galla_report')}
          >
            <Banknote className="w-3.5 h-3.5 text-emerald-600" />
            <span>{tLang('reports.day_close')}</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportGstCsv}
            className="flex items-center gap-1.5 shrink-0 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{tLang('ui.export_gst_csv')}</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            disabled={exporting} onClick={handleExportGstr1Csv}
            className="flex items-center gap-1.5 shrink-0 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{tLang('ui.export_gstr_1_csv')}</span>
          </Button>
        </div>
      </div>

      {/* Revenue & Tax Summary Cards */}
      <div className="summary-pairs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="pb-kpi">
          <span className="pb-label">{tLang('reports.net_revenue')}</span>
          <div className="text-xl sm:text-2xl font-bold text-accent mt-1 tabular-nums">
            {formatCurrency(grandTotalPaise)}
            {summary.refunds > 0 && <div className="text-xs font-normal">{tLang('reports.gross_sales')} {formatCurrency(grandTotalPaise + summary.refunds)} · {tLang('ui.partial_return_credit_note')} {formatCurrency(-summary.refunds)}</div>}
          </div>
          <span className="text-[11px] text-neutral-400 block mt-0.5">
            {activeCount} {tLang('nav.invoices').toLowerCase()} {cancelledCount > 0 ? `(${cancelledCount} ${tLang('invoices.cancelled').toLowerCase()})` : ''}
          </span>
        </div>

        <div className="bg-surface-raised border border-border rounded-xl p-4 shadow-sm">
          <span className="text-xs text-neutral-500 font-medium">{tLang('reports.taxable_sales')}</span>
          <div className="text-xl sm:text-2xl font-bold text-content mt-1">
            {formatCurrency(taxableSalesPaise)}
          </div>
          <span className="text-[11px] text-neutral-400 block mt-0.5">
            {tLang('pos.taxable_amount')}
          </span>
        </div>

        <div className="bg-surface-raised border border-border rounded-xl p-4 shadow-sm">
          <span className="text-xs text-neutral-500 font-medium">{tLang('reports.total_gst')}</span>
          <div className="text-xl sm:text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">
            {formatCurrency(totalTaxPaise)}
          </div>
          <span className="text-[11px] text-neutral-400 block mt-0.5">
            CGST+SGST: {formatCurrency(cgstPaise + sgstPaise)} {tLang('ui.igst')} {formatCurrency(igstPaise)}
            {inputGstPaise > 0 ? ` • Input ITC: ${formatCurrency(inputGstPaise)} (Net: ${formatCurrency(Math.max(0, totalTaxPaise - inputGstPaise))})` : ''}
          </span>
        </div>

        <div className="bg-surface-raised border border-border rounded-xl p-4 shadow-sm">
          <span className="text-xs text-neutral-500 font-medium">{tLang('ui.collected')}</span>
          <div className="text-xl sm:text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
            {formatCurrency(totalCollectedPaise)}
          </div>
          <span className="text-[11px] text-rose-500 block mt-0.5">
            {tLang('ui.outstanding')}: {formatCurrency(outstandingPaise)}
          </span>
        </div>
      </div>

      {/* GST Collection Breakdown by Rate */}
      <div className="bg-surface-raised border border-border rounded-xl p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-border">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-brand-700 dark:text-brand-400" />
            <h3 className="font-semibold text-sm text-content">
              {tLang('reports.rate_breakdown')}
            </h3>
          </div>
          <span className="text-xs text-neutral-400">{tLang('ui.gstr_summary')}</span>
        </div>

        {rateWiseList.length === 0 ? (
          <div className="p-8 text-center text-xs text-neutral-400">
            {tLang('common.no_records')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#FAF8F5] dark:bg-neutral-850 border-b border-border text-content-muted font-semibold">
                  <th className="p-2.5">{tLang('product.gst_rate')}</th>
                  <th className="p-2.5 text-right">{tLang('reports.taxable_sales')}</th>
                  <th className="p-2.5 text-right">CGST</th>
                  <th className="p-2.5 text-right">SGST</th>
                  <th className="p-2.5 text-right">{tLang('pos.igst')}</th>
                  <th className="p-2.5 text-right">{tLang('reports.total_gst')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rateWiseList.map((r) => (
                  <tr key={r.rate}>
                    <td className="p-2.5 font-bold">{r.rate}%</td>
                    <td className="p-2.5 text-right">{formatCurrency(r.taxablePaise)}</td>
                    <td className="p-2.5 text-right">{formatCurrency(r.cgstPaise)}</td>
                    <td className="p-2.5 text-right">{formatCurrency(r.sgstPaise)}</td>
                    <td className="p-2.5 text-right">{formatCurrency(r.igstPaise)}</td>
                    <td className="p-2.5 text-right font-bold text-content">
                      {formatCurrency(r.totalTaxPaise)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-surface-subtle font-bold border-t border-border-strong">
                  <td className="p-2.5">{tLang('common.total')}</td>
                  <td className="p-2.5 text-right">{formatCurrency(taxableSalesPaise)}</td>
                  <td className="p-2.5 text-right">{formatCurrency(cgstPaise)}</td>
                  <td className="p-2.5 text-right">{formatCurrency(sgstPaise)}</td>
                  <td className="p-2.5 text-right">{formatCurrency(igstPaise)}</td>
                  <td className="p-2.5 text-right text-accent">
                    {formatCurrency(totalTaxPaise)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {allowCostMargin && losses && losses.start === start && losses.end === end && losses.rows.length > 0 && (
        <details className="pb-card p-4 text-sm">
          <summary className="cursor-pointer font-semibold">{tLang('loss.title')} · {tLang('loss.value')} {formatCurrency(losses.total)}</summary>
          {losses.missing > 0 && <p className="mt-2 text-xs text-content-muted">{tLang('loss.unknown')} · {losses.missing}</p>}
          {losses.rows.slice(lossPage * 20, lossPage * 20 + 20).map(([key, row]) => (
            <div key={key} className="mt-2 flex items-center gap-3 border-t border-border pt-2 tabular-nums">
              <span className="min-w-0 flex-1 break-words">{row.name}</span>
              <span>{Number(row.quantity.toFixed(4))} {key.slice(key.indexOf(':') + 1)}</span>
              <strong>{row.missing && !row.cost ? '—' : formatCurrency(row.cost)}</strong>
            </div>
          ))}
          {(lossPage > 0 || losses.rows.length > 20) && <div className="mt-3 flex justify-between">
            <Button size="xs" disabled={!lossPage} onClick={() => setLossPage(lossPage - 1)}>{tLang('ui.previous')}</Button>
            <Button size="xs" disabled={(lossPage + 1) * 20 >= losses.rows.length} onClick={() => setLossPage(lossPage + 1)}>{tLang('ui.next')}</Button>
          </div>}
        </details>
      )}
      <div key={'brief-' + start + end} className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
        {inventory.length > 0 && <Briefing title={tLang('catalog.dormant')} rows={dormant}
          value={p => [p.stockQuantity.toLocaleString(document.documentElement.lang, { maximumFractionDigits: 4 }), p.unit,
            allowCostMargin && stockValue(p) > 0 ? '? ' + formatCurrency(stockValue(p)) : ''].join(' ')} />}
        {allowCostMargin && <Briefing title={tLang('brief.loss')} rows={summary.shortfalls}
          value={row => formatCurrency(row.amount)} />}
        <Briefing title={tLang('brief.visit')} rows={summary.forecasts}
          value={row => new Date(row.date! + 'T00:00:00').toLocaleDateString(document.documentElement.lang, { dateStyle: 'medium' })} />
      </div>
      <DocumentJournal key={start + end} start={start} end={end} />

      {/* HSN / SAC Wise GST Summary */}
      <div className="bg-surface-raised border border-border rounded-xl p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-border">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-brand-700 dark:text-brand-400" />
            <h3 className="font-semibold text-sm text-content">
              {tLang('ui.hsn_sac_wise_summary_gstr_1_table_12')}
            </h3>
          </div>
          <span className="text-[11px] text-amber-700 dark:text-amber-400 font-medium">
            {tLang('ui.confirm_with_your_ca_or_tax_authority_before')}
          </span>
        </div>

        {hsnList.length === 0 ? (
          <div className="p-6 text-center text-xs text-neutral-400">
            {tLang('common.no_records')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#FAF8F5] dark:bg-neutral-850 border-b border-border text-content-muted font-semibold">
                  <th className="p-2.5">HSN/SAC</th>
                  <th className="p-2.5 text-center">GST %</th>
                  <th className="p-2.5 text-right">{tLang('ui.qty')}</th>
                  <th className="p-2.5 text-right">{tLang('ui.taxable_1')}</th>
                  <th className="p-2.5 text-right">CGST</th>
                  <th className="p-2.5 text-right">SGST</th>
                  <th className="p-2.5 text-right">{tLang('pos.igst')}</th>
                  <th className="p-2.5 text-right">{tLang('ui.total_value')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {hsnList.map((row) => (
                  <tr key={`${row.hsn}-${row.gstRate}`}>
                    <td className="p-2.5 font-mono font-semibold text-content">{row.hsn}</td>
                    <td className="p-2.5 text-center">{row.gstRate}%</td>
                    <td className="p-2.5 text-right tabular-nums">{row.qty}</td>
                    <td className="p-2.5 text-right tabular-nums">{formatCurrency(row.taxablePaise)}</td>
                    <td className="p-2.5 text-right tabular-nums">{formatCurrency(row.cgstPaise)}</td>
                    <td className="p-2.5 text-right tabular-nums">{formatCurrency(row.sgstPaise)}</td>
                    <td className="p-2.5 text-right tabular-nums">{formatCurrency(row.igstPaise)}</td>
                    <td className="p-2.5 text-right font-bold tabular-nums text-content">
                      {formatCurrency(row.totalValuePaise)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Payment Modes Collected */}
      <div className="bg-surface-raised border border-border rounded-xl p-4 shadow-sm space-y-3">
        <h3 className="font-semibold text-sm text-content pb-2 border-b border-border">
          {tLang('reports.payment_breakdown')}
        </h3>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="p-3 rounded-lg border border-border bg-neutral-50/60 dark:bg-neutral-850">
            <span className="text-[11px] text-neutral-500 block">{tLang('pay.cash')}</span>
            <div className="font-bold text-sm text-content mt-0.5">
              {formatCurrency(paymentMethodMap.cash)}
            </div>
          </div>

          <div className="p-3 rounded-lg border border-border bg-neutral-50/60 dark:bg-neutral-850">
            <span className="text-[11px] text-neutral-500 block">{tLang('pay.upi')}</span>
            <div className="font-bold text-sm text-content mt-0.5">
              {formatCurrency(paymentMethodMap.upi)}
            </div>
          </div>

          <div className="p-3 rounded-lg border border-border bg-neutral-50/60 dark:bg-neutral-850">
            <span className="text-[11px] text-neutral-500 block">{tLang('pay.card')}</span>
            <div className="font-bold text-sm text-content mt-0.5">
              {formatCurrency(paymentMethodMap.card)}
            </div>
          </div>

          <div className="p-3 rounded-lg border border-border bg-neutral-50/60 dark:bg-neutral-850">
            <span className="text-[11px] text-neutral-500 block">{tLang('pay.netbanking')}</span>
            <div className="font-bold text-sm text-content mt-0.5">
              {formatCurrency(paymentMethodMap.bank_transfer)}
            </div>
          </div>

          <div className="p-3 rounded-lg border border-border bg-neutral-50/60 dark:bg-neutral-850">
            <span className="text-[11px] text-neutral-500 block">{tLang('pay.credit')}</span>
            <div className="font-bold text-sm text-rose-600 dark:text-rose-400 mt-0.5">
              {formatCurrency(paymentMethodMap.credit)}
            </div>
          </div>
        </div>
      </div>

      {/* Profit Margin & Low-Stock Reorder Intelligence */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {allowCostMargin && (
          <div className="bg-surface-raised border border-border rounded-xl p-4 shadow-sm space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-sm text-content flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-emerald-600" />
                <span>{tLang('ui.estimated_gross_profit_margin')}</span>
              </h3>
              <span className="text-[11px] text-neutral-500">{itemsWithCostCount}/{summary.costLines} {tLang('ui.cost_tracked_lines')}</span>
            </div>
            <div className="flex items-baseline gap-3 pt-1">
              <span className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {completeCost ? formatCurrency(grossProfitPaise) : tLang('ui.not_available')}
              </span>
              <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300">
                {completeCost && taxableSalesPaise > 0 ? grossMarginPct + tLang('ui.margin') : '—'}
              </span>
            </div>
            <p className="text-[11px] text-neutral-500">
              {tLang('ui.taxable_sales')}{formatCurrency(taxableSalesPaise)}{tLang('ui.minus_cogs')}{completeCost ? formatCurrency(estimatedCogsPaise) : '—'}{tLang('ui.expenses')} {formatCurrency(operatingExpensesPaise)} • <strong>{tLang('ui.net_profit')} {completeCost ? formatCurrency(grossProfitPaise - operatingExpensesPaise) : tLang('ui.not_available')}</strong>
            </p>
            <div className="pt-2 border-t border-border">
              {!showExpenseForm ? (
                <button
                  type="button"
                  onClick={() => setShowExpenseForm(true)}
                  className="text-xs font-semibold text-brand-700 dark:text-brand-400 hover:underline flex items-center gap-1"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>{tLang('ui.record_expense_rent_electricity_salary')}</span>
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <select
                    value={expenseCategory}
                    onChange={(e) => setExpenseCategory(e.target.value)}
                    className="h-8 px-2 rounded border border-border-strong bg-surface-raised text-content"
                  >
                    <option value="Shop Rent">{tLang('ui.shop_rent')}</option>
                    <option value="Electricity">{tLang('ui.electricity')}</option>
                    <option value="Staff Salary">{tLang('ui.staff_salary')}</option>
                    <option value="Transport / Freight">{tLang('ui.transport_freight')}</option>
                    <option value="Tea & Petty Cash">{tLang('ui.tea_petty_cash')}</option>
                    <option value="Other Expense">{tLang('ui.other_expense')}</option>
                  </select>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    placeholder={tLang('ui.amount_1')}
                    value={expenseAmountRupees}
                    onChange={(e) => setExpenseAmountRupees(e.target.value)}
                    className="w-24 h-8 px-2 rounded border border-border-strong bg-surface-raised text-content"
                  />
                  <Button
                    size="xs"
                    onClick={async () => {
                      const amtPaise = parseRupeesToPaise(expenseAmountRupees || 0);
                      if (amtPaise <= 0) return;
                      const now = new Date();
                      await db.cashMovements.add({
                        type: 'out',
                        amountPaise: amtPaise,
                        reason: expenseCategory,
                        date: now.toLocaleDateString('sv-SE'),
                        createdAt: now.toISOString(),
                      });
                      setExpenseAmountRupees('');
                      setShowExpenseForm(false);
                    }}
                  >
                    {tLang('ui.save')}
                  </Button>
                  <Button size="xs" variant="ghost" onClick={() => setShowExpenseForm(false)}>{tLang('btn.cancel')}</Button>
                </div>
              )}
            </div>
          </div>
        )}

        <div className="bg-surface-raised border border-border rounded-xl p-4 shadow-sm space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-sm text-content">
              {tLang('ui.low_stock_reorder_list')}{lowStockItems.length})
            </h3>
            {lowStockItems.length > 0 && (
              <Button
                size="xs"
                variant="outline"
                disabled={!pageItems.some(p => suggested(p) > 0)}
                onClick={() => {
                  const text = [
                    tLang('stock.suggested') + ' · ' + coverage + ' ' + tLang('stock.days'),
                    ...pageItems.filter(p => suggested(p) > 0)
                      .map(p => p.name + ' · ' + suggested(p) + ' ' + p.unit),
                  ].join('\n');
                  window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
                }}
                className="gap-1 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800"
              >
                <Share2 className="w-3 h-3" />
                <span>{tLang('ui.whatsapp_reorder')}</span>
              </Button>
            )}
          </div>
          {inventory.length > 0 && <>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label className="flex gap-2 items-center">{tLang('stock.days')}
                <select value={coverage} onChange={e => { setCoverage(Number(e.target.value)); setReorderPage(0); }}
                  className="rounded-md border border-border bg-surface-raised px-3 py-2">
                  {[3, 7, 14, 30].map(n => <option key={n}>{n}</option>)}
                </select>
              </label>
              {lowStockItems.length > 15 && <>
                <Button size="xs" variant="outline" disabled={!page} onClick={() => setReorderPage(page - 1)}>{tLang('ui.previous')}</Button>
                <span>{page + 1} / {Math.ceil(lowStockItems.length / 15)}</span>
                <Button size="xs" variant="outline" disabled={(page + 1) * 15 >= lowStockItems.length} onClick={() => setReorderPage(page + 1)}>{tLang('ui.next')}</Button>
              </>}
            </div>
            <p className="text-xs text-content-muted">{tLang('stock.formula')}</p>
          </>}
          {lowStockItems.length === 0 ? (
            <p className="text-xs text-neutral-400 py-2">{tLang('ui.all_active_inventory_items_are_above_reorder')}</p>
          ) : (
            <div className="max-h-32 overflow-y-auto divide-y divide-border text-xs">
              {pageItems.map((p) => (
                <div key={p.id} className="py-1.5 flex flex-wrap gap-1 items-center justify-between">
                  <span className="font-medium text-content truncate">{p.name}</span>
                  <span className="font-bold text-rose-600 dark:text-rose-400 break-words">
                    {p.stockQuantity} {p.unit} · <span className="text-accent">{tLang('stock.suggested')} {suggested(p)} {p.unit}</span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <DayCloseModal
        isOpen={isDayCloseOpen}
        onClose={() => setIsDayCloseOpen(false)}
      />
    </div>
  );
};

function Briefing<T extends { name: string }>({ title, rows, value }: {
  title: string; rows: T[]; value: (row: T) => string;
}) {
  const { t } = useTranslation();
  const [index, setIndex] = useState(0);
  const page = Math.min(index, Math.max(0, Math.ceil(rows.length / 5) - 1));
  return <details className="pb-card min-w-0 p-4 text-sm">
    <summary className="cursor-pointer font-semibold">{title} ({rows.length})</summary>
    {!rows.length && <p className="pt-3 text-content-muted">{t('common.no_records')}</p>}
    {rows.slice(page * 5, page * 5 + 5).map((row, i) =>
      <div key={i} className="flex flex-wrap justify-between gap-2 border-b border-border py-3">
        <span className="min-w-0 break-words">{row.name}</span>
        <strong className="tabular-nums">{value(row)}</strong>
      </div>)}
    {rows.length > 5 && <div className="mt-3 flex flex-wrap justify-between gap-2">
      <Button size="sm" disabled={!page} onClick={() => setIndex(page - 1)}>{t('ui.previous')}</Button>
      <Button size="sm" disabled={(page + 1) * 5 >= rows.length} onClick={() => setIndex(page + 1)}>{t('ui.next')}</Button>
    </div>}
  </details>;
}
