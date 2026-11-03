import { db } from '../database/db';

export interface BackupData {
  version: number;
  exportedAt: string;
  pocketBillVersion: string;
  data: {
    products: any[];
    customers: any[];
    invoices: any[];
    stockMovements: any[];
    settings: any[];
    heldBills?: any[];
    khataTransactions?: any[];
    cashShifts?: any[];
    cashMovements?: any[];
    drafts?: any[];
  };
}

export async function exportDatabaseToJson(): Promise<string> {
  const products = await db.products.toArray();
  const customers = await db.customers.toArray();
  const invoices = await db.invoices.toArray();
  const stockMovements = await db.stockMovements.toArray();
  const settings = await db.settings.toArray();
  const heldBills = await db.heldBills.toArray();
  const khataTransactions = await db.khataTransactions.toArray();
  const cashShifts = await db.cashShifts.toArray();
  const cashMovements = await db.cashMovements.toArray();
  const drafts = await db.drafts.toArray();

  const backup: BackupData = {
    version: 2,
    pocketBillVersion: '2.0.0',
    exportedAt: new Date().toISOString(),
    data: {
      products,
      customers,
      invoices,
      stockMovements,
      settings,
      heldBills,
      khataTransactions,
      cashShifts,
      cashMovements,
      drafts,
    },
  };

  return JSON.stringify(backup, null, 2);
}

export function downloadFile(content: string, fileName: string, contentType: string): void {
  const blob = new Blob([content], { type: contentType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function restoreDatabaseFromJson(
  jsonContent: string
): Promise<{ success: boolean; message: string }> {
  try {
    if (!jsonContent || typeof jsonContent !== 'string' || !jsonContent.trim()) {
      return { success: false, message: 'Backup file is empty' };
    }

    let parsed: any;
    try {
      parsed = JSON.parse(jsonContent);
    } catch (e: any) {
      return { success: false, message: `Failed to parse backup JSON: ${e?.message || 'Invalid format'}` };
    }

    if (!parsed || typeof parsed !== 'object' || !parsed.data || typeof parsed.data !== 'object') {
      return { success: false, message: 'Invalid backup file format: missing data field' };
    }

    if (typeof parsed.version === 'number' && parsed.version > 2) {
      return {
        success: false,
        message: `Unsupported backup version (${parsed.version}). This version of PocketBill supports v1 and v2 backups.`,
      };
    }

    const {
      products,
      customers,
      invoices,
      stockMovements,
      settings,
      heldBills,
      khataTransactions,
      cashShifts,
      cashMovements,
      drafts,
    } = parsed.data;

    // Validate table structures to prevent partial corruptions
    if (
      (products !== undefined && !Array.isArray(products)) ||
      (customers !== undefined && !Array.isArray(customers)) ||
      (invoices !== undefined && !Array.isArray(invoices)) ||
      (settings !== undefined && !Array.isArray(settings)) ||
      (stockMovements !== undefined && !Array.isArray(stockMovements)) ||
      (heldBills !== undefined && !Array.isArray(heldBills)) ||
      (khataTransactions !== undefined && !Array.isArray(khataTransactions)) ||
      (cashShifts !== undefined && !Array.isArray(cashShifts)) ||
      (cashMovements !== undefined && !Array.isArray(cashMovements)) ||
      (drafts !== undefined && !Array.isArray(drafts))
    ) {
      return { success: false, message: 'Corrupted backup file: table collections must be arrays' };
    }

    await db.transaction(
      'rw',
      [
        db.products,
        db.customers,
        db.invoices,
        db.stockMovements,
        db.settings,
        db.heldBills,
        db.khataTransactions,
        db.cashShifts,
        db.cashMovements,
        db.drafts,
      ],
      async () => {
        if (Array.isArray(products)) {
          await db.products.clear();
          if (products.length > 0) await db.products.bulkAdd(products);
        }
        if (Array.isArray(customers)) {
          await db.customers.clear();
          if (customers.length > 0) await db.customers.bulkAdd(customers);
        }
        if (Array.isArray(invoices)) {
          await db.invoices.clear();
          if (invoices.length > 0) await db.invoices.bulkAdd(invoices);
        }
        if (Array.isArray(stockMovements)) {
          await db.stockMovements.clear();
          if (stockMovements.length > 0) await db.stockMovements.bulkAdd(stockMovements);
        }
        if (Array.isArray(settings) && settings.length > 0) {
          await db.settings.clear();
          await db.settings.bulkAdd(settings);
        }
        if (Array.isArray(heldBills)) {
          await db.heldBills.clear();
          if (heldBills.length > 0) await db.heldBills.bulkAdd(heldBills);
        }
        if (Array.isArray(khataTransactions)) {
          await db.khataTransactions.clear();
          if (khataTransactions.length > 0) await db.khataTransactions.bulkAdd(khataTransactions);
        }
        if (Array.isArray(cashShifts)) {
          await db.cashShifts.clear();
          if (cashShifts.length > 0) await db.cashShifts.bulkAdd(cashShifts);
        }
        if (Array.isArray(cashMovements)) {
          await db.cashMovements.clear();
          if (cashMovements.length > 0) await db.cashMovements.bulkAdd(cashMovements);
        }
        if (Array.isArray(drafts)) {
          await db.drafts.clear();
          if (drafts.length > 0) await db.drafts.bulkAdd(drafts);
        }
      }
    );

    return {
      success: true,
      message: `Restored successfully: ${products?.length || 0} products, ${customers?.length || 0} customers, ${invoices?.length || 0} invoices, ${khataTransactions?.length || 0} khata records.`,
    };
  } catch (err: any) {
    return { success: false, message: `Failed to parse backup JSON: ${err?.message || 'Invalid format'}` };
  }
}
