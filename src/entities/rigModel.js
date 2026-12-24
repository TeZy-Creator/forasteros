import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createWeapon } from './weapons.js';
import { surfaceMaps } from '../core/pbr.js';

// Character material consolidation: instead of one MeshStandardMaterial per colour, each
// rig uses a few per-rig category materials (cloth, leather, skin, hair, metal...) with
// per-vertex colour. Rigid joint groups can then merge every part of a category into one
// buffer, which cuts character draw calls substantially. Surface detail (pores, weave,
// leather grain, hair strands, hammered metal) comes from Blender normal + roughness maps.
const SURF_MAPS = ['normalMap', 'roughnessMap'];
const RIG_CATEGORY_STYLE = {
  cloth:   { roughness: 0.90, metalness: 0, normalScale: 0.85, maps: () => surfaceMaps('cloth', { repeat: 4, maps: SURF_MAPS }) },
  leather: { roughness: 0.72, metalness: 0, normalScale: 0.90, maps: () => surfaceMaps('leather', { repeat: 3, maps: SURF_MAPS }) },
  skin:    { roughness: 0.63, metalness: 0, normalScale: 0.70, maps: () => surfaceMaps('skin', { repeat: 2, maps: SURF_MAPS }) },
  hair:    { roughness: 0.86, metalness: 0, normalScale: 1.00, maps: () => surfaceMaps('hair', { repeat: 2, maps: SURF_MAPS }) },
  straw:   { roughness: 0.95, metalness: 0, normalScale: 0.90, maps: () => surfaceMaps('straw', { repeat: 3, maps: SURF_MAPS }) },
  matte:   { roughness: 0.90, metalness: 0, normalScale: 0,    maps: null },
  gloss:   { roughness: 0.30, metalness: 0, normalScale: 0,    maps: null },
  metal:   { roughness: 0.32, metalness: 0.82, normalScale: 0.65, maps: () => surfaceMaps('metal', { repeat: 2, maps: SURF_MAPS }) },
  mapped:  { roughness: 0.92, metalness: 0, normalScale: 0.70, maps: () => surfaceMaps('cloth', { repeat: 2, maps: SURF_MAPS }) },
};
function rigCategoryBase(desc) {
  if (desc.map) return 'mapped';
  if ((desc.metalness || 0) >= 0.5) return 'metal';
  const kind = desc.kind || null;
  if (kind === 'straw') return 'straw';
  if (kind === 'leather') return 'leather';
  if (kind === 'weave') return 'cloth';
  if (kind === 'skin') return 'skin';
  if (kind === 'hair') return 'hair';
  if ((desc.roughness ?? 0.82) < 0.5) return 'gloss';
  return 'matte';
}
function rigCategoryKey(desc) {
  const base = rigCategoryBase(desc);
  return base + '|' + (desc.side === THREE.DoubleSide ? '2s' : '1s') + '|' + (desc.map ? desc.map.uuid : '');
}

function mergeRigidChildren(group, getCatMat) {
  const meshes = [];
  for (const ch of group.children) {
    if (ch.isMesh && !ch.isInstancedMesh && ch.children.length === 0 && ch.userData && ch.userData.desc) meshes.push(ch);
  }
  if (!meshes.length) return;
  const buckets = new Map();
  for (const ch of meshes) {
    const desc = ch.userData.desc;
    const geo = ch.geometry;
    if (!geo || !geo.attributes || !geo.attributes.position) continue;
    // Coloured copy keeps the shared GEO source buffers untouched. Each part gets a
    // small deterministic tint and a soft top/bottom occlusion baked into vertex colour,
    // which adds depth to clothing folds without any extra draw calls.
    ch.updateMatrix();
    const colored = geo.clone();
    const count = colored.attributes.position.count;
    const carr = new Float32Array(count * 3);
    const cr = desc.color.r, cg = desc.color.g, cb = desc.color.b;
    const hash = Math.abs(Math.sin(cr * 12.9898 + cg * 78.233 + cb * 37.719) * 43758.5453);
    const jitter = 0.93 + 0.12 * (hash - Math.floor(hash));
    const shade = !!(desc.kind && desc.kind !== 'skin') && !!colored.attributes.normal;
    let e = null, nrm = null;
    if (shade) { e = new THREE.Matrix3().getNormalMatrix(ch.matrix).elements; nrm = colored.attributes.normal; }
    for (let i = 0; i < count; i++) {
      let f = jitter;
      if (shade) {
        const nx = nrm.getX(i), ny = nrm.getY(i), nz = nrm.getZ(i);
        const tx = e[0] * nx + e[3] * ny + e[6] * nz, ty = e[1] * nx + e[4] * ny + e[7] * nz, tz = e[2] * nx + e[5] * ny + e[8] * nz;
        const len = Math.hypot(tx, ty, tz) || 1;
        f *= 0.90 + 0.14 * ((ty / len) * 0.5 + 0.5);
      }
      carr[i * 3] = cr * f; carr[i * 3 + 1] = cg * f; carr[i * 3 + 2] = cb * f;
    }
    colored.setAttribute('color', new THREE.BufferAttribute(carr, 3));
    const key = rigCategoryKey(desc) + '|' + (colored.index ? 1 : 0) + '|' + Object.keys(colored.attributes).sort().join(',');
    let b = buckets.get(key);
    if (!b) { b = { desc, cast: false, parts: [], nodes: [], matrices: [] }; buckets.set(key, b); }
    b.cast = b.cast || ch.castShadow;
    ch.updateMatrix();
    b.parts.push(colored);
    b.nodes.push(ch);
    b.matrices.push(ch.matrix.clone());
  }
  for (const b of buckets.values()) {
    const mat = getCatMat(b.desc);
    if (b.parts.length === 1) {
      const ch = b.nodes[0];
      const g = b.parts[0];
      g.computeBoundingSphere();
      ch.geometry = g;
      ch.material = mat;
      ch.userData.ownsGeometry = true;
      delete ch.userData.desc;
      continue;
    }
    for (let i = 0; i < b.parts.length; i++) b.parts[i].applyMatrix4(b.matrices[i]);
    const merged = mergeGeometries(b.parts, false);
    for (const g of b.parts) g.dispose();
    if (!merged) continue;
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = b.cast;
    mesh.receiveShadow = false;
    mesh.userData.ownsGeometry = true;
    for (const node of b.nodes) group.remove(node);
    group.add(mesh);
  }
}

// Shared geometry, denser than the first pass; every rig reuses these buffers.
const GEO = {
  sphere: new THREE.SphereGeometry(1, 28, 20),
  sphereLo: new THREE.SphereGeometry(1, 14, 10),
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 24),
  cylTop: new THREE.CylinderGeometry(0.86, 1, 1, 24),
  cone: new THREE.ConeGeometry(1, 1, 14),
  torus: new THREE.TorusGeometry(1, 0.25, 12, 32),
  arm: new THREE.CapsuleGeometry(0.075, 0.24, 8, 16),
  fore: new THREE.CapsuleGeometry(0.066, 0.22, 8, 16),
  leg: new THREE.CapsuleGeometry(0.105, 0.27, 8, 18),
  shin: new THREE.CapsuleGeometry(0.088, 0.25, 8, 16),
  torso: new THREE.CapsuleGeometry(0.23, 0.32, 10, 22),
  hand: new THREE.SphereGeometry(0.08, 18, 14),
  finger: new THREE.CapsuleGeometry(0.021, 0.055, 4, 8),
  thumb: new THREE.CapsuleGeometry(0.022, 0.035, 4, 8),
  head: new THREE.SphereGeometry(0.16, 40, 30),
  hairCap: new THREE.SphereGeometry(0.168, 36, 18, 0, Math.PI * 2, 0, Math.PI * 0.56),
  eye: new THREE.SphereGeometry(0.032, 16, 12),
  pupil: new THREE.SphereGeometry(0.017, 16, 12),
  glint: new THREE.SphereGeometry(0.0055, 8, 6),
  poncho: new THREE.CylinderGeometry(0.22, 0.53, 0.64, 32, 2, true),
  trim: new THREE.CylinderGeometry(0.505, 0.545, 0.075, 32, 1, true),
  coat: new THREE.CylinderGeometry(0.25, 0.37, 0.64, 32, 2, true, 0.5, Math.PI * 2 - 1.0),
  belt: new THREE.CylinderGeometry(1, 1.04, 1, 28),
  disc: new THREE.CylinderGeometry(1, 1, 1, 32),
};

