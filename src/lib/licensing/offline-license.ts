/**
 * Reseller Offline Cryptographic Licensing Engine.
 * Verifies authenticity, device entitlement, and expiry dates completely offline.
 * Zero external dependencies — pure Web Crypto API.
 */

export interface OfflineLicense {
  licenseId: string;
  shopName: string;
  gstin?: string;
  plan: 'starter' | 'professional' | 'enterprise';
  issuedAt: string;
  expiresAt: string; // YYYY-MM-DD
  maxDevices: number;
  resellerId: string;
  signature: string;
}

export interface LicenseVerificationResult {
  valid: boolean;
  isExpired: boolean;
  daysRemaining: number;
  error?: string;
}

function getCanonicalLicenseString(lic: Omit<OfflineLicense, 'signature'>): string {
  return [
    lic.licenseId.trim(),
    lic.shopName.trim(),
    lic.plan,
    lic.expiresAt.trim(),
    lic.maxDevices,
    lic.resellerId.trim(),
  ].join('|');
}

/**
 * Computes HMAC-SHA256 signature for the canonical license string.
 */
export async function signLicensePayload(
  payload: Omit<OfflineLicense, 'signature'>,
  resellerKey: string
): Promise<string> {
  const enc = new TextEncoder();
  const keyData = enc.encode(resellerKey);
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyData,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const canonical = getCanonicalLicenseString(payload);
  const sigBuffer = await crypto.subtle.sign('HMAC', cryptoKey, enc.encode(canonical));

  return Array.from(new Uint8Array(sigBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Verifies offline license authenticity and expiration date completely offline.
 */
export async function verifyOfflineLicense(
  license: OfflineLicense,
  resellerKey: string
): Promise<LicenseVerificationResult> {
  if (!license || !license.signature) {
    return { valid: false, isExpired: true, daysRemaining: 0, error: 'License data missing or unformatted.' };
  }

  try {
    const enc = new TextEncoder();
    const keyData = enc.encode(resellerKey);
    const cryptoKey = await crypto.subtle.importKey(
      'raw',
      keyData,
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );

    const canonical = getCanonicalLicenseString(license);
    const sigBytes = new Uint8Array(license.signature.length / 2);
    for (let i = 0; i < license.signature.length; i += 2) {
      sigBytes[i / 2] = parseInt(license.signature.substring(i, i + 2), 16);
    }

    const isValidSignature = await crypto.subtle.verify(
      'HMAC',
      cryptoKey,
      sigBytes,
      enc.encode(canonical)
    );

    if (!isValidSignature) {
      return { valid: false, isExpired: true, daysRemaining: 0, error: 'Cryptographic signature mismatch. License is invalid or forged.' };
    }

    // Expiry check
    const expiryTime = new Date(license.expiresAt).getTime();
    const now = Date.now();
    const diffMs = expiryTime - now;
    const daysRemaining = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
    const isExpired = daysRemaining < 0;

    return {
      valid: true,
      isExpired,
      daysRemaining: Math.max(0, daysRemaining),
      error: isExpired ? 'License has expired.' : undefined,
    };
  } catch (err: any) {
    return { valid: false, isExpired: true, daysRemaining: 0, error: err?.message || 'Verification failed.' };
  }
}

