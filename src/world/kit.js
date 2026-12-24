import * as THREE from 'three';
import { cloneTex } from '../core/textures.js';

export function rng(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function pick(arr, r) { return arr[Math.floor(r() * arr.length) % arr.length]; }

export function makeBannerTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 256, 512);
  g.addColorStop(0, '#961f1d'); g.addColorStop(0.5, '#a52a24'); g.addColorStop(1, '#5a1214');
  x.fillStyle = g; x.fillRect(0, 0, 256, 512);
  x.strokeStyle = '#c9a14f'; x.lineWidth = 8; x.strokeRect(14, 14, 228, 484);
  x.strokeStyle = 'rgba(201,161,79,0.4)'; x.lineWidth = 2; x.strokeRect(26, 26, 204, 460);
  x.save(); x.translate(128, 200); x.fillStyle = '#d1a955';
  for (let i = 0; i < 12; i++) { x.rotate(Math.PI / 6); x.beginPath(); x.moveTo(0, -48); x.lineTo(9, -88); x.lineTo(-9, -88); x.closePath(); x.fill(); }
  x.beginPath(); x.arc(0, 0, 46, 0, 7); x.fill();
  x.beginPath(); x.arc(0, 0, 33, 0, 7); x.fillStyle = '#6e1618'; x.fill();
  x.beginPath(); x.moveTo(0, -24); x.lineTo(18, 0); x.lineTo(0, 24); x.lineTo(-18, 0); x.closePath(); x.fillStyle = '#d1a955'; x.fill();
  x.restore();
  x.fillStyle = '#e8cc86'; x.font = '46px "Alfa Slab One", Georgia, serif'; x.textAlign = 'center';
  x.fillText('VADO', 128, 352); x.font = '40px "Alfa Slab One", Georgia, serif'; x.fillText('NEGRO', 128, 404);
  x.fillStyle = '#3a0d0f';
  for (let i = 0; i < 6; i++) { x.beginPath(); x.moveTo(i * 46 - 4, 512); x.lineTo(i * 46 + 20, 478 - (i % 3) * 8); x.lineTo(i * 46 + 46, 512); x.closePath(); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export function makeBannerMesh(w = 1.3, h = 3.2, tex, segX = 4, segY = 10) {
  const geo = new THREE.PlaneGeometry(w, h, segX, segY);
  geo.translate(0, -h / 2, 0);
  const base = geo.attributes.position.array.slice();
  const mat = new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.9 });
  mat.userData.baseEmissive = mat.emissive.getHex(); mat.userData.baseIntensity = mat.emissiveIntensity;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.userData.dynamic = true; // vertices are animated every frame; keep out of static batching
  return {
    mesh, mat,
    update(t, wind = 1) {
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const bx = base[i * 3], by = base[i * 3 + 1], bz = base[i * 3 + 2];
        const k = Math.max(0, -by / h);
        const wave = Math.sin(t * 2.2 + by * 1.9 + bx * 0.8) * 0.16 * k * wind + Math.sin(t * 3.7 + bx * 2.4) * 0.05 * k * wind;
        pos.setXYZ(i, bx + Math.sin(t * 1.3 + by * 1.2) * 0.07 * k, by, bz + wave);
      }
      pos.needsUpdate = true; geo.computeVertexNormals();
    },
  };
}

