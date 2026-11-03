import QRCode from 'qrcode';

export interface UpiPayParams {
  upiId: string;
  businessName: string;
  amountPaise?: number; // Integer paise strictly (e.g. 10000 = ₹100.00). Omit for static QR.
  note?: string; // Optional payment note / purpose
  invoiceNumber?: string; // Reference invoice number for 'tr' parameter
}

export type UpiUriResult =
  | { success: true; uri: string }
  | { success: false; error: string };

/**
 * Validates Indian UPI VPA (Virtual Payment Address).
 * Pattern: <handle>@<psp>
 * Handle: 2-256 chars containing letters, numbers, dots, hyphens, underscores.
 * PSP: 2-64 chars containing letters, numbers, dots, hyphens (e.g., okhdfcbank, ybl, axl, paytm, 8976543210@paytm).
 */
export function isValidVpa(vpa: string): boolean {
  if (!vpa || typeof vpa !== 'string') return false;
  const trimmed = vpa.trim();
  if (trimmed.length < 5 || trimmed.length > 320) return false;

  const parts = trimmed.split('@');
  if (parts.length !== 2) return false;

  const [handle, psp] = parts;
  const handleRegex = /^[a-zA-Z0-9.\-_]{2,256}$/;
  const pspRegex = /^[a-zA-Z0-9.\-]{2,64}$/;

  return handleRegex.test(handle) && pspRegex.test(psp);
}

/**
 * Clamps note string (tn) to max 50 ASCII-safe characters, truncating at a word boundary.
 */
export function sanitizeUpiNote(note: string): string {
  if (!note || typeof note !== 'string') return '';
  // Convert non-ASCII characters or strip unsafe characters
  const asciiOnly = note.replace(/[^\x20-\x7E]/g, ' ').replace(/\s+/g, ' ').trim();
  if (asciiOnly.length <= 50) return asciiOnly;

  // Truncate at word boundary within 50 chars
  const truncated = asciiOnly.slice(0, 50);
  const lastSpace = truncated.lastIndexOf(' ');
  if (lastSpace > 20) {
    return truncated.slice(0, lastSpace).trim();
  }
  return truncated.trim();
}

/**
 * Sanitizes invoice reference (tr) parameter to alphanumeric and dashes only, max 35 chars.
 */
export function sanitizeUpiRef(ref: string): string {
  if (!ref || typeof ref !== 'string') return '';
  return ref.replace(/[^a-zA-Z0-9\-]/g, '').slice(0, 35);
}

/**
 * Builds standard NPCI UPI payment URI with integer paise arithmetic.
 * Format: upi://pay?pa=<vpa>&pn=<name>&am=<rupees>&cu=INR&tn=<note>&tr=<ref>
 */
export function buildUpiPayUri(params: UpiPayParams): UpiUriResult {
  const { upiId, businessName, amountPaise, note, invoiceNumber } = params;

  if (!upiId || typeof upiId !== 'string' || !isValidVpa(upiId)) {
    return {
      success: false,
      error: `Invalid UPI ID format: "${upiId || ''}". Expected handle@psp (e.g. shopname@okhdfcbank).`,
    };
  }

  const cleanName = (businessName || 'Merchant').trim();
  if (!cleanName) {
    return { success: false, error: 'Merchant business name is required for UPI QR.' };
  }

  let uri = `upi://pay?pa=${encodeURIComponent(upiId.trim())}&pn=${encodeURIComponent(cleanName)}&cu=INR`;

  // Format amount using integer paise math (NO float division, NO toFixed)
  if (amountPaise !== undefined) {
    if (typeof amountPaise !== 'number' || isNaN(amountPaise) || !Number.isInteger(amountPaise)) {
      return {
        success: false,
        error: `Invalid amountPaise: ${amountPaise}. Must be an integer number of paise.`,
      };
    }

    if (amountPaise <= 0) {
      return {
        success: false,
        error: `Amount must be greater than zero paise. Received: ${amountPaise}`,
      };
    }

    const rupeesWhole = Math.floor(amountPaise / 100);
    const paisePart = String(amountPaise % 100).padStart(2, '0');
    const rupeeString = `${rupeesWhole}.${paisePart}`;

    uri += `&am=${encodeURIComponent(rupeeString)}`;
  }

  // Transaction note (tn) max 50 chars at word boundary
  const noteSource = note || (invoiceNumber ? `Invoice ${invoiceNumber}` : '');
  const cleanNote = sanitizeUpiNote(noteSource);
  if (cleanNote) {
    uri += `&tn=${encodeURIComponent(cleanNote)}`;
  }

  // Transaction reference (tr) max 35 chars
  if (invoiceNumber) {
    const cleanRef = sanitizeUpiRef(invoiceNumber);
    if (cleanRef) {
      uri += `&tr=${encodeURIComponent(cleanRef)}`;
    }
  }

  return { success: true, uri };
}

export interface QrOptions {
  width?: number;
  margin?: number; // Quiet zone modules (default: 4 per ISO 18004)
  errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H';
}

/**
 * Generates data URL for QR code.
 * Strict standard:
 * - Quiet zone: 4 modules default
 * - Color: Pure black (#000000) on white (#ffffff) always (even in dark mode) for optical scan contrast
 * - Error correction: 'M' (standard 15%) or 'Q' (25% for high-density / thermal prints)
 */
export async function generateQrDataUrl(
  text: string,
  options?: QrOptions
): Promise<string> {
  const width = options?.width || 228; // 57 modules * 4px integer scale
  const margin = options?.margin ?? 4; // ISO standard 4 modules
  const errorCorrectionLevel = options?.errorCorrectionLevel || 'M';

  return QRCode.toDataURL(text, {
    width,
    margin,
    color: {
      dark: '#000000',
      light: '#ffffff',
    },
    errorCorrectionLevel,
  });
}
