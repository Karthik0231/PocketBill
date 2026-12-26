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
  const clickButton = async (label) => {
    const clicked = await page.evaluate((pattern) => {
      const button = [...document.querySelectorAll('main button')].find((element) =>
        new RegExp(pattern, 'i').test(element.textContent + ' ' + element.title) &&
        element.getClientRects().length > 0
      );
      button?.click();
      return Boolean(button);
    }, label);
    assert.ok(clicked, label);
  };

  await page.setViewport({ width: 1440, height: 900 });
  await visit('/invoices');
  // Puppeteer starts with disposable storage. Keep the real application's IndexedDB untouched.
  await page.evaluate(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    await db.settings.update('current', { onboardingCompleted: true });
  });
  await visit('/invoices');
  await page.select('.register-controls select', 'custom');
  assert.equal((await page.$$('.register-controls input[type=date]')).length, 2);
  await page.select('.register-controls select', 'all');
  assert.equal((await page.$$('.register-controls input[type=date]')).length, 0);

  await visit('/customers');
  await clickButton('add.*customer|new customer');
  const name = 'Register verification customer';
  await page.type('dialog[open] input[autocomplete=name]', name);
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.keyboard.press('Escape');
  assert.ok(await page.$('dialog[open]'));
  await page.$eval('dialog[open] form', (form) => form.requestSubmit());
  await page.waitForFunction(() => !document.querySelector('dialog[open]'));
  assert.ok(await page.evaluate(async (expected) => {
    const { db } = await import('/src/lib/database/db.ts');
    return (await db.customers.toArray()).some((customer) => customer.name === expected);
  }, name));

  await page.evaluate(async expected => {
    const { db } = await import('/src/lib/database/db.ts');
    const row = await db.customers.filter(c => c.name === expected).first();
    await db.customers.update(row.id, { outstandingBalancePaise: 1234 });
  }, name);
  await visit('/customers');
  await clickButton('Cards');
  await page.type('main input[type=search]', name);
  await clickButton('Khata');
  await page.waitForSelector('dialog[open]');
  await page.evaluate(() => [...document.querySelectorAll('dialog[open] button')]
    .find(el => el.innerText.includes('Collect Payment')).click());
  const amount = 'dialog[open] input[type=number]';
  await page.waitForSelector(amount);
  assert.equal(await page.$eval(amount, input => input.value), '12.34');
  await page.$eval(amount, input => input.form.requestSubmit());
  await page.waitForFunction(() => document.querySelector('dialog[open]')?.innerText.includes('Payment received'));
  const statement = await page.evaluate(() => {
    let result = '';
    window.open = () => ({ document: { write: html => { result = html; }, close() {} }, focus() {}, print() {} });
    [...document.querySelectorAll('dialog[open] button')].find(el => el.innerText.includes('Print Statement')).click();
    return result;
  });
  assert.ok(statement.includes(name) && statement.includes('12.34') && statement.includes('0.00'));
  console.log('Card search, payment and statement passed');
  await visit('/customers');
  await clickButton('columns');
  await page.focus('main input[type=range]');
  await page.keyboard.press('ArrowRight');
  const width = await page.$eval('main input[type=range]', (input) => input.value);
  await visit('/customers');
  await clickButton('columns');
  assert.equal(await page.$eval('main input[type=range]', (input) => input.value), width);
  await clickButton('columns');
  await visit('/overview');
  await clickButton('7 days');
  await page.waitForSelector('[role=list]');
  assert.equal((await page.$$('[role=listitem]')).length, 7);
  await visit('/pos');
  const toggle = '.terminal-toolbar button[aria-pressed]';
  const initial = await page.$eval(toggle, (button) => button.getAttribute('aria-pressed'));
  await page.click(toggle);
  await page.waitForFunction((previous) =>
    document.querySelector('.terminal-toolbar button[aria-pressed]').getAttribute('aria-pressed') !== previous, {}, initial);
  const seed = await page.evaluate(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    const id = await db.products.add({
      name: 'QA checkout', sku: 'QA4711', unit: 'pcs', isActive: true, sellingPrice: 50,
      sellingPricePaise: 5000, stockQuantity: 10, trackInventory: true, gstRate: 0,
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    });
    return { id, next: (await db.settings.get('current')).invoice.nextNumber };
  });
  page.setDefaultTimeout(6000);
  const search = '.catalogue-search input';
  for (let quantity = 1; quantity <= 2; quantity++) {
    await page.click(search, { clickCount: 3 });
    await page.type(search, 'QA4711');
    await page.waitForFunction(() => document.querySelector('.catalogue-grid button')?.innerText.includes('QA checkout'));
    await page.click('.catalogue-grid button');
    await page.waitForFunction(q => [...document.querySelectorAll('.catalogue-grid button')]
      .some(button => button.innerText.includes('QA checkout') &&
        button.querySelector('.catalogue-quantity')?.textContent.includes(String(q))), {}, quantity);
  }
  await page.keyboard.press('F6');
  await page.waitForSelector('button[title="View parked bills"] span');
  await clickButton('View parked bills');
  const dialogAction = async label => {
    const button = await page.waitForFunction(text => [...document.querySelectorAll('dialog[open] button')]
      .find(el => !el.disabled && el.textContent.includes(text)), {}, label);
    await button.asElement().click();
  };
  await dialogAction('Resume');
  await page.waitForFunction(() => !document.querySelector('dialog[open]'));
  await page.waitForFunction(() => document.querySelector('.receipt-lines')?.innerText.includes('QA checkout'));
  await page.keyboard.press('F8');
  await page.waitForSelector('dialog[open]');
  // Another till consumes the remaining stock while payment is open.
  await page.evaluate(async id => {
    const { db } = await import('/src/lib/database/db.ts');
    await db.products.update(id, { stockQuantity: 1 });
  }, seed.id);
  await dialogAction('Complete payment');
  await page.waitForFunction(() => /Available(:| quantity) 1\b/.test(document.body.innerText));
  const rejected = await page.evaluate(async id => {
    const { db } = await import('/src/lib/database/db.ts');
    const next = (await db.settings.get('current')).invoice.nextNumber;
    const count = await db.invoices.count();
    await db.products.update(id, { stockQuantity: 10 });
    return { next, count };
  }, seed.id);
  assert.deepEqual(rejected, { next: seed.next, count: 0 });
  await dialogAction('Complete payment');
  await page.waitForFunction(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    return (await db.invoices.count()) > 0;
  });
  const sale = await page.evaluate(async id => {
    const { db } = await import('/src/lib/database/db.ts');
    const invoice = await db.invoices.orderBy('id').last();
    return { stock: (await db.products.get(id)).stockQuantity, held: await db.heldBills.count(),
      quantity: invoice.items[0].quantity, paid: invoice.totalPaidPaise,
      next: (await db.settings.get('current')).invoice.nextNumber };
  }, seed.id);
  assert.deepEqual(sale, { stock: 8, held: 0, quantity: 2, paid: 10000, next: seed.next + 1 });
  await page.keyboard.press('Escape');
  for (const width of [390, 820, 1440]) {
    await page.setViewport({ width, height: 900 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  assert.deepEqual(errors, []);
  console.log('Register, customer, overview, and checkout workflow checks passed.');
} catch (error) {
  console.log('Screen', await page.evaluate(() => (document.querySelector('dialog[open]') || document.body).innerText.slice(-160).replace(/\s+/g, ' ')));
  throw error;
} finally {
  await browser.close();
}

