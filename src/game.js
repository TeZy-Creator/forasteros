import * as THREE from 'three';
import { Player, Enemy, EnemyProjectile } from './entities/fighter.js';
import { HERO_MARA, HERO_IKER, makeEnemyArchetype } from './entities/presets.js';
import { createRig, updateRigPose, updateRigEffects } from './entities/rig.js';
import { WEAPON_NAMES } from './entities/weapons.js';
import { Ui } from './ui.js';
import { qualityLabel, QUALITY_NAMES } from './core/render.js';

export const ROUNDS = [
  { title: 'El recibimiento', weapon: 'fists', desc: 'Los vecinos te reciben a golpes. Responde con los puños.', enemies: [['brawler', 9]] },
  { title: 'Leña y rencor', weapon: 'wood', desc: 'Espada de madera: más alcance y combos más contundentes.', enemies: [['brawler', 9], ['thrower', 4]] },
  { title: 'El turno de las hachas', weapon: 'axe', desc: 'Hacha del leñador: cada tajo parte escudos y rodillas.', enemies: [['brawler', 9], ['thrower', 4], ['brute', 3]] },
  { title: 'La turba', weapon: 'spear', desc: 'Lanza del pozo: larga, precisa, letal en línea recta.', enemies: [['brawler', 11], ['thrower', 5], ['brute', 4]] },
  { title: 'Fuego de fragua', weapon: 'hammer', desc: 'Martillo de guerra: ondas de choque que barren la plaza.', enemies: [['brawler', 9], ['thrower', 5], ['brute', 6]] },
  { title: 'El precio del pueblo', weapon: 'ember', desc: 'Filo de brasas contra el Alcalde Bartolo. Que arda todo.', enemies: [], boss: true },
];

export const MODES = {
  coop: { label: '2 JUGADORES', players: 2, endless: false },
  solo: { label: '1 JUGADOR', players: 1, endless: false },
  infinito: { label: 'INFINITO · 2 JUGADORES', players: 2, endless: true },
  'infinito-solo': { label: 'INFINITO · 1 JUGADOR', players: 1, endless: true },
};
export const ENDLESS_BEST_KEY = 'forasteros.endless.best';

function roman(n) {
  if (n > 3999) return String(n);
  const map = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let out = '';
  for (const [v, s] of map) while (n >= v) { out += s; n -= v; }
  return out;
}

const ENDLESS_TITLES = [
  'La plaza no duerme', 'Llegan del bosque', 'Sin tregua', 'El pozo reclama', 'Nadie descansa',
  'Lluvia de botellas', 'La turba crece', 'Noche cerrada', 'Hierro y barro', 'El pueblo entero',
];

// Procedural rounds that follow the six-round campaign in infinite mode.
// Round indices 0..5 reuse the campaign table; 6+ are generated here.
export function makeEndlessRound(i) {
  const tier = Math.max(1, i - ROUNDS.length + 1);
  const boss = tier % 4 === 0;
  const bossCycle = Math.max(1, Math.floor(tier / 4));
  const brawlers = Math.min(22, 8 + Math.round(tier * 1.5));
  const throwers = Math.min(8, 2 + Math.floor(tier * 0.65));
  const brutes = Math.min(8, 1 + Math.floor(tier * 0.55));
  const base = ENDLESS_TITLES[(tier - 1) % ENDLESS_TITLES.length];
  const title = boss
    ? `Asedio ${roman(tier)}: ${bossCycle % 2 === 1 ? 'Vuelve el alcalde' : 'Bartolo no descansa'}`
    : `Asedio ${roman(tier)}: ${base}`;
  const extra = Math.max(0, tier - 5);
  return {
    title, generated: true, endlessTier: tier, weapon: 'ember',
    desc: boss
      ? 'El alcalde Bartolo regresa hecho una furia. La turba no da tregua.'
      : `Ronda sin final: ${brawlers + throwers + brutes} vecinos y el pueblo entero en tu contra.`,
    enemies: [['brawler', brawlers], ['thrower', throwers], ['brute', brutes]],
    boss, adds: boss,
    enemyMods: { hpMul: 1 + extra * 0.025, dmgMul: 1 + extra * 0.01 },
    maxAlive: Math.min(10, 8 + Math.floor(tier / 4)),
    spawnInterval: Math.max(0.26, 0.4 - tier * 0.004),
  };
}

const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Comma', 'Period', 'Numpad1', 'Numpad2', 'Space']);
const _v = new THREE.Vector3();

