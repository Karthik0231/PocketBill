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
const constrained = process.env.PB_CONSTRAINED === '1';
const browser = await puppeteer.launch({
  executablePath, headless: true,
  args: constrained ? ['--js-flags=--max-old-space-size=128'] : [],
});

try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const visit = (path) => page.goto(new URL(path, origin).href, { waitUntil: 'networkidle0' });
  if (constrained) {
    await page.emulateCPUThrottling(4);
    console.log('4x CPU slowdown and 128 MiB V8 old-space limit');
  }
  page.setDefaultTimeout(constrained ? 30000 : 8000);
  const pause = () => new Promise(resolve => setTimeout(resolve, 250));
  const tap = async selector => {
    const element = await page.waitForSelector(selector, { visible: true });
    await element.evaluate(el => el.scrollIntoView({block:'center'}));
    await pause();
    await element.tap();
    await pause();
  };
  const fit = async selector => {
    const fits = await page.$eval(selector, el => {
      const r = el.getBoundingClientRect();
      return r.left >= -1 && r.right <= innerWidth+1 && el.scrollWidth <= el.clientWidth + 1;
    });
    assert.ok(fits, selector);
  };
  await page.setViewport({width:360,height:740,isMobile:true,hasTouch:true});
  await visit('/settings');
  await page.evaluate(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    await db.settings.update('current',{onboardingCompleted:true});
    await db.products.add({name:'Rice',category:'Grocery',unit:'kg',sellingPrice:120,sellingPricePaise:12000,
      stockQuantity:25,gstRate:5,pricingType:'inclusive',isActive:true,trackInventory:true});
  });
  for (const width of process.env.CART_ONLY ? [] : [320,375,430]) {
    await page.setViewport({width,height:740,isMobile:true,hasTouch:true});
    await visit('/settings');
    await page.waitForSelector('.settings-layout');
    await fit('.settings-layout');
    const select = '.settings-layout > label select';
    for (const tab of ['invoice','tax','printer','billing','security','data','business']) {
      await page.select(select,tab);
      await pause();
      assert.equal(await page.$eval('.settings-nav [aria-current]', el => el.textContent),
        await page.$eval(select,el => el.selectedOptions[0].textContent));
      await fit('.management-content');
    }
    await visit('/products');
    await tap('.record-tools button[aria-expanded]');
    await page.waitForSelector('.density-select',{visible:true});
    await fit('.record-options');
    await fit('.records-panel');
    await tap('.records-panel tr[data-selected] button[title="Edit"]');
    await fit('dialog[open] .dialog-body');
    await page.keyboard.press('Escape');
    await visit('/invoices');
    await fit('.register-controls');
    assert.ok(await page.evaluate(() => {
      const input = document.querySelector('input[name=receipt]');
      const a = input.getBoundingClientRect(), b = input.form.querySelector('button').getBoundingClientRect();
      return a.right <= b.left || a.bottom <= b.top;
    }));
    console.log(width,'settings tabs, table tools, editor and register passed');
  }
  await page.setViewport({width:360,height:740,isMobile:true,hasTouch:true});
  await visit('/pos');
  await tap('.catalogue-grid button');
  await tap('.mobile-receipt button:first-child');
  await fit('.phone-cart');
  const discount = '.phone-cart input[aria-label="Overall Discount"]';
  await page.type(discount, '150');
  await page.keyboard.press('F8');
  await page.waitForFunction(() => document.querySelector('.phone-cart input[aria-invalid=true]'));
  assert.equal(await page.$('.payment-submit'), null);
  assert.equal(await page.evaluate(async () => (await import('/src/lib/database/db.ts')).db.invoices.count()), 0);
  await page.focus(discount);
  await page.keyboard.down('Control');
  await page.keyboard.press('a');
  await page.keyboard.up('Control');
  await page.keyboard.press('Backspace');
  console.log('PB-001 invalid overall discount blocked on mobile and keyboard');
  const quantity = '.cart-line input[type=number]';
  await page.focus(quantity);
  await page.keyboard.down('Control');
  await page.keyboard.press('a');
  await page.keyboard.up('Control');
  await page.keyboard.type('1.5');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('.phone-cart').innerText.includes('180.00'));
  await tap('.phone-cart details summary');
  await page.type('.phone-cart details input[type=number]', '12');
  await tap('.phone-cart details button');
  const read = () => page.evaluate(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    return (await db.quotations.toCollection().first())?.grandTotalPaise;
  });
  assert.equal(await read(),19200);
  await tap('.cart-line button:last-child[aria-label]');
  await page.keyboard.press('Escape');
  await tap('button[title="Open saved Quotations"]');
  await tap('dialog[open] [data-convert-quote]');
  await page.waitForFunction(() => document.querySelector('.mobile-receipt').innerText.includes('192.00'));
  await tap('.mobile-receipt button:last-child');
  await fit('dialog[open] .dialog-body');
  await tap('.payment-submit button');
  await page.waitForFunction(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    return (await db.invoices.toCollection().first())?.grandTotalPaise === 19200 &&
      (await db.products.toCollection().first()).stockQuantity === 23.5;
  });
  await page.evaluate(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    await db.settings.update('current',{activeDomainPackId:'supermarket-mart'});
    await db.products.update(1,{sku:'12345'});
  });
  await visit('/pos');
  const search = '.catalogue-search input';
  await page.type(search,'2012345015009');
  await page.keyboard.press('Enter');
  await pause();
  assert.ok(await page.$('.mobile-receipt[hidden]'));
  await page.$eval(search,input => input.select());
  await page.keyboard.type('2012345015005');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('.mobile-receipt').innerText.includes('180.00'));
  await tap('.mobile-receipt button:last-child');
  await tap('.payment-submit button');
  await page.waitForFunction(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    return (await db.products.get(1)).stockQuantity === 22;
  });
  console.log('Supermarket invalid check digit, weighted barcode and sale passed');
  await page.evaluate(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    await db.settings.update('current',{activeDomainPackId:'pharmacy-retail'});
    await db.products.add({name:'QA Pack',stockQuantity:5,unit:'box',sellingPrice:100,
      sellingPricePaise:10000,pricingType:'inclusive',gstRate:5,isActive:true,trackInventory:true,category:'QA',
      domainFields:{batchNumber:'Main',expiryDate:'2000-01'}});
    await db.medicineBatches.bulkAdd(['2099-06','2000-01','2099-03'].map((expiryDate,i)=>({
      productId:2,expiryDate,batchNumber:'LOT'+i,stockQuantity:1,mrpPaise:10000
    })));
  });
  await visit('/pos');
  await page.type(search,'2*QA Pack');
  await page.keyboard.press('Enter');
  await tap('.mobile-receipt button:last-child');
  await tap('.payment-submit button');
  await page.waitForFunction(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    return (await db.invoices.count()) === 3;
  });
  assert.deepEqual(await page.evaluate(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    return [(await db.invoices.toCollection().last()).items[0].allocations.map(row=>row.batchNumber),
      (await db.medicineBatches.toArray()).map(batch=>batch.stockQuantity)];
  }), [['LOT2','LOT0'], [0,1,0]]);
  console.log('Pharmacy checkout, expiry exclusion and saved batch references passed');
  const tools = async id => {
    await page.evaluate(async activeDomainPackId => {
      const { db } = await import('/src/lib/database/db.ts');
      await db.settings.update('current', {activeDomainPackId});
    },id);
    await visit('/pos');
    await tap('.catalogue-search button[title*="industry" i]');
    await page.waitForSelector('dialog[open]');
    await fit('dialog[open] .dialog-body');
  };
  const fillTools = async values => {
    const fields = await page.$$('dialog[open] input');
    for (const [index,value] of values.entries()) {
      await fields[index].focus();
      await fields[index].evaluate(input=>input.select());
      await page.keyboard.type(value);
    }
  };
  await tools('garments-apparel');
  await fillTools(['Shirt','Clothes','QA','Blue, Red','500','400']);
  await page.select('dialog[open] select','5');
  await tap('dialog[open] fieldset button:first-child');
  await tap('dialog[open] fieldset button:nth-child(2)');
  await tap('dialog[open] fieldset + button');
  await page.waitForFunction(async () => {
    const { db } = await import('/src/lib/database/db.ts');
    const variants = await db.products.where('sku').startsWith('QA-').toArray();
    return variants.length === 4 && variants.every(v=>v.stockQuantity===0 && v.sellingPricePaise===40000);
  });
  await tools('hardware-electrical');
  await fillTools(['6','2.5','3']);
  await page.waitForSelector('dialog[open] [role=alert]');
  await tools('kirana-general');
  await fillTools(['Sugar','60','250']);
  await page.evaluate(()=>[...document.querySelectorAll('dialog[open] button')].find(b=>b.innerText==='Add to Bill').click());
  await tap('.mobile-receipt button:first-child');
  assert.match(await page.$eval('.phone-cart',el=>el.innerText), /Sugar/);
  console.log('Garment variant creation, invalid hardware cuts and loose item passed');
  assert.deepEqual(errors, []);
  console.log('Touch cart, fractional quantity, quote save and reload, payment and stock passed');
} finally { await browser.close(); }
