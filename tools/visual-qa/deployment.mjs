import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const executablePath = process.env.CHROME_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find(existsSync);
const html = readFileSync(new URL('../../dist/index.html', import.meta.url), 'utf8');
const entry = html.match(/src="(\/assets\/index-[\w-]+\.js)"/)?.[1];
assert.ok(entry);
const browser = await puppeteer.launch({ executablePath, headless: true });
try {
  const page = await browser.newPage();
  await page.setBypassServiceWorker(true);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewport({ width: 390, height: 844 });
  const origin = 'https://billibob.vercel.app';
  const root = await page.goto(origin, { waitUntil: 'networkidle2' });
  console.log('Root', root.status(), await page.title());
  assert.equal(root.status(), 200);
  const response = await page.goto(origin + '/settings', { waitUntil: 'networkidle2' });
  console.log('Settings', response.status(), await page.title());
  assert.equal(response.status(), 200);
  const deployed = await page.$eval('script[type=module][src]', script => new URL(script.src).pathname);
  assert.equal(deployed, entry);
  await page.waitForFunction(() => document.querySelector('#root')?.innerText.trim().length > 10);
  assert.deepEqual(errors, []);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  const { rewrites } = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8'));
  for (const { source } of rewrites) {
    const matches = await page.evaluate(async (source, entry) => {
      const response = await fetch(source, { cache: 'no-store' });
      return response.ok && (await response.text()).includes(entry);
    }, source, entry);
    assert.ok(matches, source);
  }
  console.log('Public mobile entry loaded', deployed, rewrites.length, 'direct routes verified');
} finally {
  await browser.close();
}
