import * as THREE from 'three';
import { addGableRoof, makeStripeTexture } from './kit.js';

const _up = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion();
const _dir = new THREE.Vector3();

function prng(seed) {
  let a = seed | 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ============ WELL ============
export function buildWell(scene, k, x, z) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = 0.3; scene.add(g);
  const water = new THREE.MeshStandardMaterial({ color: 0x04151b, roughness: 0.06, metalness: 0.55, emissive: 0x0a3742, emissiveIntensity: 0.55 });
  water.userData.reflective = true; water.userData.reflectBoost = 1.4;
  k.mesh(g, new THREE.CylinderGeometry(1.36, 1.48, 1.0, 18), k.stoneWarm, 0, 0.5, 0, 0, 0, 0, true, false);
  k.mesh(g, new THREE.CylinderGeometry(1.0, 1.0, 0.08, 18), water, 0, 0.98, 0, 0, 0, 0, false, false);
  k.mesh(g, new THREE.TorusGeometry(1.32, 0.17, 8, 22), k.stoneBase, 0, 1.04, 0, Math.PI / 2, 0, 0, false, false);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    k.box(g, k.stoneDark, 0.42, 0.24, 0.3, Math.cos(a) * 1.22, 0.5 + (i % 2) * 0.34, Math.sin(a) * 1.22, 0, -a + Math.PI / 2, 0, false);
  }
  const postMat = k.woodBeam('#4a382c');
  for (const s of [-1, 1]) {
    k.box(g, postMat, 0.2, 3.15, 0.2, s * 1.34, 1.55, 0);
    k.box(g, k.stoneBase, 0.42, 0.32, 0.42, s * 1.34, 0.16, 0);
    k.box(g, postMat, 0.14, 0.9, 0.14, s * 1.34, 2.55, 0.36, 0.72, 0, 0);
  }
  k.cyl(g, k.woodDark, 0.11, 0.11, 3.2, 10, 0, 2.72, 0, 0, 0, Math.PI / 2, true);
  k.cyl(g, k.woodDark, 0.055, 0.055, 2.6, 8, 0, 2.1, 0, 0, 0, Math.PI / 2, false);
  // crank
  k.box(g, k.iron, 0.06, 0.5, 0.06, 1.78, 2.52, 0.18, 0.6, 0, 0, false);
  k.box(g, k.woodDark, 0.3, 0.09, 0.09, 1.86, 2.74, 0.34, 0.6, 0, 0, false);
  // rope & bucket
  const ropeMat = k.rope;
  k.cyl(g, ropeMat, 0.026, 0.026, 1.25, 6, 0.26, 1.55, 0.06, 0, 0, 0, false);
  k.cyl(g, k.woodDark, 0.2, 0.16, 0.34, 10, 0.26, 0.9, 0.06, 0, 0, 0, false);
  k.mesh(g, new THREE.TorusGeometry(0.2, 0.024, 6, 12, Math.PI), k.iron, 0.26, 1.06, 0.06, 0, 0, 0, false, false);
  // roof
  const rg = new THREE.Group(); rg.position.y = 3.08; g.add(rg);
  addGableRoof(k, rg, 3.25, 2.15, 0, 0.78, k.roof(1.6, 1.4, 0xc9a896), k.woodBeam('#3e2e24'), { overhang: 0.22 });
  // lantern on front
  k.box(g, k.iron, 0.05, 0.05, 0.34, 1.34, 2.3, 0.2, 0, 0, 0, false);
  k.box(g, k.iron, 0.03, 0.18, 0.03, 1.34, 2.2, 0.36, 0, 0, 0, false);
  k.box(g, k.glass(3.2, 0xffb45a), 0.17, 0.26, 0.17, 1.34, 2.03, 0.36, 0, 0, 0, false);
  k.sprite(g, 1.34, 2.02, 0.42, 1.9, 0xffa04a, 0.6);
  // puddle of moss & bucket extra
  k.cyl(g, k.woodDark, 0.15, 0.18, 0.34, 10, -1.75, 0.17, 0.55, 0, 0.4, 0, true);
  return { collider: { x, z, r: 1.55 }, light: { x: x + 1.1, y: 2.2, z: z + 1.3, color: 0xffa858, intensity: 26, distance: 11 } };
}

