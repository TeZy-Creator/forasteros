// Automated functional verification for FORASTEROS (runs against the Vite dev or preview server with real Chrome).
// Usage: npm run verify            (dev on 127.0.0.1:5173)
//        BASE=http://127.0.0.1:4173/ npm run verify   (production preview)
import { chromium } from 'playwright';

const BASE = process.env.BASE || 'http://127.0.0.1:5173/';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const results = [];
const ok = (name, cond, extra = '') => { results.push({ name, pass: !!cond, extra }); console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? '  — ' + extra : '')); };

const browser = await chromium.launch({
  executablePath: CHROME, headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-webgl', '--disable-gpu-sandbox', '--autoplay-policy=no-user-gesture-required'],
});
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => errors.push('[pageerror] ' + e.message));

const sim = (sec) => page.evaluate((s) => { const g = window.__game; const n = Math.ceil(s / 0.05); for (let i = 0; i < n; i++) g.frame(0.05); }, sec);
const info = () => page.evaluate(() => {
  const g = window.__game;
  return {
    state: g.state, round: g.roundIndex, mode: g.mode, pc: g.playerCount, endless: g.endless,
    best: g.bestEndless, stored: (() => { try { return window.localStorage.getItem('forasteros.endless.best'); } catch { return null; } })(),
    cfg: g.roundCfg ? { title: g.roundCfg.title, weapon: g.roundCfg.weapon, boss: !!g.roundCfg.boss, generated: !!g.roundCfg.generated, tier: g.roundCfg.endlessTier ?? null, mods: g.roundCfg.enemyMods || null, counts: Object.fromEntries(g.roundCfg.enemies || []) } : null,
    players: g.players.map(p => ({ n: p.name, hp: +p.hp.toFixed(1), max: p.maxHp, x: +p.x.toFixed(2), z: +p.z.toFixed(2), dead: p.dead, w: p.weaponKind, st: p.state, down: +p.downTimer.toFixed(2), dash: +p.dashCd.toFixed(2), score: p.score })),
    enemies: g.enemies.map(e => ({ type: e.type, name: e.name, hp: +e.hp.toFixed(1), max: +e.maxHp.toFixed(1), dmg: +e.dmg.toFixed(2), st: e.state, x: +e.x.toFixed(2), z: +e.z.toFixed(2), removed: e.removed })),
    queue: g.queue.reduce((s, q) => s + q.count, 0), kills: g.stats.kills, dmg: g.stats.damage, downs: g.stats.downs,
    boss: g.bossRef ? { hp: +g.bossRef.hp.toFixed(1), max: g.bossRef.maxHp, st: g.bossRef.state, x: +g.bossRef.x.toFixed(2), z: +g.bossRef.z.toFixed(2) } : null,
    loopError: window.__loopError || null,
    audio: !!g.audio.ctx, audioStarted: !!g.audio.started,
    roundLabel: (document.getElementById('round-label') || {}).textContent || '',
    kicker: (document.getElementById('banner-kicker') || {}).textContent || '',
    bannerDesc: (document.getElementById('banner-desc') || {}).textContent || '',
    record: (document.getElementById('endless-record') || {}).textContent || '',
    bodyEndless: document.body.classList.contains('endless'),
    arenaR: g.arenaR, colliders: g.colliders.length, pickups: g.pickups.length,
  };
});
const ready = async (url) => {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
  await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 60000 });
  await page.waitForTimeout(400);
};
const audioReady = () => page.waitForFunction(() => window.__game.audio.started, null, { timeout: 10000 }).catch(() => {});

