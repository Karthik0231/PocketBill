import { describe, it, expect } from 'vitest';
import { encryptBackup, decryptBackup } from '../encrypted-backup';

describe('Block 8 (P2B): AES-GCM PBKDF2 Encrypted Backup & Security', () => {
  it('encrypts database JSON into standard envelope with 200,000 PBKDF2 iterations', async () => {
    const rawData = JSON.stringify({
      version: 4,
      pocketBillVersion: '2.0.0',
      data: {
        products: [{ name: 'Toor Dal 1kg', sellingPricePaise: 16000 }],
      },
    });

    const password = 'SecretPassword123';
    const encryptedStr = await encryptBackup(rawData, password);
    expect(encryptedStr).toBeDefined();

    const envelope = JSON.parse(encryptedStr);
    expect(envelope.format).toBe('pocketbill_encrypted_v1');
    expect(envelope.kdf).toBe('PBKDF2');
    expect(envelope.iterations).toBe(200000);
    expect(envelope.hash).toBe('SHA-256');
    expect(envelope.saltHex.length).toBe(32); // 16 bytes = 32 hex chars
    expect(envelope.ivHex.length).toBe(24);   // 12 bytes = 24 hex chars
    expect(envelope.ciphertextBase64.length).toBeGreaterThan(20);
  });

  it('successfully decrypts encrypted backup with correct password roundtrip', async () => {
    const payload = JSON.stringify({ storeName: 'Apollo Retail', cashPaise: 500000 });
    const password = 'CorrectPassword@2026';

    const encrypted = await encryptBackup(payload, password);
    const decrypted = await decryptBackup(encrypted, password);

    expect(decrypted).toBe(payload);
    const parsed = JSON.parse(decrypted);
    expect(parsed.storeName).toBe('Apollo Retail');
    expect(parsed.cashPaise).toBe(500000);
  });

  it('rejects decryption when given incorrect password', async () => {
    const payload = '{"secret": "accounting_records"}';
    const encrypted = await encryptBackup(payload, 'RightPassword123');

    await expect(decryptBackup(encrypted, 'WrongPassword456')).rejects.toThrow(
      'Decryption failed. Incorrect password or corrupted backup file.'
    );
  });

  it('rejects tampered or corrupted ciphertext', async () => {
    const payload = '{"key": "value"}';
    const encrypted = await encryptBackup(payload, 'ValidPassword');
    const envelope = JSON.parse(encrypted);

    // Tamper with ciphertext
    envelope.ciphertextBase64 = 'AAAA' + envelope.ciphertextBase64.substring(4);

    await expect(decryptBackup(JSON.stringify(envelope), 'ValidPassword')).rejects.toThrow();
  });
});

