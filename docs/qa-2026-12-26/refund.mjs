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
      name: 'Audit atta', sellingPrice: 245, stockQuantity: 4, trackInventory: true,
      isActive: true, category: 'Grain', unit: 'pcs',
    });
    const invoice = {
      invoiceNumber: 'AUDIT-245', date: today, time: '09:15', status: 'finalized', paymentStatus: 'paid',
      customerName: 'Walk-in', subtotalGrossPaise: 24500, totalDiscountPaise: 0, taxableTotalPaise: 24500,
      cgstTotalPaise: 0, sgstTotalPaise: 0, igstTotalPaise: 0, taxTotalPaise: 0, grandTotalPaise: 24500,
      totalPaidPaise: 24500, balanceDuePaise: 0, payments: [{method:'cash', amountPaise:24500}],
      items: [{id:'a', name:'Audit atta', productId, quantity: 1, stockQuantitySold: 1, unit:'pcs',
        unitPricePaise:24500, unitPrice:245, gstRate: 0, taxablePaise: 24500, cgstPaise: 0,
        sgstPaise: 0, igstPaise: 0, totalTaxPaise: 0, lineTotalPaise: 24500}], taxSummary: [],
      updatedAt: new Date().toISOString(), createdAt: new Date().toISOString(),
    };
    const { issueCreditNote } = await import('/src/lib/calculations/credit-note.ts');
    const { collectBalance } = await import('/src/lib/calculations/customer-ledger.ts');
    const { calculateInvoice } = await import('/src/lib/calculations/invoice-calculator.ts');
    const { cancelInvoice } = await import('/src/lib/calculations/cancel-invoice.ts');
    const results=[];
    for (const [label,price,q,disc,round,credit] of [
      ['round up',155,.25,0,true,false],['round down',153,.25,0,true,false],
      ['partial',35,3,5,false,false],['partial2',35,3,4.99,false,false],['credit',100,1,0,false,true]]) {
      const bill=calculateInvoice({items:[{id:'a',name:'QA',productId,unit:'kg',quantity:q,unitPrice:price,unitPricePaise:Math.round(price*100),pricingType:'inclusive',discountType:'percentage',discountValue:0,gstRate:0}],gstEnabled:false,isInterState:false,billDiscountType:'fixed',billDiscountValue:disc,deliveryChargeRupees:0,packagingChargeRupees:0,serviceChargeRupees:0,autoRoundOff:round});
      const total=bill.grandTotalPaise;
      const customerId=credit?await db.customers.add({name:'Test',outstandingBalancePaise:total,totalPurchasesPaise:total}):undefined;
      const inv={...invoice,...bill,invoiceNumber:label,customerId,totalPaidPaise:credit?0:total,balanceDuePaise:credit?total:0,paymentStatus:credit?'unpaid':'paid',payments:[{method:credit?'credit':'cash',amountPaise:total}]};
      inv.id=await db.invoices.add(inv);
      if(credit) await collectBalance(customerId,total,total,'cash','Test','Test');
      let sum=0,error='';
      for(let i=0;i<(q===3?3:1);i++){
        try{const cn=await issueCreditNote({invoice:inv,returnLines:[{itemId:'a',quantity:q===3?1:q}],refundMethod:'cash',reason:'Test'});sum+=cn.totalRefundPaise}
        catch(e){error=e.message;break}
      }
      results.push({label,total,sum,error,customerBalance:credit?(await db.customers.get(customerId)).outstandingBalancePaise:null});
    }
    return results;
  }).then(rows=>{
    console.log(JSON.stringify(rows));
    for (const row of rows) {
      assert.equal(row.error, '', row.label);
      assert.equal(row.sum, row.total, row.label);
    }
  });
}finally{await browser.close()}
