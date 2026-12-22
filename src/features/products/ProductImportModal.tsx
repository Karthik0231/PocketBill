import { useTranslation } from '@/lib/i18n/i18n-context';
import React, { useState } from 'react';
import { db } from '@/lib/database/db';
import { Product, TaxRate, UnitType } from '@/types/models';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/context/ToastContext';
import { Upload, FileText, CheckCircle2, AlertCircle, Download } from 'lucide-react';
import { parseCsvAsync, CsvProductRow } from '@/lib/workers/csv-parser';
import { formatPaiseToRupeeString } from '@/lib/calculations/money';

interface ProductImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportComplete: () => void;
}

export const ProductImportModal: React.FC<ProductImportModalProps> = ({
  isOpen,
  onClose,
  onImportComplete,
}) => {
  const { t: uiText } = useTranslation();
  const { showToast } = useToast();
  const [csvText, setCsvText] = useState('');
  const [parsedRows, setParsedRows] = useState<CsvProductRow[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [parseProgress, setParseProgress] = useState(0);

  const sampleCsvContent = `Name,Category,Unit,SellingPrice,MRP,CostPrice,GSTRate,Barcode,Stock
Basmati Rice Premium 1kg,Grains,kg,120,140,95,0,890123456701,50
Tata Salt 1kg,Spices,pkt,28,28,24,0,890123456702,100
Fortune Sunlite Oil 1L,Oils,pkt,135,145,120,5,890123456703,40
Good Day Butter Biscuits,Snacks,pkt,45,50,38,18,890123456704,60`;

  const handleDownloadSample = () => {
    const blob = new Blob([sampleCsvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pocketbill_product_import_sample.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      const content = evt.target?.result as string;
      if (content) {
        setCsvText(content);
        setIsProcessing(true);
        try {
          const rows = await parseCsvAsync(content, (pct) => setParseProgress(pct));
          setParsedRows(rows);
        } catch {
          showToast(uiText('ui.failed_to_parse_csv_file'), 'error');
        } finally {
          setIsProcessing(false);
        }
      }
    };
    reader.readAsText(file);
  };

  const handleImport = async () => {
    const validRows = parsedRows.filter((r) => r.isValid);
    if (validRows.length === 0) return;

    try {
      setIsProcessing(true);
      const now = new Date().toISOString();

      const newProducts: Product[] = validRows.map((r) => ({
        name: r.name,
        category: r.category,
        unit: r.unit,
        sellingPrice: r.sellingPrice,
        sellingPricePaise: r.sellingPricePaise,
        mrp: r.mrp || r.sellingPrice,
        mrpPaise: r.mrpPaise || r.sellingPricePaise,
        costPrice: r.costPrice,
        costPricePaise: r.costPricePaise,
        gstRate: r.gstRate,
        pricingType: 'inclusive',
        barcode: r.barcode,
        stockQuantity: r.stockQuantity,
        isActive: true,
        trackInventory: true,
        createdAt: now,
        updatedAt: now,
      }));

      await db.products.bulkAdd(newProducts);
      showToast(uiText('ui.products_imported', { count: newProducts.length }), 'success');
      onImportComplete();
      onClose();
    } catch (err) {
      console.error('Failed to import products:', err);
      showToast(uiText('ui.error_importing_products'), 'error');
    } finally {
      setIsProcessing(false);
    }
  };

  const validCount = parsedRows.filter((r) => r.isValid).length;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={uiText('ui.bulk_product_csv_import')} size="lg">
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 bg-surface-subtle rounded-xl border border-border text-xs text-content-muted">
          <span>{uiText('ui.upload_an_existing_inventory_spreadsheet_or_u')}</span>
          <Button
            size="sm"
            variant="outline"
            onClick={handleDownloadSample}
            className="gap-1.5 shrink-0 text-brand-700 dark:text-brand-400"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{uiText('ui.sample_csv')}</span>
          </Button>
        </div>

        {/* Upload box */}
        <label className="border-2 border-dashed border-border-strong hover:border-brand-500 rounded-xl p-6 flex flex-col items-center justify-center cursor-pointer transition-colors bg-surface-raised/40">
          <Upload className="w-8 h-8 text-neutral-400 mb-2" />
          <span className="text-xs font-semibold text-content">
            {uiText('ui.click_to_choose_csv_file_or_drag_and_drop')}
          </span>
          <span className="text-[11px] text-neutral-500 mt-1">{uiText('ui.csv_format_only')}</span>
          <input type="file" accept=".csv" onChange={handleFileUpload} className="hidden" />
        </label>

        {/* Direct Paste textarea */}
        <div>
          <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
            {uiText('ui.or_paste_csv_text_directly')}
          </label>
          <textarea
            value={csvText}
            onChange={(e) => {
              const val = e.target.value;
              setCsvText(val);
              if (val.trim()) {
                parseCsvAsync(val).then(setParsedRows).catch(() => {});
              } else {
                setParsedRows([]);
              }
            }}
            placeholder={sampleCsvContent.split('\n')[0]}
            rows={3}
            className="w-full text-xs p-2.5 rounded-lg border border-border-strong bg-surface-raised text-content resize-none focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
        </div>

        {/* Parsed Rows Preview */}
        {parsedRows.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-neutral-700 dark:text-neutral-300">
                {uiText('ui.preview')} {validCount} of {parsedRows.length} {uiText('ui.valid_items_ready_to_import')}
              </span>
            </div>

            <div className="max-h-52 overflow-y-auto border border-border rounded-lg">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-subtle sticky top-0 text-[11px] font-semibold text-neutral-600 dark:text-neutral-300">
                  <tr>
                    <th className="p-2">{uiText('common.status')}</th>
                    <th className="p-2">{uiText('ui.name')}</th>
                    <th className="p-2">{uiText('product.category')}</th>
                    <th className="p-2 text-right">{uiText('ui.price_1')}</th>
                    <th className="p-2 text-right">{uiText('ui.mrp')}</th>
                    <th className="p-2 text-right">{uiText('ui.stock_1')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {parsedRows.map((r, i) => (
                    <tr
                      key={i}
                      className={r.isValid ? 'bg-surface-raised' : 'bg-rose-50/50 dark:bg-rose-950/20 text-rose-800 dark:text-rose-300'}
                    >
                      <td className="p-2">
                        {r.isValid ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <span className="text-[10px] text-rose-600 flex items-center gap-1" title={r.error}>
                            <AlertCircle className="w-3.5 h-3.5" />
                            {r.error}
                          </span>
                        )}
                      </td>
                      <td className="p-2 font-medium">{r.name}</td>
                      <td className="p-2 text-neutral-500">{r.category}</td>
                      <td className="p-2 text-right font-semibold">₹{formatPaiseToRupeeString(r.sellingPricePaise)}</td>
                      <td className="p-2 text-right text-neutral-500">₹{formatPaiseToRupeeString(r.mrpPaise || r.sellingPricePaise)}</td>
                      <td className="p-2 text-right">{r.stockQuantity} {r.unit}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-border">
          <Button variant="outline" size="sm" onClick={onClose}>
            {uiText('btn.cancel')}
          </Button>
          <Button
            size="sm"
            onClick={handleImport}
            disabled={isProcessing || validCount === 0}
            className="gap-1.5 bg-brand-700 hover:bg-brand-800 text-white font-medium"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{uiText('ui.import')} {validCount} {uiText('ui.products')}</span>
          </Button>
        </div>
      </div>
    </Modal>
  );
};

