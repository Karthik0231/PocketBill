import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const executablePath = process.env.CHROME_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find(existsSync);
const origin = process.argv[2] ?? 'http://127.0.0.1:4181';
const browser = await puppeteer.launch({ executablePath, headless: true });

try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const visit = (path) => page.goto(new URL(path, origin).href, { waitUntil: 'networkidle0' });
  page.setDefaultTimeout(15000);
  await visit('/pos');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload({ waitUntil: 'networkidle0' });
  assert.ok(await page.evaluate(() => Boolean(navigator.serviceWorker.controller)));
  await page.setOfflineMode(true);
  for (const locale of ['hi', 'kn', 'ta', 'te', 'ml', 'bn', 'gu', 'mr', 'en']) {
    await page.evaluate(code => localStorage.setItem('pocketbill_locale', code), locale);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(code => document.documentElement.lang === code &&
      document.body.innerText.trim().length > 40, {}, locale);
    assert.equal(await page.evaluate(() => navigator.onLine), false);
    assert.ok(!await page.evaluate(() => /\b(?:ui|nav|service|common|pos)\.\w+/.test(document.body.innerText)));
    console.log('Offline startup passed', locale);
  }
  // Seed the disposable profile only. All financial mutations go through the built UI.
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const open = indexedDB.open('PocketBillDB');
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    const tx = db.transaction(['settings','products'], 'readwrite');
    const settings = tx.objectStore('settings');
    const request = settings.get('current');
    request.onsuccess = () => settings.put({ ...request.result, onboardingCompleted:true });
    tx.objectStore('products').add({ name:'Offline rice', unit:'kg', sellingPrice:245, sellingPricePaise:24500,
      isActive:true, stockQuantity:5, trackInventory:true, gstRate:0, pricingType:'inclusive' });
    await new Promise((resolve,reject) => { tx.oncomplete = resolve; tx.onabort = () => reject(tx.error); });
    db.close();
  });
  await page.setViewport({width:360,height:740,isMobile:true,hasTouch:true});
  await page.reload({waitUntil:'domcontentloaded'});
  const tap = async selector => {
    await page.waitForSelector(selector, {visible:true});
    await page.tap(selector);
  };
  await tap('.catalogue-grid button');
  await tap('.mobile-receipt button:last-child');
  await tap('.payment-submit button:not(:disabled)');
  const read = async () => {
    const db = await new Promise(resolve => {
      const open = indexedDB.open('PocketBillDB');
      open.onsuccess = () => resolve(open.result);
    });
    const names = ['invoices','products','creditNotes','cashMovements','drafts'];
    const tx = db.transaction(names);
    const rows = await Promise.all(names.map(name => new Promise(resolve => {
      const query = tx.objectStore(name).getAll();
      query.onsuccess = () => resolve(query.result);
    })));
    db.close();
    const [sales,products,notes,cash,drafts] = rows;
    return [sales.length,sales[0]?.grandTotalPaise,products[0].stockQuantity,notes.length,
      cash[0]?.amountPaise ?? 0,drafts.length,navigator.onLine];
  };
  await page.waitForFunction(async () => {
    const el = document.querySelector('.payment-submit');
    return !el;
  });
  assert.deepEqual(await page.evaluate(read),[1,24500,4,0,0,0,false]);
  await page.setViewport({width:1280,height:800});
  await page.goto(new URL('/overview',origin).href,{waitUntil:'domcontentloaded'});
  await tap('tr[tabindex="0"]');
  const action = async label => {
    const button = await page.waitForFunction(text => [...document.querySelectorAll('dialog[open] button')]
      .find(el => !el.disabled && el.textContent.includes(text)), {}, label);
    await button.asElement().click();
  };
  await action('Partial Return');
  await page.type('dialog[open] input[type=number]', '1');
  await action('Issue Credit Note');
  await page.waitForFunction(() => document.querySelector('dialog[open]')?.innerText.includes('Credit Notes Issued'));
  await page.reload({waitUntil:'domcontentloaded'});
  assert.deepEqual(await page.evaluate(read),[1,24500,5,1,24500,0,false]);
  console.log('Offline production sale, restart, full cash return, drawer and stock passed');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
