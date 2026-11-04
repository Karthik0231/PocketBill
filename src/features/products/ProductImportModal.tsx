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
          showToast('Failed to parse CSV file', 'error');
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
      showToast(`Imported ${newProducts.length} products successfully`, 'success');
      onImportComplete();
      onClose();
    } catch (err) {
      console.error('Failed to import products:', err);
      showToast('Error importing products', 'error');
    } finally {
      setIsProcessing(false);
    }
  };

  const validCount = parsedRows.filter((r) => r.isValid).length;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Bulk Product CSV Import" size="lg">
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 bg-neutral-50 dark:bg-neutral-900 rounded-xl border border-neutral-200 dark:border-neutral-800 text-xs text-neutral-600 dark:text-neutral-400">
          <span>Upload an existing inventory spreadsheet or use our sample template.</span>
          <Button
            size="sm"
            variant="outline"
            onClick={handleDownloadSample}
            className="gap-1.5 shrink-0 text-brand-700 dark:text-brand-400"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Sample CSV</span>
          </Button>
        </div>

        {/* Upload box */}
        <label className="border-2 border-dashed border-neutral-300 dark:border-neutral-700 hover:border-brand-500 rounded-xl p-6 flex flex-col items-center justify-center cursor-pointer transition-colors bg-white dark:bg-neutral-900/40">
          <Upload className="w-8 h-8 text-neutral-400 mb-2" />
          <span className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
            Click to choose CSV file or drag and drop
          </span>
          <span className="text-[11px] text-neutral-500 mt-1">.csv format only</span>
          <input type="file" accept=".csv" onChange={handleFileUpload} className="hidden" />
        </label>

        {/* Direct Paste textarea */}
        <div>
          <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
            Or Paste CSV Text directly:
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
            placeholder="Name,Category,Unit,SellingPrice,MRP,CostPrice,GSTRate,Barcode,Stock..."
            rows={3}
            className="w-full text-xs p-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 resize-none focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
        </div>

        {/* Parsed Rows Preview */}
        {parsedRows.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-neutral-700 dark:text-neutral-300">
                Preview: {validCount} of {parsedRows.length} valid items ready to import
              </span>
            </div>

            <div className="max-h-52 overflow-y-auto border border-neutral-200 dark:border-neutral-800 rounded-lg">
              <table className="w-full text-left text-xs">
                <thead className="bg-neutral-100 dark:bg-neutral-800 sticky top-0 text-[11px] font-semibold text-neutral-600 dark:text-neutral-300">
                  <tr>
                    <th className="p-2">Status</th>
                    <th className="p-2">Name</th>
                    <th className="p-2">Category</th>
                    <th className="p-2 text-right">Price (₹)</th>
                    <th className="p-2 text-right">MRP (₹)</th>
                    <th className="p-2 text-right">Stock</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {parsedRows.map((r, i) => (
                    <tr
                      key={i}
                      className={r.isValid ? 'bg-white dark:bg-neutral-900' : 'bg-rose-50/50 dark:bg-rose-950/20 text-rose-800 dark:text-rose-300'}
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

        <div className="flex justify-end gap-2 pt-2 border-t border-neutral-200 dark:border-neutral-800">
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            size="sm"
            onClick={handleImport}
            disabled={isProcessing || validCount === 0}
            className="gap-1.5 bg-brand-700 hover:bg-brand-800 text-white font-medium"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import {validCount} Products</span>
          </Button>
        </div>
      </div>
    </Modal>
  );
};