// ============ MARKET STALL ============
export function buildStall(scene, k, x, z) {
  const a = Math.atan2(x, z);
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = a + Math.PI; scene.add(g);
  const beam = k.woodBeam('#4a382c');
  for (const sx of [-1, 1]) {
    k.box(g, beam, 0.18, 2.5, 0.18, sx * 2.0, 1.25, 1.35);
    k.box(g, beam, 0.18, 3.3, 0.18, sx * 2.0, 1.65, -1.3);
    k.box(g, beam, 0.13, 2.6, 0.13, sx * 2.0, 1.3, 0.0);
    k.box(g, k.stoneBase, 0.4, 0.28, 0.4, sx * 2.0, 0.14, 1.35);
    k.box(g, k.stoneBase, 0.4, 0.28, 0.4, sx * 2.0, 0.14, -1.3);
  }
  k.box(g, beam, 4.35, 0.16, 0.16, 0, 2.58, 1.35);
  k.box(g, beam, 4.35, 0.16, 0.16, 0, 3.24, -1.3);
  // counter
  k.box(g, k.wood, 4.1, 0.94, 1.05, 0, 0.47, 0.55);
  k.box(g, k.woodLight, 4.28, 0.1, 1.24, 0, 0.99, 0.55);
  k.box(g, beam, 4.16, 0.14, 1.1, 0, 0.1, 0.55);
  for (let i = 0; i < 5; i++) k.box(g, beam, 0.12, 0.86, 0.07, -1.75 + i * 0.875, 0.5, 1.1, 0, 0, 0, false);
  // striped awning
  const stripe = makeStripeTexture('#93261f', '#d8c7a4');
  const awnMat = new THREE.MeshStandardMaterial({ map: stripe, roughness: 0.88, side: THREE.DoubleSide });
  k.mesh(g, new THREE.BoxGeometry(4.7, 0.07, 3.35), awnMat, 0, 2.94, 0.06, 0.2, 0, 0, true, false);
  k.box(g, awnMat, 4.72, 0.3, 0.05, 0, 2.6, 1.68, 0, 0, 0, false);
  for (let i = 0; i < 9; i++) {
    const tri = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.34, 3), awnMat);
    tri.position.set(-2.1 + i * 0.525, 2.32, 1.69); tri.rotation.set(Math.PI, 0, 0); tri.castShadow = true; g.add(tri);
  }
  // goods
  const crate = k.woodDark;
  const trays = [[-1.25, 0.4, 0xd2452a, 0xe08a2c, 0x9b2c22], [0.05, 0.38, 0xd8a23a, 0xc9c05a, 0xb8702a], [1.35, 0.4, 0x7a9a3a, 0xc9502a, 0xe0a040]];
  for (const [tx, tw, c1, c2, c3] of trays) {
    k.box(g, crate, 1.05, 0.16, 0.72, tx, 1.1, 0.5);
    k.box(g, k.wood, 0.9, 0.05, 0.58, tx, 1.16, 0.5, 0, 0, 0, false);
    const cols = [c1, c2, c3];
    for (let i = 0; i < 7; i++) {
      const fm = k.fruit(cols[i % 3]);
      k.mesh(g, new THREE.SphereGeometry(0.115 + (i % 2) * 0.02, 8, 6), fm, tx - 0.32 + (i % 4) * 0.2, 1.26 + (i > 3 ? 0.05 : 0), 0.34 + Math.floor(i / 4) * 0.26 + (i % 2) * 0.04, 0, 0, 0, false, false);
    }
  }
  // bread & jars & hanging scale
  for (let i = 0; i < 3; i++) k.mesh(g, new THREE.SphereGeometry(0.15, 8, 6), k.fruit(0xc48a48), -0.5 + i * -0.3 + 0.1, 1.1, 0.95, 0, 0, 0, 0.6, 0, 0, false);
  k.mesh(g, new THREE.CylinderGeometry(0.11, 0.13, 0.34, 10), k.glass(0.8, 0x7fae5a), 0.62, 1.22, 0.95, 0, 0, 0, 0.3, 0, 0, false);
  k.mesh(g, new THREE.CylinderGeometry(0.1, 0.12, 0.26, 10), k.glass(0.8, 0xc96a2a), 0.9, 1.18, 0.9, 0, 0, 0, -0.2, 0, 0, false);
  k.box(g, k.iron, 0.03, 0.42, 0.03, -1.85, 2.28, 1.5, 0, 0, 0, false);
  k.box(g, k.iron, 0.46, 0.04, 0.04, -1.85, 2.08, 1.5, 0, 0, 0, false);
  for (const s of [-1, 1]) {
    k.cyl(g, k.iron, 0.012, 0.012, 0.24, 5, -1.85 + s * 0.2, 1.95, 1.5, 0, 0, 0, false);
    k.mesh(g, new THREE.CylinderGeometry(0.13, 0.1, 0.06, 10), k.iron, -1.85 + s * 0.2, 1.82, 1.5, 0, 0, 0, false, false);
  }
  // sacks & crates on ground
  k.mesh(g, new THREE.SphereGeometry(0.42, 10, 8), k.sack, 2.6, 0.4, 0.5, 0, 0, 0, 0, 0.3, 0.42);
  k.mesh(g, new THREE.SphereGeometry(0.36, 10, 8), k.sack, 2.5, 0.36, -0.25, 0, 0, 0, 0.2, 0.9, 0.45);
  k.box(g, k.woodDark, 0.85, 0.7, 0.85, -2.75, 0.35, -0.6, 0, 0.3, 0);
  k.box(g, k.wood, 0.7, 0.6, 0.7, -2.65, 0.98, -0.5, 0, -0.2, 0);
  // lanterns
  for (const s of [-1, 1]) {
    k.box(g, k.iron, 0.035, 0.2, 0.035, s * 1.8, 2.33, 1.42, 0, 0, 0, false);
    k.box(g, k.glass(3.2, 0xffb45a), 0.17, 0.26, 0.17, s * 1.8, 2.1, 1.42, 0, 0, 0, false);
    k.sprite(g, s * 1.8, 2.1, 1.48, 2.0, 0xffa04a, 0.62);
  }
  // back shelves with jars / pots
  k.box(g, beam, 3.8, 0.1, 0.45, 0, 1.45, -1.55);
  k.box(g, beam, 3.8, 0.1, 0.45, 0, 2.1, -1.55);
  for (let i = 0; i < 8; i++) {
    const cols = [0x7a3a2a, 0x8a6a3a, 0x405c58, 0x9a7a4a, 0x6a3248];
    const m = k.fruit(cols[i % cols.length]);
    k.mesh(g, new THREE.CylinderGeometry(0.1, 0.13, 0.3 + (i % 3) * 0.07, 9), m, -1.65 + i * 0.47, (i % 2 ? 2.32 : 2.0) - 0.1 + 0.2, -1.55, 0, 0, 0, false, false);
  }
  g.updateMatrixWorld(true);
  const lp = new THREE.Vector3(0, 2.2, 2.2); g.localToWorld(lp);
  return { collider: { x, z, r: 1.8 }, light: { x: lp.x, y: 2.3, z: lp.z, color: 0xffa858, intensity: 30, distance: 12 } };
}

