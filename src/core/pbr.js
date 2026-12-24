import * as THREE from 'three';

// Mapas PBR generados con Blender (scripts/blender/generate_pbr.py) en public/textures/.
// Cada "surface" devuelve solo los mapas que existen y reutiliza texturas ya cargadas.
const BASE = ((import.meta.env && import.meta.env.BASE_URL) || '/') + 'textures/';

const SETS = {
  cobble: { map: 'cobble_albedo.jpg', normalMap: 'cobble_normal.png', roughnessMap: 'cobble_rough.jpg', aoMap: 'cobble_ao.jpg', height: 'cobble_height.jpg' },
  dirt: { map: 'dirt_albedo.jpg', normalMap: 'dirt_normal.png', roughnessMap: 'dirt_rough.jpg', aoMap: 'dirt_ao.jpg' },
  grass: { map: 'grass_albedo.jpg', normalMap: 'grass_normal.png', roughnessMap: 'grass_rough.jpg' },
  stone: { map: 'stone_albedo.jpg', normalMap: 'stone_normal.png', roughnessMap: 'stone_rough.jpg', aoMap: 'stone_ao.jpg' },
  wood: { map: 'wood_albedo.jpg', normalMap: 'wood_normal.png', roughnessMap: 'wood_rough.jpg', aoMap: 'wood_ao.jpg' },
  roof: { map: 'roof_albedo.jpg', normalMap: 'roof_normal.png', roughnessMap: 'roof_rough.jpg', aoMap: 'roof_ao.jpg' },
  cloth: { map: 'cloth_albedo.jpg', normalMap: 'cloth_normal.png', roughnessMap: 'cloth_rough.jpg', aoMap: 'cloth_ao.jpg' },
  plaster: { map: 'plaster_albedo.jpg', normalMap: 'plaster_normal.png', roughnessMap: 'plaster_rough.jpg', aoMap: 'plaster_ao.jpg' },
  straw: { map: 'straw_albedo.jpg', normalMap: 'straw_normal.png', roughnessMap: 'straw_rough.jpg', aoMap: 'straw_ao.jpg' },
  leather: { normalMap: 'leather_normal.png', roughnessMap: 'leather_rough.jpg' },
  skin: { normalMap: 'skin_normal.png', roughnessMap: 'skin_rough.jpg' },
  hair: { normalMap: 'hair_normal.png', roughnessMap: 'hair_rough.jpg' },
  metal: { normalMap: 'metal_normal.png', roughnessMap: 'metal_rough.jpg' },
  water: { normalMap: 'water_normal.png' },
};

const loader = new THREE.TextureLoader();
const cache = new Map();
const pending = [];
const SRGB = new Set(['map']);
const DEFAULT_MAPS = ['map', 'normalMap', 'roughnessMap', 'aoMap'];

export function surfaceMaps(kind, { repeat = 1, repeatY = repeat, offset = null, maps = DEFAULT_MAPS } = {}) {
  const set = SETS[kind];
  if (!set) return {};
  const key = `${kind}|${repeat}|${repeatY}|${offset ? offset.join(',') : ''}|${maps.join(',')}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const out = {};
  for (const slot of maps) {
    const file = set[slot];
    if (!file) continue;
    let done;
    const ready = new Promise((res) => { done = res; });
    pending.push(ready);
    const t = loader.load(
      BASE + file,
      () => done(),
      undefined,
      () => done(),
    );
    t.colorSpace = SRGB.has(slot) ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    t.repeat.set(repeat, repeatY);
    if (offset) t.offset.set(offset[0], offset[1]);
    t.name = `${kind}_${slot}`;
    out[slot] = t;
  }
  cache.set(key, out);
  return out;
}

// Espera a que terminen las cargas ya pedidas (con tope para no bloquear el arranque).
export function whenSurfacesReady(timeoutMs = 9000) {
  const wait = () => Promise.all(pending).then(() => true);
  return Promise.race([wait(), new Promise((res) => setTimeout(res, timeoutMs))]);
}

export function surfaceUrl(kind, slot) {
  const set = SETS[kind];
  return set && set[slot] ? BASE + set[slot] : null;
}

// Lee un mapa de altura (escala de grises) para desplazar geometría real.
export function loadHeightField(kind = 'cobble') {
  return new Promise((resolve) => {
    const url = surfaceUrl(kind, 'height');
    if (!url || typeof Image === 'undefined') { resolve(null); return; }
    const img = new Image();
    img.onload = () => {
      const size = 512;
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(img, 0, 0, size, size);
      const data = x.getImageData(0, 0, size, size).data;
      const field = new Float32Array(size * size);
      for (let i = 0; i < field.length; i++) field[i] = data[i * 4] / 255;
      resolve({ size, field });
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}
