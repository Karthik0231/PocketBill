import { requireDataOwner } from '../security/audit-logger';
import { guardRestoredOwner } from './restore-access';
import { branch, scoped } from '@/lib/database/branch';
import { db } from '../database/db';
import { auditBackupPerformed, auditRestorePerformed } from '../security/permissions';

export interface BackupData {
  branch?: string;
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
export const SAFETY_SNAPSHOT_DB_NAME = scoped('PocketBill_SafetySnapshots');
export const SAFETY_SNAPSHOT_STORE_NAME = 'snapshots';

/**
 * Opens separate dedicated safety snapshot IndexedDB database (outside main app DB).
 * Can store large datasets (>10MB to 500MB+) without localStorage 5MB quota exhaustion.
 */
function openSnapshotDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      return reject(new Error('IndexedDB not supported in current environment'));
    }
    const request = indexedDB.open(SAFETY_SNAPSHOT_DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(SAFETY_SNAPSHOT_STORE_NAME)) {
        db.createObjectStore(SAFETY_SNAPSHOT_STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Saves safety snapshot record in separate IndexedDB database.
 */
export async function saveSafetySnapshotToStore(snapshotJson: string | Blob): Promise<void> {
  requireDataOwner();
  const snapshotDb = await openSnapshotDb();
  return new Promise((resolve, reject) => {
    const tx = snapshotDb.transaction(SAFETY_SNAPSHOT_STORE_NAME, 'readwrite');
    const store = tx.objectStore(SAFETY_SNAPSHOT_STORE_NAME);
    const item = {
      id: SAFETY_SNAPSHOT_KEY,
      createdAt: new Date().toISOString(),
      sizeBytes: typeof snapshotJson === 'string' ? snapshotJson.length : snapshotJson.size,
      data: snapshotJson,
    };
    if (typeof snapshotJson !== 'string') item.id = SAFETY_SNAPSHOT_KEY + '_archive';
    const req = store.put(item);
    req.onerror = () => reject(req.error);
    tx.onabort = () => { snapshotDb.close(); reject(tx.error ?? new Error('Snapshot aborted')); };
    tx.oncomplete = () => { snapshotDb.close(); resolve(); };
  });
}

export async function getSafetyArchive(): Promise<{ data: Blob; createdAt: string } | null> {
  requireDataOwner();
  const snapshotDb = await openSnapshotDb();
  try {
    const tx = snapshotDb.transaction(SAFETY_SNAPSHOT_STORE_NAME, 'readonly');
    const request = tx.objectStore(SAFETY_SNAPSHOT_STORE_NAME).get(SAFETY_SNAPSHOT_KEY + '_archive');
    return await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result ?? null);
      request.onerror = () => reject(request.error);
    });
  } finally {
    snapshotDb.close();
  }
}

/**
 * Retrieves the latest pre-restore safety snapshot from separate IndexedDB database.
 */
export async function getSafetySnapshotFromStore(): Promise<{
  id: string;
  createdAt: string;
  sizeBytes: number;
  data: string;
} | null> {
  requireDataOwner();
  try {
    const snapshotDb = await openSnapshotDb();
    return new Promise((resolve, reject) => {
      const tx = snapshotDb.transaction(SAFETY_SNAPSHOT_STORE_NAME, 'readonly');
      const store = tx.objectStore(SAFETY_SNAPSHOT_STORE_NAME);
      const req = store.get(SAFETY_SNAPSHOT_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => snapshotDb.close();
    });
  } catch {
    return null;
  }
}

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
  requireDataOwner();
  const tableNames = getRegisteredTableNames();
  const exportedAt = new Date().toISOString();

  // Header chunk
  const chunks: string[] = [
    `{\n  "branch": "${branch}",\n  "version": ${db.verno},\n  "pocketBillVersion": "2.0.0",\n  "exportedAt": "${exportedAt}",\n  "data": {\n`,
  ];

  if (!Number.isSafeInteger(chunkSize) || chunkSize < 1) throw new RangeError('Invalid backup batch size');
  // A checkout cannot land between the invoice and stock portions of a backup.
  await db.transaction('r', db.tables, async () => {
    for (const [index, name] of tableNames.entries()) {
      const table = db.table(name);
      chunks.push((index ? ',\n' : '') + '    ' + JSON.stringify(name) + ': [\n');
      let lastKey: string | number | undefined;
      while (true) {
        const source = lastKey == null ? table.toCollection() : table.where(':id').above(lastKey);
        const records: Record<string, unknown>[] = await source.limit(chunkSize).toArray();
        if (!records.length) break;
        if (lastKey != null) chunks.push(',\n');
        chunks.push(records.map(record => '      ' + JSON.stringify(record)).join(',\n'));
        if (records.length < chunkSize) break;
        const key = records[records.length - 1][table.schema.primKey.name!];
        if (typeof key !== 'number' && typeof key !== 'string') throw new Error('Invalid primary key in ' + name);
        lastKey = key;
      }
      chunks.push('\n    ]');
    }
  });
  chunks.push('\n  }\n}');
  const json = chunks.join('');

  // Update lastBackupAt in settings store
  try {
    await db.settings.update('current', { lastBackupAt: exportedAt });
  } catch (err) {
    console.error('Failed to update lastBackupAt in settings:', err);
  }

  auditBackupPerformed(`${tableNames.length} tables exported`);

  return json;
}

