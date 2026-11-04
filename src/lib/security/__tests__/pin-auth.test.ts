import { describe, it, expect } from 'vitest';
import { generateSalt, hashPin, verifyPin } from '../pin-auth';
import { exportAuditLogsToCsv } from '../audit-logger';
import { AuditLogEntry } from '@/types/auth';

describe('Block 4 (P5): Cashier/Manager/Owner PIN Security & Audit Logs', () => {
  it('generates distinct cryptographic salt strings', () => {
    const salt1 = generateSalt();
    const salt2 = generateSalt();
    expect(salt1).toBeDefined();
    expect(salt1.length).toBeGreaterThan(8);
    expect(salt1).not.toBe(salt2);
  });

  it('reliably hashes and verifies PIN with salt', async () => {
    const pin = '4826';
    const salt = generateSalt();

    const hash = await hashPin(pin, salt);
    expect(hash).toBeDefined();
    expect(hash.length).toBeGreaterThanOrEqual(16);

    // Correct PIN matches
    const isMatch = await verifyPin(pin, salt, hash);
    expect(isMatch).toBe(true);

    // Incorrect PIN fails
    const wrongMatch = await verifyPin('1234', salt, hash);
    expect(wrongMatch).toBe(false);

    // Altered salt fails
    const wrongSaltMatch = await verifyPin(pin, 'different_salt', hash);
    expect(wrongSaltMatch).toBe(false);
  });

  it('formats audit log entries into valid CSV structure without throwing', () => {
    const sampleLogs: AuditLogEntry[] = [
      {
        id: 1,
        timestamp: '2026-11-04T10:00:00.000Z',
        actorId: 'owner-1',
        actorName: 'Ramesh Store Owner',
        actorRole: 'owner',
        action: 'Price Override',
        details: 'Changed price of item 1 from 12000 to 11000 paise',
        severity: 'warning',
      },
      {
        id: 2,
        timestamp: '2026-11-04T10:15:00.000Z',
        actorId: 'cashier-1',
        actorName: 'Pooja Cashier',
        actorRole: 'cashier',
        action: 'Terminal Unlocked',
        details: 'Shift started',
        severity: 'info',
      },
    ];

    expect(() => exportAuditLogsToCsv(sampleLogs)).not.toThrow();
  });
});

