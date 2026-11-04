import { describe, it, expect } from 'vitest';
import { imageDataToEscPosRaster, generatePrinterDoctorTestBytes } from '../indic-rasterizer';

describe('Block 9 (PR): Indic Rasterization & Thermal Printer Doctor', () => {
  it('converts RGBA pixel buffer into standard ESC/POS GS v 0 raster byte sequence', () => {
    const width = 16;
    const height = 4;
    const data = new Uint8ClampedArray(width * height * 4);

    // Make the first 8 pixels of row 0 black (RGBA: 0, 0, 0, 255)
    for (let x = 0; x < 8; x++) {
      const idx = x * 4;
      data[idx] = 0;     // R
      data[idx + 1] = 0; // G
      data[idx + 2] = 0; // B
      data[idx + 3] = 255; // A
    }

    const rasterBytes = imageDataToEscPosRaster(
      { width, height, data },
      { paperWidth: '58mm', threshold: 128 }
    );

    // Check header: GS v 0 0 xL xH yL yH
    expect(rasterBytes[0]).toBe(0x1d); // GS
    expect(rasterBytes[1]).toBe(0x76); // v
    expect(rasterBytes[2]).toBe(0x30); // 0
    expect(rasterBytes[3]).toBe(0x00); // normal mode

    // 16 pixels width = 2 bytes per line
    const xL = rasterBytes[4];
    const xH = rasterBytes[5];
    expect(xL + xH * 256).toBe(2);

    // 4 pixels height
    const yL = rasterBytes[6];
    const yH = rasterBytes[7];
    expect(yL + yH * 256).toBe(4);

    // Total length = 8 header bytes + (2 bytes * 4 rows = 8 bitmap bytes) = 16 bytes
    expect(rasterBytes.length).toBe(16);

    // First byte of row 0 should have all 8 bits set to 1 (0xFF) because first 8 pixels were black
    expect(rasterBytes[8]).toBe(0xff);
    // Second byte of row 0 should be 0x00 because pixels were transparent/white
    expect(rasterBytes[9]).toBe(0x00);
  });

  it('generates Printer Doctor diagnostic test bytes with ESC @ init and GS V cut commands', () => {
    const testBytes58 = generatePrinterDoctorTestBytes('58mm');
    expect(testBytes58.length).toBeGreaterThan(100);

    // Initial ESC @ (0x1B, 0x40)
    expect(testBytes58[0]).toBe(0x1b);
    expect(testBytes58[1]).toBe(0x40);

    // Contains diagnostic text
    const text = new TextDecoder().decode(testBytes58);
    expect(text).toContain('POCKETBILL PRINTER DOCTOR');
    expect(text).toContain('Paper Profile: 58MM');

    // Contains paper cut at end
    const lastBytes = Array.from(testBytes58.slice(-4));
    expect(lastBytes).toEqual([0x1d, 0x56, 0x42, 0x00]);
  });
});

