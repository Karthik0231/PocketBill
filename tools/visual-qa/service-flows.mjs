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
  page.setDefaultTimeout(7000);
  await visit('/pos');
  const cleanup = await page.evaluate(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    const { clearDemoData, initializeDatabase, SAMPLE_PRODUCTS, SAMPLE_CUSTOMERS } = await import('/src/lib/database/seed.ts');
    const initial = [await db.products.count(), await db.customers.count()];
    await db.products.add(SAMPLE_PRODUCTS[0]);
    const id = await db.products.add(SAMPLE_PRODUCTS[1]);
    await db.customers.add({ ...SAMPLE_CUSTOMERS[0], name: 'Real customer' });
    await db.drafts.put({ id: 'cleanup-test', data: { billItems: [{ productId: id }] } });
    const removed = await clearDemoData();
    await initializeDatabase();
    const counts = [await db.products.count(), await db.customers.count(), await db.drafts.count()];
    await db.drafts.delete('cleanup-test');
    return [...initial, removed, ...counts];
  });
  assert.deepEqual(cleanup, [0, 0, 1, 1, 1, 1]);
  console.log('Empty startup, demo cleanup and draft protection passed');
  const seed = await page.evaluate(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    await db.settings.update('current', { onboardingCompleted: true, activeDomainPackId: 'restaurant-qsr', 'billing.trackInventory': true });
    const productId = await db.products.add({ name: 'Kitchen rice', unit: 'kg', trackInventory: true,
      stockQuantity: 5, sellingPrice: 50, costPricePaise: 4000, isActive: true, gstRate: 0, pricingType: 'inclusive' });
    return db.products.add({ recipe: [{ productId, unit: 'kg', quantity: 0.25 }], name: 'QA service', sellingPrice: 250, sellingPricePaise: 25000,
      sku: 'QA77', unit: 'pcs', pricingType: 'exclusive', gstRate: 0, isActive: true, trackInventory: false });
  });
  const pay = async () => {
    await page.waitForFunction(() => document.querySelector('.receipt-lines')?.innerText.includes('QA service'));
    await clickButton('Proceed to Payment');
    const button = await page.waitForFunction(() => [...document.querySelectorAll('dialog[open] button')]
      .find(el => !el.disabled && el.textContent.includes('Complete payment')));
    await button.asElement().click();
    await page.waitForFunction(async () => {
      const { db } = await import('/src/lib/database/db.ts');
      return !(await db.drafts.get('current_draft'));
    });
  };
  await visit('/restaurant/floor');
  await page.type('input[placeholder*=Table]', 'T7');
  await clickButton('Add Table');
  await page.waitForFunction(() => document.querySelector('main').innerText.includes('QA service'));
  await clickButton('QA service');
  await page.waitForFunction(() => document.querySelector('main').innerText.includes('x 1 ='));
  await clickButton('Fire KOT');
  await page.waitForSelector('main pre');
  await clickButton('Reprint KOT');
  await page.waitForFunction(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    return await db.kotTickets.count() === 2;
  });
  const ticket = stage => '[data-stage="' + stage + '"] article';
  await page.$eval('[data-kitchen]', el => el.scrollIntoView({block: 'center'}));
  await page.waitForFunction(() => {
    const el = document.querySelector('[data-kitchen]');
    const box = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
  });
  await page.click('[data-kitchen]');
  await page.waitForSelector(ticket('new'));
  assert.equal((await page.$$('dialog[open] article')).length, 1);
  await page.click(ticket('new') + ' button');
  await page.waitForSelector(ticket('preparing'));
  await page.keyboard.press('Escape');
  await page.reload({ waitUntil: 'networkidle0' });
  await page.click('[data-kitchen]');
  await page.waitForSelector(ticket('preparing'));
  await page.click(ticket('preparing') + ' button');
  await page.waitForSelector(ticket('ready'));
  await page.click(ticket('ready') + ' button');
  await page.waitForSelector(ticket('ready'), { hidden: true });
  await page.keyboard.press('Escape');
  console.log('Kitchen workflow, reprint exclusion and reload recovery passed');
  await clickButton('Bill Table in POS');
  await pay();
  const table = await page.evaluate(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    const order = await db.runningOrders.toCollection().first();
    const invoice = await db.invoices.toCollection().first();
    await db.settings.update('current', { activeDomainPackId: 'salon-spa' });
    return [order.status, (await db.diningTables.toCollection().first()).status,
      invoice.grandTotalPaise, order.invoiceNumber === invoice.invoiceNumber,
      invoice.items[0].recipeCostPaise, (await db.products.where('name').equals('Kitchen rice').first()).stockQuantity];
  });
  assert.deepEqual(table, ['settled', 'available', 25000, true, 1000, 4.75]);
  console.log('Table, kitchen ticket, recipe cost, ingredient stock, payment and release passed');
  await visit('/salon/appointments');
  await page.type('input[placeholder="Stylist name"]', 'QA stylist');
  await page.keyboard.press('Enter');
  await page.waitForSelector('main tbody button');
  await page.click('main tbody button');
  await page.type('input[placeholder*=Client]', 'QA client');
  await page.select('main form select', String(seed));
  await clickButton('Confirm Appointment');
  await page.waitForFunction(() => document.querySelector('main tbody').innerText.includes('QA client'));
  await clickButton('New Bill');
  await pay();
  const appointment = await page.evaluate(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    const visit = await db.salonAppointments.toCollection().first();
    const invoice = await db.invoices.orderBy('id').last();
    return [visit.status, visit.invoiceNumber === invoice.invoiceNumber, invoice.grandTotalPaise, await db.invoices.count()];
  });
  assert.deepEqual(appointment, ['completed', true, 25000, 2]);
  await visit('/restaurant/floor');
  assert.equal(new URL(page.url()).pathname, '/overview');
  await page.evaluate(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    await db.settings.update('current', { activeDomainPackId: 'electronics-mobile' });
  });
  await visit('/pos');
  await clickButton('Open Industry Pack Tools');
  await page.waitForSelector('dialog[open] form');
  const fill = async (label, value) => {
    const input = await page.evaluateHandle(label => [...document.querySelectorAll('dialog[open] label')]
      .find(el => el.innerText.includes(label))?.control, label);
    await input.asElement().type(value);
  };
  const action = async text => {
    const button = await page.waitForFunction(label => [...document.querySelectorAll('dialog[open] button')]
      .find(el => !el.disabled && el.innerText.includes(label)), {}, text);
    await button.asElement().click();
  };
  await fill('Customer', 'QA client');
  await fill('Device model', 'QA mobile');
  await fill('Estimate', '712.25');
  await fill('Reported fault', 'Screen');
  await action('Create job');
  await action('In progress');
  await action('Ready');
  page.once('dialog', dialog => dialog.accept());
  await action('Delivered');
  await page.waitForFunction(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    const job = await db.jobCards.toCollection().first();
    return job.status === 'delivered' && job.estimatedCostPaise === 71225;
  });
  console.log('Repair estimate, creation and delivery passed');
  await page.evaluate(async id => {
    const { db } = await import('/src/lib/database/db.ts');
    await db.settings.update('current', { activeDomainPackId: 'pharmacy-retail', 'billing.trackInventory': false });
    await db.customers.add({ name: 'QA patient', phone: '9876500000' });
    await db.products.update(id, { domainFields: { scheduleH: true, batchNumber: 'RX21', expiryDate: '2001-01' } });
  }, seed);
  await visit('/pos');
  await page.type('.catalogue-search input', 'QA77');
  await clickButton('QA service');
  await page.waitForFunction(() => document.body.innerText.includes('Expired'));
  assert.equal(await page.$('.catalogue-quantity'), null);
  await page.evaluate(async id => {
    const { db } = await import('/src/lib/database/db.ts');
    await db.products.update(id, { 'domainFields.expiryDate': '2099-01' });
  }, seed);
  await page.keyboard.press('F4');
  await action('QA patient');
  await clickButton('QA service');
  await clickButton('Proceed to Payment');
  await page.waitForSelector('dialog[open] input[required]');
  assert.ok(await page.evaluate(() => [...document.querySelectorAll('dialog[open] button')]
    .some(el => el.innerText.includes('Complete payment') && el.disabled)));
  await fill('Prescribing doctor', 'QA doctor');
  await action('Complete payment');
  await page.waitForFunction(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    const row = await db.scheduleHRegister.toCollection().first();
    return row?.doctorName === 'QA doctor' && row.patientName === 'QA patient' && row.batchNumber === 'RX21';
  });
  console.log('Expired product rejection and Schedule H register passed');
  const settlement = await page.evaluate(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    const { paySupplier } = await import('/src/lib/calculations/supplier-payment.ts');
    const supplierId = await db.suppliers.add({ name: 'QA supplier', outstandingPayablePaise: 20000 });
    for (const date of ['2026-03-02', '2026-03-01']) {
      await db.purchaseEntries.add({ supplierId, date, paidPaise: 0, grandTotalPaise: 10000, paymentStatus: 'unpaid' });
    }
    const results = await Promise.all([paySupplier(supplierId, 12500, 20000), paySupplier(supplierId, 12500, 20000)]);
    const bills = await db.purchaseEntries.where('supplierId').equals(supplierId).sortBy('date');
    return [results.filter(Boolean).length, (await db.suppliers.get(supplierId)).outstandingPayablePaise,
      ...bills.map(row => row.paidPaise), await db.cashMovements.filter(row => row.purpose === 'supplier').count()];
  });
  assert.deepEqual(settlement, [1, 7500, 10000, 2500, 1]);
  console.log('Concurrent supplier settlement and purchase allocation passed');
  assert.deepEqual(errors, []);
  console.log('Salon booking, payment, completion and route fallback passed');
} catch (error) {
  console.log('Screen', await browser.pages().then(pages => pages.at(-1).evaluate(() =>
    (document.querySelector('dialog[open]') || document.body).innerText.replace(/\s+/g, ' ').slice(-180))));
  console.log('Failure', error.message, error.stack.split('service-flows.mjs:')[1].slice(0, 14));
  process.exitCode = 1;
} finally {
  await browser.close();
}
