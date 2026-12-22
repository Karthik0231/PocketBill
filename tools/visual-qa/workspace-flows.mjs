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
  await clickButton('columns');
  await page.focus('main input[type=range]');
  await page.keyboard.press('ArrowRight');
  const width = await page.$eval('main input[type=range]', (input) => input.value);
  await visit('/customers');
  await clickButton('columns');
  assert.equal(await page.$eval('main input[type=range]', (input) => input.value), width);
  await clickButton('columns');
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
  for (const width of [390, 820, 1440]) {
    await page.setViewport({ width, height: 900 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  assert.deepEqual(errors, []);
  console.log('Register, customer, overview, and checkout workflow checks passed.');
} finally {
  await browser.close();
}

