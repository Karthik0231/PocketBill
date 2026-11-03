import { db } from '../database/db';

export interface BackupData {
  version: number;
  exportedAt: string;
  pocketBillVersion: string;
  data: Record<string, any[]>;
}

export interface BackupPreview {
  version: number;
  exportedAt: string;
  isSupported: boolean;
  tableCounts: Record<string, { current: number; incoming: number }>;
}

export const SAFETY_SNAPSHOT_KEY = 'pocketbill_pre_restore_snapshot';

/**
 * Derives export tables dynamically from db.tables so no table is ever omitted.
 */
export function getRegisteredTableNames(): string[] {
  return db.tables.map((t) => t.name);
}

/**
 * Exports database table-by-table in chunks, avoiding monolithic JSON.stringify memory spikes.
 */
export async function exportDatabaseToJson(chunkSize = 1000): Promise<string> {
  const tableNames = getRegisteredTableNames();
  const exportedAt = new Date().toISOString();

  // Header chunk
  const chunks: string[] = [
    `{\n  "version": ${db.verno},\n  "pocketBillVersion": "2.0.0",\n  "exportedAt": "${exportedAt}",\n  "data": {\n`,
  ];

  for (let i = 0; i < tableNames.length; i++) {
    const tableName = tableNames[i];
    const table = db.table(tableName);
    chunks.push(`    "${tableName}": [\n`);

    const count = await table.count();
    let offset = 0;
    let isFirstRowInTable = true;

    while (offset < count) {
      const records = await table.offset(offset).limit(chunkSize).toArray();
      for (const record of records) {
        const rowJson = JSON.stringify(record);
        if (!isFirstRowInTable) {
          chunks.push(',\n');
        }
        chunks.push('      ' + rowJson);
        isFirstRowInTable = false;
      }
      offset += records.length;
      if (records.length === 0) break;
    }

    chunks.push('\n    ]');
    if (i < tableNames.length - 1) {
      chunks.push(',\n');
    } else {
      chunks.push('\n');
    }
  }

  chunks.push('  }\n}');

  // Update lastBackupAt in settings store
  try {
    const settings = await db.settings.get('current');
    if (settings) {
      await db.settings.put({
        ...settings,
        lastBackupAt: exportedAt,
      });
    }
  } catch (err) {
    console.error('Failed to update lastBackupAt in settings:', err);
  }

  return chunks.join('');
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

/**
 * Validates backup JSON and returns a dry-run preview comparing current vs incoming counts.
 * Must be executed BEFORE opening any Dexie write transaction.
 */
export async function inspectBackupPreview(jsonContent: string): Promise<{
  success: boolean;
  message?: string;
  preview?: BackupPreview;
  parsedData?: BackupData;
}> {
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

  if (typeof parsed.version === 'number' && parsed.version > db.verno) {
    return {
      success: false,
      message: `Unsupported backup version (${parsed.version}). This version of PocketBill supports up to database version ${db.verno}.`,
    };
  }

  const tableNames = getRegisteredTableNames();
  const tableCounts: Record<string, { current: number; incoming: number }> = {};

  for (const name of tableNames) {
    const incomingRows = parsed.data[name];
    if (incomingRows !== undefined && !Array.isArray(incomingRows)) {
      return {
        success: false,
        message: `Corrupted backup file: table "${name}" must be an array of records (must be arrays).`,
      };
    }
    const currentCount = await db.table(name).count();
    const incomingCount = Array.isArray(incomingRows) ? incomingRows.length : 0;
    tableCounts[name] = { current: currentCount, incoming: incomingCount };
  }

  return {
    success: true,
    preview: {
      version: parsed.version || 1,
      exportedAt: parsed.exportedAt || 'Unknown',
      isSupported: true,
      tableCounts,
    },
    parsedData: parsed as BackupData,
  };
}

/**
 * Creates and stores an emergency pre-restore snapshot in a separate local store
 * (localStorage 'pocketbill_pre_restore_snapshot') AND offers a downloaded file.
 */
export async function createPreRestoreSafetySnapshot(): Promise<string> {
  const snapshotJson = await exportDatabaseToJson();
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(SAFETY_SNAPSHOT_KEY, snapshotJson);
    } catch (e) {
      console.warn('localStorage quota exceeded for snapshot, relying on file download');
    }
  }
  return snapshotJson;
}

/**
 * Restores database from parsed and pre-validated backup data.
 * Executes in a single atomic Dexie read-write transaction with chunked table restoration.
 * If any error occurs inside the transaction, IndexedDB rolls back all table modifications completely.
 */
export async function restoreDatabaseAtomically(
  backup: BackupData,
  chunkSize = 1000
): Promise<{ success: boolean; message: string }> {
  const tableNames = getRegisteredTableNames();
  const allTables = tableNames.map((name) => db.table(name));

  try {
    await db.transaction('rw', allTables, async () => {
      for (const tableName of tableNames) {
        const table = db.table(tableName);
        const records = backup.data[tableName];

        if (Array.isArray(records)) {
          await table.clear();

          // Write in chunks inside the transaction
          let offset = 0;
          while (offset < records.length) {
            const chunk = records.slice(offset, offset + chunkSize);
            if (chunk.length > 0) {
              await table.bulkAdd(chunk);
            }
            offset += chunk.length;
          }
        }
      }
    });

    return {
      success: true,
      message: 'Database restored successfully with complete data integrity.',
    };
  } catch (err: any) {
    return {
      success: false,
      message: `Database restore aborted: ${err?.message || err}. Original data was left untouched.`,
    };
  }
}

/**
 * Backward-compatible helper for legacy test suites.
 * Parses, pre-validates, and restores atomically in sequence.
 */
export async function restoreDatabaseFromJson(
  jsonContent: string
): Promise<{ success: boolean; message: string }> {
  const previewRes = await inspectBackupPreview(jsonContent);
  if (!previewRes.success || !previewRes.parsedData) {
    return { success: false, message: previewRes.message || 'Invalid backup' };
  }
  const restoreRes = await restoreDatabaseAtomically(previewRes.parsedData);
  if (restoreRes.success) {
    const productsCount = previewRes.parsedData.data.products?.length || 0;
    const customersCount = previewRes.parsedData.data.customers?.length || 0;
    const invoicesCount = previewRes.parsedData.data.invoices?.length || 0;
    const khataCount = previewRes.parsedData.data.khataTransactions?.length || 0;
    return {
      success: true,
      message: `Restored successfully: ${productsCount} products, ${customersCount} customers, ${invoicesCount} invoices, ${khataCount} khata records.`,
    };
  }
  return restoreRes;
}