// ============ CART ============
export function buildCart(scene, k, x, z) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = 0.95; scene.add(g);
  const beam = k.woodBeam('#453327');
  // bed
  k.box(g, k.wood, 1.9, 0.16, 3.1, 0, 0.98, 0);
  for (const s of [-1, 1]) {
    k.box(g, k.wood, 0.1, 0.58, 3.1, s * 0.92, 1.32, 0);
    k.box(g, beam, 0.14, 0.09, 3.2, s * 0.92, 1.62, 0);
    k.box(g, k.wood, 1.9, 0.58, 0.1, 0, 1.32, 1.52);
    k.box(g, k.wood, 1.9, 0.58, 0.1, 0, 1.32, -1.52);
  }
  // wheels
  for (const s of [-1, 1]) {
    const wg = new THREE.Group(); wg.position.set(s * 1.08, 0.86, 0.15); g.add(wg);
    k.mesh(wg, new THREE.TorusGeometry(0.8, 0.095, 8, 22), k.woodDark, 0, 0, 0, 0, Math.PI / 2, 0);
    k.mesh(wg, new THREE.TorusGeometry(0.86, 0.035, 6, 24), k.iron, 0, 0, 0, 0, Math.PI / 2, 0, false);
    k.mesh(wg, new THREE.CylinderGeometry(0.17, 0.17, 0.22, 10), k.woodDark, 0, 0, 0, 0, 0, Math.PI / 2);
    k.mesh(wg, new THREE.CylinderGeometry(0.08, 0.08, 0.26, 8), k.iron, 0, 0, 0, 0, 0, Math.PI / 2, false);
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 8;
      k.box(wg, k.wood, 0.07, 1.52, 0.085, 0, 0, 0, 0, 0, Math.PI / 2 - a, false);
    }
  }
  k.cyl(g, k.iron, 0.07, 0.07, 2.5, 8, 0, 0.86, 0.15, 0, 0, Math.PI / 2, false);
  // shafts
  for (const s of [-1, 1]) {
    k.box(g, beam, 0.11, 0.11, 2.5, s * 0.62, 1.08, 2.5, 0.2, 0, 0);
    k.box(g, k.iron, 0.13, 0.13, 0.3, s * 0.62, 0.93, 3.66, 0.2, 0, 0, false);
  }
  // cargo
  k.mesh(g, new THREE.SphereGeometry(0.72, 10, 8), k.straw, -0.25, 1.72, -0.75, 0, 0, 0, 0, 0.35, 0.9);
  k.mesh(g, new THREE.SphereGeometry(0.58, 10, 8), k.straw, 0.3, 1.7, -0.2, 0, 0.4, 0, 0, 0.35, 0.9);
  k.mesh(g, new THREE.SphereGeometry(0.4, 10, 8), k.sack, -0.35, 1.58, 0.34, 0, 0, 0, 0.2, 0.5, 0.5);
  k.mesh(g, new THREE.SphereGeometry(0.35, 10, 8), k.sack, 0.4, 1.54, 0.82, 0, 0.3, 0, 0, 0.8, 0.42);
  k.cyl(g, k.wood, 0.34, 0.34, 0.85, 12, 0.42, 1.5, 0.45, 0, 0.2, Math.PI / 2, true);
  const tarp = k.clothRed;
  k.box(g, tarp, 1.05, 0.08, 1.45, -0.36, 2.12, -0.5, 0.08, 0.1, 0.16);
  g.updateMatrixWorld(true);
  return { collider: { x, z, r: 1.95 } };
}

