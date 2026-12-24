import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Merge every static mesh under `root` that shares material + shadow flags + vertex layout
// into a single draw call. Meshes flagged with userData.dynamic (banners, flames, fog sheets,
// animated props) or living inside a dynamic ancestor are left untouched.
export function mergeStaticMeshes(root) {
  if (!root) return { before: 0, after: 0, merged: 0 };
  root.updateMatrixWorld(true);
  const buckets = new Map();
  let before = 0;
  let candidates = 0;

  const isDynamic = (o) => {
    for (let p = o; p && p !== root.parent; p = p.parent) {
      if (p.userData && p.userData.dynamic) return true;
    }
    return false;
  };

  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) return;
    before++;
    if (Array.isArray(o.material) || !o.material) return;
    if (isDynamic(o)) return;
    const geo = o.geometry;
    if (!geo || !geo.attributes || !geo.attributes.position) return;
    if (o.matrixWorld.determinant() < 0) return; // mirrored transforms would flip normals
    const attrs = Object.keys(geo.attributes).sort().join(',');
    const key = [
      o.material.uuid,
      o.castShadow ? 1 : 0,
      o.receiveShadow ? 1 : 0,
      geo.index ? 1 : 0,
      attrs,
      o.renderOrder || 0,
    ].join('|');
    let b = buckets.get(key);
    if (!b) {
      b = { material: o.material, cast: o.castShadow, receive: o.receiveShadow, order: o.renderOrder || 0, parts: [], nodes: [] };
      buckets.set(key, b);
    }
    const part = geo.clone();
    part.applyMatrix4(o.matrixWorld);
    b.parts.push(part);
    b.nodes.push(o);
    candidates++;
  });

  const removed = new Set();
  let mergedBatches = 0;
  for (const b of buckets.values()) {
    if (b.parts.length < 2) { for (const g of b.parts) g.dispose(); continue; }
    const geo = mergeGeometries(b.parts, false);
    for (const g of b.parts) g.dispose();
    if (!geo) continue;
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    const mesh = new THREE.Mesh(geo, b.material);
    mesh.castShadow = b.cast;
    mesh.receiveShadow = b.receive;
    mesh.renderOrder = b.order;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    mesh.userData.staticBatch = true;
    for (const n of b.nodes) { removed.add(n); n.removeFromParent(); }
    root.add(mesh);
    mergedBatches++;
  }

  // Dispose original geometries only when no surviving mesh still references them.
  const kept = new Set();
  root.traverse((o) => { if (o.isMesh && o.geometry) kept.add(o.geometry); });
  for (const n of removed) {
    const g = n.geometry;
    if (g && !kept.has(g)) g.dispose();
  }

  const after = before - removed.size + mergedBatches;
  root.userData.mergeStats = { before, after, merged: removed.size, batches: mergedBatches, candidates };
  return root.userData.mergeStats;
}

// Selective contact ambient occlusion: soft dark decals under characters and bosses.
// One cheap textured quad per entity; disabled on low-end presets by the quality system.
export class ContactAo {
  constructor(scene, count = 24) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, 'rgba(0,0,0,0.72)');
    g.addColorStop(0.5, 'rgba(0,0,0,0.36)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    this.enabled = true;
    this.meshes = [];
    const mat = new THREE.MeshBasicMaterial({
      map: tex, color: 0x000000, transparent: true, opacity: 0.6, depthWrite: false,
      toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.visible = false;
      m.renderOrder = 1;
      scene.add(m);
      this.meshes.push(m);
    }
    this._tex = tex;
    this._geo = geo;
  }

  setEnabled(on) {
    this.enabled = !!on;
    if (!this.enabled) for (const m of this.meshes) m.visible = false;
  }

  update(items) {
    if (!this.enabled) return;
    const ms = this.meshes;
    const n = Math.min(ms.length, items.length);
    for (let i = 0; i < ms.length; i++) {
      const m = ms[i];
      if (i >= n) { if (m.visible) m.visible = false; continue; }
      const it = items[i];
      m.visible = true;
      m.position.set(it.x, 0.045, it.z);
      const s = it.r * 2.4;
      m.scale.set(s, 1, s);
    }
  }
}
