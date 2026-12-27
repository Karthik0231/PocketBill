import { requireDataOwner } from '../security/audit-logger';
import { guardRestoredOwner } from './restore-access';
import { branch } from '../database/branch';
import Dexie from 'dexie';
import { db } from '../database/db';
import type { BackupPreview, RestoreProgressCallback } from './json-backup';
import { auditRestorePerformed } from '../security/permissions';

interface Block {
  name: string;
  bytes: number;
  count: number;
  digest: string;
}
interface Manifest {
  branch?: string;
  format: 'PocketBill/1';
  version: number;
  exportedAt: string;
  counts: Record<string, number>;
  blocks: Block[];
}

const maxBlock = 32 * 1024 * 1024;
const batchSize = 500;
const invalid = () => new Error('Incomplete or incompatible PocketBill archive');

async function digest(data: ArrayBuffer) {
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
}

// Blobs can be backed by disk. No single string or ArrayBuffer contains the entire archive.
export async function exportArchive() {
  requireDataOwner();
  const manifest: Manifest = {
    branch, format: 'PocketBill/1', version: db.verno, exportedAt: new Date().toISOString(), counts: {}, blocks: [],
  };
  const parts: Blob[] = [];
  await db.transaction('r', db.tables, async () => {
    for (const table of db.tables) {
      const name = table.name;
      manifest.counts[name] = 0;
      let last: number | string | undefined;
      while (true) {
        const query = last == null ? table.toCollection() : table.where(':id').above(last);
        const rows: { id: string | number }[] = await query.limit(batchSize).toArray();
        if (!rows.length) break;
        const block = new Blob([JSON.stringify(rows)]);
        if (block.size > maxBlock) throw invalid();
        const hash = await Dexie.waitFor(block.arrayBuffer().then(digest));
        manifest.blocks.push({ name, bytes: block.size, count: rows.length, digest: hash });
        parts.push(block);
        manifest.counts[name] += rows.length;
        if (rows.length < batchSize) break;
        last = rows[rows.length - 1].id;
      }
    }
  });
  const header = new Blob([JSON.stringify(manifest)]);
  if (header.size > maxBlock) throw invalid();
  const size = new DataView(new ArrayBuffer(4));
  size.setUint32(0, header.size);
  return new Blob([size, header, ...parts], { type: 'application/octet-stream' });
}

async function readManifest(file: Blob): Promise<Manifest> {
  const size = new DataView(await file.slice(0, 4).arrayBuffer()).getUint32(0);
  if (!size || size > maxBlock || size + 4 > file.size) throw invalid();
  const info: Manifest = JSON.parse(await file.slice(4, size + 4).text());
  if ((info.branch ?? 'MAIN') !== branch || info.format !== 'PocketBill/1' || info.version !== db.verno || !Array.isArray(info.blocks) ||
      !Number.isFinite(Date.parse(info.exportedAt))) throw invalid();
  const totals = new Map(db.tables.map(table => [table.name, 0]));
  let bytes = size + 4;
  for (const block of info.blocks) {
    if (!totals.has(block.name) || !Number.isSafeInteger(block.bytes) || block.bytes <= 0 || block.bytes > maxBlock ||
        !Number.isInteger(block.count) || block.count < 1 || block.count > batchSize) throw invalid();
    totals.set(block.name, totals.get(block.name)! + block.count);
    bytes += block.bytes;
  }
  if (bytes !== file.size || Object.keys(info.counts).length !== totals.size || info.counts.settings !== 1) throw invalid();
  for (const [name, count] of totals) if (info.counts[name] !== count) throw invalid();
  return info;
}

export async function inspectArchive(file: Blob): Promise<BackupPreview> {
  const { version, exportedAt, counts } = await readManifest(file);
  const tableCounts: BackupPreview['tableCounts'] = {};
  for (const table of db.tables) {
    tableCounts[table.name] = { current: await table.count(), incoming: counts[table.name] };
  }
  return { version, exportedAt, tableCounts, isSupported: true };
}

async function decode(file: Blob, block: Block) {
  const bytes = await file.arrayBuffer();
  if (await digest(bytes) !== block.digest) throw invalid();
  const rows = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  if (!Array.isArray(rows) || rows.length !== block.count || rows.some(row =>
    !row || (typeof row.id !== 'string' && !Number.isSafeInteger(row.id)))) throw invalid();
  if (block.name === 'settings' && (rows[0].id !== 'current' || !rows[0].business || !rows[0].invoice)) throw invalid();
  return rows;
}

export async function restoreArchive(file: Blob, progress?: RestoreProgressCallback) {
  requireDataOwner();
  const manifest = await readManifest(file);
  const total = Object.values(manifest.counts).reduce((sum, n) => sum + n, 0);
  let processed = 0;
  let offset = file.size - manifest.blocks.reduce((sum, block) => sum + block.bytes, 0);
  await db.transaction('rw', db.tables, async () => {
    for (const table of db.tables) await table.clear();
    for (const block of manifest.blocks) {
      const rows = await Dexie.waitFor(decode(file.slice(offset, offset + block.bytes), block));
      await db.table(block.name).bulkAdd(rows);
      offset += block.bytes;
      processed += rows.length;
      progress?.({ phase: 'restoring', table: block.name, processed, total, percentage: Math.floor(processed * 100 / total) });
    }
    await guardRestoredOwner();
  });
  auditRestorePerformed(manifest.exportedAt);
}