try {
  await ready(BASE);
  ok('carga del menú sin errores de bucle', await page.evaluate(() => !window.__loopError));
  ok('menú visible al inicio', await page.isVisible('#menu'));
  ok('HUD oculto en menú', !(await page.isVisible('#hud')));
  ok('menú ofrece campaña e infinito (4 modos)', (await page.isVisible('#btn-coop')) && (await page.isVisible('#btn-solo')) && (await page.isVisible('#btn-endless')) && (await page.isVisible('#btn-endless-solo')));
  ok('récord de infinito visible en el menú', /^RÉCORD:/.test(await page.textContent('#endless-record')), await page.textContent('#endless-record'));
  ok('mapa ampliado: arena de radio 34', (await info()).arenaR >= 34, 'arenaR=' + (await info()).arenaR);

  // ---------- COOP START ----------
  await page.click('#btn-coop');
  await page.waitForTimeout(400);
  await audioReady();
  let s = await info();
  ok('coop inicia en ronda 1', s.state === 'playing' && s.round === 0 && s.pc === 2 && s.players.length === 2, JSON.stringify({ st: s.state, pc: s.pc }));
  ok('audio Tone.js inicializado tras clic', s.audioStarted && s.audio);
  const audioInfo = await page.evaluate(() => {
    const a = window.__game.audio;
    return { state: a.ctx ? a.ctx.state : 'none', hasReverb: !!(a.reverb && a.T && a.T.Reverb), hasEQ: !!a.eq, hasLimiter: !!a.limiter, hasBells: !!a.bells, hasArp: !!a.arp, step: a.step };
  });
  const stepA = audioInfo.step;
  await page.waitForTimeout(700);
  const stepB = await page.evaluate(() => window.__game.audio.step);
  ok('motor de audio en marcha (transporte Tone avanza)', audioInfo.state === 'running' && audioInfo.hasReverb && audioInfo.hasEQ && audioInfo.hasLimiter && stepB > stepA, JSON.stringify({ ...audioInfo, stepB }));
  ok('armas iniciales puños', s.players.every(p => p.w === 'fists'));

  // real keyboard movement
  await sim(2.4); // skip intro
  const before = (await info()).players[0].x;
  await page.keyboard.down('KeyD'); await page.waitForTimeout(800); await page.keyboard.up('KeyD');
  const after = (await info()).players[0].x;
  ok('Mara se mueve con D', after > before + 0.2, `${before} -> ${after}`);
  const beforeP2 = (await info()).players[1].z;
  await page.keyboard.down('ArrowUp'); await page.waitForTimeout(800); await page.keyboard.up('ArrowUp');
  const afterP2 = (await info()).players[1].z;
  ok('Iker se mueve con flechas', afterP2 < beforeP2 - 0.2, `${beforeP2} -> ${afterP2}`);

  // real keyboard attack
  await page.evaluate(() => { const g = window.__game; g.enemies.forEach(e => e.remove()); g.enemies = []; g.queue = []; g.spawnTimer = 999;
    const p = g.players[0]; p.x = 0; p.z = 0; p.yaw = Math.PI; const e = g.debugSpawn('brawler', 0, -1.6, 0); e.spawnT = 0; e.state = 'chase'; window.__e = e; });
  await sim(0.05);
  for (let i = 0; i < 3; i++) { await page.keyboard.press('KeyF'); await page.waitForTimeout(200); }
  await sim(1.2);
  s = await info();
  ok('ataque con F daña al enemigo', s.dmg > 0, 'daño=' + s.dmg);

  // expanded spawn radius
  const spawnInfo = await page.evaluate(() => { const g = window.__game; let maxR = 0; for (let i = 0; i < 40; i++) { const p = g.findSpawnPos(); maxR = Math.max(maxR, Math.hypot(p.x, p.z)); } return { maxR: +maxR.toFixed(2), limit: g.arenaR - 3.2 }; });
  ok('los enemigos aparecen dentro de la plaza ampliada', spawnInfo.maxR <= spawnInfo.limit + 0.01 && spawnInfo.maxR > 22, JSON.stringify(spawnInfo));

  // ---------- ROUND 1 CLEAR ----------
  await page.evaluate(() => { const g = window.__game; g.debugKillAll(); });
  await sim(2.2);
  s = await info();
  ok('ronda 1 pasa a estado clear', s.state === 'clear', 'state=' + s.state);
  ok('vida restaurada al limpiar', s.players.every(p => p.hp === p.max));
  await sim(3.5);
  s = await info();
  ok('ronda 2 comienza con espada de madera', s.round === 1 && s.state === 'playing' && s.players.every(p => p.w === 'wood'), JSON.stringify({ r: s.round, st: s.state, w: s.players.map(p => p.w) }));

  // ---------- ROUNDS 2..5 ----------
  const expectW = ['wood', 'axe', 'spear', 'hammer'];
  for (let r = 1; r <= 4; r++) {
    await sim(3.0);
    s = await info();
    ok(`ronda ${r + 1} tiene enemigos vivos`, s.enemies.some(e => !e.removed && e.st !== 'dead'), 'n=' + s.enemies.length);
    await page.evaluate(() => window.__game.debugKillAll());
    await sim(2.2);
    s = await info();
    ok(`ronda ${r + 1} se limpia`, s.state === 'clear', 'state=' + s.state);
    await sim(3.5);
    s = await info();
    if (r < 4) ok(`ronda ${r + 2} comienza con ${expectW[r]}`, s.round === r + 1 && s.players.every(p => p.w === expectW[r]), JSON.stringify({ r: s.round, w: s.players.map(p => p.w) }));
    else ok('ronda 6 (jefe) comienza con filo de brasas', s.round === 5 && s.players.every(p => p.w === 'ember'), JSON.stringify({ r: s.round, w: s.players.map(p => p.w) }));
  }

  // ---------- BOSS ----------
  await sim(0.9);
  s = await info();
  ok('jefe aparece en ronda 6', !!s.boss && s.boss.hp === s.boss.max, JSON.stringify(s.boss));
  ok('barra de jefe visible', await page.isVisible('#bossbar'));
  await page.evaluate(() => { const g = window.__game; g.players.forEach(p => { p.invuln = 9999; });
    g.bossRef.takeDamage(g.bossRef.maxHp * 0.4, g.players[0], { x: 0, z: 1 }, 1); });
  s = await info();
  ok('jefe recibe daño', s.boss && s.boss.hp < s.boss.max, `${s.boss.hp}/${s.boss.max}`);
  await sim(3.0);
  s = await info();
  const addsNow = () => s.enemies.filter(e => e.type !== 'boss' && !e.removed && e.st !== 'dead').length + s.queue;
  let waitK = 0;
  for (; waitK < 16 && addsNow() < 2; waitK++) { await sim(0.5); s = await info(); }
  ok('jefe invoca esbirros al 66%', addsNow() >= 2, 'adds=' + s.enemies.filter(e => e.type !== 'boss').length + ' q=' + s.queue + ' espera=' + (3 + waitK * 0.5) + 's');
  // real boss attack visuals & hp
  const bossTest = await page.evaluate(() => { const g = window.__game; const b = g.bossRef; const beforeHp = b.hp; b.takeDamage(50, g.players[0], { x: 0, z: 1 }, 1); return { beforeHp, afterHp: b.hp }; });
  ok('daño directo al jefe aplicado', bossTest.afterHp === bossTest.beforeHp - 50);
  await page.evaluate(() => { const g = window.__game; g.bossRef.takeDamage(99999, g.players[0], { x: 0, z: 1 }, 1); });
  await sim(0.6);
  s = await info();
  ok('al morir el jefe cae el resto', s.boss === null && s.enemies.every(e => e.removed || e.st === 'dead'), JSON.stringify({ boss: s.boss, e: s.enemies.length }));
  ok('ronda del jefe entra en clear', s.state === 'clear', s.state);
  await sim(1.5);
  s = await info();
  ok('clear del jefe se mantiene antes de 3,35 s', s.state === 'clear', s.state);
  await sim(2.6);
  s = await info();
  ok('se alcanza la victoria', s.state === 'victory', s.state);
  ok('pantalla de victoria visible', await page.isVisible('#victory'));
  ok('estadísticas de victoria con bajas', (await page.textContent('#vic-stats')).includes('Bajas'));
  await page.waitForTimeout(500);

  // ---------- VICTORY -> MENU -> SOLO ----------
  await page.click('#btn-victory-menu');
  await page.waitForTimeout(300);
  s = await info();
  ok('volver al menú desde victoria', s.state === 'menu' && (await page.isVisible('#menu')));
  ok('campaña no altera el récord de infinito', s.best === 0 && s.stored === null, `best=${s.best} stored=${s.stored}`);
  await page.click('#btn-solo');
  await page.waitForTimeout(300);
  s = await info();
  ok('modo solo: 1 jugador con 140 de vida', s.pc === 1 && s.players.length === 1 && s.players[0].max === 140, JSON.stringify(s.players[0]));

  // pause with Escape
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  ok('Esc pausa la partida', (await info()).state === 'paused' && await page.isVisible('#pause'));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  ok('Esc reanuda la partida', (await info()).state === 'playing' && !(await page.isVisible('#pause')));

  // solo game over
  await page.evaluate(() => { const g = window.__game; const p = g.players[0]; p.invuln = 0; p.state = 'idle'; p.takeDamage(9999, null, { x: 0, z: 1 }); });
  await sim(0.3);
  s = await info();
  ok('jugador solo cae', s.players[0].dead === true, JSON.stringify(s.players[0]));
  await sim(2.2);
  s = await info();
  ok('derrota en solitario muestra game over', s.state === 'gameover' && await page.isVisible('#gameover'), s.state);
  await page.click('#btn-retry');
  await page.waitForTimeout(300);
  s = await info();
  ok('reintentar reinicia ronda 1 en solo', s.state === 'playing' && s.round === 0 && s.players[0].dead === false);

  // ---------- COOP REVIVE + PICKUP ----------
  await page.evaluate(() => { const g = window.__game; g.backToMenu(); });
  await page.waitForTimeout(200);
  await page.click('#btn-coop');
  await page.waitForTimeout(300);
  await sim(2.2);
  await page.evaluate(() => { const g = window.__game; const [a, b] = g.players; b.invuln = 99999; a.invuln = 0; a.state = 'idle'; a.takeDamage(9999, null, { x: 0, z: 1 }); });
  await page.waitForFunction(() => { const el = document.querySelector('#hud-p1 .down-text'); return el && /EN EL SUELO/.test(el.textContent); }, null, { timeout: 5000 }).catch(() => {});
  const downTxt = await page.evaluate(() => document.querySelector('#hud-p1 .down-text')?.textContent || '');
  const downStat = await info();
  ok('Mara cae en coop', downStat.players[0].dead === true);
  ok('HUD muestra cuenta atrás de reanimación', /EN EL SUELO · SE LEVANTA EN \d/.test(downTxt), downTxt);
  await sim(5.5);
  ok('sigue caída antes de 6,8 s', (await info()).players[0].dead === true);
  await sim(2.0);
  s = await info();
  ok('Mara revive automáticamente en coop', s.players[0].dead === false && s.players[0].hp > 40, JSON.stringify(s.players[0]));
  const healed = await page.evaluate(() => { const g = window.__game; const p = g.players[1]; p.hp = 50; p.invuln = 0; g.spawnPickup(p.x, p.z); g.frame(0.05); return p.hp; });
  ok('frasco cura al recogerlo', healed > 50, 'hp=' + healed);

  // ---------- ENDLESS MODE (2P) ----------
  await page.evaluate(() => { window.__game.backToMenu(); });
  await page.waitForTimeout(200);
  await page.click('#btn-endless');
  await page.waitForTimeout(350);
  s = await info();
  ok('modo infinito 2P inicia en ronda 1', s.state === 'playing' && s.mode === 'infinito' && s.endless && s.pc === 2, JSON.stringify({ mode: s.mode, pc: s.pc }));
  ok('HUD y cuerpo en modo infinito', s.roundLabel === 'RONDA 1 · INFINITA' && s.bodyEndless && s.kicker === 'RONDA 1 · INFINITA', JSON.stringify({ label: s.roundLabel, kicker: s.kicker }));
  ok('récord inicial de infinito = ronda 1', s.best === 1 && s.stored === '1', `best=${s.best} stored=${s.stored}`);

  // jump to round 7 (first generated round)
  await page.evaluate(() => { window.__game.debugEndless(6, 'infinito'); });
  await sim(0.1);
  s = await info();
  ok('ronda 7 generada en infinito', s.round === 6 && s.state === 'playing' && s.cfg.generated && s.cfg.tier === 1 && /^Asedio I:/.test(s.cfg.title), JSON.stringify(s.cfg));
  ok('ronda 7 conserva el filo de brasas', s.players.every(p => p.w === 'ember'));
  ok('ronda 7 mantiene banner y HUD infinitos', s.roundLabel === 'RONDA 7 · INFINITA' && s.kicker === 'RONDA 7 · INFINITA', JSON.stringify({ l: s.roundLabel, k: s.kicker }));
  ok('récord guardado en localStorage al llegar a ronda 7', s.best === 7 && s.stored === '7', `best=${s.best} stored=${s.stored}`);
  await sim(3.2);
  s = await info();
  ok('ronda 7 spawnea vecinos (sin jefe)', s.enemies.length > 0 && s.enemies.every(e => e.type !== 'boss'), 'n=' + s.enemies.length);
  // clear round 7 -> round 8
  await page.evaluate(() => window.__game.debugKillAll());
  await sim(2.2);
  s = await info();
  ok('ronda 7 se limpia sin victoria', s.state === 'clear', 'state=' + s.state);
  ok('clear en infinito no anuncia arma nueva', /Ronda 8/.test(s.bannerDesc) && !/Nueva arma/.test(s.bannerDesc), s.bannerDesc);
  await sim(3.6);
  s = await info();
  ok('ronda 8 generada tras clear (el infinito continúa)', s.round === 7 && s.state === 'playing' && s.cfg.tier === 2 && /^Asedio II:/.test(s.cfg.title) && s.best === 8, JSON.stringify({ r: s.round, t: s.cfg.tier, best: s.best }));

  // boss round inside endless: round 10 (index 9, tier 4)
  await page.evaluate(() => { window.__game.startRound(9); });
  await sim(1.0);
  s = await info();
  ok('ronda 10 de infinito es asedio del jefe', s.round === 9 && s.cfg.boss && s.cfg.tier === 4 && /^Asedio IV: Vuelve el alcalde/.test(s.cfg.title), s.cfg.title);
  ok('jefe aparece en ronda 10 con esbirros en cola', !!s.boss && s.queue > 0, JSON.stringify({ boss: !!s.boss, queue: s.queue }));
  ok('ronda 10 mantiene HUD infinito', s.roundLabel === 'RONDA 10 · INFINITA', s.roundLabel);
  await sim(4.0);
  s = await info();
  ok('el jefe de infinito viene acompañado', s.enemies.some(e => e.type !== 'boss' && !e.removed) || s.queue > 0, JSON.stringify({ enemies: s.enemies.length, queue: s.queue }));
  const bossScale = await page.evaluate(() => { const b = window.__game.bossRef; b.takeDamage(b.maxHp * 0.5, window.__game.players[0], { x: 0, z: 1 }, 1); return { hp: b.hp, max: b.maxHp }; });
  ok('jefe de infinito recibe daño', bossScale.hp < bossScale.max, `${bossScale.hp}/${bossScale.max}`);
  await page.evaluate(() => { const g = window.__game; g.players.forEach(p => { p.invuln = 9999; }); g.bossRef.takeDamage(999999, g.players[0], { x: 0, z: 1 }, 1); });
  await sim(0.7);
  s = await info();
  ok('derrotar al jefe de infinito limpia la ronda', s.boss === null && s.state === 'clear', JSON.stringify({ boss: s.boss, state: s.state }));
  await sim(3.6);
  s = await info();
  ok('tras el jefe de infinito sigue la ronda 11', s.round === 10 && s.state === 'playing' && !s.cfg.boss && s.cfg.tier === 5 && /^Asedio V:/.test(s.cfg.title), JSON.stringify({ r: s.round, title: s.cfg && s.cfg.title }));

  // game over in endless -> stats + record persistence
  await page.evaluate(() => { const g = window.__game; g.players.forEach(p => { p.invuln = 0; p.state = 'idle'; p.takeDamage(9999, null, { x: 0, z: 1 }); }); });
  await sim(0.3);
  await sim(2.2);
  s = await info();
  ok('derrota en infinito muestra game over', s.state === 'gameover' && await page.isVisible('#gameover'), s.state);
  const goStats = await page.textContent('#go-stats');
  const goFlat = goStats.replace(/\s+/g, '');
  ok('game over infinito muestra ronda alcanzada y récord', /Rondaalcanzada11/.test(goFlat) && /Mejorrécord11/.test(goFlat) && /Puntuación/.test(goStats), goStats.replace(/\s+/g, ' ').slice(0, 160));
  await page.click('#btn-retry');
  await page.waitForTimeout(300);
  s = await info();
  ok('reintentar en infinito reinicia en ronda 1', s.state === 'playing' && s.round === 0 && s.endless && s.mode === 'infinito' && s.bodyEndless);
  await page.evaluate(() => { window.__game.backToMenu(); });
  await page.waitForTimeout(250);
  s = await info();
  ok('menú muestra el récord de infinito actualizado', s.record === 'RÉCORD: RONDA 11' && s.stored === '11' && !s.bodyEndless, `record="${s.record}" stored=${s.stored}`);

  // endless solo + far-round generator checks
  await page.click('#btn-endless-solo');
  await page.waitForTimeout(300);
  s = await info();
  ok('infinito en solitario: 1 jugador', s.mode === 'infinito-solo' && s.pc === 1 && s.players.length === 1 && s.endless && s.roundLabel === 'RONDA 1 · INFINITA');
  const far = await page.evaluate(() => { const g = window.__game; g.startRound(29); const c = g.roundCfg; return { r: g.roundIndex + 1, title: c.title, boss: c.boss, tier: c.endlessTier, counts: Object.fromEntries(c.enemies), mods: c.enemyMods, maxAlive: c.maxAlive, interval: c.spawnInterval, weapon: c.weapon, queue: g.queue.reduce((a, q) => a + q.count, 0) }; });
  ok('ronda 30 generada: jefe cíclico y contadores con tope', far.r === 30 && far.boss && far.tier === 24 && far.title === 'Asedio XXIV: Bartolo no descansa' && far.counts.brawler === 22 && far.counts.thrower === 8 && far.counts.brute === 8, JSON.stringify({ title: far.title, counts: far.counts }));
  ok('ronda 30: mods de vida/daño y solo reduce la cola', Math.abs(far.mods.hpMul - 1.475) < 1e-6 && Math.abs(far.mods.dmgMul - 1.19) < 1e-6 && far.maxAlive === 10 && far.weapon === 'ember' && far.queue < 38 && far.queue > 15, JSON.stringify({ mods: far.mods, maxAlive: far.maxAlive, queue: far.queue, interval: far.interval }));
  const dmgGrowth = await page.evaluate(() => {
    const g = window.__game;
    g.startRound(12); const e13 = g.debugSpawn('brawler', 0, -5, 0);
    g.startRound(20); const e21 = g.debugSpawn('brawler', 0, -5, 0);
    return { r13: e13.dmg, r21: e21.dmg, hp13: e13.maxHp, hp21: e21.maxHp };
  });
  ok('el daño enemigo se estanca tras la ronda 13 (vida sigue subiendo)', dmgGrowth.r21 <= dmgGrowth.r13 + 0.5 && dmgGrowth.hp21 > dmgGrowth.hp13 * 1.2, JSON.stringify(dmgGrowth));
  await page.evaluate(() => { window.__game.backToMenu(); });
  await page.waitForTimeout(200);

  // quality toggle & mute buttons
  const q0 = await page.textContent('#quality-label');
  await page.click('#btn-quality'); await page.waitForTimeout(150);
  const q1 = await page.textContent('#quality-label');
  ok('botón de calidad alterna', q0 !== q1, `${q0} -> ${q1}`);
  await page.click('#btn-quality'); await page.waitForTimeout(150);
  const m0 = await page.evaluate(() => window.__game.audio.muted);
  await page.click('#btn-mute'); await page.waitForTimeout(250);
  const m1 = await page.evaluate(() => ({ muted: window.__game.audio.muted, gain: window.__game.audio.master ? +window.__game.audio.master.gain.value.toFixed(3) : null }));
  await page.click('#btn-mute'); await page.waitForTimeout(300);
  const m2 = await page.evaluate(() => ({ muted: window.__game.audio.muted, gain: window.__game.audio.master ? +window.__game.audio.master.gain.value.toFixed(3) : null }));
  ok('botón de sonido silencia y restaura (ganancia master)', m0 !== m1.muted && m1.gain !== null && m1.gain < 0.1 && !m2.muted && m2.gain > 0.5, JSON.stringify({ m0, m1, m2 }));

  // debug views load without error
  for (const v of ['mapa', 'personajes', 'armas']) {
    await ready(`${BASE}?vista=${v}`);
    ok(`vista depuración "${v}" carga`, await page.evaluate(() => document.body.classList.contains('debug') && !window.__loopError && !document.getElementById('loading')));
  }
  const runtimeErrors = errors.filter(e => !/favicon|PCFSoft/.test(e));
  ok('sin errores de consola', runtimeErrors.length === 0, runtimeErrors.slice(0, 4).join(' | '));
} catch (e) {
  console.error('EXCEPCIÓN EN TEST:', e);
  results.push({ name: 'excepción', pass: false });
} finally {
  const failed = results.filter(r => !r.pass);
  console.log(`\nRESUMEN: ${results.length - failed.length}/${results.length} pruebas superadas`);
  if (failed.length) console.log('FALLOS:', failed.map(f => f.name).join(', '));
  if (errors.length) console.log('CONSOLA:', errors.slice(0, 10).join('\n'));
  await browser.close();
  process.exit(failed.length ? 1 : 0);
}
