// Poses, hit flashes and weapon anchoring for every rig (see rigModel.js).
export function flashRig(rig, color = 0xffe2b0, dur = 0.11, power = 0.85) {
  if (rig._flashT > 0) return;
  rig._flashT = dur; rig._flashMax = dur;
  rig._flashSaved = rig.materials.map(m => ({ m, e: m.emissive.getHex(), i: m.emissiveIntensity }));
  for (const m of rig.materials) { m.emissive.setHex(color); m.emissiveIntensity = Math.max(power, m.userData.baseIntensity || 0); }
}
export function updateRigEffects(rig, dt, t) {
  if (rig._flashT > 0) {
    rig._flashT -= dt;
    if (rig._flashT <= 0 && rig._flashSaved) {
      for (const s of rig._flashSaved) { s.m.emissive.setHex(s.e); s.m.emissiveIntensity = s.i; }
      rig._flashSaved = null;
    }
  }
  if (rig.scarfTails) rig.scarfTails.forEach((tg, i) => { tg.rotation.z = tg.userData.baseZ + Math.sin(t * 2.4 + i * 1.2) * 0.1; tg.rotation.x = 0.18 + Math.sin(t * 3.1 + i) * 0.12; });
  if (rig.braid) rig.braid.rotation.z = Math.sin(t * 2.2) * 0.08;
}

export function weaponWorldPoints(rig, outTip, outBase) {
  rig.socket.localToWorld(outTip.copy(rig.weaponTipLocal));
  rig.socket.localToWorld(outBase.copy(rig.weaponBaseLocal));
}

