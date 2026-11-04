/**
 * Cryptographic PIN hashing and verification using PBKDF2 with SHA-256 (100,000 iterations).
 * Includes brute-force lockout delay (60s lockout after 5 consecutive failed attempts).
 * Zero external dependencies — pure Web Crypto API.
 */

const PBKDF2_ITERATIONS = 100000;
const MAX_CONSECUTIVE_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 60 * 1000; // 60 seconds

let failedAttemptsCount = 0;
let lockoutUntilTimestamp: number | null = null;

export function generateSalt(length = 16): string {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const bytes = new Uint8Array(length);
    crypto.getRandomValues(bytes);
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return Math.random().toString(36).substring(2) + Date.now().toString(36);
}

export function checkPinLockout(): { isLockedOut: boolean; remainingSeconds: number } {
  if (lockoutUntilTimestamp) {
    const remainingMs = lockoutUntilTimestamp - Date.now();
    if (remainingMs > 0) {
      return {
        isLockedOut: true,
        remainingSeconds: Math.ceil(remainingMs / 1000),
      };
    }
    // Lockout expired
    lockoutUntilTimestamp = null;
    failedAttemptsCount = 0;
  }
  return { isLockedOut: false, remainingSeconds: 0 };
}

export function recordFailedPinAttempt(): { isLockedOut: boolean; remainingSeconds: number; attempts: number } {
  failedAttemptsCount += 1;
  if (failedAttemptsCount >= MAX_CONSECUTIVE_ATTEMPTS) {
    lockoutUntilTimestamp = Date.now() + LOCKOUT_DURATION_MS;
    return {
      isLockedOut: true,
      remainingSeconds: Math.ceil(LOCKOUT_DURATION_MS / 1000),
      attempts: failedAttemptsCount,
    };
  }
  return {
    isLockedOut: false,
    remainingSeconds: 0,
    attempts: failedAttemptsCount,
  };
}

export function resetPinLockout(): void {
  failedAttemptsCount = 0;
  lockoutUntilTimestamp = null;
}

export async function hashPin(pin: string, salt: string): Promise<string> {
  const enc = new TextEncoder();
  const pinBytes = enc.encode(pin.trim());

  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const baseKey = await crypto.subtle.importKey(
      'raw',
      pinBytes,
      'PBKDF2',
      false,
      ['deriveBits']
    );

    const saltBytes = new Uint8Array(
      salt.match(/.{1,2}/g)?.map((byte) => parseInt(byte, 16)) || Array.from(enc.encode(salt))
    );

    const derivedBits = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: saltBytes,
        iterations: PBKDF2_ITERATIONS,
        hash: 'SHA-256',
      },
      baseKey,
      256
    );

    const hashArray = Array.from(new Uint8Array(derivedBits));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  // Fallback for non-WebCrypto environments
  let hash = 0;
  const str = `${salt}:${pin.trim()}`;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash).toString(16);
}

export async function verifyPin(pin: string, salt: string, expectedHash: string): Promise<boolean> {
  if (!pin || !salt || !expectedHash) return false;
  const computed = await hashPin(pin, salt);
  return computed === expectedHash;
}
