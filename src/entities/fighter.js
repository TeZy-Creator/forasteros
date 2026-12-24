import * as THREE from 'three';
import {
  createRig, flashRig, updateRigEffects, updateRigPose, applyDeathPose, attackPose, applyPose, guardPose, weaponWorldPoints,
} from './rig.js';
import { WeaponTrail } from '../core/vfx.js';
import { createWeapon } from './weapons.js';
import { ENEMY_INFO, ENEMY_WEAPONS, makeEnemyArchetype } from './presets.js';

const _tip = new THREE.Vector3(), _base = new THREE.Vector3();

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function damp(cur, target, lambda, dt) { return cur + (target - cur) * (1 - Math.exp(-lambda * dt)); }
function angleDiff(a, b) { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; }
function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }

export function constrain(game, ent, nx, nz, radius = ent.radius) {
  const R = game.arenaR - radius;
  let d = Math.hypot(nx, nz);
  if (d > R) { nx *= R / d; nz *= R / d; }
  for (const c of game.colliders) {
    const dx = nx - c.x, dz = nz - c.z, min = c.r + radius * 0.82;
    const dist = Math.hypot(dx, dz);
    if (dist < min && dist > 0.0001) { nx = c.x + (dx / dist) * min; nz = c.z + (dz / dist) * min; }
  }
  d = Math.hypot(nx, nz);
  if (d > R) { nx *= R / d; nz *= R / d; }
  ent.x = nx; ent.z = nz;
}

export const PLAYER_KITS = {
  fists: { kind: 'fists', dur: 0.34, hit: [0.3, 0.62], dmg: [12, 12, 20], range: 1.95, arc: 1.8, knock: [2.2, 2.4, 4.4], lunge: 2.0, hitstop: 0.035, shake: 0.12, heavy: false, trail: false, spark: [0xffd27a, 0xfff0c0, 0xff9a4a] },
  wood: { kind: 'wood', dur: 0.46, hit: [0.3, 0.62], dmg: [16, 16, 25], range: 2.6, arc: 2.35, knock: [2.7, 2.9, 4.8], lunge: 1.9, hitstop: 0.045, shake: 0.15, heavy: false, trail: true, spark: [0xffd27a, 0xffb45a, 0xfff0c0] },
  axe: { kind: 'axe', dur: 0.56, hit: [0.32, 0.64], dmg: [25, 25, 38], range: 2.7, arc: 2.55, knock: [3.2, 3.4, 5.6], lunge: 1.8, hitstop: 0.06, shake: 0.22, heavy: true, trail: true, spark: [0xffc27a, 0xff8a3a, 0xfff0c0], sfxHeavy: 1 },
  spear: { kind: 'spear', dur: 0.43, hit: [0.28, 0.58], dmg: [21, 21, 32], range: 3.3, arc: 1.05, knock: [2.8, 2.8, 4.9], lunge: 3.0, hitstop: 0.045, shake: 0.16, heavy: false, trail: true, spark: [0xffe6b0, 0xffc27a, 0xffffff] },
  hammer: { kind: 'hammer', dur: 0.64, hit: [0.38, 0.66], dmg: [38, 38, 58], range: 2.95, arc: 2.35, knock: [4.4, 4.4, 7.2], lunge: 1.6, hitstop: 0.075, shake: 0.36, heavy: true, trail: true, shock: true, spark: [0xbfe6ff, 0xffffff, 0x7fc8ff], sfxHeavy: 1.4 },
  ember: { kind: 'ember', dur: 0.44, hit: [0.28, 0.62], dmg: [30, 30, 46], range: 2.9, arc: 2.35, knock: [3.0, 3.0, 5.3], lunge: 2.1, hitstop: 0.055, shake: 0.25, heavy: true, trail: true, burn: true, shock: true, fire: true, spark: [0xff6a1a, 0xffd27a, 0xff3a10], sfxHeavy: 1.15 },
};

// ============================== PLAYER ==============================
export class Player {
  constructor(game, index, preset, color) {
    this.game = game; this.index = index; this.preset = preset; this.color = color;
    this.name = preset.name;
    this.rig = createRig(preset, 'fists');
    game.scene.add(this.rig.root);
    this.trail = new WeaponTrail(game.scene, 0xffd08a);
    this.radius = 0.42; this.speed = 5.65;
    this.maxHp = game.playerCount === 1 ? 140 : 110; this.hp = this.maxHp;
    this.x = 0; this.z = 0; this.yaw = Math.PI; this.velX = 0; this.velZ = 0;
    this.state = 'idle'; this.stateT = 0; this.dead = false; this.deathT = 0; this.downTimer = 0; this.celebrating = false;
    this.weaponKind = 'fists'; this.kit = PLAYER_KITS.fists;
    this.comboIndex = 0; this.attackT = 0; this.attackDur = 0.34; this.hitSet = new Set(); this.queued = false; this.attackBuffer = 0;
    this.comboHits = 0; this.comboTimer = 0; this.bestCombo = 0; this.hitsLanded = 0; this.kills = 0; this.damageDealt = 0; this.score = 0;
    this.dashCd = 0; this.dashCdMax = 1.05; this.invuln = 0; this.kvx = 0; this.kvz = 0; this.phase = 0; this.moveAmt = 0; this.attackPoseVal = 0;
    this.input = { mx: 0, mz: 0, attack: false, dash: false };
    this.lastHitBy = null; this.reviveGlow = 0;
  }

  setWeapon(kind) {
    this.weaponKind = kind; this.kit = PLAYER_KITS[kind];
    this.rig.setWeapon(kind);
    this.trail.setColor(this.rig.weaponTrailColor);
  }

  resetAt(x, z, yaw = Math.PI) {
    this.x = x; this.z = z; this.yaw = yaw; this.velX = 0; this.velZ = 0;
    this.hp = this.maxHp; this.dead = false; this.deathT = 0; this.downTimer = 0; this.state = 'idle'; this.stateT = 0;
    this.celebrating = false; this.comboHits = 0; this.comboTimer = 0; this.invuln = 1.2; this.dashCd = 0; this.attackBuffer = 0; this.queued = false;
    this.rig.root.visible = true; this.rig.root.position.set(x, 0, z); this.rig.body.rotation.set(0, 0, 0); this.rig.body.position.set(0, 0, 0);
    this.trail.reset(_tip.set(x, 1, z), _base.set(x, 1, z)); this.trail.opacity = 0;
  }

  revive(frac = 0.5) {
    if (!this.dead) return;
    this.dead = false; this.deathT = 0; this.downTimer = 0; this.hp = Math.round(this.maxHp * frac);
    this.state = 'idle'; this.stateT = 0; this.invuln = 1.7; this.rig.body.rotation.set(0, 0, 0); this.rig.body.position.set(0, 0, 0);
    this.rig.root.position.set(this.x, 0, this.z);
    this.game.vfx.ring({ x: this.x, z: this.z }, this.color, 2.6, 0.5, 0.1, 0.9);
    this.game.vfx.sparks({ x: this.x, y: 1, z: this.z }, { count: 18, colors: [this.color, 0xffffff], speed: 4, up: 3 });
  }