// ---------- Pose system ----------
export function guardPose(kind = 'fists') {
  const g = {
    bodyY: 0, bodyRotZ: 0, torsoX: 0.06, torsoY: 0.09, torsoZ: 0, headX: -0.03, headY: -0.06, headZ: 0,
    armLx: -0.45, armLy: 0, armLz: -0.2, elbowLx: -1.15, armRx: -0.5, armRy: 0, armRz: 0.16, elbowRx: -1.05,
    legLx: -0.17, legLz: -0.07, kneeLx: 0.24, legRx: 0.16, legRz: 0.08, kneeRx: 0.18, blade: 0.95,
  };
  if (kind === 'fists' || kind === 'bottle') return { ...g, armLx: -0.52, armLz: -0.16, elbowLx: -1.42, armRx: -0.52, armRz: 0.16, elbowRx: -1.42, torsoY: 0.04, headY: -0.03, blade: 0, legLx: -0.12, legRx: 0.12, legLz: -0.09, legRz: 0.09 };
  if (kind === 'spear' || kind === 'pitchfork') return { ...g, armRx: -0.35, armRz: 0.26, elbowRx: -1.25, armLx: -0.58, armLz: -0.4, elbowLx: -1.4, blade: 1.44, torsoY: 0.24, headY: -0.19 };
  if (kind === 'hammer' || kind === 'gavel') return { ...g, armRx: -0.42, armRz: 0.2, elbowRx: -1.15, blade: 0.98, armLx: -0.5, armLz: -0.26, elbowLx: -1.2 };
  return g;
}
const K = (p, o = {}) => ({ p, ...o });
const ATTACKS = {
  fists: [
    [K(0), K(0.24, { torsoY: -0.5, armRx: 0.05, armRz: 0.25, elbowRx: -1.6 }), K(0.44, { torsoY: 0.52, torsoX: 0.16, armRx: -1.55, armRz: 0.22, elbowRx: -0.12, armLx: -0.55, elbowLx: -1.35, bodyY: -0.02, legLx: -0.28, legRx: 0.24, kneeLx: 0.3 }), K(0.58, { torsoY: 0.46, armRx: -1.4, elbowRx: -0.25, armLx: -0.5, armLz: -0.15, elbowLx: -1.4, legLx: -0.25, legRx: 0.2 }), K(1)],
    [K(0), K(0.24, { torsoY: 0.55, armLx: 0.2, armLz: 0.55, elbowLx: -1.5 }), K(0.45, { torsoY: -0.58, torsoX: 0.14, armLx: -1.5, armLz: -0.5, elbowLx: -0.28, armRx: -0.45, elbowRx: -1.35, legRx: 0.28, legLx: -0.25, kneeRx: 0.28, bodyY: -0.02 }), K(0.6, { torsoY: -0.45, armLx: -1.25, armLz: -0.35, elbowLx: -0.45 }), K(1)],
    [K(0), K(0.26, { torsoY: -0.75, torsoX: 0.22, bodyY: -0.12, armRx: 0.35, elbowRx: -1.75, armLx: -0.6, elbowLx: -1.2, kneeLx: 0.45, kneeRx: 0.4 }), K(0.46, { torsoY: 0.55, torsoX: -0.12, bodyY: 0.08, armRx: -2.3, armRz: 0.35, elbowRx: -0.5, armLx: -0.3, elbowLx: -1.2, kneeLx: 0.1, kneeRx: 0.1 }), K(0.64, { torsoY: 0.42, bodyY: 0.04, armRx: -2.1, elbowRx: -0.7 }), K(1)],
  ],
  wood: [
    [K(0), K(0.26, { torsoY: -0.86, torsoX: -0.1, armRx: -0.55, armRz: -0.05, elbowRx: -1.75, blade: 2.5, armLx: -0.75, armLz: -0.25, elbowLx: -1.15, bodyY: 0.02, legLx: -0.2, legRx: 0.22 }), K(0.44, { torsoY: 0.72, torsoX: 0.24, armRx: -1.45, armRz: 0.35, elbowRx: -0.22, blade: 1.3, armLx: -0.3, elbowLx: -1.3, bodyY: -0.03, legLx: -0.34, legRx: 0.28, kneeLx: 0.34 }), K(0.6, { torsoY: 0.86, torsoX: 0.3, armRx: -1.1, armRz: 0.3, elbowRx: -0.25, blade: 2.3, armLx: -0.25, elbowLx: -1.35, bodyY: -0.03 }), K(1)],
    [K(0), K(0.25, { torsoY: 0.9, torsoX: 0.08, armRx: -0.95, armRz: -0.45, elbowRx: -1.35, blade: 1.25, armLx: -0.2, armLz: 0.25, elbowLx: -1.3, legRx: 0.24 }), K(0.43, { torsoY: -0.82, torsoX: 0.18, armRx: -1.35, armRz: 0.75, elbowRx: -0.2, blade: 1.55, armLx: -0.55, armLz: -0.4, elbowLx: -1.2, legLx: -0.3, legRx: 0.25, kneeLx: 0.3 }), K(0.58, { torsoY: -0.95, armRx: -1.1, armRz: 0.85, elbowRx: -0.3, blade: 1.9, armLx: -0.45 }), K(1)],
    [K(0), K(0.27, { torsoY: -0.35, torsoX: -0.22, bodyY: 0.08, armRx: -2.45, armRz: 0.15, elbowRx: -0.6, blade: 2.95, armLx: -1.2, armLz: -0.5, elbowLx: -0.7, legLx: -0.24, legRx: 0.25, kneeLx: 0.25 }), K(0.47, { torsoY: 0.35, torsoX: 0.42, bodyY: -0.09, armRx: -1.15, armRz: 0.15, elbowRx: -0.12, blade: 2.05, armLx: -0.2, armLz: -0.3, elbowLx: -1.2, legLx: -0.42, legRx: 0.34, kneeLx: 0.5, kneeRx: 0.35 }), K(0.64, { torsoY: 0.42, torsoX: 0.48, bodyY: -0.07, armRx: -0.95, elbowRx: -0.15, blade: 2.45, armLx: -0.2, elbowLx: -1.35 }), K(1)],
  ],
  axe: [
    [K(0), K(0.3, { torsoY: -1.0, torsoX: -0.05, bodyY: 0.03, armRx: -0.75, armRz: -0.35, elbowRx: -1.5, blade: 1.5, armLx: -0.8, elbowLx: -1.1, legLx: -0.2, legRx: 0.24 }), K(0.48, { torsoY: 0.9, torsoX: 0.26, bodyY: -0.06, armRx: -1.35, armRz: 0.65, elbowRx: -0.18, blade: 1.5, armLx: -0.25, armLz: -0.45, elbowLx: -1.3, legLx: -0.36, legRx: 0.3, kneeLx: 0.38 }), K(0.66, { torsoY: 1.02, torsoX: 0.3, armRx: -1.05, armRz: 0.5, elbowRx: -0.25, blade: 2.25, armLx: -0.2 }), K(1)],
    [K(0), K(0.3, { torsoY: 0.2, torsoX: -0.22, bodyY: 0.07, armRx: -2.5, armRz: 0.1, elbowRx: -0.5, blade: 3.05, armLx: -1.3, armLz: -0.45, elbowLx: -0.7 }), K(0.5, { torsoY: 0.25, torsoX: 0.44, bodyY: -0.1, armRx: -1.05, armRz: 0.2, elbowRx: -0.12, blade: 1.95, armLx: -0.25, armLz: -0.4, elbowLx: -1.25, legLx: -0.4, legRx: 0.34, kneeLx: 0.5, kneeRx: 0.3 }), K(0.68, { torsoY: 0.3, torsoX: 0.4, bodyY: -0.08, armRx: -0.95, elbowRx: -0.2, blade: 2.35 }), K(1)],
    [K(0), K(0.28, { torsoY: -1.25, torsoX: 0.05, bodyY: 0.02, armRx: -0.8, armRz: -0.6, elbowRx: -1.25, blade: 1.45, armLx: -0.3, armLz: 0.6, elbowLx: -1.2 }), K(0.46, { torsoY: 0.2, torsoX: 0.2, armRx: -1.4, armRz: 0.3, elbowRx: -0.15, blade: 1.5, bodyY: -0.05, legLx: -0.35, legRx: 0.32 }), K(0.6, { torsoY: 1.35, torsoX: 0.25, armRx: -1.25, armRz: 0.8, elbowRx: -0.2, blade: 1.75, armLx: -0.3, armLz: 0.4 }), K(0.74, { torsoY: 1.25, torsoX: 0.18, armRx: -1.0, armRz: 0.5, elbowRx: -0.3, blade: 2.2 }), K(1)],
  ],
  spear: [
    [K(0), K(0.25, { torsoY: -0.4, torsoX: -0.04, armRx: -0.2, armRz: 0.3, elbowRx: -1.85, blade: 1.5, armLx: -0.3, armLz: -0.35, elbowLx: -1.55, bodyY: 0.02 }), K(0.42, { torsoY: 0.35, torsoX: 0.22, armRx: -1.42, armRz: 0.28, elbowRx: -0.08, blade: 1.55, armLx: -0.45, armLz: -0.25, elbowLx: -1.6, bodyY: -0.04, legLx: -0.42, legRx: 0.3, kneeLx: 0.4 }), K(0.6, { torsoY: 0.3, torsoX: 0.18, armRx: -1.25, elbowRx: -0.3, blade: 1.55 }), K(1)],
    [K(0), K(0.25, { torsoY: -0.45, torsoX: -0.06, armRx: -0.25, armRz: 0.3, elbowRx: -1.75, blade: 1.56, armLx: -0.25, armLz: -0.3, elbowLx: -1.5, bodyY: 0.03 }), K(0.42, { torsoY: 0.4, torsoX: 0.26, armRx: -1.4, armRz: 0.24, elbowRx: -0.1, blade: 1.66, armLx: -0.5, armLz: -0.22, elbowLx: -1.55, bodyY: -0.04, legLx: -0.45, legRx: 0.33, kneeLx: 0.44 }), K(0.6, { torsoY: 0.35, torsoX: 0.2, armRx: -1.2, elbowRx: -0.32, blade: 1.66 }), K(1)],
    [K(0), K(0.28, { torsoY: -0.5, torsoX: -0.02, armRx: -0.1, armRz: 0.3, elbowRx: -2.0, blade: 1.5, armLx: -0.2, elbowLx: -1.6, bodyY: -0.02, legLx: -0.1, legRx: 0.2 }), K(0.46, { torsoY: 0.42, torsoX: 0.36, armRx: -1.55, armRz: 0.25, elbowRx: -0.05, blade: 1.58, armLx: -0.6, armLz: -0.35, elbowLx: -1.5, bodyY: -0.08, legLx: -0.58, legRx: 0.38, kneeLx: 0.58, kneeRx: 0.28 }), K(0.64, { torsoY: 0.36, torsoX: 0.3, armRx: -1.35, elbowRx: -0.25, blade: 1.58, bodyY: -0.06, legLx: -0.5, legRx: 0.34, kneeLx: 0.5 }), K(1)],
  ],
  hammer: [
    [K(0), K(0.32, { torsoX: -0.22, torsoY: 0.15, bodyY: 0.06, armRx: -2.55, armRz: 0.15, elbowRx: -0.45, blade: 3.0, armLx: -1.45, armLz: -0.45, elbowLx: -0.75, legLx: -0.18, legRx: 0.22, kneeLx: 0.2 }), K(0.52, { torsoX: 0.5, torsoY: 0.15, bodyY: -0.12, armRx: -1.0, armRz: 0.15, elbowRx: -0.1, blade: 2.0, armLx: -0.25, armLz: -0.4, elbowLx: -1.2, legLx: -0.42, legRx: 0.36, kneeLx: 0.55, kneeRx: 0.35 }), K(0.7, { torsoX: 0.46, bodyY: -0.1, armRx: -0.92, elbowRx: -0.18, blade: 2.25 }), K(1)],
    [K(0), K(0.32, { torsoY: -1.0, torsoX: 0.02, armRx: -0.7, armRz: -0.55, elbowRx: -1.35, blade: 1.5, armLx: -0.4, elbowLx: -1.3, bodyY: 0.02 }), K(0.5, { torsoY: 0.95, torsoX: 0.32, bodyY: -0.08, armRx: -1.38, armRz: 0.55, elbowRx: -0.15, blade: 1.55, legLx: -0.34, legRx: 0.3, kneeLx: 0.4 }), K(0.66, { torsoY: 1.05, torsoX: 0.3, armRx: -1.05, elbowRx: -0.25, blade: 2.3 }), K(1)],
    [K(0), K(0.3, { torsoY: 1.05, torsoX: 0.0, bodyY: 0.04, armRx: -0.8, armRz: 0.7, elbowRx: -1.25, blade: 1.45, armLx: -0.3, armLz: -0.4, elbowLx: -1.2 }), K(0.48, { torsoY: -0.7, torsoX: 0.25, bodyY: -0.06, armRx: -1.3, armRz: 0.45, elbowRx: -0.15, blade: 1.5, legLx: -0.35, legRx: 0.3, kneeLx: 0.4 }), K(0.64, { torsoY: -0.9, torsoX: 0.52, bodyY: -0.14, armRx: -1.0, elbowRx: -0.1, blade: 2.15, legLx: -0.44, kneeLx: 0.55 }), K(1)],
  ],
  throw: [
    [K(0), K(0.3, { torsoY: -0.7, torsoX: -0.12, armRx: -2.3, armRz: 0.2, elbowRx: -1.1, blade: 2.4, armLx: -1.0, armLz: -0.3, elbowLx: -1.2, bodyY: 0.04, legLx: -0.2, legRx: 0.24 }), K(0.48, { torsoY: 0.5, torsoX: 0.28, armRx: -1.45, armRz: 0.22, elbowRx: -0.1, blade: 1.1, armLx: 0.25, armLz: -0.2, elbowLx: -0.8, bodyY: -0.04, legLx: -0.32, legRx: 0.28, kneeLx: 0.34 }), K(0.66, { torsoY: 0.42, torsoX: 0.2, armRx: -1.0, armRz: 0.25, elbowRx: -0.35, blade: 1.0 }), K(1)],
  ],
};
ATTACKS.ember = ATTACKS.wood;
ATTACKS.club = ATTACKS.wood;
ATTACKS.cleaver = ATTACKS.wood;
ATTACKS.pitchfork = ATTACKS.spear;
ATTACKS.gavel = ATTACKS.hammer;

