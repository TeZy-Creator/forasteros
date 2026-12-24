import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { ContactAo } from './batch.js';

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uDamage: { value: 0 },
    uVictory: { value: 0 },
    uCA: { value: 1 },
    uGrain: { value: 1 },
    uVignette: { value: 1 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uTime; uniform vec2 uRes; uniform float uDamage; uniform float uVictory;
    uniform float uCA; uniform float uGrain; uniform float uVignette;
    varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec2 uv = vUv;
      vec2 dir = uv - 0.5;
      float d = length(dir);
      vec3 col;
      if (uCA > 0.001) {
        float ca = (0.0016 * d + uDamage * 0.006) * uCA;
        col.r = texture2D(tDiffuse, uv + dir * ca).r;
        col.g = texture2D(tDiffuse, uv).g;
        col.b = texture2D(tDiffuse, uv - dir * ca).b;
      } else {
        col = texture2D(tDiffuse, uv).rgb;
      }
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      // teal shadows / warm highlights
      col = mix(col, col * vec3(0.90, 1.02, 1.10), (1.0 - smoothstep(0.0, 0.55, l)) * 0.38);
      col = mix(col, col * vec3(1.08, 1.01, 0.90), smoothstep(0.45, 1.0, l) * 0.32);
      col = (col - 0.5) * 1.075 + 0.5;
      col = mix(vec3(l), col, 1.10);
      // subtle split-toned victory wash
      col += uVictory * vec3(0.05, 0.035, 0.015);
      // vignette
      if (uVignette > 0.001) {
        float vig = smoothstep(1.02, 0.30, d);
        col *= mix(1.0, mix(0.52, 1.0, vig), uVignette);
      }
      // damage rim
      col = mix(col, vec3(0.55, 0.02, 0.01), uDamage * smoothstep(0.45, 0.9, d) * 0.75);
      // film grain
      if (uGrain > 0.001) {
        float n = hash(uv * uRes + fract(uTime) * 91.7);
        col += (n - 0.5) * 0.03 * uGrain;
      }
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

// ============================================================================
// Quality tiers. Every setting is independent so the adaptive governor can
// step whole tiers without touching gameplay or the game's artistic identity.
// ============================================================================
export const QUALITY_ORDER = ['low', 'balanced', 'high', 'ultra'];
export const QUALITY_NAMES = { ultra: 'ULTRA', high: 'ALTOS', balanced: 'BALANCEADO', low: 'RENDIMIENTO' };

export const QUALITY_PRESETS = {
  ultra: {
    dprCap: 2.0, renderScale: 1.0, msaa: 4,
    shadow: { enabled: true, type: THREE.PCFShadowMap, resolution: 2048, radius: 2.6, bias: -0.0005, normalBias: 0.04 },
    ao: true,
    reflection: { enabled: true, strength: 1.0 },
    post: { bloom: true, bloomStrength: 0.78, bloomRadius: 0.72, bloomThreshold: 0.82, ca: 1, grain: 1, vignette: 1 },
    particles: 1.0, vegetation: 1.0, fogSheets: 1.0, torchesLit: 6,
    lodDistance: 90, shaderComplexity: 1.0, anisotropy: 8, bump: true,
    envIntensity: 1.0, exposure: 1.06, fogDensity: 0.0098,
  },
  high: {
    dprCap: 1.5, renderScale: 1.0, msaa: 2,
    shadow: { enabled: true, type: THREE.PCFShadowMap, resolution: 1536, radius: 2.0, bias: -0.0006, normalBias: 0.045 },
    ao: true,
    reflection: { enabled: true, strength: 0.8 },
    post: { bloom: true, bloomStrength: 0.58, bloomRadius: 0.7, bloomThreshold: 0.82, ca: 1, grain: 1, vignette: 1 },
    particles: 0.85, vegetation: 0.75, fogSheets: 0.8, torchesLit: 6,
    lodDistance: 75, shaderComplexity: 0.85, anisotropy: 8, bump: true,
    envIntensity: 0.8, exposure: 1.05, fogDensity: 0.0108,
  },
  balanced: {
    dprCap: 1.25, renderScale: 0.9, msaa: 0,
    shadow: { enabled: true, type: THREE.PCFShadowMap, resolution: 1024, radius: 1.6, bias: -0.0007, normalBias: 0.05 },
    ao: false,
    reflection: { enabled: true, strength: 0.5 },
    post: { bloom: true, bloomStrength: 0.36, bloomRadius: 0.68, bloomThreshold: 0.84, ca: 1, grain: 0, vignette: 1 },
    particles: 0.65, vegetation: 0.5, fogSheets: 0.55, torchesLit: 4,
    lodDistance: 55, shaderComplexity: 0.7, anisotropy: 4, bump: true,
    envIntensity: 0.6, exposure: 1.03, fogDensity: 0.0122,
  },
  low: {
    dprCap: 1.0, renderScale: 0.68, msaa: 0,
    shadow: { enabled: true, type: THREE.BasicShadowMap, resolution: 512, radius: 1.0, bias: -0.0012, normalBias: 0.07 },
    ao: false,
    reflection: { enabled: false, strength: 0.35 },
    post: { bloom: false, bloomStrength: 0, bloomRadius: 0.6, bloomThreshold: 0.9, ca: 0, grain: 0, vignette: 1 },
    particles: 0.35, vegetation: 0.25, fogSheets: 0.25, torchesLit: 3,
    lodDistance: 32, shaderComplexity: 0.45, anisotropy: 2, bump: false,
    // Exposure and ambient compensate for the missing bloom so LOW keeps the same mood,
    // and characters away from the lit plaza stay readable during fights.
    envIntensity: 0.58, exposure: 1.07, fogDensity: 0.0140,
  },
};

const FOG_COLOR = 0x0d1b28;
const QUALITY_ALIASES = {
  auto: 'auto', automatico: 'auto', automático: 'auto',
  ultra: 'ultra',
  alta: 'high', alto: 'high', altos: 'high', high: 'high',
  balanced: 'balanced', balanceado: 'balanced', equilibrado: 'balanced', medio: 'balanced', medium: 'balanced',
  rendimiento: 'low', baja: 'low', bajo: 'low', low: 'low',
};

export function normalizeQualityMode(raw) {
  const k = String(raw || '').trim().toLowerCase();
  return QUALITY_ALIASES[k] || 'auto';
}

export function qualityLabel(mode, tier) {
  const n = QUALITY_NAMES[tier] || QUALITY_NAMES.balanced;
  return mode === 'auto' ? `GRÁFICOS: AUTOMÁTICO · ${n}` : `GRÁFICOS: ${n}`;
}

// Device hints only pick a starting tier. Real frame-time measurement drives every change.
export function detectDeviceProfile(renderer) {
  const nav = typeof navigator !== 'undefined' ? navigator : {};
  const ua = String(nav.userAgent || '');
  const mobileUA = /Android|iPhone|iPad|iPod|Mobile|Silk|Kindle/i.test(ua);
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const touch = (nav.maxTouchPoints || 0) > 1;
  const mobile = mobileUA || (coarse && touch);
  const memory = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null;
  const cores = typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : null;
  const saveData = !!(nav.connection && nav.connection.saveData);
  let gpu = '';
  try {
    const gl = renderer && renderer.getContext ? renderer.getContext() : null;
    if (gl) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      gpu = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    }
  } catch { /* renderer info is optional */ }
  return { mobile, coarse, touch, memory, cores, saveData, gpu };
}

