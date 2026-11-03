import puppeteer from 'puppeteer-core';
import fs from 'fs';
import path from 'path';

const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const artifactDir = 'C:\\Users\\Karthik\\.gemini\\antigravity\\brain\\a5d84b82-0a63-4b46-8d21-584f61eb51a8\\screenshots';

if (!fs.existsSync(artifactDir)) {
  fs.mkdirSync(artifactDir, { recursive: true });
}

async function run() {
  const browser = await puppeteer.launch({
    executablePath: chromePath,
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();

  // Test 1: Mobile 360px (User's device size) on Products page
  await page.setViewport({ width: 360, height: 740, deviceScaleFactor: 2 });
  await page.goto('http://localhost:4173', { waitUntil: 'networkidle0' });
  await page.waitForSelector('header');

  // Go to Products view via BottomNav
  await page.evaluate(() => {
    const nav = document.querySelector('nav');
    if (nav) {
      const buttons = Array.from(nav.querySelectorAll('button'));
      const b = buttons.find(el => el.textContent && el.textContent.includes('Products'));
      if (b) b.click();
    }
  });

  await new Promise(r => setTimeout(r, 1000));
  await page.screenshot({ path: path.join(artifactDir, 'mobile-products-360px-fixed.png') });
  console.log('Saved mobile-products-360px-fixed.png');

  // Test 2: Mobile 390px on Products page with PWA banner visible
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  await page.screenshot({ path: path.join(artifactDir, 'mobile-products-390px-fixed.png') });
  console.log('Saved mobile-products-390px-fixed.png');

  // Test 3: Click "App" or "Install" to open PwaInstallModal
  await page.evaluate(() => {
    const buttons = Array.from(document.querySelectorAll('button'));
    const btn = buttons.find(b => b.textContent && (b.textContent.includes('Install') || b.textContent.includes('App')));
    if (btn) btn.click();
  });
  await new Promise(r => setTimeout(r, 800));
  await page.screenshot({ path: path.join(artifactDir, 'mobile-pwa-install-modal.png') });
  console.log('Saved mobile-pwa-install-modal.png');

  // Test 4: Close modal and open BottomNav "More" drawer
  await page.evaluate(() => {
    const closeBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.includes('Close'));
    if (closeBtn) closeBtn.click();
  });
  await new Promise(r => setTimeout(r, 500));

  await page.evaluate(() => {
    const nav = document.querySelector('nav');
    if (nav) {
      const buttons = Array.from(nav.querySelectorAll('button'));
      const moreBtn = buttons.find(b => b.textContent && b.textContent.includes('More'));
      if (moreBtn) moreBtn.click();
    }
  });
  await new Promise(r => setTimeout(r, 800));
  await page.screenshot({ path: path.join(artifactDir, 'mobile-more-drawer-pwa.png') });
  console.log('Saved mobile-more-drawer-pwa.png');

  // Test 5: Desktop 1440px Management Overview with persistent Install App in sidebar & header
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await page.goto('http://localhost:4173', { waitUntil: 'networkidle0' });
  await page.evaluate(() => {
    // Open Management dropdown in POS TopBar
    const buttons = Array.from(document.querySelectorAll('button'));
    const mgmtBtn = buttons.find(b => b.textContent && b.textContent.includes('Management'));
    if (mgmtBtn) mgmtBtn.click();
  });
  await new Promise(r => setTimeout(r, 500));
  await page.evaluate(() => {
    // Click Products & Stock in management dropdown
    const buttons = Array.from(document.querySelectorAll('button'));
    const pBtn = buttons.find(b => b.textContent && b.textContent.includes('Products & Stock'));
    if (pBtn) pBtn.click();
  });
  await new Promise(r => setTimeout(r, 1000));
  await page.screenshot({ path: path.join(artifactDir, 'desktop-management-pwa.png') });
  console.log('Saved desktop-management-pwa.png');

  await browser.close();
  console.log('All verification screenshots captured successfully!');
}

run().catch(err => {
  console.error('Error running verification:', err);
  process.exit(1);
});
