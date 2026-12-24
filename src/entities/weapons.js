import * as THREE from 'three';
import { surfaceMaps } from '../core/pbr.js';

const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0, ...o });
// Blender detail maps shared by all weapon materials (normal + roughness).
const metalMaps = surfaceMaps('metal', { repeat: 2, maps: ['normalMap', 'roughnessMap'] });
const woodMaps = surfaceMaps('wood', { repeat: 1, maps: ['normalMap', 'roughnessMap'] });
const leatherMaps = surfaceMaps('leather', { repeat: 2, maps: ['normalMap', 'roughnessMap'] });
const steel = () => M(0x9aa3ae, { metalness: 0.88, roughness: 1, ...metalMaps });
const darkSteel = () => M(0x4c525c, { metalness: 0.82, roughness: 1, ...metalMaps });
const gold = () => M(0xc9963a, { metalness: 0.9, roughness: 1, ...metalMaps });
const wood = (c = 0x8a5a32) => M(c, { roughness: 1, ...woodMaps });
const leather = () => M(0x352118, { roughness: 1, ...leatherMaps });

function add(g, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  m.castShadow = true; m.receiveShadow = true;
  g.add(m); return m;
}

function extrude(points, depth, mat, bevel = 0.008) {
  const sh = new THREE.Shape();
  points.forEach(([x, y], i) => i === 0 ? sh.moveTo(x, y) : sh.lineTo(x, y));
  sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, steps: 1 });
  geo.translate(0, 0, -depth / 2);
  return new THREE.Mesh(geo, mat);
}

function gripWrap(g, y0, y1, r) {
  const m = leather();
  for (let y = y0; y < y1; y += 0.055) add(g, new THREE.CylinderGeometry(r, r, 0.05, 10), m, 0, y, 0, 0, 0, 0);
}

function makeWood() {
  const g = new THREE.Group();
  const wm = wood(0x8d5a2b), wd = wood(0x5a351b);
  gripWrap(g, -0.06, 0.17, 0.036);
  add(g, new THREE.CylinderGeometry(0.045, 0.045, 0.06, 10), wd, 0, 0.19, 0);
  add(g, new THREE.BoxGeometry(0.3, 0.05, 0.085), wd, 0, 0.215, 0);
  add(g, new THREE.SphereGeometry(0.05, 10, 8), wd, 0, 0.245, 0);
  const blade = extrude([[-0.058, 0.24], [-0.075, 0.94], [-0.03, 1.1], [0, 1.16], [0.03, 1.1], [0.075, 0.94], [0.058, 0.24]], 0.042, wm, 0.01);
  blade.castShadow = true; g.add(blade);
  add(g, new THREE.BoxGeometry(0.022, 0.72, 0.062), wd, 0, 0.68, 0);
  add(g, new THREE.CylinderGeometry(0.04, 0.04, 0.04, 8), wd, 0, 0.82, 0);
  g.userData = { tip: new THREE.Vector3(0, 1.15, 0), base: new THREE.Vector3(0, 0.25, 0), trail: 0xffd08a, kind: 'wood' };
  return g;
}

function makeAxe() {
  const g = new THREE.Group();
  const wm = wood(0x7a4b27), wd = wood(0x4b2d18), st = steel(), ds = darkSteel();
  add(g, new THREE.CylinderGeometry(0.034, 0.042, 1.5, 10), wm, 0, 0.57, 0);
  gripWrap(g, -0.12, 0.32, 0.042);
  add(g, new THREE.SphereGeometry(0.052, 10, 8), ds, 0, 1.32, 0);
  add(g, new THREE.CylinderGeometry(0.06, 0.06, 0.07, 10), ds, 0, -0.16, 0);
  add(g, new THREE.BoxGeometry(0.13, 0.26, 0.115), st, 0, 1.08, 0);
  const blade = extrude([[0.06, 0.16], [0.27, 0.23], [0.44, 0.08], [0.47, 0.0], [0.43, -0.09], [0.27, -0.22], [0.06, -0.14]], 0.055, st, 0.012);
  blade.position.set(0.0, 1.08, 0); blade.castShadow = true; g.add(blade);
  add(g, new THREE.BoxGeometry(0.1, 0.2, 0.1), ds, -0.075, 1.08, 0);
  // bright edge detail
  add(g, new THREE.BoxGeometry(0.016, 0.24, 0.06), M(0xd7dde4, { metalness: 0.95, roughness: 0.16 }), 0.455, 1.03, 0, 0, 0, 0.12);
  add(g, new THREE.BoxGeometry(0.05, 0.1, 0.125), wd, 0.02, 1.08, 0);
  g.userData = { tip: new THREE.Vector3(0.4, 1.08, 0), base: new THREE.Vector3(0, 0.2, 0), trail: 0xffb060, kind: 'axe' };
  return g;
}

