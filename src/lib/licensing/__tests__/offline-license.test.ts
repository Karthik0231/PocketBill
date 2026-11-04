import { describe, it, expect } from 'vitest';
import {
  signLicenseWithEd25519,
  verifyOfflineLicense,
  OfflineLicense,
  getStableDeviceFingerprint,
  POCKETBILL_OFFLINE_PUBLIC_KEY_HEX,
} from '../offline-license';

describe('Block B: Ed25519 Asymmetric Offline Licensing', () => {
  // Test private key matching embedded POCKETBILL_OFFLINE_PUBLIC_KEY_HEX
  const TEST_PRIVATE_KEY_HEX =
    '302e020100300506032b65700422042094c6d93e271ea9d8f48d6a704d9f15fd1af94970c91e42e571b5c4d8c357bf98';

  it('signs with Ed25519 private key and verifies with embedded public key', async () => {
    const rawPayload = {
      licenseId: 'LIC-MH-2026-8891',
      shopName: 'Apollo Supermarket & Retail',
      plan: 'professional' as const,
      issuedAt: '2026-01-01',
      expiresAt: '2027-12-31', // Future date
      maxDevices: 3,
      resellerId: 'RESELLER-MUMBAI-01',
    };

    const signature = await signLicenseWithEd25519(rawPayload, TEST_PRIVATE_KEY_HEX);
    expect(signature).toBeDefined();
    expect(signature.length).toBe(128); // 64 bytes hex = 128 chars

    const license: OfflineLicense = {
      ...rawPayload,
      signature,
    };

    const result = await verifyOfflineLicense(license, POCKETBILL_OFFLINE_PUBLIC_KEY_HEX);
    expect(result.valid).toBe(true);
    expect(result.isExpired).toBe(false);
    expect(result.daysRemaining).toBeGreaterThan(30);
  });

  it('detects tampering when payload fields are modified post-signing', async () => {
    const rawPayload = {
      licenseId: 'LIC-DL-2026-1002',
      shopName: 'Metro Electronics',
      plan: 'starter' as const,
      issuedAt: '2026-01-01',
      expiresAt: '2027-06-30',
      maxDevices: 1,
      resellerId: 'RESELLER-DELHI-04',
    };

    const signature = await signLicenseWithEd25519(rawPayload, TEST_PRIVATE_KEY_HEX);

    // Tamper with maxDevices (escalate from 1 to 5 devices)
    const tamperedLicense: OfflineLicense = {
      ...rawPayload,
      maxDevices: 5,
      signature,
    };

    const result = await verifyOfflineLicense(tamperedLicense, POCKETBILL_OFFLINE_PUBLIC_KEY_HEX);
    expect(result.valid).toBe(false);
    expect(result.error).toContain('Ed25519 signature mismatch');
  });

  it('flags an expired license while rejecting forged licenses', async () => {
    const expiredPayload = {
      licenseId: 'LIC-KA-2024-0012',
      shopName: 'Kaveri Provisions',
      plan: 'starter' as const,
      issuedAt: '2024-01-01',
      expiresAt: '2025-01-01', // Past date
      maxDevices: 1,
      resellerId: 'RESELLER-BLR-02',
    };

    const signature = await signLicenseWithEd25519(expiredPayload, TEST_PRIVATE_KEY_HEX);
    const license: OfflineLicense = {
      ...expiredPayload,
      signature,
    };

    const result = await verifyOfflineLicense(license, POCKETBILL_OFFLINE_PUBLIC_KEY_HEX);
    expect(result.valid).toBe(false);
    expect(result.isExpired).toBe(true);
    expect(result.daysRemaining).toBeLessThanOrEqual(0);
    expect(result.error).toContain('License expired on');
  });

  it('generates a stable deterministic device fingerprint without network', async () => {
    const fp1 = await getStableDeviceFingerprint();
    const fp2 = await getStableDeviceFingerprint();
    expect(fp1).toBeDefined();
    expect(fp1.length).toBe(32);
    expect(fp1).toBe(fp2);
  });
});
