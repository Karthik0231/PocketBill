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
    args: ['--no-sandbox', '--disable-gpu', '--window-size=1280,800'],
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });

  console.log('Navigating to http://localhost:5173...');
  await page.goto('http://localhost:5173', { waitUntil: 'networkidle0' });
  await new Promise((r) => setTimeout(r, 1800));

  // 1. Normal POS with product catalogue
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '01-pos-catalogue.png'), fullPage: false });
  console.log('Saved 01-pos-catalogue.png');

  // Add multiple items to cart by clicking product cards
  await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('.grid button'));
    if (cards.length > 0) cards[0].click();
    if (cards.length > 1) cards[1].click();
  });
  await new Promise((r) => setTimeout(r, 600));

  // 2. POS with multiple cart items
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '02-pos-cart-multiple.png'), fullPage: false });
  console.log('Saved 02-pos-cart-multiple.png');

  // 3. Quick Bill mode
  await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button'));
    const quickBillBtn = btns.find((b) => (b.title && b.title.includes('Quick Bill')) || (b.textContent && b.textContent.includes('Quick Bill')));
    if (quickBillBtn) quickBillBtn.click();
  });
  await new Promise((r) => setTimeout(r, 600));
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '03-pos-quick-bill.png'), fullPage: false });
  console.log('Saved 03-pos-quick-bill.png');

  // Toggle back to normal POS
  await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button'));
    const quickBillBtn = btns.find((b) => (b.title && b.title.includes('Quick Bill')) || (b.textContent && b.textContent.includes('Quick Bill')));
    if (quickBillBtn) quickBillBtn.click();
  });
  await new Promise((r) => setTimeout(r, 400));

  // 4. Dashboard (Overview)
  await page.evaluate(() => {
    const navItems = Array.from(document.querySelectorAll('aside nav button'));
    const btn = navItems.find((b) => b.textContent && b.textContent.includes('Overview'));
    if (btn) btn.click();
  });
  await new Promise((r) => setTimeout(r, 800));
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '04-dashboard.png'), fullPage: false });
  console.log('Saved 04-dashboard.png');

  // 5. Products view with Advanced DataTable
  await page.evaluate(() => {
    const navItems = Array.from(document.querySelectorAll('aside nav button'));
    const btn = navItems.find((b) => b.textContent && b.textContent.includes('Products & Stock'));
    if (btn) btn.click();
  });
  await new Promise((r) => setTimeout(r, 800));
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '05-products-datatable.png'), fullPage: false });
  console.log('Saved 05-products-datatable.png');

  // 6. Add/edit product modal
  await page.evaluate(() => {
    const addBtn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent && b.textContent.includes('Add Product'));
    if (addBtn) addBtn.click();
  });
  await new Promise((r) => setTimeout(r, 600));
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '06-product-modal.png'), fullPage: false });
  console.log('Saved 06-product-modal.png');

  // Close modal
  await page.keyboard.press('Escape');
  await new Promise((r) => setTimeout(r, 400));

  // 7. Customers view with DataTable
  await page.evaluate(() => {
    const navItems = Array.from(document.querySelectorAll('aside nav button'));
    const btn = navItems.find((b) => b.textContent && b.textContent.includes('Customers'));
    if (btn) btn.click();
  });
  await new Promise((r) => setTimeout(r, 800));
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '07-customers-datatable.png'), fullPage: false });
  console.log('Saved 07-customers-datatable.png');

  // 8. Invoices view with DataTable
  await page.evaluate(() => {
    const navItems = Array.from(document.querySelectorAll('aside nav button'));
    const btn = navItems.find((b) => b.textContent && b.textContent.includes('Invoice History'));
    if (btn) btn.click();
  });
  await new Promise((r) => setTimeout(r, 800));
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '08-invoices-datatable.png'), fullPage: false });
  console.log('Saved 08-invoices-datatable.png');

  // 10. Reports view
  await page.evaluate(() => {
    const navItems = Array.from(document.querySelectorAll('aside nav button'));
    const btn = navItems.find((b) => b.textContent && b.textContent.includes('Reports & GST'));
    if (btn) btn.click();
  });
  await new Promise((r) => setTimeout(r, 800));
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '10-reports.png'), fullPage: false });
  console.log('Saved 10-reports.png');

  // 11. Settings view
  await page.evaluate(() => {
    const navItems = Array.from(document.querySelectorAll('aside nav button'));
    const btn = navItems.find((b) => b.textContent && b.textContent.includes('Settings'));
    if (btn) btn.click();
  });
  await new Promise((r) => setTimeout(r, 800));
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '11-settings.png'), fullPage: false });
  console.log('Saved 11-settings.png');

  // 12. Printer setup in settings
  await page.evaluate(() => {
    const tabs = Array.from(document.querySelectorAll('button'));
    const printerTab = tabs.find((b) => b.textContent && b.textContent.includes('Printer'));
    if (printerTab) printerTab.click();
  });
  await new Promise((r) => setTimeout(r, 600));
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '12-printer-setup.png'), fullPage: false });
  console.log('Saved 12-printer-setup.png');

  // 13. Dedicated Help Guide View
  await page.evaluate(() => {
    const navItems = Array.from(document.querySelectorAll('aside nav button'));
    const btn = navItems.find((b) => b.textContent && b.textContent.includes('Help & User Guide'));
    if (btn) btn.click();
  });
  await new Promise((r) => setTimeout(r, 800));
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '13-help-guide.png'), fullPage: false });
  console.log('Saved 13-help-guide.png');

  // MOBILE TESTS: 360px, 390px, 430px
  const viewports = [
    { name: '14-mobile-360px.png', width: 360, height: 780 },
    { name: '14-mobile-390px.png', width: 390, height: 844 },
    { name: '14-mobile-430px.png', width: 430, height: 932 },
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
      await mPage.screenshot({ path: path.join(SCREENSHOT_DIR, '15-mobile-cart-bottom-sheet.png'), fullPage: false });
      console.log('Saved 15-mobile-cart-bottom-sheet.png');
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