export function chooseInitialTier(profile) {
  if (profile.saveData) return 'low';
  if (profile.mobile) {
    if ((profile.memory !== null && profile.memory <= 2) || (profile.cores !== null && profile.cores <= 4)) return 'low';
    return 'balanced';
  }
  // BALANCED is the default for general devices; the governor upgrades when frames allow.
  return 'balanced';
}

function computePixelRatio(preset) {
  const dpr = Math.min(window.devicePixelRatio || 1, preset.dprCap);
  return Math.max(0.5, dpr * preset.renderScale);
}

// ---------------- HDR environment (image-based lighting + reflections) ----------------
const envVert = /* glsl */`
  varying vec3 vDir;
  void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const envFrag = /* glsl */`
  precision highp float;
  uniform vec3 uMoonDir;
  varying vec3 vDir;
  void main() {
    vec3 d = normalize(vDir);
    float h = clamp(d.y, -1.0, 1.0);
    vec3 col = mix(vec3(0.085, 0.062, 0.050), vec3(0.038, 0.085, 0.155), smoothstep(-0.06, 0.32, h));
    col = mix(col, vec3(0.014, 0.028, 0.075), smoothstep(0.28, 0.9, h));
    // warm western dusk band (matches the procedural sky)
    float west = pow(max(dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(-0.7, 0.0, -0.4))), 0.0), 2.0);
    col += vec3(1.15, 0.42, 0.16) * west * smoothstep(0.34, -0.02, h);
    // moon disc + halo (HDR so PBR metal/puddles catch it)
    vec3 md = normalize(uMoonDir);
    float ang = acos(clamp(dot(d, md), -1.0, 1.0));
    col += vec3(2.8, 2.3, 1.75) * smoothstep(0.078, 0.052, ang);
    col += vec3(1.05, 0.66, 0.40) * exp(-ang * 5.0) * 0.75;
    // faint warm town bounce above the roofline
    col += vec3(0.20, 0.085, 0.035) * smoothstep(0.16, 0.0, abs(h - 0.05)) * (0.55 + 0.45 * west);
    // ground bounce
    col = mix(col, vec3(0.022, 0.026, 0.032), smoothstep(0.0, -0.22, h));
    gl_FragColor = vec4(col, 1.0);
  }
