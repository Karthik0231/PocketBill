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

try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const visit = (path) => page.goto(new URL(path, origin).href, { waitUntil: 'networkidle0' });
  await visit('/settings');
  await page.evaluate(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    const today = new Date().toLocaleDateString('sv-SE');
    await db.settings.update('current', { onboardingCompleted: true });
    const productId = await db.products.add({
      name: 'Audit atta', sellingPrice: 245, stockQuantity: 4, trackInventory: true,
      isActive: true, category: 'Grain', unit: 'pcs',
    });
    const invoice = {
      invoiceNumber: 'AUDIT-245', date: today, time: '09:15', status: 'finalized', paymentStatus: 'paid',
      customerName: 'Walk-in', subtotalGrossPaise: 24500, totalDiscountPaise: 0, taxableTotalPaise: 24500,
      cgstTotalPaise: 0, sgstTotalPaise: 0, igstTotalPaise: 0, taxTotalPaise: 0, grandTotalPaise: 24500,
      totalPaidPaise: 24500, balanceDuePaise: 0, payments: [{method:'cash', amountPaise:24500}],
      items: [{id:'a', name:'Audit atta', productId, quantity: 1, stockQuantitySold: 1, unit:'pcs',
        unitPricePaise:24500, unitPrice:245, gstRate: 0, taxablePaise: 24500, cgstPaise: 0,
        sgstPaise: 0, igstPaise: 0, totalTaxPaise: 0, lineTotalPaise: 24500}], taxSummary: [],
      updatedAt: new Date().toISOString(), createdAt: new Date().toISOString(),
    };
    await db.invoices.add(invoice);
  });
  await visit('/reports');
  await page.waitForFunction(() => document.body.innerText.includes('Not Available') &&
    document.querySelector('.summary-pairs .pb-kpi')?.innerText.includes('245'));
  const result = await page.evaluate(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    const { issueCreditNote } = await import('/src/lib/calculations/credit-note.ts');
    const invoice = await db.invoices.toCollection().first();
    const refund = () => issueCreditNote({ invoice, refundMethod: 'cash', reason: 'Audit',
      returnLines: [{itemId:'a',quantity:1}] });
    const posted = await Promise.allSettled([refund(), refund()]);
    return [posted.filter(x => x.status === 'fulfilled').length, await db.creditNotes.count(),
      (await db.products.toCollection().first()).stockQuantity,
      (await db.cashMovements.toCollection().first()).amountPaise,
      (await db.invoices.get(invoice.id)).grandTotalPaise];
  });
  assert.deepEqual(result, [1, 1, 5, 24500, 24500]);
  await page.waitForFunction(() => document.querySelector('.summary-pairs .pb-kpi')?.innerText.includes('Gross Sales'));
  const totals = await page.$$eval('.summary-pairs > div', rows => rows.map(row =>
    row.querySelector(':scope > div')?.firstChild?.textContent.replace(/[^0-9.-]/g,'')));
  console.log('Net metrics', totals);
  assert.deepEqual(totals.slice(0,4).map(Number), [0,0,0,0]);
  await visit('/overview');
  await page.waitForFunction(() => document.body.innerText.includes('Gross Sales'));
  assert.deepEqual(errors, []);
  console.log('PB-002/003/004 cash refund, duplicate rejection, stock, preserved invoice and net report passed');
} finally {
  await browser.close();
}
