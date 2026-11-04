/**
 * High-performance non-blocking CSV Parser for PocketBill 2.0.
 * Offloads parsing of large catalogues (up to 50k+ items) in chunks to maintain 60fps UI responsiveness.
 * Zero external dependencies.
 */

import { TaxRate, UnitType } from '@/types/models';
import { parseRupeesToPaise, toRupees } from '@/lib/calculations/money';

export interface CsvProductRow {
  name: string;
  category: string;
  unit: UnitType;
  sellingPrice: number;
  sellingPricePaise: number;
  mrp?: number;
  mrpPaise?: number;
  costPrice?: number;
  costPricePaise?: number;
  gstRate: TaxRate;
  barcode?: string;
  stockQuantity: number;
  isValid: boolean;
  error?: string;
}

export function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

export async function parseCsvAsync(
  text: string,
  onProgress?: (progressPercent: number) => void
): Promise<CsvProductRow[]> {
  const lines = text.trim().split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return [];

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const nameIdx = headers.findIndex((h) => h.includes('name'));
  const catIdx = headers.findIndex((h) => h.includes('cat'));
  const unitIdx = headers.findIndex((h) => h.includes('unit'));
  const sellPriceIdx = headers.findIndex((h) => h.includes('sell') || h === 'price');
  const mrpIdx = headers.findIndex((h) => h.includes('mrp'));
  const costIdx = headers.findIndex((h) => h.includes('cost'));
  const gstIdx = headers.findIndex((h) => h.includes('gst') || h.includes('tax'));
  const barcodeIdx = headers.findIndex((h) => h.includes('bar') || h.includes('sku') || h.includes('code'));
  const stockIdx = headers.findIndex((h) => h.includes('stock') || h.includes('qty'));

  const rows: CsvProductRow[] = [];
  const seenBarcodes = new Set<string>();
  const total = lines.length - 1;
  const CHUNK_SIZE = 500;

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const name = nameIdx !== -1 ? cols[nameIdx] : cols[0];
    const rawSell = sellPriceIdx !== -1 ? cols[sellPriceIdx] : cols[3];
    const sellingPricePaise = parseRupeesToPaise(rawSell);
    const sellingPrice = toRupees(sellingPricePaise);

    const rawMrp = mrpIdx !== -1 && cols[mrpIdx] ? cols[mrpIdx] : undefined;
    const mrpPaise = rawMrp ? parseRupeesToPaise(rawMrp) : undefined;
    const mrp = mrpPaise !== undefined ? toRupees(mrpPaise) : undefined;

    const rawCost = costIdx !== -1 && cols[costIdx] ? cols[costIdx] : undefined;
    const costPricePaise = rawCost ? parseRupeesToPaise(rawCost) : undefined;
    const costPrice = costPricePaise !== undefined ? toRupees(costPricePaise) : undefined;

    const category = catIdx !== -1 && cols[catIdx] ? cols[catIdx] : 'General';
    const unit = (unitIdx !== -1 && cols[unitIdx] ? cols[unitIdx] : 'pcs') as UnitType;
    const gstRate = (gstIdx !== -1 && cols[gstIdx] ? parseFloat(cols[gstIdx]) : 0) as TaxRate;
    const barcode = barcodeIdx !== -1 && cols[barcodeIdx] ? cols[barcodeIdx] : undefined;
    const stockQuantity = stockIdx !== -1 && cols[stockIdx] ? parseFloat(cols[stockIdx]) : 0;

    let isValid = true;
    let error = '';

    if (!name || !name.trim()) {
      isValid = false;
      error = 'Missing product name';
    } else if (sellingPricePaise <= 0) {
      isValid = false;
      error = 'Selling price must be > 0';
    } else if (barcode && seenBarcodes.has(barcode)) {
      isValid = false;
      error = `Duplicate barcode "${barcode}" in file`;
    }

    if (barcode && isValid) {
      seenBarcodes.add(barcode);
    }

    rows.push({
      name,
      category,
      unit,
      sellingPrice,
      sellingPricePaise,
      mrp,
      mrpPaise,
      costPrice,
      costPricePaise,
      gstRate,
      barcode,
      stockQuantity,
      isValid,
      error,
    });

    // Yield control to main thread every CHUNK_SIZE rows
    if (i % CHUNK_SIZE === 0) {
      if (onProgress) {
        onProgress(Math.round((i / total) * 100));
      }
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  if (onProgress) {
    onProgress(100);
  }

  return rows;
}

