import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uDamage: { value: 0 },
    uVictory: { value: 0 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uTime; uniform vec2 uRes; uniform float uDamage; uniform float uVictory;
    varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec2 uv = vUv;
      vec2 dir = uv - 0.5;
      float d = length(dir);
      float ca = 0.0016 * d + uDamage * 0.006;
      vec3 col;
      col.r = texture2D(tDiffuse, uv + dir * ca).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - dir * ca).b;
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      // teal shadows / warm highlights
      col = mix(col, col * vec3(0.90, 1.02, 1.10), (1.0 - smoothstep(0.0, 0.55, l)) * 0.38);
      col = mix(col, col * vec3(1.08, 1.01, 0.90), smoothstep(0.45, 1.0, l) * 0.32);
      col = (col - 0.5) * 1.075 + 0.5;
      col = mix(vec3(l), col, 1.10);
      // subtle split-toned bloom wash
      col += uVictory * vec3(0.05, 0.035, 0.015);
      // vignette
      float vig = smoothstep(1.02, 0.30, d);
      col *= mix(0.52, 1.0, vig);
      // damage rim
      col = mix(col, vec3(0.55, 0.02, 0.01), uDamage * smoothstep(0.45, 0.9, d) * 0.75);
      // film grain
      float n = hash(uv * uRes + fract(uTime) * 91.7);
      col += (n - 0.5) * 0.03;
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export function createRenderer(canvas, quality = 'alta') {
  const high = quality !== 'rendimiento';
  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: false, powerPreference: 'high-performance', stencil: false,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, high ? 1.5 : 1));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = high ? 1.06 : 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x0d1b28, 0.0105);
  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 420);

  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(size.x, size.y, {
    type: THREE.HalfFloatType,
    samples: high ? 4 : 0,
  });
  const composer = new EffectComposer(renderer, rt);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);
  const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), high ? 0.62 : 0.35, 0.72, 0.82);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const grade = new ShaderPass(GradeShader);
  grade.uniforms.uRes.value.set(window.innerWidth, window.innerHeight);
  composer.addPass(grade);

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    camera.aspect = w / h; camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    composer.setSize(w, h);
    bloom.setSize(w, h);
    grade.uniforms.uRes.value.set(w, h);
  }
  window.addEventListener('resize', resize);

  return { renderer, scene, camera, composer, bloom, grade, resize };
}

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
  varying vec3 vDir;

  float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p){
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
  }
  float fbm(vec2 p){
    float v = 0.0, a = 0.5;
    for(int i = 0; i < 5; i++){ v += a * noise(p); p = p * 2.03 + vec2(17.1, 9.2); a *= 0.5; }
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

    // halo + atmospheric glow
    float halo = exp(-ang * 6.5) * 0.26;
    float halo2 = exp(-ang * 1.9) * 0.10;
    col += vec3(1.0, 0.62, 0.36) * halo + vec3(0.65, 0.38, 0.26) * halo2;

    // drifting clouds lit from below
    float cl = fbm(vec2(atan(d.x, d.z) * 2.4 + uTime * 0.008, d.y * 6.5 - uTime * 0.004));
    cl = smoothstep(0.52, 0.86, cl) * smoothstep(0.68, 0.08, h) * 0.68;
    vec3 cloudCol = mix(vec3(0.035, 0.045, 0.075), vec3(0.48, 0.20, 0.11), smoothstep(0.35, 0.02, h) + halo * 1.3);
    col = mix(col, cloudCol, cl);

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
    uniforms: { uTime: { value: 0 }, uMoonDir: { value: moonDir } },
    vertexShader: skyVert, fragmentShader: skyFrag,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  scene.add(mesh);
  return { mesh, mat, moonDir };
}
