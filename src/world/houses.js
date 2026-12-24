import * as THREE from 'three';
import { addGableRoof } from './kit.js';
import { HOUSE_R } from './layout.js';

// Twelve houses ring the enlarged plaza. Angles 0 (south gate) and ±PI (church)
// are intentionally left clear so the gate and the church forecourt breathe.
const R = HOUSE_R;
const HOUSES = [
  { a: 0.43, r: R + 0.3, w: 9.4, d: 6.4, h: 6.25, color: '#c89b66', roof: 0xdcb9a4, shutter: '#5d4630', trim: '#4b3a2c', balcony: true, seed: 3, flowers: true, chimney: true },
  { a: 0.88, r: R - 0.3, w: 8.2, d: 6.1, h: 5.28, color: '#a2a587', roof: 0xd2b3a2, shutter: '#46605a', trim: '#4c4a3c', balcony: false, seed: 7, flowers: true, chimney: false },
  { a: 1.33, r: R + 0.4, w: 9.8, d: 6.6, h: 6.45, color: '#b97658', roof: 0xd8b09e, shutter: '#54412f', trim: '#463126', balcony: true, seed: 11, flowers: true, chimney: true },
  { a: 1.78, r: R - 0.2, w: 8.6, d: 6.2, h: 5.4, color: '#d4c6a6', roof: 0xdcbda8, shutter: '#5a4a36', trim: '#504236', balcony: false, seed: 15, flowers: false, chimney: true },
  { a: 2.22, r: R + 0.5, w: 8.0, d: 6.0, h: 5.92, color: '#c9a35d', roof: 0xd7b29f, shutter: '#4f3d2e', trim: '#47362a', balcony: true, seed: 19, flowers: true, chimney: false },
  { a: 2.63, r: R + 0.1, w: 8.8, d: 6.2, h: 5.7, color: '#9ba185', roof: 0xd4b4a2, shutter: '#4f4334', trim: '#443f34', balcony: false, seed: 35, flowers: true, chimney: true },
  { a: -0.43, r: R - 0.2, w: 9.0, d: 6.3, h: 5.45, color: '#d2c3a4', roof: 0xdab7a4, shutter: '#4a5c58', trim: '#4d4034', balcony: false, seed: 23, flowers: true, chimney: true },
  { a: -0.88, r: R + 0.4, w: 9.6, d: 6.5, h: 6.38, color: '#bd7c5d', roof: 0xd8b09e, shutter: '#53402f', trim: '#463126', balcony: true, seed: 27, flowers: true, chimney: true },
  { a: -1.33, r: R - 0.3, w: 8.4, d: 6.1, h: 5.32, color: '#c2a25f', roof: 0xdcbca7, shutter: '#4e3c2d', trim: '#4b3929', balcony: false, seed: 31, flowers: false, chimney: false },
  { a: -1.78, r: R + 0.3, w: 9.2, d: 6.4, h: 6.12, color: '#b97658', roof: 0xd8b09e, shutter: '#54412f', trim: '#463126', balcony: true, seed: 43, flowers: true, chimney: true },
  { a: -2.22, r: R - 0.2, w: 8.4, d: 6.1, h: 5.5, color: '#d3c4a5', roof: 0xd9b6a2, shutter: '#52412f', trim: '#4b3b2e', balcony: false, seed: 39, flowers: true, chimney: true },
  { a: -2.63, r: R + 0.2, w: 8.8, d: 6.2, h: 6.0, color: '#c89b66', roof: 0xdcb9a4, shutter: '#5d4630', trim: '#4b3a2c', balcony: true, seed: 47, flowers: true, chimney: true },
];

const FLOWER_COLORS = [0xd94a3a, 0xf0b24a, 0xe7d5c0, 0xc95a85, 0xe06a38];

