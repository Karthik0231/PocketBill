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
      name: 'Tea', sellingPrice: 10, costPricePaise: 300, stockQuantity: 2, lowStockThreshold: 5,
      trackInventory: true, isActive: true, category: 'Drinks', unit: 'pcs',
    });
    const invoice = {
      invoiceNumber: 'SALE-1', date: today, status: 'finalized', paymentStatus: 'paid',
      subtotalGrossPaise: 2000, totalDiscountPaise: 0, taxableTotalPaise: 2000, cgstTotalPaise: 0,
      sgstTotalPaise: 0, igstTotalPaise: 0, taxTotalPaise: 0, grandTotalPaise: 2000,
      totalPaidPaise: 2000, balanceDuePaise: 0, payments: [{method:'cash', amountPaise:2000}],
      items: [{name:'Tea', productId, quantity: 2, gstRate: 0, taxablePaise: 2000, cgstPaise: 0,
        sgstPaise: 0, igstPaise: 0, totalTaxPaise: 0, lineTotalPaise: 2000}], taxSummary: [],
    };
    await db.invoices.bulkAdd([invoice, {...invoice, invoiceNumber:'SALE-2', status:'cancelled'}]);
  });
  await visit('/invoices');
  await page.select('.register-controls select', 'all');
  await page.waitForFunction(() => document.querySelectorAll('tbody tr').length === 2);
  await page.evaluate(() => [...document.querySelectorAll('tbody tr')].find(row => row.innerText.includes('SALE-1'))
    .querySelector('[data-field=actions] button').click());
  await page.waitForFunction(() => document.querySelector('dialog[open]')?.innerText.includes('SALE-1'));
  await page.keyboard.press('Escape');
  console.log('All-date invoice rows and detail lookup passed');
  await visit('/reports');
  await page.waitForFunction(() => document.body.innerText.includes('Days to cover'));
  await page.evaluate(() => [...document.querySelectorAll('main button')].find(el => el.innerText === 'Today').click());
  await page.waitForFunction(() => document.body.innerText.includes('Suggested order 17 pcs'));
  const picker = await page.evaluateHandle(() => [...document.querySelectorAll('main select')].find(el => el.closest('label')?.innerText.includes('Days to cover')));
  await picker.asElement().select('14');
  await page.waitForFunction(() => document.body.innerText.includes('Suggested order 31 pcs'));
  console.log('Replenishment excludes cancelled sales and responds to coverage changes');
  const idle = await page.evaluate(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    const tea = await db.products.get(1);
    await db.products.update(1, { stockQuantity: 10 });
    return db.products.add({ ...tea, id: undefined, name: 'Idle beans', stockQuantity: 20 });
  });
  await page.waitForFunction(() => document.body.innerText.includes('Suggested order 23 pcs'));
  await page.setViewport({ width: 360, height: 740 });
  await page.waitForFunction(() => [...document.querySelectorAll('summary')].some(el =>
    el.innerText.includes('In stock without sales (1)')));
  await page.evaluate(() => [...document.querySelectorAll('summary')].find(el =>
    el.innerText.includes('In stock without sales')).click());
  await page.waitForFunction(() => document.body.innerText.includes('Idle beans'));
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('summary')].filter(el =>
    el.innerText.includes('In stock without sales')).length), 1);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.setViewport({ width: 1360, height: 840 });
  await page.evaluate(async id => {
    const { db } = await import('/src/lib/database/db.ts');
    await db.products.delete(id);
    await db.products.update(1, { stockQuantity: 2 });
  }, idle);
  await visit('/suppliers');
  const second = await page.evaluate(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    const tea = await db.products.toCollection().first();
    await db.products.update(tea.id, { gstRate: 5 });
    return db.products.add({ ...tea, id: undefined, name: 'Coffee', costPricePaise: 500, gstRate: 12 });
  });
  const clickText = text => page.evaluate(label =>
    [...document.querySelectorAll('button')].find(el => el.innerText.trim() === label).click(), text);
  await clickText('New Purchase Entry');
  const form = 'dialog[open] form ';
  await page.waitForFunction(() => document.querySelectorAll('dialog[open] form select:first-of-type option').length >= 8);
  await page.type(form + 'input[list]', 'Metro');
  const bill = form + 'input[placeholder="PUR-001"]';
  const addTea = async () => {
    await page.type(bill, 'P-009');
    await page.type(form + 'input[type=search]', 'Tea');
    await page.select(form + 'select', await page.$eval(form + 'select', el => el.options[1].value));
    await clickText('Add another item');
  };
  const save = () => page.click(form + 'button[type=submit]');
  await addTea();
  await page.select(form + 'select', String(second));
  await page.type(form + 'input[placeholder="0.00"][max]', '4');
  await save();
  await page.waitForFunction(() => document.querySelector('dialog[open] input[placeholder="PUR-001"]').value === '');
  const balances = () => page.evaluate(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    const purchase = await db.purchaseEntries.toCollection().first();
    return [await db.purchaseEntries.count(), purchase.items.length, purchase.grandTotalPaise,
      purchase.paymentStatus, (await db.suppliers.toCollection().first()).outstandingPayablePaise,
      ...(await db.products.toArray()).map(p => p.stockQuantity)];
  });
  const expected = [1, 2, 875, 'partial', 475, 3, 3];
  assert.deepEqual(await balances(), expected);
  await addTea();
  await save();
  await page.waitForFunction(() => document.body.innerText.includes('This supplier bill is already recorded.'));
  assert.deepEqual(await balances(), expected);
  await page.evaluate(async id => {
    const { db } = await import('/src/lib/database/db.ts');
    await db.products.delete(id);
    await db.products.update(1, {stockQuantity: 2});
  }, second);
  await visit('/settings');
  await page.click('.settings-nav button:last-child');
  await page.waitForSelector('[data-archive-export]');
  await page.evaluate(() => {
    const create = URL.createObjectURL;
    URL.createObjectURL = blob => {
      window.archive = blob;
      return create.call(URL, blob);
    };
    HTMLAnchorElement.prototype.click = () => {};
  });
  await page.click('[data-archive-export]');
  await page.waitForFunction(() => window.archive instanceof Blob);
  await page.evaluate(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    await db.products.update(1, { name: 'Changed' });
    const input = document.querySelector('input[accept*="pbar"]');
    const transfer = new DataTransfer();
    transfer.items.add(new File([window.archive], 'test.pbar'));
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.waitForSelector('dialog[open]');
  await page.evaluate(() => [...document.querySelectorAll('dialog[open] button')].at(-1).click());
  await page.waitForFunction(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    return !document.querySelector('dialog[open]') && (await db.products.get(1))?.name === 'Tea';
  });
  await page.waitForFunction(() => document.body.innerText.includes('Pre-restore copy'));
  await page.evaluate(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    await db.settings.update('current', { activeDomainPackId: 'restaurant-qsr', 'billing.trackInventory': true });
  });
  await visit('/products');
  await page.evaluate(() => [...document.querySelectorAll('main button')].find(el => /Add Product/i.test(el.innerText)).click());
  await page.waitForSelector('dialog[open] form');
  await page.type('dialog[open] form input[required]', 'Tea pot');
  await page.click('dialog[open] form input[type=number]', { clickCount: 3 });
  await page.keyboard.type('50');
  await page.click('dialog[open] form input[type=checkbox]:checked');
  await page.type('dialog[open] fieldset input[type=search]', 'Tea');
  await page.waitForSelector('dialog[open] fieldset button');
  await page.click('dialog[open] fieldset button');
  await page.click('dialog[open] fieldset input[type=number]', { clickCount: 3 });
  await page.keyboard.type('2');
  await page.click('dialog[open] button[type=submit]');
  await page.waitForFunction(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    const dish = await db.products.where('name').equals('Tea pot').first();
    return dish?.recipe?.[0]?.quantity === 2 && !dish.trackInventory;
  });
  console.log('Recipe creation and ingredient search passed');
  assert.deepEqual(errors, []);
  console.log('Settings archive export, preview, safety copy and restore passed');
} finally {
  await browser.close();
}
