// Real GPU/CPU benchmark + equivalent screenshots for FORASTEROS quality tiers.
// Usage: npm run dev   (in another terminal)
//        node scripts/benchmark.mjs            (desktop viewport 1600x900, DPR 1)
//        node scripts/benchmark.mjs --mobile   (emulated mid-range phone viewport + CPU throttle; NOT real hardware)
// Optional env: BASE=http://127.0.0.1:5173/  OUT=<screenshot dir>  CHROME=<path to chrome>
import { chromium } from 'playwright';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const BASE = process.env.BASE || 'http://127.0.0.1:5173/';
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const MOBILE = process.argv.includes('--mobile');
const OUT = process.env.OUT || path.join(os.tmpdir(), 'forasteros-bench', MOBILE ? 'mobile-emulated' : 'desktop');
fs.mkdirSync(OUT, { recursive: true });

const TIERS = MOBILE ? ['low', 'balanced', 'high'] : ['ultra', 'high', 'balanced', 'low'];
const MEASURE_MS = Number(process.env.MEASURE_MS || 5000);
const SETTLE_MS = Number(process.env.SETTLE_MS || 1600);

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: [
    '--ignore-gpu-blocklist', '--enable-webgl', '--enable-precise-memory-info',
    '--disable-gpu-sandbox', '--autoplay-policy=no-user-gesture-required',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
  ],
});

const results = [];

