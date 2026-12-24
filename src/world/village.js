import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cloneTex } from '../core/textures.js';
import { surfaceMaps, loadHeightField } from '../core/pbr.js';
import { createKit, rng } from './kit.js';
import { mergeStaticMeshes } from '../core/batch.js';
import { buildHouses } from './houses.js';
import { buildChurch } from './church.js';
import { buildWell, buildStall, buildCart, buildDeadTree, buildTorch, buildCluster, buildObelisk, buildUrn, buildGate } from './props.js';
import { ARENA_R, PALISADE_R, HOUSE_R, CHURCH_Z, GATE_Z, GATE_SCALE, GATE_GAP } from './layout.js';

export { ARENA_R, PALISADE_R, HOUSE_R, CHURCH_Z, GATE_Z } from './layout.js';

export function buildVillage(scene, tex, vfx, signTexture) {
  // Static world content goes into `root` so it can be merged into a handful of draw calls.
  // Distant silhouettes/mountains live in `far`, which LOD can hide on low-end presets.
  const realScene = scene;
  const root = new THREE.Group(); root.name = 'village-static'; realScene.add(root);
  const far = new THREE.Group(); far.name = 'village-far'; realScene.add(far);
  scene = root;
  const k = createKit(tex);
  const colliders = [];
  const flickers = [];
  const fireEmitters = [];
  const banners = [];
  const fogs = [];
  const smokeEmitters = [];
  const group = new THREE.Group(); scene.add(group);

  // ================= GROUND (mapas PBR de Blender; empedrado con relieve real) =================
  const S3 = ['map', 'normalMap', 'roughnessMap'];
  const S4 = ['map', 'normalMap', 'roughnessMap', 'aoMap'];
  const grassMat = new THREE.MeshStandardMaterial({
    ...surfaceMaps('grass', { repeat: 34, maps: S3 }), color: 0x84907f, roughness: 1,
  });
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(340, 340), grassMat);
  grass.rotation.x = -Math.PI / 2; grass.position.y = -0.03; grass.receiveShadow = true; scene.add(grass);

  const dirtMat = new THREE.MeshStandardMaterial({
    ...surfaceMaps('dirt', { repeat: 9, maps: S4 }), color: 0x857a6b, roughness: 1, aoMapIntensity: 0.8,
  });
  const dirtRing = new THREE.Mesh(new THREE.RingGeometry(34.2, 46.8, 96, 2), dirtMat);
  dirtRing.rotation.x = -Math.PI / 2; dirtRing.position.y = -0.012; dirtRing.receiveShadow = true; scene.add(dirtRing);

  const COBBLE_R = 34.55, COBBLE_TILES = 9.6, COBBLE_AMP = 0.085;
  const cobbleMat = new THREE.MeshStandardMaterial({
    ...surfaceMaps('cobble', { repeat: COBBLE_TILES, maps: S4 }),
    color: 0xc6c0b6, roughness: 1, metalness: 0.02,
    normalScale: new THREE.Vector2(1.15, 1.15), aoMapIntensity: 0.85,
  });
  // RingGeometry subdividido: la altura del mapa de Blender se aplica a los vértices
  // para que las piedras tengan volumen real (silueta, sombras y normales propias).
  const cobbleGeo = new THREE.RingGeometry(0.015, COBBLE_R, 220, 84);
  cobbleGeo.rotateX(-Math.PI / 2);
  const cobble = new THREE.Mesh(cobbleGeo, cobbleMat);
  cobble.position.y = 0.0; cobble.receiveShadow = true; scene.add(cobble);
  loadHeightField('cobble').then((hf) => {
    if (!hf) return;
    const { size, field } = hf;
    const pos = cobbleGeo.attributes.position, uv = cobbleGeo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const u = ((uv.getX(i) * COBBLE_TILES) % 1 + 1) % 1;
      const v = ((uv.getY(i) * COBBLE_TILES) % 1 + 1) % 1;
      const fx = u * size - 0.5, fy = (1 - v) * size - 0.5;
      const x0 = Math.floor(fx), y0 = Math.floor(fy);
      const tx = fx - x0, ty = fy - y0;
      const xa = ((x0 % size) + size) % size, xb = (xa + 1) % size;
      const ya = ((y0 % size) + size) % size, yb = (ya + 1) % size;
      const h00 = field[ya * size + xa], h10 = field[ya * size + xb];
      const h01 = field[yb * size + xa], h11 = field[yb * size + xb];
      const top = h00 + (h10 - h00) * tx, bot = h01 + (h11 - h01) * tx;
      pos.setY(i, (top + (bot - top) * ty - 0.5) * COBBLE_AMP);
    }
    pos.needsUpdate = true;
    cobbleGeo.computeVertexNormals();
    cobbleGeo.computeBoundingSphere();
  });

  const rimMat = new THREE.MeshStandardMaterial({
    ...surfaceMaps('stone', { repeat: 22, repeatY: 1, maps: S3 }), color: 0x857d74, roughness: 1,
  });
  const rim = new THREE.Mesh(new THREE.RingGeometry(34.45, 35.15, 110), rimMat);
  rim.rotation.x = -Math.PI / 2; rim.position.y = 0.025; rim.receiveShadow = true; scene.add(rim);

  // plaza inlay rings (compass-like paving bands)
  const inlayMat = new THREE.MeshStandardMaterial({
    ...surfaceMaps('cobble', { repeat: 2.6, repeatY: 2.6, offset: [0.13, 0.31], maps: S4 }),
    color: 0x969089, roughness: 1, metalness: 0.04, aoMapIntensity: 0.85, normalScale: new THREE.Vector2(1.0, 1.0),
  });
  for (const [r0, r1] of [[8.4, 8.95], [17.6, 18.05], [26.3, 26.62]]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 96), inlayMat);
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; ring.receiveShadow = true; scene.add(ring);
  }

  // puddles
  const puddleMat = new THREE.MeshStandardMaterial({
    ...surfaceMaps('water', { repeat: 1.5, maps: ['normalMap'] }),
    color: 0x0c1a22, roughness: 0.04, metalness: 0.85, transparent: true, opacity: 0.62, depthWrite: false,
    normalScale: new THREE.Vector2(0.35, 0.35),
  });
  puddleMat.userData.reflective = true; puddleMat.userData.reflectBoost = 1.6;
  const puddleDefs = [
    [-5.2, 11.4, 2.2, 1.2, 0.4], [9.0, 14.2, 1.8, 1.0, 1.3], [-21.2, -2.8, 2.6, 1.1, 0.7], [21.8, 2.4, 2.3, 1.05, 2.0],
    [3.4, -17.2, 1.9, 0.9, 0.4], [-8.2, -12.6, 1.6, 0.8, 1.7], [24.6, -9.8, 1.9, 0.9, 0.2], [-18.9, 16.6, 1.7, 0.9, 2.2],
    [1.2, 22.6, 2.4, 1.1, 1.1], [13.6, -23.8, 1.8, 0.95, 0.8], [-14.2, -21.6, 1.6, 0.85, 1.9], [27.6, 12.4, 1.5, 0.8, 0.5],
    [-28.8, -10.4, 1.7, 0.85, 1.4], [6.8, -30.2, 1.4, 0.7, 2.6],
  ];
  for (const [px, pz, sx, sz, ro] of puddleDefs) {
    const p = new THREE.Mesh(new THREE.CircleGeometry(1, 22), puddleMat);
    p.rotation.x = -Math.PI / 2; p.rotation.z = ro; p.position.set(px, 0.03, pz); p.scale.set(sx, sz * 1.25, 1); scene.add(p);
  }

  // curb blocks around the plaza edge
  const curbMat = new THREE.MeshStandardMaterial({ ...surfaceMaps('stone', { repeat: 1, maps: S3 }), color: 0x6e6962, roughness: 1 });
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2 + 0.07;
    const c = k.box(group, curbMat, 0.95, 0.16, 0.6, Math.sin(a) * 34.85, 0.07, Math.cos(a) * 34.85, 0, a, 0, false);
    c.receiveShadow = true;
  }

  // ================= PALISADE =================
  {
    const r = rng(4242);
    const R = PALISADE_R, gap = GATE_GAP, count = 408;
    const logGeo = new THREE.CylinderGeometry(0.3, 0.35, 4.7, 7, 1);
    const tipGeo = new THREE.ConeGeometry(0.33, 0.82, 7);
    const logMat = new THREE.MeshStandardMaterial({ ...surfaceMaps('wood', { repeat: 1, repeatY: 3, maps: S3 }), color: 0x7d6a5c, roughness: 1 });
    const tipMat = new THREE.MeshStandardMaterial({ ...surfaceMaps('wood', { repeat: 0.5, repeatY: 1, maps: S3 }), color: 0x8d7a6c, roughness: 1 });
    const logs = new THREE.InstancedMesh(logGeo, logMat, count);
    const tips = new THREE.InstancedMesh(tipGeo, tipMat, count);
    logs.castShadow = true; logs.receiveShadow = true; tips.castShadow = true;
    const dummy = new THREE.Object3D(); let n = 0;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      let da = Math.atan2(Math.sin(a), Math.cos(a));
      if (Math.abs(da) < gap) continue;
      const rr = R + (r() - 0.5) * 0.28;
      const x = Math.sin(a) * rr, z = Math.cos(a) * rr;
      const sy = 0.88 + r() * 0.24, sxz = 0.92 + r() * 0.18;
      dummy.position.set(x, 2.35 * sy + 0.55, z); dummy.rotation.set(0, r() * 6.28, (r() - 0.5) * 0.035); dummy.scale.set(sxz, sy, sxz); dummy.updateMatrix();
      logs.setMatrixAt(n, dummy.matrix);
      dummy.position.set(x, 0.55 + 4.7 * sy + 0.36 * sy, z); dummy.scale.set(sxz, 0.9 + r() * 0.15, sxz); dummy.updateMatrix();
      tips.setMatrixAt(n, dummy.matrix);
      n++;
    }
    logs.count = n; tips.count = n;
    scene.add(logs); scene.add(tips);
    // rails
    const railMat = new THREE.MeshStandardMaterial({ ...surfaceMaps('wood', { repeat: 1, repeatY: 2, maps: ['normalMap', 'roughnessMap'] }), color: 0x3c2f26, roughness: 1 });
    for (const y of [1.45, 3.3]) {
      const tor = new THREE.Mesh(new THREE.TorusGeometry(R - 0.37, 0.11, 6, 192), railMat);
      tor.rotation.x = Math.PI / 2; tor.position.y = y; tor.castShadow = true; scene.add(tor);
    }
    // vines / moss hanging over top in places
    const vineMat = new THREE.MeshStandardMaterial({ color: 0x2c3a26, roughness: 0.96, flatShading: true });
    for (let i = 0; i < 38; i++) {
      const a = 0.4 + r() * (Math.PI * 2 - 0.8);
      const rr = R - 0.28;
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5 + r() * 0.4, 0), vineMat);
      m.position.set(Math.sin(a) * rr, 4.9 + r() * 0.7, Math.cos(a) * rr); m.scale.set(1.6, 0.55, 0.5); m.rotation.y = a; m.castShadow = false; scene.add(m);
    }
  }

  // ================= DISTANT LAYER (LOD-controlled) =================
  {
    const r = rng(991);
    const mtnMat = new THREE.MeshStandardMaterial({ color: 0x18283b, roughness: 1, flatShading: true });
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + r() * 0.22;
      const rr = 190 + r() * 85, h = 17 + r() * 23, rad = 50 + r() * 44;
      const m = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 7 + (i % 3)), mtnMat);
      m.position.set(Math.sin(a) * rr, h / 2 - 3, Math.cos(a) * rr); m.rotation.y = r() * 6; far.add(m);
      const m2 = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.6, h * 0.78, 6), mtnMat);
      m2.position.set(Math.sin(a + 0.13) * (rr + 10), h * 0.35 - 3, Math.cos(a + 0.13) * (rr + 10)); m2.rotation.y = r() * 6; far.add(m2);
    }
    const silMat = new THREE.MeshStandardMaterial({ color: 0x0c121b, roughness: 1, flatShading: true });
    for (let i = 0; i < 26; i++) {
      const a = r() * Math.PI * 2, rr = 68 + r() * 34;
      const h = 10 + r() * 10;
      const t = new THREE.Mesh(new THREE.ConeGeometry(1.1 + r() * 1.0, h, 5), silMat);
      t.position.set(Math.sin(a) * rr, h / 2, Math.cos(a) * rr); far.add(t);
      const t2 = new THREE.Mesh(new THREE.ConeGeometry(1.9, 3.4, 5), silMat);
      t2.position.set(Math.sin(a) * rr + 1.1, h * 0.55, Math.cos(a) * rr + 0.5); t2.rotation.z = 0.9; far.add(t2);
    }
    // barn silhouette
    const barn = new THREE.Group(); barn.position.set(-84, 0, 20); barn.rotation.y = 0.9; barn.scale.setScalar(1.75); far.add(barn);
    k.box(barn, silMat, 9, 5.2, 6, 0, 2.6, 0);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(6.4, 3.4, 4), silMat); roof.position.y = 6.9; roof.rotation.y = Math.PI / 4; roof.scale.set(1.05, 1, 0.72); barn.add(roof);
    const bw = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.8), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.75, 0.28), fog: true })); bw.position.set(2.4, 3.1, 3.03); barn.add(bw);
    // second far chapel/water tower silhouette on the right flank
    const sil = new THREE.Group(); sil.position.set(78, 0, -22); sil.rotation.y = -0.4; far.add(sil);
    k.box(sil, silMat, 6, 12, 6, 0, 6, 0);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(5.2, 5.2, 4), silMat); cap.position.y = 14.6; cap.rotation.y = Math.PI / 4; sil.add(cap);
    const sw = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.6), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 0.6, 0.22), fog: true })); sw.position.set(0, 9.2, 3.02); sil.add(sw);
  }

  // ================= CHURCH =================
  const church = buildChurch(scene, k, tex, signTexture);
  banners.push(...church.banners);
  smokeEmitters.push(...church.smokeEmitters);

  // ================= HOUSES =================
  const houses = buildHouses(scene, k);
  smokeEmitters.push(...houses.smokeEmitters);

  // ================= GATE =================
  const gate = buildGate(scene, k, signTexture, { z: GATE_Z, scale: GATE_SCALE });
  if (gate.colliders) colliders.push(...gate.colliders);

  // ================= PROPS =================
  const well = buildWell(scene, k, -15.4, 6.0); colliders.push(well.collider);
  const stall = buildStall(scene, k, 16.4, 6.8); colliders.push(stall.collider);
  const stallW = buildStall(scene, k, -15.6, 17.4); colliders.push(stallW.collider);
  const cart = buildCart(scene, k, 18.4, -13.6); colliders.push(cart.collider);

  const treeA = buildDeadTree(scene, k, -23.2, -21.0, 77, true); colliders.push(treeA.collider);
  const treeB = buildDeadTree(scene, k, 19.8, -24.6, 131, true); colliders.push(treeB.collider);
  const treeC = buildDeadTree(scene, k, -24.5, 20.0, 163, false); colliders.push(treeC.collider);
  const treeD = buildDeadTree(scene, k, 24.5, 20.5, 191, false); colliders.push(treeD.collider);

  // six braziers ringing the plaza (north is covered by the church, south by the gate)
  const torchDefs = [[0.42, 31.3], [1.16, 31.3], [2.0, 31.3], [-0.42, 31.3], [-1.16, 31.3], [-2.0, 31.3]];
  const torchLights = [];
  for (const [a, rr] of torchDefs) {
    const tx = Math.sin(a) * rr, tz = Math.cos(a) * rr;
    const t = buildTorch(scene, k, tx, tz, 1);
    colliders.push(t.collider); fireEmitters.push(t.fire); torchLights.push(t.light);
  }

  for (const [cx, cz, seed] of [[10.8, 25.6, 5], [6.2, -24.8, 11], [-7.0, -25.2, 17], [-11.6, 25.4, 23], [26.6, 2.8, 29], [-26.6, -3.4, 31], [16.2, -19.0, 37], [-15.0, -16.4, 41]]) {
    const c = buildCluster(scene, k, cx, cz, seed); colliders.push(c.collider);
  }
  colliders.push(buildObelisk(scene, k, -8.5, -29.2).collider, buildObelisk(scene, k, 8.5, -29.2).collider);
  colliders.push(buildUrn(scene, k, -14.4, -24.6).collider, buildUrn(scene, k, 14.4, -24.6).collider);

  // bench-like stone blocks by the well and the east stall
  k.box(group, k.stoneWarm, 2.2, 0.56, 0.74, -20.2, 0.28, 9.9, 0, 0.7, 0, true).receiveShadow = true;
  k.box(group, k.stoneWarm, 2.0, 0.52, 0.7, 13.4, 0.26, 12.4, 0, -0.6, 0, true).receiveShadow = true;
  colliders.push({ x: -20.2, z: 9.9, r: 0.92 }, { x: 13.4, z: 12.4, r: 0.9 });

  // lantern glow sprites along house fronts for depth
  for (const a of [0.3, 0.62, 0.94, 1.26, 1.58, 1.9, 2.22, 2.54, -0.3, -0.62, -0.94, -1.26, -1.58, -1.9, -2.22, -2.54]) {
    const rr = 42.7;
    k.sprite(scene, Math.sin(a) * rr, 3.9 + Math.sin(a * 7) * 0.35, Math.cos(a) * rr, 3.4, 0xff9848, 0.28);
  }

  // ================= GROUND FOG =================
  for (let i = 0; i < 28; i++) {
    const r = rng(500 + i);
    const mat = new THREE.MeshBasicMaterial({
      map: cloneTex(tex.smoke, 1, 1), color: 0x8fb4c4, transparent: true, opacity: 0.05 + r() * 0.05,
      depthWrite: false, blending: THREE.NormalBlending,
    });
    const size = 13 + r() * 11;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size * 0.62), mat);
    m.rotation.x = -Math.PI / 2; m.rotation.z = r() * 6.28;
    const a = r() * Math.PI * 2, rr = 6 + r() * 36;
    m.position.set(Math.sin(a) * rr, 0.35 + r() * 0.65, Math.cos(a) * rr);
    m.renderOrder = 2; m.userData.dynamic = true; scene.add(m);
    fogs.push({ mesh: m, mat, vx: (r() - 0.5) * 0.26, vz: (r() - 0.5) * 0.2, baseOp: mat.opacity, phase: r() * 6.28, active: true });
  }

  // ================= LIGHTING =================
  const hemi = new THREE.HemisphereLight(0x5578ac, 0x2e1c12, 0.8); scene.add(hemi);
  const moon = new THREE.DirectionalLight(0xa9c4f2, 2.5);
  moon.position.set(-24, 56, -48); moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  moon.shadow.camera.left = -46; moon.shadow.camera.right = 46; moon.shadow.camera.top = 46; moon.shadow.camera.bottom = -46;
  moon.shadow.camera.near = 4; moon.shadow.camera.far = 150; moon.shadow.bias = -0.0006; moon.shadow.normalBias = 0.045;
  moon.target.position.set(0, 0, 0); scene.add(moon); scene.add(moon.target);
  const fill = new THREE.DirectionalLight(0xffb27a, 0.64);
  fill.position.set(20, 22, 40); fill.target.position.set(0, 1.5, -4); scene.add(fill); scene.add(fill.target);

  const pointDefs = [
    ...church.lights, ...gate.lights, ...torchLights, well.light, stall.light, stallW.light,
  ];
  for (const ld of pointDefs) {
    const l = new THREE.PointLight(ld.color, ld.intensity, ld.distance, 1.75);
    l.position.set(ld.x, ld.y, ld.z);
    l.castShadow = false;
    scene.add(l);
    flickers.push({ light: l, base: ld.intensity, phase: Math.random() * 20, speed: 1 + Math.random() * 0.8, amp: ld.intensity > 40 ? 0.16 : 0.1 });
  }
  // tree lantern soft lights
  const treeLights = [];
  for (const tp of [treeA.lanternPos, treeB.lanternPos]) {
    if (!tp) continue;
    const l = new THREE.PointLight(0xff9a4a, 18, 11, 1.8); l.position.copy(tp); scene.add(l); treeLights.push(l);
    flickers.push({ light: l, base: 18, phase: Math.random() * 20, speed: 1.3, amp: 0.14 });
  }

  // ================= VEGETATION (instanced, density-controlled) =================
  let vegetation = null;
  {
    const VRNG = rng(7331);
    const MAX = 900;
    const quads = [];
    for (let i = 0; i < 3; i++) {
      const p = new THREE.PlaneGeometry(0.75, 0.85, 1, 1);
      p.translate(0, 0.4, 0);
      p.rotateY(i * Math.PI / 3);
      quads.push(p);
    }
    const tuftGeo = mergeGeometries(quads, false);
    quads.forEach(q => q.dispose());
    const tuftMat = new THREE.MeshStandardMaterial({
      map: tex.grassBlades, alphaTest: 0.38, side: THREE.DoubleSide,
      roughness: 1, metalness: 0, color: 0xffffff,
    });
    vegetation = new THREE.InstancedMesh(tuftGeo, tuftMat, MAX);
    vegetation.name = 'plaza-vegetation';
    vegetation.castShadow = false; vegetation.receiveShadow = false; vegetation.frustumCulled = false;
    vegetation.userData.dynamic = true; // instanced + count-controlled, never merged
    vegetation.userData.max = MAX;
    const dummy = new THREE.Object3D();
    const palette = [0x58683f, 0x4a5d3c, 0x62704a, 0x3f5238, 0x6a6b45];
    const col = new THREE.Color();
    let n = 0, guard = 0;
    while (n < MAX && guard++ < MAX * 12) {
      const band = n % 5;
      let rr;
      if (band < 2) rr = 35.35 + VRNG() * 3.4;              // weeds between curb and palisade
      else if (band === 2) rr = 40.45 + VRNG() * 1.9;       // foot of the palisade outside
      else rr = 49.2 + VRNG() * 13.5;                        // fields behind the houses
      const a = VRNG() * Math.PI * 2;
      const da = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
      if (da < 0.24 && rr < 50) continue;                   // keep the south gate clear
      const s = band < 2 ? 0.55 + VRNG() * 0.65 : 0.95 + VRNG() * 1.05;
      dummy.position.set(Math.sin(a) * rr, 0, Math.cos(a) * rr);
      dummy.rotation.set(0, VRNG() * Math.PI * 2, 0);
      dummy.scale.set(s * (0.85 + VRNG() * 0.5), s, s * (0.85 + VRNG() * 0.5));
      dummy.updateMatrix();
      vegetation.setMatrixAt(n, dummy.matrix);
      col.setHex(palette[(VRNG() * palette.length) | 0]).multiplyScalar(0.72 + VRNG() * 0.36);
      vegetation.setColorAt(n, col);
      n++;
    }
    vegetation.count = MAX;
    vegetation.instanceMatrix.needsUpdate = true;
    if (vegetation.instanceColor) vegetation.instanceColor.needsUpdate = true;
    root.add(vegetation);
  }

  // ================= STATIC SPRITE GLOWS -> ONE POINTS DRAW =================
  // ~140 decorative additive sprites (windows, lanterns, braziers) become a single
  // screen-facing point batch, which removes a large block of draw calls on every device.
  let glowPoints = null;
  {
    root.updateMatrixWorld(true);
    const sprites = [];
    root.traverse(o => { if (o.isSprite && o.material && o.material.map === tex.glow) sprites.push(o); });
    if (sprites.length) {
      const sp = new Float32Array(sprites.length * 3);
      const sc = new Float32Array(sprites.length * 3);
      const sa = new Float32Array(sprites.length);
      const ss = new Float32Array(sprites.length);
      const wp = new THREE.Vector3(), ws = new THREE.Vector3();
      for (let i = 0; i < sprites.length; i++) {
        const s = sprites[i];
        s.getWorldPosition(wp); s.getWorldScale(ws);
        const m = s.material;
        sp[i * 3] = wp.x; sp[i * 3 + 1] = wp.y; sp[i * 3 + 2] = wp.z;
        sc[i * 3] = m.color.r; sc[i * 3 + 1] = m.color.g; sc[i * 3 + 2] = m.color.b;
        sa[i] = m.opacity; ss[i] = ws.x;
        s.removeFromParent();
        m.dispose();
      }
      const gg = new THREE.BufferGeometry();
      gg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
      gg.setAttribute('aColor', new THREE.BufferAttribute(sc, 3));
      gg.setAttribute('aAlpha', new THREE.BufferAttribute(sa, 1));
      gg.setAttribute('aSize', new THREE.BufferAttribute(ss, 1));
      const gm = new THREE.ShaderMaterial({
        uniforms: { uMap: { value: tex.glow }, uResY: { value: window.innerHeight * (window.devicePixelRatio || 1) } },
        vertexShader: /* glsl */`
          attribute vec3 aColor; attribute float aAlpha; attribute float aSize;
          uniform float uResY; varying vec3 vColor; varying float vAlpha;
          void main(){
            vColor = aColor; vAlpha = aAlpha;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = clamp(aSize * (0.5 * uResY * projectionMatrix[1][1]) / max(0.4, -mv.z), 1.0, 260.0);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */`
          uniform sampler2D uMap; varying vec3 vColor; varying float vAlpha;
          void main(){
            vec4 t = texture2D(uMap, gl_PointCoord);
            if (t.a * vAlpha < 0.004) discard;
            gl_FragColor = vec4(vColor, 1.0) * t * vAlpha;
          }`,
        transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
      });
      glowPoints = new THREE.Points(gg, gm);
      glowPoints.name = 'static-glow-points';
      glowPoints.frustumCulled = false;
      root.add(glowPoints);
    }
  }

  // ================= STATIC BATCHING =================
  const farStats = mergeStaticMeshes(far);
  const rootStats = mergeStaticMeshes(root);

  const quality = { particleDensity: 1, vegetationDensity: 1, fogSheets: 1, lodDistance: 90, torchesLit: 6, viewportHeight: 0 };
  function setQuality(q = {}) {
    Object.assign(quality, q);
    if (glowPoints && quality.viewportHeight > 0) glowPoints.material.uniforms.uResY.value = quality.viewportHeight;
    if (vegetation) vegetation.count = Math.round(vegetation.userData.max * THREE.MathUtils.clamp(quality.vegetationDensity, 0, 1));
    const fogN = Math.round(fogs.length * THREE.MathUtils.clamp(quality.fogSheets, 0, 1));
    fogs.forEach((f, i) => { f.active = i < fogN; f.mesh.visible = f.active; });
    far.visible = quality.lodDistance >= 46;
    torchLights.forEach((l, i) => { l.visible = i < quality.torchesLit; });
    treeLights.forEach(l => { l.visible = quality.torchesLit >= 4; });
  }

  // ================= UPDATE =================
  let smokeAcc = 0, emberAcc = 0;
  function update(dt, t) {
    // ondas suaves en los charcos
    if (puddleMat.normalMap) puddleMat.normalMap.offset.set(t * 0.012, t * 0.008);
    // light flicker
    for (const f of flickers) {
      const n = Math.sin(t * f.speed * 7.3 + f.phase) * 0.5 + Math.sin(t * f.speed * 13.7 + f.phase * 2.1) * 0.3 + Math.sin(t * f.speed * 3.1 + f.phase * 0.4) * 0.2;
      f.light.intensity = f.base * (1 + n * f.amp);
    }
    // flames sway
    for (const fe of fireEmitters) {
      const s = 1 + Math.sin(t * 11 + fe.x) * 0.08 + Math.sin(t * 17.3 + fe.z) * 0.05;
      fe.flames.scale.set(1 + Math.sin(t * 9 + fe.x) * 0.06, s, 1 + Math.cos(t * 10 + fe.z) * 0.06);
      fe.flames.rotation.y = t * 1.4 + fe.x;
    }
    // banners
    for (const b of banners) b.update(t, 1);
    // fog drift
    for (const f of fogs) {
      f.mesh.position.x += f.vx * dt; f.mesh.position.z += f.vz * dt;
      const d = Math.hypot(f.mesh.position.x, f.mesh.position.z);
      if (d > 43) { f.mesh.position.x *= -0.9; f.mesh.position.z *= -0.9; }
      f.mat.opacity = f.baseOp * (0.75 + 0.25 * Math.sin(t * 0.3 + f.phase));
    }
    // fire particles (density follows the active quality preset)
    if (vfx) {
      const dens = quality.particleDensity;
      emberAcc += dt * 24 * dens;
      while (emberAcc > 1) {
        emberAcc -= 1;
        const fe = fireEmitters[(Math.random() * fireEmitters.length) | 0];
        if (Math.random() < 0.55) vfx.firePuff({ x: fe.x, y: fe.y, z: fe.z });
        else vfx.ember({ x: fe.x, y: fe.y, z: fe.z }, { x: (Math.random() - 0.5) * 0.6, y: 0.6, z: (Math.random() - 0.5) * 0.6 });
      }
      smokeAcc += dt * 3.2 * dens;
      while (smokeAcc > 1 && smokeEmitters.length) {
        smokeAcc -= 1;
        const p = smokeEmitters[(Math.random() * smokeEmitters.length) | 0];
        vfx.smokePuff({ x: p.x, y: p.y, z: p.z }, 0x8a95a3, 1.0);
      }
    }
  }

  return {
    group, root, far, colliders, update, flickers, church, moon, hemi, fill,
    vegetation, torchLights, treeLights, setQuality, glowPoints, batchStats: { root: rootStats, far: farStats },
    arenaR: ARENA_R,
  };
}