// ============ DEAD TREE ============
export function buildDeadTree(scene, k, x, z, seed = 1, lantern = true) {
  const r = prng(seed);
  const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
  const bark = k.bark;
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x6e1a1c, roughness: 0.92, flatShading: true, emissive: 0x1a0406, emissiveIntensity: 0.5 });
  const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x3a2a20, roughness: 0.95, flatShading: true });
  const tips = [];
  const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 6);
  function branch(px, py, pz, dx, dy, dz, len, rad, depth) {
    _dir.set(dx, dy, dz).normalize();
    const m = new THREE.Mesh(cylGeo, bark);
    m.position.set(px + _dir.x * len / 2, py + _dir.y * len / 2, pz + _dir.z * len / 2);
    _q.setFromUnitVectors(_up, _dir); m.quaternion.copy(_q);
    m.scale.set(rad, len, rad); m.castShadow = depth < 3; g.add(m);
    const ex = px + _dir.x * len, ey = py + _dir.y * len, ez = pz + _dir.z * len;
    if (depth >= 4 || rad < 0.055) { if (r() < 0.5) tips.push([ex, ey, ez]); return; }
    const n = depth === 0 ? 3 : (r() < 0.62 ? 2 : 3);
    for (let i = 0; i < n; i++) {
      const spread = 0.5 + r() * 0.45;
      const ang = (i / n) * Math.PI * 2 + r() * 1.3 + depth;
      const nx = _dir.x + Math.cos(ang) * spread, nz = _dir.z + Math.sin(ang) * spread;
      const ny = Math.max(0.15, _dir.y * (0.72 + r() * 0.3) + 0.12);
      branch(ex, ey, ez, nx, ny, nz, len * (0.64 + r() * 0.16), rad * (0.62 + r() * 0.08), depth + 1);
    }
  }
  branch(0, 0, 0, 0.08, 1, 0.04, 2.9, 0.42, 0);
  // root flares
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2 + r();
    const rt = new THREE.Mesh(cylGeo, bark); rt.position.set(Math.cos(a) * 0.42, 0.24, Math.sin(a) * 0.42);
    _dir.set(Math.cos(a) * 0.8, 0.6, Math.sin(a) * 0.8).normalize(); _q.setFromUnitVectors(_up, _dir); rt.quaternion.copy(_q);
    rt.scale.set(0.14, 1.05, 0.14); rt.castShadow = true; g.add(rt);
  }
  // crimson foliage hints
  for (let i = 0; i < tips.length; i++) {
    if (i % 3 === 0) continue;
    const [tx, ty, tz] = tips[i];
    const s = 0.34 + r() * 0.45;
    const fm = r() < 0.62 ? leafMat : leafMat2;
    const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 0), fm);
    leaf.position.set(tx + (r() - 0.5) * 0.5, ty + (r() - 0.5) * 0.4, tz + (r() - 0.5) * 0.5);
    leaf.scale.set(1.2, 0.72 + r() * 0.3, 1.1); leaf.rotation.set(r() * 3, r() * 3, r() * 3); leaf.castShadow = true; g.add(leaf);
  }
  const res = { collider: { x, z, r: 0.95 } };
  if (lantern && tips.length > 2) {
    const [lx, ly, lz] = tips[2];
    const ly2 = Math.min(ly - 0.15, 4.3);
    k.box(g, k.iron, 0.025, 1.3, 0.025, lx, ly2 + 0.1, lz, 0, 0, 0, false);
    k.box(g, k.glass(3.0, 0xffb45a), 0.2, 0.3, 0.2, lx, ly2 - 0.68, lz, 0, 0.4, 0, false);
    k.mesh(g, new THREE.ConeGeometry(0.18, 0.14, 4), k.ironDark, lx, ly2 - 0.48, lz, 0, Math.PI / 4, 0, false, false);
    k.sprite(g, lx, ly2 - 0.7, lz, 2.6, 0xffa04a, 0.6);
    g.updateMatrixWorld(true);
    const wp = new THREE.Vector3(lx, ly2 - 0.7, lz); g.localToWorld(wp);
    res.lanternPos = wp;
    return res; // tree is outside arena; lantern worldpos returned
  }
  return res;
}

