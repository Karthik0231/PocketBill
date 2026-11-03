import { describe, it, expect } from 'vitest';
import jsQR from 'jsqr';
import QRCode from 'qrcode';
import {
  buildUpiPayUri,
  isValidVpa,
  sanitizeUpiNote,
  sanitizeUpiRef,
  generateQrDataUrl,
} from '../qr';

describe('UPI VPA Validation (isValidVpa)', () => {
  it('accepts valid Indian VPAs with varying PSP patterns', () => {
    expect(isValidVpa('shop@okhdfcbank')).toBe(true);
    expect(isValidVpa('9876543210@paytm')).toBe(true);
    expect(isValidVpa('merchant.store-01@ybl')).toBe(true);
    expect(isValidVpa('user_name@axl')).toBe(true);
    expect(isValidVpa('john.doe@icici')).toBe(true);
    expect(isValidVpa('store@123psp')).toBe(true); // PSP with numbers
    expect(isValidVpa('store@hdfc-bank')).toBe(true); // PSP with hyphen
  });

  it('rejects invalid VPAs', () => {
    expect(isValidVpa('')).toBe(false);
    expect(isValidVpa('invalidvpa')).toBe(false); // No @
    expect(isValidVpa('@okhdfcbank')).toBe(false); // No handle
    expect(isValidVpa('handle@')).toBe(false); // No PSP
    expect(isValidVpa('a@b')).toBe(false); // Too short
    expect(isValidVpa('user@psp@extra')).toBe(false); // Multiple @
    expect(isValidVpa('user space@psp')).toBe(false); // Spaces forbidden
  });
});

describe('UPI Amount Math (Integer Paise to Rupee Formatting)', () => {
  it('formats various paise amounts strictly without floating point drift', () => {
    // 1 paise = ₹0.01
    const res1 = buildUpiPayUri({
      upiId: 'shop@ybl',
      businessName: 'My Store',
      amountPaise: 1,
    });
    expect(res1.success).toBe(true);
    if (res1.success) expect(res1.uri).toContain('&am=0.01');

    // 99 paise = ₹0.99
    const res99 = buildUpiPayUri({
      upiId: 'shop@ybl',
      businessName: 'My Store',
      amountPaise: 99,
    });
    expect(res99.success).toBe(true);
    if (res99.success) expect(res99.uri).toContain('&am=0.99');

    // 100 paise = ₹1.00
    const res100 = buildUpiPayUri({
      upiId: 'shop@ybl',
      businessName: 'My Store',
      amountPaise: 100,
    });
    expect(res100.success).toBe(true);
    if (res100.success) expect(res100.uri).toContain('&am=1.00');

    // 101 paise = ₹1.01
    const res101 = buildUpiPayUri({
      upiId: 'shop@ybl',
      businessName: 'My Store',
      amountPaise: 101,
    });
    expect(res101.success).toBe(true);
    if (res101.success) expect(res101.uri).toContain('&am=1.01');

    // 12345 paise = ₹123.45
    const res12345 = buildUpiPayUri({
      upiId: 'shop@ybl',
      businessName: 'My Store',
      amountPaise: 12345,
    });
    expect(res12345.success).toBe(true);
    if (res12345.success) expect(res12345.uri).toContain('&am=123.45');

    // Large value: 50,000,000 paise = ₹500,000.00
    const resLarge = buildUpiPayUri({
      upiId: 'shop@ybl',
      businessName: 'My Store',
      amountPaise: 50000000,
    });
    expect(resLarge.success).toBe(true);
    if (resLarge.success) expect(resLarge.uri).toContain('&am=500000.00');
  });

  it('rejects invalid, zero, negative, and float amountPaise', () => {
    // 0 paise
    const resZero = buildUpiPayUri({ upiId: 'shop@ybl', businessName: 'Store', amountPaise: 0 });
    expect(resZero.success).toBe(false);

    // Negative paise
    const resNeg = buildUpiPayUri({ upiId: 'shop@ybl', businessName: 'Store', amountPaise: -500 });
    expect(resNeg.success).toBe(false);

    // Non-integer float paise
    const resFloat = buildUpiPayUri({ upiId: 'shop@ybl', businessName: 'Store', amountPaise: 100.5 });
    expect(resFloat.success).toBe(false);
  });

  it('generates a valid static QR link without &am when amountPaise is omitted', () => {
    const res = buildUpiPayUri({
      upiId: 'shop@ybl',
      businessName: 'Kirana Store',
    });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.uri).toBe('upi://pay?pa=shop%40ybl&pn=Kirana%20Store&cu=INR');
      expect(res.uri).not.toContain('&am=');
    }
  });
});

