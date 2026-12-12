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

export const ReportsView: React.FC = () => {
  const { t: tLang } = useTranslation();
  const { currentUser } = useAuth();
  const [isDayCloseOpen, setIsDayCloseOpen] = useState(false);
  const [period, setPeriod] = useState<'today' | '7days' | 'this_month' | 'custom'>('this_month');
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(1); // 1st of current month
    return d.toISOString().split('T')[0];
  });
  const [endDate, setEndDate] = useState(() => new Date().toISOString().split('T')[0]);

  const invoices = useLiveQuery(async () => {
    const today = new Date().toISOString().split('T')[0];
    let start = startDate;
    let end = endDate;

    if (period === 'today') {
      return db.invoices.where('date').equals(today).toArray();
    } else if (period === '7days') {
      const d = new Date();
      d.setDate(d.getDate() - 7);
      start = d.toISOString().split('T')[0];
      end = today;
    } else if (period === 'this_month') {
      const startOfMonth = new Date();
      startOfMonth.setDate(1);
      start = startOfMonth.toISOString().split('T')[0];
      end = today;
    }

    return db.invoices.where('date').between(start, end, true, true).toArray();
  }, [period, startDate, endDate]) || [];

  const purchases = useLiveQuery(async () => {
    const today = new Date().toISOString().split('T')[0];
    if (period === 'today') {
      return db.purchaseEntries.where('date').equals(today).toArray();
    }
    return db.purchaseEntries.toArray();
  }, [period]) || [];

  const inputGstPaise = purchases.reduce((acc, p) => acc + (p.taxTotalPaise || 0), 0);

  const expensesOut = useLiveQuery(async () => {
    const all = await db.cashMovements.where('type').equals('out').toArray();
    return all;
  }, []) || [];
  const operatingExpensesPaise = expensesOut.reduce((acc, m) => acc + (m.amountPaise || 0), 0);

  const [expenseCategory, setExpenseCategory] = useState('Shop Rent');
  const [expenseAmountRupees, setExpenseAmountRupees] = useState('');
  const [showExpenseForm, setShowExpenseForm] = useState(false);

  const productsList = useLiveQuery(() => db.products.toArray(), []) || [];
  const productCostMap = new Map<number, number>();
  productsList.forEach((p) => {
    if (p.id && (p.costPricePaise || p.costPrice)) {
      productCostMap.set(p.id, p.costPricePaise ?? Math.round((p.costPrice || 0) * 100));
    }
  });
  const lowStockItems = productsList.filter(
    (p) => p.isActive && p.trackInventory && p.stockQuantity <= (p.lowStockThreshold ?? 5)
  );

  // Filter invoices for report period (guards against boundary checks)
  const reportInvoices = invoices.filter((inv) => {
    if (period === 'today') {
      const today = new Date().toISOString().split('T')[0];
      return inv.date === today;
    } else if (period === '7days') {
      const d = new Date();
      d.setDate(d.getDate() - 7);
      return inv.date >= d.toISOString().split('T')[0];
    } else if (period === 'this_month') {
      const startOfMonth = new Date();
      startOfMonth.setDate(1);
      return inv.date >= startOfMonth.toISOString().split('T')[0];
    } else {
      return inv.date >= startDate && inv.date <= endDate;
    }
  });

  const activeInvoices = reportInvoices.filter((inv) => inv.status !== 'cancelled');
  const cancelledInvoices = reportInvoices.filter((inv) => inv.status === 'cancelled');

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

  activeInvoices.forEach((inv) => {
    grossSalesPaise += inv.subtotalGrossPaise;
    totalDiscountsPaise += inv.totalDiscountPaise;
    taxableSalesPaise += inv.taxableTotalPaise;
    cgstPaise += inv.cgstTotalPaise;
    sgstPaise += inv.sgstTotalPaise;
    igstPaise += inv.igstTotalPaise;
    totalTaxPaise += inv.taxTotalPaise;
    grandTotalPaise += inv.grandTotalPaise;
    totalCollectedPaise += inv.totalPaidPaise;
    outstandingPaise += inv.balanceDuePaise;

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
  });

  const rateWiseList = Array.from(rateWiseMap.entries())
    .map(([rate, vals]) => ({ rate, ...vals }))
    .sort((a, b) => a.rate - b.rate);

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

  activeInvoices.forEach((inv) => {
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
    });
  });

  const hsnList = Array.from(hsnMap.values()).sort((a, b) => a.hsn.localeCompare(b.hsn));

  // Gross Profit & Margin calculation (for Owner/Manager with cost-price permission)
  const allowCostMargin = canViewCostPrice(currentUser?.role);
  let estimatedCogsPaise = 0;
  let itemsWithCostCount = 0;
  if (allowCostMargin) {
    activeInvoices.forEach((inv) => {
      (inv.items || []).forEach((it) => {
        if (it.productId && productCostMap.has(it.productId)) {
          estimatedCogsPaise += Math.round((productCostMap.get(it.productId) || 0) * it.quantity);
          itemsWithCostCount++;
        }
      });
    });
  }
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
    downloadFile(csv, `GST_Summary_Report_${new Date().toISOString().split('T')[0]}.csv`, 'text/csv');
  };

  // Export GSTR-1 B2B / B2CS / HSN CSV
  const handleExportGstr1Csv = () => {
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
    const rows: string[][] = [];
    activeInvoices.forEach((inv) => {
      const section = inv.customerGstin && inv.customerGstin.trim().length === 15 ? 'B2B' : 'B2CS';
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
      });
    });
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    downloadFile(csv, `GSTR1_Data_${new Date().toISOString().split('T')[0]}.csv`, 'text/csv');
  };

  if (!canViewReports(currentUser?.role)) {
    return (
      <div className="max-w-lg mx-auto mt-12 p-6 rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/60 dark:bg-amber-950/20 text-center space-y-2">
        <ShieldAlert className="w-8 h-8 mx-auto text-amber-600 dark:text-amber-400" />
        <h3 className="font-bold text-sm text-neutral-900 dark:text-neutral-100">Access Restricted</h3>
        <p className="text-xs text-neutral-600 dark:text-neutral-400">
          Only Manager or Owner roles can view financial and GST reports. Switch user in Settings &gt; Security &amp; PIN.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4 max-w-7xl mx-auto pb-20 sm:pb-8">
      {/* Date Filter Bar */}
      <div className="bg-white dark:bg-neutral-900 p-2.5 sm:p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto text-xs pb-0.5 no-scrollbar">
          <Calendar className="w-4 h-4 text-neutral-400 mr-1 shrink-0" />
          {[
            { id: 'today', label: tLang('invoices.today') },
            { id: '7days', label: tLang('invoices.last_7_days') },
            { id: 'this_month', label: tLang('reports.this_month') },
            { id: 'custom', label: tLang('reports.custom_range') },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setPeriod(tab.id as any)}
              className={`px-3 py-1.5 rounded-lg font-medium transition-all shrink-0 whitespace-nowrap ${period === tab.id
                  ? 'bg-[#162d24] text-white shadow-xs font-semibold'
                  : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200'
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
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="h-8 text-xs shrink-0"
            />
            <span className="text-neutral-400 shrink-0">to</span>
            <Input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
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
            title="Daily Cash Drawer Reconciliation & Galla Report"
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
            <span>Export GST CSV</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportGstr1Csv}
            className="flex items-center gap-1.5 shrink-0 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export GSTR-1 CSV</span>
          </Button>
        </div>
      </div>

      {/* Revenue & Tax Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 shadow-xs">
          <span className="text-xs text-neutral-500 font-medium">{tLang('reports.net_revenue')}</span>
          <div className="text-xl sm:text-2xl font-bold text-[#162d24] dark:text-emerald-400 mt-1">
            {formatCurrency(grandTotalPaise)}
          </div>
          <span className="text-[11px] text-neutral-400 block mt-0.5">
            {activeInvoices.length} {tLang('nav.invoices').toLowerCase()} {cancelledInvoices.length > 0 ? `(${cancelledInvoices.length} ${tLang('invoices.cancelled').toLowerCase()})` : ''}
          </span>
        </div>

        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 shadow-xs">
          <span className="text-xs text-neutral-500 font-medium">{tLang('reports.taxable_sales')}</span>
          <div className="text-xl sm:text-2xl font-bold text-neutral-900 dark:text-neutral-100 mt-1">
            {formatCurrency(taxableSalesPaise)}
          </div>
          <span className="text-[11px] text-neutral-400 block mt-0.5">
            {tLang('pos.taxable_amount')}
          </span>
        </div>

        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 shadow-xs">
          <span className="text-xs text-neutral-500 font-medium">{tLang('reports.total_gst')}</span>
          <div className="text-xl sm:text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">
            {formatCurrency(totalTaxPaise)}
          </div>
          <span className="text-[11px] text-neutral-400 block mt-0.5">
            CGST+SGST: {formatCurrency(cgstPaise + sgstPaise)} • IGST: {formatCurrency(igstPaise)}
            {inputGstPaise > 0 ? ` • Input ITC: ${formatCurrency(inputGstPaise)} (Net: ${formatCurrency(Math.max(0, totalTaxPaise - inputGstPaise))})` : ''}
          </span>
        </div>

        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 shadow-xs">
          <span className="text-xs text-neutral-500 font-medium">{tLang('reports.cash_collected')}</span>
          <div className="text-xl sm:text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
            {formatCurrency(totalCollectedPaise)}
          </div>
          <span className="text-[11px] text-rose-500 block mt-0.5">
            {tLang('reports.credit_issued')}: {formatCurrency(outstandingPaise)}
          </span>
        </div>
      </div>

      {/* GST Collection Breakdown by Rate */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-neutral-100 dark:border-neutral-800">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-brand-700 dark:text-brand-400" />
            <h3 className="font-semibold text-sm text-neutral-900 dark:text-neutral-100">
              {tLang('reports.rate_breakdown')}
            </h3>
          </div>
          <span className="text-xs text-neutral-400">GSTR Summary</span>
        </div>

        {rateWiseList.length === 0 ? (
          <div className="p-8 text-center text-xs text-neutral-400">
            {tLang('common.no_records')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#FAF8F5] dark:bg-neutral-850 border-b border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 font-semibold">
                  <th className="p-2.5">{tLang('product.gst_rate')}</th>
                  <th className="p-2.5 text-right">{tLang('reports.taxable_sales')}</th>
                  <th className="p-2.5 text-right">CGST</th>
                  <th className="p-2.5 text-right">SGST</th>
                  <th className="p-2.5 text-right">IGST</th>
                  <th className="p-2.5 text-right">{tLang('reports.total_gst')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                {rateWiseList.map((r) => (
                  <tr key={r.rate}>
                    <td className="p-2.5 font-bold">{r.rate}%</td>
                    <td className="p-2.5 text-right">{formatCurrency(r.taxablePaise)}</td>
                    <td className="p-2.5 text-right">{formatCurrency(r.cgstPaise)}</td>
                    <td className="p-2.5 text-right">{formatCurrency(r.sgstPaise)}</td>
                    <td className="p-2.5 text-right">{formatCurrency(r.igstPaise)}</td>
                    <td className="p-2.5 text-right font-bold text-neutral-900 dark:text-neutral-100">
                      {formatCurrency(r.totalTaxPaise)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-neutral-50 dark:bg-neutral-850 font-bold border-t border-neutral-300 dark:border-neutral-700">
                  <td className="p-2.5">{tLang('common.total')}</td>
                  <td className="p-2.5 text-right">{formatCurrency(taxableSalesPaise)}</td>
                  <td className="p-2.5 text-right">{formatCurrency(cgstPaise)}</td>
                  <td className="p-2.5 text-right">{formatCurrency(sgstPaise)}</td>
                  <td className="p-2.5 text-right">{formatCurrency(igstPaise)}</td>
                  <td className="p-2.5 text-right text-[#162d24] dark:text-emerald-400">
                    {formatCurrency(totalTaxPaise)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {/* HSN / SAC Wise GST Summary */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-neutral-100 dark:border-neutral-800">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-brand-700 dark:text-brand-400" />
            <h3 className="font-semibold text-sm text-neutral-900 dark:text-neutral-100">
              HSN / SAC Wise Summary (GSTR-1 Table 12)
            </h3>
          </div>
          <span className="text-[11px] text-amber-700 dark:text-amber-400 font-medium">
            Confirm with your CA or tax authority before filing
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
                <tr className="bg-[#FAF8F5] dark:bg-neutral-850 border-b border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 font-semibold">
                  <th className="p-2.5">HSN/SAC</th>
                  <th className="p-2.5 text-center">GST %</th>
                  <th className="p-2.5 text-right">Qty</th>
                  <th className="p-2.5 text-right">Taxable</th>
                  <th className="p-2.5 text-right">CGST</th>
                  <th className="p-2.5 text-right">SGST</th>
                  <th className="p-2.5 text-right">IGST</th>
                  <th className="p-2.5 text-right">Total Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                {hsnList.map((row) => (
                  <tr key={`${row.hsn}-${row.gstRate}`}>
                    <td className="p-2.5 font-mono font-semibold text-neutral-900 dark:text-neutral-100">{row.hsn}</td>
                    <td className="p-2.5 text-center">{row.gstRate}%</td>
                    <td className="p-2.5 text-right tabular-nums">{row.qty}</td>
                    <td className="p-2.5 text-right tabular-nums">{formatCurrency(row.taxablePaise)}</td>
                    <td className="p-2.5 text-right tabular-nums">{formatCurrency(row.cgstPaise)}</td>
                    <td className="p-2.5 text-right tabular-nums">{formatCurrency(row.sgstPaise)}</td>
                    <td className="p-2.5 text-right tabular-nums">{formatCurrency(row.igstPaise)}</td>
                    <td className="p-2.5 text-right font-bold tabular-nums text-neutral-900 dark:text-neutral-100">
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
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 shadow-xs space-y-3">
        <h3 className="font-semibold text-sm text-neutral-900 dark:text-neutral-100 pb-2 border-b border-neutral-100 dark:border-neutral-800">
          {tLang('reports.payment_breakdown')}
        </h3>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-850">
            <span className="text-[11px] text-neutral-500 block">{tLang('pay.cash')}</span>
            <div className="font-bold text-sm text-neutral-900 dark:text-neutral-100 mt-0.5">
              {formatCurrency(paymentMethodMap.cash)}
            </div>
          </div>

          <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-850">
            <span className="text-[11px] text-neutral-500 block">{tLang('pay.upi')}</span>
            <div className="font-bold text-sm text-neutral-900 dark:text-neutral-100 mt-0.5">
              {formatCurrency(paymentMethodMap.upi)}
            </div>
          </div>

          <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-850">
            <span className="text-[11px] text-neutral-500 block">{tLang('pay.card')}</span>
            <div className="font-bold text-sm text-neutral-900 dark:text-neutral-100 mt-0.5">
              {formatCurrency(paymentMethodMap.card)}
            </div>
          </div>

          <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-850">
            <span className="text-[11px] text-neutral-500 block">{tLang('pay.netbanking')}</span>
            <div className="font-bold text-sm text-neutral-900 dark:text-neutral-100 mt-0.5">
              {formatCurrency(paymentMethodMap.bank_transfer)}
            </div>
          </div>

          <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-850">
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
          <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 shadow-xs space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-sm text-neutral-900 dark:text-neutral-100 flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-emerald-600" />
                <span>Estimated Gross Profit &amp; Margin</span>
              </h3>
              <span className="text-[11px] text-neutral-500">{itemsWithCostCount} cost-tracked lines</span>
            </div>
            <div className="flex items-baseline gap-3 pt-1">
              <span className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {formatCurrency(grossProfitPaise)}
              </span>
              <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300">
                {grossMarginPct}% Margin
              </span>
            </div>
            <p className="text-[11px] text-neutral-500">
              Taxable Sales ({formatCurrency(taxableSalesPaise)}) minus COGS ({formatCurrency(estimatedCogsPaise)}) • Expenses: {formatCurrency(operatingExpensesPaise)} • <strong>Net Profit: {formatCurrency(grossProfitPaise - operatingExpensesPaise)}</strong>
            </p>
            <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800">
              {!showExpenseForm ? (
                <button
                  type="button"
                  onClick={() => setShowExpenseForm(true)}
                  className="text-xs font-semibold text-brand-700 dark:text-brand-400 hover:underline flex items-center gap-1"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>Record Expense (Rent, Electricity, Salary)</span>
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <select
                    value={expenseCategory}
                    onChange={(e) => setExpenseCategory(e.target.value)}
                    className="h-8 px-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
                  >
                    <option value="Shop Rent">Shop Rent</option>
                    <option value="Electricity">Electricity</option>
                    <option value="Staff Salary">Staff Salary</option>
                    <option value="Transport / Freight">Transport / Freight</option>
                    <option value="Tea & Petty Cash">Tea &amp; Petty Cash</option>
                    <option value="Other Expense">Other Expense</option>
                  </select>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    placeholder="₹ Amount"
                    value={expenseAmountRupees}
                    onChange={(e) => setExpenseAmountRupees(e.target.value)}
                    className="w-24 h-8 px-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100"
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
                        date: now.toISOString().split('T')[0],
                        createdAt: now.toISOString(),
                      });
                      setExpenseAmountRupees('');
                      setShowExpenseForm(false);
                    }}
                  >
                    Save
                  </Button>
                  <Button size="xs" variant="ghost" onClick={() => setShowExpenseForm(false)}>
                    Cancel
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}

        <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl p-4 shadow-xs space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-sm text-neutral-900 dark:text-neutral-100">
              Low-Stock Reorder List ({lowStockItems.length})
            </h3>
            {lowStockItems.length > 0 && (
              <Button
                size="xs"
                variant="outline"
                onClick={() => {
                  const text = [
                    '*Stock Reorder List*',
                    ...lowStockItems.map((p) => `- ${p.name}: ${p.stockQuantity} ${p.unit} left (min ${p.lowStockThreshold ?? 5})`),
                  ].join('\n');
                  window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
                }}
                className="gap-1 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800"
              >
                <Share2 className="w-3 h-3" />
                <span>WhatsApp Reorder</span>
              </Button>
            )}
          </div>
          {lowStockItems.length === 0 ? (
            <p className="text-xs text-neutral-400 py-2">All active inventory items are above reorder thresholds.</p>
          ) : (
            <div className="max-h-32 overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800 text-xs">
              {lowStockItems.slice(0, 15).map((p) => (
                <div key={p.id} className="py-1.5 flex items-center justify-between">
                  <span className="font-medium text-neutral-800 dark:text-neutral-200 truncate">{p.name}</span>
                  <span className="font-bold text-rose-600 dark:text-rose-400 shrink-0 ml-2">
                    {p.stockQuantity} {p.unit}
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
