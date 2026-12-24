import * as THREE from 'three';
import { WEAPON_NAMES } from './entities/weapons.js';

const $ = (id) => document.getElementById(id);
const _v = new THREE.Vector3();

function fmtTime(s) {
  s = Math.max(0, Math.floor(s));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function cardRefs(root) {
  return {
    root,
    name: root.querySelector('.pc-name'),
    weapon: root.querySelector('.pc-weapon'),
    fill: root.querySelector('.hp-fill'),
    ghost: root.querySelector('.pc-hp-ghost'),
    hpText: root.querySelector('.hp-text'),
    dash: root.querySelector('.dash-fill'),
    combo: root.querySelector('.pc-combo'),
    down: root.querySelector('.pc-down'),
    downText: root.querySelector('.down-text'),
    badge: root.querySelector('.pc-badge'),
  };
}

export class Ui {
  constructor(game) {
    this.game = game;
    this.menu = $('menu'); this.hud = $('hud'); this.bannerEl = $('banner');
    this.pauseEl = $('pause'); this.gameoverEl = $('gameover'); this.victoryEl = $('victory');
    this.toastsEl = $('toasts'); this.dmgLayer = $('dmg-layer'); this.labelsEl = $('labels');
    this.debugChip = $('debug-chip'); this.bossbar = $('bossbar');
    this.hints = $('hints');
    this.cards = [cardRefs($('hud-p1')), cardRefs($('hud-p2'))];
    this.bossFill = this.bossbar.querySelector('.boss-fill');
    this.bossGhost = this.bossbar.querySelector('.boss-ghost');
    this.bossPct = this.bossbar.querySelector('.boss-pct');
    this.roundLabel = $('round-label'); this.roundName = $('round-name'); this.enemyLeft = $('enemy-left');
    this.timerEl = $('hud-timer'); this.killsEl = $('hud-kills'); this.scoreEl = $('hud-score');
    this.bannerTimer = 0;
    this.toasts = [];
    this.bossGhostV = 1;

    // damage number pool
    this.pool = [];
    for (let i = 0; i < 56; i++) {
      const el = document.createElement('span');
      el.className = 'dmg'; el.style.display = 'none';
      this.dmgLayer.appendChild(el);
      this.pool.push({ el, active: false, x: 0, y: 0, z: 0, life: 0, maxLife: 1, vy: 1.5, ox: 0, crit: false });
    }
    this.labels = [];

    // menu buttons
    $('btn-coop').addEventListener('click', () => { game.audio.click(); game.startGame('coop'); });
    $('btn-solo').addEventListener('click', () => { game.audio.click(); game.startGame('solo'); });
    $('btn-endless').addEventListener('click', () => { game.audio.click(); game.startGame('infinito'); });
    $('btn-endless-solo').addEventListener('click', () => { game.audio.click(); game.startGame('infinito-solo'); });
    this.updateRecords();
    $('btn-quality').addEventListener('click', () => { game.audio.click(); game.toggleQuality(); });
    $('btn-mute').addEventListener('click', () => { game.audio.init(); game.toggleMute(); });
    $('btn-resume').addEventListener('click', () => { game.audio.click(); game.togglePause(false); });
    $('btn-restart').addEventListener('click', () => { game.audio.click(); game.restartRound(); });
    $('btn-quit').addEventListener('click', () => { game.audio.click(); game.backToMenu(); });
    $('btn-retry').addEventListener('click', () => { game.audio.click(); game.startGame(game.mode); });
    $('btn-go-menu').addEventListener('click', () => { game.audio.click(); game.backToMenu(); });
    $('btn-again').addEventListener('click', () => { game.audio.click(); game.startGame(game.mode); });
    $('btn-victory-menu').addEventListener('click', () => { game.audio.click(); game.backToMenu(); });
    this.toastEl = this.toastsEl;
  }

  showEl(el, on) { if (el) el.classList.toggle('hidden', !on); }
  showMenu(on) { this.showEl(this.menu, on); document.body.classList.toggle('in-menu', on); }
  showHud(on) { this.showEl(this.hud, on); }
  showPause(on) { this.showEl(this.pauseEl, on); }
  showGameOver(on, stats) {
    this.showEl(this.gameoverEl, on);
    if (on && stats) $('go-stats').innerHTML = stats;
  }
  showVictory(on, stats) {
    this.showEl(this.victoryEl, on);
    if (on && stats) $('vic-stats').innerHTML = stats;
  }
  setQualityLabel(label) { $('quality-label').textContent = label; }
  updateRecords() {
    const el = $('endless-record');
    if (!el) return;
    const best = this.game && this.game.bestEndless ? this.game.bestEndless : 0;
    el.textContent = best > 0 ? `RÉCORD: RONDA ${best}` : 'RÉCORD: —';
  }
  setMuteLabel(muted) {
    $('mute-label').textContent = muted ? 'SONIDO: NO' : 'SONIDO: SÍ';
    $('btn-mute').classList.toggle('off', muted);
  }
  enterDebug(title, sub) {
    document.body.classList.add('debug');
    this.showMenu(false); this.showHud(false); this.showPause(false); this.showGameOver(false); this.showVictory(false);
    this.debugChip.classList.remove('hidden');
    $('debug-title').textContent = title; $('debug-sub').textContent = sub;
  }

  setBanner({ kicker = '', title = '', desc = '', mode = '' }, dur = 2.6) {
    $('banner-kicker').textContent = kicker;
    $('banner-title').textContent = title;
    $('banner-desc').textContent = desc;
    this.bannerEl.className = 'banner show ' + mode;
    this.bannerTimer = dur;
  }
  hideBanner() {
    this.bannerEl.classList.remove('show');
    this.bannerTimer = 0;
  }

  toast(text, kind = '') {
    const el = document.createElement('div');
    el.className = 'toast ' + kind;
    el.textContent = text;
    this.toastsEl.appendChild(el);
    this.toasts.push({ el, t: 0, life: 2.8 });
    if (this.toasts.length > 4) { const o = this.toasts.shift(); o.el.remove(); }
  }

  addDamage(pos, amount, crit = false, color = '#fff3dd', burn = false, prefix = '') {
    let n = this.pool.find(p => !p.active);
    if (!n) n = this.pool[(Math.random() * this.pool.length) | 0];
    n.active = true; n.x = pos.x + (Math.random() - 0.5) * 0.35; n.y = pos.y; n.z = pos.z + (Math.random() - 0.5) * 0.2;
    n.life = 0; n.maxLife = crit ? 1.0 : 0.8; n.vy = crit ? 2.1 : 1.55; n.ox = (Math.random() - 0.5) * 34; n.crit = crit;
    n.el.textContent = prefix + amount + (crit ? '!' : '');
    n.el.className = 'dmg' + (crit ? ' crit' : '') + (burn ? ' burn' : '');
    n.el.style.color = color; n.el.style.display = 'block';
  }

  updateDamage(dt, camera) {
    const w = window.innerWidth, h = window.innerHeight;
    for (const n of this.pool) {
      if (!n.active) continue;
      n.life += dt;
      if (n.life >= n.maxLife) { n.active = false; n.el.style.display = 'none'; continue; }
      const k = n.life / n.maxLife;
      const rise = (1 - Math.pow(1 - k, 2.2)) * n.vy;
      _v.set(n.x, n.y + rise, n.z).project(camera);
      if (_v.z > 1) { n.el.style.opacity = 0; continue; }
      const x = (_v.x + 1) * 0.5 * w + n.ox;
      const y = (1 - (_v.y + 1) * 0.5) * h;
      const pop = k < 0.14 ? 0.55 + (k / 0.14) * 0.65 : 1.2 - Math.min(1, (k - 0.14) / 0.3) * 0.2 - k * 0.08;
      const sc = (n.crit ? 1.28 : 1) * pop;
      const op = k > 0.68 ? 1 - (k - 0.68) / 0.32 : 1;
      n.el.style.opacity = op;
      n.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${sc.toFixed(3)})`;
    }
  }

  setLabels(items) {
    this.labelsEl.innerHTML = '';
    this.labels = items.map(it => {
      const el = document.createElement('div');
      el.className = 'dlabel';
      el.innerHTML = `<span class="dl-title">${it.title}</span><span class="dl-sub">${it.sub || ''}</span>`;
      this.labelsEl.appendChild(el);
      return { el, pos: it.pos.clone(), title: it.title };
    });
  }
  updateLabels(camera) {
    if (!this.labels.length) return;
    const w = window.innerWidth, h = window.innerHeight;
    for (const l of this.labels) {
      _v.copy(l.pos).project(camera);
      const x = (_v.x + 1) * 0.5 * w, y = (1 - (_v.y + 1) * 0.5) * h;
      l.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, 0)`;
      l.el.style.opacity = _v.z > 1 ? 0 : 1;
    }
  }
  clearLabels() { this.labelsEl.innerHTML = ''; this.labels = []; }

  // ============ HUD ============
  updateHud(dt) {
    const g = this.game;
    // banner + toasts timers
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.hideBanner();
    }
    for (let i = this.toasts.length - 1; i >= 0; i--) {
      const t = this.toasts[i]; t.t += dt;
      t.el.style.opacity = t.t < 0.25 ? t.t / 0.25 : t.t > t.life - 0.4 ? Math.max(0, (t.life - t.t) / 0.4) : 1;
      t.el.style.transform = `translateY(${(t.t > 0.25 ? Math.min(1, (t.t - 0.25) * 8) : 0) * 0}px)`;
      if (t.t >= t.life) { t.el.remove(); this.toasts.splice(i, 1); }
    }
    if (!g.players || !g.players.length) return;
    // Card/stat DOM writes are throttled to ~12.5 Hz; banner and toasts stay per-frame.
    this._hudAcc = (this._hudAcc || 0) + dt;
    if (this._hudAcc < 0.08) return;
    dt = this._hudAcc; this._hudAcc = 0;
    for (let i = 0; i < 2; i++) {
      const c = this.cards[i], p = g.players[i];
      if (!p) { c.root.classList.add('hidden'); continue; }
      c.root.classList.remove('hidden');
      c.root.classList.toggle('p2', i === 1);
      const frac = Math.max(0, p.hp) / p.maxHp;
      c.fill.style.width = (frac * 100).toFixed(1) + '%';
      c.fill.classList.toggle('low', frac < 0.3);
      c.ghost.style.width = (frac * 100).toFixed(1) + '%';
      c.hpText.textContent = Math.ceil(Math.max(0, p.hp));
      c.weapon.textContent = WEAPON_NAMES[p.weaponKind] || 'Puños';
      c.dash.style.width = (100 * (1 - Math.min(1, p.dashCd / p.dashCdMax))).toFixed(0) + '%';
      c.combo.textContent = p.comboHits >= 2 ? `RACHA ×${p.comboHits}` : '';
      c.root.classList.toggle('downed', p.dead);
      c.root.classList.toggle('hurt', !p.dead && frac < 0.3);
      if (p.dead) {
        const partner = g.players[1 - i];
        if (g.playerCount === 2 && partner && !partner.dead) {
          const left = Math.max(0, 6.8 - p.downTimer);
          c.downText.textContent = `EN EL SUELO · SE LEVANTA EN ${left.toFixed(1)} s`;
        } else if (g.playerCount === 2) {
          c.downText.textContent = 'EN EL SUELO';
        } else {
          c.downText.textContent = 'HAS CAÍDO';
        }
      }
    }
    const cfg = g.roundCfg;
    if (cfg) {
      this.roundLabel.textContent = g.endless ? `RONDA ${g.roundIndex + 1} · INFINITA` : `RONDA ${g.roundIndex + 1} / ${g.rounds.length}`;
      this.roundName.textContent = cfg.title;
      const remain = g.remainingCount();
      this.enemyLeft.textContent = g.state === 'clear' ? 'Plaza despejada' : remain > 0 ? `Quedan ${remain} vecinos` : 'La turba se acerca…';
    }
    this.timerEl.textContent = fmtTime(g.stats.time);
    this.killsEl.textContent = g.stats.kills;
    this.scoreEl.textContent = g.score();
    // boss bar
    const boss = g.bossRef;
    if (boss && !boss.removed && boss.state !== 'dead') {
      this.bossbar.classList.remove('hidden');
      const f = Math.max(0, boss.hp / boss.maxHp);
      this.bossGhostV = Math.max(f, this.bossGhostV - dt * 0.16);
      this.bossFill.style.width = (f * 100).toFixed(1) + '%';
      this.bossGhost.style.width = (this.bossGhostV * 100).toFixed(1) + '%';
      this.bossPct.textContent = Math.ceil(f * 100) + '%';
    } else {
      this.bossbar.classList.add('hidden');
      this.bossGhostV = 1;
    }
    this.hints.classList.toggle('fade', g.roundIndex > 1 || g.roundT > 16 || g.state !== 'playing');
    if (this.hints) this.hints.classList.toggle('solo', g.playerCount === 1);
  }
}
