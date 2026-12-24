import '@fontsource/alfa-slab-one/latin-400.css';
import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/special-elite/latin-400.css';
import './styles.css';
import * as THREE from 'three';
import { createTextures, signTexture } from './core/textures.js';
import { whenSurfacesReady } from './core/pbr.js';
import { createRenderer, createSky, normalizeQualityMode } from './core/render.js';
import { Vfx } from './core/vfx.js';
import { AudioEngine } from './core/audio.js';
import { buildVillage } from './world/village.js';
import { Game } from './game.js';

const params = new URLSearchParams(location.search);
// ?calidad=auto|ultra|alta|balanced|rendimiento (aliases accepted; absent = automatic)
const quality = normalizeQualityMode(params.get('calidad'));
const vista = params.get('vista');
const showPerf = params.get('fps') === '1';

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

  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  if (coarse || (navigator.maxTouchPoints || 0) > 0) document.body.classList.add('touch-device');

  const canvas = document.getElementById('game');
  const tex = createTextures();
  const sys = createRenderer(canvas, { quality });
  const sky = createSky(sys.scene);
  const vfx = new Vfx(sys.scene, tex);
  const audio = new AudioEngine();
  const village = buildVillage(sys.scene, tex, vfx, signTexture);
  sys.setWorld({ sky, vfx, village });
  await whenSurfacesReady(9000);
  sys.applyGraphics(sys.tier); // now that map images exist, apply anisotropy/detail maps for the active tier

  const game = new Game({ ...sys, sky, vfx, audio, village, textures: tex });

  const fitVfx = () => {
    const h = sys.renderer.domElement.height;
    const px = h / (2 * Math.tan(THREE.MathUtils.degToRad(sys.camera.fov * 0.5)));
    vfx.setScale(px);
  };
  const baseResize = sys.resize.bind(sys);
  const doResize = () => { baseResize(); fitVfx(); };
  sys.resize = doResize; game.resize = doResize;
  fitVfx();
  window.addEventListener('resize', doResize);

  // Adaptive governor notifies here when it changes tier in automatic mode.
  sys.onTierChange = (ev) => {
    if (game.onAutoTier) game.onAutoTier(ev);
    fitVfx();
  };

  if (vista) game.setupDebugView(vista);

  window.__game = game;
  window.__sys = sys;
  window.__perf = () => sys.perfSummary();

  let perfEl = null;
  if (showPerf) {
    perfEl = document.createElement('div');
    perfEl.id = 'perf-hud';
    perfEl.style.cssText = 'position:fixed;left:10px;bottom:10px;z-index:60;padding:6px 10px;background:rgba(4,8,14,.82);border:1px solid rgba(240,230,210,.2);font:600 12px/1.4 monospace;color:#9ff0c8;white-space:pre;pointer-events:none;';
    document.body.appendChild(perfEl);
  }

  // first render before revealing
  let last = performance.now();
  let cleaned = false, perfT = 0;
  function reveal() {
    if (cleaned) return;
    const ld = document.getElementById('loading');
    if (ld) { ld.classList.add('done'); setTimeout(() => ld.remove(), 900); }
    cleaned = true;
  }
  function tick(now) {
    requestAnimationFrame(tick);
    const rawDt = (now - last) / 1000;
    last = now;
    const dt = Math.min(0.05, Math.max(0.0001, rawDt));
    try {
      game.frame(dt);
      // Smoothed frame-time measurement drives automatic quality (skips hidden tabs/spikes).
      if (!document.hidden) sys.governor.frame(rawDt > 0 ? rawDt : dt);
      sys.renderer.info.reset();
      sys.composer.render();
      if (perfEl) {
        perfT += dt;
        if (perfT >= 0.4) {
          perfT = 0;
          const p = sys.perfSummary();
          perfEl.textContent = `${p.fps.toFixed(0)} fps  avg ${p.avgMs.toFixed(1)} ms  p95 ${p.p95Ms.toFixed(1)} ms\n${p.tier.toUpperCase()} · ${p.drawCalls} draw · ${(p.triangles / 1000).toFixed(0)}k tri\n${Math.round(p.pixelRatio * 100)}% res · ${p.mode === 'auto' ? 'AUTO' : 'FIXED'}`;
        }
      }
    } catch (err) {
      if (!window.__loopError) { window.__loopError = String(err && err.stack || err); console.error(err); }
    }
    reveal();
  }
  requestAnimationFrame(tick);
}

boot().catch((err) => {
  console.error(err);
  const sub = document.querySelector('.load-sub');
  if (sub) { sub.textContent = 'NO SE PUDO INICIAR EL JUEGO: ' + (err && err.message ? err.message : err); sub.style.color = '#ff8f7a'; }
});
