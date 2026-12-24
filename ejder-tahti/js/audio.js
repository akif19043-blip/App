/**
 * Sound, synthesised on the spot: no audio files to download.
 *
 * Effects are a few oscillators and filtered noise. The music is a plucked
 * lute (Karplus-Strong) wandering through D dorian, so it never loops.
 */

const SCALE = [146.83, 164.81, 174.61, 196, 220, 246.94, 261.63, 293.66, 329.63, 349.23, 392, 440];
const BASS = [73.42, 98, 87.31, 110];

export class Audio {
  constructor() {
    this.sfx = true;
    this.music = true;
    this.ctx = null;
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend(); else this.ctx.resume();
    });
  }

  /** Browsers only allow sound after a touch, so this is called from one. */
  wake() {
    if (this.ctx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    try {
      this.ctx = new Ctx();
      this.ctx.resume?.().catch?.(() => {});
    } catch (err) { this.ctx = null; return; }
    this.out = this.ctx.createDynamicsCompressor();
    this.out.connect(this.ctx.destination);
    this.lute = this.ctx.createGain();
    this.lute.gain.value = 0.16;
    this.lute.connect(this.out);
    this.hiss = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
    const data = this.hiss.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    this.strings = new Map();
    this.next = this.ctx.currentTime + 0.5;
    this.bar = 0;
    this.note = 5;
    setInterval(() => this.compose(), 400);
  }

  string(freq) {
    if (this.strings.has(freq)) return this.strings.get(freq);
    const rate = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, Math.floor(rate * 1.8), rate);
    const out = buffer.getChannelData(0);
    const period = Math.round(rate / freq);
    const loop = Float32Array.from({ length: period }, () => Math.random() * 2 - 1);
    for (let i = 0; i < out.length; i += 1) {
      const k = i % period;
      out[i] = loop[k];
      loop[k] = 0.4975 * (loop[k] + loop[(k + 1) % period]);
    }
    this.strings.set(freq, buffer);
    return buffer;
  }

  pluck(freq, when, gain) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.string(freq);
    const amp = this.ctx.createGain();
    amp.gain.value = gain;
    src.connect(amp).connect(this.lute);
    src.start(when);
  }

  compose() {
    if (!this.music || this.ctx.state !== 'running') { this.next = this.ctx.currentTime + 0.3; return; }
    if (this.next < this.ctx.currentTime) this.next = this.ctx.currentTime + 0.1;
    while (this.next < this.ctx.currentTime + 1) {
      const step = this.bar % 8;
      if (step === 0) this.pluck(BASS[Math.floor(this.bar / 8) % 4], this.next, 0.9);
      if (step === 0 || Math.random() < 0.62) {
        const leap = [-2, -1, -1, 1, 1, 2, 0][Math.floor(Math.random() * 7)];
        this.note = Math.min(SCALE.length - 1, Math.max(0, this.note + leap));
        this.pluck(SCALE[this.note], this.next, 0.5 + Math.random() * 0.25);
      }
      this.bar += 1;
      this.next += 0.31;
    }
  }

  tone(freq, { to = freq, type = 'triangle', at = 0, length = 0.15, gain = 0.2 } = {}) {
    const t = this.ctx.currentTime + at;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + length);
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(amp).connect(this.out);
    osc.start(t);
    osc.stop(t + length + 0.03);
  }

  noise(freq, { to = freq, at = 0, length = 0.2, gain = 0.25, q = 1, type = 'bandpass' } = {}) {
    const t = this.ctx.currentTime + at;
    const src = this.ctx.createBufferSource();
    src.buffer = this.hiss;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freq, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + length);
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + length);
    src.connect(filter).connect(amp).connect(this.out);
    src.start(t, Math.random() * 0.5);
    src.stop(t + length + 0.03);
  }

  play(name) {
    if (!this.sfx || !this.ctx || this.ctx.state !== 'running') return;
    const chord = (notes, gap, opts) => notes.forEach((n, i) => this.tone(n, { at: i * gap, ...opts }));
    switch (name) {
      case 'tap': this.tone(520, { to: 640, length: 0.06, gain: 0.08 }); break;
      case 'step': this.noise(300, { to: 160, length: 0.08, gain: 0.22 }); break;
      case 'wing': this.noise(500, { to: 180, length: 0.17, gain: 0.2, q: 0.7 }); break;
      case 'bow': this.noise(2600, { to: 900, length: 0.2, gain: 0.16, q: 3 }); this.tone(320, { to: 120, length: 0.09, gain: 0.12 }); break;
      case 'magic': chord([660, 880, 1320], 0.05, { to: 1500, length: 0.28, type: 'sine', gain: 0.09 }); break;
      case 'fire': this.noise(900, { to: 240, length: 0.7, gain: 0.4, q: 0.5 }); this.tone(110, { to: 60, type: 'sawtooth', length: 0.5, gain: 0.16 }); break;
      case 'hit': this.noise(3200, { to: 1200, length: 0.09, gain: 0.24, q: 2 }); this.tone(210, { to: 80, type: 'square', length: 0.11, gain: 0.1 }); break;
      case 'siege': this.noise(420, { to: 90, length: 0.32, gain: 0.45, q: 0.7 }); this.tone(90, { to: 45, length: 0.28, gain: 0.3 }); break;
      case 'fall': this.tone(240, { to: 60, type: 'sawtooth', length: 0.35, gain: 0.1 }); break;
      case 'train': chord([392, 523], 0.08, { type: 'square', length: 0.13, gain: 0.05 }); break;
      case 'coin': chord([988, 1319], 0.06, { type: 'square', length: 0.12, gain: 0.05 }); break;
      case 'treasure': chord([587, 740, 880, 1175], 0.07, { length: 0.22, gain: 0.13 }); break;
      case 'level': chord([523, 659, 784], 0.07, { length: 0.2, gain: 0.13 }); break;
      case 'upgrade': chord([294, 440, 587], 0.09, { length: 0.3, gain: 0.15 }); this.noise(400, { to: 120, length: 0.2, gain: 0.2 }); break;
      case 'capture': chord([294, 370, 440, 587], 0.1, { type: 'sawtooth', length: 0.32, gain: 0.08 }); break;
      case 'loss': chord([349, 294, 220], 0.13, { type: 'sawtooth', length: 0.34, gain: 0.08 }); break;
      case 'turn': chord([220, 330], 0.13, { type: 'sawtooth', length: 0.42, gain: 0.08 }); break;
      case 'victory': chord([294, 370, 440, 587, 740, 880], 0.13, { type: 'sawtooth', length: 0.6, gain: 0.08 }); break;
      case 'defeat': chord([294, 277, 233, 147], 0.24, { type: 'sawtooth', length: 0.6, gain: 0.08 }); break;
      default:
    }
  }
}
