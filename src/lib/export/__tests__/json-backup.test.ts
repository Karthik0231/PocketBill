import { describe, it, expect } from 'vitest';
import { restoreDatabaseFromJson } from '../json-backup';

describe('JSON Backup & Restore Validation', () => {
  it('Rejects invalid non-JSON strings', async () => {
    const res = await restoreDatabaseFromJson('NOT_JSON_DATA');
    expect(res.success).toBe(false);
    expect(res.message).toContain('Failed to parse backup JSON');
  });

  it('Rejects JSON missing the data field', async () => {
    const res = await restoreDatabaseFromJson(JSON.stringify({ version: 1 }));
    expect(res.success).toBe(false);
    expect(res.message).toBe('Invalid backup file format: missing data field');
  });

  it('Rejects null or primitive JSON', async () => {
    const res = await restoreDatabaseFromJson('null');
    expect(res.success).toBe(false);
    expect(res.message).toBe('Invalid backup file format: missing data field');
  });
});

