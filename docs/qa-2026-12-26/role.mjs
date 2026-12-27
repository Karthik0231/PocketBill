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
    const { generateSalt, hashPin } = await import('/src/lib/security/pin-auth.ts');
    const pinSalt=generateSalt();
    await db.staffUsers.put({id:'counter-qa',name:'QA Cashier',role:'cashier',pinSalt,pinHash:await hashPin('4312',pinSalt),isActive:true,createdAt:new Date().toISOString()});
    await db.settings.update('current',{onboardingCompleted:true});
    localStorage.setItem('pocketbill_security_settings', JSON.stringify({pinLockEnabled:true,autoLockMinutes:0}));
  });
  await page.reload({waitUntil:'networkidle0'});
  await page.waitForSelector('#terminal-lock-title');
  await page.keyboard.type('4312',{delay:100});
  await page.keyboard.press('Enter');
  await page.waitForSelector('main');
  await new Promise(resolve=>setTimeout(resolve,1600));
  console.log('page',page.url(),await page.$eval('main',el=>el.innerText.slice(0,150)));
  const tabs=await page.$$eval('.settings-nav button',bs=>bs.map(b=>b.textContent));
  assert.deepEqual(tabs, []);
  const blocked = await page.evaluate(async () => {
    const { exportArchive } = await import('/src/lib/export/large-backup.ts');
    const { exportDatabaseToJson, getSafetySnapshotFromStore, saveSafetySnapshotToStore } = await import('/src/lib/export/json-backup.ts');
 const { exportDeltaSyncPackage, mergeDeltaSyncPackage } = await import('/src/lib/export/delta-sync.ts');
 const results = await Promise.allSettled([
   exportArchive(), exportDatabaseToJson(), getSafetySnapshotFromStore(),
   saveSafetySnapshotToStore('{}'), exportDeltaSyncPackage('2026-01-01'), mergeDeltaSyncPackage({})
 ]);
 return results.map(r => r.reason?.message);
});
assert.deepEqual(blocked, Array(6).fill('Owner authorization required'));
assert.deepEqual(errors, []);
console.log('Cashier access to settings, snapshots, delta sync, JSON and PBAR blocked');
}finally{await browser.close()}