// ============ TORCH / BRAZIER ============
export function buildTorch(scene, k, x, z, scale = 1) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(scale); scene.add(g);
  k.mesh(g, new THREE.CylinderGeometry(0.46, 0.58, 0.46, 8), k.stoneBase, 0, 0.23, 0);
  k.mesh(g, new THREE.CylinderGeometry(0.4, 0.48, 0.18, 8), k.stoneWarm, 0, 0.54, 0);
  k.cyl(g, k.woodBeam('#3e2e24'), 0.15, 0.19, 3.25, 8, 0, 2.1, 0, 0, 0, 0, true);
  k.mesh(g, new THREE.TorusGeometry(0.165, 0.045, 6, 12), k.iron, 0, 1.3, 0, Math.PI / 2, 0, 0, false, false);
  k.mesh(g, new THREE.TorusGeometry(0.15, 0.045, 6, 12), k.iron, 0, 3.05, 0, Math.PI / 2, 0, 0, false, false);
  // iron basket
  k.mesh(g, new THREE.CylinderGeometry(0.56, 0.3, 0.52, 8, 1, true), k.ironDark, 0, 3.95, 0);
  k.mesh(g, new THREE.CylinderGeometry(0.32, 0.32, 0.1, 8), k.ironDark, 0, 3.7, 0);
  k.mesh(g, new THREE.TorusGeometry(0.56, 0.05, 6, 14), k.iron, 0, 4.21, 0, Math.PI / 2, 0, 0, false, false);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 4;
    k.box(g, k.iron, 0.05, 0.52, 0.05, Math.cos(a) * 0.44, 3.95, Math.sin(a) * 0.44, 0.38, -a, 0, false);
  }
  // glowing coals
  k.mesh(g, new THREE.SphereGeometry(0.42, 10, 8), k.fireGlow, 0, 4.26, 0, 0, 0, 0, 0, 1, 0, false, false);
  // flame shapes
  const flameMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.6, 1.35, 0.35), transparent: true, opacity: 0.92, toneMapped: false });
  const flameMat2 = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.4, 2.6, 0.9), transparent: true, opacity: 0.95, toneMapped: false });
  const flames = new THREE.Group(); flames.position.y = 4.35; flames.userData.dynamic = true; g.add(flames);
  const f1 = new THREE.Mesh(new THREE.ConeGeometry(0.36, 1.1, 7), flameMat); f1.position.y = 0.45; flames.add(f1);
  const f2 = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.8, 6), flameMat); f2.position.set(0.2, 0.32, 0.08); f2.rotation.z = -0.25; flames.add(f2);
  const f3 = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.72, 6), flameMat); f3.position.set(-0.18, 0.3, -0.1); f3.rotation.z = 0.3; flames.add(f3);
  const f4 = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.58, 6), flameMat2); f4.position.y = 0.3; flames.add(f4);
  k.sprite(g, 0, 4.55, 0, 3.6, 0xff8a3a, 0.62);
  k.sprite(g, 0, 4.5, 0, 1.5, 0xffd27a, 0.55);
  const lightPos = { x, y: 5.0 * scale, z };
  return {
    collider: { x, z, r: 0.52 * scale },
    light: { ...lightPos, color: 0xff8a45, intensity: 58 * scale, distance: 19 * scale },
    fire: { x, y: 4.45 * scale, z, flames, scale },
  };
}

