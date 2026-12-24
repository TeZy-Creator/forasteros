import * as THREE from 'three';

// Texturas de efecto y rótulos (canvas). Los mapas PBR del mundo y de los
// personajes se generan con Blender y se cargan desde src/core/pbr.js.

function rng(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(size = 512) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d')];
}

function softDot() {
  const [c, x] = canvas(64);
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.6)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function smokeBlob() {
  const S = 256, r = rng(77);
  const [c, x] = canvas(S);
  x.clearRect(0, 0, S, S);
  for (let i = 0; i < 26; i++) {
    const px = S / 2 + (r() - 0.5) * 130, py = S / 2 + (r() - 0.5) * 120, rad = 30 + r() * 55;
    const g = x.createRadialGradient(px, py, 0, px, py, rad);
    g.addColorStop(0, `rgba(255,255,255,${0.06 + r() * 0.06})`);
    g.addColorStop(0.6, 'rgba(255,255,255,0.03)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.beginPath(); x.arc(px, py, rad, 0, 7); x.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function glowSprite() {
  const [c, x] = canvas(128);
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.12, 'rgba(255,235,190,0.95)');
  g.addColorStop(0.35, 'rgba(255,150,60,0.35)');
  g.addColorStop(0.65, 'rgba(255,100,30,0.08)');
  g.addColorStop(1, 'rgba(255,80,20,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function grassBlades() {
  const S = 128, r = rng(88);
  const [c, x] = canvas(S);
  x.clearRect(0, 0, S, S);
  for (let i = 0; i < 26; i++) {
    const bx = 12 + r() * (S - 24), h = 46 + r() * 74, w = 4 + r() * 5, lean = (r() - 0.5) * 34;
    const g = 150 + r() * 80;
    const grad = x.createLinearGradient(bx, S, bx + lean, S - h);
    grad.addColorStop(0, `rgba(${g * 0.45 | 0},${g * 0.62 | 0},${g * 0.34 | 0},0.95)`);
    grad.addColorStop(1, `rgba(${g * 0.86 | 0},${g * 0.92 | 0},${g * 0.62 | 0},1)`);
    x.fillStyle = grad;
    x.beginPath();
    x.moveTo(bx - w / 2, S);
    x.quadraticCurveTo(bx - w * 0.2 + lean * 0.4, S - h * 0.55, bx + lean, S - h);
    x.quadraticCurveTo(bx + w * 0.3 + lean * 0.45, S - h * 0.5, bx + w / 2, S);
    x.closePath(); x.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = 4;
  return t;
}

function signTexture(text, opts = {}) {
  const W = opts.w || 512, H = opts.h || 160;
  const [c, x] = canvas(1);
  c.width = W; c.height = H;
  x.fillStyle = opts.bg || '#2c1b10'; x.fillRect(0, 0, W, H);
  const r = rng(99);
  for (let i = 0; i < 40; i++) {
    x.strokeStyle = `rgba(${20 + r() * 30 | 0},12,6,${0.2 + r() * 0.25})`;
    x.lineWidth = 1 + r() * 2;
    x.beginPath(); const y = r() * H; x.moveTo(0, y); x.bezierCurveTo(W * 0.3, y + 6, W * 0.6, y - 6, W, y + 3); x.stroke();
  }
  x.strokeStyle = opts.border || '#b28a4a'; x.lineWidth = 8; x.strokeRect(8, 8, W - 16, H - 16);
  x.font = `${opts.size || 76}px "Alfa Slab One", Georgia, serif`;
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = 'rgba(0,0,0,0.6)'; x.fillText(text, W / 2 + 4, H / 2 + 6);
  x.fillStyle = opts.fg || '#ead9b2'; x.fillText(text, W / 2, H / 2 + 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export function createTextures() {
  return {
    dot: softDot(),
    smoke: smokeBlob(),
    glow: glowSprite(),
    grassBlades: grassBlades(),
  };
}

export function cloneTex(tex, rx = 1, ry = rx, offset = false) {
  const t = tex.clone();
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  if (offset) t.offset.set(0.13, 0.31);
  return t;
}
export { signTexture };
