// Captures real in-game screenshots (actual Three.js renders) into /progreso.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.BASE || 'http://127.0.0.1:5173/';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = path.resolve('progreso');
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  executablePath: CHROME, headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-webgl', '--disable-gpu-sandbox', '--autoplay-policy=no-user-gesture-required'],
});
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));

const frames = (n = 2) => page.evaluate((k) => new Promise((res) => { let i = 0; const f = () => (++i >= k ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const shot = async (file) => { await frames(2); await page.waitForTimeout(120); await page.screenshot({ path: path.join(OUT, file) }); console.log('guardada', file); };
async function ready(url, settle = 2200) {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
  await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 60000 });
  await page.waitForTimeout(settle);
}

try {
  const ONLY = process.env.ONLY || '';
  const want = (n) => !ONLY || ONLY.includes(String(n));

  // ---------- 1. MAP ----------
  if (want(1)) {
    await ready(`${BASE}?vista=mapa`, 3200);
    await shot('01-mapa-vado-negro.png');
  }
  // ---------- 2. CHARACTERS ----------
  if (want(2)) {
    await ready(`${BASE}?vista=personajes`, 2600);
    await shot('02-habitantes.png');
  }
  // ---------- 3. WEAPONS ----------
  if (want(3)) {
    await ready(`${BASE}?vista=armas`, 2600);
    await shot('03-armas.png');
  }
  // ---------- 4. TITLE / PORTADA ----------
  if (want(4)) {
    await ready(`${BASE}?x=portada`, 3800);
    await shot('04-portada.png');
  }

  // ---------- 5. GAMEPLAY (round 4, coop) ----------
  if (want(5)) {
  await ready(`${BASE}?x=combate`, 800);
  await page.click('#btn-coop');
  await page.waitForTimeout(400);

  const combat = await page.evaluate(() => {
    const g = window.__game;
    g.startRound(3); // La turba · Lanza del pozo
    g.ui.hideBanner(); g.ui.bannerTimer = 0; g.introT = 0;
    // clear auto-spawned enemies & queues for a controlled staged fight
    for (const e of g.enemies) e.remove(); g.enemies = []; g.queue = []; g.spawnTimer = 999; g.projectiles.forEach(p => p.destroyed = true);
    const [p1, p2] = g.players;
    p1.resetAt(-1.25, 0.2, Math.PI); p2.resetAt(1.5, 0.9, Math.PI - 0.12);
    p1.invuln = 9999; p2.invuln = 9999; p1.hp = 76; p2.hp = 49; p1.score = 2450; p2.score = 1820;
    g.stats.kills = 6; g.stats.time = 83;
    const add = (type, x, z) => { const e = g.debugSpawn(type, x, z, 0.1); e.spawnT = 0; e.spawnDur = 0.01; e.state = 'chase'; e.stateT = 0.2; e.attackCooldown = 0.35 + Math.random() * 0.4; return e; };
    add('brute', -2.9, -2.1);
    add('brawler', -0.55, -2.25);
    add('brawler', 1.05, -2.35);
    add('thrower', 3.9, -4.4);
    add('brawler', 3.3, 0.4);
    add('thrower', -4.6, -4.9);
    g.camSnap = true;
    let atkT = 0, frames = 0, shotAt = -1, lastDmg = -1, hits = 0;
    const log = [];
    for (let i = 0; i < 380; i++) {
      // keep players attacking once enemies are close
      atkT -= 0.05;
      if (atkT <= 0 && i > 22) {
        if (i % 2 === 0) g.pressed.add('KeyF'); else g.pressed.add('Comma');
        atkT = 0.24;
      }
      const before = g.stats.damage;
      g.frame(0.05); frames++;
      if (g.stats.damage > before) {
        hits++;
        const p = (i % 2 === 0) ? g.players[0] : g.players[1];
        const close = g.enemies.some(e => !e.removed && e.state !== 'dead' && Math.hypot(e.x - p.x, e.z - p.z) < 2.9 && e.type !== 'thrower');
        log.push({ i, hit: g.stats.damage - before, close, p: p.name });
        if (close && hits >= 4 && g.projectiles.length > 0) { shotAt = i; break; }
        if (close && hits >= 7) { shotAt = i; break; }
      }
    }
    // let the hit flash fade while the swing, trail and damage numbers are still on screen
    for (let j = 0; j < 3; j++) { g.hitstop = 0; g.frame(0.05); }
    for (const e of g.enemies) if (e.rig && e.rig._flashT > 0) e.rig._flashT = 0.001;
    // freeze the action for the capture (hitstop slows sim while real frames render)
    g.players[0].hp = 58; g.players[1].hp = 41;
    g.stats.time = 97.4;
    g.ui.updateHud(0.016);
    return { frames, hits, shotAt, log: log.slice(-8), state: g.state, enemies: g.enemies.map(e => [e.type, e.state, +e.x.toFixed(1), +e.z.toFixed(1), +e.hp.toFixed(0)]), projectiles: g.projectiles.length, stats: g.stats };
  });
  console.log('combate:', JSON.stringify(combat));
  await page.evaluate(() => { window.__game.hitstop = 0.4; });
  await shot('05-combate.png');
  }

  // ---------- 6. BOSS (round 6, coop) ----------
  if (want(6)) {
  if (!want(5)) {
    await ready(`${BASE}?x=jefe`, 800);
    await page.click('#btn-coop');
    await page.waitForTimeout(400);
  }
  const boss = await page.evaluate(() => {
    const g = window.__game;
    g.startRound(5);
    g.ui.hideBanner(); g.ui.bannerTimer = 0; g.introT = 0;
    g.camSnap = true;
    // let the boss spawn and stand up
    for (let i = 0; i < 45; i++) g.frame(0.05);
    g.ui.hideBanner(); g.ui.bannerTimer = 0;
    const b = g.bossRef;
    if (!b) return { error: 'no boss' };
    const [p1, p2] = g.players;
    p1.invuln = 9999; p2.invuln = 9999;
    // remove small wandering adds, keep boss; clean projectiles
    for (const e of [...g.enemies]) if (e !== b) e.remove();
    g.enemies = [b]; g.queue = []; g.projectiles.forEach(p => p.destroyed = true);
    b.x = 0.35; b.z = -1.6; b.kvx = b.kvz = 0; b.state = 'chase'; b.stateT = 0; b.attackCooldown = 0.1; b.specialCd = 6;
    p1.resetAt(-1.55, 1.05, Math.PI - 0.3); p2.resetAt(1.85, 0.75, Math.PI + 0.28);
    p1.hp = 86; p2.hp = 61; p1.score = 5220; p2.score = 4310; g.stats.kills = 12; g.stats.time = 211;
    // trigger first summon phase
    b.takeDamage(b.maxHp * 0.375, p1, { x: 0, z: 1 }, 0.2);
    p1.invuln = 9999; p2.invuln = 9999;
    g.camSnap = true;
    let atkT = 0, hits = 0, shotAt = -1, slamSeen = false, lastHitFrame = -99;
    const states = [];
    const adds = () => g.enemies.filter(e => e !== b && !e.removed && e.state !== 'dead');
    const addsAlive = () => adds().length;
    const nearAdd = () => adds().some(e => Math.hypot(e.x - b.x, e.z - b.z) < 5.2);
    for (let i = 0; i < 560 && b.state !== 'dead' && g.state === 'playing'; i++) {
      // only swing while the boss is winding up a slam telegraph, so the framing shows the actual threat
      const slamWindup = b.state === 'windup' && b.atkType === 'boss_slam';
      atkT -= 0.05;
      if (slamWindup && atkT <= 0 && b.stateT < 0.6) { if (i % 2 === 0) g.pressed.add('KeyF'); else g.pressed.add('Comma'); atkT = 0.2; }
      const before = g.stats.damage;
      g.frame(0.05);
      if (i % 25 === 0) states.push(`${b.state}${b.atkType ? ':' + b.atkType : ''} adds=${addsAlive()} hp=${Math.round(b.hp / b.maxHp * 100)}%`);
      const hitBoss = g.stats.damage > before;
      if (slamWindup && hitBoss) { hits++; lastHitFrame = i; }
      if (slamWindup) slamSeen = true;
      // boss recovered his colors (no hit flash), telegraph is big, an add is near, and hits already landed
      if (slamWindup && hits >= 2 && b.stateT >= 0.5 && (i - lastHitFrame) >= 3 && addsAlive() >= 1 && nearAdd()) { shotAt = i; break; }
    }
    g.stats.time = 228.7;
    return { shotAt, hits, slamSeen, states: states.slice(-12), boss: { hp: +b.hp.toFixed(0), max: b.maxHp, state: b.state, atk: b.atkType, stateT: +b.stateT.toFixed(2) }, enemies: g.enemies.map(e => [e.type, e.state, +e.x.toFixed(1), +e.z.toFixed(1), +e.hp.toFixed(0)]), state: g.state };
  });
  console.log('jefe:', JSON.stringify(boss));
  await page.evaluate(() => { window.__game.hitstop = 0.35; });
  await shot('06-alcalde-bartolo.png');
  }

  // ---------- 7. ENDLESS MODE (2P, generated round 13) ----------
  if (want(7)) {
  await ready(`${BASE}?x=infinito`, 800);
  await page.click('#btn-endless');
  await page.waitForTimeout(400);
  const endless = await page.evaluate(() => {
    const g = window.__game;
    // pretend the previous best was round 12 so reaching round 13 fires the new-record toast
    g.bestEndless = 12; g.saveBestEndless();
    g.startRound(12);
    g.ui.hideBanner(); g.ui.bannerTimer = 0; g.introT = 0;
    for (const e of g.enemies) e.remove(); g.enemies = []; g.queue = []; g.spawnTimer = 999; g.projectiles.forEach(p => p.destroyed = true);
    const [p1, p2] = g.players;
    p1.resetAt(-1.25, 0.2, Math.PI); p2.resetAt(1.5, 0.9, Math.PI - 0.12);
    p1.invuln = 9999; p2.invuln = 9999; p1.hp = 74; p2.hp = 52; p1.score = 8650; p2.score = 6120;
    g.stats.kills = 58; g.stats.time = 436;
    const add = (type, x, z) => { const e = g.debugSpawn(type, x, z, 0.1); e.spawnT = 0; e.spawnDur = 0.01; e.state = 'chase'; e.stateT = 0.2; e.attackCooldown = 0.35 + Math.random() * 0.4; return e; };
    add('brute', -2.9, -2.1); add('brute', 3.2, -2.6);
    add('brawler', -0.55, -2.25); add('brawler', 1.05, -2.35); add('brawler', 3.3, 0.4);
    add('thrower', 3.9, -4.4); add('thrower', -4.6, -4.9);
    // visible tail of the horde still waiting to enter the plaza
    g.queue.push({ type: 'brawler', count: 4 }, { type: 'brute', count: 2 }, { type: 'thrower', count: 2 });
    g.camSnap = true;
    let atkT = 0, hits = 0, shotAt = -1;
    for (let i = 0; i < 380; i++) {
      atkT -= 0.05;
      if (atkT <= 0 && i > 22) { if (i % 2 === 0) g.pressed.add('KeyF'); else g.pressed.add('Comma'); atkT = 0.24; }
      const before = g.stats.damage;
      g.frame(0.05);
      if (g.stats.damage > before) {
        hits++;
        const p = (i % 2 === 0) ? g.players[0] : g.players[1];
        const close = g.enemies.some(e => !e.removed && e.state !== 'dead' && Math.hypot(e.x - p.x, e.z - p.z) < 2.9 && e.type !== 'thrower');
        if (close && hits >= 4 && g.projectiles.length > 0) { shotAt = i; break; }
        if (close && hits >= 7) { shotAt = i; break; }
      }
    }
    for (let j = 0; j < 3; j++) { g.hitstop = 0; g.frame(0.05); }
    for (const e of g.enemies) if (e.rig && e.rig._flashT > 0) e.rig._flashT = 0.001;
    g.players[0].hp = 61; g.players[1].hp = 38;
    g.stats.time = 452.6;
    g.ui.updateHud(0.016);
    return { hits, shotAt, state: g.state, round: g.roundIndex + 1, title: g.roundCfg.title, label: document.getElementById('round-label').textContent, left: document.getElementById('enemy-left').textContent, record: document.getElementById('endless-record').textContent, enemies: g.enemies.map(e => [e.type, e.state, +e.x.toFixed(1), +e.z.toFixed(1), +e.hp.toFixed(0)]), projectiles: g.projectiles.length, toasts: document.querySelectorAll('#toasts .toast').length };
  });
  console.log('infinito:', JSON.stringify(endless));
  await page.evaluate(() => { window.__game.hitstop = 0.4; });
  await shot('07-infinito.png');
  }

  console.log('ERRORES:', errors.length ? errors.slice(0, 6).join(' | ') : 'ninguno');
} catch (e) {
  console.error('CAPTURE FAIL', e);
  process.exitCode = 1;
} finally {
  await browser.close();
}
