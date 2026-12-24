import * as THREE from 'three';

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

function toTexture(c, { srgb = true, repeat = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.anisotropy = 8;
  return t;
}

function noise(ctx, w, h, amount, r, alpha = 0.08) {
  for (let i = 0; i < amount; i++) {
    const x = r() * w, y = r() * h, s = 1 + r() * 2;
    ctx.fillStyle = r() > 0.5 ? `rgba(255,255,255,${alpha * r()})` : `rgba(0,0,0,${alpha * r()})`;
    ctx.fillRect(x, y, s, s);
  }
}

function cobble() {
  const S = 512, r = rng(11);
  const [c, x] = canvas(S), [b, bx] = canvas(S);
  x.fillStyle = '#171615'; x.fillRect(0, 0, S, S);
  bx.fillStyle = '#101010'; bx.fillRect(0, 0, S, S);
  const rows = 8, rh = S / rows;
  for (let row = -1; row <= rows; row++) {
    const off = (row % 2 ? 0.5 : 0) * 64 + (r() - 0.5) * 16;
    for (let col = -1; col < 9; col++) {
      const w = 52 + r() * 34, h = rh - 9 - r() * 7;
      const cx = col * 64 + off + (64 - w) / 2, cy = row * rh + 4 + r() * 4;
      const tone = 74 + r() * 44, warm = r() * 16;
      const base = `rgb(${tone + warm | 0},${tone + warm * 0.55 | 0},${tone | 0})`;
      for (let k = 0; k < 2; k++) {
        const ctx = k ? bx : x, px = k ? cx : cx, py = k ? cy : cy;
        ctx.beginPath();
        ctx.roundRect(px, py, w, h, 12 + r() * 8);
        if (k) {
          const g = ctx.createLinearGradient(px, py, px + w * 0.4, py + h);
          const v = 150 + r() * 80;
          g.addColorStop(0, `rgb(${v | 0},${v | 0},${v | 0})`);
          g.addColorStop(1, '#4a4a4a');
          ctx.fillStyle = g;
        } else {
          const g = ctx.createLinearGradient(px, py, px + w * 0.5, py + h);
          g.addColorStop(0, base);
          g.addColorStop(1, 'rgba(20,18,16,0.75)');
          ctx.fillStyle = g;
        }
        ctx.fill();
        ctx.strokeStyle = k ? '#1e1e1e' : 'rgba(10,9,8,0.75)';
        ctx.lineWidth = k ? 6 : 4; ctx.stroke();
      }
      if (r() < 0.25) {
        x.strokeStyle = 'rgba(15,13,12,0.6)'; x.lineWidth = 1.5;
        x.beginPath(); x.moveTo(cx + w * 0.25, cy + 4); x.lineTo(cx + w * 0.45, cy + h * 0.5); x.lineTo(cx + w * 0.35, cy + h - 4); x.stroke();
      }
    }
  }
  noise(x, S, S, 2200, r, 0.12);
  // damp moss in joints
  for (let i = 0; i < 18; i++) {
    x.fillStyle = `rgba(44,64,38,${0.07 + r() * 0.1})`;
    x.beginPath(); x.ellipse(r() * S, r() * S, 20 + r() * 40, 10 + r() * 18, r() * 3, 0, 7); x.fill();
  }
  return { map: toTexture(c), bump: toTexture(b, { srgb: false }) };
}

function stoneBlocks(seed, base = [112, 106, 96]) {
  const S = 512, r = rng(seed);
  const [c, x] = canvas(S), [b, bx] = canvas(S);
  x.fillStyle = '#1e1c1a'; x.fillRect(0, 0, S, S);
  bx.fillStyle = '#181818'; bx.fillRect(0, 0, S, S);
  const rows = 6, rh = S / rows;
  for (let row = -1; row <= rows; row++) {
    const off = (row % 2 ? 0.5 : 0) * 80 + (r() - 0.5) * 20;
    for (let col = -1; col < 7; col++) {
      const w = 74 + r() * 42, h = rh - 8 - r() * 5;
      const px = col * 80 + off + (80 - w) / 2 + 5, py = row * rh + 4;
      const v = 0.82 + r() * 0.34;
      x.fillStyle = `rgb(${base[0] * v | 0},${base[1] * v | 0},${base[2] * v | 0})`;
      x.beginPath(); x.roundRect(px, py, w, h, 5); x.fill();
      x.strokeStyle = 'rgba(20,17,14,0.7)'; x.lineWidth = 3; x.stroke();
      const g = x.createLinearGradient(px, py, px, py + h);
      g.addColorStop(0, 'rgba(255,240,215,0.13)'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.3)');
      x.fillStyle = g; x.fill();
      bx.fillStyle = `rgb(${150 + r() * 80 | 0},${150 + r() * 80 | 0},${150 + r() * 80 | 0})`;
      bx.beginPath(); bx.roundRect(px, py, w, h, 5); bx.fill();
      bx.strokeStyle = '#1a1a1a'; bx.lineWidth = 4; bx.stroke();
      if (r() < 0.3) {
        x.strokeStyle = 'rgba(15,14,13,0.55)'; x.lineWidth = 1.5;
        x.beginPath(); x.moveTo(px + r() * w, py); x.lineTo(px + r() * w, py + h * 0.5); x.lineTo(px + r() * w, py + h); x.stroke();
      }
    }
  }
  noise(x, S, S, 1800, r, 0.15);
  for (let i = 0; i < 10; i++) {
    x.fillStyle = `rgba(38,54,32,${0.06 + r() * 0.08})`;
    x.beginPath(); x.ellipse(r() * S, S - r() * 120, 30 + r() * 50, 14 + r() * 20, 0, 0, 7); x.fill();
  }
  return { map: toTexture(c), bump: toTexture(b, { srgb: false }) };
}

function woodPlanks(seed = 7) {
  const S = 512, r = rng(seed);
  const [c, x] = canvas(S);
  x.fillStyle = '#2b1a10'; x.fillRect(0, 0, S, S);
  const planks = 6, ph = S / planks;
  for (let p = 0; p < planks; p++) {
    const v = 0.82 + r() * 0.35;
    const R = 116 * v | 0, G = 76 * v | 0, B = 45 * v | 0;
    x.fillStyle = `rgb(${R},${G},${B})`;
    x.fillRect(0, p * ph + 2, S, ph - 4);
    const g = x.createLinearGradient(0, p * ph, 0, (p + 1) * ph);
    g.addColorStop(0, 'rgba(255,220,170,0.14)'); g.addColorStop(0.45, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.3)');
    x.fillStyle = g; x.fillRect(0, p * ph, S, ph);
    for (let i = 0; i < 15; i++) {
      const gy = p * ph + 8 + r() * (ph - 16);
      x.strokeStyle = `rgba(${30 + r() * 30 | 0},${18 + r() * 15 | 0},10,${0.12 + r() * 0.22})`;
      x.lineWidth = 1 + r() * 2; x.beginPath();
      for (let gx = 0; gx <= S; gx += 16) {
        const yy = gy + Math.sin(gx * 0.025 + r() * 0.4) * 3;
        gx === 0 ? x.moveTo(gx, yy) : x.lineTo(gx, yy);
      }
      x.stroke();
    }
    if (r() < 0.55) {
      const kx = r() * S, ky = p * ph + ph * (0.3 + r() * 0.4);
      for (let k = 3; k > 0; k--) {
        x.strokeStyle = `rgba(35,20,11,${0.4})`; x.lineWidth = 2;
        x.beginPath(); x.ellipse(kx, ky, k * 5, k * 3, 0.3, 0, 7); x.stroke();
      }
    }
    x.fillStyle = 'rgba(12,7,4,0.85)'; x.fillRect(0, p * ph - 2, S, 4);
    const nx = r() * S; x.beginPath(); x.arc(nx, p * ph + 12, 3, 0, 7); x.fillStyle = '#1b110b'; x.fill();
    x.beginPath(); x.arc(nx + 30, p * ph + ph - 12, 3, 0, 7); x.fill();
  }
  noise(x, S, S, 1200, r, 0.1);
  return toTexture(c);
}

function roofTiles() {
  const S = 512, r = rng(21);
  const [c, x] = canvas(S);
  x.fillStyle = '#32140d'; x.fillRect(0, 0, S, S);
  const rows = 8, cols = 10, rh = S / rows, cw = S / cols;
  for (let row = 0; row < rows; row++) {
    for (let col = -1; col <= cols; col++) {
      const cx = col * cw + (row % 2 ? cw / 2 : 0), cy = row * rh;
      const v = 0.78 + r() * 0.42;
      const g = x.createLinearGradient(cx, cy, cx + cw, cy);
      g.addColorStop(0, `rgb(${86 * v | 0},${34 * v | 0},${22 * v | 0})`);
      g.addColorStop(0.35, `rgb(${168 * v | 0},${72 * v | 0},${42 * v | 0})`);
      g.addColorStop(0.75, `rgb(${126 * v | 0},${50 * v | 0},${30 * v | 0})`);
      g.addColorStop(1, `rgb(${52 * v | 0},${22 * v | 0},${15 * v | 0})`);
      x.fillStyle = g;
      x.beginPath(); x.roundRect(cx + 2, cy - 4, cw - 4, rh + 2, [4, 4, 14, 14]); x.fill();
      x.strokeStyle = 'rgba(25,10,6,0.75)'; x.lineWidth = 2.5; x.stroke();
      x.fillStyle = 'rgba(255,190,130,0.12)'; x.fillRect(cx + cw * 0.3, cy + 2, cw * 0.22, rh - 10);
    }
    x.fillStyle = 'rgba(15,7,4,0.45)'; x.fillRect(0, row * rh + rh - 5, S, 6);
  }
  noise(x, S, S, 1500, r, 0.12);
  return toTexture(c);
}

function grass() {
  const S = 512, r = rng(33);
  const [c, x] = canvas(S);
  x.fillStyle = '#1c2a1a'; x.fillRect(0, 0, S, S);
  for (let i = 0; i < 5000; i++) {
    const px = r() * S, py = r() * S, len = 4 + r() * 12;
    const g = 45 + r() * 55, R = 22 + r() * 22, B = 18 + r() * 18;
    x.strokeStyle = `rgba(${R | 0},${g | 0},${B | 0},${0.25 + r() * 0.5})`;
    x.lineWidth = 1 + r() * 1.5;
    x.beginPath(); x.moveTo(px, py); x.lineTo(px + (r() - 0.5) * 5, py - len); x.stroke();
  }
  for (let i = 0; i < 28; i++) {
    x.fillStyle = `rgba(${52 + r() * 20 | 0},${38 + r() * 12 | 0},${25},${0.14 + r() * 0.15})`;
    x.beginPath(); x.ellipse(r() * S, r() * S, 20 + r() * 40, 14 + r() * 22, r() * 3, 0, 7); x.fill();
  }
  return toTexture(c);
}

function dirt() {
  const S = 512, r = rng(44);
  const [c, x] = canvas(S);
  x.fillStyle = '#2e241c'; x.fillRect(0, 0, S, S);
  for (let i = 0; i < 2400; i++) {
    const v = 40 + r() * 50;
    x.fillStyle = `rgba(${v + 16 | 0},${v + 4 | 0},${v - 8 | 0},${0.2 + r() * 0.35})`;
    x.beginPath(); x.ellipse(r() * S, r() * S, 2 + r() * 9, 1 + r() * 5, r() * 3, 0, 7); x.fill();
  }
  for (let i = 0; i < 90; i++) {
    const v = 86 + r() * 55;
    x.fillStyle = `rgb(${v | 0},${v - 6 | 0},${v - 14 | 0})`;
    x.beginPath(); x.ellipse(r() * S, r() * S, 2 + r() * 5, 1.5 + r() * 3, r() * 3, 0, 7); x.fill();
    x.fillStyle = 'rgba(0,0,0,0.25)';
    x.beginPath(); x.ellipse(r() * S, r() * S, 2 + r() * 6, 2 + r() * 4, 0, 0, 7); x.fill();
  }
  return toTexture(c);
}

function cloth() {
  const S = 256, r = rng(55);
  const [c, x] = canvas(S);
  x.fillStyle = '#d8d4cc'; x.fillRect(0, 0, S, S);
  for (let i = 0; i < S; i += 3) {
    x.fillStyle = 'rgba(0,0,0,0.09)'; x.fillRect(0, i, S, 1);
    x.fillStyle = 'rgba(255,255,255,0.1)'; x.fillRect(i, 0, 1, S);
  }
  noise(x, S, S, 1600, r, 0.2);
  return toTexture(c, { srgb: false });
}

function straw() {
  const S = 256, r = rng(66);
  const [c, x] = canvas(S);
  x.fillStyle = '#8a6a2c'; x.fillRect(0, 0, S, S);
  for (let i = 0; i < 1800; i++) {
    const g = 130 + r() * 90;
    x.strokeStyle = `rgba(${g | 0},${g * 0.78 | 0},${g * 0.35 | 0},${0.25 + r() * 0.5})`;
    x.lineWidth = 1 + r();
    const px = r() * S, py = r() * S, l = 12 + r() * 30;
    x.beginPath(); x.moveTo(px, py); x.lineTo(px + (r() - 0.5) * 14, py + l); x.stroke();
  }
  return toTexture(c);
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
  const cob = cobble();
  return {
    cobbleMap: cob.map, cobbleBump: cob.bump,
    stoneChurch: stoneBlocks(12, [112, 108, 100]),
    stoneDark: stoneBlocks(17, [78, 76, 74]),
    stoneWarm: stoneBlocks(29, [128, 106, 84]),
    wood: woodPlanks(7),
    woodDark: woodPlanks(8),
    roof: roofTiles(),
    grass: grass(),
    dirt: dirt(),
    clothBump: cloth(),
    straw: straw(),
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