// Las superficies (tela, cuero, piel, pelo, paja, metal) usan mapas normales y de
// rugosidad generados con Blender (src/core/pbr.js). Los antiguos bumps de canvas
// quedan solo como marcador del tipo de material en las definiciones M().
const TEX = {};
const SURF = (kind) => ({ userData: { kind } });
const bumpWeave = () => SURF('weave');
const bumpLeather = () => SURF('leather');
const bumpSkin = () => SURF('skin');
const bumpHair = () => SURF('hair');
const bumpMetal = () => SURF('metal');
const bumpStraw = () => SURF('straw');
function ponchoTex(color, accent) {
  const key = `poncho:${color}:${accent}`;
  if (TEX[key]) return TEX[key];
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = color; x.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 3) { x.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)'; x.fillRect(0, y, 128, 1.5); }
  // canvas bottom = poncho hem (CylinderGeometry uv.y = 1 at the top of the texture)
  x.fillStyle = accent; x.fillRect(0, 116, 128, 8);
  x.fillStyle = '#d1b56a'; x.fillRect(0, 108, 128, 3);
  x.fillStyle = 'rgba(0,0,0,0.34)'; x.fillRect(0, 98, 128, 6);
  x.fillStyle = accent; x.fillRect(0, 92, 128, 2.5);
  x.strokeStyle = '#d1b56a'; x.lineWidth = 2.4; x.beginPath();
  for (let i = 0; i <= 128; i += 8) { const y = 82 + ((i / 8) % 2 ? -6 : 6); if (i === 0) x.moveTo(i, y); else x.lineTo(i, y); }
  x.stroke();
  x.fillStyle = accent;
  for (let i = 8; i < 128; i += 24) { x.beginPath(); x.moveTo(i, 46); x.lineTo(i + 6, 53); x.lineTo(i, 60); x.lineTo(i - 6, 53); x.closePath(); x.fill(); }
  x.fillStyle = '#d1b56a'; x.fillRect(0, 16, 128, 3);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.repeat.set(2, 1);
  TEX[key] = t; return t;
}

function addMesh(parent, geo, matDesc, pos = [0, 0, 0], scale = [1, 1, 1], rot = [0, 0, 0], cast = true) {
  const m = new THREE.Mesh(geo, null);
  m.position.set(pos[0], pos[1], pos[2]);
  m.scale.set(scale[0], scale[1], scale[2]);
  m.rotation.set(rot[0], rot[1], rot[2]);
  m.castShadow = cast; m.receiveShadow = false;
  m.userData.desc = matDesc; // resolved to a category material + vertex colours below
  parent.add(m);
  return m;
}