async function openPage(tier) {
  const mobileCtx = MOBILE
    ? { viewport: { width: 844, height: 390 }, screen: { width: 844, height: 390 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36' }
    : { viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 };
  const ctx = await browser.newContext(mobileCtx);
  const page = await ctx.newPage();
  if (MOBILE) {
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  }
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return { ctx, page, errors };
}

async function loadTier(page, tier) {
  const t0 = Date.now();
  await page.goto(`${BASE}?calidad=${tier}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.__game, null, { timeout: 45000 });
  await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 90000 });
  const bootMs = Date.now() - t0;
  await page.evaluate(() => {
    const g = window.__game;
    const orig = g.frame.bind(g);
    window.__cpu = { sum: 0, n: 0 };
    g.frame = (dt) => { const a = performance.now(); orig(dt); window.__cpu.sum += performance.now() - a; window.__cpu.n++; };
  });
  await page.waitForTimeout(SETTLE_MS);
  return bootMs;
}

async function measure(page, ms) {
  return page.evaluate((dur) => new Promise((resolve) => {
    window.__cpu.sum = 0; window.__cpu.n = 0;
    const times = [];
    let last = performance.now();
    const t0 = last;
    function tick(now) {
      const d = now - last; last = now;
      if (d > 0 && d < 500) times.push(d);
      if (now - t0 < dur) requestAnimationFrame(tick);
      else {
        const n = times.length;
        const sorted = times.slice().sort((a, b) => a - b);
        const sum = times.reduce((a, b) => a + b, 0);
        const avg = n ? sum / n : 0;
        const p95 = n ? sorted[Math.min(n - 1, Math.floor(0.95 * (n - 1)))] : 0;
        const p99 = n ? sorted[Math.min(n - 1, Math.floor(0.99 * (n - 1)))] : 0;
        const variance = n ? times.reduce((a, b) => a + (b - avg) * (b - avg), 0) / n : 0;
        const mem = performance.memory ? {
          usedMB: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1),
          totalMB: +(performance.memory.totalJSHeapSize / 1048576).toFixed(1),
        } : null;
        const sysInfo = window.__sys.perfSummary();
        const canvas = document.getElementById('game');
        resolve({
          frames: n, durationMs: Math.round(dur),
          avgFps: avg ? +(1000 / avg).toFixed(1) : 0,
          low1Fps: p99 ? +(1000 / p99).toFixed(1) : 0,
          avgFrameMs: +avg.toFixed(2), p95FrameMs: +p95.toFixed(2), jitterMs: +Math.sqrt(variance).toFixed(2),
          cpuMsPerFrame: window.__cpu.n ? +(window.__cpu.sum / window.__cpu.n).toFixed(2) : null,
          gpuMs: null, // not exposed reliably by browsers (EXT_disjoint_timer_query_webgl2 is usually unavailable)
          jsHeap: mem, canvas: { w: canvas.width, h: canvas.height, cssW: window.innerWidth, cssH: window.innerHeight },
          drawCalls: sysInfo.drawCalls, triangles: sysInfo.triangles, geometries: sysInfo.geometries,
          textures: sysInfo.textures, programs: sysInfo.programs, pixelRatio: +sysInfo.pixelRatio.toFixed(3),
          tier: sysInfo.tier, mode: sysInfo.mode, gpu: sysInfo.gpu,
        });
      }
    }
    requestAnimationFrame(tick);
  }), ms);
}

try {
  for (const tier of TIERS) {
    const { ctx, page, errors } = await openPage(tier);
    try {
      const bootMs = await loadTier(page, tier);
      const menu = await measure(page, MEASURE_MS);
      await page.screenshot({ path: path.join(OUT, `menu-${tier}.png`) });

      // staged combat so every tier renders the same scene composition
      await page.click('#btn-coop');
      await page.waitForTimeout(500);
      await page.evaluate(() => {
        const g = window.__game;
        g.debugSkipIntro();
        for (const e of g.enemies) e.remove();
        g.enemies = []; g.queue = []; g.spawnTimer = 999;
        const [p1, p2] = g.players;
        p1.resetAt(-1.3, 0.2, Math.PI); p2.resetAt(1.5, 0.9, Math.PI - 0.1);
        for (const p of g.players) p.invuln = 9999;
        const add = (type, x, z) => { const e = g.debugSpawn(type, x, z, 0.1); e.spawnT = 0; e.spawnDur = 0.01; e.state = 'chase'; e.stateT = 0.2; e.attackCooldown = 0.5; return e; };
        add('brute', -2.9, -2.1); add('brawler', -0.55, -2.25); add('brawler', 1.05, -2.35);
        add('thrower', 3.9, -4.4); add('brawler', 3.3, 0.4); add('thrower', -4.6, -4.9);
        const loop = setInterval(() => { g.pressed.add(Math.random() < 0.5 ? 'KeyF' : 'Comma'); }, 240);
        window.__stageTimer = loop;
      });
      await page.waitForTimeout(SETTLE_MS);
      const play = await measure(page, MEASURE_MS);
      await page.screenshot({ path: path.join(OUT, `play-${tier}.png`) });
      await page.evaluate(() => clearInterval(window.__stageTimer));
      const row = { profile: MOBILE ? 'mobile-emulated(cpu4x)' : 'desktop', tier, bootMs, menu, play, errors: errors.slice(0, 3) };
      results.push(row);
      console.log(`[${row.profile}] ${tier.padEnd(8)} menu ${menu.avgFps} fps (1% ${menu.low1Fps}) | play ${play.avgFps} fps (1% ${play.low1Fps}) | avg ${play.avgFrameMs} ms p95 ${play.p95FrameMs} cpu ${play.cpuMsPerFrame} ms | ${play.drawCalls} draws ${play.triangles} tris | boot ${bootMs} ms | heap ${play.jsHeap ? play.jsHeap.usedMB + 'MB' : 'n/a'} | res ${play.canvas.w}x${play.canvas.h}`);
      if (errors.length) console.log('   errors:', errors.slice(0, 2).join(' | '));
    } finally {
      await ctx.close();
    }
  }

  // Automatic mode: verify the governor reacts to measured frame time.
  {
    const { ctx, page, errors } = await openPage('auto');
    try {
      const t0 = Date.now();
      await page.goto(`${BASE}?calidad=auto`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => !!window.__game, null, { timeout: 45000 });
      await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 90000 });
      await page.click('#btn-coop');
      await page.waitForTimeout(1500);
      await page.evaluate(() => {
        const g = window.__game; g.debugSkipIntro();
        for (const e of g.enemies) e.remove(); g.enemies = []; g.queue = []; g.spawnTimer = 999;
        const add = (type, x, z) => { const e = g.debugSpawn(type, x, z, 0.1); e.spawnT = 0; e.spawnDur = 0.01; e.state = 'chase'; return e; };
        add('brute', -2.9, -2.1); add('brawler', -0.55, -2.25); add('brawler', 1.05, -2.35); add('thrower', 3.9, -4.4);
        window.__autoTimer = setInterval(() => { window.__game.pressed.add(Math.random() < 0.5 ? 'KeyF' : 'Comma'); }, 240);
      });
      await page.waitForTimeout(Number(process.env.AUTO_MS || 12000));
      const auto = await page.evaluate(() => {
        clearInterval(window.__autoTimer);
        const p = window.__sys.perfSummary();
        return { tier: p.tier, mode: p.mode, fps: p.fps, changes: p.changes, label: document.getElementById('quality-label').textContent, mobileClass: p.mobileClass };
      });
      results.push({ profile: MOBILE ? 'mobile-emulated(cpu4x)' : 'desktop', tier: 'auto', auto, elapsedMs: Date.now() - t0, errors: errors.slice(0, 3) });
      console.log(`[auto] final tier ${auto.tier} · fps ${auto.fps} · label "${auto.label}" · changes: ${auto.changes.map(c => `${c.from}->${c.to}(${c.reason})`).join(', ') || 'none'}`);
    } finally {
      await ctx.close();
    }
  }

  const outFile = path.join(OUT, 'results.json');
  fs.writeFileSync(outFile, JSON.stringify(results, null, 2));
  console.log(`\nScreenshots + results.json saved to: ${OUT}`);
  console.log('Note: GPU time is not reported because browsers do not expose it reliably; CPU time is JS frame time.');
  if (MOBILE) console.log('Mobile numbers come from a desktop Chrome CPU-throttled emulation, not from a physical Android device.');
} catch (e) {
  console.error('BENCHMARK FAIL', e);
  process.exitCode = 1;
} finally {
  await browser.close();
}
