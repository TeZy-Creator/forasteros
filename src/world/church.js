import * as THREE from 'three';
import { addGableRoof, makeBannerTexture, makeBannerMesh } from './kit.js';
import { CHURCH_Z } from './layout.js';

export function buildChurch(scene, k, textures, signTexture) {
  const g = new THREE.Group();
  g.position.set(0, 0, CHURCH_Z);
  scene.add(g);
  const banners = [];
  const smokeEmitters = [];

  // platform & steps
  k.box(g, k.stoneBase, 13.9, 0.8, 4.7, 0, 0.4, 7.95, 0, 0, 0, true);
  k.box(g, k.stoneWarm, 14.2, 0.3, 0.8, 0, 0.55, 10.15, 0, 0, 0, false);
  k.box(g, k.stoneDark, 15.0, 0.3, 1.05, 0, 0.15, 10.8, 0, 0, 0, true);
  // low stone balustrade edges on platform
  for (const s of [-1, 1]) {
    k.box(g, k.stoneWarm, 0.45, 0.95, 4.7, s * 6.85, 1.27, 8.0);
    k.box(g, k.stoneBase, 0.6, 0.14, 4.8, s * 6.85, 1.78, 8.0);
    k.mesh(g, new THREE.SphereGeometry(0.3, 10, 8), k.stoneWarm, s * 6.85, 2.1, 6.2);
    k.mesh(g, new THREE.SphereGeometry(0.3, 10, 8), k.stoneWarm, s * 6.85, 2.1, 10.0);
  }

  // nave
  k.box(g, k.stoneBase, 12.3, 1.15, 11.9, 0, 0.58, 0);
  k.box(g, k.stoneChurch, 11.6, 9.4, 11.2, 0, 5.5, 0);
  // gables
  const peak = 4.3, w = 11.6, h = 10.2;
  const shape = new THREE.Shape(); shape.moveTo(-w / 2, 0); shape.lineTo(w / 2, 0); shape.lineTo(0, peak); shape.closePath();
  const triGeo = new THREE.ShapeGeometry(shape);
  for (const s of [1, -1]) {
    const tri = new THREE.Mesh(triGeo, k.stoneChurch);
    tri.position.set(0, h, s * 5.62); if (s < 0) tri.rotation.y = Math.PI; tri.castShadow = true; g.add(tri);
  }
  addGableRoof(k, g, w, 11.2, h, peak, k.roof(2.8, 4.2, 0xbfa091), k.woodBeam('#3e3028'), { overhang: 0.65 });

  // buttresses & side lancet windows
  for (const s of [-1, 1]) {
    for (const z of [-4.3, -1.7, 0.9, 3.5]) {
      k.box(g, k.stoneChurchSide, 0.62, 5.3, 0.78, s * 5.98, 3.35, z);
      k.box(g, k.stoneBase, 0.7, 0.55, 0.86, s * 5.98, 6.15, z, 0, 0, s * -0.45);
    }
    for (const z of [-3.0, -0.4, 2.2]) {
      k.box(g, k.stoneDark, 0.1, 2.5, 1.05, s * 5.83, 7.25, z, 0, 0, 0, false);
      k.box(g, k.glass(1.7, 0xffa64a), 0.06, 2.2, 0.76, s * 5.86, 7.25, z, 0, 0, 0, false);
      k.sprite(g, s * 5.82, 7.2, z, 2.4, 0xff9a48, 0.26);
    }
  }

  // ---- facade (front z = 5.62) ----
  const fz = 5.62;
  const plaqueTex = signTexture('LOS QUE ENTRAN, SE QUEDAN', { w: 1024, h: 128, size: 62, bg: '#3a332b', fg: '#d8c49a', border: '#7e6c52' });
  k.mesh(g, new THREE.PlaneGeometry(4.7, 0.58), new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.85 }), 0, 8.25, fz + 0.07, 0, 0, 0, false);

  // door
  k.box(g, k.stoneChurchSide, 0.72, 4.15, 0.62, -2.12, 2.88, fz + 0.14);
  k.box(g, k.stoneChurchSide, 0.72, 4.15, 0.62, 2.12, 2.88, fz + 0.14);
  k.mesh(g, new THREE.TorusGeometry(1.72, 0.34, 10, 28, Math.PI), k.stoneChurchSide, 0, 4.85, fz + 0.18, 0, 0, 0, true);
  k.box(g, k.woodDoor, 3.04, 4.02, 0.16, 0, 2.81, fz + 0.22);
  const doorTop = new THREE.Mesh(new THREE.CircleGeometry(1.52, 24, 0, Math.PI), k.woodDoor);
  doorTop.position.set(0, 4.82, fz + 0.225); g.add(doorTop);
  k.mesh(g, new THREE.TorusGeometry(1.52, 0.07, 6, 26, Math.PI), k.gold, 0, 4.82, fz + 0.3, 0, 0, 0, false);
  k.box(g, k.dark, 0.06, 4.06, 0.05, 0, 2.82, fz + 0.31, 0, 0, 0, false);
  for (const y of [1.45, 2.75, 4.05]) {
    k.box(g, k.ironDark, 2.95, 0.1, 0.06, 0, y, fz + 0.32, 0, 0, 0, false);
    for (const x of [-1.25, -0.75, 0.75, 1.25]) k.mesh(g, new THREE.SphereGeometry(0.055, 6, 5), k.gold, x, y, fz + 0.36, 0, 0, 0, false);
  }
  for (const s of [-1, 1]) k.mesh(g, new THREE.TorusGeometry(0.14, 0.035, 7, 14), k.gold, s * 0.42, 2.45, fz + 0.35, 0, 0, 0, false);
  // door warm glow
  k.sprite(g, 0, 2.8, fz + 0.6, 4.2, 0xff9a4a, 0.3);
  // door wall lanterns
  for (const s of [-1, 1]) {
    k.box(g, k.iron, 0.07, 0.07, 0.55, s * 3.05, 4.9, fz + 0.28, 0, 0, 0, false);
    k.box(g, k.iron, 0.035, 0.28, 0.035, s * 3.05, 4.78, fz + 0.5, 0, 0, 0, false);
    k.box(g, k.glass(3.4, 0xffb45a), 0.23, 0.34, 0.23, s * 3.05, 4.57, fz + 0.5, 0, 0, 0, false);
    k.mesh(g, new THREE.ConeGeometry(0.2, 0.16, 4), k.ironDark, s * 3.05, 4.8, fz + 0.5, 0, Math.PI / 4, 0, false);
    k.sprite(g, s * 3.05, 4.55, fz + 0.6, 2.6, 0xffa04a, 0.62);
  }
  // rose window
  const ry = 11.55;
  k.mesh(g, new THREE.CircleGeometry(1.58, 32), k.stoneDark, 0, ry, fz + 0.05, 0, 0, 0, false);
  k.mesh(g, new THREE.CircleGeometry(1.32, 32), k.glass(2.3, 0xffae4c), 0, ry, fz + 0.08, 0, 0, 0, false);
  k.mesh(g, new THREE.TorusGeometry(1.48, 0.19, 10, 32), k.stoneChurchSide, 0, ry, fz + 0.1, 0, 0, 0, true);
  k.mesh(g, new THREE.TorusGeometry(0.44, 0.08, 8, 20), k.gold, 0, ry, fz + 0.16, 0, 0, 0, false);
  for (let i = 0; i < 4; i++) k.box(g, k.woodDark, 0.075, 2.64, 0.07, 0, ry, fz + 0.15, 0, 0, i * Math.PI / 4, false);
  k.mesh(g, new THREE.CircleGeometry(0.34, 18), k.glass(3.2, 0xffd27a), 0, ry, fz + 0.16, 0, 0, 0, false);
  k.sprite(g, 0, ry, fz + 0.7, 5.2, 0xff9a48, 0.45);

  // banners
  const bTex = makeBannerTexture();
  for (const s of [-1, 1]) {
    const b = makeBannerMesh(1.25, 3.1, bTex, 4, 10);
    b.mesh.position.set(s * 4.25, 8.95, fz + 0.32); b.mesh.rotation.y = 0;
    g.add(b.mesh); banners.push(b);
    k.cyl(g, k.gold, 0.045, 0.045, 1.5, 8, s * 4.25, 9.54, fz + 0.33, 0, 0, Math.PI / 2, false);
    k.mesh(g, new THREE.SphereGeometry(0.08, 8, 6), k.gold, s * 4.25 - 0.76, 9.54, fz + 0.33, 0, 0, 0, false);
    k.mesh(g, new THREE.SphereGeometry(0.08, 8, 6), k.gold, s * 4.25 + 0.76, 9.54, fz + 0.33, 0, 0, 0, false);
  }

  // ---- bell tower (left) ----
  const tw = new THREE.Group(); tw.position.set(-7.55, 0, 1.9); g.add(tw);
  k.box(tw, k.stoneChurchSide, 4.5, 12.25, 4.5, 0, 6.12, 0);
  k.box(tw, k.stoneBase, 4.9, 0.42, 4.9, 0, 12.3, 0);
  k.box(tw, k.stoneChurch, 4.05, 4.85, 4.05, 0, 14.9, 0);
  k.box(tw, k.stoneBase, 4.85, 0.42, 4.85, 0, 17.5, 0);
  const spire = k.mesh(tw, new THREE.ConeGeometry(3.18, 4.9, 4), k.roof(1.4, 2.0, 0xb89a8c), 0, 20.15, 0, 0, Math.PI / 4, 0);
  spire.castShadow = true;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    k.mesh(tw, new THREE.ConeGeometry(0.36, 1.45, 4), k.stoneWarm, sx * 2.02, 18.35, sz * 2.02, 0, Math.PI / 4, 0);
    k.mesh(tw, new THREE.SphereGeometry(0.16, 8, 6), k.gold, sx * 2.02, 19.12, sz * 2.02, 0, 0, 0, false);
  }
  k.mesh(tw, new THREE.SphereGeometry(0.19, 8, 6), k.gold, 0, 22.7, 0, 0, 0, 0, false);
  k.box(tw, k.gold, 0.11, 1.6, 0.11, 0, 23.5, 0, 0, 0, 0, false);
  k.box(tw, k.gold, 0.76, 0.11, 0.11, 0, 23.72, 0, 0, 0, 0, false);

  // belfry arches + bells
  const belfryFaces = [
    { ry: 0, x: 0, z: 2.04 }, { ry: Math.PI / 2, x: 2.04, z: 0 }, { ry: -Math.PI / 2, x: -2.04, z: 0 }, { ry: Math.PI, x: 0, z: -2.04 },
  ];
  const bronze = new THREE.MeshStandardMaterial({ color: 0xa27a36, metalness: 0.82, roughness: 0.38, emissive: 0x2a1804, emissiveIntensity: 0.6 });
  for (const f of belfryFaces) {
    const fg = new THREE.Group(); fg.position.set(f.x, 0, f.z); fg.rotation.y = f.ry; tw.add(fg);
    k.box(fg, k.dark, 1.95, 2.85, 0.14, 0, 14.95, -0.02, 0, 0, 0, false);
    const arch = new THREE.Mesh(new THREE.CircleGeometry(0.975, 22, 0, Math.PI), k.dark); arch.position.set(0, 16.37, 0.05); fg.add(arch);
    k.box(fg, k.stoneWarm, 0.34, 4.25, 0.25, -1.32, 14.7, 0.06);
    k.box(fg, k.stoneWarm, 0.34, 4.25, 0.25, 1.32, 14.7, 0.06);
    k.box(fg, k.stoneBase, 2.95, 0.3, 0.3, 0, 13.3, 0.06);
    const bell = k.mesh(fg, new THREE.CylinderGeometry(0.33, 0.64, 0.92, 12), bronze, 0, 15.65, 0.26, 0, 0, 0, false);
    k.mesh(fg, new THREE.TorusGeometry(0.24, 0.06, 6, 10), bronze, 0, 16.12, 0.26, 0, 0, 0, false);
    k.mesh(fg, new THREE.SphereGeometry(0.14, 8, 6), bronze, 0, 15.08, 0.26, 0, 0, 0, false);
    k.cyl(fg, k.woodDark, 0.05, 0.05, 0.72, 6, 0, 16.0, 0.05, 0, 0, Math.PI / 2, false);
    void bell;
    if (f.ry === 0) k.sprite(fg, 0, 15.5, 0.5, 3.4, 0xffa050, 0.3);
  }
  // clock face (front)
  k.mesh(tw, new THREE.CircleGeometry(1.14, 28), k.stoneWarm, 0, 10.15, 2.27, 0, 0, 0, false);
  k.mesh(tw, new THREE.CircleGeometry(0.92, 28), k.glass(1.35, 0xffd89a), 0, 10.15, 2.3, 0, 0, 0, false);
  k.mesh(tw, new THREE.TorusGeometry(0.98, 0.1, 8, 28), k.gold, 0, 10.15, 2.33, 0, 0, 0, false);
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    k.box(tw, k.ironDark, 0.055, i % 3 === 0 ? 0.22 : 0.13, 0.03, Math.sin(a) * 0.76, 10.15 + Math.cos(a) * 0.76, 2.36, 0, 0, -a, false);
  }
  k.box(tw, k.ironDark, 0.075, 0.52, 0.04, 0.13, 10.27, 2.38, 0, 0, -0.52, false);
  k.box(tw, k.ironDark, 0.055, 0.72, 0.04, -0.25, 10.28, 2.39, 0, 0, 1.05, false);
  k.mesh(tw, new THREE.SphereGeometry(0.075, 8, 6), k.gold, 0, 10.15, 2.42, 0, 0, 0, false);
  // tower slits
  for (const y of [5.3, 7.9]) {
    k.box(tw, k.stoneDark, 0.64, 1.62, 0.12, 0, y, 2.26, 0, 0, 0, false);
    k.box(tw, k.glass(1.2, 0xff9a45), 0.42, 1.38, 0.06, 0, y, 2.33, 0, 0, 0, false);
    k.sprite(tw, 0, y, 2.55, 1.8, 0xff9a48, 0.25);
  }
  // tower door
  k.box(tw, k.woodDoor, 1.25, 2.2, 0.16, 0, 1.1 + 0.0, 2.28, 0, 0, 0, false);
  k.box(tw, k.stoneBase, 1.65, 0.3, 0.4, 0, 0.15, 2.4, 0, 0, 0, false);

  // ivy patches at base (dark green low-poly clusters)
  const ivy = new THREE.MeshStandardMaterial({ color: 0x253a23, roughness: 0.95, flatShading: true });
  for (let i = 0; i < 14; i++) {
    const x = -5.5 + Math.random() * 2.2, y = 0.4 + Math.random() * 2.4, z = 5.68 + Math.random() * 0.1;
    k.mesh(g, new THREE.IcosahedronGeometry(0.33 + Math.random() * 0.28, 0), ivy, i < 7 ? x : 4.6 + Math.random() * 1.2, y, z, Math.random(), Math.random(), 0, false);
  }

  const lights = [{ x: 0, y: 4.8, z: CHURCH_Z + 7.6, color: 0xff9a55, intensity: 52, distance: 21 }];
  const worldPos = (lx, ly, lz) => { const v = new THREE.Vector3(lx, ly, lz); g.localToWorld(v); return v; };
  return { group: g, banners, smokeEmitters, lights, worldPos };
}