function lerp(a, b, t) { return a + (b - a) * t; }
function ease(t) { return t * t * (3 - 2 * t); }

export function attackPose(kind, combo, p) {
  const arr = ATTACKS[kind] || ATTACKS.fists;
  const raw = arr[((combo % arr.length) + arr.length) % arr.length];
  const base = guardPose(kind);
  const keys = raw.map(k => ({ ...base, ...k }));
  p = Math.max(0, Math.min(1, p));
  let a = keys[0], b = keys[keys.length - 1];
  for (let i = 0; i < keys.length - 1; i++) if (p >= keys[i].p && p <= keys[i + 1].p) { a = keys[i]; b = keys[i + 1]; break; }
  const span = Math.max(0.0001, b.p - a.p);
  const t = ease(Math.max(0, Math.min(1, (p - a.p) / span)));
  const out = {};
  for (const key in a) if (typeof a[key] === 'number') out[key] = lerp(a[key], b[key] ?? a[key], t);
  return out;
}

export function applyPose(rig, v) {
  rig.body.position.set(0, v.bodyY || 0, 0);
  rig.body.rotation.set(0, 0, v.bodyRotZ || 0);
  rig.hips.rotation.set(0, v.hipsRotY || 0, 0);
  rig.torso.rotation.set(v.torsoX || 0, v.torsoY || 0, v.torsoZ || 0);
  rig.head.rotation.set(v.headX || 0, v.headY || 0, v.headZ || 0);
  rig.armL.rotation.set(v.armLx || 0, v.armLy || 0, v.armLz || 0);
  rig.elbowL.rotation.x = v.elbowLx || 0;
  rig.armR.rotation.set(v.armRx || 0, v.armRy || 0, v.armRz || 0);
  rig.elbowR.rotation.x = v.elbowRx || 0;
  rig.legL.rotation.set(v.legLx || 0, 0, v.legLz || 0);
  rig.kneeL.rotation.x = v.kneeLx || 0;
  rig.legR.rotation.set(v.legRx || 0, 0, v.legRz || 0);
  rig.kneeR.rotation.x = v.kneeRx || 0;
  if (rig.weapon) { rig.socket.rotation.x = (v.blade || 0) - (v.armRx || 0) - (v.elbowRx || 0); rig.socket.rotation.z = 0; rig.socket.rotation.y = 0; }
  else rig.socket.rotation.set(0, 0, 0);
}

