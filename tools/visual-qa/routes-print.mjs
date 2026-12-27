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
  await visit('/pos');
  await page.evaluate(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    await db.settings.update('current', { onboardingCompleted: true });
  });
  const packs = {
    'kirana-general': 'pos overview products invoices customers settings help reports suppliers',
    'pharmacy-retail': 'pos overview products',
    'supermarket-mart': 'pos overview products',
    'garments-apparel': 'pos overview products',
    'electronics-mobile': 'pos overview products',
    'hardware-electrical': 'pos overview products',
    'blank-custom': 'pos overview products',
    'temple-trust': 'overview pos temple/booking temple/seva temple/devotees temple/donations temple/priest-list temple/reports',
    'restaurant-qsr': 'overview pos restaurant/floor',
    'salon-spa': 'overview pos salon/appointments',
  };
  const print = await page.evaluate(async () => {
    const { generateReceiptHtml } = await import('/src/lib/printing/receipt-templates.ts');
    const { generateInvoicePdf } = await import('/src/lib/printing/pdf-generator.ts');
    const { labelBarcode } = await import('/src/features/products/BarcodeLabelModal.tsx');
    const barcode = labelBarcode({ sku: 'SKU-4711' });
    const image = new Image();
    image.src = barcode.image;
    await image.decode();
    if (!image.naturalWidth || barcode.text !== 'SKU-4711' || labelBarcode({}).image)
      throw new Error('Invalid product label');
    const item = { name: 'Coffee & Tea ಕಾಫಿ चाय '.repeat(3), quantity: 2, unit: 'kg',
      lineDiscountPaise: 0, taxablePaise: 20000, unitPricePaise: 10000, lineTotalPaise: 20000, gstRate: 0 };
    const invoice = {
      invoiceNumber: 'QA-1', date: '2026-12-22', time: '12:00', customerName: 'A&B <Shop>',
      items: Array(60).fill(item), payments: [{ method: 'cash', amountPaise: 1200000 }],
      subtotalGrossPaise: 1200000, taxableTotalPaise: 1200000, totalDiscountPaise: 0,
      taxSummary: [], taxTotalPaise: 0, roundOffPaise: 0, grandTotalPaise: 1200000,
      totalPaidPaise: 1200000, balanceDuePaise: 0, changeReturnedPaise: 0,
    };
    const business = { name: 'Store', address: 'Road', phone: '1234567890' };
    const widths = [];
    for (const format of ['58mm', '80mm', 'a4']) {
      const frame = document.createElement('iframe');
      frame.width = '800';
      document.body.append(frame);
      frame.contentDocument.body.innerHTML = generateReceiptHtml(invoice, business, {}, format);
      const receipt = frame.contentDocument.querySelector('.print-container');
      if (receipt.scrollWidth > receipt.clientWidth + 1 || !receipt.innerText.includes('A&B <Shop>'))
        throw new Error('Receipt overflow or wrong customer on ' + format);
      widths.push(receipt.clientWidth);
      frame.remove();
    }
    const pdf = await generateInvoicePdf(invoice, business, {});
    return { widths, pages: pdf.getNumberOfPages() };
  });
  console.log(print);
  assert.ok(print.pages >= 2 && print.widths[0] < print.widths[1]);
  let checked = 0;
  for (const [pack, routes] of Object.entries(packs)) {
    await page.evaluate(async id => {
      const { db } = await import('/src/lib/database/db.ts');
      await db.settings.update('current', { activeDomainPackId: id });
    }, pack);
    for (const locale of (process.env.QA_LANGS || 'en hi kn ta te mr ml gu bn').split(' ')) {
      await page.evaluate(lang => localStorage.setItem('pocketbill_locale', lang), locale);
      const selected = process.env.QA_PACKS?.split(' ');
      if (selected && !selected.includes(pack)) continue;
      for (const route of routes.split(' ')) {
        await page.goto(new URL('/' + route, origin).href, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => document.querySelector('main')?.innerText.trim().length > 10);
        await page.waitForFunction(code => document.documentElement.lang === code, {}, locale);
        await page.evaluate(() => document.fonts.ready);
        for (const width of [390, 820, 1440]) {
          await page.setViewport({ width, height: 880 });
          await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
          const issue = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
          if (issue || new URL(page.url()).pathname !== '/' + route) errors.push([route, locale, width]);
          checked++;
        }
      }
    }
    console.log(pack, checked, errors.slice(0, 5));
  }
  if (!process.env.QA_PACKS || process.env.QA_PACKS.split(' ').includes('temple-trust')) {
    await page.evaluate(async () => {
      const { db } = await import('/src/lib/database/db.ts');
      await db.settings.update('current', { activeDomainPackId: 'temple-trust' });
      const date = new Date().toLocaleDateString('sv-SE');
      const sevaId = await db.sevas.add({ name: 'Test seva', isActive: true });
      await db.sevaBookings.bulkAdd(['08:00', '10:00', '12:00'].map((slot, i) => ({
        date, slot, sevaId, sevaName: 'Test seva', tokenNo: i + 1,
        devoteeName: 'QA <Guest> ' + i, status: i === 2 ? 'cancelled' : 'booked',
      })));
    });
    for (const locale of (process.env.QA_LANGS || 'en hi kn ta te mr ml gu bn').split(' ')) {
      await page.evaluate(lang => localStorage.setItem('pocketbill_locale', lang), locale);
      await visit('/temple/priest-list');
      await page.waitForSelector('main option[value="10:00"]');
      await page.evaluate(async locale => {
        const { generateReceiptHtml, printDeliveryChallan } = await import('/src/lib/printing/receipt-templates.ts');
        const { formatKotTicketText } = await import('/src/lib/domain-packs/restaurant-pack.ts');
        const messages = (await import('/src/lib/i18n/locales/' + locale + '.ts'))[locale];
        const invoice = {
          invoiceNumber: 'R-1', date: '2026-12-27', time: '14:25', status: 'cancelled',
          items: [{name: 'QA & Tea', quantity: 1, unit: 'kg', unitPricePaise: 10000, taxablePaise: 10000,
            lineTotalPaise: 11800, gstRate: 18, lineDiscountPaise: 0}],
          payments: [{method: 'cash', amountPaise: 11800}], subtotalGrossPaise: 10000,
          taxableTotalPaise: 10000, taxTotalPaise: 1800, taxSummary: [], cgstTotalPaise: 900,
          sgstTotalPaise: 900, totalPaidPaise: 11800, grandTotalPaise: 11800, roundOffPaise: 0,
        };
        const open = window.open;
        let challan;
        try {
          window.open = () => ({ document: {
            open() {}, close() {},
            write(html) { challan = new DOMParser().parseFromString(html, 'text/html'); },
          } });
          printDeliveryChallan(invoice, {name: 'QA'});
        } finally { window.open = open; }
        if (!challan.body.textContent.includes(messages['receipt.challan']) ||
            !challan.body.textContent.includes(messages['receipt.receiver']) ||
            !challan.body.textContent.includes('QA & Tea')) throw Error('Challan ' + locale);
        const timestamp = '2026-12-27T10:15:00Z';
        const ticket = formatKotTicketText({
          kotNumber: 2, tableNumber: 'T1', timestamp, orderType: 'takeaway', items: invoice.items,
        }, key => messages[key]);
        const localTime = new Date(timestamp).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
        if (!ticket.includes(messages['receipt.takeaway']) || !ticket.includes(localTime)) throw Error('KOT ' + locale);
        for (const format of ['58mm', '80mm', 'a4']) {
          const frame = document.createElement('iframe');
          frame.width = '800';
          document.body.append(frame);
          frame.contentDocument.body.innerHTML = generateReceiptHtml(invoice, {name:'QA'}, {}, format);
          const receipt = frame.contentDocument.querySelector('.print-container');
          await frame.contentDocument.fonts.ready;
          for (const key of ['receipt.void', 'receipt.cancelled', 'pos.grand_total', 'pay.cash', 'ui.price']) {
            if (!receipt.textContent.includes(messages[key])) throw Error([locale, format, key].join(' '));
          }
          if (receipt.scrollWidth > receipt.clientWidth + 1) throw Error('Receipt overflow ' + locale + format + ' ' + receipt.scrollWidth + '/' + receipt.clientWidth + ' ' +
            [...receipt.querySelectorAll('*')].filter(el => el.scrollWidth > el.clientWidth + 1)
              .map(el => el.tagName + '.' + el.className + ':' + el.clientWidth).join(' '));
          frame.remove();
        }
      }, locale);
      const slot = await page.$('main select:has(option[value="10:00"])');
      await slot.select('08:00');
      assert.deepEqual(await slot.evaluate(el => [...el.options].map(o => o.value)), ['', '08:00', '10:00']);
      await slot.select('10:00');
      await page.waitForFunction(() => document.querySelector('main tbody')?.rows.length === 1);
      const result = await page.evaluate(() => {
        let printed;
        const open = window.open;
        window.open = () => ({
          document: { write: html => { printed = new DOMParser().parseFromString(html, 'text/html'); }, close() {} },
          print() {},
        });
        try {
          document.querySelector('main button:has(svg.lucide-printer)').click();
          const headers = root => [...root.querySelectorAll('thead th')].map(th => th.textContent);
          return [printed.documentElement.lang, headers(printed).length,
            JSON.stringify(headers(printed)) === JSON.stringify(headers(document.querySelector('main'))),
            printed.querySelector('tbody').rows.length, printed.querySelector('tbody tr').cells[1].textContent];
        } finally { window.open = open; }
      });
      assert.deepEqual(result, [locale, 7, true, 1, 'QA <Guest> 1']);
    }
    console.log('Temple slots, cancelled bookings, receipt sizes, challans and kitchen tickets passed');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