`;

function createEnvironment(renderer, moonDir) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const geo = new THREE.SphereGeometry(50, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uMoonDir: { value: moonDir } },
    vertexShader: envVert, fragmentShader: envFrag,
  });
  const mesh = new THREE.Mesh(geo, mat);
  envScene.add(mesh);
  let rt = null;
  try {
    rt = pmrem.fromScene(envScene, 0, 0.1, 100);
  } catch {
    rt = null;
  }
  geo.dispose(); mat.dispose();
  try { pmrem.dispose(); } catch { /* noop */ }
  return rt;
}

// ---------------- Adaptive quality governor ----------------
function windowStats(samplesMs) {
  const n = samplesMs.length;
  if (!n) return { avgMs: 16.7, p95Ms: 16.7, p99Ms: 16.7, fps: 60, lowFps: 60 };
  let sum = 0;
  for (let i = 0; i < n; i++) sum += samplesMs[i];
  const avg = sum / n;
  const sorted = samplesMs.slice().sort((a, b) => a - b);
  const p95 = sorted[Math.min(n - 1, Math.floor(0.95 * (n - 1)))];
  const p99 = sorted[Math.min(n - 1, Math.floor(0.99 * (n - 1)))];
  return { avgMs: avg, p95Ms: p95, p99Ms: p99, fps: 1000 / avg, lowFps: 1000 / p99 };
}

// Smoothed frame-time measurements + hysteresis + cooldown. Downgrades are quick when
// frames are consistently slow; upgrades need a long, stable streak of headroom.
export class QualityGovernor {
  constructor({ initialTier = 'balanced', mode = 'auto', isMobile = false, onTierChange = null } = {}) {
    this.tier = QUALITY_PRESETS[initialTier] ? initialTier : 'balanced';
    this.mode = mode === 'auto' ? 'auto' : (QUALITY_PRESETS[mode] ? mode : 'balanced');
    this.isMobile = !!isMobile;
    this.onTierChange = onTierChange;
    this.now = 0;
    this.samples = [];
    this.winTime = 0;
    this.winTarget = 1.2;          // seconds per evaluation window
    this.badStreak = 0;
    this.goodStreak = 0;
    this.lastChange = -999;
    this.upgradeBlockUntil = -999;
    this.warmupUntil = 2.2;        // ignore startup / shader compilation hitches
    this.lastStats = { avgMs: 16.7, p95Ms: 16.7, p99Ms: 16.7, fps: 60, lowFps: 60 };
    this.changes = [];
  }

  setManual(tier) {
    const t = QUALITY_PRESETS[tier] ? tier : 'balanced';
    const from = this.tier;
    this.mode = t;
    this.tier = t;
    this.lastChange = this.now;
    this.warmupUntil = this.now + 1.0;
    this.samples.length = 0; this.winTime = 0;
    this.badStreak = 0; this.goodStreak = 0;
    if (from !== t) this.changes.push({ t: +this.now.toFixed(1), from, to: t, reason: 'manual' });
    return t;
  }

  setAuto() {
    this.mode = 'auto';
    this.samples.length = 0; this.winTime = 0;
    this.badStreak = 0; this.goodStreak = 0;
    this.lastChange = Math.min(this.lastChange, this.now - 4);
    this.upgradeBlockUntil = this.now + 3;
    this.warmupUntil = this.now + 1.5;
    return this.tier;
  }

  frame(dtSec) {
    if (!(dtSec > 0)) return;
    this.now += dtSec;
    // Drop tab-switch pauses and giant stalls; they are not rendering cost.
    if (dtSec > 0.5) { this.samples.length = 0; this.winTime = 0; return; }
    if (this.mode !== 'auto') return;
    this.samples.push(dtSec * 1000);
    this.winTime += dtSec;
    if (this.winTime < this.winTarget) return;

    const stats = windowStats(this.samples);
    this.lastStats = stats;
    this.samples.length = 0; this.winTime = 0;

    if (this.now < this.warmupUntil || this.now < this.lastChange + 2.0) return;

    const idx = QUALITY_ORDER.indexOf(this.tier);
    // Mid-range phones: stable 30 FPS on balanced is acceptable, so only bail out below that.
    const mobileSoft = this.isMobile && this.tier === 'balanced';
    const badAvg = mobileSoft ? 36.0 : 20.5;
    const badP95 = mobileSoft ? 58.0 : 36.0;
    const severe = stats.avgMs > (mobileSoft ? 48.0 : 42.0);
    const bad = stats.avgMs > badAvg || stats.p95Ms > badP95;
    const frameTarget = (this.isMobile && idx <= 1) ? 34.5 : 17.4;
    const good = stats.avgMs <= frameTarget && stats.p95Ms <= frameTarget + 4.2;

    if (bad) { this.goodStreak = 0; this.badStreak++; }
    else if (good) { this.goodStreak++; this.badStreak = 0; }
    else { this.goodStreak = 0; this.badStreak = Math.max(0, this.badStreak - 1); }

    if (idx > 0 && (this.badStreak >= 2 || severe) && this.now - this.lastChange >= 3.4) {
      this._change(QUALITY_ORDER[idx - 1], 'downgrade', stats);
      this.upgradeBlockUntil = this.now + 24;
      return;
    }
    const minGap = idx <= 1 ? 9.0 : 7.0;
    if (idx < QUALITY_ORDER.length - 1 && this.goodStreak >= 3 && this.now >= this.upgradeBlockUntil && this.now - this.lastChange >= minGap) {
      this._change(QUALITY_ORDER[idx + 1], 'upgrade', stats);
      this.upgradeBlockUntil = this.now + 14;
    }
  }

  _change(to, reason, stats) {
    const from = this.tier;
    this.tier = to;
    this.lastChange = this.now;
    this.warmupUntil = this.now + 1.3;
    this.badStreak = 0; this.goodStreak = 0;
    this.changes.push({ t: +this.now.toFixed(1), from, to, reason, fps: +stats.fps.toFixed(1) });
    if (this.changes.length > 24) this.changes.shift();
    if (this.onTierChange) this.onTierChange({ from, to, reason, stats, mode: this.mode });
  }
}

// ---------------- Renderer ----------------
export function createRenderer(canvas, options = {}) {
  const requested = normalizeQualityMode(typeof options === 'string' ? options : options.quality);
  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: false, powerPreference: 'high-performance', stencil: false, alpha: false,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false; // main loop resets once per frame so all passes are counted

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(FOG_COLOR, 0.011);
  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 420);

  const moonDir = new THREE.Vector3(0.16, 0.2, -0.97).normalize();
  const envRT = createEnvironment(renderer, moonDir);
  if (envRT) scene.environment = envRT.texture;

  const profile = detectDeviceProfile(renderer);
  const initialTier = requested === 'auto' ? chooseInitialTier(profile) : requested;
  let mode = requested;
  let tier = initialTier;
  let pixelRatio = 1;
  let currentMSAA = -1;
  let lastPreset = QUALITY_PRESETS[initialTier];
  const world = { village: null, vfx: null, sky: null, contactAo: null };

  // ---- Post-processing chain: RenderPass (HDR) -> Bloom (HDR) -> OutputPass (ACES + sRGB) -> Grade
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.5, 0.7, 0.82);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const grade = new ShaderPass(GradeShader);
  composer.addPass(grade);

  function ensureSamples(samples) {
    if (samples === currentMSAA) return;
    currentMSAA = samples;
    const w = Math.max(1, Math.floor(window.innerWidth * pixelRatio));
    const h = Math.max(1, Math.floor(window.innerHeight * pixelRatio));
    const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples });
    rt.texture.name = 'EffectComposer.rt1';
    composer.reset(rt);
    composer.setSize(window.innerWidth, window.innerHeight);
  }

  function applyMaterialTo(material, preset) {
    if (!material) return;
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const aniso = Math.min(maxAniso, preset.anisotropy);
    if (material.userData && material.userData.reflective) {
      const want = preset.reflection.enabled && envRT ? envRT.texture : null;
      const inten = preset.reflection.strength * (material.userData.reflectBoost || 1);
      if (material.envMap !== want || material.userData._envInten !== inten) {
        material.envMap = want;
        material.envMapIntensity = inten;
        material.userData._envInten = inten;
        material.needsUpdate = true;
      }
    }
    for (const tex of [material.map, material.bumpMap, material.normalMap, material.roughnessMap, material.aoMap, material.emissiveMap]) { // surface maps
      if (tex && tex.isTexture && tex.image && tex.anisotropy !== aniso) { tex.anisotropy = aniso; tex.needsUpdate = true; }
    }
    // `preset.bump` controls all surface-detail maps (bump and normal maps).
    if (material.bumpMap || material.userData._baseBump) {
      if (material.userData._baseBump === undefined) {
        material.userData._baseBump = material.bumpMap;
        material.userData._baseBumpScale = material.bumpScale;
      }
      if (preset.bump) {
        if (material.bumpMap !== material.userData._baseBump) {
          material.bumpMap = material.userData._baseBump;
          material.bumpScale = material.userData._baseBumpScale;
          material.needsUpdate = true;
        }
      } else if (material.bumpMap) {
        material.bumpMap = null;
        material.bumpScale = 0;
        material.needsUpdate = true;
      }
    }
    if (material.normalMap || material.userData._baseNormal) {
      if (material.userData._baseNormal === undefined) {
        material.userData._baseNormal = material.normalMap;
        material.userData._baseNormalScale = material.normalScale ? material.normalScale.clone() : new THREE.Vector2(1, 1);
      }
      if (preset.bump) {
        if (material.normalMap !== material.userData._baseNormal) {
          material.normalMap = material.userData._baseNormal;
          if (material.normalScale) material.normalScale.copy(material.userData._baseNormalScale);
          material.needsUpdate = true;
        }
      } else if (material.normalMap) {
        material.normalMap = null;
        material.needsUpdate = true;
      }
    }
  }

  function applySceneMaterials(preset) {
    scene.traverse((o) => {
      const m = o.material;
      if (!m) return;
      if (Array.isArray(m)) { for (const mm of m) applyMaterialTo(mm, preset); }
      else applyMaterialTo(m, preset);
    });
  }

  // Apply material quality to objects created after boot (new enemies, new players).
  function applyObjectMaterials(root) {
    if (!root) return;
    root.traverse((o) => {
      const m = o.material;
      if (!m) return;
      if (Array.isArray(m)) { for (const mm of m) applyMaterialTo(mm, lastPreset); }
      else applyMaterialTo(m, lastPreset);
    });
  }

  function applyGraphics(tierName) {
    const preset = QUALITY_PRESETS[tierName] ? QUALITY_PRESETS[tierName] : QUALITY_PRESETS.balanced;
    tier = QUALITY_PRESETS[tierName] ? tierName : 'balanced';
    lastPreset = preset;

    // --- Resolution: DPR cap x render scale ---
    pixelRatio = computePixelRatio(preset);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();

    // --- Tone mapping / output ---
    renderer.toneMappingExposure = preset.exposure;

    // --- Shadows ---
    renderer.shadowMap.enabled = preset.shadow.enabled;
    if (renderer.shadowMap.type !== preset.shadow.type) renderer.shadowMap.type = preset.shadow.type;
    const moon = world.village && world.village.moon;
    if (moon) {
      moon.castShadow = preset.shadow.enabled;
      const res = preset.shadow.resolution;
      if (moon.shadow.mapSize.x !== res) {
        moon.shadow.mapSize.set(res, res);
        if (moon.shadow.map) { moon.shadow.map.dispose(); moon.shadow.map = null; }
      }
      moon.shadow.radius = preset.shadow.radius;
      moon.shadow.bias = preset.shadow.bias;
      moon.shadow.normalBias = preset.shadow.normalBias;
    }
    if (world.village) {
      const fill = world.village.fill;
      if (fill) fill.intensity = tier === 'low' ? 0.4 : 0.64;
      const hemi = world.village.hemi;
      if (hemi) hemi.intensity = tier === 'low' ? 0.66 : 0.8;
    }

    // --- Post-processing ---
    composer.setPixelRatio(pixelRatio);
    composer.setSize(window.innerWidth, window.innerHeight);
    ensureSamples(preset.msaa);
    bloom.enabled = !!preset.post.bloom;
    bloom.strength = preset.post.bloomStrength;
    bloom.radius = preset.post.bloomRadius;
    bloom.threshold = preset.post.bloomThreshold;
    grade.uniforms.uCA.value = preset.post.ca;
    grade.uniforms.uGrain.value = preset.post.grain;
    grade.uniforms.uVignette.value = preset.post.vignette;
    grade.uniforms.uRes.value.set(window.innerWidth * pixelRatio, window.innerHeight * pixelRatio);

    // --- Atmosphere ---
    scene.fog.color.setHex(FOG_COLOR);
    scene.fog.density = preset.fogDensity;
    if (envRT) { scene.environment = envRT.texture; scene.environmentIntensity = preset.envIntensity; }
    if (world.sky) world.sky.mat.uniforms.uComplexity.value = preset.shaderComplexity;

    // --- World systems (independent controls) ---
    if (world.village && world.village.setQuality) {
      world.village.setQuality({
        particleDensity: preset.particles,
        vegetationDensity: preset.vegetation,
        fogSheets: preset.fogSheets,
        lodDistance: preset.lodDistance,
        torchesLit: preset.torchesLit,
        viewportHeight: window.innerHeight * pixelRatio,
      });
    }
    if (world.vfx && world.vfx.setDensity) world.vfx.setDensity(preset.particles);
    if (world.contactAo) world.contactAo.setEnabled(preset.ao);

    // --- Materials: reflection env, anisotropy, bump complexity ---
    applySceneMaterials(preset);
    return tier;
  }

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(pixelRatio);
    composer.setSize(w, h);
    grade.uniforms.uRes.value.set(w * pixelRatio, h * pixelRatio);
    if (world.village && world.village.setQuality) world.village.setQuality({ viewportHeight: h * pixelRatio });
  }
  if (typeof document !== 'undefined' && canvas && canvas.addEventListener) {
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); }, false);
  }

  const contactAo = new ContactAo(scene, 24);

  const sys = {
    renderer, scene, camera, composer, grade, contactAo,
    onTierChange: null,
    get qualityMode() { return mode; },
    get tier() { return tier; },
    resize, applyGraphics, applyObjectMaterials,
    setWorld(refs) {
      Object.assign(world, refs || {});
      applyGraphics(tier);
      return sys;
    },
    setQualityMode(next) {
      const m = normalizeQualityMode(next);
      mode = m;
      if (m === 'auto') {
        governor.setAuto();
        applyGraphics(governor.tier);
      } else {
        governor.setManual(m);
        applyGraphics(m);
      }
      return { mode: m, tier: governor.tier, label: qualityLabel(m, governor.tier) };
    },
    perfSummary() {
      const st = governor.lastStats;
      const info = renderer.info;
      return {
        mode, tier, pixelRatio, gpu: profile.gpu, mobileClass: profile.mobile,
        fps: +st.fps.toFixed(1), avgMs: +st.avgMs.toFixed(2), p95Ms: +st.p95Ms.toFixed(2),
        low1Fps: +st.lowFps.toFixed(1),
        drawCalls: info.render.calls, triangles: info.render.triangles,
        geometries: info.memory.geometries, textures: info.memory.textures, programs: info.programs ? info.programs.length : 0,
        changes: governor.changes.slice(),
      };
    },
  };

  const governor = new QualityGovernor({
    initialTier,
    mode: requested,
    isMobile: profile.mobile,
    onTierChange: (ev) => {
      applyGraphics(ev.to);
      if (sys.onTierChange) sys.onTierChange(ev);
    },
  });
  sys.governor = governor;

  applyGraphics(initialTier);
  return sys;
}

// ---------------- Procedural sky ----------------
const skyVert = /* glsl */`
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const skyFrag = /* glsl */`
  precision highp float;
  uniform float uTime;
  uniform vec3 uMoonDir;
  uniform float uComplexity;
  varying vec3 vDir;

  float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p){
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
  }
  float fbm(vec2 p){
    float v = 0.0, a = 0.5;
    int oct = int(clamp(floor(uComplexity * 4.0 + 1.0), 2.0, 5.0));
    for(int i = 0; i < 5; i++){
      if (i >= oct) break;
      v += a * noise(p); p = p * 2.03 + vec2(17.1, 9.2); a *= 0.5;
    }
    return v;
  }
  float hash3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }

  void main() {
    vec3 d = normalize(vDir);
    float h = clamp(d.y, -0.15, 1.0);
    // deep night gradient
    vec3 zenith = vec3(0.012, 0.022, 0.058);
    vec3 mid = vec3(0.035, 0.095, 0.155);
    vec3 horizon = vec3(0.22, 0.105, 0.075);
    vec3 col = mix(horizon, mid, smoothstep(-0.04, 0.28, h));
    col = mix(col, zenith, smoothstep(0.22, 0.85, h));

    // warm dusk embers near horizon (west)
    float west = pow(max(dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(-0.7, 0.0, -0.4))), 0.0), 2.0);
    col += vec3(0.34, 0.12, 0.045) * west * smoothstep(0.32, -0.02, h) * 0.8;

    // stars
    vec3 sp = d * 240.0;
    vec3 cell = floor(sp);
    float rnd = hash3(cell);
    float star = step(0.9945, rnd) * smoothstep(0.85, 0.45, length(fract(sp) - 0.5));
    float tw = 0.55 + 0.45 * sin(uTime * (1.0 + rnd * 4.0) + rnd * 40.0);
    col += vec3(0.75, 0.85, 1.0) * star * tw * smoothstep(0.08, 0.35, h) * 1.4;

    // moon
    vec3 md = normalize(uMoonDir);
    float ang = acos(clamp(dot(d, md), -1.0, 1.0));
    float disc = smoothstep(0.074, 0.068, ang);
    if (disc > 0.001) {
      // moon surface
      vec3 mUp = vec3(0.0, 1.0, 0.0);
      vec3 mRight = normalize(cross(md, mUp));
      vec3 mUp2 = cross(mRight, md);
      vec2 muv = vec2(dot(d, mRight), dot(d, mUp2)) / 0.072;
      float maria = fbm(muv * 2.1 + 4.0);
      float craters = fbm(muv * 5.0 + 11.0);
      vec3 moonCol = mix(vec3(0.86, 0.74, 0.58), vec3(1.0, 0.93, 0.80), maria);
      moonCol = mix(moonCol, vec3(0.95, 0.62, 0.42), smoothstep(0.62, 1.0, length(muv)) * 0.55);
      moonCol *= 0.82 + craters * 0.35;
      moonCol *= 1.02;
      col = mix(col, moonCol, disc);
    }

    // halo + atmospheric glow
    float halo = exp(-ang * 6.5) * 0.26;
    float halo2 = exp(-ang * 1.9) * 0.10;
    col += vec3(1.0, 0.62, 0.36) * halo + vec3(0.65, 0.38, 0.26) * halo2;

    // drifting clouds lit from below (skipped on the leanest shader tier)
    if (uComplexity > 0.4) {
      float cl = fbm(vec2(atan(d.x, d.z) * 2.4 + uTime * 0.008, d.y * 6.5 - uTime * 0.004));
      cl = smoothstep(0.52, 0.86, cl) * smoothstep(0.68, 0.08, h) * 0.68;
      vec3 cloudCol = mix(vec3(0.035, 0.045, 0.075), vec3(0.48, 0.20, 0.11), smoothstep(0.35, 0.02, h) + halo * 1.3);
      col = mix(col, cloudCol, cl);
    }

    // horizon haze
    col = mix(col, vec3(0.30, 0.14, 0.09), smoothstep(0.10, -0.08, h) * 0.55);
    // below the horizon: deep night shadow (no warm glow leaking through gaps in the tree line)
    col = mix(col, vec3(0.006, 0.012, 0.026), smoothstep(-0.004, -0.05, d.y));
    gl_FragColor = vec4(col, 1.0);
  }
`;

export function createSky(scene) {
  const geo = new THREE.SphereGeometry(280, 48, 24);
  const moonDir = new THREE.Vector3(0.16, 0.2, -0.97).normalize();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTime: { value: 0 }, uMoonDir: { value: moonDir }, uComplexity: { value: 0.7 } },
    vertexShader: skyVert, fragmentShader: skyFrag,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  mesh.userData.dynamic = true;
  scene.add(mesh);
  return { mesh, mat, moonDir };
}
