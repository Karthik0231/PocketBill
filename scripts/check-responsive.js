import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { preview } from 'vite';
import puppeteer from 'puppeteer-core';

const server = await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
const base = server.resolvedUrls.local[0];
const profile = await fs.mkdtemp(path.resolve('.browser-check-'));
let browser;
try {
  browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    userDataDir: profile,
    headless: true,
  });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(base + 'products', { waitUntil: 'networkidle0' });

  const routes = {
    'kirana-general': ['overview', 'pos', 'products', 'customers', 'suppliers', 'invoices', 'reports', 'settings', 'help'],
    'restaurant-qsr': ['restaurant/floor'],
    'salon-spa': ['salon/appointments'],
    'temple-trust': ['temple/booking', 'temple/seva', 'temple/donations', 'temple/devotees', 'temple/priest-list', 'temple/reports'],
  };
  for (const [pack, screens] of Object.entries(routes)) {
    await page.evaluate(async (pack) => {
      await new Promise((resolve, reject) => {
        const request = indexedDB.open('PocketBillDB');
        request.onsuccess = () => {
          const db = request.result;
          const transaction = db.transaction('settings', 'readwrite');
          const settings = transaction.objectStore('settings');
          const read = settings.get('current');
          read.onsuccess = () => settings.put({ ...read.result, onboardingCompleted: true, activeDomainPackId: pack });
          transaction.oncomplete = () => { db.close(); resolve(); };
          transaction.onabort = () => reject(transaction.error);
        };
        request.onerror = () => reject(request.error);
      });
    }, pack);
    for (const width of [360, 768, 1440]) {
      await page.setViewport({ width, height: 850 });
      for (const route of screens) {
        await page.goto(base + route, { waitUntil: 'networkidle0' });
        await page.waitForFunction(() => document.querySelector('main')?.innerText.trim());
        const rendered = await page.evaluate(() => ({
          text: document.querySelector('main').innerText,
          overflow: document.documentElement.scrollWidth > innerWidth,
        }));
        assert(!rendered.overflow, route + ' overflows at ' + width);
        assert(!rendered.text.includes('Unable to load this screen'), route + ' failed');
      }
    }
    console.log(pack + ': ' + screens.length + ' screens at three widths');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
  await fs.rm(profile, { recursive: true, force: true });
}