function emptyStats() {
  return { time: 0, kills: 0, damage: 0, bestCombo: 0, downs: 0, damageTaken: 0 };
}
function fmtTime(s) {
  s = Math.max(0, Math.floor(s));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export class Game {
  constructor(sys) {
    Object.assign(this, sys);
    this.state = 'menu';
    this.prevState = 'playing';
    this.mode = 'coop'; this.endless = false; this.playerCount = 2;
    this.bestEndless = 0; this.loadBestEndless();
    this.players = []; this.enemies = []; this.projectiles = []; this.pickups = [];
    this.queue = []; this.colliders = this.village.colliders; this.arenaR = this.village.arenaR;
    this.rounds = ROUNDS; this.roundIndex = 0; this.roundCfg = null;
    this.stats = emptyStats(); this.bossRef = null; this.bossGhost = 1;
    this.roundT = 0; this.introT = 0; this.clearT = 0; this.spawnTimer = 0; this.spawnInterval = 0.42;
    this.bossSpawned = false; this.allDown = false; this.gameOverT = 0;
    this.time = 0; this.worldT = 0; this.hitstop = 0; this.shakeAmp = 0; this.damageV = 0; this.victoryV = 0;
    this.godMode = false;
    this.keys = new Set(); this.pressed = new Set();
    this.padInput = [{ mx: 0, mz: 0, atk: false, dash: false, atkEdge: false, dashEdge: false }, { mx: 0, mz: 0, atk: false, dash: false, atkEdge: false, dashEdge: false }];
    this.padPrev = [{ atk: false, dash: false, start: false }, { atk: false, dash: false, start: false }];
    this.cam = { pos: new THREE.Vector3(3.2, 17.6, 67.5), look: new THREE.Vector3(-4.6, 7.2, -24) };
    this.camSnap = false;
    this.debugView = null; this.debugT = 0; this.debugGroup = null; this.debugRigs = [];
    this.qualityMode = sys.qualityMode || 'auto';
    this.tier = sys.tier || 'balanced';
    this.touch = { stickId: null, mx: 0, mz: 0, atk: false, dash: false };
    this.touchAtkEdge = false; this.touchDashEdge = false;
    this.aoItems = [];
    this.pickupMats = {
      body: new THREE.MeshStandardMaterial({ color: 0x0c3a24, emissive: 0x5cff9c, emissiveIntensity: 2.3, roughness: 0.25, metalness: 0.1 }),
      neck: new THREE.MeshStandardMaterial({ color: 0x143a2a, emissive: 0x2a7a4a, emissiveIntensity: 0.9, roughness: 0.4 }),
      cork: new THREE.MeshStandardMaterial({ color: 0x8a6a42, roughness: 0.9 }),
      ring: new THREE.MeshBasicMaterial({ color: 0x62ff9e, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
      glowKey: 'pk',
    };
    this.ui = new Ui(this);
    this.bindInput();
    this.applyQuality();
  }

  // ================= INPUT =================
  bindInput() {
    window.addEventListener('keydown', (e) => {
      if (e.repeat) { if (GAME_KEYS.has(e.code) && (this.state === 'playing' || this.state === 'clear')) e.preventDefault(); return; }
      this.keys.add(e.code); this.pressed.add(e.code);
      if (e.code === 'Escape') {
        if (this.state === 'playing' || this.state === 'clear' || this.state === 'paused') { this.togglePause(); e.preventDefault(); }
      }
      if (e.code === 'KeyM') { this.audio.init(); this.toggleMute(); }
      if (GAME_KEYS.has(e.code) && (this.state === 'playing' || this.state === 'clear')) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); if (this.state === 'playing' || this.state === 'clear') this.togglePause(true); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && (this.state === 'playing' || this.state === 'clear')) this.togglePause(true); });
    this.bindTouch();
  }

  // Minimal touchscreen controls for phones/tablets: virtual stick + attack/dash + pause.
  bindTouch() {
    const stick = document.getElementById('touch-stick');
    const knob = stick && stick.querySelector('i');
    const atk = document.getElementById('touch-atk');
    const dash = document.getElementById('touch-dash');
    const pause = document.getElementById('touch-pause');
    if (!stick || !atk || !dash) return;
    const t = this.touch;
    const RADIUS = 44;
    const setStick = (e) => {
      const r = stick.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      let dx = e.clientX - cx, dy = e.clientY - cy;
      const len = Math.hypot(dx, dy);
      if (len > RADIUS) { dx *= RADIUS / len; dy *= RADIUS / len; }
      t.mx = dx / RADIUS; t.mz = dy / RADIUS;
      if (knob) knob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    };
    stick.addEventListener('pointerdown', (e) => {
      e.preventDefault(); t.stickId = e.pointerId;
      try { stick.setPointerCapture(e.pointerId); } catch { /* noop */ }
      setStick(e);
    });
    stick.addEventListener('pointermove', (e) => { if (t.stickId === e.pointerId) setStick(e); });
    const endStick = (e) => {
      if (t.stickId !== e.pointerId) return;
      t.stickId = null; t.mx = 0; t.mz = 0;
      if (knob) knob.style.transform = 'translate(0px, 0px)';
    };
    stick.addEventListener('pointerup', endStick);
    stick.addEventListener('pointercancel', endStick);
    atk.addEventListener('pointerdown', (e) => { e.preventDefault(); this.audio.init(); t.atk = true; this.touchAtkEdge = true; });
    const endAtk = () => { t.atk = false; };
    atk.addEventListener('pointerup', endAtk); atk.addEventListener('pointercancel', endAtk); atk.addEventListener('pointerleave', endAtk);
    dash.addEventListener('pointerdown', (e) => { e.preventDefault(); this.audio.init(); t.dash = true; this.touchDashEdge = true; });
    const endDash = () => { t.dash = false; };
    dash.addEventListener('pointerup', endDash); dash.addEventListener('pointercancel', endDash); dash.addEventListener('pointerleave', endDash);
    if (pause) pause.addEventListener('pointerdown', (e) => { e.preventDefault(); this.togglePause(); });
  }

  pollGamepads() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (let slot = 0; slot < 2; slot++) {
      const pi = slot === 0 ? 0 : 1;
      const gp = pads && pads[pi];
      const st = this.padInput[slot]; const prev = this.padPrev[slot];
      if (!gp) { st.mx = 0; st.mz = 0; st.atk = false; st.dash = false; st.atkEdge = false; st.dashEdge = false; prev.atk = false; prev.dash = false; prev.start = false; continue; }
      const dz = (v) => Math.abs(v) > 0.26 ? Math.sign(v) * Math.min(1, (Math.abs(v) - 0.26) / 0.55) : 0;
      st.mx = dz(gp.axes[0] || 0); st.mz = dz(gp.axes[1] || 0);
      st.atk = !!(gp.buttons[2] && gp.buttons[2].pressed);
      st.dash = !!(gp.buttons[0] && gp.buttons[0].pressed);
      const start = !!(gp.buttons[9] && gp.buttons[9].pressed);
      st.atkEdge = st.atk && !prev.atk; st.dashEdge = st.dash && !prev.dash;
      if (start && !prev.start) this.togglePause();
      prev.atk = st.atk; prev.dash = st.dash; prev.start = start;
    }
  }

  toggleMute() {
    this.audio.setMuted(!this.audio.muted);
    this.ui.setMuteLabel(this.audio.muted);
  }

  toggleQuality() {
    // Cycle: automatic (measured) -> ULTRA -> ALTOS -> BALANCEADO -> RENDIMIENTO -> automatic
    const order = ['auto', 'ultra', 'high', 'balanced', 'low'];
    const i = order.indexOf(this.qualityMode);
    this.qualityMode = order[(i + 1) % order.length];
    this.applyQuality();
    if (this.state !== 'menu') this.ui.toast(`Gráficos: ${QUALITY_NAMES[this.tier] || this.tier}`, '');
  }
  applyQuality() {
    if (this.setQualityMode) {
      const res = this.setQualityMode(this.qualityMode);
      this.qualityMode = res.mode; this.tier = res.tier;
      this.ui.setQualityLabel(res.label);
    }
    this.resize();
  }
  // Called by the adaptive governor when it changes tier in automatic mode.
  onAutoTier(ev) {
    this.tier = ev.to;
    this.ui.setQualityLabel(qualityLabel('auto', ev.to));
    if (ev.to !== ev.from && (this.state === 'playing' || this.state === 'clear')) {
      this.ui.toast(`Gráficos ajustados: ${QUALITY_NAMES[ev.to] || ev.to}`, '');
    }
  }

  // ================= MODES / RECORDS =================
  loadBestEndless() {
    try {
      const raw = window.localStorage ? window.localStorage.getItem(ENDLESS_BEST_KEY) : null;
      const v = raw ? parseInt(raw, 10) : 0;
      this.bestEndless = Number.isFinite(v) && v > 0 ? v : 0;
    } catch { this.bestEndless = 0; }
  }
  saveBestEndless() {
    try { if (window.localStorage) window.localStorage.setItem(ENDLESS_BEST_KEY, String(this.bestEndless)); } catch { /* storage unavailable */ }
  }
  getRound(i) {
    if (i < 0 || !Number.isFinite(i)) return null;
    if (i < ROUNDS.length) return ROUNDS[i];
    return this.endless ? makeEndlessRound(i) : null;
  }

  // ================= FLOW =================
  startGame(mode = 'coop') {
    if (!MODES[mode]) mode = 'coop';
    this.mode = mode;
    const info = MODES[mode];
    this.endless = !!info.endless;
    this.playerCount = info.players;
    this.audio.init();
    this.ui.showMenu(false); this.ui.showVictory(false); this.ui.showGameOver(false); this.ui.showPause(false); this.ui.showHud(true);
    this.ui.clearLabels(); this.ui.hideBanner();
    document.body.classList.remove('in-menu'); document.body.classList.add('in-game');
    document.body.classList.toggle('endless', this.endless);
    this.debugView = null;
    this.destroyPlayers(); this.cleanupRound();
    this.stats = emptyStats();
    const p1 = new Player(this, 0, HERO_MARA, 0xffc06a); p1.active = true; this.players.push(p1);
    if (this.playerCount === 2) { const p2 = new Player(this, 1, HERO_IKER, 0x53e0d6); p2.active = true; this.players.push(p2); }
    if (this.applyObjectMaterials) for (const p of this.players) this.applyObjectMaterials(p.rig.root);
    this.godMode = false; this.damageV = 0;
    this.audio.setIntensity(1);
    this.startRound(0);
  }

  destroyPlayers() {
    for (const p of this.players) {
      this.scene.remove(p.rig.root); p.rig.dispose();
      this.scene.remove(p.trail.mesh); if (p.trail.geo) p.trail.geo.dispose(); if (p.trail.mat) p.trail.mat.dispose();
    }
    this.players = [];
  }

  cleanupRound() {
    for (const e of this.enemies) if (!e.removed) e.remove();
    this.enemies = []; this.bossRef = null;
    for (const pr of this.projectiles) { this.scene.remove(pr.group); pr.group.traverse(o => { if (o.isMesh) { o.geometry.dispose(); if (o.material) o.material.dispose(); } }); pr.destroyed = true; }
    this.projectiles = [];
    for (const pk of this.pickups) this.scene.remove(pk.g);
    this.pickups = [];
    this.queue = [];
  }

  startRound(i) {
    this.cleanupRound();
    const cfg = this.getRound(i) || ROUNDS[ROUNDS.length - 1];
    if (!this.getRound(i)) i = this.endless ? ROUNDS.length : ROUNDS.length - 1;
    this.roundIndex = i; this.roundCfg = cfg;
    this.state = 'playing'; this.prevState = 'playing';
    this.introT = 2.4; this.roundT = 0; this.clearT = 0; this.allDown = false; this.gameOverT = 0;
    this.bossSpawned = false; this.bossRef = null; this.bossGhost = 1;
    this.hitstop = 0; this.shakeAmp = 0;
    const solo = this.playerCount === 1;
    for (const [type, count] of (cfg.enemies || [])) {
      if (type === 'boss') continue;
      const c = solo ? Math.max(1, Math.round(count * 0.7)) : count;
      if (c > 0) this.queue.push({ type, count: c });
    }
    this.spawnTimer = 1.2; this.spawnInterval = cfg.spawnInterval || 0.44;
    const spots = this.playerCount === 2 ? [[-1.35, 3.3], [1.35, 3.3]] : [[0, 3.1]];
    this.players.forEach((p, idx) => {
      p.resetAt(spots[idx][0], spots[idx][1], Math.PI);
      p.setWeapon(cfg.weapon);
      p.hp = p.maxHp; p.invuln = 1.8; p.active = true;
    });
    this.camSnap = true;
    this.audio.setIntensity(cfg.boss ? 2 : 1);
    this.audio.roundStart();
    this.ui.showGameOver(false); this.ui.showVictory(false); this.ui.showPause(false);
    const kicker = this.endless ? `RONDA ${i + 1} · INFINITA` : `RONDA ${i + 1} DE ${ROUNDS.length}`;
    this.ui.setBanner({ kicker, title: cfg.title, desc: cfg.desc }, 2.75);
    if (this.endless && i + 1 > this.bestEndless) {
      const prev = this.bestEndless;
      this.bestEndless = i + 1; this.saveBestEndless(); this.ui.updateRecords();
      if (prev > 0) this.ui.toast(`¡Nuevo récord! Ronda ${this.bestEndless}`, 'good');
    }
  }

  beginClear() {
    this.state = 'clear'; this.clearT = 0;
    this.audio.setIntensity(1); this.audio.upgrade();
    for (const p of this.players) {
      if (p.dead) p.revive(0.55);
      else { p.hp = p.maxHp; p.state = 'idle'; p.invuln = 3; }
      p.celebrating = true; p.attackBuffer = 0; p.queued = false; p.input.attack = false; p.input.dash = false;
      this.vfx.ring({ x: p.x, z: p.z }, p.color, 3.0, 0.6, 0.09, 0.8);
      this.vfx.sparks({ x: p.x, y: 1.2, z: p.z }, { count: 20, colors: [p.color, 0xffffff, 0xffd27a], speed: 4.5, up: 3.4, size: 0.12 });
    }
    const next = this.getRound(this.roundIndex + 1);
    if (next) {
      const freshWeapon = next.weapon !== this.roundCfg.weapon;
      const desc = freshWeapon ? `Nueva arma: ${WEAPON_NAMES[next.weapon]}` : `Ronda ${this.roundIndex + 2} · el pueblo no se rinde`;
      this.ui.setBanner({ kicker: 'RONDA SUPERADA', title: 'La plaza respira', desc, mode: 'clear' }, 3.3);
    } else {
      this.ui.setBanner({ kicker: 'RONDA SUPERADA', title: 'El alcalde ha caído', desc: 'Vado Negro queda en silencio…', mode: 'clear' }, 3.4);
    }
  }

  setVictory() {
    this.state = 'victory'; this.victoryT = 0;
    this.audio.setIntensity(0); this.audio.victory();
    this.ui.hideBanner();
    for (const p of this.players) { p.celebrating = true; p.invuln = 99; p.input.attack = false; }
    const s = this.stats;
    const rows = `
      <div class="srow"><span>Tiempo total</span><b>${fmtTime(s.time)}</b></div>
      <div class="srow"><span>Bajas</span><b>${s.kills}</b></div>
      <div class="srow"><span>Daño infligido</span><b>${s.damage}</b></div>
      <div class="srow"><span>Mejor racha</span><b>×${s.bestCombo}</b></div>
      <div class="srow"><span>Puntuación</span><b>${this.score()}</b></div>`;
    this.ui.showVictory(true, rows);
  }

  setGameOver() {
    this.state = 'gameover';
    this.audio.setIntensity(0); this.audio.gameOver();
    const s = this.stats;
    const rows = this.endless ? `
      <div class="srow"><span>Ronda alcanzada</span><b>${this.roundIndex + 1}</b></div>
      <div class="srow"><span>Mejor récord</span><b>${this.bestEndless}</b></div>
      <div class="srow"><span>Tiempo</span><b>${fmtTime(s.time)}</b></div>
      <div class="srow"><span>Bajas</span><b>${s.kills}</b></div>
      <div class="srow"><span>Daño infligido</span><b>${s.damage}</b></div>
      <div class="srow"><span>Puntuación</span><b>${this.score()}</b></div>` : `
      <div class="srow"><span>Ronda alcanzada</span><b>${this.roundIndex + 1} / ${ROUNDS.length}</b></div>
      <div class="srow"><span>Tiempo</span><b>${fmtTime(s.time)}</b></div>
      <div class="srow"><span>Bajas</span><b>${s.kills}</b></div>
      <div class="srow"><span>Daño infligido</span><b>${s.damage}</b></div>
      <div class="srow"><span>Puntuación</span><b>${this.score()}</b></div>`;
    this.ui.showGameOver(true, rows);
  }

  togglePause(force) {
    if (this.state === 'playing' || this.state === 'clear' || this.state === 'dying') {
      if (force === false) return;
      this.prevState = this.state; this.state = 'paused';
      this.ui.showPause(true);
      this.audio.setIntensity(0);
    } else if (this.state === 'paused') {
      if (force === true) return;
      this.state = this.prevState || 'playing';
      this.ui.showPause(false);
      this.audio.setIntensity(this.roundCfg && this.roundCfg.boss ? 2 : 1);
    }
  }

  restartRound() {
    if (this.state === 'paused') this.ui.showPause(false);
    this.startRound(this.roundIndex);
  }

  backToMenu() {
    this.cleanupRound(); this.destroyPlayers();
    this.state = 'menu'; this.prevState = 'playing'; this.hitstop = 0; this.shakeAmp = 0; this.damageV = 0;
    this.stats = emptyStats(); this.roundCfg = null;
    this.audio.setIntensity(0);
    this.ui.showHud(false); this.ui.showPause(false); this.ui.showVictory(false); this.ui.showGameOver(false); this.ui.hideBanner();
    this.ui.showMenu(true); this.ui.updateRecords();
    document.body.classList.remove('in-game', 'endless'); document.body.classList.add('in-menu');
    this.camSnap = false;
  }

  // ================= EVENTS FROM ENTITIES =================
  hitStop(sec) { this.hitstop = Math.max(this.hitstop, sec); }
  shake(amp) { this.shakeAmp = Math.min(1.25, Math.max(this.shakeAmp, amp)); }
  addDamage(pos, amount, crit, color, burn) { this.ui.addDamage(pos, amount, crit, color, burn); }
  score() { return this.players.reduce((s, p) => s + p.score, 0); }

  onPlayerHurt(p, dmg, dir) {
    this.audio.hurt();
    this.shake(Math.min(0.65, 0.24 + dmg * 0.012));
    this.damageV = Math.min(1, this.damageV + 0.4 + dmg * 0.012);
    this.stats.damageTaken += dmg;
  }

  onPlayerDown(p) {
    this.stats.downs++;
    this.shake(0.55);
    if (this.playerCount === 2) {
      const partner = this.players.find(o => o !== p);
      if (partner && !partner.dead) this.ui.toast(`${p.name} ha caído — ${partner.name} puede reanimarla en 7 s`, 'danger');
      else this.ui.toast(`${p.name} ha caído`, 'danger');
    } else this.ui.toast(`${p.name} ha caído`, 'danger');
  }

  onEnemyKilled(e, killer) {
    if (e._counted) return;
    e._counted = true;
    this.stats.kills++;
    if (e.isBoss) {
      this.bossRef = null;
      if (killer) killer.score += e.info.score;
      this.queue.length = 0;
      for (const o of [...this.enemies]) {
        // include enemies still rising from 'spawn' (takeDamage ignores them, die() does not)
        if (o !== e && !o.removed && o.state !== 'dead') o.die(killer || e);
      }
      for (let k = 0; k < 3; k++) this.spawnPickup(e.x + (k - 1) * 1.3, e.z + 0.5 + (k % 2) * 0.6);
      return;
    }
    if (killer && killer.kills !== undefined) { killer.kills++; killer.score += e.info.score; }
    if (Math.random() < 0.2) this.spawnPickup(e.x, e.z);
  }

  // ================= SPAWNING =================
  remainingCount() {
    let n = 0;
    for (const q of this.queue) n += q.count;
    for (const e of this.enemies) if (!e.removed && e.state !== 'dead') n++;
    if (this.roundCfg && this.roundCfg.boss && !this.bossSpawned) n++;
    return n;
  }

  addPendingEnemies(count, type = 'brawler') {
    const real = type === 'summon' ? 'brawler' : type;
    this.queue.push({ type: real, count });
    this.spawnTimer = Math.min(this.spawnTimer, 0.2);
  }

  findSpawnPos() {
    const outer = this.arenaR - 3.2;
    for (let tries = 0; tries < 32; tries++) {
      const a = Math.random() * Math.PI * 2, r = outer - 4.4 + Math.random() * 4.4;
      const x = Math.sin(a) * r, z = Math.cos(a) * r;
      let ok = true;
      for (const p of this.players) { if (!p.dead && Math.hypot(p.x - x, p.z - z) < 6.2) { ok = false; break; } }
      if (ok) for (const c of this.colliders) { if (Math.hypot(c.x - x, c.z - z) < c.r + 1.35) { ok = false; break; } }
      if (ok) return { x, z };
    }
    const a = Math.random() * Math.PI * 2, r = outer - 2.2;
    return { x: Math.sin(a) * r, z: Math.cos(a) * r };
  }

  createEnemy(type, x, z, yaw) {
    const mods = this.roundCfg && this.roundCfg.enemyMods;
    const e = new Enemy(this, type, this.roundIndex + 1, {
      x, z, yaw,
      hpMul: mods ? mods.hpMul : 1, dmgMul: mods ? mods.dmgMul : 1,
    });
    if (this.applyObjectMaterials) this.applyObjectMaterials(e.rig.root);
    this.enemies.push(e);
    if (e.isBoss) {
      this.bossRef = e; this.bossGhost = 1;
      this.audio.bossRoar(); this.shake(0.4);
      this.ui.toast('Alcalde Bartolo, Verdugo de Vado Negro', 'boss');
    } else {
      this.vfx.ring({ x, z }, 0xff5a2a, 1.9, 0.45, 0.07, 0.5);
    }
    return e;
  }

  spawnNext() {
    while (this.queue.length && this.queue[0].count <= 0) this.queue.shift();
    if (!this.queue.length) return null;
    const item = this.queue[0]; item.count--;
    const pos = this.findSpawnPos();
    const e = this.createEnemy(item.type, pos.x, pos.z, Math.atan2(-pos.x, -pos.z));
    if (item.count <= 0) this.queue.shift();
    return e;
  }

  // ================= PICKUPS =================
  spawnPickup(x, z) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.23, 12, 10), this.pickupMats.body); body.scale.set(1, 0.92, 1); body.position.y = 0.74; body.castShadow = true; g.add(body);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 0.22, 8), this.pickupMats.neck); neck.position.y = 0.99; g.add(neck);
    const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.1, 8), this.pickupMats.cork); cork.position.y = 1.14; g.add(cork);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.textures.glow, color: 0x62ff9e, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.set(1.7, 1.7, 1); glow.position.y = 0.8; g.add(glow);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.56, 28), this.pickupMats.ring); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06; g.add(ring);
    g.position.set(x, 0, z); this.scene.add(g);
    const pk = { g, x, z, age: 0, phase: Math.random() * 6.28 };
    this.pickups.push(pk);
    return pk;
  }

  updatePickups(dt) {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i]; pk.age += dt;
      pk.g.position.y = 0.06 + Math.sin(this.worldT * 3 + pk.phase) * 0.1;
      pk.g.rotation.y += dt * 1.9;
      let taken = false;
      for (const p of this.players) {
        if (p.dead) continue;
        if (Math.hypot(p.x - pk.x, p.z - pk.z) < 1.15 && p.hp < p.maxHp - 1) {
          const heal = Math.min(20, p.maxHp - p.hp); p.hp += heal;
          this.audio.pickup();
          this.vfx.ring({ x: pk.x, z: pk.z }, 0x62ff9e, 1.7, 0.4, 0.08, 0.8);
          this.vfx.sparks({ x: pk.x, y: 1.0, z: pk.z }, { count: 14, colors: [0x62ff9e, 0xc8ffe0, 0xffffff], speed: 3.6, up: 2.6, size: 0.1 });
          this.ui.addDamage({ x: p.x, y: 2.15, z: p.z }, '+' + Math.round(heal), false, '#8dffb0');
          taken = true; break;
        }
      }
      if (pk.age > 16) taken = true;
      if (taken) { this.scene.remove(pk.g); this.pickups.splice(i, 1); }
    }
  }

  // ================= UPDATE =================
  frame(rawDt) {
    rawDt = Math.min(0.05, Math.max(0.0001, rawDt));
    this.time += rawDt;
    let dt = rawDt;
    if (this.state === 'paused') dt = 0;
    if (this.hitstop > 0 && (this.state === 'playing' || this.state === 'clear')) { this.hitstop -= rawDt; dt = rawDt * 0.045; }
    if (dt > 0) this.worldT += dt;
    const wt = this.worldT;

    // world ambience + particles
    if (!this.debugView) {
      this.pollGamepads();
      this.village.update(this.state === 'paused' ? 0 : rawDt, wt);
      this.vfx.update(this.state === 'paused' ? 0 : rawDt, wt);

      if (this.state === 'menu') {
        this.hitstop = 0;
      } else if (this.state === 'playing') {
        this.updatePlaying(dt, rawDt);
      } else if (this.state === 'clear') {
        this.updateClear(dt, rawDt);
      } else if (this.state === 'victory' || this.state === 'gameover') {
        this.updateAfter(rawDt, wt);
      }
      this.updateCamera(rawDt);
    } else {
      this.village.update(rawDt, wt);
      this.vfx.update(rawDt, this.time);
      this.updateDebug(rawDt);
    }

    // sky + post uniforms
    this.sky.mat.uniforms.uTime.value = this.time;
    this.sky.mesh.position.copy(this.camera.position);
    this.damageV = Math.max(0, this.damageV - rawDt * 1.65);
    let low = 0;
    if (this.players && (this.state === 'playing')) {
      for (const p of this.players) { if (!p.dead) { const f = p.hp / p.maxHp; if (f < 0.32) low = Math.max(low, (0.32 - f) * 1.1 + 0.1 + Math.sin(this.time * 6.5) * 0.04); } }
    }
    this.grade.uniforms.uDamage.value = Math.min(1, this.damageV + low);
    this.grade.uniforms.uTime.value = this.time;
    this.victoryV += ((this.state === 'victory' ? 1 : 0) - this.victoryV) * (1 - Math.exp(-2 * rawDt));
    this.grade.uniforms.uVictory.value = this.victoryV;

    // Contact AO decals under living fighters (selective AO; the preset enables/disables it)
    if (this.contactAo) {
      if (this.debugView) {
        if (!this._aoCleared) { this.contactAo.update([]); this._aoCleared = true; }
      } else {
        this._aoCleared = false;
        const items = this.aoItems; items.length = 0;
        for (const p of this.players) {
          if (!p.dead && p.rig && p.rig.root.visible && items.length < 24) items.push({ x: p.x, z: p.z, r: p.radius * 1.75 });
        }
        for (const e of this.enemies) {
          if (items.length >= 24) break;
          if (!e.removed && e.state !== 'dead' && e.state !== 'spawn') items.push({ x: e.x, z: e.z, r: (e.radius || 0.45) * 1.95 });
        }
        this.contactAo.update(items);
      }
    }

    // UI
    this.ui.updateHud(rawDt);
    this.ui.updateDamage(rawDt, this.camera);
    if (this.debugView && this.debugView !== 'mapa') this.ui.updateLabels(this.camera);
    this.pressed.clear();
    this.touchAtkEdge = false; this.touchDashEdge = false;
  }

  updatePlaying(dt, rawDt) {
    this.stats.time += dt; this.roundT += dt;
    if (this.introT > 0) this.introT -= dt;
    const cfg = this.roundCfg;

    this.updatePlayers(dt, this.worldT, this.introT <= 0.45 && !this.allDown);

    // co-op revive after 6.8s down
    if (this.playerCount === 2 && !this.allDown) {
      for (const p of this.players) {
        if (!p.dead) continue;
        const partner = this.players.find(o => o !== p);
        if (partner && !partner.dead && p.downTimer >= 6.8) {
          p.revive(0.55);
          this.audio.pickup();
          this.ui.toast(`${p.name} se incorpora`, 'good');
        }
      }
    }

    if (!this.allDown && this.players.every(p => p.dead)) {
      this.allDown = true; this.gameOverT = 1.5;
      this.ui.toast('El pueblo ha ganado esta noche', 'danger');
    }
    if (this.allDown) {
      this.gameOverT -= dt;
      if (this.gameOverT <= 0) { this.setGameOver(); return; }
    }

    if (!this.allDown) {
      if (cfg.boss && !this.bossSpawned && this.roundT > 0.35) {
        this.bossSpawned = true;
        this.createEnemy('boss', 0, -7.2, 0.12);
      }
      this.spawnTimer -= dt;
      let alive = 0; for (const e of this.enemies) if (!e.removed && e.state !== 'dead') alive++;
      const maxAlive = cfg.maxAlive ?? (cfg.boss ? 4 : Math.min(8, 5 + Math.floor(this.roundIndex / 2) + (this.playerCount === 2 ? 1 : 0)));
      if (this.spawnTimer <= 0 && alive < maxAlive && this.queue.length) {
        this.spawnNext();
        this.spawnTimer = this.spawnInterval * (0.8 + Math.random() * 0.45);
      }
    }

    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updatePickups(dt);
    for (let i = this.enemies.length - 1; i >= 0; i--) if (this.enemies[i].removed) this.enemies.splice(i, 1);

    if (!this.allDown && this.roundT > 1.4 && this.queue.length === 0 && (!cfg.boss || this.bossSpawned) && this.projectiles.length === 0 && this.enemies.every(e => e.removed || e.state === 'dead')) {
      this.beginClear();
    }
  }

  updatePlayers(dt, wt, allowInput) {
    for (const p of this.players) {
      const inp = p.input;
      inp.attack = false; inp.dash = false; inp.mx = 0; inp.mz = 0;
      if (allowInput && !p.dead) {
        const p1 = p.index === 0;
        let mx = 0, mz = 0, atk = false, dash = false;
        if (p1) {
          if (this.keys.has('KeyD')) mx += 1; if (this.keys.has('KeyA')) mx -= 1;
          if (this.keys.has('KeyS')) mz += 1; if (this.keys.has('KeyW')) mz -= 1;
          atk = this.pressed.has('KeyF') || this.padInput[0].atkEdge;
          dash = this.pressed.has('KeyG') || this.padInput[0].dashEdge;
          mx += this.padInput[0].mx; mz += this.padInput[0].mz;
          mx += this.touch.mx; mz += this.touch.mz;
          atk = atk || this.touchAtkEdge; dash = dash || this.touchDashEdge;
        } else {
          if (this.keys.has('ArrowRight')) mx += 1; if (this.keys.has('ArrowLeft')) mx -= 1;
          if (this.keys.has('ArrowDown')) mz += 1; if (this.keys.has('ArrowUp')) mz -= 1;
          atk = this.pressed.has('Comma') || this.pressed.has('Numpad1') || this.padInput[1].atkEdge;
          dash = this.pressed.has('Period') || this.pressed.has('Numpad2') || this.padInput[1].dashEdge;
          mx += this.padInput[1].mx; mz += this.padInput[1].mz;
        }
        const len = Math.hypot(mx, mz);
        if (len > 1) { mx /= len; mz /= len; }
        inp.mx = mx; inp.mz = mz; inp.attack = atk; inp.dash = dash;
      }
      p.update(dt, wt);
    }
  }

  updateEnemies(dt) {
    const wt = this.worldT;
    for (const e of this.enemies) {
      if (e.removed) continue;
      e.update(dt, wt);
    }
  }

  updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.update(dt);
      if (pr.destroyed) this.projectiles.splice(i, 1);
    }
  }

  updateClear(dt, rawDt) {
    this.stats.time += dt; this.clearT += dt;
    this.updatePlayers(dt, this.worldT, false);
    this.updateEnemies(dt);
    this.updatePickups(dt);
    for (let i = this.enemies.length - 1; i >= 0; i--) if (this.enemies[i].removed) this.enemies.splice(i, 1);
    if (this.clearT > 3.35) {
      if (!this.endless && this.roundIndex >= ROUNDS.length - 1) this.setVictory();
      else this.startRound(this.roundIndex + 1);
    }
  }

  updateAfter(rawDt, wt) {
    for (const p of this.players) {
      const inp = p.input; inp.attack = false; inp.dash = false; inp.mx = 0; inp.mz = 0;
      if (p.dead) { p.update(rawDt, wt); continue; }
      p.celebrating = this.state === 'victory';
      p.update(rawDt, wt);
    }
    for (let i = this.enemies.length - 1; i >= 0; i--) { const e = this.enemies[i]; if (!e.removed) e.update(rawDt, wt); if (e.removed) this.enemies.splice(i, 1); }
    this.updatePickups(rawDt);
    if (this.state === 'victory' && Math.random() < rawDt * 5) {
      const p = this.players[(Math.random() * this.players.length) | 0];
      this.vfx.ring({ x: p.x + (Math.random() - 0.5) * 3, z: p.z + (Math.random() - 0.5) * 3 }, [0xffc06a, 0x53e0d6, 0xff7a2a][(Math.random() * 3) | 0], 2.2, 0.6, 0.08, 0.6);
    }
  }

  // ================= CAMERA =================
  updateCamera(rawDt) {
    const c = this.cam;
    let px, py, pz, lx, ly, lz, kpRate = 3.6, klRate = 4.8;
    const st = this.state;
    if (st === 'menu') {
      px = 3.2 + Math.sin(this.time * 0.05) * 1.9; py = 17.6 + Math.sin(this.time * 0.12) * 0.55; pz = 67.5 - Math.cos(this.time * 0.05) * 1.5;
      lx = -4.6; ly = 7.2; lz = -24;
      kpRate = 1.4; klRate = 1.6;
    } else if (st === 'victory') {
      const a = this.time * 0.065 + 0.55;
      px = Math.sin(a) * 36.5; py = 16.4; pz = Math.cos(a) * 36.5 - 1.5;
      lx = 0; ly = 3.2; lz = -4.2;
      kpRate = 1.5; klRate = 1.8;
    } else {
      // follow midpoint of alive players
      let mx = 0, mz = 0, n = 0;
      for (const p of this.players) if (!p.dead) { mx += p.x; mz += p.z; n++; }
      if (n === 0) { for (const p of this.players) { mx += p.x; mz += p.z; n++; } }
      if (n > 0) { mx /= n; mz /= n; }
      const coop = this.playerCount === 2;
      const boss = this.roundCfg && this.roundCfg.boss;
      const baseH = coop ? 9.8 : 9.0, baseD = coop ? 11.4 : 10.6;
      let h = baseH + (boss ? 0.6 : 0), d = baseD + (boss ? 0.7 : 0);
      if (st === 'gameover') { h = 8.8; d = 9.4; kpRate = 1.3; klRate = 1.6; ly = 0.8; }
      else if (st === 'clear') { h += 0.7; d += 0.6; }
      px = mx * 0.74; py = h; pz = mz * 0.72 + d;
      lx = mx * 0.88; ly = ly ?? 1.45; lz = mz * 0.86 - 0.75;
    }
    if (this.camSnap) { c.pos.set(px, py, pz); c.look.set(lx, ly, lz); this.camSnap = false; }
    else if (this.state !== 'paused') {
      const kp = 1 - Math.exp(-kpRate * rawDt), kl = 1 - Math.exp(-klRate * rawDt);
      c.pos.x += (px - c.pos.x) * kp; c.pos.y += (py - c.pos.y) * kp; c.pos.z += (pz - c.pos.z) * kp;
      c.look.x += (lx - c.look.x) * kl; c.look.y += (ly - c.look.y) * kl; c.look.z += (lz - c.look.z) * kl;
    }
    this.shakeAmp *= Math.exp(-6.4 * rawDt);
    const s = this.shakeAmp;
    const ox = s > 0.001 ? (Math.sin(this.time * 61.3) * 0.6 + Math.sin(this.time * 37.7 + 1.3) * 0.4) * s : 0;
    const oy = s > 0.001 ? (Math.sin(this.time * 53.1 + 0.7) * 0.6 + Math.sin(this.time * 29.3) * 0.4) * s : 0;
    const oz = s > 0.001 ? Math.sin(this.time * 47.9 + 2.1) * 0.5 * s : 0;
    this.camera.position.set(c.pos.x + ox, c.pos.y + oy, c.pos.z + oz);
    this.camera.lookAt(c.look.x + ox * 0.35, c.look.y + oy * 0.35, c.look.z + oz * 0.35);
  }

  // ================= DEBUG VIEWS (?vista=) =================
  setupDebugView(kind) {
    this.debugView = kind; this.state = 'menu'; this.debugT = 0;
    if (this.contactAo) this.contactAo.update([]);
    const metas = {
      mapa: ['MAPA DE VADO NEGRO', 'Plaza amurallada · Iglesia de Los Que Entran Se Quedan · 1897'],
      personajes: ['HABITANTES DE VADO NEGRO', 'Mara · Iker · la turba de Vado Negro · Alcalde Bartolo'],
      armas: ['ARSENAL DE LOS FORASTEROS', 'Puños → espada de madera → hacha → lanza → martillo → filo de brasas'],
    };
    const meta = metas[kind] || ['VISTA DE DEPURACIÓN', ''];
    this.ui.enterDebug(meta[0], meta[1]);
    document.body.classList.remove('in-menu', 'in-game');
    if (kind === 'mapa') return;

    const d = this.debugGroup = new THREE.Group(); this.scene.add(d);
    const items = [];
    const addRig = (preset, weapon, x, z, label, sub, lift = 0.68) => {
      const rig = createRig(preset, weapon);
      rig.root.position.set(x, 0, z); rig.root.rotation.y = 0;
      d.add(rig.root); this.debugRigs.push({ rig, weapon });
      items.push({ pos: new THREE.Vector3(x, rig.height + lift, z + 0.1), title: label, sub });
    };
    if (kind === 'personajes') {
      addRig(HERO_MARA, 'ember', -6.1, 0, 'MARA', 'Forastera · Filo de brasas', 0.7);
      addRig(HERO_IKER, 'hammer', -4.15, 0, 'IKER', 'Herrero · Martillo de guerra', 1.08);
      const bm = makeEnemyArchetype('brawler', () => 0.62, 1);
      addRig(bm, 'fists', -2.2, 0, bm.name.toUpperCase(), 'Vecino · Puños', 0.7);
      const bf = makeEnemyArchetype('brawler', () => 0.2, 1);
      addRig(bf, 'fists', -0.25, 0, bf.name.toUpperCase(), 'Vecina · Puños', 1.08);
      const th = makeEnemyArchetype('thrower', () => 0.35, 3);
      addRig(th, 'bottle', 1.65, 0, th.name.toUpperCase(), 'Lanzador · Botella', 0.7);
      const br = makeEnemyArchetype('brute', () => 0.45, 3);
      addRig(br, 'club', 3.55, 0, br.name.toUpperCase(), 'Bruto · Garrote', 1.08);
      const bo = makeEnemyArchetype('boss', () => 0.5, 6);
      addRig(bo, 'gavel', 5.55, 0, 'ALCALDE BARTOLO', 'Verdugo · Mazo', 0.92);
      const warm = new THREE.PointLight(0xffc080, 46, 26, 1.7); warm.position.set(0.5, 5.2, 7.0); d.add(warm);
      const cool = new THREE.PointLight(0x6fd6ff, 30, 22, 1.7); cool.position.set(-5.5, 4.2, 2.0); d.add(cool);
      this.debugCam = { px: 0, py: 2.85, pz: 12.3, lx: 0, ly: 1.45, lz: 0 };
    } else if (kind === 'armas') {
      const kinds = ['fists', 'wood', 'axe', 'spear', 'hammer', 'ember'];
      const labels = [
        ['PUÑOS CURTIDOS', 'Ronda 1 · Cuerpo a cuerpo'],
        ['ESPADA DE MADERA', 'Ronda 2 · Combos amplios'],
        ['HACHA DEL LEÑADOR', 'Ronda 3 · Tajo pesado'],
        ['LANZA DEL POZO', 'Ronda 4 · Estocada larga'],
        ['MARTILLO DE GUERRA', 'Ronda 5 · Onda de choque'],
        ['FILO DE BRASAS', 'Ronda 6 · Quema y abrasa'],
      ];
      for (let i = 0; i < kinds.length; i++) {
        const x = -6.3 + i * 2.52;
        addRig(i % 2 === 0 ? HERO_MARA : HERO_IKER, kinds[i], x, -0.2, labels[i][0], labels[i][1], i % 2 === 0 ? 0.66 : 1.06);
      }
      const warm = new THREE.PointLight(0xffc080, 40, 26, 1.7); warm.position.set(0, 5.2, 7.0); d.add(warm);
      const cool = new THREE.PointLight(0x6fd6ff, 24, 22, 1.7); cool.position.set(-5.5, 4.0, 2.0); d.add(cool);
      this.debugCam = { px: 0, py: 2.85, pz: 11.8, lx: 0, ly: 1.45, lz: 0 };
    }
    this.ui.setLabels(items);
    this.camera.position.set(this.debugCam.px, this.debugCam.py, this.debugCam.pz);
    this.camera.lookAt(this.debugCam.lx, this.debugCam.ly, this.debugCam.lz);
  }

  updateDebug(dt) {
    this.debugT += dt;
    const cam = this.camera;
    if (this.debugView === 'mapa') {
      const a = 0.66 + Math.sin(this.debugT * 0.055) * 0.24;
      const R = 59;
      cam.position.set(Math.sin(a) * R, 37.5 + Math.sin(this.debugT * 0.1) * 1.4, Math.cos(a) * R + 1.5);
      cam.lookAt(0, 2.4, -6.4);
      return;
    }
    for (const d of this.debugRigs) {
      if (d.rig._flashT > 0) updateRigEffects(d.rig, dt, this.time);
      updateRigPose(d.rig, { mode: 'idle', t: this.time * 0.85 + d.rig.root.position.x * 0.6, kind: d.weapon });
      const e = Math.sin(this.time * 2.1 + d.rig.root.position.x) * 0.012; d.rig.body.position.y = e;
    }
    if (this.debugCam) {
      const dc = this.debugCam;
      cam.position.set(dc.px + Math.sin(this.debugT * 0.22) * 0.35, dc.py, dc.pz);
      cam.lookAt(dc.lx, dc.ly, dc.lz);
    }
  }

  // ================= DEBUG API (Playwright / consola) =================
  debugSkipIntro() { this.introT = -1; this.ui.hideBanner(); }
  debugSpawn(type, x, z, yaw = Math.PI) { return this.createEnemy(type, x, z, yaw); }
  debugKillAll() {
    this.queue.length = 0;
    const killer = this.players.find(p => p && !p.dead) || null;
    for (const e of [...this.enemies]) if (!e.removed && e.state !== 'dead') {
      if (e.state === 'spawn') e.die(killer); else e.takeDamage(99999, killer, { x: 0, z: 1 }, 1);
    }
  }
  debugRound(i) { this.startGame(this.mode); this.startRound(i); }
  debugEndless(i = 0, mode = 'infinito') { this.startGame(mode); if (i > 0) this.startRound(i); }
  debugGod(on = true) { this.godMode = on; for (const p of this.players) p.invuln = on ? 9999 : 0; }
}
