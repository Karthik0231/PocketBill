import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { db, DEFAULT_APP_SETTINGS } from '../../database/db';
import { exportArchive, inspectArchive, restoreArchive } from '../large-backup';

it('restores multiple batches and rolls back on corruption after a batch was written', async () => {
  await db.settings.put(DEFAULT_APP_SETTINGS);
  const now = new Date().toISOString();
  await db.customers.bulkAdd(Array.from({ length: 501 }, (_, index) => ({
    id: 2 * index + 1, name: 'ग्राहक ' + index, createdAt: now, updatedAt: now,
  })));
  const archive = await exportArchive();
  const { tableCounts } = await inspectArchive(archive);
  expect(tableCounts.customers.incoming).toBe(501);
  await expect(inspectArchive(archive.slice(0, -1))).rejects.toThrow();
  await db.customers.update(1, { name: 'After export' });
  const broken = new Blob([archive.slice(0, -1), '!']);
  const written: number[] = [];
  await expect(restoreArchive(broken, p => written.push(p.processed))).rejects.toThrow();
  expect(written.length).toBeGreaterThan(0);
  expect((await db.customers.get(1))?.name).toBe('After export');
  await restoreArchive(archive);
  expect((await db.customers.get(1))?.name).toBe('ग्राहक 0');
  expect((await db.customers.get(1001))?.name).toBe('ग्राहक 500');
});