// ============ CRATE / BARREL / HAY CLUSTERS ============
function crate(k, g, s, x, y, z, ry = 0) {
  const w = k.wood, b = k.woodBeam('#3f2f25');
  const grp = new THREE.Group(); grp.position.set(x, y, z); grp.rotation.y = ry; g.add(grp);
  k.box(grp, w, s, s, s, 0, s / 2, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(grp, b, 0.1, s + 0.04, 0.1, sx * (s / 2 - 0.02), s / 2, sz * (s / 2 - 0.02));
  k.box(grp, b, s + 0.04, 0.1, 0.1, 0, s - 0.03, s / 2 - 0.02); k.box(grp, b, s + 0.04, 0.1, 0.1, 0, s - 0.03, -s / 2 + 0.02);
  k.box(grp, b, 0.1, 0.1, s + 0.04, s / 2 - 0.02, s - 0.03, 0); k.box(grp, b, 0.1, 0.1, s + 0.04, -s / 2 + 0.02, s - 0.03, 0);
  k.box(grp, b, s * 1.35, 0.085, 0.05, 0, s / 2, s / 2 + 0.01, 0, 0, Math.PI / 4, false);
  return grp;
}
function barrel(k, g, x, y, z, ry = 0, sc = 1) {
  const grp = new THREE.Group(); grp.position.set(x, y, z); grp.rotation.y = ry; grp.scale.setScalar(sc); g.add(grp);
  k.mesh(grp, new THREE.CylinderGeometry(0.36, 0.34, 0.92, 12), k.wood, 0, 0.46, 0);
  k.mesh(grp, new THREE.CylinderGeometry(0.41, 0.41, 0.5, 12), k.wood, 0, 0.46, 0);
  k.mesh(grp, new THREE.CylinderGeometry(0.385, 0.385, 0.9, 12), k.wood, 0, 0.46, 0, 0, 0, 0, false, false);
  for (const yy of [0.16, 0.46, 0.78]) k.mesh(grp, new THREE.TorusGeometry(0.4, 0.03, 5, 14), k.iron, 0, yy, 0, Math.PI / 2, 0, 0, false, false);
  k.mesh(grp, new THREE.CylinderGeometry(0.33, 0.33, 0.03, 12), k.woodDark, 0, 0.93, 0, 0, 0, 0, false, false);
  return grp;
}
function hayBale(k, g, x, y, z, ry = 0) {
  const grp = new THREE.Group(); grp.position.set(x, y, z); grp.rotation.y = ry; g.add(grp);
  k.mesh(grp, new THREE.CylinderGeometry(0.52, 0.52, 1.15, 12), k.straw, 0, 0.5, 0, 0, 0, Math.PI / 2);
  grp.children[0].scale.set(1, 1, 0.86);
  for (const sx of [-0.32, 0.32]) k.mesh(grp, new THREE.TorusGeometry(0.525, 0.028, 5, 14), k.rope, sx, 0.5, 0, 0, Math.PI / 2, 0, false, false).scale.set(1, 1, 0.86);
  return grp;
}
export function buildCluster(scene, k, x, z, seed) {
  const r = prng(seed);
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = r() * 6.28; scene.add(g);
  crate(k, g, 0.95, 0, 0, 0, 0.1); crate(k, g, 0.72, 0.08, 0.96, 0.05, 0.5 - r() * 0.4);
  barrel(k, g, -0.95, 0, 0.25, r() * 2, 1); barrel(k, g, 0.85, 0, 0.95, r() * 2, 0.82);
  hayBale(k, g, 0.35, 0, -0.95, 0.4 + r() * 0.5);
  g.updateMatrixWorld(true);
  return { collider: { x, z, r: 1.35 } };
}

// ============ OBELISK & URN ============
export function buildObelisk(scene, k, x, z) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = 0.2; scene.add(g);
  k.box(g, k.stoneBase, 1.25, 0.36, 1.25, 0, 0.18, 0);
  k.box(g, k.stoneWarm, 0.98, 0.3, 0.98, 0, 0.5, 0);
  k.mesh(g, new THREE.CylinderGeometry(0.26, 0.42, 2.5, 4), k.stoneChurch, 0, 1.9, 0, 0, Math.PI / 4, 0);
  k.box(g, k.stoneWarm, 0.62, 0.16, 0.62, 0, 3.16, 0, 0, Math.PI / 4, 0);
  k.mesh(g, new THREE.ConeGeometry(0.4, 0.62, 4), k.stoneDark, 0, 3.52, 0, 0, Math.PI / 4, 0);
  const rune = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 0.85, 0.3), toneMapped: false });
  k.box(g, rune, 0.06, 1.7, 0.02, 0, 1.92, 0.355, 0, 0, 0, false);
  for (let i = 0; i < 3; i++) k.box(g, rune, 0.26 - i * 0.04, 0.07, 0.02, 0, 1.35 + i * 0.56, 0.36, 0, 0, 0, false);
  k.sprite(g, 0, 2.0, 0.5, 1.5, 0xff8a3a, 0.32);
  return { collider: { x, z, r: 0.62 } };
}
export function buildUrn(scene, k, x, z) {
  const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
  const pts = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10, y = t * 1.05;
    const rad = 0.2 + Math.sin(t * Math.PI * 0.92) * 0.3 + (t > 0.86 ? (t - 0.86) * 1.6 : 0);
    pts.push(new THREE.Vector2(Math.max(0.12, rad), y));
  }
  const terracotta = new THREE.MeshStandardMaterial({ color: 0x8a4a30, roughness: 0.85 });
  k.mesh(g, new THREE.LatheGeometry(pts, 14), terracotta, 0, 0.06, 0);
  k.mesh(g, new THREE.TorusGeometry(0.24, 0.045, 6, 14), k.stoneWarm, 0, 1.1, 0, Math.PI / 2, 0, 0, false, false);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3;
    k.box(g, k.bark, 0.04, 1.1 + (i % 2) * 0.4, 0.04, Math.cos(a) * 0.1, 1.7, Math.sin(a) * 0.1, Math.sin(a) * 0.32, 0, -Math.cos(a) * 0.32, false);
  }
  return { collider: { x, z, r: 0.5 } };
}

