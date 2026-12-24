import * as THREE from 'three';

class ParticleSystem {
  constructor(scene, { capacity = 900, map, blending, depthTest = true }) {
    this.cap = capacity;
    this.items = [];
    this.pos = new Float32Array(capacity * 3);
    this.col = new Float32Array(capacity * 3);
    this.siz = new Float32Array(capacity);
    this.alp = new Float32Array(capacity);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.siz, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alp, 1).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: map }, uScale: { value: 1600 } },
      vertexShader: /* glsl */`
        attribute vec3 aColor; attribute float aSize; attribute float aAlpha;
        varying vec3 vColor; varying float vAlpha; uniform float uScale;
        void main(){
          vColor = aColor; vAlpha = aAlpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = min(aSize * uScale / max(0.2, -mv.z), 220.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D uMap; varying vec3 vColor; varying float vAlpha;
        void main(){
          vec4 t = texture2D(uMap, gl_PointCoord);
          if (t.a * vAlpha < 0.004) discard;
          gl_FragColor = vec4(vColor, 1.0) * t * vAlpha;
        }`,
      transparent: true, depthWrite: false, depthTest, blending,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
  }

  spawn(p) {
    if (this.items.length >= this.cap) return;
    this.items.push(p);
  }

  update(dt) {
    const items = this.items;
    for (let i = items.length - 1; i >= 0; i--) {
      const p = items[i];
      p.life -= dt;
      if (p.life <= 0) { items[i] = items[items.length - 1]; items.pop(); continue; }
      p.vy -= (p.gravity || 0) * dt;
      const dr = Math.max(0, 1 - (p.drag || 0) * dt);
      p.vx *= dr; p.vy *= dr; p.vz *= dr;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.03) { p.y = 0.03; p.vy = Math.abs(p.vy) * 0.3; }
    }
    const n = items.length;
    for (let i = 0; i < n; i++) {
      const p = items[i];
      const k = p.life / p.maxLife;
      const fadeIn = p.fadeIn ? Math.min(1, (1 - k) / p.fadeIn) : 1;
      const a = p.alpha * k * fadeIn * (p.flicker ? 0.65 + 0.35 * Math.sin(p.life * 22 + p.seed) : 1);
      this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
      this.col[i * 3] = p.r; this.col[i * 3 + 1] = p.g; this.col[i * 3 + 2] = p.b;
      this.siz[i] = p.size + (p.sizeEnd - p.size) * (1 - k);
      this.alp[i] = a;
    }
    this.geo.setDrawRange(0, n);
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aColor.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;
  }
}

const _c = new THREE.Color();