function makeSpear() {
  const g = new THREE.Group();
  const wm = wood(0x6f452b), st = steel(), ds = darkSteel();
  add(g, new THREE.CylinderGeometry(0.026, 0.03, 2.02, 10), wm, 0, 0.45, 0);
  gripWrap(g, -0.05, 0.32, 0.034);
  add(g, new THREE.CylinderGeometry(0.042, 0.042, 0.12, 10), ds, 0, 1.44, 0);
  add(g, new THREE.SphereGeometry(0.05, 10, 8), ds, 0, -0.56, 0);
  const blade = extrude([[-0.028, 1.48], [-0.1, 1.62], [-0.045, 1.82], [0, 1.96], [0.045, 1.82], [0.1, 1.62], [0.028, 1.48]], 0.04, st, 0.012);
  blade.castShadow = true; g.add(blade);
  // red tassel
  const red = M(0xa3261d, { roughness: 0.9 });
  add(g, new THREE.ConeGeometry(0.07, 0.2, 7), red, 0, 1.4, 0, 0, 0, Math.PI);
  add(g, new THREE.TorusGeometry(0.06, 0.018, 6, 12), gold(), 0, 1.34, 0, Math.PI / 2, 0, 0);
  g.userData = { tip: new THREE.Vector3(0, 1.95, 0), base: new THREE.Vector3(0, 0.75, 0), trail: 0xffe0a8, kind: 'spear' };
  return g;
}

function makeHammer() {
  const g = new THREE.Group();
  const wm = wood(0x5d3a22), st = darkSteel(), gd = gold();
  add(g, new THREE.CylinderGeometry(0.036, 0.046, 1.15, 10), wm, 0, 0.42, 0);
  gripWrap(g, -0.1, 0.3, 0.046);
  add(g, new THREE.CylinderGeometry(0.06, 0.05, 0.06, 10), gd, 0, 1.0, 0);
  add(g, new THREE.BoxGeometry(0.5, 0.27, 0.29), st, 0, 1.0, 0);
  add(g, new THREE.BoxGeometry(0.11, 0.33, 0.35), M(0x6f7680, { metalness: 0.88, roughness: 0.3 }), -0.3, 1.0, 0);
  add(g, new THREE.BoxGeometry(0.11, 0.33, 0.35), M(0x6f7680, { metalness: 0.88, roughness: 0.3 }), 0.3, 1.0, 0);
  add(g, new THREE.BoxGeometry(0.025, 0.3, 0.32), gd, -0.235, 1.0, 0);
  add(g, new THREE.BoxGeometry(0.025, 0.3, 0.32), gd, 0.235, 1.0, 0);
  const glow = M(0x1b2a3a, { metalness: 0.5, roughness: 0.25, emissive: 0x4fb7ff, emissiveIntensity: 2.2 });
  for (const z of [-0.148, 0.148]) {
    add(g, new THREE.BoxGeometry(0.16, 0.055, 0.018), glow, 0, 1.0, z);
    add(g, new THREE.BoxGeometry(0.055, 0.16, 0.018), glow, 0, 1.0, z);
    for (const [x, y] of [[-0.19, 0.105], [0.19, 0.105], [-0.19, -0.105], [0.19, -0.105]]) add(g, new THREE.SphereGeometry(0.022, 8, 6), gd, x, 1.0 + y, z * 0.92);
  }
  add(g, new THREE.SphereGeometry(0.06, 10, 8), gd, 0, -0.14, 0);
  g.userData = { tip: new THREE.Vector3(0.28, 1.05, 0), base: new THREE.Vector3(0, 0.15, 0), trail: 0x9fe0ff, kind: 'hammer' };
  return g;
}

