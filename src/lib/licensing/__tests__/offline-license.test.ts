import { describe, it, expect } from 'vitest';
import {
  signLicensePayload,
  verifyOfflineLicense,
  OfflineLicense,
} from '../offline-license';

describe('Block 10 (D6): Reseller Offline Cryptographic Licensing', () => {
  const RESELLER_KEY = 'PocketBill_Reseller_Master_Key_2026';

  it('signs and verifies a valid unexpired offline commercial license', async () => {
    const rawPayload = {
      licenseId: 'LIC-MH-2026-8891',
      shopName: 'Apollo Supermarket & Retail',
      plan: 'professional' as const,
      issuedAt: '2026-01-01',
      expiresAt: '2027-12-31', // Far future
      maxDevices: 3,
      resellerId: 'RESELLER-MUMBAI-01',
    };

    const signature = await signLicensePayload(rawPayload, RESELLER_KEY);
    expect(signature).toBeDefined();
    expect(signature.length).toBe(64); // 32 bytes hex = 64 chars

    const license: OfflineLicense = {
      ...rawPayload,
      signature,
    };

    const result = await verifyOfflineLicense(license, RESELLER_KEY);
    expect(result.valid).toBe(true);
    expect(result.isExpired).toBe(false);
    expect(result.daysRemaining).toBeGreaterThan(30);
  });

  it('flags an expired license while confirming valid cryptographic signature', async () => {
    const expiredPayload = {
      licenseId: 'LIC-KA-2024-0012',
      shopName: 'Kaveri Provisions',
      plan: 'starter' as const,
      issuedAt: '2024-01-01',
      expiresAt: '2025-01-01', // Past date
      maxDevices: 1,
      resellerId: 'RESELLER-BLR-02',
    };

    const signature = await signLicensePayload(expiredPayload, RESELLER_KEY);
    const license: OfflineLicense = {
      ...expiredPayload,
      signature,
    };

    const result = await verifyOfflineLicense(license, RESELLER_KEY);
    expect(result.valid).toBe(true); // Authentic signature
    expect(result.isExpired).toBe(true); // But expired
    expect(result.daysRemaining).toBe(0);
    expect(result.error).toContain('License has expired');
  });

  it('rejects tampered licenses with altered payload or fake signature', async () => {
    const original = {
      licenseId: 'LIC-TN-2026-5541',
      shopName: 'Madurai Silks',
      plan: 'starter' as const,
      issuedAt: '2026-01-01',
      expiresAt: '2027-01-01',
      maxDevices: 1,
      resellerId: 'RESELLER-TN-04',
    };

    const signature = await signLicensePayload(original, RESELLER_KEY);

    // Tamper with plan from 'starter' to 'enterprise'
    const tamperedLicense: OfflineLicense = {
      ...original,
      plan: 'enterprise',
      signature,
    };

    const result = await verifyOfflineLicense(tamperedLicense, RESELLER_KEY);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('signature mismatch');
  });

  it('rejects verification if wrong reseller verification key is used', async () => {
    const payload = {
      licenseId: 'LIC-DL-2026-9001',
      shopName: 'Delhi Electricals',
      plan: 'starter' as const,
      issuedAt: '2026-01-01',
      expiresAt: '2027-01-01',
      maxDevices: 2,
      resellerId: 'RESELLER-DELHI-01',
    };

    const signature = await signLicensePayload(payload, RESELLER_KEY);
    const license: OfflineLicense = {
      ...payload,
      signature,
    };

    const result = await verifyOfflineLicense(license, 'Wrong_Key');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('signature mismatch');
  });
});