  startAttack(combo) {
    const kit = this.kit;
    this.state = 'attack'; this.stateT = 0; this.comboIndex = combo; this.attackT = 0; this.attackDur = kit.dur;
    this.hitSet.clear(); this.queued = false; this.attackBuffer = 0; this.moveAmt = 0;
    // aim assist
    let best = null, bestScore = 1e9;
    let baseAng = this.yaw;
    if (Math.abs(this.input.mx) + Math.abs(this.input.mz) > 0.1) baseAng = Math.atan2(this.input.mx, this.input.mz);
    for (const e of this.game.enemies) {
      if (e.removed || e.state === 'dead' || e.state === 'spawn') continue;
      const dx = e.x - this.x, dz = e.z - this.z, d = Math.hypot(dx, dz);
      if (d > kit.range + 2.4) continue;
      const ang = Math.atan2(dx, dz);
      const off = Math.abs(angleDiff(ang, baseAng));
      if (off > 1.65) continue;
      const score = d + off * 1.8;
      if (score < bestScore) { bestScore = score; best = e; }
    }
    if (best) {
      const dx = best.x - this.x, dz = best.z - this.z;
      if (Math.hypot(dx, dz) < kit.range + 1.8) this.yaw = Math.atan2(dx, dz);
    }
    this.game.audio.swing(kit.sfxHeavy || 0);
    if (kit.shock && combo === 2) this.game.vfx.ring({ x: this.x, z: this.z }, this.color, 3.4, 0.33, 0.08, 0.7);
  }

  tryDash() {
    if (this.dead || this.state === 'dash' || this.state === 'hurt' || this.dashCd > 0) return;
    if (this.state === 'attack') { const p = this.attackT / this.attackDur; if (p < 0.42) return; }
    let dx = this.input.mx, dz = this.input.mz;
    const len = Math.hypot(dx, dz);
    if (len > 0.1) { dx /= len; dz /= len; } else { dx = Math.sin(this.yaw); dz = Math.cos(this.yaw); }
    this.dashX = dx; this.dashZ = dz; this.yaw = Math.atan2(dx, dz);
    this.state = 'dash'; this.stateT = 0; this.dashCd = this.dashCdMax; this.invuln = 0.32; this.queued = false; this.moveAmt = 0;
    this.game.audio.dash();
    this.game.vfx.dustBurst({ x: this.x, z: this.z }, { count: 10, radius: 0.55, size: 0.38, alpha: 0.26 });
    this.game.vfx.ring({ x: this.x, z: this.z }, this.color, 1.9, 0.28, 0.08, 0.55);
    for (let i = 0; i < 7; i++) this.game.vfx.ember({ x: this.x, y: 0.5 + Math.random() * 0.9, z: this.z }, { x: -dx * 2, y: 0.2, z: -dz * 2 });
  }

  takeDamage(amount, source, dir, knock = 5.2) {
    if (this.dead || this.invuln > 0 || this.state === 'dash') return false;
    if (this.game.godMode) return false;
    if (this.game.state !== 'playing') return false;
    const dmg = Math.max(1, Math.round(amount));
    this.hp -= dmg; this.invuln = 0.6; this.lastHitBy = source;
    flashRig(this.rig, 0xff5a4a, 0.14);
    if (this.hp <= 0) {
      this.hp = 0; this.die(); this.game.onPlayerHurt(this, dmg, dir); return true;
    }
    this.state = 'hurt'; this.stateT = 0; this.queued = false; this.attackBuffer = 0; this.celebrating = false;
    this.kvx = dir.x * knock; this.kvz = dir.z * knock;
    this.game.vfx.sparks({ x: this.x, y: 1.1, z: this.z }, { count: 9, colors: [0xff5a4a, 0xffb27a], speed: 4, up: 1.2 });
    this.game.onPlayerHurt(this, dmg, dir);
    return true;
  }

  die() {
    this.dead = true; this.state = 'dead'; this.deathT = 0; this.downTimer = 0; this.celebrating = false; this.trail.active = false;
    this.game.audio.hurt(); this.game.audio.death();
    this.game.onPlayerDown(this);
  }

  update(dt, time) {
    if (this.game.state !== 'playing' && this.game.state !== 'clear') { this.celebrating = this.game.state === 'clear'; }
    if (dt <= 0) return;
    updateRigEffects(this.rig, dt, time);
    const inp = this.input;
    if (this.dead) {
      this.deathT += dt; this.downTimer += dt;
      applyDeathPose(this.rig, this.deathT / 0.55);
      this.rig.root.position.set(this.x, 0.02, this.z); this.rig.root.rotation.y = this.yaw;
      this.trail.update(dt, _tip, _base, false);
      return;
    }
    this.dashCd = Math.max(0, this.dashCd - dt);
    this.invuln = Math.max(0, this.invuln - dt);
    this.attackBuffer = Math.max(0, this.attackBuffer - dt);
    this.comboTimer -= dt;
    if (this.comboTimer <= 0 && this.comboHits > 0) this.comboHits = 0;

    if (inp.attack) { this.attackBuffer = 0.27; inp.attack = false; }
    if (inp.dash) { this.tryDash(); inp.dash = false; }

    let mvx = inp.mx, mvz = inp.mz;
    const mlen = Math.hypot(mvx, mvz);
    if (mlen > 0.08) { mvx /= mlen; mvz /= mlen; } else { mvx = 0; mvz = 0; }

    let ox = this.x, oz = this.z;
    this.velX = 0; this.velZ = 0;

    if (this.state === 'dash') {
      this.stateT += dt;
      const sp = 15.5 * (1 - Math.max(0, (this.stateT - 0.13) / 0.12) * 0.55);
      constrain(this.game, this, this.x + this.dashX * sp * dt, this.z + this.dashZ * sp * dt);
      if (Math.random() < 0.7) this.game.vfx.dustBurst({ x: this.x, z: this.z }, { count: 1, radius: 0.15, size: 0.3, alpha: 0.16, life: 0.45 });
      this.invuln = Math.max(this.invuln, 0.06);
      if (this.stateT >= 0.23) { this.state = 'idle'; this.stateT = 0; }
    } else if (this.state === 'hurt') {
      this.stateT += dt;
      constrain(this.game, this, this.x + this.kvx * dt, this.z + this.kvz * dt);
      this.kvx *= Math.exp(-9 * dt); this.kvz *= Math.exp(-9 * dt);
      if (this.stateT >= 0.26) { this.state = 'idle'; this.stateT = 0; }
    } else if (this.state === 'attack') {
      this.attackT += dt;
      const p = Math.min(1, this.attackT / this.attackDur);
      this.attackPoseVal = p;
      // lunge
      if (p > 0.14 && p < 0.62) {
        const lv = this.kit.lunge * (1 - p * 0.85) * dt;
        constrain(this.game, this, this.x + Math.sin(this.yaw) * lv, this.z + Math.cos(this.yaw) * lv);
      }
      if (p >= this.kit.hit[0] && p <= this.kit.hit[1]) this.checkHit();
      if (this.kit.fire && p > 0.2 && p < 0.67) {
        const fx = this.x + Math.sin(this.yaw) * 1.2, fz = this.z + Math.cos(this.yaw) * 1.2;
        this.game.vfx.firePuff({ x: fx + (Math.random() - 0.5) * 0.8, y: 1.1 + Math.random() * 0.5, z: fz + (Math.random() - 0.5) * 0.8 });
      }
      if (this.attackBuffer > 0 && p > 0.38) { this.queued = true; this.attackBuffer = 0; }
      if (p >= 0.86 && this.queued) this.startAttack((this.comboIndex + 1) % 3);
      else if (p >= 1) {
        this.state = 'idle'; this.stateT = 0;
        if (this.attackBuffer > 0) this.startAttack(0);
      }
    } else {
      // idle / run
      if (mlen > 0.08) {
        this.state = 'run';
        constrain(this.game, this, this.x + mvx * this.speed * dt, this.z + mvz * this.speed * dt);
        const targetYaw = Math.atan2(mvx, mvz);
        const diff = angleDiff(targetYaw, this.yaw);
        this.yaw += clamp(diff, -15 * dt, 15 * dt);
        this.phase += dt * 10.8 * (this.weaponKind === 'hammer' || this.weaponKind === 'axe' ? 0.93 : 1);
      } else {
        this.state = 'idle';
      }
      if (this.state === 'idle' && this.attackBuffer > 0) this.startAttack(0);
    }

    // face nearest target when idle with no input? no, keep control. 
    this.velX = (this.x - ox) / dt; this.velZ = (this.z - oz) / dt;
    const targetAmt = (this.state === 'run') ? 1 : 0;
    this.moveAmt = damp(this.moveAmt, targetAmt, 12, dt);

    this.updateVisual(dt, time);
  }

