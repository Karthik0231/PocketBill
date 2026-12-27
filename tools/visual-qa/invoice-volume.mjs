import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';

const executablePath = process.env.CHROME_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find(existsSync);
const origin = process.argv[2] ?? 'http://127.0.0.1:5173';
const userDataDir = await mkdtemp(join(tmpdir(), 'pb-volume-'));
console.log('Isolated profile', userDataDir);
const launch = () => puppeteer.launch({ executablePath, userDataDir, headless: true, protocolTimeout: 3600000 });
let browser = await launch();
let verified = false;

try {
  const page = await browser.newPage();
  const errors = [];
  const blocks = Number(process.env.PB_TEST_BLOCKS ?? 20);
  assert.ok(Number.isInteger(blocks) && blocks >= 1 && blocks <= 20);
  const count = blocks * 50000;
  page.on('pageerror', (error) => errors.push(error.message));
  const visit = (path) => page.goto(new URL(path, origin).href, { waitUntil: 'networkidle0' });
  page.setDefaultTimeout(60000);
  await visit('/settings');
  await page.evaluate(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    await db.settings.update('current', { onboardingCompleted: true });
    if (await db.invoices.count()) throw Error('Expected a clean temporary profile');
    const { quota, usage } = await navigator.storage.estimate();
    if (quota - usage < 8e9) throw Error('Insufficient isolated profile quota');
  });
  for (let block = 0; block < blocks; block++) {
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
  }), [count, 1000]);
  await page.type('input[name=receipt]', 'QA-' + count);
  await page.keyboard.press('Enter');
  await page.waitForFunction(count => document.querySelector('dialog[open]')?.innerText.includes('QA-' + count), {}, count);
  await visit('/settings');
  page.on('console', message => {
    if (message.text().startsWith('Archive ')) console.log(message.text());
  });
  const restored = await page.evaluate(async count => {
    const { db } = await import('/src/lib/database/db.ts');
    const { exportArchive, inspectArchive, restoreArchive } = await import('/src/lib/export/large-backup.ts');
    if (await db.invoices.count() !== count || !(await db.invoices.where('invoiceNumber').equals('QA-' + count).first())) {
      throw Error('Missing isolated test invoices');
    }
    const file = await exportArchive();
    const preview = await inspectArchive(file);
    console.log('Archive bytes', file.size, 'invoices', preview.tableCounts.invoices.incoming);
    await db.invoices.update(1, { customerName: 'Changed after export' });
    let last = 0;
    await restoreArchive(file, ({ percentage }) => {
      if (percentage >= last + 10) {
        console.log('Archive restored', percentage);
        last = percentage;
      }
    });
    return [await db.invoices.count(), (await db.invoices.get(1)).customerName, (await db.invoices.get(count)).items.length];
  }, count);
  console.log('Restored values', restored);
  assert.deepEqual(restored, [count, 'Customer 1', 10]);
  assert.deepEqual(errors, []);
  await browser.close();
  browser = await launch();
  const reopened = await browser.newPage();
  await reopened.goto(new URL('/settings', origin).href, { waitUntil: 'networkidle0' });
  assert.deepEqual(await reopened.evaluate(async count => {
    const { db } = await import('/src/lib/database/db.ts');
    return [await db.invoices.count(), (await db.invoices.get(1))?.customerName,
      (await db.invoices.where('invoiceNumber').equals('QA-' + count).first())?.items.length,
      await db.invoices.where('date').equals('2022-01-01').count()];
  }, count), [count, 'Customer 1', 10, 1000]);
  verified = true;
  console.log('Restored records and indexes verified after Chrome restart');
  console.log(count, 'invoices, archive restore, history lookup and date index passed');
} catch (error) {
  console.log('Test failure', error.message.slice(0, 360));
  process.exitCode = 1;
} finally {
  await browser.close();
  if (verified) await rm(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
}