function makeEmber() {
  const g = new THREE.Group();
  const obs = M(0x241718, { metalness: 0.72, roughness: 0.24, emissive: 0x3a0b02, emissiveIntensity: 0.8 });
  const dark = M(0x3a2a26, { metalness: 0.75, roughness: 0.35 });
  const gd = gold();
  const em = M(0xff7a1e, { emissive: 0xff5a12, emissiveIntensity: 3.4, roughness: 0.3, color: 0x2a0b04 });
  const emHot = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.25, 0.28), toneMapped: false });
  gripWrap(g, -0.12, 0.18, 0.046);
  add(g, new THREE.CylinderGeometry(0.06, 0.07, 0.08, 10), gd, 0, 0.2, 0);
  add(g, new THREE.BoxGeometry(0.42, 0.075, 0.11), dark, 0, 0.27, 0, 0, 0, 0.06);
  add(g, new THREE.BoxGeometry(0.3, 0.055, 0.1), gd, 0, 0.25, 0);
  add(g, new THREE.SphereGeometry(0.075, 12, 10), em, 0, 0.275, 0);
  add(g, new THREE.SphereGeometry(0.055, 10, 8), gd, 0, -0.16, 0);
  const blade = extrude([[-0.075, 0.31], [-0.09, 0.42], [-0.062, 0.5], [-0.1, 0.72], [-0.062, 0.8], [-0.09, 1.04], [-0.055, 1.14], [-0.025, 1.46], [0, 1.68], [0.025, 1.46], [0.055, 1.14], [0.09, 1.04], [0.062, 0.8], [0.1, 0.72], [0.062, 0.5], [0.09, 0.42], [0.075, 0.31]], 0.06, obs, 0.012);
  blade.castShadow = true; g.add(blade);
  // molten core and cracks
  add(g, new THREE.BoxGeometry(0.035, 0.95, 0.075), em, 0, 0.9, 0);
  add(g, new THREE.BoxGeometry(0.05, 0.32, 0.07), em, 0, 1.36, 0);
  add(g, new THREE.BoxGeometry(0.05, 0.22, 0.074), em, 0.045, 0.63, 0, 0, 0, -0.7);
  add(g, new THREE.BoxGeometry(0.05, 0.22, 0.074), em, -0.045, 0.86, 0, 0, 0, 0.7);
  add(g, new THREE.BoxGeometry(0.05, 0.2, 0.074), em, 0.045, 1.13, 0, 0, 0, -0.65);
  add(g, new THREE.BoxGeometry(0.02, 0.72, 0.078), emHot, 0, 0.86, 0);
  for (const z of [-0.036, 0.036]) {
    add(g, new THREE.BoxGeometry(0.018, 0.5, 0.012), emHot, 0, 0.8, z);
    add(g, new THREE.BoxGeometry(0.017, 0.2, 0.012), emHot, 0.052, 0.61, z, 0, 0, -0.7);
    add(g, new THREE.BoxGeometry(0.017, 0.2, 0.012), emHot, -0.052, 0.9, z, 0, 0, 0.7);
  }
  const light = new THREE.PointLight(0xff6a22, 0.45, 2.8, 2); light.position.set(0, 0.85, 0); g.add(light);
  g.userData = { tip: new THREE.Vector3(0, 1.66, 0), base: new THREE.Vector3(0, 0.55, 0), trail: 0xff7a28, light, kind: 'ember' };
  return g;
}

function makeClub() {
  const g = new THREE.Group();
  const wm = wood(0x6a4627), wd = wood(0x3f2716), ds = darkSteel();
  add(g, new THREE.CylinderGeometry(0.11, 0.045, 0.95, 9), wm, 0, 0.35, 0);
  gripWrap(g, -0.08, 0.2, 0.046);
  add(g, new THREE.SphereGeometry(0.085, 8, 6), wm, 0.07, 0.62, 0.03);
  add(g, new THREE.SphereGeometry(0.07, 8, 6), wm, -0.06, 0.78, -0.02);
  add(g, new THREE.CylinderGeometry(0.118, 0.118, 0.07, 9), ds, 0, 0.74, 0);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; add(g, new THREE.ConeGeometry(0.022, 0.1, 6), ds, Math.cos(a) * 0.11, 0.82, Math.sin(a) * 0.11, Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2); }
  add(g, new THREE.SphereGeometry(0.055, 8, 6), wd, 0, -0.13, 0);
  g.userData = { tip: new THREE.Vector3(0, 0.85, 0), base: new THREE.Vector3(0, 0.1, 0), trail: 0xffcf9a, kind: 'club', heavy: true };
  return g;
}

function makePitchfork() {
  const g = new THREE.Group();
  const wm = wood(0x6a4a2f), ds = darkSteel();
  add(g, new THREE.CylinderGeometry(0.028, 0.034, 1.95, 8), wm, 0, 0.42, 0);
  gripWrap(g, -0.06, 0.25, 0.036);
  add(g, new THREE.BoxGeometry(0.32, 0.055, 0.065), ds, 0, 1.38, 0);
  for (const x of [-0.13, 0, 0.13]) {
    add(g, new THREE.CylinderGeometry(0.024, 0.014, 0.42, 7), ds, x, 1.6, 0);
    add(g, new THREE.ConeGeometry(0.032, 0.16, 7), ds, x, 1.88, 0);
  }
  g.userData = { tip: new THREE.Vector3(0, 1.9, 0), base: new THREE.Vector3(0, 0.95, 0), trail: 0xffd6a0, kind: 'pitchfork' };
  return g;
}