export function downloadFile(content: string | Blob, fileName: string, contentType: string): void {
  if (typeof document === 'undefined') return;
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
    if ((parsed?.branch ?? 'MAIN') !== branch) return { success: false, message: 'Branch mismatch' };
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
 * Creates and stores an emergency pre-restore snapshot in a separate local IndexedDB store
 * for this branch AND returns the JSON string so callers can offer a downloaded file.
 * Safely handles snapshots larger than 10 MB without localStorage 5MB quota errors.
 */
export async function createPreRestoreSafetySnapshot(): Promise<string> {
  const snapshotJson = await exportDatabaseToJson();
  try {
    await saveSafetySnapshotToStore(snapshotJson);
  } catch (e) {
    console.warn('Failed to save snapshot to separate IndexedDB store, relying on file download:', e);
  }
  return snapshotJson;
}

export type RestoreProgressCallback = (progress: {
  phase: 'clearing' | 'restoring' | 'indexing' | 'completed';
  table: string;
  processed: number;
  total: number;
  percentage: number;
}) => void;

/**
 * Restores database from parsed and pre-validated backup data.
 * Executes in a single atomic Dexie read-write transaction with chunked table restoration.
 * If any error occurs inside the transaction, IndexedDB rolls back all table modifications completely.
 */
export async function restoreDatabaseAtomically(
  backup: BackupData,
  chunkSize = 1000,
  onProgress?: RestoreProgressCallback
): Promise<{ success: boolean; message: string }> {
  requireDataOwner();
  if ((backup.branch ?? 'MAIN') !== branch) return { success: false, message: 'Branch mismatch' };
  if (!Number.isSafeInteger(chunkSize) || chunkSize < 1) return { success: false, message: 'Invalid restore batch size' };
  const tableNames = getRegisteredTableNames();
  const allTables = tableNames.map((name) => db.table(name));

  const totalRecordsToRestore = tableNames.reduce((acc, name) => {
    const list = backup.data[name];
    return acc + (Array.isArray(list) ? list.length : 0);
  }, 0);

  let cumulativeRestored = 0;

  try {
    await db.transaction('rw', allTables, async () => {
      for (const tableName of tableNames) {
        const table = db.table(tableName);
        const records = backup.data[tableName];

        if (Array.isArray(records)) {
          if (onProgress) {
            onProgress({
              phase: 'clearing',
              table: tableName,
              processed: cumulativeRestored,
              total: totalRecordsToRestore,
              percentage: totalRecordsToRestore > 0 ? Math.round((cumulativeRestored / totalRecordsToRestore) * 100) : 0,
            });
          }

          await table.clear();

          // Normalize legacy v1 and v2 records to strict integer paise format before bulk insertion
          if (tableName === 'products') {
            for (const p of records) {
              if (p.sellingPricePaise === undefined && p.sellingPrice !== undefined) {
                p.sellingPricePaise = Math.round(Number(p.sellingPrice) * 100);
              }
              if (p.costPricePaise === undefined && p.costPrice !== undefined) {
                p.costPricePaise = Math.round(Number(p.costPrice) * 100);
              }
              if (p.mrpPaise === undefined && p.mrp !== undefined) {
                p.mrpPaise = Math.round(Number(p.mrp) * 100);
              }
            }
          } else if (tableName === 'customers') {
            for (const c of records) {
              if (c.outstandingBalancePaise === undefined && c.outstandingBalance !== undefined) {
                c.outstandingBalancePaise = Math.round(Number(c.outstandingBalance) * 100);
              }
              if (c.totalPurchasesPaise === undefined && c.totalPurchases !== undefined) {
                c.totalPurchasesPaise = Math.round(Number(c.totalPurchases) * 100);
              }
            }
          } else if (tableName === 'invoices') {
            for (const inv of records) {
              if (inv.grandTotalPaise === undefined && inv.grandTotal !== undefined) {
                inv.grandTotalPaise = Math.round(Number(inv.grandTotal) * 100);
              }
              if (inv.subtotalGrossPaise === undefined && inv.subtotal !== undefined) {
                inv.subtotalGrossPaise = Math.round(Number(inv.subtotal) * 100);
              }
            }
          }

          // Write in chunks inside the transaction
          let offset = 0;
          while (offset < records.length) {
            const chunk = records.slice(offset, offset + chunkSize);
            if (chunk.length > 0) {
              await table.bulkAdd(chunk);
            }
            offset += chunk.length;
            cumulativeRestored += chunk.length;

            if (onProgress) {
              onProgress({
                phase: 'restoring',
                table: tableName,
                processed: cumulativeRestored,
                total: totalRecordsToRestore,
                percentage: totalRecordsToRestore > 0 ? Math.round((cumulativeRestored / totalRecordsToRestore) * 100) : 0,
              });
            }
          }
        }
      }
      if (Array.isArray(backup.data.staffUsers)) await guardRestoredOwner();
    });

    if (onProgress) {
      onProgress({
        phase: 'completed',
        table: 'all',
        processed: totalRecordsToRestore,
        total: totalRecordsToRestore,
        percentage: 100,
      });
    }

    auditRestorePerformed(backup.exportedAt || 'Unknown');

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
