import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const OUT = 'C:/Users/Usuario/AppData/Local/Temp/opencode/shots';
fs.mkdirSync(OUT, { recursive: true });
const BASE = 'http://127.0.0.1:5173/';
const query = process.argv[2] || '';
const name = process.argv[3] || 'peek';
const wait = Number(process.argv[4] || 3000);
const evalJs = process.argv[5] || '';

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-webgl', '--disable-gpu-sandbox', '--autoplay-policy=no-user-gesture-required'],
});
const page = await (await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 })).newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
await page.goto(BASE + query, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 60000 });
await page.waitForTimeout(wait);
if (evalJs) { await page.evaluate(evalJs); await page.waitForTimeout(1200); }
await page.screenshot({ path: path.join(OUT, name + '.png') });
console.log('shot', name, 'errors:', errors.length ? errors.join(' | ') : 'none', 'loop:', await page.evaluate(() => window.__loopError || 'ok'));
await browser.close();
