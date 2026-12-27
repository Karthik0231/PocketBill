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
  await visit('/settings');
  await page.waitForSelector('dialog[open]');
  await page.keyboard.press('Escape');
  await page.waitForSelector('dialog[open]', { hidden: true });
  const name = '.settings-layout .grid input';
  await page.click(name, { clickCount: 3 });
  await page.keyboard.type('QA Grocer');
  assert.equal(await page.$eval(name, el => el.value), 'QA Grocer');
  await page.click('.settings-identity');
  await page.waitForSelector('dialog[open] .pack-choice');
  assert.equal(await page.$$eval('.pack-choice', rows => rows.length), 10);
  page.once('dialog', dialog => dialog.dismiss());
  await clickButton('Restaurant, Cafe');
  assert.ok(await page.$('dialog[open] .pack-choice'));
  page.once('dialog', dialog => dialog.accept());
  await clickButton('Restaurant, Cafe');
  await page.waitForSelector('dialog[open]', { hidden: true });
  assert.equal(await page.$eval(name, el => el.value), 'QA Grocer');
  const readSettings = () => page.evaluate(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    const settings = await db.settings.get('current');
    return [settings.business.name, settings.activeDomainPackId];
  });
  assert.notEqual((await readSettings())[0], 'QA Grocer');
  await page.keyboard.down('Control');
  await page.keyboard.press('s');
  await page.keyboard.up('Control');
  await page.waitForFunction(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    return (await db.settings.get('current')).business.name === 'QA Grocer';
  });
  assert.deepEqual(await readSettings(), ['QA Grocer', 'restaurant-qsr']);
  for (const width of [390, 820, 1440]) {
    await page.setViewport({ width, height: 850 });
    if (width === 390) {
      const select = '.settings-layout > label select';
      const options = await page.$$eval(select+' option',rows=>rows.map(row=>row.value));
      assert.equal(options.length,7);
      for(const option of options){
        await page.select(select,option);
        assert.equal(await page.$eval(select,e=>e.value),option);
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      }
      continue;
    }
    for (const tab of await page.$$('.settings-nav button')) {
      await tab.click();
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.ok(await tab.evaluate(el => el.hasAttribute('aria-current')));
      const overflow = await page.$eval('.settings-layout', el => el.scrollWidth - el.clientWidth);
      assert.ok(overflow <= 1, [width, await tab.evaluate(el => el.innerText), overflow].join(' '));
    }
  }
  console.log('Settings draft, business switch, keyboard save and all seven sections passed');
  await page.evaluate(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    await db.settings.update('current', { onboardingCompleted: true });
    for (let batch = 0; batch < 100; batch++) {
      await db.products.bulkAdd(Array.from({length: 1000}, (_, i) => {
        const id = batch * 1000 + i;
        return { name: 'Dish ' + id, sku: 'MENU' + id, barcode: '89000000' + id,
          category: 'Group ' + (id % 10), sellingPrice: 20, sellingPricePaise: 2000,
          isActive: true, unit: 'pcs', pricingType: 'inclusive', gstRate: 0, trackInventory: false };
      }));
    }
    if (await db.products.count() !== 100000) throw Error('Seed failed');
  });
  console.log('Catalog stored');
  const report = await page.evaluate(async () => {
    const { exportRegister } = await import('/src/lib/export/csv-export.ts');
    const create = URL.createObjectURL;
    let file;
    URL.createObjectURL = blob => { file = blob; return create(blob); };
    try {
      const count = await exportRegister('Products');
      const rows = (await file.text()).split('\r\n');
      return [count, rows.length, rows[501].includes('MENU500'), rows.at(-1).includes('MENU99999')];
    } finally { URL.createObjectURL = create; }
  });
  assert.deepEqual(report, [100000, 100001, true, true]);
  console.log('CSV export passed');
  await visit('/restaurant/floor');
  await page.type('input[placeholder*=Table]', 'T7');
  await clickButton('Add Table');
  await page.waitForSelector('main [data-workspace-search]');
  await page.waitForFunction(() => document.querySelector('main').innerText.includes('Dish 0'));
  assert.equal(await page.$$eval('main button', list => list.filter(el => el.innerText.startsWith('Dish ')).length), 24);
  await clickButton('^Next');
  await page.waitForFunction(() => document.querySelector('main').innerText.includes('Dish 24'));
  await page.select('main select[aria-label="Category"]', 'Group 9');
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('/');
  assert.ok(await page.evaluate(() => document.activeElement.matches('[data-workspace-search]')));
  await page.keyboard.type('MENU99999');
  await page.waitForFunction(() => document.querySelector('main').innerText.includes('Dish 99999'));
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('main').innerText.includes('x 1 ='));
  await clickButton('Fire KOT');
  await page.waitForSelector('main pre');
  assert.match(await page.$eval('main pre', el => el.innerText), /Dish 99999/);
  console.log('KOT passed');
  await visit('/products');
  await page.waitForSelector('main [data-workspace-search]');
  await page.type('main [data-workspace-search]', 'MENU99999');
  await page.waitForFunction(() => document.querySelector('tbody')?.innerText.includes('Dish 99999'));
  assert.equal(await page.$$eval('tbody tr', rows => rows.length), 1);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('main [data-workspace-search]').value === '');
  await page.type('main [data-workspace-search]', 'Group 8');
  await page.waitForFunction(() => !document.querySelector('tbody')?.innerText.includes('Dish 99999'));
  await clickButton('Clear filters');
  await page.waitForFunction(() => document.querySelectorAll('tbody tr').length > 1);
  await visit('/settings');
  await page.evaluate(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    const now = new Date().toISOString();
    for (let batch = 0; batch < 250; batch++) {
      await db.customers.bulkAdd(Array.from({ length: 1000 }, (_, i) => ({
        name: 'Buyer ' + (batch * 1000 + i), phone: String(9000000000 + batch * 1000 + i),
        createdAt: now, updatedAt: now,
      })));
    }
  });
  await visit('/pos');
  await page.keyboard.press('F4');
  await page.waitForSelector('dialog[open] input');
  await page.waitForFunction(() => document.querySelector('dialog[open]').innerText.includes('Buyer 39'));
  assert.ok(!await page.evaluate(() => document.querySelector('dialog[open]').innerText.includes('Buyer 40')));
  await page.evaluate(() => [...document.querySelectorAll('dialog[open] button')].find(el => el.innerText === 'Next').click());
  await page.waitForFunction(() => document.querySelector('dialog[open]').innerText.includes('Buyer 40'));
  await page.type('dialog[open] input', '9000249999');
  await page.waitForFunction(() => document.querySelector('dialog[open]')?.innerText.includes('Buyer 249999'));
  await page.evaluate(() => [...document.querySelectorAll('dialog[open] button')].find(el => el.innerText.includes('Buyer 249999')).click());
  await page.waitForFunction(() => !document.querySelector('dialog[open]') && document.body.innerText.includes('Buyer 249999'));
  console.log('250,000 customers, paging and last customer selection passed');
  assert.deepEqual(errors, []);
  console.log('100,000 products, menu paging, category, SKU, keyboard add, kitchen ticket and product lookup passed');
} finally {
  await browser.close();
}