// ============ SOUTH GATE ============
export function buildGate(scene, k, signTexture, opts = {}) {
  const z = opts.z ?? 22.55, sc = opts.scale ?? 1;
  const g = new THREE.Group(); g.position.set(0, 0, z); g.scale.setScalar(sc); scene.add(g);
  const beam = k.woodBeam('#3a2b22');
  // flanking posts
  for (const s of [-1, 1]) {
    k.box(g, k.stoneBase, 1.5, 0.9, 1.5, s * 3.85, 0.45, -0.25);
    k.box(g, beam, 1.15, 7.5, 1.15, s * 3.85, 4.15, 0);
    for (const y of [1.2, 2.8, 4.4, 6.0, 7.3]) k.box(g, k.iron, 1.22, 0.18, 1.22, s * 3.85, y, 0);
    k.mesh(g, new THREE.ConeGeometry(0.95, 1.3, 4), k.roof(1, 1, 0x8a6f66), s * 3.85, 8.55, 0, 0, Math.PI / 4, 0);
    k.mesh(g, new THREE.SphereGeometry(0.2, 8, 6), k.gold, s * 3.85, 9.32, 0, 0, 0, 0, false, false);
  }
  // lintel + top beam
  k.box(g, beam, 9.2, 0.62, 0.85, 0, 7.35, 0);
  k.box(g, k.iron, 9.3, 0.14, 0.92, 0, 7.35, 0, 0, 0, 0, false);
  k.box(g, beam, 8.4, 0.42, 0.7, 0, 8.35, 0);
  // sign board
  k.box(g, k.woodDark, 6.7, 1.55, 0.26, 0, 8.42, 0.36);
  const st = signTexture('VADO NEGRO', { w: 1024, h: 256, size: 128, bg: '#2a1c12', fg: '#efe0bb', border: '#c39a52' });
  k.mesh(g, new THREE.PlaneGeometry(6.35, 1.34), new THREE.MeshStandardMaterial({ map: st, roughness: 0.8, emissive: 0x3a2410, emissiveIntensity: 0.35 }), 0, 8.42, 0.5, 0, 0, 0, false);
  const stBack = signTexture('NADIE SALE GRATIS', { w: 1024, h: 256, size: 96, bg: '#2a1c12', fg: '#d8b98a', border: '#8f3a2a' });
  k.mesh(g, new THREE.PlaneGeometry(6.2, 1.2), new THREE.MeshStandardMaterial({ map: stBack, roughness: 0.85 }), 0, 8.42, 0.22, 0, Math.PI, 0, false);
  k.sprite(g, 0, 8.5, 0.95, 6.5, 0xffa050, 0.28);
  // closed double gate planks
  for (let i = 0; i < 13; i++) {
    const px = -3.0 + i * 0.5;
    const h = 5.9 + ((i * 37) % 7) * 0.09;
    k.box(g, k.wood, 0.46, h, 0.24, px, 0.75 + h / 2, 0.12, 0, 0, 0, true);
    k.mesh(g, new THREE.ConeGeometry(0.3, 0.5, 4), k.woodDark, px, 0.75 + h + 0.2, 0.12, 0, Math.PI / 4, 0);
  }
  for (const y of [1.55, 3.15, 4.75]) {
    k.box(g, k.iron, 7.1, 0.24, 0.12, 0, y, 0.3);
    for (let i = 0; i < 8; i++) k.mesh(g, new THREE.SphereGeometry(0.075, 6, 5), k.iron, -3.1 + i * 0.88, y, 0.38, 0, 0, 0, false, false);
  }
  k.box(g, k.woodDark, 7.2, 0.24, 0.14, 0, 4.15, 0.28, 0, 0, 0.42);
  k.box(g, k.woodDark, 7.2, 0.24, 0.14, 0, 4.15, 0.29, 0, 0, -0.42);
  // central lock rings
  k.mesh(g, new THREE.TorusGeometry(0.24, 0.06, 7, 16), k.iron, -0.3, 3.15, 0.4, 0, 0, 0, false, false);
  k.mesh(g, new THREE.TorusGeometry(0.24, 0.06, 7, 16), k.iron, 0.3, 3.15, 0.4, 0, 0, 0, false, false);
  // hanging lanterns
  for (const s of [-1, 1]) {
    k.box(g, k.iron, 0.04, 0.5, 0.04, s * 2.3, 6.9, 0.55, 0, 0, 0, false);
    k.box(g, k.glass(3.4, 0xffb45a), 0.28, 0.4, 0.28, s * 2.3, 6.45, 0.55, 0, 0, 0, false);
    k.mesh(g, new THREE.ConeGeometry(0.25, 0.2, 4), k.ironDark, s * 2.3, 6.72, 0.55, 0, Math.PI / 4, 0, false, false);
    k.box(g, k.ironDark, 0.32, 0.05, 0.32, s * 2.3, 6.23, 0.55, 0, 0, 0, false);
    k.sprite(g, s * 2.3, 6.42, 0.62, 2.8, 0xffa04a, 0.65);
  }
  // wall sconces & barrels beside gate
  barrel(k, g, -4.9, 0, -0.5, 0.4, 1.1); barrel(k, g, 5.0, 0, -0.3, 1.2, 0.95);
  crate(k, g, 0.9, 5.7, 0, 0.15, 0.5); crate(k, g, 0.7, -5.55, 0, 0.15, 0.2);
  return {
    lights: [{ x: 0, y: 6.4 * sc, z: z - 2.2, color: 0xff9a50, intensity: 52, distance: 20 }],
    colliders: [
      { x: -3.85 * sc, z, r: 1.05 * sc }, { x: 3.85 * sc, z, r: 1.05 * sc },
      { x: 0, z: z + 0.15, r: 4.2 * sc },
    ],
  };
}