export class Vfx {
  constructor(scene, textures) {
    this.scene = scene;
    this.glow = new ParticleSystem(scene, { capacity: 1100, map: textures.dot, blending: THREE.AdditiveBlending, depthTest: true });
    this.dust = new ParticleSystem(scene, { capacity: 420, map: textures.dot, blending: THREE.NormalBlending, depthTest: true });
    this.rings = [];
    this.ringIdx = 0;
    const rg = new THREE.RingGeometry(0.78, 1.0, 56);
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0xffaa55, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      m.renderOrder = 4;
      scene.add(m);
      this.rings.push({ mesh: m, life: 0, maxLife: 1, maxR: 1 });
    }
    this.ambientAcc = 0;
    this.ringGeo = rg;
    this.density = 1;
  }

  setScale(px) {
    this.glow.mat.uniforms.uScale.value = px;
    this.dust.mat.uniforms.uScale.value = px;
  }

  // Particle density controlled by the adaptive quality system.
  setDensity(d) {
    this.density = Math.max(0.1, Math.min(1.25, Number(d) || 1));
  }

  _count(n) {
    return Math.max(1, Math.round(n * this.density));
  }

  color(hex) { _c.set(hex); return _c; }

  sparks(pos, opts = {}) {
    const colors = opts.colors || [0xffc06a, 0xff7a2a, 0xffe6a8];
    const count = this._count(opts.count || 14);
    const speed = opts.speed || 6;
    for (let i = 0; i < count; i++) {
      const c = this.color(colors[(Math.random() * colors.length) | 0]);
      const a = Math.random() * Math.PI * 2;
      const el = (opts.flat ? 0.0 : (Math.random() - 0.2) * 1.4);
      const sp = speed * (0.35 + Math.random() * 0.8);
      const life = (opts.life || 0.48) * (0.55 + Math.random() * 0.7);
      this.glow.spawn({
        x: pos.x + (Math.random() - 0.5) * 0.25, y: pos.y + (opts.flat ? 0.08 : (Math.random() - 0.5) * 0.3), z: pos.z + (Math.random() - 0.5) * 0.25,
        vx: Math.cos(a) * sp * (opts.spread ?? 1), vy: Math.sin(el) * sp + (opts.up ?? 1.8), vz: Math.sin(a) * sp * (opts.spread ?? 1),
        life, maxLife: life, size: (opts.size || 0.13) * (0.6 + Math.random() * 0.9), sizeEnd: opts.sizeEnd ?? 0.01,
        r: c.r * (opts.bright || 2.2), g: c.g * (opts.bright || 2.2), b: c.b * (opts.bright || 2.2),
        alpha: opts.alpha ?? 1, gravity: opts.gravity ?? 6.5, drag: opts.drag ?? 1.6, flicker: true, seed: Math.random() * 9,
      });
    }
  }

  dustBurst(pos, opts = {}) {
    const count = this._count(opts.count || 12), radius = opts.radius || 0.3, color = opts.color || 0x9a8d7d;
    const c = this.color(color);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.6;
      const r = radius * (0.3 + Math.random() * 0.7);
      const life = (opts.life || 0.8) * (0.6 + Math.random() * 0.6);
      this.dust.spawn({
        x: pos.x + Math.cos(a) * r * 0.4, y: (opts.y ?? 0.1) + Math.random() * 0.15, z: pos.z + Math.sin(a) * r * 0.4,
        vx: Math.cos(a) * radius * 1.6 * (0.4 + Math.random()), vy: 0.5 + Math.random() * 1.1 + (opts.up || 0), vz: Math.sin(a) * radius * 1.6 * (0.4 + Math.random()),
        life, maxLife: life, size: (opts.size || 0.45) * (0.6 + Math.random() * 0.8), sizeEnd: (opts.size || 0.45) * 2.4,
        r: c.r * 0.75, g: c.g * 0.72, b: c.b * 0.7, alpha: opts.alpha ?? 0.3, gravity: -0.1, drag: 2.4, fadeIn: 0.1,
      });
    }
  }

  smokePuff(pos, color = 0x6f7a85, upward = 1) {
    const c = this.color(color);
    const life = 0.9 + Math.random() * 0.8;
    this.dust.spawn({
      x: pos.x + (Math.random() - 0.5) * 0.3, y: pos.y, z: pos.z + (Math.random() - 0.5) * 0.3,
      vx: (Math.random() - 0.5) * 0.5, vy: upward * (0.7 + Math.random() * 0.7), vz: (Math.random() - 0.5) * 0.5,
      life, maxLife: life, size: 0.35 + Math.random() * 0.3, sizeEnd: 1.1 + Math.random() * 0.7,
      r: c.r, g: c.g, b: c.b, alpha: 0.2, gravity: -0.2, drag: 0.8, fadeIn: 0.15,
    });
  }

  ember(pos, vel = {}) {
    const colors = [0xff7a2a, 0xffc060, 0xff4a1e];
    const c = this.color(colors[(Math.random() * colors.length) | 0]);
    const life = 0.45 + Math.random() * 0.6;
    this.glow.spawn({
      x: pos.x + (Math.random() - 0.5) * 0.15, y: pos.y, z: pos.z + (Math.random() - 0.5) * 0.15,
      vx: (vel.x || 0) + (Math.random() - 0.5) * 1.2, vy: (vel.y || 0) + 0.6 + Math.random() * 1.4, vz: (vel.z || 0) + (Math.random() - 0.5) * 1.2,
      life, maxLife: life, size: 0.07 + Math.random() * 0.1, sizeEnd: 0.01,
      r: c.r * 2.2, g: c.g * 2.2, b: c.b * 2.2, alpha: 0.95, gravity: -0.8, drag: 0.9, flicker: true, seed: Math.random() * 9,
    });
  }

  firePuff(pos) {
    const c = this.color(Math.random() > 0.4 ? 0xff7a2a : 0xffc060);
    const life = 0.3 + Math.random() * 0.25;
    this.glow.spawn({
      x: pos.x + (Math.random() - 0.5) * 0.2, y: pos.y, z: pos.z + (Math.random() - 0.5) * 0.2,
      vx: (Math.random() - 0.5) * 0.5, vy: 1.2 + Math.random() * 1.2, vz: (Math.random() - 0.5) * 0.5,
      life, maxLife: life, size: 0.3 + Math.random() * 0.3, sizeEnd: 0.05,
      r: c.r * 2.0, g: c.g * 2.0, b: c.b * 2.0, alpha: 0.85, gravity: -1.2, drag: 1.0, flicker: true, seed: Math.random() * 9,
    });
  }

  ring(pos, color = 0xffaa55, maxR = 3, dur = 0.4, y = 0.08, opacity = 0.9) {
    const r = this.rings[this.ringIdx];
    this.ringIdx = (this.ringIdx + 1) % this.rings.length;
    r.mesh.position.set(pos.x, y, pos.z);
    r.mesh.material.color.set(color);
    r.mesh.material.opacity = opacity;
    r.mesh.visible = true;
    r.mesh.scale.setScalar(maxR * 0.15);
    r.life = dur; r.maxLife = dur; r.maxR = maxR; r.opacity = opacity;
  }

  update(dt, elapsed) {
    // ambient embers & fireflies drifting across the plaza
    const ambStep = 0.09 / Math.max(0.25, this.density);
    this.ambientAcc += dt;
    while (this.ambientAcc > ambStep) {
      this.ambientAcc -= ambStep;
      const a = Math.random() * Math.PI * 2, rr = 4 + Math.random() * 22;
      const teal = Math.random() < 0.28;
      const c = this.color(teal ? 0x56e0d0 : 0xff8a3a);
      const life = 4 + Math.random() * 5;
      this.glow.spawn({
        x: Math.cos(a) * rr, y: 0.4 + Math.random() * 4.5, z: Math.sin(a) * rr,
        vx: (Math.random() - 0.5) * 0.5, vy: 0.15 + Math.random() * 0.4, vz: -0.15 - Math.random() * 0.35,
        life, maxLife: life, size: teal ? 0.055 : 0.07, sizeEnd: teal ? 0.04 : 0.02,
        r: c.r * (teal ? 1.5 : 2.0), g: c.g * (teal ? 1.5 : 2.0), b: c.b * (teal ? 1.5 : 2.0),
        alpha: teal ? 0.8 : 0.75, gravity: -0.08, drag: 0.1, fadeIn: 0.2, flicker: true, seed: Math.random() * 9,
      });
    }
    this.glow.update(dt);
    this.dust.update(dt);
    for (const r of this.rings) {
      if (r.life > 0) {
        r.life -= dt;
        const k = Math.max(0, r.life / r.maxLife);
        const e = 1 - k;
        r.mesh.scale.setScalar(0.15 + (1 - Math.pow(1 - e, 2.4)) * 0.85 * r.maxR);
        r.mesh.material.opacity = r.opacity * k * k;
        if (r.life <= 0) r.mesh.visible = false;
      }
    }
  }
}

