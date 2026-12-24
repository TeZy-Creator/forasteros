// Audio engine built on Tone.js (MIT): dark-folk score, procedural reverb space and
// layered combat SFX. Tone is loaded on demand the first time init() runs from a user
// gesture, so page load stays light and nothing touches AudioContext before interaction.
//
// Public API (kept stable for game.js / fighter.js / ui.js):
//   init(), setMuted(m), setIntensity(n), click, swing(heavy), hit(power), heavyHit, ring,
//   hurt, dash, windup(pitch), pickup, upgrade, roundStart, victory, gameOver, bossRoar,
//   throwBottle, glass, death, shockwave, charge

let toneModule = null;
function loadTone() {
  if (!toneModule) toneModule = import('tone');
  return toneModule;
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class AudioEngine {
  constructor() {
    this.T = null;
    this.ctx = null;
    this.muted = false;
    this.intensity = 0;
    this.started = false;
    this.step = 0;
    this._initPromise = null;
    this._pending = [];
    this._timers = new Set();
  }

  // ---------- lifecycle ----------
  init() {
    if (typeof window === 'undefined') return;
    if (!(window.AudioContext || window.webkitAudioContext)) return;
    if (this._initPromise) { this._resume(); return; }
    this._initPromise = loadTone()
      .then((T) => {
        this.T = T;
        const begin = () => {
          if (this.started || T.getContext().state !== 'running') return;
          this._build(T);
          this.ctx = T.getContext();
          this.started = true;
          this._startTransport();
          const queued = this._pending.splice(0, this._pending.length);
          for (const [name, args] of queued) {
            if (typeof this[name] === 'function') { try { this[name](...args); } catch { /* noop */ } }
          }
        };
        const resumeAndBegin = () => {
          try {
            const p = T.start();
            return Promise.resolve(p).then(begin).catch(() => {});
          } catch { return Promise.resolve(); }
        };
        if (T.getContext().state === 'running') { begin(); return; }
        return resumeAndBegin().then(() => {
          if (this.started) return;
          // Autoplay blocked at call time: finish the graph on the next real gesture.
          const retry = () => {
            resumeAndBegin().then(() => {
              if (!this.started) return;
              window.removeEventListener('pointerdown', retry, true);
              window.removeEventListener('keydown', retry, true);
            });
          };
          window.addEventListener('pointerdown', retry, true);
          window.addEventListener('keydown', retry, true);
        });
      })
      .catch(() => { this._initPromise = null; });
  }

  _resume() {
    if (!this.T) return;
    try {
      if (this.T.getContext().state === 'suspended') {
        const p = this.T.start();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    } catch { /* context unavailable */ }
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.master && this.ctx) {
      this.master.gain.rampTo(this.muted ? 0 : 0.85, 0.06);
    }
  }

  setIntensity(n) { this.intensity = n | 0; }

  _queue(name, args) {
    if (!this._initPromise) return;
    if (this._pending.length < 16) this._pending.push([name, args]);
  }

  _later(nodes, ms) {
    const id = setTimeout(() => {
      this._timers.delete(id);
      for (const n of nodes) { try { n.dispose(); } catch { /* noop */ } }
    }, Math.max(60, ms));
    this._timers.add(id);
  }

  _t() { return this.ctx ? this.T.immediate() : (this.T ? this.T.immediate() : 0); }

  // ---------- Tone graph ----------
  _build(T) {
    // master chain: bus sum -> EQ3 -> Compressor -> Limiter -> speakers
    this.master = new T.Gain(this.muted ? 0 : 0.85);
    this.eq = new T.EQ3({ low: 2.5, mid: -1.5, high: 1.5, lowFrequency: 220, highFrequency: 3200 });
    this.comp = new T.Compressor({ threshold: -15, ratio: 4, attack: 0.006, release: 0.22, knee: 18 });
    this.limiter = new T.Limiter(-1);
    this.master.chain(this.eq, this.comp, this.limiter, T.getDestination());

    // shared convolution reverb used as a parallel send (wet = 1)
    this.reverb = new T.Reverb({ decay: 3.6, preDelay: 0.025, wet: 1 });
    this.reverb.connect(this.master);

    this.musicBus = new T.Gain(0.55);
    this.musicBus.connect(this.master);
    this.musicWet = new T.Gain(0.34);
    this.musicBus.connect(this.musicWet);
    this.musicWet.connect(this.reverb);

    this.sfxBus = new T.Gain(0.9);
    this.sfxBus.connect(this.master);
    this.sfxWet = new T.Gain(0.16);
    this.sfxBus.connect(this.sfxWet);
    this.sfxWet.connect(this.reverb);

    this._buildInstruments(T);
    this._buildAmbient(T);
  }

  _buildInstruments(T) {
    // bass: dark synth pulse
    this.bass = new T.MonoSynth({
      oscillator: { type: 'fattriangle', count: 2, spread: 14 },
      envelope: { attack: 0.008, decay: 0.34, sustain: 0.22, release: 0.4 },
      filter: { type: 'lowpass', Q: 2, rolloff: -24 },
      filterEnvelope: { attack: 0.005, decay: 0.26, sustain: 0.18, release: 0.4, baseFrequency: 130, octaves: 2.3 },
    });
    this.bass.volume.value = -7;
    this.bass.connect(this.musicBus);

    // folk arpeggio: Karplus-Strong plucks
    this.arp = new T.PluckSynth({ attackNoise: 1.1, dampening: 4200, resonance: 0.9 });
    this.arp.volume.value = -7;
    this.arp.connect(this.musicBus);

    // tension lead for boss rounds
    this.leadFilter = new T.Filter({ type: 'lowpass', frequency: 1500, Q: 1.2 });
    this.lead = new T.Synth({
      oscillator: { type: 'sawtooth' },
      envelope: { attack: 0.01, decay: 0.2, sustain: 0.0, release: 0.28 },
    });
    this.lead.volume.value = -19;
    this.lead.chain(this.leadFilter, this.musicBus);

    // church bells: FM poly synth
    this.bells = new T.PolySynth(T.FMSynth, {
      harmonicity: 2.8,
      modulationIndex: 5.5,
      oscillator: { type: 'sine' },
      envelope: { attack: 0.004, decay: 2.4, sustain: 0.0, release: 2.8 },
      modulation: { type: 'sine' },
      modulationEnvelope: { attack: 0.003, decay: 1.2, sustain: 0.0, release: 1.6 },
    });
    this.bells.maxPolyphony = 12;
    this.bells.volume.value = -10;
    this.bells.connect(this.musicBus);

    // war drums
    this.warDrum = new T.MembraneSynth({
      pitchDecay: 0.045, octaves: 5, oscillator: { type: 'sine' },
      envelope: { attack: 0.001, decay: 0.34, sustain: 0.01, release: 0.9 },
    });
    this.warDrum.volume.value = -4;
    this.warDrum.connect(this.musicBus);

    this.hiDrum = new T.MembraneSynth({
      pitchDecay: 0.02, octaves: 3, oscillator: { type: 'triangle' },
      envelope: { attack: 0.001, decay: 0.12, sustain: 0.0, release: 0.25 },
    });
    this.hiDrum.volume.value = -11;
    this.hiDrum.connect(this.musicBus);

    // shaker
    this.shakerFilter = new T.Filter({ type: 'highpass', frequency: 5200 });
    this.shaker = new T.NoiseSynth({
      noise: { type: 'pink' },
      envelope: { attack: 0.001, decay: 0.045, sustain: 0 },
    });
    this.shaker.volume.value = -15;
    this.shaker.chain(this.shakerFilter, this.musicBus);

    // SFX voices
    this.impact = new T.MembraneSynth({
      pitchDecay: 0.06, octaves: 6, oscillator: { type: 'sine' },
      envelope: { attack: 0.001, decay: 0.32, sustain: 0.0, release: 0.4 },
    });
    this.impact.volume.value = -2;
    this.impact.connect(this.sfxBus);
  }

  _buildAmbient(T) {
    // wind: pink noise through a slowly wandering band-pass
    this.wind = new T.Noise({ type: 'pink' });
    this.windFilter = new T.Filter({ type: 'bandpass', frequency: 360, Q: 0.7 });
    this.windGain = new T.Gain(0.05);
    this.wind.chain(this.windFilter, this.windGain, this.musicBus);
    this.windLfo = new T.LFO({ frequency: 0.07, min: 220, max: 520 });
    this.windLfo.connect(this.windFilter.frequency);
    this.windLfo.start();
    this.windGainLfo = new T.LFO({ frequency: 0.11, min: 0.028, max: 0.07 });
    this.windGainLfo.connect(this.windGain.gain);
    this.windGainLfo.start();
    this.wind.start();

    // drone pad: low D pedal with slow filter breathing
    this.padFilter = new T.Filter({ type: 'lowpass', frequency: 240, Q: 1.4 });
    this.padGain = new T.Gain(0.045);
    this.padOscs = [];
    const voices = [
      [36.71, 'sine', 0.75, -4], [73.42, 'sawtooth', 0.42, 3], [73.42, 'sawtooth', 0.3, -7],
      [110.0, 'triangle', 0.32, 8], [146.83, 'triangle', 0.24, -9], [174.61, 'sine', 0.1, 5],
    ];
    for (const [f, type, vol, det] of voices) {
      const osc = new T.Oscillator({ frequency: f, type, detune: det, volume: T.gainToDb(vol) });
      osc.connect(this.padFilter);
      osc.start();
      this.padOscs.push(osc);
    }
    this.padFilter.chain(this.padGain, this.musicBus);
    this.padLfo = new T.LFO({ frequency: 0.05, min: 0.03, max: 0.062 });
    this.padLfo.connect(this.padGain.gain);
    this.padLfo.start();
    this.padCutLfo = new T.LFO({ frequency: 0.032, min: 185, max: 330 });
    this.padCutLfo.connect(this.padFilter.frequency);
    this.padCutLfo.start();
  }

  _startTransport() {
    const T = this.T;
    const tr = T.getTransport();
    tr.bpm.value = 86;
    tr.timeSignature = 4;
    tr.swing = 0.06;
    tr.swingSubdivision = '16n';
    this.step = 0;
    tr.scheduleRepeat((time) => {
      try { this._step(this.step % 32, time); } catch { /* keep the loop alive */ }
      this.step++;
    }, '16n');
    tr.start('+0.1');
  }

  // ---------- score (one 16th-note step) ----------
  _step(s, t) {
    const I = this.intensity;
    const boss = I >= 2;

    // sparse bass motif in D dorian
    const bass = { 0: 73.42, 3: 73.42, 6: 87.31, 8: 65.41, 11: 65.41, 14: 82.41, 16: 73.42, 19: 73.42, 22: 110.0, 24: 98.0, 27: 98.0, 30: 61.74 };
    if (I >= 1 && bass[s] !== undefined) this.bass.triggerAttackRelease(bass[s], '8n', t, boss ? 0.95 : 0.8);

    if (I >= 1) {
      // war drums
      if ([0, 6, 8, 11, 16, 22, 24, 27].includes(s) || (boss && [14, 30].includes(s))) {
        this.warDrum.triggerAttackRelease(s % 8 === 0 ? 60 : 78, '8n', t, s % 8 === 0 ? 0.92 : 0.62);
      }
      if ([3, 10, 18, 26].includes(s)) this.hiDrum.triggerAttackRelease(118, '16n', t, 0.6);
      if (boss && [2, 7, 15, 19, 23, 31].includes(s)) this.hiDrum.triggerAttackRelease(152, '32n', t, 0.45);
      if (s % 2 === 0 || boss) this.shaker.triggerAttackRelease(boss ? '32n' : '64n', t, s % 4 === 0 ? 0.55 : 0.3);
      // folk pluck arpeggio
      const arp = { 2: 220.0, 5: 261.63, 10: 293.66, 13: 329.63, 18: 261.63, 21: 220.0, 26: 246.94, 29: 196.0 };
      if (arp[s] !== undefined) this.arp.triggerAttack(arp[s], t);
    }

    // bells every two bars (always present, stronger in combat)
    if (s === 0) this.bells.triggerAttackRelease(293.66, 4.5, t, I >= 1 ? 0.5 : 0.36);
    if (s === 8) this.bells.triggerAttackRelease(349.23, 3.2, t, I === 0 ? 0.18 : 0.28);
    if (s === 16 && I === 0) this.bells.triggerAttackRelease(220.0, 4.0, t, 0.16);
    if (s === 24 && I !== 1) this.bells.triggerAttackRelease(440.0, 3.5, t, 0.24);

    // high tension pulse for boss rounds
    if (boss && s % 4 === 0) {
      this.lead.triggerAttackRelease(146.83 * (s % 16 === 0 ? 1 : 1.189), '16n', t, 0.7);
    }
  }

  // ---------- one-shot building blocks (Tone nodes, auto-disposed) ----------
  _tone(type, f0, f1, dur, vol, delay = 0, curve = 'exp') {
    if (!this.started) return;
    const T = this.T;
    const t = this._t() + Math.max(0, delay);
    try {
      const osc = new T.Oscillator({ type, frequency: f0 });
      osc.frequency.setValueAtTime(f0, t);
      if (f1 !== f0) {
        if (curve === 'exp') osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
        else osc.frequency.linearRampToValueAtTime(f1, t + dur);
      }
      const g = new T.Gain(0);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + Math.min(0.015, dur * 0.15));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.chain(g, this.sfxBus);
      osc.start(t);
      osc.stop(t + dur + 0.04);
      this._later([osc, g], (delay + dur) * 1000 + 260);
    } catch { /* ignore a single failed voice */ }
  }

  _noise(dur, { type = 'bandpass', f0 = 1000, f1 = f0, q = 1, vol = 0.25, delay = 0, rate = 1 } = {}) {
    if (!this.started) return;
    const T = this.T;
    const t = this._t() + Math.max(0, delay);
    try {
      const noise = new T.Noise({ type: 'white', playbackRate: clamp(rate, 0.2, 4) });
      const f = new T.Filter({ type, frequency: f0, Q: q });
      f.frequency.setValueAtTime(f0, t);
      if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      const g = new T.Gain(0);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + Math.min(0.02, dur * 0.2));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      noise.chain(f, g, this.sfxBus);
      noise.start(t);
      noise.stop(t + dur + 0.04);
      this._later([noise, f, g], (delay + dur) * 1000 + 260);
    } catch { /* ignore a single failed voice */ }
  }

  // SFX bells and chimes are stacked sine partials built from one-shot oscillators, so
  // they never compete for polyphony with the music bells or with each other.
  _bell(freq, vol, dur, delay = 0) {
    if (!this.started) return;
    const v = clamp(vol, 0.05, 1);
    const d = clamp(dur, 0.2, 4.5);
    this._tone('sine', freq, freq, Math.min(d, 3.2), 0.2 * v, delay);
    this._tone('sine', freq * 2.0, freq * 2.0, Math.min(d, 2.3) * 0.72, 0.08 * v, delay);
    this._tone('sine', freq * 2.76, freq * 2.76, Math.min(d, 1.6) * 0.52, 0.05 * v, delay);
    this._tone('triangle', freq * 4.07, freq * 4.07, Math.min(d, 1.0) * 0.34, 0.024 * v, delay);
  }

  _chime(freq, vol, dur, delay = 0) {
    if (!this.started) return;
    const v = clamp(vol, 0.05, 1);
    const d = Math.max(0.08, dur);
    this._tone('sine', freq, freq, d, 0.24 * v, delay);
    this._tone('sine', freq * 2.01, freq * 2.01, d * 0.6, 0.075 * v, delay);
  }

  // ---------- combat SFX ----------
  swing(heavy = 0) {
    if (!this.started) return this._queue('swing', [heavy]);
    this._noise(0.2 + heavy * 0.08, { f0: 1500 - heavy * 300, f1: 260, q: 1.1, vol: 0.2 + heavy * 0.1 });
    this._noise(0.16, { type: 'highpass', f0: 3000, f1: 4200, vol: 0.045 + heavy * 0.02, delay: 0.02 });
    this._tone('sine', 190, 80, 0.16, 0.06);
  }

  hit(power = 1) {
    if (!this.started) return this._queue('hit', [power]);
    const p = clamp(power, 0.4, 1.5);
    const t = this._t();
    try { this.impact.triggerAttackRelease(60 + 20 * (p - 0.9), '16n', t, clamp(0.75 * p, 0.25, 1)); } catch { /* noop */ }
    this._noise(0.11, { type: 'lowpass', f0: 1600, f1: 250, vol: 0.28 * p });
    this._noise(0.045, { type: 'highpass', f0: 2200, f1: 4000, vol: 0.12 * Math.min(1.3, p) });
    this._tone('sine', 160, 42, 0.2, 0.36 * p);
  }

  heavyHit() {
    if (!this.started) return this._queue('heavyHit', []);
    this.hit(1.5);
    this._tone('sine', 70, 28, 0.5, 0.5);
    this._noise(0.3, { type: 'lowpass', f0: 900, f1: 90, vol: 0.28, delay: 0.01 });
    this.ring();
  }

  ring() {
    if (!this.started) return this._queue('ring', []);
    this._tone('sine', 520, 500, 0.8, 0.07);
    this._tone('sine', 784, 760, 0.5, 0.035);
    this._tone('sine', 1046.5, 1040, 0.35, 0.02, 0.012);
  }

  hurt() {
    if (!this.started) return this._queue('hurt', []);
    this._tone('sawtooth', 210, 75, 0.26, 0.2);
    this._tone('sawtooth', 214, 78, 0.24, 0.1, 0.012);
    this._noise(0.16, { f0: 900, f1: 240, vol: 0.2 });
    this._tone('sine', 110, 50, 0.22, 0.22);
  }

  dash() {
    if (!this.started) return this._queue('dash', []);
    this._noise(0.24, { f0: 420, f1: 2600, q: 0.8, vol: 0.22 });
    this._noise(0.14, { type: 'highpass', f0: 2000, f1: 5200, vol: 0.05, delay: 0.02 });
    this._tone('sine', 260, 620, 0.18, 0.06);
  }

  windup(pitch = 1) {
    if (!this.started) return this._queue('windup', [pitch]);
    this._tone('triangle', 130 * pitch, 210 * pitch, 0.22, 0.08);
    this._noise(0.12, { f0: 500 * pitch, f1: 300, vol: 0.05 });
    this._tone('sine', 65 * pitch, 72 * pitch, 0.2, 0.05);
  }

  pickup() {
    if (!this.started) return this._queue('pickup', []);
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this._chime(f, 0.6, 0.3, i * 0.065));
    this._noise(0.22, { type: 'highpass', f0: 4200, f1: 6400, vol: 0.035, delay: 0.03 });
  }

  upgrade() {
    if (!this.started) return this._queue('upgrade', []);
    this._tone('sine', 73.42, 73.42, 2.2, 0.38);
    this._tone('sine', 146.83, 146.83, 1.8, 0.18);
    [293.66, 440, 587.33, 880].forEach((f, i) => this._bell(f, 0.6, 2.6, 0.15 + i * 0.14));
    [587.33, 880, 1174.66].forEach((f, i) => this._chime(f, 0.4, 0.5, 0.2 + i * 0.12));
    this._noise(1.1, { type: 'highpass', f0: 2000, f1: 6000, vol: 0.06 });
  }

  roundStart() {
    if (!this.started) return this._queue('roundStart', []);
    const t = this._t();
    this._tone('sine', 73.42, 73.4, 2.8, 0.4);
    try { this.warDrum.triggerAttackRelease(58, '8n', t, 1); } catch { /* noop */ }
    this._noise(0.5, { type: 'lowpass', f0: 420, f1: 80, vol: 0.26 });
    this._bell(293.66, 0.62, 3.6, 0.02);
    this._bell(146.83, 0.35, 4.0, 0.04);
  }

  victory() {
    if (!this.started) return this._queue('victory', []);
    this.upgrade();
    [392, 493.88, 587.33, 783.99, 987.77].forEach((f, i) => {
      this._bell(f, 0.55, 3.8, 0.5 + i * 0.16);
      this._chime(f * 2, 0.3, 0.5, 0.54 + i * 0.16);
    });
  }

  gameOver() {
    if (!this.started) return this._queue('gameOver', []);
    this._tone('sine', 110, 42, 2.8, 0.4);
    this._tone('sawtooth', 82, 36, 2.2, 0.14);
    this._bell(146.83, 0.55, 3.5);
    this._bell(110.0, 0.45, 3.8, 0.45);
    this._noise(1.6, { type: 'lowpass', f0: 300, f1: 70, vol: 0.2 });
  }

  bossRoar() {
    if (!this.started) return this._queue('bossRoar', []);
    const t = this._t();
    this._tone('sawtooth', 78, 34, 1.25, 0.32);
    this._tone('sawtooth', 83, 37, 1.2, 0.2, 0.018);
    this._tone('square', 104, 44, 1.1, 0.15);
    this._noise(1.1, { type: 'lowpass', f0: 700, f1: 140, vol: 0.32 });
    this._noise(0.8, { f0: 340, f1: 110, q: 2.2, vol: 0.18, delay: 0.05 });
    this._tone('sine', 48, 30, 1.4, 0.45);
    try { this.impact.triggerAttackRelease(46, '8n', t, 0.7); } catch { /* noop */ }
    this._bell(73.42, 0.3, 2.2, 0.1);
  }

  throwBottle() {
    if (!this.started) return this._queue('throwBottle', []);
    this._noise(0.2, { f0: 1800, f1: 600, q: 2, vol: 0.12 });
    this._tone('triangle', 700, 420, 0.18, 0.04);
  }

  glass() {
    if (!this.started) return this._queue('glass', []);
    this._noise(0.18, { type: 'highpass', f0: 2800, f1: 5000, vol: 0.16 });
    this._noise(0.12, { f0: 4500, f1: 6800, q: 1.6, vol: 0.08, delay: 0.02 });
    [2100, 2900].forEach((f, i) => this._tone('triangle', f, f * 0.6, 0.12, 0.05, i * 0.03));
    this._chime(2637, 0.25, 0.14, 0.01);
  }

  death() {
    if (!this.started) return this._queue('death', []);
    this._tone('sawtooth', 260, 60, 0.42, 0.16);
    this._tone('sawtooth', 266, 62, 0.4, 0.08, 0.015);
    this._noise(0.26, { type: 'lowpass', f0: 900, f1: 180, vol: 0.18 });
    this._tone('sine', 120, 40, 0.35, 0.2);
  }

  click() {
    if (!this.started) return this._queue('click', []);
    this._tone('triangle', 660, 420, 0.07, 0.08);
    this._tone('sine', 990, 880, 0.05, 0.03, 0.018);
  }

  shockwave() {
    if (!this.started) return this._queue('shockwave', []);
    this._tone('sine', 90, 26, 0.6, 0.55);
    this._tone('sine', 140, 40, 0.35, 0.22, 0.02);
    this._noise(0.45, { type: 'lowpass', f0: 500, f1: 80, vol: 0.36 });
    this.ring();
  }

  charge() {
    if (!this.started) return this._queue('charge', []);
    this._tone('sawtooth', 70, 150, 0.5, 0.22, 0, 'lin');
    this._tone('sawtooth', 72.5, 154, 0.5, 0.12, 0.02, 'lin');
    this._tone('sine', 60, 90, 0.5, 0.12, 0, 'lin');
    this._noise(0.5, { f0: 200, f1: 900, vol: 0.2 });
  }
}