function addWindow(k, g, x, y, z, wW, hW, opts = {}) {
  const mull = k.woodDark;
  k.box(g, mull, wW + 0.24, hW + 0.24, 0.1, x, y, z, 0, 0, 0, false);
  k.box(g, k.glass(opts.intensity ?? 2.0), wW, hW, 0.06, x, y, z + 0.055, 0, 0, 0, false);
  k.box(g, mull, 0.055, hW, 0.045, x, y, z + 0.1, 0, 0, 0, false);
  k.box(g, mull, wW, 0.055, 0.045, x, y + (opts.crossY ?? 0.04), z + 0.1, 0, 0, 0, false);
  k.box(g, k.stoneWarm, wW + 0.38, 0.09, 0.24, x, y - hW / 2 - 0.15, z + 0.08, 0, 0, 0, false);
  if (opts.shutters) {
    const sm = opts.shutterMat;
    for (const s of [-1, 1]) {
      const shut = k.box(g, sm, 0.36, hW + 0.12, 0.065, x + s * (wW / 2 + 0.33), y, z + 0.075, 0, s * -0.28, 0, false);
      k.box(g, k.woodDark, 0.045, hW + 0.1, 0.03, x + s * (wW / 2 + 0.22), y, z + 0.105, 0, s * -0.28, 0, false);
      void shut;
    }
  }
  if (opts.flowers) {
    k.box(g, k.woodDark, wW + 0.18, 0.2, 0.26, x, y - hW / 2 - 0.28, z + 0.2, 0, 0, 0, false);
    k.box(g, k.leaf || (k.leaf = new THREE.MeshStandardMaterial({ color: 0x37502c, roughness: 0.92 })), wW + 0.06, 0.13, 0.2, x, y - hW / 2 - 0.15, z + 0.2, 0, 0, 0, false);
    for (let i = 0; i < 5; i++) {
      const fm = k.fruit ? k.fruit(FLOWER_COLORS[(i + (opts.seed || 0)) % FLOWER_COLORS.length]) : null;
      if (fm) k.mesh(g, new THREE.SphereGeometry(0.075, 7, 5), fm, x - wW * 0.36 + i * wW * 0.18, y - hW / 2 - 0.06 + (i % 2) * 0.05, z + 0.26, 0, 0, 0, false, false);
    }
  }
  if (opts.glow !== false) k.sprite(g, x, y, z + 0.38, opts.glowScale || 2.1, 0xffa050, 0.32);
}

function addLantern(k, g, x, y, z) {
  k.box(g, k.iron, 0.055, 0.055, 0.42, x, y + 0.22, z + 0.14, 0, 0, 0, false);
  k.box(g, k.iron, 0.035, 0.2, 0.035, x, y + 0.13, z + 0.31, 0, 0, 0, false);
  k.box(g, k.glass(3.0, 0xffb45a), 0.16, 0.25, 0.16, x, y - 0.03, z + 0.31, 0, 0, 0, false);
  k.mesh(g, new THREE.ConeGeometry(0.15, 0.12, 4), k.ironDark, x, y + 0.13, z + 0.31, 0, Math.PI / 4, 0, false, false);
  k.box(g, k.ironDark, 0.2, 0.04, 0.2, x, y - 0.17, z + 0.31, 0, 0, 0, false);
  k.sprite(g, x, y - 0.02, z + 0.34, 1.7, 0xffa04a, 0.55);
}