// state: { mode, t, phase, moveAmt, kind, combo, attackP, charge }
export function updateRigPose(rig, s) {
  const kind = s.kind || rig.weaponKind || 'fists';
  const t = s.t || 0;
  let v = guardPose(kind);
  const breath = Math.sin(t * 2.1);
  v.bodyY = breath * 0.012;
  v.torsoX += breath * 0.018;
  v.headX += Math.sin(t * 1.3) * 0.025;

  const m = s.mode || 'idle';
  if (m === 'attack') {
    v = attackPose(kind, s.combo || 0, s.attackP ?? 0);
    applyPose(rig, v); return;
  }
  if (m === 'celebrate') {
    v.armLx = -2.7; v.armLz = -0.35; v.elbowLx = -0.25; v.armRx = -2.7; v.armRz = 0.35; v.elbowRx = -0.25;
    v.blade = 2.9; v.torsoX = -0.08; v.headX = -0.25; v.bodyY = Math.sin(t * 7) * 0.04;
    v.legLx = -0.05; v.legRx = 0.05; v.kneeLx = 0.05; v.kneeRx = 0.05;
    applyPose(rig, v); return;
  }
  if (m === 'hurt') {
    v.torsoX = -0.3; v.torsoY = 0.25; v.bodyY = -0.03; v.headX = -0.25; v.headZ = 0.25;
    v.armLx = 0.15; v.armLz = -0.65; v.elbowLx = -0.55; v.armRx = -0.2; v.armRz = 0.65; v.elbowRx = -0.65;
    v.blade = 1.3; v.legLx = -0.3; v.legRx = 0.25; v.kneeLx = 0.45; v.kneeRx = 0.35;
    applyPose(rig, v); return;
  }
  if (m === 'dash') {
    v.torsoX = 0.62; v.torsoY = 0; v.headX = -0.35; v.bodyY = -0.08;
    v.armLx = 0.65; v.armLz = -0.4; v.elbowLx = -0.35; v.armRx = 0.55; v.armRz = 0.45; v.elbowRx = -0.35; v.blade = 1.2;
    v.legLx = -0.8; v.legRx = 0.65; v.kneeLx = 0.55; v.kneeRx = 0.5;
    applyPose(rig, v); return;
  }
  if (m === 'spawn') {
    v.torsoX = 0.2; v.headX = 0.1; v.armLx = -0.2; v.armLz = -0.7; v.elbowLx = -0.5; v.armRx = -0.2; v.armRz = 0.7; v.elbowRx = -0.5;
    applyPose(rig, v); return;
  }

  // locomotion blend
  const mv = s.moveAmt || 0;
  if (mv > 0.01) {
    const ph = s.phase || 0, sw = Math.sin(ph);
    const charge = m === 'charge';
    v.bodyY += Math.abs(Math.sin(ph)) * 0.055 * mv;
    v.torsoX += (charge ? 0.42 : 0.11) * mv;
    v.torsoY += sw * (charge ? 0.16 : 0.11) * mv;
    v.hipsRotY = -sw * 0.07 * mv;
    v.headX -= (charge ? 0.24 : 0.06) * mv;
    v.headY -= v.torsoY * 0.55;
    v.legLx = lerp(v.legLx, sw * 0.84, mv);
    v.legRx = lerp(v.legRx, -sw * 0.84, mv);
    v.kneeLx = lerp(v.kneeLx, Math.max(0, -Math.sin(ph - 0.55)) * 1.12 * mv + 0.08, mv);
    v.kneeRx = lerp(v.kneeRx, Math.max(0, Math.sin(ph - 0.55)) * 1.12 * mv + 0.08, mv);
    if (kind === 'fists' || kind === 'bottle') {
      v.armLx += sw * 0.5 * mv; v.armRx += -sw * 0.5 * mv;
      v.elbowLx -= 0.15 * mv; v.elbowRx -= 0.15 * mv;
    } else if (kind === 'spear' || kind === 'pitchfork') {
      v.armRx += sw * 0.14 * mv; v.armLx += sw * 0.28 * mv; v.blade = 1.48 + Math.sin(ph * 2) * 0.03;
    } else {
      v.armRx += sw * 0.22 * mv; v.armLx += sw * 0.52 * mv;
      v.blade = (charge ? 1.35 : 0.98) + Math.sin(ph * 2) * 0.04;
    }
  }
  applyPose(rig, v);
}

export function applyDeathPose(rig, k) {
  const e = ease(Math.min(1, Math.max(0, k)));
  rig.body.rotation.x = -e * 1.42;
  rig.body.rotation.z = e * 0.16;
  rig.body.position.y = e * 0.16;
  rig.torso.rotation.x = -0.12 * e;
  rig.armL.rotation.set(-0.4 * e, 0, -0.75 * e);
  rig.armR.rotation.set(-0.2 * e, 0, 0.7 * e);
  rig.elbowL.rotation.x = -0.35; rig.elbowR.rotation.x = -0.35;
  rig.legL.rotation.x = -0.2 * e; rig.legR.rotation.x = 0.15 * e;
  rig.kneeL.rotation.x = 0.3 * e; rig.kneeR.rotation.x = 0.12 * e;
  rig.head.rotation.x = 0.2 * e;
}
