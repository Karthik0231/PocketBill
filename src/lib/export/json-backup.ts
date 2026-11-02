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
  };
}

export async function exportDatabaseToJson(): Promise<string> {
  const products = await db.products.toArray();
  const customers = await db.customers.toArray();
  const invoices = await db.invoices.toArray();
  const stockMovements = await db.stockMovements.toArray();
  const settings = await db.settings.toArray();

  const backup: BackupData = {
    version: 1,
    pocketBillVersion: '1.0.0',
    exportedAt: new Date().toISOString(),
    data: {
      products,
      customers,
      invoices,
      stockMovements,
      settings,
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

export async function restoreDatabaseFromJson(jsonContent: string): Promise<{ success: boolean; message: string }> {
  try {
    const parsed = JSON.parse(jsonContent);

    if (!parsed || !parsed.data) {
      return { success: false, message: 'Invalid backup file format: missing data field' };
    }

    const { products, customers, invoices, stockMovements, settings } = parsed.data;

    await db.transaction('rw', [db.products, db.customers, db.invoices, db.stockMovements, db.settings], async () => {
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
    });

    return {
      success: true,
      message: `Restored: ${products?.length || 0} products, ${customers?.length || 0} customers, ${invoices?.length || 0} invoices.`,
    };
  } catch (err: any) {
    return { success: false, message: `Failed to parse backup JSON: ${err?.message || 'Invalid format'}` };
  }
}

