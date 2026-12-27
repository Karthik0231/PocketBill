import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const executablePath = process.env.CHROME_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find(existsSync);
const origin = process.argv[2] ?? 'http://127.0.0.1:5173';
const browser = await puppeteer.launch({ executablePath, headless: true });

const page = await browser.newPage();
try {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const visit = (path) => page.goto(new URL(path, origin).href, { waitUntil: 'networkidle0' });
  await page.setViewport({ width: 1440, height: 900 });
  await visit('/settings');
  await page.evaluate(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    await db.settings.update('current', { onboardingCompleted: true, activeDomainPackId: 'kirana-general',
      'business.logo': 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==' });
  });
  await visit('/pos');
  const seed = await page.evaluate(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    const id = await db.products.add({
      name: 'QA checkout', sku: 'QA4711', unit: 'pcs', isActive: true, sellingPrice: 50,
      sellingPricePaise: 5000, stockQuantity: 10, trackInventory: true, gstRate: 0,
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    });
    return { id, next: (await db.settings.get('current')).invoice.nextNumber };
  });

  await page.waitForSelector('.catalogue-grid button');
  await page.click('.catalogue-grid button');
  await page.waitForFunction(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    return !!(await db.drafts.get('current_draft'))?.revision;
  });

  await page.keyboard.press('F8');
  await page.waitForSelector('dialog[open] .payment-submit button');
  const action=async label=>{
    const el=await page.waitForFunction(text=>[...document.querySelectorAll('dialog[open] button')].find(b=>b.innerText.trim()===text),{timeout:5000},label);
    await el.asElement().click();
  };
  const disabled=()=>page.$eval('.payment-submit button',e=>e.disabled);
  console.log('methods',await page.$$eval('dialog[open] button[aria-pressed]',bs=>bs.map(b=>b.innerText)));
  await action('UPI / QR');
  console.log('unconfirmed',await disabled());
  await action('Confirm UPI Receipt');
  console.log('confirmed',await disabled());
  await action('Not Yet');
  console.log('revoked',await disabled());
  await action('Confirm UPI Receipt');
  await action('Cash');
  await action('UPI / QR');
  console.log('switched back',await disabled());
  console.log('invoices',await page.evaluate(async()=> (await import('/src/lib/database/db.ts')).db.invoices.count()));
}finally{await browser.close()}
