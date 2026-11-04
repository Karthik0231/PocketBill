/**
 * Reseller Offline Cryptographic Licensing Engine (Ed25519 Asymmetric Verification).
 * 
 * Cryptographic Architecture:
 * - Digital Signatures: Ed25519 (Edwards-curve Digital Signature Algorithm, RFC 8032).
 * - Asymmetric Key Scheme:
 *     - Public Key: Embedded in client application code for signature verification only.
 *     - Private Key: Kept strictly on the vendor/reseller licensing server in tools/keygen.
 *       NEVER committed to repository or bundled in the client distribution.
 * 
 * Limitations of Offline Client-Side Licensing (Explicit Constraints):
 * 1. Clock Manipulation: If a device is permanently offline, an attacker with root or admin
 *    access can roll back the OS system clock to prolong license expiration.
 * 2. Binary / Script Tampering: Client-side JavaScript running in a browser or PWA can be
 *    decompiled, intercepted, or modified via DevTools to force verification to return true.
 * 3. Clone Attacks: Browser storage (IndexedDB / LocalStorage) holding device identifiers can
 *    be duplicated or exported across virtual machines or parallel browser instances.
 * 
 * Security Protections Achieved:
 * 1. Forgery Proof: Impossible to generate a valid license without the vendor's private key.
 * 2. Tamper Evident: Any alteration of shop name, maxDevices, edition plan, or expiration
 *    invalidates the Ed25519 cryptographic signature immediately.
 */

export const POCKETBILL_OFFLINE_PUBLIC_KEY_HEX =
  '25e8a569caf6f3727895e8bd3f5ff36b2eb46580bdd682a11fb4cf1f41502b98';

export interface OfflineLicense {
  licenseId: string;
  shopName: string;
  gstin?: string;
  plan: 'starter' | 'professional' | 'enterprise';
  issuedAt: string;
  expiresAt: string; // ISO date YYYY-MM-DD
  maxDevices: number;
  resellerId: string;
  signature: string; // 64-byte Ed25519 hex signature (128 hex chars)
}

export interface LicenseVerificationResult {
  valid: boolean;
  isExpired: boolean;
  daysRemaining: number;
  error?: string;
  payload?: Omit<OfflineLicense, 'signature'>;
}

export function getCanonicalLicenseString(lic: Omit<OfflineLicense, 'signature'>): string {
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
 * Signs license payload using Ed25519 private key (used by keygen tool & test fixtures).
 */
export async function signLicenseWithEd25519(
  payload: Omit<OfflineLicense, 'signature'>,
  privateKeyPkcs8Hex: string
): Promise<string> {
  const privBytes = new Uint8Array(privateKeyPkcs8Hex.length / 2);
  for (let i = 0; i < privateKeyPkcs8Hex.length; i += 2) {
    privBytes[i / 2] = parseInt(privateKeyPkcs8Hex.substring(i, i + 2), 16);
  }

  const cryptoKey = await crypto.subtle.importKey(
    'pkcs8',
    privBytes,
    { name: 'Ed25519' },
    false,
    ['sign']
  );

  const canonical = getCanonicalLicenseString(payload);
  const data = new TextEncoder().encode(canonical);
  const sigBuffer = await crypto.subtle.sign('Ed25519', cryptoKey, data);

  return Array.from(new Uint8Array(sigBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Verifies offline license using Ed25519 public key.
 * Can be run completely offline with zero network connectivity.
 */
export async function verifyOfflineLicense(
  license: OfflineLicense,
  publicKeyHex = POCKETBILL_OFFLINE_PUBLIC_KEY_HEX
): Promise<LicenseVerificationResult> {
  if (!license || !license.signature) {
    return { valid: false, isExpired: true, daysRemaining: 0, error: 'License data missing or unformatted.' };
  }

  try {
    const pubBytes = new Uint8Array(publicKeyHex.length / 2);
    for (let i = 0; i < publicKeyHex.length; i += 2) {
      pubBytes[i / 2] = parseInt(publicKeyHex.substring(i, i + 2), 16);
    }

    const cryptoKey = await crypto.subtle.importKey(
      'raw',
      pubBytes,
      { name: 'Ed25519' },
      false,
      ['verify']
    );

    const canonical = getCanonicalLicenseString(license);
    const data = new TextEncoder().encode(canonical);

    const sigBytes = new Uint8Array(license.signature.length / 2);
    for (let i = 0; i < license.signature.length; i += 2) {
      sigBytes[i / 2] = parseInt(license.signature.substring(i, i + 2), 16);
    }

    const isValidSignature = await crypto.subtle.verify(
      'Ed25519',
      cryptoKey,
      sigBytes,
      data
    );

    if (!isValidSignature) {
      return {
        valid: false,
        isExpired: true,
        daysRemaining: 0,
        error: 'Cryptographic Ed25519 signature mismatch. License is invalid or forged.',
      };
    }

    // Check expiration date
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const expiryParts = license.expiresAt.split('-').map(Number);
    const expiryDate = new Date(expiryParts[0], expiryParts[1] - 1, expiryParts[2]);

    const diffTime = expiryDate.getTime() - today.getTime();
    const daysRemaining = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (daysRemaining < 0) {
      return {
        valid: false,
        isExpired: true,
        daysRemaining: 0,
        error: `License expired on ${license.expiresAt}. Contact reseller for renewal.`,
      };
    }

    return {
      valid: true,
      isExpired: false,
      daysRemaining,
      payload: license,
    };
  } catch (err: any) {
    return {
      valid: false,
      isExpired: true,
      daysRemaining: 0,
      error: `License verification failed: ${err?.message || err}`,
    };
  }
}

/**
 * Stable device fingerprint generator.
 *
 * Approach:
 * Combines browser origin persistent storage UUID with hardware attributes:
 * screen geometry, hardware concurrency, platform hash, and timezone.
 *
 * Inherent Browser Sandboxing Limits:
 * Modern web standards strictly prohibit web pages from querying hardware serials,
 * CPU IDs, or physical MAC addresses to prevent invasive cross-site user tracking.
 * If the user clears site data or uses Incognito mode, a new UUID is generated.
 */
export async function getStableDeviceFingerprint(): Promise<string> {
  const parts: string[] = [];

  // 1. Persistent UUID in localStorage if available
  let localUuid = '';
  try {
    localUuid = localStorage.getItem('pocketbill_device_uuid') || '';
    if (!localUuid && typeof crypto !== 'undefined' && crypto.randomUUID) {
      localUuid = crypto.randomUUID();
      localStorage.setItem('pocketbill_device_uuid', localUuid);
    }
  } catch {}
  parts.push(localUuid || 'offline-device-seed');

  // 2. Hardware profile
  if (typeof navigator !== 'undefined') {
    parts.push(navigator.userAgent || '');
    parts.push(String(navigator.hardwareConcurrency || 4));
    parts.push(navigator.platform || '');
    parts.push(navigator.language || 'en-IN');
  }

  // 3. Display geometry
  if (typeof screen !== 'undefined') {
    parts.push(`${screen.width}x${screen.height}`);
    parts.push(String(screen.colorDepth || 24));
  }

  // 4. Timezone
  try {
    parts.push(Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata');
  } catch {}

  const rawString = parts.join('|');
  const enc = new TextEncoder();
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(rawString));

  return Array.from(new Uint8Array(digest))
    .slice(0, 16)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