export function makeStripeTexture(c1 = '#8e2a22', c2 = '#d8c7a4') {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 256, 0); g.addColorStop(0, c2); g.addColorStop(1, '#b7a888');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  x.fillStyle = c1;
  for (let i = 0; i < 8; i++) x.fillRect(i * 32, 0, 16, 256);
  for (let i = 0; i < 30; i++) { x.fillStyle = `rgba(0,0,0,${0.04 + Math.random() * 0.08})`; x.fillRect(Math.random() * 256, Math.random() * 256, 2, 12 + Math.random() * 20); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function createKit(tex) {
  const cache = {};
  const mat = (key, opts) => { if (!cache[key]) cache[key] = new THREE.MeshStandardMaterial(opts); return cache[key]; };
  const k = { tex };
  k.mesh = (parent, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, cast = true, recv = false) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = cast; o.receiveShadow = recv;
    parent.add(o); return o;
  };
  k.box = (parent, m, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0, cast = true) =>
    k.mesh(parent, new THREE.BoxGeometry(w, h, d), m, x, y, z, rx, ry, rz, cast, false);
  k.cyl = (parent, m, rt, rb, h, seg, x, y, z, rx = 0, ry = 0, rz = 0, cast = true) =>
    k.mesh(parent, new THREE.CylinderGeometry(rt, rb, h, seg), m, x, y, z, rx, ry, rz, cast, false);

  k.wood = mat('wood', { map: cloneTex(tex.wood, 1, 1), color: 0xc4a988, roughness: 0.82 });
  k.woodLight = mat('woodLight', { map: cloneTex(tex.wood, 1, 1), color: 0xe0c8a4, roughness: 0.84 });
  k.woodDark = mat('woodDark', { map: cloneTex(tex.woodDark, 1, 1), color: 0x8d7864, roughness: 0.84 });
  k.woodDoor = mat('woodDoor', { map: cloneTex(tex.woodDark, 1, 2), color: 0x80706a, roughness: 0.78 });
  k.woodBoat = mat('woodBoat', { map: cloneTex(tex.woodDark, 1.5, 1), color: 0x9a8270, roughness: 0.8 });
  k.bark = mat('bark', { map: cloneTex(tex.woodDark, 1, 2), color: 0x4c3d38, roughness: 0.95 });
  k.iron = mat('iron', { color: 0x2d3238, roughness: 0.42, metalness: 0.78 });
  k.ironDark = mat('ironDark', { color: 0x171a1e, roughness: 0.5, metalness: 0.65 });
  k.gold = mat('gold', { color: 0xc9973f, roughness: 0.32, metalness: 0.88 });
  k.stoneBase = mat('stoneBase', { map: cloneTex(tex.stoneWarm.map, 2.2, 1), bumpMap: cloneTex(tex.stoneWarm.bump, 2.2, 1), bumpScale: 0.05, color: 0x9a9690, roughness: 0.92 });
  k.stoneWarm = mat('stoneWarm', { map: cloneTex(tex.stoneWarm.map, 2, 2), color: 0xcfc6b6, roughness: 0.92 });
  k.stoneChurch = mat('stoneChurch', { map: cloneTex(tex.stoneChurch.map, 2.4, 2.6), bumpMap: cloneTex(tex.stoneChurch.bump, 2.4, 2.6), bumpScale: 0.06, color: 0xbdb9b0, roughness: 0.92 });
  k.stoneChurchSide = mat('stoneChurchSide', { map: cloneTex(tex.stoneChurch.map, 1.3, 3.2), bumpMap: cloneTex(tex.stoneChurch.bump, 1.3, 3.2), bumpScale: 0.06, color: 0xb3aea5, roughness: 0.92 });
  k.stoneDark = mat('stoneDark', { map: cloneTex(tex.stoneDark.map, 2, 1), color: 0xa8a8a8, roughness: 0.94 });
  k.straw = mat('straw', { map: cloneTex(tex.straw, 2, 1.5), color: 0xd8be82, roughness: 0.95 });
  k.sack = mat('sack', { map: cloneTex(tex.clothBump, 2, 2), color: 0xa48f66, roughness: 0.96 });
  k.clothRed = mat('clothRed', { map: cloneTex(tex.clothBump, 1, 2), color: 0x9e2620, roughness: 0.92, side: THREE.DoubleSide });
  k.clothBlue = mat('clothBlue', { map: cloneTex(tex.clothBump, 1, 1), color: 0x3d5d74, roughness: 0.92 });
  k.soil = mat('soil', { color: 0x2f2318, roughness: 1 });
  k.rope = mat('rope', { color: 0x8f7a56, roughness: 0.95 });
  k.dark = mat('dark', { color: 0x0a0b0f, roughness: 0.6 });
  k.woodBeam = (color) => {
    const key = 'beam_' + color;
    if (!cache[key]) cache[key] = new THREE.MeshStandardMaterial({ map: cloneTex(tex.woodDark, 0.8, 0.8), color, roughness: 0.84 });
    return cache[key];
  };
  k.shutter = (color) => {
    const key = 'shutter_' + color;
    if (!cache[key]) cache[key] = new THREE.MeshStandardMaterial({ map: cloneTex(tex.clothBump, 1, 1), color, roughness: 0.86 });
    return cache[key];
  };
  k.fruit = (color) => {
    const key = 'fruit_' + color;
    if (!cache[key]) cache[key] = new THREE.MeshStandardMaterial({ color, roughness: 0.62 });
    return cache[key];
  };
  k.fireGlow = mat('fireGlow', { color: 0x220a02, emissive: 0xff7a22, emissiveIntensity: 3.8, roughness: 0.5 });

  k.plaster = (color) => {
    const key = 'plaster_' + color;
    if (!cache[key]) cache[key] = new THREE.MeshStandardMaterial({ color, roughness: 0.93, bumpMap: cloneTex(tex.clothBump, 2.5, 2.5), bumpScale: 0.12 });
    return cache[key];
  };
  k.roof = (rx = 2, ry = 3, color = 0xd6b8a8) => {
    const key = `roof_${rx}_${ry}_${color}`;
    if (!cache[key]) cache[key] = new THREE.MeshStandardMaterial({ map: cloneTex(tex.roof, rx, ry), color, roughness: 0.86 });
    return cache[key];
  };
  k.glass = (intensity = 2.1, color = 0xffb252) => {
    const key = `glass_${intensity}_${color}`;
    if (!cache[key]) cache[key] = new THREE.MeshStandardMaterial({ color: 0x3b2410, emissive: color, emissiveIntensity: intensity, roughness: 0.4 });
    return cache[key];
  };
  k.flame = mat('flame', { color: 0x220a02, emissive: 0xff7a22, emissiveIntensity: 3.6, roughness: 0.5 });
  k.flameCore = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2, 2.2, 0.75), toneMapped: false });
  k.glowSprite = (scale = 2.2, color = 0xffb060, opacity = 0.55) => {
    const key = `glow_${scale}_${color}_${opacity}`;
    if (!cache[key]) cache[key] = new THREE.SpriteMaterial({ map: tex.glow, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });
    return cache[key];
  };
  k.sprite = (parent, x, y, z, scale, color = 0xffb060, opacity = 0.5) => {
    const s = new THREE.Sprite(k.glowSprite(scale, color, opacity));
    s.position.set(x, y, z); s.scale.set(scale, scale, 1); parent.add(s); return s;
  };
  return k;
}