// Ribbon trail that follows a weapon between base and tip.
export class WeaponTrail {
  constructor(scene, color = 0xffb56a) {
    this.N = 16;
    const g = new THREE.BufferGeometry();
    this.positions = new Float32Array(this.N * 2 * 3);
    this.alphas = new Float32Array(this.N * 2);
    g.setAttribute('position', new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1).setUsage(THREE.DynamicDrawUsage));
    const idx = [];
    for (let i = 0; i < this.N - 1; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, b, c, b, d, c);
    }
    g.setIndex(idx);
    g.setDrawRange(0, idx.length);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: 0 } },
      vertexShader: /* glsl */`
        attribute float aAlpha; varying float vAlpha;
        void main(){ vAlpha = aAlpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */`
        uniform vec3 uColor; uniform float uOpacity; varying float vAlpha;
        void main(){ gl_FragColor = vec4(uColor * (1.2 + vAlpha * 1.6), vAlpha * uOpacity); }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    scene.add(this.mesh);
    this.active = false;
    this.opacity = 0;
    this.geo = g;
  }

  setColor(hex) { this.mat.uniforms.uColor.value.set(hex); }

  reset(tip, base) {
    for (let i = 0; i < this.N; i++) {
      this.positions[i * 6] = tip.x; this.positions[i * 6 + 1] = tip.y; this.positions[i * 6 + 2] = tip.z;
      this.positions[i * 6 + 3] = base.x; this.positions[i * 6 + 4] = base.y; this.positions[i * 6 + 5] = base.z;
    }
    this.alphas.fill(0);
  }

  update(dt, tip, base, active, strength = 1) {
    if (active) {
      if (!this.active) this.reset(tip, base);
      // shift
      for (let i = this.N - 1; i > 0; i--) {
        this.positions[i * 6] = this.positions[(i - 1) * 6];
        this.positions[i * 6 + 1] = this.positions[(i - 1) * 6 + 1];
        this.positions[i * 6 + 2] = this.positions[(i - 1) * 6 + 2];
        this.positions[i * 6 + 3] = this.positions[(i - 1) * 6 + 3];
        this.positions[i * 6 + 4] = this.positions[(i - 1) * 6 + 4];
        this.positions[i * 6 + 5] = this.positions[(i - 1) * 6 + 5];
      }
      this.positions[0] = tip.x; this.positions[1] = tip.y; this.positions[2] = tip.z;
      this.positions[3] = base.x; this.positions[4] = base.y; this.positions[5] = base.z;
      for (let i = 0; i < this.N; i++) {
        const k = Math.pow(1 - i / (this.N - 1), 1.7);
        this.alphas[i * 2] = k; this.alphas[i * 2 + 1] = k * 0.25;
      }
      this.opacity = Math.min(1, this.opacity + dt * 18) * strength;
      this.active = true;
    } else {
      this.active = false;
      this.opacity = Math.max(0, this.opacity - dt * 7);
    }
    this.mat.uniforms.uOpacity.value = this.opacity;
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;
  }
}
