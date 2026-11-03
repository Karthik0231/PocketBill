import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';

const CHROME_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PUBLIC_DIR = path.resolve('public');

if (!fs.existsSync(PUBLIC_DIR)) {
  fs.mkdirSync(PUBLIC_DIR, { recursive: true });
}

const svgTemplate = (size) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    <linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#162d24" />
      <stop offset="100%" stop-color="#0a1611" />
    </linearGradient>
    <linearGradient id="gold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#fde68a" />
      <stop offset="100%" stop-color="#d97706" />
    </linearGradient>
  </defs>
  <!-- Background with rounded corners -->
  <rect width="${size}" height="${size}" rx="${size * 0.22}" fill="url(#grad)" />
  <rect x="${size * 0.02}" y="${size * 0.02}" width="${size * 0.96}" height="${size * 0.96}" rx="${size * 0.2}" fill="none" stroke="url(#gold)" stroke-width="${size * 0.025}" stroke-opacity="0.4" />
  
  <!-- PB Letters & Retail Cart Icon -->
  <g fill="none" stroke="url(#gold)" stroke-width="${size * 0.04}" stroke-linecap="round" stroke-linejoin="round">
    <path d="M ${size * 0.3} ${size * 0.38} L ${size * 0.3} ${size * 0.72}" />
    <path d="M ${size * 0.3} ${size * 0.38} C ${size * 0.48} ${size * 0.38}, ${size * 0.48} ${size * 0.52}, ${size * 0.3} ${size * 0.52}" />
    <path d="M ${size * 0.54} ${size * 0.38} L ${size * 0.54} ${size * 0.72}" />
    <path d="M ${size * 0.54} ${size * 0.38} C ${size * 0.72} ${size * 0.38}, ${size * 0.72} ${size * 0.52}, ${size * 0.54} ${size * 0.52}" />
    <path d="M ${size * 0.54} ${size * 0.52} C ${size * 0.74} ${size * 0.52}, ${size * 0.74} ${size * 0.72}, ${size * 0.54} ${size * 0.72}" />
  </g>
  <!-- Small Rupee / Indian Retail Accent dot -->
  <circle cx="${size * 0.72}" cy="${size * 0.28}" r="${size * 0.045}" fill="#10b981" />
</svg>
`;

async function generate() {
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: 'new',
    args: ['--no-sandbox', '--disable-gpu'],
  });

  const page = await browser.newPage();

  // Save SVG
  fs.writeFileSync(path.join(PUBLIC_DIR, 'mask-icon.svg'), svgTemplate(512).trim());

  const sizes = [
    { name: 'pwa-192x192.png', size: 192 },
    { name: 'pwa-512x512.png', size: 512 },
    { name: 'apple-touch-icon.png', size: 180 },
    { name: 'favicon.png', size: 64 },
  ];

  for (const { name, size } of sizes) {
    await page.setViewport({ width: size, height: size });
    const svg = svgTemplate(size);
    await page.setContent(`<!DOCTYPE html><html><body style="margin:0;padding:0;overflow:hidden;background:transparent;">${svg}</body></html>`);
    await page.screenshot({
      path: path.join(PUBLIC_DIR, name),
      omitBackground: true,
    });
    console.log(`Generated ${name} (${size}x${size})`);
  }

  await browser.close();
  console.log('All PWA assets generated successfully in public/');
}

generate().catch(console.error);