  checkHit() {
    const kit = this.kit, g = this.game;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    let landed = 0, heavyHit = false;
    for (const e of g.enemies) {
      if (e.removed || e.state === 'dead' || e.state === 'spawn' || this.hitSet.has(e)) continue;
      const dx = e.x - this.x, dz = e.z - this.z, d = Math.hypot(dx, dz);
      if (d > kit.range + e.radius * 0.75) continue;
      if (d > 0.01) {
        const dot = (dx * fx + dz * fz) / d;
        const halfArc = kit.arc / 2 + Math.atan2(e.radius, Math.max(0.5, d)) * 0.7;
        if (Math.acos(clamp(dot, -1, 1)) > halfArc) continue;
      }
      this.hitSet.add(e);
      const nx = d > 0.01 ? dx / d : fx, nz = d > 0.01 ? dz / d : fz;
      const crit = Math.random() < 0.12;
      let dmg = kit.dmg[this.comboIndex] * (crit ? 1.55 : 1);
      if (g.playerCount === 1) dmg *= 1.08;
      dmg = Math.round(dmg);
      const dir = { x: nx, z: nz };
      const ok = e.takeDamage(dmg, this, dir, kit.knock[this.comboIndex], { burn: kit.burn, crit });
      if (!ok) continue;
      landed++; heavyHit = heavyHit || kit.heavy || crit;
      const hx = e.x - nx * e.radius * 0.6, hz = e.z - nz * e.radius * 0.6, hy = e.hitHeight * 0.68;
      g.vfx.sparks({ x: hx, y: hy, z: hz }, { count: crit ? 22 : 13, colors: kit.spark, speed: kit.heavy ? 7.5 : 5.5, up: 2.2, size: 0.14 });
      if (kit.heavy) g.vfx.ring({ x: hx, z: hz }, kit.kind === 'ember' ? 0xff6a1a : kit.kind === 'hammer' ? 0x9fe0ff : 0xffc27a, 1.3, 0.26, 0.08, 0.6);
      if (kit.kind === 'fists' && this.comboIndex === 2) g.vfx.ring({ x: hx, z: hz }, 0xffd27a, 1.1, 0.24, 0.08, 0.55);
      g.audio.hit(kit.heavy ? 1.35 : 0.9 + (crit ? 0.25 : 0));
      g.addDamage({ x: hx, y: hy + 0.5, z: hz }, dmg, crit, crit ? '#ffd27a' : '#fff3dd');
      this.damageDealt += dmg; this.hitsLanded++;
      this.hp = Math.min(this.maxHp, this.hp + (kit.heavy ? 1.6 : 0.8)); // tiny lifesteal keeps aggression rewarding
      g.stats.damage += dmg;
      if (this.comboTimer > 0) this.comboHits++; else this.comboHits = 1;
      this.comboTimer = 2.4; this.bestCombo = Math.max(this.bestCombo, this.comboHits); g.stats.bestCombo = Math.max(g.stats.bestCombo, this.comboHits);
      this.score += Math.round(dmg * (crit ? 1.6 : 1) * (1 + this.comboHits * 0.05));
    }
    if (landed > 0) {
      g.hitStop(kit.hitstop + (this.comboIndex === 2 ? 0.025 : 0) + (heavyHit ? 0.015 : 0));
      g.shake((kit.shake + this.comboIndex * 0.05) * (landed > 1 ? 1.35 : 1));
      if (kit.shock && this.comboIndex === 2) {
        g.vfx.ring({ x: this.x + fx * 1.6, z: this.z + fz * 1.6 }, kit.kind === 'ember' ? 0xff7a28 : 0x8fd8ff, 3.6, 0.38, 0.08, 0.8);
        g.audio.shockwave();
      }
    }
  }

  updateVisual(dt, time) {
    const rig = this.rig;
    let mode = 'idle', attackP = 0, poseKind = this.weaponKind, combo = 0;
    if (this.dead) return;
    if (this.state === 'attack') { mode = 'attack'; attackP = this.attackPoseVal; combo = this.comboIndex; }
    else if (this.state === 'dash') mode = 'dash';
    else if (this.state === 'hurt') mode = 'hurt';
    else if (this.celebrating && this.game.state !== 'playing') mode = 'celebrate';
    else if (this.state === 'run') mode = 'run';
    updateRigPose(rig, { mode, t: time + this.index * 1.7, phase: this.phase, moveAmt: mode === 'run' ? this.moveAmt : 0, kind: poseKind, combo, attackP });
    rig.root.position.set(this.x, 0, this.z);
    rig.root.rotation.y = this.yaw;
    rig.root.updateMatrixWorld(true);

    // weapon trail
    const kit = this.kit;
    let trailActive = false;
    if (this.state === 'attack' && kit.trail) {
      const p = this.attackPoseVal;
      trailActive = p > 0.2 && p < 0.68;
    }
    if (trailActive) weaponWorldPoints(rig, _tip, _base); else { _tip.set(this.x, 1.2, this.z); _base.set(this.x, 0.8, this.z); }
    this.trail.update(dt, _tip, _base, trailActive, 1);
  }
}

