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
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
