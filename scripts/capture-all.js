import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';

const SCREENSHOT_DIR = 'C:/Users/Karthik/.gemini/antigravity/brain/a5d84b82-0a63-4b46-8d21-584f61eb51a8/screenshots';
const CHROME_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

if (!fs.existsSync(SCREENSHOT_DIR)) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

async function run() {
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--window-size=1440,900'],
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  console.log('Navigating to http://localhost:5173...');
  await page.goto('http://localhost:5173', { waitUntil: 'networkidle0' });
  await new Promise((r) => setTimeout(r, 1500));

  // 1. POS Terminal with Empty Cart at 1440px
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'pos-empty-cart-1440px.png'), fullPage: false });
  console.log('Saved pos-empty-cart-1440px.png');

  // 2. POS Terminal at 1920px (Full HD)
  await page.setViewport({ width: 1920, height: 1080 });
  await new Promise((r) => setTimeout(r, 400));
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'pos-empty-cart-1920px.png'), fullPage: false });
  console.log('Saved pos-empty-cart-1920px.png');

  // 3. POS Terminal at 1366px (Standard Laptop)
  await page.setViewport({ width: 1366, height: 768 });
  await new Promise((r) => setTimeout(r, 400));
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'pos-empty-cart-1366px.png'), fullPage: false });
  console.log('Saved pos-empty-cart-1366px.png');

  // 4. POS Terminal at 1024px (Tablet Landscape / Compact Counter)
  await page.setViewport({ width: 1024, height: 768 });
  await new Promise((r) => setTimeout(r, 400));
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'pos-empty-cart-1024px.png'), fullPage: false });
  console.log('Saved pos-empty-cart-1024px.png');

  // Reset to 1440px for interaction testing
  await page.setViewport({ width: 1440, height: 900 });
  await new Promise((r) => setTimeout(r, 400));

  // 5. Add Multiple Products to Cart
  await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('.grid button'));
    if (cards[0]) cards[0].click();
    if (cards[1]) cards[1].click();
    if (cards[2]) cards[2].click();
  });
  await new Promise((r) => setTimeout(r, 600));
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'pos-multiple-items.png'), fullPage: false });
  console.log('Saved pos-multiple-items.png');

  // 6. Add many items to test internal scroll without pushing checkout button
  await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('.grid button'));
    for (let i = 3; i < Math.min(cards.length, 10); i++) {
      cards[i].click();
    }
  });
  await new Promise((r) => setTimeout(r, 600));
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'pos-many-items-scroll.png'), fullPage: false });
  console.log('Saved pos-many-items-scroll.png');

  // 7. Quick Bill Mode Active
  await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('header button'));
    const qbBtn = btns.find((b) => b.textContent && b.textContent.includes('Quick Bill'));
    if (qbBtn) qbBtn.click();
  });
  await new Promise((r) => setTimeout(r, 600));
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'pos-quick-bill-mode.png'), fullPage: false });
  console.log('Saved pos-quick-bill-mode.png');

  // Turn off Quick Bill mode
  await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('header button'));
    const qbBtn = btns.find((b) => b.textContent && b.textContent.includes('Quick Bill'));
    if (qbBtn) qbBtn.click();
  });
  await new Promise((r) => setTimeout(r, 400));

  // 8. Open Management Menu Dropdown from POS
  await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('header button'));
    const mgmtBtn = btns.find((b) => b.textContent && b.textContent.includes('Management'));
    if (mgmtBtn) mgmtBtn.click();
  });
  await new Promise((r) => setTimeout(r, 500));

  // Navigate to Overview & Insights
  await page.evaluate(() => {
    const items = Array.from(document.querySelectorAll('button'));
    const overviewItem = items.find((b) => b.textContent && b.textContent.includes('Overview & Insights'));
    if (overviewItem) overviewItem.click();
  });
  await new Promise((r) => setTimeout(r, 800));
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'management-overview.png'), fullPage: false });
  console.log('Saved management-overview.png');

  // 9. Products & Stock in Management Workspace
  await page.evaluate(() => {
    const sideBtns = Array.from(document.querySelectorAll('aside nav button'));
    const btn = sideBtns.find((b) => b.textContent && b.textContent.includes('Products & Stock'));
    if (btn) btn.click();
  });
  await new Promise((r) => setTimeout(r, 800));
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'management-products-datatable.png'), fullPage: false });
  console.log('Saved management-products-datatable.png');

  // 10. Customers & Khata in Management Workspace
  await page.evaluate(() => {
    const sideBtns = Array.from(document.querySelectorAll('aside nav button'));
    const btn = sideBtns.find((b) => b.textContent && b.textContent.includes('Customers'));
    if (btn) btn.click();
  });
  await new Promise((r) => setTimeout(r, 800));
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'management-customers-datatable.png'), fullPage: false });
  console.log('Saved management-customers-datatable.png');

  // 11. Invoice History in Management Workspace
  await page.evaluate(() => {
    const sideBtns = Array.from(document.querySelectorAll('aside nav button'));
    const btn = sideBtns.find((b) => b.textContent && b.textContent.includes('Invoice History'));
    if (btn) btn.click();
  });
  await new Promise((r) => setTimeout(r, 800));
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'management-invoices-datatable.png'), fullPage: false });
  console.log('Saved management-invoices-datatable.png');

  // 12. Return to POS Terminal via Emerald Button
  await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll('button')).find(
      (b) => b.textContent && (b.textContent.includes('Back to POS') || b.textContent.includes('Billing Terminal'))
    );
    if (btn) btn.click();
  });
  await new Promise((r) => setTimeout(r, 800));

  // MOBILE TESTS: 390px, 360px, 430px
  const viewports = [
    { name: 'mobile-pos-390px.png', width: 390, height: 844 },
    { name: 'mobile-pos-360px.png', width: 360, height: 780 },
    { name: 'mobile-pos-430px.png', width: 430, height: 932 },
  ];

  for (const vp of viewports) {
    const mPage = await browser.newPage();
    await mPage.setViewport({ width: vp.width, height: vp.height, isMobile: true, hasTouch: true });
    await mPage.goto('http://localhost:5173', { waitUntil: 'networkidle0' });
    await new Promise((r) => setTimeout(r, 1200));

    await mPage.screenshot({ path: path.join(SCREENSHOT_DIR, vp.name), fullPage: false });
    console.log(`Saved ${vp.name}`);

    // On 390px, also test mobile bottom sheet cart
    if (vp.width === 390) {
      await mPage.evaluate(() => {
        const card = document.querySelector('.grid button');
        if (card) card.click();
      });
      await new Promise((r) => setTimeout(r, 500));

      await mPage.evaluate(() => {
        const btns = Array.from(document.querySelectorAll('button'));
        const reviewBtn = btns.find((b) => b.textContent && b.textContent.includes('Review Cart'));
        if (reviewBtn) reviewBtn.click();
      });
      await new Promise((r) => setTimeout(r, 600));
      await mPage.screenshot({ path: path.join(SCREENSHOT_DIR, 'mobile-cart-bottom-sheet.png'), fullPage: false });
      console.log('Saved mobile-cart-bottom-sheet.png');
    }

    await mPage.close();
  }

  await browser.close();
  console.log('All QA screenshots captured successfully!');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