// ============================== ENEMY ==============================
function drawNameBar(ctx, name, frac, color = '#e2452f') {
  const W = 256, H = 56;
  ctx.clearRect(0, 0, W, H);
  ctx.font = '700 22px "Barlow Condensed", "Arial Narrow", Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(4,5,8,0.9)'; ctx.strokeText(name, W / 2, 17);
  ctx.fillStyle = '#f1e6d2'; ctx.fillText(name, W / 2, 17);
  ctx.fillStyle = 'rgba(5,7,10,0.86)'; ctx.beginPath(); ctx.roundRect(10, 32, W - 20, 16, 4); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1.5; ctx.stroke();
  const w = Math.max(0, (W - 26) * clamp(frac, 0, 1));
  if (w > 1) {
    const g = ctx.createLinearGradient(13, 0, W - 13, 0);
    g.addColorStop(0, '#8f1f1c'); g.addColorStop(1, color);
    ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(13, 35, w, 10, 3); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(14, 35, Math.max(0, w - 2), 2.5);
  }
}

export class Enemy {
  constructor(game, type, round, opts = {}) {
    this.game = game; this.type = type; this.round = round; this.id = ++Enemy._id;
    const info = ENEMY_INFO[type]; this.info = info;
    this.isBoss = type === 'boss';
    this.arch = makeEnemyArchetype(type, Math.random, round);
    if (opts.arch) Object.assign(this.arch, opts.arch);
    this.name = this.arch.name;
    this.weaponKind = this.arch.weapon || 'fists';
    this.wInfo = ENEMY_WEAPONS[this.weaponKind] || ENEMY_WEAPONS.fists;
    this.rig = createRig(this.arch, this.weaponKind);
    game.scene.add(this.rig.root);
    const solo = game.playerCount === 1;
    const roundScale = 1 + Math.max(0, round - 1) * 0.068;
    this.maxHp = Math.round(info.hp * roundScale * (this.isBoss ? (solo ? 0.72 : 1) * (opts.hpMul || 1) : (opts.hpMul || 1)));
    this.hp = this.maxHp;
    // Damage keeps climbing in endless mode but caps at round 13 so late runs stay fair.
    const dmgScale = 1 + Math.min(Math.max(0, round - 1), 12) * 0.05;
    // Base round-scaled damage; the per-weapon multiplier is applied when striking.
    // Round modifiers top out at the round-13 value (+3%) so late endless hits stay fair.
    const modDmg = 1 + Math.min(Math.max(0, (opts.dmgMul || 1) - 1), 0.03);
    this.dmg = info.dmg * dmgScale * modDmg * (solo ? 0.84 : 1);
    this.weaponDmgMul = this.wInfo.dmgMul || 1;
    this.speed = info.speed * (1 + Math.min(round, 6) * 0.018);
    this.radius = info.radius;
    this.scale = this.arch.scale || 1;
    this.hitHeight = 1.8 * this.scale;
    this.x = opts.x ?? 0; this.z = opts.z ?? 0; this.yaw = opts.yaw ?? 0;
    this.state = 'spawn'; this.stateT = 0; this.spawnDur = this.isBoss ? 1.25 : 0.72;
    this.attackCooldown = 0.9 + Math.random() * 0.9; this.specialCd = 3.4;
    this.attackKind = this.weaponKind; this.atkType = 'melee'; this.attackCombo = 0; this.attackP = 0; this.attackT = 0;
    this.windupDur = 0.6; this.strikeDur = 0.18; this.recoverDur = 0.5; this.hitDone = false; this.target = null;
    this.reach = this.wInfo.reach; this.arc = this.wInfo.arc;
    this.kvx = 0; this.kvz = 0; this.burnT = 0; this.burnTick = 0; this.deathT = 0; this.removed = false;
    this.summoned = 0; this.pendingSummon = false; this.specialHpFlags = [false, false];
    this.chargeDirX = 0; this.chargeDirZ = 1; this.chargeT = 0; this.chargeHit = new Set(); this.lastHitT = 0;
    this.phase = Math.random() * 6.28; this.moveAmt = 0; this.orbit = Math.random() < 0.5 ? 1 : -1; this.staggerDur = 0.2; this.lastAttacker = null;
    this.flashT = 0; this._syncTimers = 0;
    this.rig.root.position.set(this.x, -2.0, this.z); this.rig.root.scale.setScalar(this.scale * 0.6);
    this.buildTelegraph();
    if (!this.isBoss) this.buildBar();
    this.poseKind = this.weaponKind;
  }

  buildTelegraph() {
    const g = new THREE.Group(); g.visible = false; this.game.scene.add(g); this.tee = g;
    const col = this.isBoss ? 0xff2a1a : 0xff5a2a;
    this.teeFillMat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    this.teeRingMat = new THREE.MeshBasicMaterial({ color: 0xffb060, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    const fill = new THREE.Mesh(new THREE.CircleGeometry(1, 40), this.teeFillMat); fill.rotation.x = -Math.PI / 2; fill.position.y = 0.065; g.add(fill);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.0, 56), this.teeRingMat); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.075; g.add(ring);
    this.teeFill = fill; this.teeRing = ring;
    // line telegraph
    const lineGeo = new THREE.PlaneGeometry(1, 1); lineGeo.rotateX(Math.PI / 2); lineGeo.translate(0, 0, 0.5);
    this.teeLineMat = new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    this.teeLine = new THREE.Mesh(lineGeo, this.teeLineMat); this.teeLine.position.y = 0.08; this.teeLine.visible = false; g.add(this.teeLine);
  }