export function createRig(preset = {}, weaponKind = 'fists') {
  const p = {
    skin: '#c08a64', hair: '#221712', hairStyle: 'short', beard: 'none', hat: 'none', hatColor: '#3a281c',
    top: '#6b4a33', sleeves: null, forearms: null, pants: '#2e3138', boots: '#2c1c13', belt: '#2a1a12',
    accent: '#a2281e', shirt: '#d2c2a2', bootCuff: '#3d2819', eye: '#1a1410',
    feminine: false, bulk: 1, scale: 1, poncho: false, ponchoColor: '#1c565a', vest: false, scarf: false, scarfColor: '#b1241c',
    apron: false, apronColor: '#c7b594', coat: false, sash: null, gloves: false, satchel: false, bagColor: '#4a3020',
    angry: true, rolledSleeves: false, belly: 0, shoulderPads: false, skirt: false, hood: false, hoodColor: '#3a3f36',
    feather: false, featherColor: '#c1272d', earrings: false, bandolier: false, ...preset,
  };
  const mats = [];
  const M = (color, o = {}) => ({
    color: color && color.isColor ? color.clone() : new THREE.Color(color),
    roughness: o.roughness ?? 0.82,
    metalness: o.metalness ?? 0.0,
    kind: o.kind || (o.bumpMap && o.bumpMap.userData ? o.bumpMap.userData.kind : null),
    map: o.map || null,
    side: o.side ?? THREE.FrontSide,
  });
  const catMats = new Map();
  const getCatMat = (desc) => {
    const key = rigCategoryKey(desc);
    let mt = catMats.get(key);
    if (mt) return mt;
    const st = RIG_CATEGORY_STYLE[rigCategoryBase(desc)] || RIG_CATEGORY_STYLE.matte;
    const surf = st.maps ? st.maps() : null;
    mt = new THREE.MeshStandardMaterial({
      color: 0xffffff, vertexColors: true,
      roughness: surf && surf.roughnessMap ? 1 : st.roughness, metalness: st.metalness,
      normalMap: surf && surf.normalMap ? surf.normalMap : null,
      normalScale: new THREE.Vector2(st.normalScale, st.normalScale),
      roughnessMap: surf && surf.roughnessMap ? surf.roughnessMap : null,
      side: desc.side === THREE.DoubleSide ? THREE.DoubleSide : THREE.FrontSide,
      map: desc.map || null,
    });
    mt.userData.baseEmissive = 0; mt.userData.baseIntensity = 0;
    catMats.set(key, mt); mats.push(mt);
    return mt;
  };
  const bk = p.bulk, fem = p.feminine ? 0.93 : 1;
  const tz = 0.166 * fem;
  const bellyFront = (y) => {
    if (!(p.belly > 0)) return -1;
    const ry = 0.24 * (1 + p.belly * 0.5), rz = 0.19 * (1 + p.belly * 0.5), dy = (y - 0.16) / ry;
    return dy * dy >= 1 ? -1 : 0.05 + rz * Math.sqrt(1 - dy * dy);
  };
  const frontZ = (y) => Math.max(tz, bellyFront(y));

  // ---------- materials (procedural bump detail on cloth, leather, skin and hair) ----------
  const skin = M(p.skin, { roughness: 0.62, bumpMap: bumpSkin(), bumpScale: 0.1 });
  const skinDark = M(new THREE.Color(p.skin).multiplyScalar(0.8), { roughness: 0.66, kind: 'skin' });
  const skinLight = M(new THREE.Color(p.skin).lerp(new THREE.Color(0xffe0c2), 0.22), { roughness: 0.58, kind: 'skin' });
  const hair = M(p.hair, { roughness: 0.86, bumpMap: bumpHair(), bumpScale: 0.35 });
  const hairDark = M(new THREE.Color(p.hair).multiplyScalar(0.78), { roughness: 0.88 });
  const top = M(p.top, { roughness: 0.9, bumpMap: bumpWeave(), bumpScale: 0.45 });
  const topDark = M(new THREE.Color(p.top).multiplyScalar(0.72), { roughness: 0.92 });
  const shirt = M(p.shirt, { roughness: 0.9, bumpMap: bumpWeave(), bumpScale: 0.45 });
  const sleeves = M(p.sleeves || (p.poncho ? p.shirt : (p.vest ? p.shirt : p.top)), { roughness: 0.9, bumpMap: bumpWeave(), bumpScale: 0.45 });
  const bareArms = p.rolledSleeves || p.vest;
  const foreCol = M(p.forearms || (p.poncho ? p.shirt : (bareArms ? p.skin : p.top)), { roughness: bareArms ? 0.64 : 0.9, bumpMap: bareArms ? bumpSkin() : bumpWeave(), bumpScale: bareArms ? 0.1 : 0.45 });
  const pants = M(p.pants, { roughness: 0.92, bumpMap: bumpWeave(), bumpScale: 0.4 });
  const boots = M(p.boots, { roughness: 0.68, bumpMap: bumpLeather(), bumpScale: 0.4 });
  const bootCuffMat = M(p.bootCuff, { roughness: 0.82, bumpMap: bumpLeather(), bumpScale: 0.35 });
  const leather = M(0x3a2418, { roughness: 0.72, bumpMap: bumpLeather(), bumpScale: 0.4 });
  const leatherD = M(0x24160f, { roughness: 0.76, bumpMap: bumpLeather(), bumpScale: 0.4 });
  const accent = M(p.accent, { roughness: 0.86, bumpMap: bumpWeave(), bumpScale: 0.35 });
  const accentDark = M(new THREE.Color(p.accent).multiplyScalar(0.72), { roughness: 0.88 });
  const gold = M(0xc19a4f, { metalness: 0.82, roughness: 0.3, bumpMap: bumpMetal(), bumpScale: 0.12 });
  const eyeW = M(0xefe7d8, { roughness: 0.20 });
  const iris = M(new THREE.Color(p.eye).lerp(new THREE.Color(0x6f4520), 0.3), { roughness: 0.16 });
  const pupil = M(p.eye, { roughness: 0.08 });
  const glint = M(0xffffff, { roughness: 0.1, emissive: 0xffffff, emissiveIntensity: 0.42 });
  const lip = M(new THREE.Color(p.skin).lerp(new THREE.Color(0x4a1c16), 0.5), { roughness: 0.7, kind: 'skin' });
  const lipLower = M(new THREE.Color(p.skin).lerp(new THREE.Color(0x7a2e24), 0.35), { roughness: 0.68, kind: 'skin' });
  const mouthLine = M(new THREE.Color(p.skin).multiplyScalar(0.4), { roughness: 0.8, kind: 'skin' });
  const nailMat = M(new THREE.Color(p.skin).lerp(new THREE.Color(0xf2d9c4), 0.4), { roughness: 0.38, kind: 'skin' });

  const root = new THREE.Group();
  root.scale.setScalar(p.scale);
  const body = new THREE.Group(); root.add(body);
  const hips = new THREE.Group(); hips.position.y = 0.95; body.add(hips);
  addMesh(hips, GEO.sphere, pants, [0, -0.02, 0], [0.225 * bk, 0.16, 0.175 * bk]);
  const torso = new THREE.Group(); torso.position.y = 0.06; hips.add(torso);

  // ---------- torso & outfit ----------
  addMesh(torso, GEO.torso, top, [0, 0.27, 0], [1.08 * bk * fem, 1.0, 0.72 * fem]);
  if (p.belly > 0) addMesh(torso, GEO.sphere, top, [0, 0.16, 0.05], [0.23 * bk * (1 + p.belly), 0.24 * (1 + p.belly * 0.5), 0.19 * (1 + p.belly * 0.5)]);
  if (!p.poncho) addMesh(hips, GEO.belt, p.vest || p.coat ? shirt : top, [0, -0.078, 0], [0.233 * bk * fem, 0.13, 0.187 * bk * fem]);
  // collar around the neck base
  addMesh(torso, GEO.cyl, p.vest || p.coat ? shirt : top, [0, 0.585, 0.0], [0.118, 0.07, 0.108], [0.06, 0, 0], false);

  if (p.vest || p.coat) {
    addMesh(torso, GEO.box, shirt, [0, 0.3, frontZ(0.33) + 0.006], [0.11, 0.3, 0.035], [0.08, 0, 0], false);
    addMesh(torso, GEO.box, accent, [0, 0.31, frontZ(0.31) + 0.02], [0.036, 0.24, 0.026], [0.05, 0, 0], false);
    for (const s of [-1, 1]) {
      addMesh(torso, GEO.box, top, [s * 0.088, 0.44, frontZ(0.44) + 0.012], [0.075, 0.29, 0.042], [0.06, 0, s * 0.3], false);
      addMesh(torso, GEO.box, topDark, [s * 0.12, 0.555, 0.065], [0.105, 0.055, 0.15], [0.22, s * 0.55, s * 0.25], false);
    }
    // brass buttons
    for (let i = 0; i < 3; i++) addMesh(torso, GEO.sphereLo, gold, [0, 0.42 - i * 0.085, frontZ(0.42 - i * 0.085) + 0.04], [0.017, 0.017, 0.013], [0, 0, 0], false);
  } else if (!p.poncho) {
    // plain shirt: front buttons and a small open collar
    for (let i = 0; i < 3; i++) addMesh(torso, GEO.sphereLo, M(0xd8c9a8, { roughness: 0.6 }), [0, 0.4 - i * 0.105, frontZ(0.4 - i * 0.105) + 0.008], [0.016, 0.016, 0.012], [0, 0, 0], false);
    for (const s of [-1, 1]) addMesh(torso, GEO.box, top, [s * 0.05, 0.545, frontZ(0.545) + 0.012], [0.075, 0.052, 0.03], [0.22, 0, s * 0.55], false);
  }
  // belt, frame buckle, loops and a hip pouch
  addMesh(torso, GEO.belt, leather, [0, 0.055, 0], [0.255 * bk * fem, 0.085, 0.19 * bk]);
  addMesh(torso, GEO.box, gold, [0, 0.055, 0.19 * bk + 0.004], [0.09, 0.1, 0.03]);
  addMesh(torso, GEO.box, leatherD, [0, 0.055, 0.19 * bk + 0.018], [0.042, 0.052, 0.02], [0, 0, 0], false);
  for (const sx of [-0.125, 0.125]) addMesh(torso, GEO.box, leatherD, [sx * bk * fem, 0.055, 0.185 * bk], [0.03, 0.1, 0.03], [0, 0, 0], false);
  addMesh(hips, GEO.box, leather, [-0.2 * bk, -0.03, 0.055], [0.1, 0.16, 0.15], [0, 0.22, 0.06]);
  addMesh(hips, GEO.box, leatherD, [-0.203 * bk, 0.035, 0.06], [0.112, 0.065, 0.162], [0, 0.22, 0.06], false);
  addMesh(hips, GEO.sphereLo, gold, [-0.265 * bk, 0.0, 0.088], [0.018, 0.018, 0.018], [0, 0, 0], false);
  // remaches del cinturón
  for (const rx of [-0.105, -0.066, 0.066, 0.105]) {
    const t = rx / 0.255;
    const zz = 0.19 * bk * Math.sqrt(Math.max(0.05, 1 - t * t)) + 0.009;
    addMesh(torso, GEO.sphereLo, gold, [rx * bk * fem, 0.055, zz], [0.011, 0.011, 0.008], [0, 0, 0], false);
  }

  if (p.apron) {
    const apronMat = M(p.apronColor, { roughness: 0.92, bumpMap: bumpWeave(), bumpScale: 0.5 });
    const az = p.belly > 0 ? 0.05 + 0.19 * (1 + p.belly * 0.5) + 0.012 : tz + 0.022;
    addMesh(torso, GEO.box, apronMat, [0, 0.03, az], [0.36 * bk, 0.66, 0.035], [-0.04, 0, 0]);
    addMesh(torso, GEO.box, leatherD, [0, 0.34, az + 0.012], [0.33 * bk, 0.04, 0.03], [-0.04, 0, 0], false);
    addMesh(torso, GEO.box, M(new THREE.Color(p.apronColor).multiplyScalar(0.82), { roughness: 0.9 }), [0.02, 0.02, az + 0.024], [0.19, 0.16, 0.02], [-0.04, 0, 0], false);
    for (const s of [-1, 1]) addMesh(torso, GEO.box, apronMat, [s * 0.1 * bk, 0.48, frontZ(0.48) + 0.02], [0.045, 0.26, 0.026], [0.08, 0, s * 0.14], false);
  }
  if (p.sash) {
    const sashMat = M(p.sash, { roughness: 0.86, bumpMap: bumpWeave(), bumpScale: 0.4 });
    addMesh(torso, GEO.box, sashMat, [0.012, 0.3, frontZ(0.3) + 0.014], [0.1, 0.66, 0.036], [0.02, 0, 0.62]);
    addMesh(torso, GEO.box, sashMat, [0.012, 0.3, -frontZ(0.3) - 0.012], [0.1, 0.66, 0.036], [-0.02, 0, -0.62]);
    addMesh(hips, GEO.box, sashMat, [0.215 * bk, -0.06, 0.03], [0.09, 0.34, 0.17], [0, 0, -0.1]);
    addMesh(hips, GEO.sphere, sashMat, [0.245 * bk, 0.095, 0.03], [0.07, 0.06, 0.09]);
    addMesh(hips, GEO.box, sashMat, [0.275 * bk, -0.12, 0.08], [0.07, 0.28, 0.04], [0.1, 0, -0.22], false);
  }
  if (p.poncho) {
    const pcTex = ponchoTex(p.ponchoColor, p.accent);
    const pc = M(0xffffff, { map: pcTex, roughness: 0.94, side: THREE.DoubleSide, bumpMap: bumpWeave(), bumpScale: 0.35 });
    const trimCol = M(p.accent, { roughness: 0.9, side: THREE.DoubleSide });
    const pcCollar = M(p.ponchoColor, { roughness: 0.94, bumpMap: bumpWeave(), bumpScale: 0.45 });
    addMesh(torso, GEO.poncho, pc, [0, 0.27, 0], [bk * 1.02, 1, 0.82]);
    addMesh(torso, GEO.trim, trimCol, [0, -0.045, 0], [bk * 1.02, 1, 0.82]);
    addMesh(torso, GEO.trim, M(0xd1b56a, { roughness: 0.9, side: THREE.DoubleSide }), [0, 0.04, 0], [bk * 0.99, 0.6, 0.8]);
    addMesh(torso, GEO.torus, pcCollar, [0, 0.575, 0], [0.24 * bk, 0.24 * bk, 0.36], [Math.PI / 2, 0, 0]);
    // woollen fringe around the hem
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + 0.26;
      addMesh(torso, GEO.box, trimCol, [Math.sin(a) * 0.535 * bk, -0.105, Math.cos(a) * 0.535 * bk * 0.82], [0.034, 0.085, 0.022], [0, a, 0], false);
    }
  }
  if (p.coat) {
    addMesh(torso, GEO.coat, top, [0, -0.18, -0.01], [bk * 1.02, 1, bk * 0.82]);
    addMesh(torso, GEO.belt, topDark, [0, 0.555, -0.02], [0.17 * bk, 0.09, 0.155 * bk], [0, 0, 0], false);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const by = 0.36 - i * 0.13;
        addMesh(torso, GEO.sphereLo, gold, [s * 0.07, by, frontZ(by) + 0.016], [0.023, 0.023, 0.016], [0, 0, 0], false);
      }
      addMesh(torso, GEO.box, gold, [s * 0.27 * bk, 0.592, 0], [0.15, 0.035, 0.13], [0, 0, s * 0.25]);
      addMesh(torso, GEO.sphereLo, accent, [s * 0.32 * bk, 0.57, 0], [0.038, 0.06, 0.11], [0, 0, s * 0.25], false);
      addMesh(hips, GEO.box, top, [s * 0.115 * bk, -0.16, -0.15 * bk], [0.2 * bk, 0.44, 0.055], [0.16, 0, s * 0.08]);
    }
    addMesh(torso, GEO.torus, gold, [-0.1 * bk, 0.465, frontZ(0.465) + 0.022], [0.045, 0.045, 0.06], [0.12, 0, 0], false);
    addMesh(torso, GEO.sphereLo, accent, [-0.1 * bk, 0.465, frontZ(0.465) + 0.014], [0.033, 0.033, 0.016], [0, 0, 0], false);
  }
  if (p.scarf) {
    const sc = M(p.scarfColor, { roughness: 0.92, bumpMap: bumpWeave(), bumpScale: 0.45 });
    const scD = M(new THREE.Color(p.scarfColor).multiplyScalar(0.78), { roughness: 0.94, bumpMap: bumpWeave(), bumpScale: 0.45 });
    addMesh(torso, GEO.torus, sc, [0, 0.555, 0.012], [0.225, 0.25, 0.31], [Math.PI / 2, 0, 0.14]);
    addMesh(torso, GEO.torus, scD, [0, 0.508, 0.018], [0.22, 0.235, 0.27], [Math.PI / 2 + 0.12, 0, -0.08]);
    const tails = [];
    for (const [x, len, rz] of [[-0.135, 0.46, -0.24], [-0.055, 0.38, -0.02]]) {
      const tg = new THREE.Group(); tg.position.set(x, 0.5, -0.13); torso.add(tg);
      addMesh(tg, GEO.box, sc, [0, -len / 2 + 0.02, 0], [0.1, len, 0.036]);
      addMesh(tg, GEO.box, scD, [0, -len * 0.45, 0.022], [0.104, 0.035, 0.03], [0, 0, 0], false);
      for (let k = -1; k <= 1; k++) addMesh(tg, GEO.box, scD, [k * 0.033, -len - 0.012, 0], [0.02, 0.065, 0.028], [0, 0, k * 0.16], false);
      tg.rotation.z = rz; tg.userData.baseZ = rz; tails.push(tg);
    }
    root.userData.scarfTails = tails;
  }
  if (p.satchel) {
    const bagMat = M(p.bagColor, { roughness: 0.8, bumpMap: bumpLeather(), bumpScale: 0.45 });
    addMesh(hips, GEO.box, bagMat, [0.275 * bk, 0.01, 0.02], [0.14, 0.27, 0.3], [0.05, 0, 0.08]);
    addMesh(hips, GEO.box, leatherD, [0.3 * bk, 0.095, 0.02], [0.152, 0.1, 0.315], [0.05, 0, 0.08]);
    addMesh(hips, GEO.box, leather, [0.3 * bk, 0.1, 0.1], [0.156, 0.035, 0.03], [0.05, 0, 0.08], false);
    addMesh(hips, GEO.box, leather, [0.3 * bk, 0.1, -0.06], [0.156, 0.035, 0.03], [0.05, 0, 0.08], false);
    addMesh(hips, GEO.sphereLo, gold, [0.345 * bk, 0.058, 0.11], [0.022, 0.03, 0.03], [0, 0, 0], false);
    addMesh(hips, GEO.sphereLo, gold, [0.345 * bk, 0.058, -0.07], [0.022, 0.03, 0.03], [0, 0, 0], false);
    addMesh(torso, GEO.box, bagMat, [0, 0.3, frontZ(0.3) + 0.012], [0.055, 0.7, 0.03], [0.04, 0, -0.62], false);
    addMesh(torso, GEO.box, bagMat, [0, 0.3, -frontZ(0.3) - 0.006], [0.055, 0.7, 0.03], [-0.03, 0, 0.62], false);
    addMesh(torso, GEO.box, gold, [0.02, 0.44, frontZ(0.44) + 0.026], [0.036, 0.036, 0.016], [0.04, 0, -0.62], false);
  }
  if (p.bandolier) {
    const bz = frontZ(0.3) + 0.014;
    addMesh(torso, GEO.box, leatherD, [0, 0.3, bz], [0.07, 0.74, 0.032], [0.04, 0, 0.72], false);
    addMesh(torso, GEO.box, leatherD, [0, 0.3, -bz + 0.006], [0.07, 0.74, 0.032], [-0.03, 0, -0.72], false);
    const vialMat = M(0x3f7f5f, { roughness: 0.3, metalness: 0.1 });
    const corkMat = M(0x8a6a42, { roughness: 0.9 });
    for (let i = 0; i < 3; i++) {
      const t = 0.16 - i * 0.16, vx = -Math.sin(0.72) * t, vy = 0.3 + Math.cos(0.72) * t;
      const g = new THREE.Group(); g.position.set(vx, vy, bz + 0.02); g.rotation.z = 0.72; torso.add(g);
      addMesh(g, GEO.cyl, vialMat, [0, 0, 0], [0.024, 0.075, 0.024], [0, 0, 0], false);
      addMesh(g, GEO.cyl, corkMat, [0, 0.05, 0], [0.017, 0.025, 0.017], [0, 0, 0], false);
    }
  }

  // ---------- head ----------
  const head = new THREE.Group(); head.position.set(0, 0.6, 0); torso.add(head);
  // neck with tendons and Adam's apple
  addMesh(head, GEO.cyl, skinDark, [0, 0.03, 0], [0.075, 0.13, 0.075]);
  for (const s of [-1, 1]) addMesh(head, GEO.fore, skinDark, [s * 0.047, 0.055, 0.03], [0.045, 0.72, 0.05], [0.12, 0, s * 0.24], false);
  addMesh(head, GEO.sphere, skin, [0, 0.082, 0.076], [0.02, 0.03, 0.016], [0.1, 0, 0], false);
  // skull, jaw and chin
  addMesh(head, GEO.head, skin, [0, 0.17, 0], [0.95, 1.06, 0.95]);
  addMesh(head, GEO.sphere, skin, [0, 0.115, 0.042], [0.125, 0.105, 0.115]);
  addMesh(head, GEO.sphere, skin, [0, 0.085, 0.045], [0.108 * fem, 0.072, 0.102]);
  addMesh(head, GEO.sphere, skin, [0, 0.064, 0.109], [0.044 * fem, 0.033, 0.034], [0.15, 0, 0]);
  for (const s of [-1, 1]) {
    addMesh(head, GEO.sphere, skin, [s * 0.076, 0.094, 0.035], [0.034, 0.046, 0.05], [0, 0, s * 0.2], false);
    addMesh(head, GEO.sphere, skin, [s * 0.078, 0.138, 0.092], [0.05, 0.052, 0.04], [0, 0, 0], false);
    addMesh(head, GEO.sphere, skin, [s * 0.09, 0.168, 0.082], [0.036, 0.024, 0.034], [0, 0, s * -0.25], false);
    addMesh(head, GEO.sphere, skinDark, [s * 0.121, 0.2, 0.052], [0.03, 0.048, 0.046], [0, 0, 0], false);
    addMesh(head, GEO.sphere, skin, [s * 0.056, 0.223, 0.126], [0.048, 0.012, 0.022], [0.18, 0, s * -0.12], false);
    addMesh(head, GEO.sphere, skinDark, [s * 0.057, 0.197, 0.124], [0.043, 0.033, 0.026], [0, 0, 0], false);
    // ear: helix ring and lobe
    addMesh(head, GEO.sphere, skin, [s * 0.152, 0.165, 0.0], [0.035, 0.06, 0.032]);
    addMesh(head, GEO.sphere, skinDark, [s * 0.161, 0.166, 0.006], [0.017, 0.036, 0.021], [0, 0, 0], false);
    addMesh(head, GEO.torus, skinDark, [s * 0.16, 0.168, 0.003], [0.026, 0.044, 0.022], [0, s * 1.15, 0.15], false);
    addMesh(head, GEO.sphere, skin, [s * 0.154, 0.132, 0.004], [0.02, 0.02, 0.02], [0, 0, 0], false);
  }
  // nose: bridge, tip, wings and nostrils
  addMesh(head, GEO.sphere, skin, [0, 0.156, 0.15], [0.03, 0.062, 0.045], [-0.12, 0, 0]);
  addMesh(head, GEO.sphere, skinLight, [0, 0.136, 0.176], [0.031, 0.029, 0.03], [0, 0, 0], false);
  for (const s of [-1, 1]) {
    addMesh(head, GEO.sphere, skin, [s * 0.022, 0.129, 0.157], [0.015, 0.016, 0.019], [0, 0, s * 0.2], false);
    addMesh(head, GEO.sphere, skinDark, [s * 0.016, 0.123, 0.17], [0.0105, 0.0065, 0.009], [0.25, 0, 0], false);
  }
  // eyes, lids, brows
  for (const s of [-1, 1]) {
    addMesh(head, GEO.eye, eyeW, [s * 0.055, 0.198, 0.132], [0.86, 0.76, 0.58], [0, 0, 0], false);
    addMesh(head, GEO.pupil, iris, [s * 0.055, 0.197, 0.1503], [1.15, 1.15, 0.56], [0, 0, 0], false);
    addMesh(head, GEO.torus, pupil, [s * 0.055, 0.197, 0.1533], [0.0165, 0.0165, 0.006], [0, 0, 0], false);
    addMesh(head, GEO.pupil, pupil, [s * 0.055, 0.197, 0.1553], [0.74, 0.74, 0.46], [0, 0, 0], false);
    addMesh(head, GEO.glint, glint, [s * 0.055 + 0.0058, 0.204, 0.159], [1, 1, 1], [0, 0, 0], false);
    // eyelids: upper fold, lower lid and lash line
    addMesh(head, GEO.sphere, skinDark, [s * 0.055, 0.2135, 0.142], [0.036, 0.0105, 0.02], [0.35, 0, s * 0.06], false);
    addMesh(head, GEO.sphere, skin, [s * 0.055, 0.1825, 0.139], [0.033, 0.0075, 0.017], [-0.15, 0, s * 0.04], false);
    addMesh(head, GEO.box, hairDark, [s * 0.055, 0.209, 0.149], [0.04, 0.0036, 0.009], [0.3, 0, s * 0.08], false);
    addMesh(head, GEO.box, hair, [s * 0.058, 0.236 + (p.feminine ? 0.006 : 0), 0.146], [p.feminine ? 0.056 : 0.068, p.feminine ? 0.014 : 0.02, 0.028], [0.1, 0, s * (p.angry ? 0.3 : 0.06)], false);
    addMesh(head, GEO.box, hairDark, [s * 0.105, 0.231 + (p.feminine ? 0.006 : 0), 0.132], [0.028, 0.016, 0.026], [0.1, s * -0.35, s * (p.angry ? 0.18 : -0.1)], false);
  }
  // mouth: rounded lips, cupid's bow, corners and mouth line
  const lipW = p.feminine ? 0.052 : 0.062;
  addMesh(head, GEO.sphere, lip, [0, 0.088, 0.146], [lipW, 0.011, 0.014], [0.12, 0, 0], false);
  addMesh(head, GEO.sphere, lipLower, [0, 0.074, 0.145], [lipW * 0.88, 0.014, 0.017], [0.2, 0, 0], false);
  addMesh(head, GEO.box, mouthLine, [0, 0.0812, 0.147], [lipW * 1.25, 0.0032, 0.006], [0.12, 0, 0], false);
  for (const s of [-1, 1]) {
    addMesh(head, GEO.sphere, lip, [s * 0.015, 0.093, 0.149], [0.017, 0.008, 0.011], [0.1, 0, s * -0.25], false);
    addMesh(head, GEO.sphere, lip, [s * 0.038, 0.081, 0.142], [0.014, 0.008, 0.012], [0.12, 0, s * (p.angry ? -0.45 : 0.15)], false);
  }

  // hair
  const hs = p.hairStyle;
  if (hs !== 'bald' && !p.hood) {
    addMesh(head, GEO.hairCap, hair, [0, 0.18, -0.012], [1.04, 1.04, 1.04], [-0.3, 0, 0]);
    addMesh(head, GEO.sphere, hair, [0, 0.13, -0.085], [0.152, 0.16, 0.105]);
    addMesh(head, GEO.sphere, hair, [0, 0.272, -0.02], [0.148, 0.064, 0.142], [-0.12, 0, 0]);
    for (const s of [-1, 1]) addMesh(head, GEO.sphere, hair, [s * 0.143, 0.195, 0.045], [0.032, 0.07, 0.048], [0, 0, s * 0.12], false);
    // sideburns and layered side clumps for volume
    for (const s of [-1, 1]) {
      addMesh(head, GEO.sphere, hairDark, [s * 0.148, 0.235, 0.0], [0.034, 0.085, 0.07], [0, 0, s * 0.15], false);
      addMesh(head, GEO.box, hair, [s * 0.137, 0.157, 0.058], [0.02, 0.065, 0.034], [0.08, s * 0.2, s * 0.05], false);
    }
    // face-framing locks on longer styles
    if (hs !== 'short') {
      for (const s of [-1, 1]) addMesh(head, GEO.sphere, hair, [s * 0.118, 0.14, 0.082], [0.026, 0.085, 0.03], [0.05, 0, s * 0.12], false);
    }
    if (hs === 'short') {
      addMesh(head, GEO.sphere, hair, [0.038, 0.288, 0.078], [0.1, 0.05, 0.075], [0.3, 0.2, -0.16], false);
      addMesh(head, GEO.sphere, hairDark, [-0.07, 0.278, 0.062], [0.075, 0.048, 0.07], [0.25, -0.2, 0.2], false);
      addMesh(head, GEO.sphere, hair, [-0.02, 0.297, 0.04], [0.09, 0.036, 0.08], [0.15, 0.1, 0.12], false);
      addMesh(head, GEO.sphere, hairDark, [0.09, 0.268, 0.03], [0.055, 0.045, 0.07], [0.1, 0.3, -0.25], false);
    }
  }
  if (hs === 'braid') {
    addMesh(head, GEO.sphere, hair, [-0.125, 0.19, 0.062], [0.058, 0.13, 0.072], [0, 0, -0.1]);
    addMesh(head, GEO.sphere, hair, [0.125, 0.19, 0.062], [0.058, 0.13, 0.072], [0, 0, 0.1]);
    addMesh(head, GEO.sphere, hair, [-0.075, 0.268, 0.088], [0.085, 0.048, 0.06], [0.3, 0, 0.35], false);
    addMesh(head, GEO.sphere, hair, [0.07, 0.27, 0.086], [0.08, 0.048, 0.06], [0.3, 0, -0.32], false);
    const braid = new THREE.Group(); braid.position.set(0.09, 0.1, -0.15); head.add(braid);
    for (let i = 0; i < 7; i++) {
      addMesh(braid, GEO.sphere, i % 2 ? hairDark : hair, [Math.sin(i * 1.5) * 0.03, -i * 0.078, -0.03 - i * 0.014], [0.064 - i * 0.005, 0.07, 0.064 - i * 0.005]);
    }
    addMesh(braid, GEO.cyl, accent, [0.02, -0.56, -0.1], [0.032, 0.05, 0.032], [0.2, 0, 0]);
    addMesh(braid, GEO.sphere, accent, [0.02, -0.6, -0.105], [0.048, 0.035, 0.04], [0.2, 0, 0], false);
    root.userData.braid = braid;
  } else if (hs === 'bun') {
    addMesh(head, GEO.sphere, hair, [0, 0.27, -0.14], [0.098, 0.098, 0.088]);
    addMesh(head, GEO.torus, hairDark, [0, 0.24, -0.12], [0.062, 0.062, 0.16], [0.9, 0, 0], false);
    addMesh(head, GEO.cyl, accent, [0.065, 0.3, -0.15], [0.014, 0.17, 0.014], [0.2, 0, 0.8], false);
  } else if (hs === 'ponytail') {
    addMesh(head, GEO.torus, hairDark, [0, 0.235, -0.135], [0.052, 0.052, 0.16], [0.5, 0, 0], false);
    const tg = new THREE.Group(); tg.position.set(0, 0.24, -0.13); head.add(tg);
    for (let i = 0; i < 5; i++) addMesh(tg, GEO.sphere, i % 2 ? hairDark : hair, [0, -0.085 - i * 0.1, -0.065 - i * 0.024], [0.076 - i * 0.01, 0.09, 0.076 - i * 0.01], [0.2, 0, 0]);
    root.userData.braid = tg;
  } else if (hs === 'long') {
    addMesh(head, GEO.sphere, hair, [0, 0.05, -0.085], [0.16, 0.27, 0.115]);
    addMesh(head, GEO.sphere, hairDark, [-0.145, 0.04, -0.07], [0.055, 0.21, 0.07], [0, 0, 0.08], false);
    addMesh(head, GEO.sphere, hair, [0.145, 0.04, -0.07], [0.055, 0.21, 0.07], [0, 0, -0.08], false);
    if (p.feminine) {
      addMesh(head, GEO.sphere, hair, [-0.132, 0.13, 0.045], [0.052, 0.185, 0.072]);
      addMesh(head, GEO.sphere, hair, [0.132, 0.13, 0.045], [0.052, 0.185, 0.072]);
      addMesh(head, GEO.sphere, hair, [-0.06, 0.272, 0.085], [0.08, 0.045, 0.06], [0.3, 0, 0.35], false);
      addMesh(head, GEO.sphere, hair, [0.07, 0.27, 0.085], [0.075, 0.045, 0.06], [0.3, 0, -0.3], false);
    }
  } else if (hs === 'bald') {
    addMesh(head, GEO.sphere, hair, [-0.14, 0.15, -0.035], [0.042, 0.075, 0.085]);
    addMesh(head, GEO.sphere, hair, [0.14, 0.15, -0.035], [0.042, 0.075, 0.085]);
    addMesh(head, GEO.sphere, hair, [0, 0.13, -0.1], [0.12, 0.085, 0.06], [0, 0, 0], false);
  }
  if (p.earrings) for (const s of [-1, 1]) addMesh(head, GEO.torus, gold, [s * 0.155, 0.128, 0.012], [0.024, 0.03, 0.035], [0, s * 0.5, 0], false);
  if (p.hood) {
    const hc = M(p.hoodColor, { roughness: 0.94, bumpMap: bumpWeave(), bumpScale: 0.5 });
    addMesh(head, GEO.hairCap, hc, [0, 0.18, -0.018], [1.15, 1.15, 1.15], [-0.18, 0, 0]);
    addMesh(head, GEO.sphere, hc, [0, 0.12, -0.09], [0.2, 0.225, 0.155]);
    addMesh(head, GEO.torus, hc, [0, 0.17, 0.105], [0.158, 0.175, 0.38], [0.15, 0, 0]);
    addMesh(head, GEO.cone, hc, [0, 0.2, -0.2], [0.1, 0.2, 0.12], [-1.9, 0, 0]);
    addMesh(torso, GEO.torus, hc, [0, 0.555, -0.02], [0.245 * bk, 0.21 * bk, 0.42], [Math.PI / 2 + 0.18, 0, 0]);
  }
  // beards
  if (p.beard === 'full' || p.beard === 'grey') {
    const grey = p.beard === 'grey';
    const bc = grey ? M(0xc4beb1, { roughness: 0.9, bumpMap: bumpHair(), bumpScale: 0.4 }) : hair;
    const bcD = grey ? M(0x989286, { roughness: 0.92 }) : hairDark;
    addMesh(head, GEO.sphere, bc, [0, 0.07, 0.076], [0.146, 0.14, 0.108]);
    addMesh(head, GEO.sphere, bc, [0, 0.015, 0.092], [0.1, 0.15, 0.085]);
    addMesh(head, GEO.sphere, bcD, [0, -0.048, 0.085], [0.068, 0.085, 0.062], [0.12, 0, 0], false);
    addMesh(head, GEO.sphere, bc, [0, -0.03, 0.108], [0.055, 0.075, 0.055], [0.15, 0, 0], false);
    addMesh(head, GEO.sphere, bc, [0, 0.126, 0.158], [0.062, 0.017, 0.026], [0, 0, 0], false);
    for (const s of [-1, 1]) {
      addMesh(head, GEO.sphere, bc, [s * 0.132, 0.155, 0.022], [0.038, 0.115, 0.065]);
      addMesh(head, GEO.sphere, bcD, [s * 0.102, 0.045, 0.098], [0.045, 0.09, 0.055], [0, 0, s * 0.25], false);
      addMesh(head, GEO.box, bc, [s * 0.045, 0.124, 0.156], [0.084, 0.03, 0.038], [0, 0, s * 0.24], false);
      addMesh(head, GEO.box, bcD, [s * 0.088, 0.113, 0.148], [0.03, 0.062, 0.03], [0, 0, s * 0.46], false);
      addMesh(head, GEO.sphere, bc, [s * 0.126, 0.15, 0.048], [0.04, 0.07, 0.055], [0, 0, s * 0.3], false);
      addMesh(head, GEO.sphere, bcD, [s * 0.04, 0.018, 0.122], [0.04, 0.052, 0.04], [0, 0, s * 0.2], false);
    }
  } else if (p.beard === 'mustache') {
    addMesh(head, GEO.sphere, hair, [0, 0.123, 0.158], [0.026, 0.014, 0.022], [0, 0, 0], false);
    for (const s of [-1, 1]) {
      addMesh(head, GEO.box, hair, [s * 0.045, 0.122, 0.155], [0.082, 0.028, 0.035], [0, 0, s * 0.22], false);
      addMesh(head, GEO.box, hair, [s * 0.09, 0.118, 0.148], [0.028, 0.05, 0.028], [0, 0, s * 0.5], false);
    }
  } else if (p.beard === 'stubble') {
    const st = M(new THREE.Color(p.hair).lerp(new THREE.Color(p.skin), 0.45), { roughness: 0.95, kind: 'skin' });
    addMesh(head, GEO.sphere, st, [0, 0.08, 0.052], [0.146, 0.112, 0.116]);
    addMesh(head, GEO.sphere, st, [0, 0.042, 0.072], [0.104, 0.07, 0.085], [0, 0, 0], false);
  }
  // hats
  const hatMat = M(p.hatColor, { roughness: p.hat === 'straw' ? 0.95 : 0.72, bumpMap: p.hat === 'straw' ? bumpStraw() : bumpLeather(), bumpScale: p.hat === 'straw' ? 0.6 : 0.3 });
  if (p.hat === 'wide') {
    addMesh(head, GEO.disc, hatMat, [0, 0.325, 0.0], [0.36, 0.03, 0.34], [0.05, 0, 0.05]);
    addMesh(head, GEO.torus, hatMat, [0, 0.325, 0.0], [0.355, 0.335, 0.16], [Math.PI / 2 + 0.05, 0, 0.05]);
    addMesh(head, GEO.cylTop, hatMat, [0, 0.415, -0.005], [0.17, 0.195, 0.165], [0.02, 0, 0.04]);
    addMesh(head, GEO.sphere, hatMat, [0, 0.512, -0.005], [0.15, 0.034, 0.147], [0.02, 0, 0.04], false);
    addMesh(head, GEO.cyl, accent, [0, 0.358, -0.004], [0.176, 0.05, 0.171], [0.02, 0, 0.04]);
    addMesh(head, GEO.box, gold, [0.02, 0.358, 0.168], [0.05, 0.055, 0.022], [0.02, 0, 0.04], false);
    if (p.feather) {
      addMesh(head, GEO.sphere, M(p.featherColor, { roughness: 0.8, bumpMap: bumpHair(), bumpScale: 0.3 }), [0.22, 0.455, -0.085], [0.032, 0.18, 0.048], [0.15, 0, -0.55], false);
      addMesh(head, GEO.sphere, M(0xd1a955, { roughness: 0.8 }), [0.192, 0.378, -0.088], [0.02, 0.09, 0.032], [0.15, 0, -0.55], false);
    }
  } else if (p.hat === 'cap') {
    addMesh(head, GEO.cyl, hatMat, [0, 0.312, -0.01], [0.174, 0.08, 0.172], [0.06, 0, 0]);
    addMesh(head, GEO.sphere, hatMat, [0, 0.335, -0.01], [0.176, 0.075, 0.173], [0.06, 0, 0]);
    addMesh(head, GEO.sphereLo, hatMat, [0, 0.406, -0.012], [0.024, 0.016, 0.024], [0, 0, 0], false);
    addMesh(head, GEO.box, hatMat, [0, 0.285, 0.19], [0.25, 0.024, 0.18], [0.14, 0, 0]);
    addMesh(head, GEO.torus, accent, [0, 0.292, -0.01], [0.172, 0.17, 0.08], [Math.PI / 2 + 0.06, 0, 0], false);
  } else if (p.hat === 'straw') {
    addMesh(head, GEO.disc, hatMat, [0, 0.322, 0], [0.4, 0.028, 0.38], [0.05, 0, 0.03]);
    addMesh(head, GEO.torus, hatMat, [0, 0.322, 0], [0.395, 0.375, 0.12], [Math.PI / 2 + 0.05, 0, 0.03]);
    addMesh(head, GEO.cylTop, hatMat, [0, 0.39, 0], [0.19, 0.125, 0.185]);
    addMesh(head, GEO.sphere, hatMat, [0, 0.455, 0], [0.16, 0.03, 0.155], [0, 0, 0], false);
    addMesh(head, GEO.cyl, accent, [0, 0.348, 0], [0.195, 0.04, 0.19]);
    for (let i = 0; i < 5; i++) {
      const a = i * 1.26 + 0.4;
      addMesh(head, GEO.box, hatMat, [Math.sin(a) * 0.38, 0.303, Math.cos(a) * 0.36], [0.02, 0.07, 0.015], [0, a, (i % 2 ? 1 : -1) * 0.3], false);
    }
  } else if (p.hat === 'top') {
    const hm = M(0x1d1a1c, { roughness: 0.46, bumpMap: bumpWeave(), bumpScale: 0.15 });
    addMesh(head, GEO.disc, hm, [0, 0.325, 0], [0.29, 0.03, 0.28], [0.02, 0, -0.03]);
    addMesh(head, GEO.torus, hm, [0, 0.325, 0], [0.285, 0.275, 0.12], [Math.PI / 2 + 0.02, 0, -0.03]);
    addMesh(head, GEO.cylTop, hm, [0, 0.5, -0.006], [0.19, 0.35, 0.185], [0.02, 0, -0.03]);
    addMesh(head, GEO.cyl, accent, [0, 0.368, -0.002], [0.197, 0.07, 0.192], [0.02, 0, -0.03]);
    addMesh(head, GEO.box, gold, [0.0, 0.368, 0.183], [0.075, 0.08, 0.026], [0.02, 0, -0.03]);
    addMesh(head, GEO.sphereLo, gold, [0.0, 0.368, 0.198], [0.03, 0.03, 0.018], [0, 0, 0], false);
  } else if (p.hat === 'bandana') {
    const bm = M(p.accent, { roughness: 0.92, bumpMap: bumpWeave(), bumpScale: 0.45, side: THREE.DoubleSide });
    addMesh(head, GEO.hairCap, bm, [0, 0.175, -0.012], [1.01, 1.0, 1.01], [-0.3, 0, 0]);
    addMesh(head, GEO.sphere, bm, [0.04, 0.15, -0.185], [0.055, 0.052, 0.05]);
    addMesh(head, GEO.box, bm, [0.115, 0.075, -0.19], [0.055, 0.21, 0.03], [0.3, 0, -0.42]);
    addMesh(head, GEO.box, bm, [0.03, 0.06, -0.205], [0.05, 0.18, 0.03], [0.25, 0, 0.16]);
    addMesh(head, GEO.box, accentDark, [0.16, -0.01, -0.195], [0.04, 0.12, 0.026], [0.3, 0, -0.62], false);
  }

  // ---------- arms & hands ----------
  const armX = 0.295 * bk * (p.feminine ? 0.94 : 1);
  const wrapMat = accentDark;
  const gloveMat = M(0x2a1a12, { roughness: 0.68, bumpMap: bumpLeather(), bumpScale: 0.35 });
  function makeArm(side) {
    const arm = new THREE.Group(); arm.position.set(side * armX, 0.475, 0); torso.add(arm);
    if (p.shoulderPads) {
      addMesh(arm, GEO.sphere, leatherD, [0, 0.005, 0], [0.14 * bk, 0.105, 0.13]);
      addMesh(arm, GEO.cyl, gold, [0, -0.07, 0], [0.094 * bk, 0.028, 0.094 * bk], [0, 0, 0], false);
      addMesh(arm, GEO.sphereLo, gold, [side * 0.065, 0.07, 0.035], [0.022, 0.022, 0.022], [0, 0, 0], false);
    } else {
      addMesh(arm, GEO.sphere, sleeves, [0, -0.005, 0], [0.102 * bk * fem, 0.095, 0.1]);
    }
    addMesh(arm, GEO.arm, sleeves, [0, -0.17, 0], [bk, 1 + (bk - 1) * 0.3, bk]);
    const cuffMat = p.rolledSleeves ? sleeves : (p.vest || p.poncho ? shirt : sleeves);
    addMesh(arm, GEO.cyl, cuffMat, [0, -0.278, 0], [(p.rolledSleeves ? 0.09 : 0.082) * bk, p.rolledSleeves ? 0.062 : 0.035, (p.rolledSleeves ? 0.09 : 0.082) * bk]);
    const elbow = new THREE.Group(); elbow.position.set(0, -0.33, 0); arm.add(elbow);
    addMesh(elbow, GEO.fore, foreCol, [0, -0.155, 0], [bk * 0.96, 1, bk * 0.96]);
    if (p.gloves) {
      addMesh(elbow, GEO.cyl, gloveMat, [0, -0.258, 0], [0.076 * bk, 0.095, 0.076 * bk]);
      addMesh(elbow, GEO.cyl, accent, [0, -0.218, 0], [0.079 * bk, 0.026, 0.079 * bk], [0, 0, 0], false);
    } else {
      addMesh(elbow, GEO.cyl, p.rolledSleeves ? wrapMat : leather, [0, -0.262, 0], [0.073 * bk, 0.05, 0.073 * bk]);
      addMesh(elbow, GEO.cyl, p.rolledSleeves ? wrapMat : leather, [0, -0.235, 0], [0.076 * bk, 0.02, 0.076 * bk], [0, 0, 0], false);
    }
    const handMat = p.gloves ? gloveMat : skin;
    addMesh(elbow, GEO.hand, handMat, [0, -0.318, 0.012], [0.88, 0.98, 0.8]);
    addMesh(elbow, GEO.thumb, handMat, [-side * 0.062, -0.302, 0.045], [1, 1, 1], [0.5, 0, -side * 0.6], false);
    addMesh(elbow, GEO.thumb, handMat, [-side * 0.075, -0.336, 0.07], [0.9, 0.9, 0.9], [0.9, 0, -side * 0.5], false);
    // four fingers in two phalanges, with knuckles and nails
    for (let f = 0; f < 4; f++) {
      const fx = (f - 1.5) * 0.026;
      const len = [0.82, 0.98, 0.94, 0.76][f];
      const sp = (f - 1.5) * 0.07;
      addMesh(elbow, GEO.finger, handMat, [fx, -0.383, 0.026], [0.95, len, 0.95], [0.22, 0, sp], false);
      addMesh(elbow, GEO.finger, handMat, [fx + sp * 0.012, -0.41, 0.04], [0.82, len * 0.82, 0.82], [0.48, 0, sp * 1.3], false);
      addMesh(elbow, GEO.sphereLo, handMat, [fx, -0.367, 0.048], [0.017, 0.016, 0.015], [0, 0, 0], false);
      if (!p.gloves) addMesh(elbow, GEO.sphereLo, nailMat, [fx + sp * 0.014, -0.443, 0.052], [0.011, 0.014, 0.006], [0.5, 0, sp * 1.3], false);
    }
    if (p.gloves) {
      addMesh(elbow, GEO.box, leatherD, [0, -0.288, 0.04], [0.118, 0.048, 0.09], [0.1, 0, 0], false);
      addMesh(elbow, GEO.box, leatherD, [0, -0.362, 0.042], [0.11, 0.02, 0.085], [0.15, 0, 0], false);
      addMesh(elbow, GEO.box, leatherD, [0, -0.398, 0.042], [0.096, 0.026, 0.062], [0.32, 0, 0], false);
    }
    return { arm, elbow };
  }
  const L = makeArm(1), R = makeArm(-1);
  const socket = new THREE.Group(); socket.position.set(0, -0.315, 0.025); R.elbow.add(socket);

  // ---------- legs & boots ----------
  const kneePatchMat = M(new THREE.Color(p.pants).multiplyScalar(0.86), { roughness: 0.94, bumpMap: bumpWeave(), bumpScale: 0.4 });
  const bootlaceMat = leatherD;
  function makeLeg(side) {
    const leg = new THREE.Group(); leg.position.set(side * 0.145 * bk, -0.05, 0); hips.add(leg);
    addMesh(leg, GEO.leg, pants, [0, -0.19, 0], [bk * (p.feminine ? 0.92 : 1), 1, bk * 0.95]);
    // trouser folds on the thigh and knee
    addMesh(leg, GEO.torus, pants, [0, -0.33, 0.006], [0.098 * bk * (p.feminine ? 0.92 : 1), 0.1, 0.082], [Math.PI / 2 + 0.12, 0, 0.08], false);
    const knee = new THREE.Group(); knee.position.set(0, -0.41, 0); leg.add(knee);
    addMesh(knee, GEO.shin, pants, [0, -0.2, 0], [bk * 0.9, 1, bk * 0.9]);
    addMesh(knee, GEO.torus, pants, [0, -0.03, 0.004], [0.094 * bk, 0.108, 0.086], [Math.PI / 2 + 0.1, 0, -0.06], false);
    addMesh(knee, GEO.torus, pants, [0, -0.115, 0.002], [0.088 * bk, 0.1, 0.082], [Math.PI / 2 - 0.08, 0, 0.05], false);
    if (p.rolledSleeves || p.apron) addMesh(knee, GEO.box, kneePatchMat, [0, -0.02, 0.062], [0.115, 0.1, 0.04], [0.08, 0, 0], false);
    addMesh(knee, GEO.cyl, boots, [0, -0.322, 0.004], [0.108 * bk, 0.2, 0.105 * bk]);
    addMesh(knee, GEO.cyl, bootCuffMat, [0, -0.245, 0.004], [0.121 * bk, 0.072, 0.118 * bk]);
    addMesh(knee, GEO.torus, bootCuffMat, [0, -0.35, 0.002], [0.09 * bk, 0.098, 0.086 * bk], [Math.PI / 2 + 0.06, 0, 0], false);
    addMesh(knee, GEO.box, boots, [0, -0.405, 0.06], [0.17 * bk, 0.12, 0.27]);
    addMesh(knee, GEO.sphere, boots, [0, -0.412, 0.186], [0.083 * bk, 0.056, 0.075]);
    addMesh(knee, GEO.box, leatherD, [0, -0.47, 0.06], [0.19 * bk, 0.038, 0.305], [0, 0, 0], false);
    addMesh(knee, GEO.box, leatherD, [0, -0.482, -0.05], [0.172 * bk, 0.03, 0.115], [0, 0, 0], false);
    addMesh(knee, GEO.box, leatherD, [0, -0.452, -0.075], [0.17 * bk, 0.055, 0.08], [0, 0, 0], false);
    for (let i = 0; i < 3; i++) addMesh(knee, GEO.box, bootlaceMat, [0, -0.335 - i * 0.032, 0.098 + i * 0.008], [0.082, 0.011, 0.018], [0.22, 0, (i % 2 ? 0.1 : -0.1)], false);
    addMesh(knee, GEO.box, gold, [0, -0.305, 0.108 * bk + 0.004], [0.05, 0.042, 0.022], [0, 0, 0], false);
    return { leg, knee };
  }
  const LL = makeLeg(1), RL = makeLeg(-1);

  // Collapse every rigid group (joints, scarves, braids, accessory pouches) into
  // per-category vertex-coloured batches. Joint animation is unchanged.
  const grpList = [];
  root.traverse(o => { if (o.isGroup) grpList.push(o); });
  for (const grp of grpList) mergeRigidChildren(grp, getCatMat);

  const rig = {
    root, body, hips, torso, head, root_: root,
    armL: L.arm, armR: R.arm, elbowL: L.elbow, elbowR: R.elbow,
    legL: LL.leg, legR: RL.leg, kneeL: LL.knee, kneeR: RL.knee,
    socket, materials: mats, preset: p, weapon: null, weaponKind: 'fists',
    weaponTipLocal: new THREE.Vector3(0, 1, 0), weaponBaseLocal: new THREE.Vector3(0, 0.2, 0), weaponTrailColor: 0xffd08a,
    _flashT: 0, height: 1.85 * p.scale, radius: 0.38 * p.scale * (p.bulk > 1.15 ? 1.15 : 1),
    setWeapon(kind) {
      if (this.weapon) {
        this.socket.remove(this.weapon);
        this.weapon.traverse(o => { if (o.isMesh) { o.geometry.dispose(); if (o.material && !this.materials.includes(o.material)) o.material.dispose(); } });
      }
      this.weaponKind = kind || 'fists';
      this.weapon = createWeapon(this.weaponKind);
      if (this.weapon) {
        this.weapon.traverse(o => { if (o.isMesh) o.userData.ownsGeometry = true; });
        this.socket.add(this.weapon);
        const u = this.weapon.userData;
        this.weaponTipLocal.copy(u.tip); this.weaponBaseLocal.copy(u.base); this.weaponTrailColor = u.trail;
      }
    },
    dispose() {
      const seen = new Set();
      this.root.traverse(o => {
        if (!o.isMesh) return;
        if (o.userData.ownsGeometry && o.geometry) o.geometry.dispose();
        const ml = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
        for (const m of ml) { if (!seen.has(m)) { seen.add(m); m.dispose(); } }
      });
      this.materials.forEach(m => m.dispose());
    },
  };
  const accessory = root.userData;
  rig.scarfTails = accessory.scarfTails || null;
  rig.braid = accessory.braid || null;
  rig.setWeapon(weaponKind);
  root.userData.rig = rig;
  return rig;
}