function makeCleaver() {
  const g = new THREE.Group();
  const wm = wood(0x4d2f1b), st = M(0x8a8f96, { metalness: 0.82, roughness: 0.38 });
  add(g, new THREE.CylinderGeometry(0.036, 0.042, 0.42, 8), wm, 0, 0.03, 0);
  add(g, new THREE.BoxGeometry(0.07, 0.08, 0.085), darkSteel(), 0, 0.22, 0);
  const blade = extrude([[-0.035, 0.25], [0.05, 0.25], [0.2, 0.42], [0.25, 0.95], [0.2, 1.12], [-0.06, 1.1], [-0.075, 0.42]], 0.036, st, 0.006);
  blade.castShadow = true; g.add(blade);
  add(g, new THREE.SphereGeometry(0.032, 6, 5), darkSteel(), 0.12, 1.0, 0.035);
  add(g, new THREE.SphereGeometry(0.032, 6, 5), darkSteel(), 0.15, 0.86, -0.035);
  g.userData = { tip: new THREE.Vector3(0.16, 1.1, 0), base: new THREE.Vector3(0, 0.25, 0), trail: 0xffd0c0, kind: 'cleaver' };
  return g;
}

function makeGavel() {
  const g = new THREE.Group();
  const wm = wood(0x4a2618), wd = M(0x2e1810, { roughness: 0.6 }), gd = gold();
  const em = M(0xff3a1f, { emissive: 0xff2a10, emissiveIntensity: 3.2, color: 0x300806, roughness: 0.3 });
  add(g, new THREE.CylinderGeometry(0.05, 0.06, 1.25, 12), wm, 0, 0.45, 0);
  for (const y of [-0.1, 0.08, 0.26, 0.78, 0.92]) add(g, new THREE.CylinderGeometry(0.064, 0.064, 0.06, 12), gd, 0, y, 0);
  add(g, new THREE.SphereGeometry(0.085, 10, 8), gd, 0, -0.18, 0);
  const head = new THREE.Group(); head.position.y = 1.02;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.66, 16), wd); barrel.rotation.z = Math.PI / 2; barrel.castShadow = true; head.add(barrel);
  for (const x of [-0.33, 0.33]) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.09, 16), gd); cap.rotation.z = Math.PI / 2; cap.position.x = x; cap.castShadow = true; head.add(cap);
  }
  for (const x of [-0.16, 0.16]) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.295, 0.295, 0.045, 16), gd); band.rotation.z = Math.PI / 2; band.position.x = x; head.add(band);
  }
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    const rune = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.035, 0.035), em);
    rune.position.set(0, Math.cos(a) * 0.275, Math.sin(a) * 0.275); rune.rotation.x = a; head.add(rune);
  }
  g.add(head);
  const light = new THREE.PointLight(0xff4a22, 0.35, 3.0, 2); light.position.set(0, 1.0, 0); g.add(light);
  g.userData = { tip: new THREE.Vector3(0.32, 1.05, 0), base: new THREE.Vector3(0, 0.15, 0), trail: 0xff5a30, light, kind: 'gavel' };
  return g;
}

function makeBottle() {
  const g = new THREE.Group();
  const glass = M(0x2f5a35, { roughness: 0.18, metalness: 0.15, emissive: 0x0c2410, emissiveIntensity: 0.5 });
  add(g, new THREE.CylinderGeometry(0.075, 0.08, 0.26, 10), glass, 0, 0.15, 0);
  add(g, new THREE.CylinderGeometry(0.032, 0.06, 0.12, 10), glass, 0, 0.34, 0);
  add(g, new THREE.CylinderGeometry(0.036, 0.036, 0.04, 8), leather(), 0, 0.42, 0);
  add(g, new THREE.ConeGeometry(0.05, 0.14, 6), M(0xd8c9a8, { roughness: 0.95 }), 0, 0.5, 0);
  g.userData = { tip: new THREE.Vector3(0, 0.55, 0), base: new THREE.Vector3(0, 0.1, 0), trail: 0xffb060, kind: 'bottle' };
  return g;
}

const builders = { wood: makeWood, axe: makeAxe, spear: makeSpear, hammer: makeHammer, ember: makeEmber, club: makeClub, pitchfork: makePitchfork, cleaver: makeCleaver, gavel: makeGavel, bottle: makeBottle };

export function createWeapon(kind) {
  if (!kind || kind === 'fists' || !builders[kind]) return null;
  return builders[kind]();
}

export const WEAPON_NAMES = {
  fists: 'Puños curtidos', wood: 'Espada de madera', axe: 'Hacha del leñador', spear: 'Lanza del pozo', hammer: 'Martillo de guerra', ember: 'Filo de brasas',
  club: 'Garrote', pitchfork: 'Horca', cleaver: 'Cuchilla', gavel: 'Mazo del alcalde', bottle: 'Botella incendiaria',
};