  buildBar() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 56;
    const ctx = c.getContext('2d');
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
    const sprite = new THREE.Sprite(mat); sprite.scale.set(this.isBoss ? 2.4 : 1.75, this.isBoss ? 0.52 : 0.38, 1); sprite.renderOrder = 30;
    this.game.scene.add(sprite);
    const frac = 1, name = this.name;
    this.bar = { sprite, tex, ctx, c, draw: (f) => { drawNameBar(ctx, name, f, this.type === 'brute' ? '#ff8a2f' : this.type === 'thrower' ? '#ffb04a' : '#e2452f'); tex.needsUpdate = true; } };
    this.bar.draw(1);
  }

  hideTelegraph() { if (this.tee) this.tee.visible = false; }
  showCircleTelegraph(radius) {
    this.tee.visible = true; this.tee.position.set(this.x, 0, this.z); this.tee.scale.setScalar(1);
    this.teeLine.visible = false; this.teeFill.visible = true; this.teeRing.visible = true;
    this.teeCircles = true; this.teeRadius = radius;
  }
  showLineTelegraph(yaw, width, length) {
    this.tee.visible = true; this.tee.position.set(this.x, 0, this.z); this.tee.scale.setScalar(1);
    this.teeFill.visible = false; this.teeRing.visible = false; this.teeLine.visible = true;
    this.teeLine.rotation.y = yaw; this.teeLine.scale.set(width, 1, length);
  }

  pickTarget() {
    let best = null, bd = 1e9;
    for (const p of this.game.players) {
      if (!p.active || p.dead) continue;
      const d = Math.hypot(p.x - this.x, p.z - this.z) + (p === this.target ? -0.6 : 0);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  startWindup(type, target) {
    this.state = 'windup'; this.stateT = 0; this.atkType = type; this.target = target; this.hitDone = false;
    this.attackCombo = Math.random() < 0.5 ? 0 : 1;
    this.poseKind = this.weaponKind;
    if (type === 'summon') {
      this.windupDur = 1.0; this.strikeDur = 0.26; this.recoverDur = 0.7; this.attackCombo = 0; this.poseKind = 'gavel';
      this.showCircleTelegraph(4.2); this.game.audio.bossRoar();
    } else if (type === 'throw') {
      this.windupDur = this.info.windup; this.strikeDur = 0.14; this.recoverDur = this.info.recover;
      this.hideTelegraph(); this.poseKind = 'throw'; this.game.audio.windup(1.35);
    } else if (type === 'boss_slam') {
      this.windupDur = 1.02; this.strikeDur = 0.22; this.recoverDur = this.info.recover; this.atkRadius = 3.45;
      this.showCircleTelegraph(this.atkRadius); this.game.audio.windup(0.72);
    } else {
      this.windupDur = this.info.windup * this.wInfo.windupMul; this.strikeDur = this.info.strike; this.recoverDur = this.info.recover;
      const telegraphR = this.weaponKind === 'pitchfork' ? 2.6 : Math.max(1.75, this.reach * 0.95);
      this.showCircleTelegraph(telegraphR);
      // For non-boss melee, show a wedge preview using circle scaled small plus directional front? keep circle but slightly smaller
      this.game.audio.windup(this.type === 'brute' ? 0.8 : 1.0 + Math.random() * 0.25);
    }
  }

  startChargeWindup(target) {
    this.state = 'charge_windup'; this.stateT = 0; this.atkType = 'charge'; this.target = target;
    const dx = target.x - this.x, dz = target.z - this.z, d = Math.hypot(dx, dz) || 1;
    this.chargeDirX = dx / d; this.chargeDirZ = dz / d;
    this.chargeYaw = Math.atan2(dx, dz); this.chargeLen = 13.2; this.chargeWidth = 3.1;
    this.showLineTelegraph(this.chargeYaw, this.chargeWidth, this.chargeLen);
    this.attackP = 0.3; this.game.audio.charge();
  }

  updateTelegraph(time) {
    if (!this.tee.visible) return;
    const pulse = 0.5 + 0.5 * Math.sin(time * 20);
    if (this.teeLine.visible) {
      this.teeLineMat.opacity = 0.24 + pulse * 0.15;
      this.tee.position.set(this.x, 0, this.z); this.teeLine.rotation.y = this.chargeYaw;
    } else {
      const r = (this.teeRadius || 2) * (0.94 + 0.06 * pulse);
      this.tee.position.set(this.x, 0, this.z);
      this.teeFill.scale.setScalar(r); this.teeRing.scale.setScalar(r);
      this.teeFillMat.opacity = 0.11 + pulse * 0.08; this.teeRingMat.opacity = 0.65 + pulse * 0.3;
    }
  }

  performStrike(target) {
    const g = this.game;
    if (this.atkType === 'throw') {
      if (target && !target.dead) {
        const sx = this.x + Math.sin(this.yaw) * 0.55, sz = this.z + Math.cos(this.yaw) * 0.55;
        g.projectiles.push(new EnemyProjectile(g, sx, 1.55, sz, target, this.dmg * this.weaponDmgMul, this));
        g.audio.throwBottle();
      }
      return;
    }
    if (this.atkType === 'summon') {
      g.addPendingEnemies(this.isBoss ? 2 : 1, 'summon');
      g.vfx.ring({ x: this.x, z: this.z }, 0xff3a20, 4.6, 0.6, 0.09, 0.9);
      g.vfx.dustBurst({ x: this.x, z: this.z }, { count: 26, radius: 3.2, size: 0.7, alpha: 0.32 });
      g.shake(0.45); g.audio.bossRoar();
      this.summoned++; this.pendingSummon = false;
      return;
    }
    const bossSlam = this.atkType === 'boss_slam';
    const reach = bossSlam ? this.atkRadius : this.reach;
    const arc = bossSlam ? Math.PI * 2 : this.arc;
    const yaw = this.yaw;
    for (const p of g.players) {
      if (!p.active || p.dead) continue;
      const dx = p.x - this.x, dz = p.z - this.z, d = Math.hypot(dx, dz);
      if (d > reach + p.radius) continue;
      if (arc < Math.PI * 1.9) {
        const ang = Math.atan2(dx, dz);
        if (Math.abs(angleDiff(ang, yaw)) > arc / 2 + 0.22) continue;
      }
      const dir = { x: d > 0.01 ? dx / d : Math.sin(yaw), z: d > 0.01 ? dz / d : Math.cos(yaw) };
      p.takeDamage(this.dmg * this.weaponDmgMul, this, dir, bossSlam ? 7.2 : (this.type === 'brute' ? 5.2 : 4.2));
      if (p.dead) { /* handled by game */ }
    }
    if (bossSlam) {
      const fx = this.x + Math.sin(yaw) * 1.5, fz = this.z + Math.cos(yaw) * 1.5;
      g.vfx.ring({ x: this.x, z: this.z }, 0xff3a20, 4.3, 0.46, 0.09, 0.95);
      g.vfx.ring({ x: this.x, z: this.z }, 0xffc27a, 2.6, 0.34, 0.1, 0.8);
      g.vfx.sparks({ x: fx, y: 0.35, z: fz }, { count: 32, colors: [0xff6a2a, 0xffc27a, 0xff3a1a], speed: 8.5, up: 3.4, size: 0.17, flat: true });
      g.vfx.dustBurst({ x: fx, z: fz }, { count: 22, radius: 2.6, size: 0.75, alpha: 0.34 });
      g.audio.shockwave(); g.shake(0.52);
    } else {
      g.audio.swing(this.type === 'brute' || this.weaponKind === 'club' ? 1 : 0.2);
      if (this.type === 'brute' || this.weaponKind === 'club') {
        const fx = this.x + Math.sin(yaw) * (reach * 0.6), fz = this.z + Math.cos(yaw) * (reach * 0.6);
        g.vfx.dustBurst({ x: fx, z: fz }, { count: 6, radius: 0.7, size: 0.35, alpha: 0.22, life: 0.5 });
        if (this.type === 'brute') g.shake(0.16);
      }
    }
  }

  takeDamage(amount, attacker, dir, knock = 3, opts = {}) {
    if (this.removed || this.state === 'dead' || this.state === 'spawn') return false;
    const g = this.game;
    this.hp -= amount; this.lastAttacker = attacker; flashRig(this.rig, 0xff8442, 0.085, 0.42);
    if (opts.burn && !this.isBoss) { this.burnT = Math.max(this.burnT, 2.2); if (this.burnTick <= 0) this.burnTick = 0.45; }
    if (this.hp <= 0) { this.die(attacker); return true; }
    if (this.bar) { this.bar.draw(this.hp / this.maxHp); this.bar.sprite.material.opacity = 1; }
    if (this.isBoss) {
      if (this.summoned === 0 && this.hp <= this.maxHp * 0.66) this.pendingSummon = true;
      else if (this.summoned === 1 && this.hp <= this.maxHp * 0.33) this.pendingSummon = true;
      return true;
    }
    const res = this.info.knockRes;
    if (this.state !== 'charge' && this.state !== 'charge_windup') {
      this.kvx += dir.x * knock * res; this.kvz += dir.z * knock * res;
    }
    if (this.state !== 'charge' && this.state !== 'charge_windup' && this.state !== 'charge_recover') {
      this.hideTelegraph(); this.state = 'stagger'; this.stateT = 0; this.staggerDur = this.info.stagger; this.attackCooldown = Math.max(this.attackCooldown, 0.5);
    }
    return true;
  }

  die(killer) {
    if (this.state === 'dead') return;
    this.state = 'dead'; this.deathT = 0; this.hideTelegraph();
    if (this.bar) this.bar.sprite.visible = false;
    const g = this.game;
    g.audio.death();
    g.vfx.sparks({ x: this.x, y: 1.1 * this.scale, z: this.z }, { count: this.isBoss ? 46 : 16, colors: [0xffc27a, 0xff7a2a, 0xffffff], speed: this.isBoss ? 9 : 5.5, up: 2.6, size: 0.15 });
    g.vfx.dustBurst({ x: this.x, z: this.z }, { count: this.isBoss ? 28 : 10, radius: this.isBoss ? 2.8 : 0.8, size: 0.5, alpha: 0.28 });
    if (this.isBoss) { g.vfx.ring({ x: this.x, z: this.z }, 0xffb060, 6.5, 0.9, 0.1, 0.95); g.vfx.ring({ x: this.x, z: this.z }, 0xff3a20, 4.5, 0.6, 0.12, 0.8); g.shake(0.8); g.audio.bossRoar(); }
    g.onEnemyKilled(this, killer);
  }

  updateBurn(dt, time) {
    if (this.burnT <= 0 || this.state === 'dead' || this.removed) return;
    this.burnT -= dt; this.burnTick -= dt;
    if (Math.random() < dt * 16) this.game.vfx.firePuff({ x: this.x + (Math.random() - 0.5) * 0.5, y: 0.5 + Math.random() * this.hitHeight * 0.8, z: this.z + (Math.random() - 0.5) * 0.5 });
    if (this.burnTick <= 0) {
      this.burnTick = 0.45;
      const dmg = Math.round(4 + this.round * 0.8);
      this.hp -= dmg; flashRig(this.rig, 0xff7a2a, 0.07);
      this.game.addDamage({ x: this.x, y: this.hitHeight + 0.3, z: this.z }, dmg, false, '#ff9a4a', true);
      this.game.stats.damage += dmg;
      if (this.lastAttacker) { this.lastAttacker.damageDealt += dmg; this.lastAttacker.score += dmg; }
      if (this.bar) this.bar.draw(clamp(this.hp / this.maxHp, 0, 1));
      if (this.hp <= 0) this.die(this.lastAttacker);
    }
  }

  update(dt, time) {
    if (this.removed) return;
    updateRigEffects(this.rig, dt, time);
    if (dt <= 0) return;
    const rig = this.rig;
    if (this.state === 'dead') {
      this.deathT += dt;
      applyDeathPose(rig, this.deathT / 0.5);
      rig.root.rotation.y = this.yaw;
      if (this.deathT > 1.05) {
        const sink = clamp((this.deathT - 1.05) / 0.85, 0, 1);
        rig.root.position.y = -sink * 2.4;
        if (sink < 0.6 && Math.random() < dt * 14) this.game.vfx.smokePuff({ x: this.x, y: 0.25, z: this.z }, 0x6f7a85, 0.8);
      }
      if (this.deathT >= 1.95) this.remove();
      return;
    }
    this.updateBurn(dt, time);
    if (this.state === 'dead') return;

    if (this.state === 'spawn') {
      this.stateT += dt;
      const k = clamp(this.stateT / this.spawnDur, 0, 1), e = easeOutCubic(k);
      rig.root.visible = true; rig.root.position.set(this.x, -(1 - e) * 2.1, this.z); rig.root.rotation.y = this.yaw;
      rig.root.scale.setScalar(this.scale * (0.62 + 0.38 * e));
      updateRigPose(rig, { mode: 'spawn', t: time, kind: this.weaponKind });
      if (this.bar) { this.bar.sprite.visible = false; }
      if (Math.random() < dt * 22) this.game.vfx.dustBurst({ x: this.x + (Math.random() - 0.5) * 1.2, z: this.z + (Math.random() - 0.5) * 1.2 }, { count: 1, radius: 0.5, size: 0.45, alpha: 0.22, life: 0.6 });
      if (k >= 1) {
        rig.root.position.y = 0; rig.root.scale.setScalar(this.scale);
        this.state = 'chase'; this.stateT = 0; this.attackCooldown = 0.65 + Math.random() * 0.8;
        this.game.vfx.dustBurst({ x: this.x, z: this.z }, { count: this.isBoss ? 22 : 9, radius: 0.85, size: 0.48, alpha: 0.28 });
        this.game.vfx.ring({ x: this.x, z: this.z }, this.isBoss ? 0xff3a20 : 0xffa050, this.isBoss ? 4.2 : 1.6, this.isBoss ? 0.55 : 0.35, 0.08, 0.65);
        if (this.isBoss) { this.game.audio.bossRoar(); this.game.shake(0.45); }
        if (this.bar) this.bar.sprite.visible = true;
      }
      return;
    }

    rig.root.scale.setScalar(this.scale);
    this.attackCooldown -= dt; this.specialCd -= dt;
    const target = this.pickTarget();
    if (!target) { this.moveAmt = damp(this.moveAmt, 0, 8, dt); this.updateVisual(dt, time, 0); return; }

    // integrate knockback
    if (this.state !== 'charge' && (Math.abs(this.kvx) + Math.abs(this.kvz) > 0.02)) {
      constrain(this.game, this, this.x + this.kvx * dt, this.z + this.kvz * dt, this.radius);
      const kd = Math.exp(-7.5 * dt); this.kvx *= kd; this.kvz *= kd;
    }

    const dx = target.x - this.x, dz = target.z - this.z, dist = Math.hypot(dx, dz);
    let movedSpeed = 0;

    switch (this.state) {
      case 'chase': {
        if (this.isBoss) {
          if (this.pendingSummon) { this.startWindup('summon', target); break; }
          if (this.specialCd <= 0 && dist > 5.2) { this.startChargeWindup(target); break; }
          if (this.attackCooldown <= 0 && dist <= 3.35 + target.radius) { this.startWindup('boss_slam', target); break; }
          const stop = dist <= 2.45 + target.radius;
          movedSpeed = this.steer(target.x, target.z, stop, true, dt, this.speed);
          this.faceToward(target.x, target.z, 4.2, dt);
        } else if (this.type === 'thrower') {
          if (this.attackCooldown <= 0 && dist <= 10.5) { this.startWindup('throw', target); break; }
          let tx = target.x, tz = target.z;
          let sp = this.speed;
          if (dist < 5.4) { const inv = 1 / Math.max(0.1, dist); tx = this.x - dx * inv * 4; tz = this.z - dz * inv * 4; }
          else if (dist > 8.8) { /* chase */ }
          else {
            const inv = 1 / Math.max(0.1, dist);
            tx = this.x + (-dz * inv) * 3 * this.orbit + dx * inv * 0.3; tz = this.z + (dx * inv) * 3 * this.orbit + dz * inv * 0.3; sp = this.speed * 0.75;
          }
          movedSpeed = this.steer(tx, tz, false, true, dt, sp);
          this.faceToward(target.x, target.z, 9, dt);
        } else {
          const atkRange = this.reach + target.radius - 0.12;
          if (this.attackCooldown <= 0 && dist <= atkRange) { this.startWindup('melee', target); break; }
          const stop = dist <= Math.max(1.15, atkRange * 0.72);
          movedSpeed = this.steer(target.x, target.z, stop, true, dt, this.speed);
          this.faceToward(target.x, target.z, 8.5, dt);
        }
        if (movedSpeed > 0.4) { this.phase += dt * (this.isBoss ? 6.4 : this.type === 'brute' ? 7.0 : 9.2) * clamp(movedSpeed / 3.2, 0.5, 1.4); }
        this.moveAmt = damp(this.moveAmt, movedSpeed > 0.4 ? 1 : 0, 9, dt);
        break;
      }
      case 'windup': {
        this.stateT += dt;
        const k = clamp(this.stateT / this.windupDur, 0, 1);
        this.attackP = k * 0.34;
        if (this.atkType === 'melee') this.faceToward(target.x, target.z, this.type === 'brute' ? 1.8 : 3.2, dt);
        else if (this.atkType === 'boss_slam') this.faceToward(target.x, target.z, 2.0, dt);
        else if (this.atkType === 'throw') this.faceToward(target.x, target.z, 4.2, dt);
        this.moveAmt = damp(this.moveAmt, 0, 12, dt);
        this.updateTelegraph(time);
        if (k >= 1) {
          if (this.atkType === 'throw' || this.atkType === 'summon') { this.hideTelegraph(); }
          this.state = 'strike'; this.stateT = 0;
          this.performStrike(target);
        }
        break;
      }
      case 'strike': {
        this.stateT += dt;
        const k = clamp(this.stateT / this.strikeDur, 0, 1);
        this.attackP = 0.34 + k * 0.3;
        if (k >= 1) { this.state = 'recover'; this.stateT = 0; this.hideTelegraph(); }
        break;
      }
      case 'recover': {
        this.stateT += dt;
        const k = clamp(this.stateT / this.recoverDur, 0, 1);
        this.attackP = 0.64 + k * 0.36;
        if (k >= 1) {
          this.state = 'chase'; this.stateT = 0;
          this.attackCooldown = this.info.cooldown * (0.82 + Math.random() * 0.36);
          if (this.isBoss && this.atkType === 'boss_slam') { this.attackCooldown *= 0.85; }
        }
        break;
      }
      case 'stagger': {
        this.stateT += dt; this.moveAmt = damp(this.moveAmt, 0, 10, dt);
        if (this.stateT >= this.staggerDur) { this.state = 'chase'; this.stateT = 0; }
        break;
      }
      case 'charge_windup': {
        this.stateT += dt;
        const k = clamp(this.stateT / 0.9, 0, 1);
        this.attackP = k * 0.34; this.yaw = this.chargeYaw; this.moveAmt = 0;
        this.updateTelegraph(time);
        if (k >= 1) {
          this.hideTelegraph(); this.state = 'charge'; this.stateT = 0; this.chargeT = 0; this.chargeHit.clear();
          this.chargeX0 = this.x; this.chargeZ0 = this.z;
          this.game.audio.bossRoar();
        }
        break;
      }
      case 'charge': {
        this.chargeT += dt; this.stateT += dt;
        const beforeX = this.x, beforeZ = this.z;
        const sp = 16.5;
        constrain(this.game, this, this.x + this.chargeDirX * sp * dt, this.z + this.chargeDirZ * sp * dt, this.radius);
        this.phase += dt * 17; this.moveAmt = 1;
        for (const p of this.game.players) {
          if (!p.active || p.dead || this.chargeHit.has(p)) continue;
          if (Math.hypot(p.x - this.x, p.z - this.z) < this.radius + p.radius + 0.25) {
            this.chargeHit.add(p);
            p.takeDamage(this.dmg * this.weaponDmgMul * 1.05, this, { x: this.chargeDirX, z: this.chargeDirZ }, 9.5);
            this.game.vfx.sparks({ x: p.x, y: 1.1, z: p.z }, { count: 16, colors: [0xffc27a, 0xff5a2a], speed: 6.5, up: 2.4 });
          }
        }
        if (Math.random() < dt * 34) {
          this.game.vfx.dustBurst({ x: this.x, z: this.z }, { count: 1, radius: 0.9, size: 0.55, alpha: 0.25, life: 0.55 });
          this.game.vfx.sparks({ x: this.x, y: 0.2, z: this.z }, { count: 2, colors: [0xffb060, 0xff6a2a], speed: 2.2, up: 1.2, flat: true, size: 0.11 });
        }
        this.game.shake(0.045);
        const travel = Math.hypot(this.x - beforeX, this.z - beforeZ);
        if (this.chargeT >= 0.64 || travel < sp * dt * 0.45) {
          this.state = 'charge_recover'; this.stateT = 0;
          this.attackCooldown = 1.2; this.specialCd = 5.2 + Math.random() * 1.4;
          this.game.vfx.dustBurst({ x: this.x, z: this.z }, { count: 16, radius: 1.8, size: 0.6, alpha: 0.3 });
          this.game.shake(0.2);
        }
        break;
      }
      case 'charge_recover': {
        this.stateT += dt; this.moveAmt = damp(this.moveAmt, 0, 8, dt);
        if (this.stateT >= 0.9) { this.state = 'chase'; this.stateT = 0; }
        break;
      }
    }
    this.updateVisual(dt, time, movedSpeed);
  }

  steer(tx, tz, stop, avoidPlayers, dt, speed) {
    const dx = tx - this.x, dz = tz - this.z, dist = Math.hypot(dx, dz);
    let vx = 0, vz = 0;
    if (dist > 0.05 && !(stop && dist < 0.2)) {
      const s = stop ? clamp((dist - 0.1) / 0.8, 0, 1) : 1;
      vx = dx / dist * s; vz = dz / dist * s;
    }
    // separation from other enemies
    for (const o of this.game.enemies) {
      if (o === this || o.removed || o.state === 'dead' || o.state === 'spawn') continue;
      const ox = this.x - o.x, oz = this.z - o.z, min = (this.radius + o.radius) * 1.35;
      const d = Math.hypot(ox, oz);
      if (d < min && d > 0.001) { const push = (1 - d / min) * 1.3; vx += ox / d * push; vz += oz / d * push; }
    }
    if (avoidPlayers) {
      for (const p of this.game.players) {
        if (!p.active || p.dead) continue;
        const ox = this.x - p.x, oz = this.z - p.z, min = this.radius + p.radius + 0.15, d = Math.hypot(ox, oz);
        if (d < min && d > 0.001) { const push = (1 - d / min) * 1.4; vx += ox / d * push; vz += oz / d * push; }
      }
    }
    // keep away from arena edge unless target is there
    const dc = Math.hypot(this.x, this.z);
    if (dc > this.game.arenaR - 3.4) { vx -= this.x / dc * 0.9; vz -= this.z / dc * 0.9; }
    const vl = Math.hypot(vx, vz);
    if (vl < 0.05) return 0;
    const maxV = Math.max(1, vl);
    if (vl > 1.0) { vx /= vl; vz /= vl; }
    const ox = this.x, oz = this.z;
    constrain(this.game, this, this.x + vx * speed * dt, this.z + vz * speed * dt, this.radius);
    return Math.hypot(this.x - ox, this.z - oz) / Math.max(dt, 0.0001);
  }

  faceToward(tx, tz, rate, dt) {
    const desired = Math.atan2(tx - this.x, tz - this.z);
    const diff = angleDiff(desired, this.yaw);
    this.yaw += clamp(diff, -rate * dt, rate * dt);
  }

  updateVisual(dt, time, movedSpeed = 0) {
    const rig = this.rig;
    let mode = 'idle', attackP = 0, combo = 0, kind = this.weaponKind;
    if (this.state === 'chase') {
      mode = this.moveAmt > 0.05 || movedSpeed > 0.4 ? 'run' : 'idle';
    } else if (this.state === 'spawn') {
      mode = 'spawn';
    } else if (this.state === 'stagger' || this.state === 'charge_recover') {
      mode = this.state === 'stagger' ? 'hurt' : 'idle';
    } else if (this.state === 'windup' || this.state === 'strike' || this.state === 'recover') {
      mode = 'attack'; attackP = this.attackP; combo = this.attackCombo; kind = this.poseKind === 'throw' || this.poseKind === 'gavel' ? this.poseKind : this.weaponKind;
      if (this.atkType === 'summon') { kind = 'gavel'; combo = 0; }
    } else if (this.state === 'charge_windup') {
      mode = 'attack'; attackP = 0.3; combo = 1; kind = 'gavel';
    } else if (this.state === 'charge') {
      mode = 'charge';
    }
    const lookYaw = this.target ? clamp(angleDiff(Math.atan2(this.target.x - this.x, this.target.z - this.z), this.yaw), -0.45, 0.45) : 0;
    updateRigPose(rig, { mode, t: time + this.phase * 0.3, phase: this.phase, moveAmt: mode === 'run' || mode === 'charge' ? Math.max(0.35, this.moveAmt) : 0, kind, combo, attackP, lookYaw });
    rig.root.position.set(this.x, 0, this.z);
    rig.root.rotation.y = this.yaw;
    if (this.tee && this.tee.visible) { this.tee.position.set(this.x, 0, this.z); }
    if (this.bar) {
      const b = this.bar.sprite; b.visible = this.state !== 'spawn' && this.state !== 'dead' && !this.removed;
      const s = this.isBoss ? 2.7 : 1.0 + (this.scale - 1) * 0.8;
      b.position.set(this.x, this.hitHeight + 0.42 + Math.sin(time * 2 + this.id) * 0.025, this.z);
      b.scale.set(1.75 * s, 0.38 * s, 1);
    }
  }

  remove() {
    if (this.removed) return;
    this.removed = true;
    this.game.scene.remove(this.rig.root);
    this.rig.dispose();
    if (this.bar) { this.game.scene.remove(this.bar.sprite); this.bar.sprite.material.map.dispose(); this.bar.sprite.material.dispose(); }
    if (this.tee) { this.game.scene.remove(this.tee); this.tee.traverse(o => { if (o.isMesh) { o.geometry.dispose(); if (o.material) o.material.dispose(); } }); }
    this.rig = { root: new THREE.Group() }; // neutralized
  }
}
Enemy._id = 0;

// ============================== PROJECTILE ==============================
export class EnemyProjectile {
  constructor(game, x, y, z, target, dmg, owner) {
    this.game = game; this.dmg = dmg; this.owner = owner; this.target = target; this.splash = 2.0; this.destroyed = false; this.life = 0;
    this.x = x; this.y = y; this.z = z;
    const tx = target.x + (target.velX || 0) * 0.22, tz = target.z + (target.velZ || 0) * 0.22;
    const dx = tx - x, dz = tz - z, dist = Math.hypot(dx, dz);
    const speed = 11.0, t = Math.max(0.25, dist / speed);
    this.vx = dx / t; this.vz = dz / t; this.vy = (0.6 - this.y + 0.5 * 11.5 * t * t) / t; this.g = 11.5;
    this.group = new THREE.Group();
    const bottle = createWeapon('bottle'); bottle.scale.setScalar(1.15); this.group.add(bottle);
    const flameMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.2, 0.3), toneMapped: false });
    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), flameMat); flame.position.y = 0.55; this.group.add(flame);
    const halo = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff6a1a, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false })); halo.position.y = 0.55; this.group.add(halo);
    this.group.position.set(x, y, z); this.group.rotation.set(0.6, 0, 0.4);
    game.scene.add(this.group);
    this.emitAcc = 0;
  }

  update(dt) {
    if (this.destroyed) return;
    this.life += dt;
    this.vy -= this.g * dt;
    this.x += this.vx * dt; this.y += this.vy * dt; this.z += this.vz * dt;
    this.group.position.set(this.x, this.y, this.z);
    this.group.rotation.x += dt * 8; this.group.rotation.z += dt * 5;
    this.emitAcc += dt;
    if (this.emitAcc > 0.035) { this.emitAcc = 0; this.game.vfx.firePuff({ x: this.x, y: this.y + 0.2, z: this.z }); }
    // direct hit
    for (const p of this.game.players) {
      if (!p.active || p.dead) continue;
      if (Math.hypot(p.x - this.x, p.z - this.z) < 0.95 && this.y > 0.2 && this.y < 2.2) {
        const d = Math.hypot(p.x - this.x, p.z - this.z) || 1;
        p.takeDamage(this.dmg, this.owner, { x: (p.x - this.x) / d, z: (p.z - this.z) / d }, 5.0);
        this.explode(); return;
      }
    }
    if (this.y <= 0.22 || Math.hypot(this.x, this.z) > this.game.arenaR + 2.5 || this.life > 3) this.explode();
  }

  explode() {
    if (this.destroyed) return;
    this.destroyed = true;
    const g = this.game;
    g.scene.remove(this.group);
    this.group.traverse(o => { if (o.isMesh) { o.geometry.dispose(); if (o.material) o.material.dispose(); } });
    g.vfx.ring({ x: this.x, z: this.z }, 0xff7a28, this.splash + 0.3, 0.32, 0.08, 0.8);
    g.vfx.sparks({ x: this.x, y: Math.max(0.25, this.y), z: this.z }, { count: 28, colors: [0xff6a1a, 0xffc060, 0xff3a10], speed: 7, up: 2.8, size: 0.16 });
    g.vfx.dustBurst({ x: this.x, z: this.z }, { count: 12, radius: 1.2, size: 0.55, alpha: 0.28 });
    g.audio.glass(); g.audio.hit(0.8); g.shake(0.22);
    for (const p of g.players) {
      if (!p.active || p.dead) continue;
      const d = Math.hypot(p.x - this.x, p.z - this.z);
      if (d < this.splash) {
        const dir = { x: (p.x - this.x) / (d || 1), z: (p.z - this.z) / (d || 1) };
        p.takeDamage(this.dmg * 0.62, this.owner, dir, 4.4);
      }
    }
  }
}