function buildHouse(scene, k, cfg) {
  const r = (() => { let a = cfg.seed; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; })();
  const g = new THREE.Group();
  const rad = cfg.r, ang = cfg.a;
  g.position.set(Math.sin(ang) * rad, 0, Math.cos(ang) * rad);
  g.rotation.y = ang + Math.PI;
  scene.add(g);
  const { w, d, h } = cfg;
  const fz = d / 2;
  const wallMat = k.plaster(cfg.color);
  const trim = k.woodBeam(cfg.trim);
  const shutterMat = k.shutter(cfg.shutter);
  const roofMat = k.roof(2.1, 2.3, cfg.roof);

  // plinth + walls
  k.box(g, k.stoneBase, w + 0.28, 0.92, d + 0.28, 0, 0.46, 0);
  k.box(g, wallMat, w, h - 0.86, d, 0, 0.86 + (h - 0.86) / 2, 0);
  // gable triangles
  const peak = w * 0.31;
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, 0); shape.lineTo(w / 2, 0); shape.lineTo(0, peak); shape.closePath();
  const gGeo = new THREE.ShapeGeometry(shape);
  for (const s of [1, -1]) {
    const tri = new THREE.Mesh(gGeo, wallMat);
    tri.position.set(0, h, s * (d / 2 + 0.005)); if (s < 0) tri.rotation.y = Math.PI; tri.castShadow = true; g.add(tri);
  }
  addGableRoof(k, g, w, d, h, peak, roofMat, trim);

  // timber frame
  const th = h - 0.86, ty = 0.86 + th / 2;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(g, trim, 0.24, th, 0.24, sx * (w / 2 - 0.06), ty, sz * (fz + 0.02));
  k.box(g, trim, w + 0.06, 0.22, 0.14, 0, 3.04, fz + 0.07);
  k.box(g, trim, w + 0.06, 0.22, 0.14, 0, h - 0.1, fz + 0.07);
  for (const s of [-1, 1]) {
    k.box(g, trim, 0.14, 0.2, d + 0.08, s * (w / 2 + 0.03), 3.04, 0);
    k.box(g, trim, 0.14, 0.2, d + 0.08, s * (w / 2 + 0.03), h - 0.1, 0);
  }
  // corner braces upper floor
  const braceLen = Math.hypot(0.95, Math.min(1.45, h - 3.2)) * 0.92;
  const braceAng = Math.atan2(Math.min(1.45, h - 3.2), 0.95);
  for (const s of [-1, 1]) {
    k.box(g, trim, 0.16, braceLen, 0.13, s * (w / 2 - 0.68), h - 0.75, fz + 0.075, 0, 0, s * braceAng);
  }
  // gable trims
  const gAng = Math.atan2(peak, w / 2 + 0.52);
  const gLen = Math.hypot(w / 2 + 0.2, peak) * 0.95;
  for (const s of [-1, 1]) k.box(g, trim, gLen, 0.16, 0.15, s * w * 0.235, h + peak * 0.47, fz + 0.09, 0, 0, -s * gAng);
  k.box(g, trim, 0.16, peak * 0.86, 0.14, 0, h + peak * 0.43, fz + 0.09);
  k.box(g, trim, w * 0.4, 0.14, 0.13, 0, h + peak * 0.36, fz + 0.085);
  // attic round window
  const ay = h + peak * 0.42;
  k.mesh(g, new THREE.CircleGeometry(0.34, 20), k.glass(1.9, 0xffad4e), 0, ay, fz + 0.13, 0, 0, 0, false);
  k.mesh(g, new THREE.TorusGeometry(0.38, 0.075, 8, 22), k.woodDark, 0, ay, fz + 0.14, 0, 0, 0, false);
  k.sprite(g, 0, ay, fz + 0.36, 1.5, 0xffa050, 0.28);

  // door
  k.box(g, k.woodDoor, 1.26, 2.06, 0.14, 0, 1.96, fz + 0.19);
  for (const s of [-1, 1]) {
    k.box(g, k.iron, 0.92, 0.065, 0.035, -0.12, 1.72, fz + 0.27, 0, 0, 0, false);
    k.box(g, k.iron, 0.92, 0.065, 0.035, -0.12, 2.48, fz + 0.27, 0, 0, 0, false);
    k.box(g, k.woodDark, 0.17, 2.32, 0.24, s * 0.73, 2.02, fz + 0.1);
  }
  k.box(g, k.woodDark, 1.76, 0.22, 0.28, 0, 3.18, fz + 0.1);
  k.box(g, k.woodDark, 0.055, 2.02, 0.04, 0, 1.96, fz + 0.27, 0, 0, 0, false);
  k.mesh(g, new THREE.TorusGeometry(0.075, 0.022, 6, 12), k.gold, 0.35, 1.95, fz + 0.3, 0, 0, 0, false);
  k.box(g, k.stoneWarm, 1.75, 0.11, 0.72, 0, 0.87, fz + 0.44);
  k.box(g, k.stoneDark, 1.95, 0.17, 0.56, 0, 0.085, fz + 0.56);
  addLantern(k, g, -1.06, 2.48, fz + 0.2);
  addLantern(k, g, 1.06, 2.48, fz + 0.2);

  // windows
  const wz = fz + 0.09;
  const groundShut = r() > 0.25;
  addWindow(k, g, -w * 0.3, 2.06, wz, 0.86, 1.1, { shutters: groundShut, shutterMat, flowers: cfg.flowers, glowScale: 1.9 + r() * 0.5, seed: cfg.seed, intensity: 1.7 + r() * 0.7 });
  addWindow(k, g, w * 0.3, 2.06, wz, 0.86, 1.1, { shutters: groundShut, shutterMat, glowScale: 1.9 + r() * 0.5, seed: cfg.seed + 2, intensity: 1.7 + r() * 0.7 });
  if (cfg.balcony) {
    // balcony slab & railing
    const bw = w * 0.66, bz = fz + 0.48, by = 3.16;
    k.box(g, k.woodDark, bw, 0.14, 0.95, 0, by, bz);
    for (const s of [-1, 1]) {
      k.box(g, trim, 0.13, 0.13, 0.85, s * (bw / 2 - 0.28), by - 0.45, fz + 0.28, 0.7, 0, 0);
      k.box(g, k.woodDark, 0.1, 0.98, 0.1, s * (bw / 2 - 0.03), by + 0.55, bz + 0.42);
      k.box(g, k.woodDark, 0.09, 0.96, 0.09, s * (bw / 2 - 0.03), by + 0.55, fz + 0.1);
      k.box(g, k.woodDark, 0.08, 0.09, 0.86, s * (bw / 2 - 0.03), by + 0.98, bz - 0.16);
    }
    k.box(g, k.woodDark, bw + 0.05, 0.1, 0.12, 0, by + 1.02, bz + 0.42);
    k.box(g, k.woodDark, bw, 0.07, 0.09, 0, by + 0.22, bz + 0.42);
    for (let i = 0; i < 9; i++) k.box(g, k.woodDark, 0.055, 0.76, 0.055, -bw / 2 + 0.22 + i * ((bw - 0.44) / 8), by + 0.63, bz + 0.42, 0, 0, 0, false);
    addWindow(k, g, 0, 4.02, wz, 0.98, 1.72, { shutters: true, shutterMat, glowScale: 2.4, intensity: 2.1, crossY: 0.1 });
    addWindow(k, g, -w * 0.31, 4.24, wz, 0.82, 1.0, { shutters: false, flowers: cfg.flowers, glowScale: 1.8, seed: cfg.seed + 5, intensity: 1.8 + r() * 0.5 });
    addWindow(k, g, w * 0.31, 4.24, wz, 0.82, 1.0, { shutters: false, flowers: false, glowScale: 1.8, intensity: 1.8 + r() * 0.5 });
    // balcony flower box
    if (cfg.flowers) {
      k.box(g, k.woodDark, bw * 0.5, 0.2, 0.24, 0, by + 0.78, bz + 0.56, 0, 0, 0, false);
      k.box(g, k.leaf || (k.leaf = new THREE.MeshStandardMaterial({ color: 0x37502c, roughness: 0.92 })), bw * 0.48, 0.16, 0.2, 0, by + 0.9, bz + 0.56, 0, 0, 0, false);
      for (let i = 0; i < 6; i++) k.mesh(g, new THREE.SphereGeometry(0.07, 6, 5), k.fruit(FLOWER_COLORS[(i + cfg.seed) % FLOWER_COLORS.length]), -bw * 0.2 + i * bw * 0.08, by + 1.0 + (i % 2) * 0.04, bz + 0.6, 0, 0, 0, false, false);
    }
  } else {
    addWindow(k, g, -w * 0.3, 4.0, wz, 0.84, 1.06, { shutters: true, shutterMat, flowers: cfg.flowers, glowScale: 2.0, seed: cfg.seed + 5, intensity: 1.8 + r() * 0.6 });
    addWindow(k, g, w * 0.3, 4.0, wz, 0.84, 1.06, { shutters: false, flowers: cfg.flowers, glowScale: 2.0, seed: cfg.seed + 8, intensity: 1.8 + r() * 0.6 });
  }
  // chimney
  const smoke = [];
  if (cfg.chimney) {
    const cx = w * 0.27, cz = -d * 0.18, cy = h + peak * 0.55;
    k.box(g, k.stoneDark, 0.74, peak + 1.5, 0.74, cx, cy + 0.2, cz);
    k.box(g, k.stoneBase, 0.9, 0.2, 0.9, cx, cy + peak * 0.5 + 0.95, cz);
    g.updateMatrixWorld(true);
    const wp = new THREE.Vector3(cx, cy + peak * 0.5 + 1.1, cz); g.localToWorld(wp);
    smoke.push(wp);
  }
  return { group: g, smoke };
}

export function buildHouses(scene, k) {
  const smokeEmitters = [];
  for (const cfg of HOUSES) {
    const h = buildHouse(scene, k, cfg);
    h.smoke.forEach(p => smokeEmitters.push(p));
  }
  return { smokeEmitters };
}