// Gable roof with ridge along Z (gable faces +Z / -Z). Returns peak height.
export function addGableRoof(k, parent, w, d, baseY, peak, roofMat, trimMat, opts = {}) {
  const halfW = w / 2 + (opts.overhang ?? 0.52);
  const rise = peak;
  const angle = Math.atan2(rise, halfW);
  const slopeLen = Math.hypot(halfW, rise) + 0.14;
  const depth = d + (opts.overhang ? opts.overhang * 2 : 1.0);
  for (const s of [-1, 1]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.16, depth), roofMat);
    panel.position.set(s * halfW / 2, baseY + rise / 2 + 0.03, 0);
    panel.rotation.z = -s * angle;
    panel.castShadow = true; panel.receiveShadow = true;
    parent.add(panel);
    // fascia along the slope
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.04, 0.13, 0.14), trimMat);
    fascia.position.set(s * halfW / 2, baseY + rise / 2 - 0.07, depth / 2 - 0.01);
    fascia.rotation.z = -s * angle; fascia.castShadow = false; parent.add(fascia);
    const fascia2 = fascia.clone(); fascia2.position.z = -depth / 2 + 0.01; parent.add(fascia2);
  }
  // ridge beam
  k.mesh(parent, new THREE.BoxGeometry(0.2, 0.2, depth + 0.06), trimMat, 0, baseY + rise + 0.09, 0, 0, 0, 0, true, false);
  return rise;
}
