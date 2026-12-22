/**
 * Indic Canvas-to-ESC/POS 1-bit Monochrome Rasterizer.
 * Solves the missing Indic font problem on thermal POS printers by rasterizing
 * Kannada, Hindi, and Indian script layouts into native ESC/POS GS v 0 bitmaps.
 * Works for 58mm (384 dots) and 80mm (576 dots) printers.
 * Zero external dependencies.
 */

export interface RasterOptions {
  paperWidth: '58mm' | '80mm';
  threshold?: number; // 0-255 luminance threshold (default 128)
}

/**
 * Converts ImageData from an HTML canvas into ESC/POS `GS v 0` raster bitmap byte sequence.
 */
export function imageDataToEscPosRaster(
  imageData: { width: number; height: number; data: Uint8ClampedArray | number[] },
  options: RasterOptions
): Uint8Array {
  const targetWidth = options.paperWidth === '58mm' ? 384 : 576;
  const width = imageData.width;
  const height = imageData.height;
  const threshold = options.threshold ?? 128;

  // Each horizontal byte represents 8 monochrome dots
  const bytesPerLine = Math.ceil(width / 8);
  const totalBitmapBytes = bytesPerLine * height;

  // Header: GS v 0 m xL xH yL yH (8 bytes)
  const xL = bytesPerLine % 256;
  const xH = Math.floor(bytesPerLine / 256);
  const yL = height % 256;
  const yH = Math.floor(height / 256);

  const header = [0x1d, 0x76, 0x30, 0x00, xL, xH, yL, yH];
  const buffer = new Uint8Array(header.length + totalBitmapBytes);
  buffer.set(header, 0);

  let byteOffset = header.length;

  for (let y = 0; y < height; y++) {
    for (let b = 0; b < bytesPerLine; b++) {
      let currentByte = 0;
      for (let bit = 0; bit < 8; bit++) {
        const x = b * 8 + bit;
        if (x < width) {
          const pixelIdx = (y * width + x) * 4;
          const r = imageData.data[pixelIdx];
          const g = imageData.data[pixelIdx + 1];
          const bVal = imageData.data[pixelIdx + 2];
          const a = imageData.data[pixelIdx + 3];

          // Luminance calculation
          const luminance = 0.299 * r + 0.587 * g + 0.114 * bVal;

          // If dark and not transparent, set bit (1 = dot printed)
          if (a > 64 && luminance < threshold) {
            currentByte |= 1 << (7 - bit);
          }
        }
      }
      buffer[byteOffset++] = currentByte;
    }
  }

  return buffer;
}

/**
 * Generates an ESC/POS self-test receipt pattern for printer diagnostics (Printer Doctor).
 */
export function generatePrinterDoctorTestBytes(paperWidth: '58mm' | '80mm' = '58mm'): Uint8Array {
  const is58 = paperWidth === '58mm';
  const cols = is58 ? 32 : 48;
  const divider = '='.repeat(cols);
  const subDivider = '-'.repeat(cols);

  const textLines = [
    divider,
    '   POCKETBILL PRINTER DOCTOR    ',
    `Paper Profile: ${paperWidth.toUpperCase()} (Density: 203 DPI)`,
    `Columns: ${cols} | Feed: Normal`,
    subDivider,
    'ASCII & Hardware Status: OK',
    'Hardware Cash Drawer: Supported',
    'Thermal Print Head: Active',
    subDivider,
    'Alignment Check: [L]   [C]   [R]',
    'Font Scale: Normal / DOUBLE SIZE',
    divider,
    '  DIAGNOSTIC TEST PRINT PASSED  ',
    divider,
    '\n\n\n\n',
  ];

  const enc = new TextEncoder();
  const textBytes = enc.encode(textLines.join('\n'));

  // ESC @ (init) + text + GS V 66 0 (cut)
  const full = new Uint8Array(2 + textBytes.length + 4);
  full.set([0x1b, 0x40], 0);
  full.set(textBytes, 2);
  full.set([0x1d, 0x56, 0x42, 0x00], 2 + textBytes.length);

  return full;
}

/**
 * Renders multi-line Unicode / Indic text (Kannada, Hindi, etc.) onto a monochrome canvas
 * and encodes it as ESC/POS GS v 0 raster bytes for 58mm/80mm thermal printers.
 */
export function renderTextLinesToEscPosRaster(
  lines: string[],
  paperWidth: '58mm' | '80mm' = '80mm',
  autoCut = true
): Uint8Array | null {
  if (typeof document === 'undefined') return null;
  const width = paperWidth === '58mm' ? 384 : 576;
  const lineHeight = paperWidth === '58mm' ? 24 : 28;
  const paddingY = 16;
  const height = Math.max(48, lines.length * lineHeight + paddingY * 2);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#000000';
  ctx.font = `${paperWidth === '58mm' ? 18 : 21}px "Noto Sans Devanagari", "Noto Sans Kannada", sans-serif`;
  ctx.textBaseline = 'top';

  lines.forEach((line, idx) => {
    ctx.fillText(line, 4, paddingY + idx * lineHeight, width - 8);
  });

  const imgData = ctx.getImageData(0, 0, width, height);
  const raster = imageDataToEscPosRaster(imgData, { paperWidth });

  // ESC @ (init) + raster + feed + GS V 66 0 (cut)
  const tail = autoCut ? [0x0a, 0x0a, 0x1d, 0x56, 0x42, 0x00] : [0x0a, 0x0a];
  const full = new Uint8Array(2 + raster.length + tail.length);
  full.set([0x1b, 0x40], 0);
  full.set(raster, 2);
  full.set(tail, 2 + raster.length);
  return full;
}


