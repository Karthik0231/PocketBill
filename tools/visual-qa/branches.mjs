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
  page.on('dialog', dialog => dialog.accept());
  await page.evaluate(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    const { hashPin, generateSalt } = await import('/src/lib/security/pin-auth.ts');
    const pinSalt = generateSalt();
    await db.staffUsers.put({ id:'owner-default', name:'Owner', role:'owner', isActive:true,
      pinSalt, pinHash:await hashPin('4312',pinSalt), createdAt:new Date().toISOString() });
    await db.settings.update('current', { onboardingCompleted:true });
    await db.customers.add({ name:'Only main' });
    localStorage.setItem('pocketbill_security_settings', JSON.stringify({pinLockEnabled:true,autoLockMinutes:0}));
  });
  const field = 'input[aria-label^="Code"]';
  async function openPanel() {
    await page.waitForSelector('main details summary');
    await page.click('main details summary');
    await page.waitForSelector(field, {visible:true});
  }
  async function switchTo(label) {
    await Promise.all([page.waitForNavigation({ waitUntil:'networkidle0' }), page.evaluate(text =>
      [...document.querySelectorAll('main details button')].find(b => b.textContent.trim() === text).click(),label)]);
  }
  await visit('/settings');
  await page.keyboard.type('4312', {delay:100});
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => !document.querySelector('dialog[open]'));
  await openPanel();
  await page.type(field, 'west');
  await switchTo('Create branch');
  const snapshot = () => page.evaluate(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    const { SAFETY_SNAPSHOT_DB_NAME } = await import('/src/lib/export/json-backup.ts');
    return [db.name,await db.customers.count(),(await db.settings.get('current')).invoice.prefix,SAFETY_SNAPSHOT_DB_NAME];
  });
  assert.deepEqual(await snapshot(), ['PocketBillDB:WEST',0,'WEST-','PocketBill_SafetySnapshots:WEST']);
  await page.evaluate(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    await db.settings.update('current',{onboardingCompleted:true});
    await db.customers.add({name:'West only'});
  });
  await visit('/settings');
  await openPanel();
  await switchTo('MAIN');
  assert.deepEqual(await snapshot(), ['PocketBillDB',1,'PB-','PocketBill_SafetySnapshots']);
  await page.keyboard.type('4312', {delay:100});
  await page.keyboard.press('Enter');
  await openPanel();
  await switchTo('WEST');
  assert.deepEqual(await snapshot(), ['PocketBillDB:WEST',1,'WEST-','PocketBill_SafetySnapshots:WEST']);
  await page.evaluate(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    const date = new Date().toLocaleDateString('sv-SE');
    const product = {name:'Jeans', category:'Clothing', isActive:true, trackInventory:true,
      sellingPrice:500, costPricePaise:10000, unit:'pcs', stockQuantity:4, domainFields:{size:'XL',color:'Indigo'}};
    await db.settings.update('current', { activeDomainPackId:'garments-apparel' });
    await db.products.add({...product});
    const id = await db.products.add({...product, name:'Shirt',domainFields:{size:'M',color:'Blue'}});
    await db.invoices.add({invoiceNumber:'WEST-1',date,status:'finalized',grandTotalPaise:50000,
      taxableTotalPaise:50000, taxTotalPaise:0, payments:[], taxSummary:[],
      items:[{productId:id, name:'Shirt', quantity:1, lineTotalPaise:50000, taxablePaise:50000}]});
    await db.purchaseEntries.add({date,billNumber:'GOODS-12',supplierName:'Acme',grandTotalPaise:10500,
      taxableTotalPaise:10000,taxTotalPaise:500});
  });
  assert.deepEqual(await page.evaluate(async () => {
    const { exportDatabaseToJson, inspectBackupPreview } = await import('/src/lib/export/json-backup.ts');
    const json = await exportDatabaseToJson();
    const data = JSON.parse(json);
    return [data.branch, (await inspectBackupPreview(json)).success,
      (await inspectBackupPreview(JSON.stringify({...data,branch:'MAIN'}))).success];
  }), ['WEST',true,false]);
  await visit('/products');
  const visibleRows = () => page.$eval('main tbody', el => el.innerText);
  await page.waitForSelector('main tbody tr');
  assert.match(await visibleRows(), /Indigo/);
  await page.evaluate(() => [...document.querySelectorAll('main button')]
    .find(b => b.textContent.trim() === 'Last 7 Days').click());
  await page.waitForFunction(() => document.querySelector('main tbody')?.innerText.includes('Jeans') &&
    !document.querySelector('main tbody').innerText.includes('Shirt'));
  await page.click('main tbody [title="Adjust Stock"]');
  await page.waitForSelector('dialog[open] form');
  await page.evaluate(() => {
    const form = document.querySelector('dialog[open] form');
    [...form.querySelectorAll('button')].find(b => b.textContent.includes('Loss/Damage')).click();
  });
  await page.click('dialog[open] button[type=submit]');
  await page.waitForFunction(() => !document.querySelector('dialog[open]'));
  await visit('/reports');
  await page.waitForFunction(() => document.body.innerText.includes('Recorded loss at cost'));
  assert.match(await page.$eval('main', el => el.innerText), /Recorded loss at cost.*100/);
  await page.evaluate(() => [...document.querySelectorAll('main details summary')]
    .find(el => el.textContent.includes('Document journal')).click());
  await page.waitForSelector('main details tfoot');
  const totals = await page.$$eval('main details tfoot td', cells => cells.map(el => el.innerText));
  assert.equal(totals.length, 2);
  assert.equal(totals[0],totals[1]);
  assert.ok(totals[0].includes('605'));
  const csv = await page.evaluate(async () => {
    let resolve;
    const exported = new Promise(done => { resolve = done; });
    URL.createObjectURL = blob => { resolve(blob.text()); return 'blob:test'; };
    HTMLAnchorElement.prototype.click = () => {};
    document.querySelector('main details[open] button').click();
    return exported;
  });
  assert.ok(csv.includes('WEST-1') && csv.includes('GOODS-12') && csv.includes('500.00'));
  console.log('Garment attributes, unsold inventory, journal totals and CSV passed');
  assert.deepEqual(errors, []);
  console.log('Branch storage, prefixes, safety snapshots, PIN and switching passed');
} finally { await browser.close(); }
