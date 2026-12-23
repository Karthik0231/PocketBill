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
    await db.settings.update('current', { onboardingCompleted: true });
    if (await db.invoices.count()) throw Error('Expected a clean temporary profile');
    const { quota, usage } = await navigator.storage.estimate();
    if (quota - usage < 8e9) throw Error('Insufficient isolated profile quota');
  });
  for (let block = 0; block < 20; block++) {
    await page.evaluate(async block => {
      const { db } = await import('/src/lib/database/db.ts');
      for (let batch = 0; batch < 50; batch++) {
        const date = new Date(Date.UTC(2022, 0, 1 + block * 50 + batch)).toISOString().slice(0, 10);
        const items = Array.from({ length: 10 }, (_, i) => ({
          id: String(i), name: 'Item ' + i, quantity: 1, unit: 'pcs', unitPricePaise: 1000,
          lineTotalPaise: 1000, taxablePaise: 1000, gstRate: 0, pricingType: 'exclusive',
          discountType: 'percentage', discountValue: 0, cgstPaise: 0, sgstPaise: 0, igstPaise: 0,
        }));
        await db.invoices.bulkAdd(Array.from({ length: 1000 }, (_, index) => {
          const id = (block * 50 + batch) * 1000 + index + 1;
          return {
            invoiceNumber: 'QA-' + id, customerName: 'Customer ' + id, date, time: '12:00:00',
            createdAt: date + 'T12:00:00Z', updatedAt: date + 'T12:00:00Z', items,
            grandTotalPaise: 10000, taxableTotalPaise: 10000, subtotalGrossPaise: 10000,
            taxTotalPaise: 0, cgstTotalPaise: 0, sgstTotalPaise: 0, igstTotalPaise: 0,
            taxSummary: [], totalDiscountPaise: 0, totalLineDiscountsPaise: 0, billDiscountPaise: 0,
            additionalChargesPaise: 0, deliveryChargePaise: 0, packagingChargePaise: 0,
            serviceChargePaise: 0, roundOffPaise: 0, changeReturnedPaise: 0,
            paymentStatus: 'paid', status: 'finalized', totalPaidPaise: 10000, balanceDuePaise: 0,
            payments: [{ id: 'p-' + id, method: 'cash', amountPaise: 10000, date }],
          };
        }));
      }
    }, block);
    console.log((block + 1) * 50000, 'invoices stored');
  }
  await visit('/invoices');
  assert.deepEqual(await page.evaluate(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    return [await db.invoices.count(), await db.invoices.where('date').equals('2022-01-01').count()];
  }), [1000000, 1000]);
  await page.type('input[name=receipt]', 'QA-1000000');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('dialog[open]')?.innerText.includes('QA-1000000'));
  assert.deepEqual(errors, []);
  console.log('Million-invoice history lookup and date index passed');
} finally {
  await browser.close();
}
