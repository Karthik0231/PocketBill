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
  const other = await browser.newPage();
  other.on('pageerror', error => errors.push(error.message));
  await other.setViewport({width:1440,height:900});
  await other.goto(new URL('/pos', origin).href, {waitUntil:'networkidle0'});
  for (const tab of [page, other]) {
    await tab.bringToFront();
    await tab.waitForFunction(() => document.querySelector('.receipt-lines')?.innerText.includes('QA checkout'));
    await tab.keyboard.press('F8');
    await tab.waitForSelector('.payment-submit button:not(:disabled)');
  }
  await other.click('.payment-submit button');
  await page.waitForFunction(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    return await db.invoices.count() === 1;
  });
  await other.close();
  await page.bringToFront();
  await page.click('.payment-submit button');
  await page.waitForFunction(() => document.body.innerText.includes('cart changed'));
  await page.reload({waitUntil:'networkidle0'});
  const snapshot = await page.evaluate(async id => {
    const { db } = await import('/src/lib/database/db.ts');
    return [await db.invoices.count(), (await db.products.get(id)).stockQuantity,
      (await db.settings.get('current')).invoice.nextNumber, await db.drafts.count()];
  }, seed.id);
  assert.deepEqual(snapshot, [1,9,seed.next + 1,0]);
  console.log('PB-012 two open payment dialogs, winning tab closed, stale retry rejected and reload passed');

  const fixture = await page.evaluate(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    const { hashPin, generateSalt } = await import('/src/lib/security/pin-auth.ts');
    const { exportArchive } = await import('/src/lib/export/large-backup.ts');
    const pinSalt = generateSalt();
    await db.staffUsers.put({ id:'owner-default', name:'QA Owner', role:'owner', isActive:true,
      pinSalt, pinHash:await hashPin('4312',pinSalt), createdAt:new Date().toISOString() });
    const file = await exportArchive();
    const bytes = [...new Uint8Array(await file.arrayBuffer())];
    const info = await (await import('/src/lib/export/large-backup.ts')).inspectArchive(file);
    return { bytes, counts: Object.fromEntries(Object.entries(info.tableCounts).map(([name,row]) => [name,row.incoming])) };
  });
  const clean = await browser.createBrowserContext();
  const target = await clean.newPage();
  target.on('pageerror', error => errors.push(error.message));
  await target.goto(new URL('/settings',origin).href,{waitUntil:'networkidle0'});
  const check = await target.evaluate(async ({bytes,counts}) => {
    const { db } = await import('/src/lib/database/db.ts');
    const { restoreArchive } = await import('/src/lib/export/large-backup.ts');
    if (await db.invoices.count() || localStorage.getItem('pocketbill_security_settings')) throw Error('Dirty destination');
    const marker = await db.customers.add({name:'Keep until success'});
    const bad = Uint8Array.from(bytes);
    bad[bad.length-1] ^= 1;
    let rejected = false;
    try { await restoreArchive(new Blob([bad])); } catch { rejected = true; }
    if (!rejected || !(await db.customers.get(marker))) throw Error('Rollback failed');
    await restoreArchive(new Blob([Uint8Array.from(bytes)]));
    for (const table of db.tables) {
      if (table.name !== 'auditLogs' && await table.count() !== counts[table.name]) throw Error(table.name);
    }
    const shop = await db.settings.get('current');
    const sale = await db.invoices.toCollection().first();
    return [(await db.products.toCollection().first()).stockQuantity, sale.grandTotalPaise,
      sale.payments[0].amountPaise, shop.invoice.nextNumber, shop.activeDomainPackId,
      shop.business.logo?.startsWith('data:image/'), (await db.staffUsers.get('owner-default')).role];
  },fixture);
  assert.deepEqual(check,[9,5000,5000,seed.next+1,'kirana-general',true,'owner']);
  await target.reload({waitUntil:'networkidle0'});
  await target.waitForSelector('#terminal-lock-title');
  assert.equal(await target.$('main'), null);
  await target.keyboard.type('1234',{delay:80});
  await target.keyboard.press('Enter');
  await target.waitForSelector('[role=dialog] .text-rose-500');
  assert.ok(await target.$('#terminal-lock-title'));
  await target.keyboard.type('4312',{delay:100});
  await target.keyboard.press('Enter');
  await target.waitForFunction(() => !document.querySelector('#terminal-lock-title') && !!document.querySelector('main'));
  assert.deepEqual(errors, []);
  await clean.close();
  const cashier = await page.evaluate(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    const { cancelInvoice } = await import('/src/lib/calculations/cancel-invoice.ts');
    const { issueCreditNote } = await import('/src/lib/calculations/credit-note.ts');
    const invoice = await db.invoices.toCollection().first();
    const actions = await Promise.allSettled([cancelInvoice(invoice, 'test', 'cashier'),
      issueCreditNote({ invoice, actorRole:'cashier', returnLines:[{itemId:invoice.items[0].id,quantity:1}],
        reason:'test', refundMethod:'cash' })]);
    return [actions.filter(a => a.status === 'rejected').length, await db.creditNotes.count(),
      (await db.invoices.get(invoice.id)).status];
  });
  assert.deepEqual(cashier,[2,0,'finalized']);
  await visit('/overview');
  await page.waitForSelector('tr[tabindex="0"]');
  await page.click('tr[tabindex="0"]');
  const action = async label => {
    const button = await page.waitForFunction(text => [...document.querySelectorAll('dialog[open] button')]
      .find(el => !el.disabled && el.textContent.trim() === text), {}, label);
    await button.asElement().click();
  };
  await action('Cancel Bill');
  await page.type('dialog[open] input[type=text]','QA cancellation');
  await action('Confirm');
  await page.waitForFunction(() => !document.querySelector('dialog[open]'));
  const cancelled = await page.evaluate(async id => {
    const { db } = await import('/src/lib/database/db.ts');
    return [(await db.invoices.toCollection().first()).status, (await db.products.get(id)).stockQuantity,
      (await db.cashMovements.toCollection().first()).amountPaise];
  }, seed.id);
  assert.deepEqual(cancelled,['cancelled',10,5000]);
  console.log('Cashier restrictions and Overview cancellation with stock and cash reversal passed');
  console.log('PB-011 clean context, corrupt archive rollback, table counts, tender, stock, logo, pack and owner PIN passed');
} finally {
  await browser.close();
}
