import '@fontsource/alfa-slab-one/latin-400.css';
import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/special-elite/latin-400.css';
import './styles.css';
import * as THREE from 'three';
import { createTextures, signTexture } from './core/textures.js';
import { createRenderer, createSky } from './core/render.js';
import { Vfx } from './core/vfx.js';
import { AudioEngine } from './core/audio.js';
import { buildVillage } from './world/village.js';
import { Game } from './game.js';

const params = new URLSearchParams(location.search);
const quality = params.get('calidad') === 'rendimiento' ? 'rendimiento' : 'alta';
const vista = params.get('vista');

async function loadFonts() {
  if (!document.fonts || !document.fonts.load) return;
  const specs = [
    '400 80px "Alfa Slab One"',
    '500 20px "Barlow Condensed"',
    '600 20px "Barlow Condensed"',
    '700 20px "Barlow Condensed"',
    '400 20px "Special Elite"',
  ];
  try {
    await Promise.race([
      Promise.all(specs.map((s) => document.fonts.load(s, 'FORASTEROS Vado Negro 0123456789'))),
      new Promise((res) => setTimeout(res, 2600)),
    ]);
  } catch { /* fall back to system fonts */ }
}

async function boot() {
  await loadFonts();

  const canvas = document.getElementById('game');
  const tex = createTextures();
  const sys = createRenderer(canvas, quality);
  const sky = createSky(sys.scene);
  const vfx = new Vfx(sys.scene, tex);
  const audio = new AudioEngine();
  const village = buildVillage(sys.scene, tex, vfx, signTexture);

  const game = new Game({ ...sys, sky, vfx, audio, village, textures: tex, quality });

  const fitVfx = () => {
    const h = sys.renderer.domElement.height;
    const px = h / (2 * Math.tan(THREE.MathUtils.degToRad(sys.camera.fov * 0.5)));
    vfx.setScale(px);
  };
  fitVfx();
  window.addEventListener('resize', () => { sys.resize(); fitVfx(); });

  if (vista) game.setupDebugView(vista);

  window.__game = game;
  window.__sys = sys;

  // first render before revealing
  let last = performance.now();
  let revealed = false, cleaned = false;
  function reveal() {
    if (cleaned) return;
    const ld = document.getElementById('loading');
    if (ld) { ld.classList.add('done'); setTimeout(() => ld.remove(), 900); }
    cleaned = true;
  }
  function tick(now) {
    requestAnimationFrame(tick);
    const dt = Math.min(0.05, Math.max(0.0001, (now - last) / 1000));
    last = now;
    try {
      game.frame(dt);
      sys.composer.render();
    } catch (err) {
      if (!window.__loopError) { window.__loopError = String(err && err.stack || err); console.error(err); }
    }
    if (!revealed) { revealed = true; reveal(); }
  }
  requestAnimationFrame(tick);
}

boot().catch((err) => {
  console.error(err);
  const sub = document.querySelector('.load-sub');
  if (sub) { sub.textContent = 'NO SE PUDO INICIAR EL JUEGO: ' + (err && err.message ? err.message : err); sub.style.color = '#ff8f7a'; }
});