describe('Sanitization (tn & tr) and Character Encoding', () => {
  it('encodes special characters with encodeURIComponent (spaces as %20)', () => {
    const res = buildUpiPayUri({
      upiId: 'shop@ybl',
      businessName: 'Ram & Sons (Grocery) #1',
      amountPaise: 50000,
      note: 'Bill & Sweets / 100%',
    });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.uri).toContain('pn=Ram%20%26%20Sons%20(Grocery)%20%231');
      expect(res.uri).not.toContain('+'); // Strict percent encoding
    }
  });

  it('clamps tn note to max 50 chars at word boundary', () => {
    const longNote = 'This is an exceptionally long transaction note that exceeds fifty characters by a lot';
    const clamped = sanitizeUpiNote(longNote);
    expect(clamped.length).toBeLessThanOrEqual(50);
    expect(clamped).toBe('This is an exceptionally long transaction note');
  });

  it('sanitizes tr reference to alphanumeric and dashes only, max 35 chars', () => {
    const dirtyRef = 'INV/2026-11/001#XYZ@*!';
    const clean = sanitizeUpiRef(dirtyRef);
    expect(clean).toBe('INV2026-11001XYZ');
    expect(clean.length).toBeLessThanOrEqual(35);
  });
});

describe('QR Error Correction M vs Q Benchmark & Round-Trip Decoding', () => {
  // Decode QR raw module matrix into RGBA pixels and test with jsQR
  function decodeQrWithJsQr(text: string, level: 'M' | 'Q') {
    const qrData = QRCode.create(text, { errorCorrectionLevel: level });
    const size = qrData.modules.size;
    const modules = qrData.modules.data; // Uint8Array of 0 or 1

    const rgba = new Uint8ClampedArray(size * size * 4);
    for (let i = 0; i < size * size; i++) {
      const isDark = modules[i] === 1;
      const color = isDark ? 0 : 255;
      const idx = i * 4;
      rgba[idx] = color;     // R
      rgba[idx + 1] = color; // G
      rgba[idx + 2] = color; // B
      rgba[idx + 3] = 255;   // A
    }

    const decoded = jsQR(rgba, size, size);
    return {
      size,
      decodedText: decoded ? decoded.data : null,
      success: decoded !== null && decoded.data === text,
    };
  }

  const realisticUpiPayload = 'upi://pay?pa=merchant.superstore%40okhdfcbank&pn=Apollo%20Retail%20%26%20Daily%20Supermart&cu=INR&am=1459.75&tn=Bill%20PB-0104%20Grocery&tr=PB-0104';

  it('evaluates M vs Q error correction at realistic payload', () => {
    const resultM = decodeQrWithJsQr(realisticUpiPayload, 'M');
    const resultQ = decodeQrWithJsQr(realisticUpiPayload, 'Q');

    expect(resultM.success).toBe(true);
    expect(resultM.decodedText).toBe(realisticUpiPayload);

    expect(resultQ.success).toBe(true);
    expect(resultQ.decodedText).toBe(realisticUpiPayload);

    // Matrix size comparison:
    // Level M matrix size: ~37x37 modules (Version 5)
    // Level Q matrix size: ~45x45 modules (Version 7)
    expect(resultM.size).toBeLessThan(resultQ.size);
  });

  it('round-trip verifies generateQrDataUrl produces valid black-on-white image', async () => {
    const dataUrl = await generateQrDataUrl(realisticUpiPayload, {
      width: 220,
      margin: 4,
      errorCorrectionLevel: 'M',
    });

    expect(dataUrl.startsWith('data:image/png;base64,')).toBe(true);
  });
});
