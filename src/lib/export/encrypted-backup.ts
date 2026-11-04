/**
 * Military-grade AES-GCM 256-bit encrypted backup with PBKDF2 key derivation.
 * PBKDF2: 200,000 iterations, SHA-256, 16-byte cryptographically secure salt, 12-byte IV.
 * Zero external dependencies — pure Web Crypto API.
 */

import { downloadFile } from './json-backup';

export interface EncryptedBackupEnvelope {
  format: 'pocketbill_encrypted_v1';
  kdf: 'PBKDF2';
  iterations: number;
  hash: 'SHA-256';
  saltHex: string;
  ivHex: string;
  ciphertextBase64: string;
  createdAt: string;
}

function bufToHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBuf(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.substring(i, i + 2), 16);
  }
  return bytes;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
}

async function deriveAesKey(
  password: string,
  saltBuffer: Uint8Array,
  iterations: number
): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  return await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBuffer as any,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/**
 * Encrypts a plain JSON database string with AES-GCM 256-bit using PBKDF2 (200k iterations).
 */
export async function encryptBackup(rawJson: string, password: string): Promise<string> {
  if (!password || password.length < 6) {
    throw new Error('Encryption password must be at least 6 characters long.');
  }

  const salt = new Uint8Array(16);
  const iv = new Uint8Array(12);
  crypto.getRandomValues(salt);
  crypto.getRandomValues(iv);

  const iterations = 200000;
  const key = await deriveAesKey(password, salt, iterations);

  const enc = new TextEncoder();
  const plaintextBuffer = enc.encode(rawJson);

  const ciphertext = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
    },
    key,
    plaintextBuffer
  );

  const envelope: EncryptedBackupEnvelope = {
    format: 'pocketbill_encrypted_v1',
    kdf: 'PBKDF2',
    iterations,
    hash: 'SHA-256',
    saltHex: bufToHex(salt.buffer),
    ivHex: bufToHex(iv.buffer),
    ciphertextBase64: arrayBufferToBase64(ciphertext),
    createdAt: new Date().toISOString(),
  };

  return JSON.stringify(envelope, null, 2);
}

/**
 * Decrypts an AES-GCM encrypted backup envelope back into plain JSON.
 * Throws on incorrect password or tampered ciphertext.
 */
export async function decryptBackup(
  encryptedJsonString: string,
  password: string
): Promise<string> {
  let envelope: EncryptedBackupEnvelope;
  try {
    envelope = JSON.parse(encryptedJsonString);
  } catch {
    throw new Error('Invalid encrypted backup file format.');
  }

  if (envelope.format !== 'pocketbill_encrypted_v1') {
    throw new Error('Unsupported encrypted backup version or format.');
  }

  const salt = hexToBuf(envelope.saltHex);
  const iv = hexToBuf(envelope.ivHex);
  const ciphertextBuffer = base64ToArrayBuffer(envelope.ciphertextBase64);

  const key = await deriveAesKey(password, salt, envelope.iterations || 200000);

  try {
    const decryptedBuffer = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: iv as any,
      },
      key,
      ciphertextBuffer
    );

    const dec = new TextDecoder();
    return dec.decode(decryptedBuffer);
  } catch {
    throw new Error('Decryption failed. Incorrect password or corrupted backup file.');
  }
}

/**
 * Saves a backup file directly to a local directory using File System Access API where available.
 * Gracefully falls back to browser file download.
 */
export async function saveBackupToFolder(
  fileName: string,
  content: string
): Promise<{ success: boolean; directorySupported: boolean; error?: string }> {
  try {
    if (typeof window !== 'undefined' && 'showDirectoryPicker' in window) {
      const dirHandle = await (window as any).showDirectoryPicker();
      const fileHandle = await dirHandle.getFileHandle(fileName, { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(content);
      await writable.close();
      return { success: true, directorySupported: true };
    }
  } catch (err: any) {
    if (err.name === 'AbortError') {
      return { success: false, directorySupported: true, error: 'Folder selection was cancelled.' };
    }
  }

  // Fallback to browser file download
  try {
    downloadFile(content, fileName, 'application/json');
    return { success: true, directorySupported: false };
  } catch (err: any) {
    return { success: false, directorySupported: false, error: err?.message || 'Download failed' };
  }
}
