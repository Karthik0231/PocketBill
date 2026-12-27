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

try{
for(let i=0;i<10;i++){
 const ctx=await browser.createBrowserContext();
 const p=await ctx.newPage();
 p.setDefaultTimeout(12000);
 try{
 await p.setViewport({width:i%2?360:320,height:720,isMobile:true,hasTouch:true});
 await p.goto(new URL('/pos',origin).href,{waitUntil:'domcontentloaded'});
 const opt='dialog[open] button[aria-pressed]';
 await p.waitForSelector(opt);
 const sels=await p.$$(opt);
 const pick=sels[i];
 const name=await pick.evaluate(el=>el.innerText.split('\n')[0]);
 const action=async text=>{const b=await p.waitForFunction(t=>[...document.querySelectorAll('dialog[open] button')].find(el=>el.innerText.trim()===t),{},text);await b.asElement().click()};
 await pick.click();
 await action('Continue');
 await p.waitForSelector('dialog[open] select');
 await p.type('dialog[open] input','Audit Shop');
 await action('Continue');
 const blocked=await p.$('dialog[open] [role=alert]');
 await p.select('dialog[open] select','Karnataka');
 await action('Continue');
 await action('Confirm & Launch');
 await p.waitForFunction(async()=>{const {db}=await import('/src/lib/database/db.ts');return (await db.settings.get('current')).onboardingCompleted});
 await p.reload({waitUntil:'networkidle0'});
 const result=await p.evaluate(async()=>{const {db}=await import('/src/lib/database/db.ts');const s=await db.settings.get('current');return [s.activeDomainPackId,s.business.name,s.business.state,s.tax.sellerState,s.tax.gstEnabled,await db.products.count(),document.documentElement.scrollWidth<=innerWidth+1]});
 console.log(name,!!blocked,JSON.stringify(result));
 }catch(e){console.log(i,e.message.slice(0,100),await p.evaluate(()=>document.body.innerText.slice(-100)))}finally{await ctx.close()}
}
}finally{await browser.close()}
