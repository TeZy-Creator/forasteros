import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const OUT = process.env.OUT || 'C:/Users/Usuario/AppData/Local/Temp/opencode/shots';
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.BASE || 'http://127.0.0.1:5173/';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const mode = process.argv[2] || 'smoke';

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-webgl', '--disable-gpu-sandbox', '--autoplay-policy=no-user-gesture-required'],
});
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => errors.push('[pageerror] ' + e.message));

async function goto(url, waitMs = 2500) {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
  await page.waitForTimeout(waitMs);
}
const shot = async (name) => { await page.screenshot({ path: path.join(OUT, name) }); console.log('shot', name); };
const state = async () => page.evaluate(() => ({
  state: __game.state, round: __game.roundIndex, enemies: __game.enemies.length, alive: __game.enemies.filter(e => !e.removed && e.state !== 'dead').length,
  queue: __game.queue.reduce((s, q) => s + q.count, 0), players: __game.players.map(p => ({ n: p.name, hp: Math.round(p.hp), x: +p.x.toFixed(2), z: +p.z.toFixed(2), dead: p.dead, w: p.weaponKind, st: p.state })),
  loopError: window.__loopError || null, kills: __game.stats.kills, t: +__game.time.toFixed(1),
}));

try {
  if (mode === 'smoke') {
    await goto(BASE, 3000);
    console.log('GL:', await page.evaluate(() => {
      const gl = __sys.renderer.getContext(); const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'n/a';
    }));
    const fps = await page.evaluate(() => new Promise((res) => { let n = 0; const t0 = performance.now(); function f() { n++; if (performance.now() - t0 < 1500) requestAnimationFrame(f); else res((n / 1.5).toFixed(1)); } requestAnimationFrame(f); }));
    console.log('fps~', fps);
    console.log('menu', await state());
    await shot('menu.png');
    await page.click('#btn-coop');
    await page.waitForTimeout(900);
    console.log('coop intro', await state());
    await shot('coop-intro.png');
    await page.waitForTimeout(3000);
    console.log('coop play', await state());
    await shot('coop-play.png');
  }
} catch (e) {
  console.error('TEST FAIL', e);
} finally {
  console.log('ERRORS:', errors.length ? errors.slice(0, 20).join('\n') : 'none');
  await browser.close();
}
