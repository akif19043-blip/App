/* Filiz — kulenin etrafına sarılarak büyüyen ağaç. Three.js r160 (UMD).
   Açı düzeni: x = sin(θ)·r, z = cos(θ)·r. Kamera hep filizin karşısında durduğu için
   ekranda sağa gitmek θ'yı artırır. */
{
'use strict';
const T3 = THREE, $ = id => document.getElementById(id);
const TAU = Math.PI * 2, { sin, cos, abs, min, max, random, floor, exp, PI } = Math;
const rnd = (a = 1, b) => b === undefined ? random() * a : a + random() * (b - a);
const pick = a => a[floor(random() * a.length)];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const wrap = a => { a = (a + PI) % TAU; return (a < 0 ? a + TAU : a) - PI; };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ───────── Sabitler ───────── */
const R = 2.6, PR = 3.06;               // kule yarıçapı, filizin izlediği yarıçap
const TURN = 3.4;                       // en yüksek dönüş hızı (rad/sn)
const BLOOM_NEED = 12, BLOOM_TIME = 4.5;

const SPECIES = [
  { id: 'mese', name: 'Meşe', note: 'Dengeli bir başlangıç', cost: 0, bark: '#7a5236', leaf: ['#5fa83a', '#83c44a', '#3f8a36'], blo: '#fff3c4', w: 1 },
  { id: 'kiraz', name: 'Kiraz', note: 'Çiçeği 2 saniye uzun sürer', cost: 60, bark: '#6b3f3a', leaf: ['#ff9ec0', '#ffc2d6', '#f57aa6'], blo: '#ffffff', w: 1.05, bloom: 2 },
  { id: 'akca', name: 'Akçaağaç', note: 'Yarı yarıya fazla ışık kazandırır', cost: 150, bark: '#5e4334', leaf: ['#f0632b', '#ffa12e', '#d43d2a'], blo: '#ffe08a', w: 1.25, gain: 1.5 },
  { id: 'cam', name: 'Çam', note: 'Çarpınca yarı su kaybeder', cost: 250, bark: '#54382b', leaf: ['#1f6f5c', '#2f8f70', '#175346'], blo: '#e9b872', w: .45, tough: .5 },
  { id: 'jaka', name: 'Jakaranda', note: 'Suyu yüzde 20 yavaş tüketir', cost: 400, bark: '#5a4a52', leaf: ['#9a6be0', '#b893f2', '#7a4bc9'], blo: '#efe2ff', w: .85, thrift: .8 },
  { id: 'ay', name: 'Ay ağacı', note: 'Yola çiçek açarak çıkar', cost: 700, bark: '#cfd6e6', leaf: ['#e8f4ff', '#bfe3ff', '#ffffff'], blo: '#ffe9a0', w: .9, head: true },
];
const BIOMES = [
  { y: 0,   name: 'Orman',            top: '#3fa3cf', bot: '#ffeec2', fog: '#d7ecc9', stone: '#ecd9b4', sun: '#fff0c8', hemi: '#dff3ff', star: 0, aur: 0, note: 0 },
  { y: 120, name: 'Bulutların arası', top: '#2f86df', bot: '#e9f7ff', fog: '#cfe8f7', stone: '#f3ece0', sun: '#ffffff', hemi: '#e4f2ff', star: 0, aur: 0, note: 2 },
  { y: 280, name: 'Günbatımı',        top: '#6a3f94', bot: '#ffac72', fog: '#f7a987', stone: '#f0b48e', sun: '#ffc890', hemi: '#ffd9cf', star: .15, aur: 0, note: -3 },
  { y: 460, name: 'Yıldızlı gece',    top: '#0a1138', bot: '#3f539e', fog: '#34458a', stone: '#9ba6dd', sun: '#cfdcff', hemi: '#a9b8ff', star: 1, aur: 0, note: -5 },
  { y: 680, name: 'Kutup ışıkları',   top: '#050716', bot: '#12605f', fog: '#114a52', stone: '#86c9bd', sun: '#d6fff0', hemi: '#9fe8d4', star: 1, aur: 1, note: 0 },
];
const GOALS = [
  ['50 metreye ulaş', 20, r => r.y >= 50],
  ['Bir turda 25 ışık topla', 25, r => r.suns >= 25],
  ['Bir turda 2 kez çiçek aç', 30, r => r.blooms >= 2],
  ['Bulutlara çık (120 m)', 40, r => r.y >= 120],
  ['Hiç çarpmadan 100 metreye ulaş', 50, r => r.clean >= 100],
  ['Bir turda 80 ışık topla', 60, r => r.suns >= 80],
  ['Çiçek açmışken bir turda 5 engel parçala', 60, r => r.smash >= 5],
  ['Günbatımına çık (280 m)', 80, r => r.y >= 280],
  ['Bir turda 8 kez çiçek aç', 90, r => r.blooms >= 8],
  ['Yıldızlara çık (460 m)', 120, r => r.y >= 460],
  ['Bir turda 250 ışık topla', 150, r => r.suns >= 250],
  ['Kutup ışıklarını gör (680 m)', 250, r => r.y >= 680],
];

/* ───────── Kayıt ───────── */
const KEY = 'filiz-1';
const save = { suns: 0, best: 0, sp: 'mese', own: ['mese'], goal: 0, mute: false, runs: 0 };
try { Object.assign(save, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* kayıt yoksa sıfırdan */ }
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* gizli sekme */ } };
let sp = SPECIES.find(s => s.id === save.sp) || SPECIES[0];

/* ───────── Ses ───────── */
const Snd = {
  ctx: null, out: null, next: 0, step: 0, idx: 4,
  wake() {
    if (!this.ctx) {
      const A = window.AudioContext || window.webkitAudioContext;
      if (!A) return;
      this.ctx = new A(); this.out = this.ctx.createGain();
      this.out.gain.value = save.mute ? 0 : .5; this.out.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  },
  mute(m) { if (this.out) this.out.gain.setTargetAtTime(m ? 0 : .5, this.ctx.currentTime, .03); },
  tone(f, len = .4, g = .2, type = 'sine', to = 0, at = 0) {
    if (!this.ctx || save.mute) return;
    const c = this.ctx, t = max(c.currentTime, at || 0), o = c.createOscillator(), v = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + .012); v.gain.exponentialRampToValueAtTime(.0001, t + len);
    o.connect(v); v.connect(this.out); o.start(t); o.stop(t + len + .05);
  },
  noise(len = .3, g = .3, freq = 900) {
    if (!this.ctx || save.mute) return;
    const c = this.ctx, n = floor(c.sampleRate * len), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (random() * 2 - 1) * (1 - i / n) ** 2;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), v = c.createGain();
    s.buffer = b; f.type = 'lowpass'; f.frequency.value = freq; v.gain.value = g;
    s.connect(f); f.connect(v); v.connect(this.out); s.start();
  },
  penta(i) { const p = [0, 2, 4, 7, 9]; return 261.63 * 2 ** ((p[((i % 5) + 5) % 5] + 12 * floor(i / 5)) / 12); },
  // Pentatonik gamda kendi kendine dolaşan sakin müzik
  music(root, lively) {
    if (!this.ctx || save.mute || this.ctx.state !== 'running') return;
    const c = this.ctx, k = 2 ** (root / 12);
    if (this.next < c.currentTime - 1) this.next = c.currentTime + .05;
    while (this.next < c.currentTime + .15) {
      const s = this.step++, beat = lively ? .2 : .3;
      if (s % 16 === 0) for (const n of [[0, 2, 3], [-2, 0, 3], [-1, 1, 4], [-2, 1, 3]][(s / 16) % 4]) this.tone(this.penta(n) * k / 2, beat * 17, .045, 'triangle', 0, this.next);
      if (random() < (lively ? .85 : .5)) {
        this.idx = clamp(this.idx + floor(rnd(-2, 3)), 0, 10);
        this.tone(this.penta(this.idx) * k, .7, .05, 'sine', 0, this.next);
      }
      this.next += beat;
    }
  },
};

/* ───────── Sahne ───────── */
let renderer;
try { renderer = new T3.WebGLRenderer({ canvas: $('c'), antialias: true, powerPreference: 'high-performance' }); }
catch (e) { $('load').textContent = 'Bu tarayıcı 3B grafikleri (WebGL) açamadı. Başka bir tarayıcıyla dener misin?'; throw e; }
renderer.shadowMap.enabled = true; renderer.shadowMap.type = T3.PCFSoftShadowMap;
const scene = new T3.Scene(), camera = new T3.PerspectiveCamera(60, 1, .1, 600);
scene.fog = new T3.Fog('#d7ecc9', 22, 120);
const hemi = new T3.HemisphereLight('#dff3ff', '#8d9a6a', 1.9), sunL = new T3.DirectionalLight('#fff0c8', 2.7);
sunL.castShadow = true; sunL.shadow.mapSize.set(1024, 1024); sunL.shadow.bias = -.0008; sunL.shadow.normalBias = .04;
Object.assign(sunL.shadow.camera, { left: -13, right: 13, top: 16, bottom: -16, near: 1, far: 70 });
scene.add(hemi, sunL, sunL.target);

const U = { tip: { value: 0 }, time: { value: 0 } };
const col = c => new T3.Color(c);
const V = (x, y, z) => new T3.Vector3(x, y, z);
const polar = (th, r, y, o = new T3.Vector3()) => o.set(sin(th) * r, y, cos(th) * r);

// Parçaları tek bir köşe renkli geometride birleştirir: [geometri, renk, konum, dönüş, ölçek]
function model(parts) {
  const P = [], N = [], C = [], m = new T3.Matrix4(), q = new T3.Quaternion();
  for (const [g0, c, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]] of parts) {
    const g = g0.index ? g0.toNonIndexed() : g0.clone(), k = col(c);
    m.compose(V(...p), q.setFromEuler(new T3.Euler(...r)), V(...(typeof s === 'number' ? [s, s, s] : s)));
    g.applyMatrix4(m);
    P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array);
    for (let i = 0; i < g.attributes.position.count; i++) C.push(k.r, k.g, k.b);
  }
  const g = new T3.BufferGeometry();
  g.setAttribute('position', new T3.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new T3.Float32BufferAttribute(N, 3));
  g.setAttribute('color', new T3.Float32BufferAttribute(C, 3));
  return g;
}
const vmat = (o = {}) => new T3.MeshStandardMaterial({ vertexColors: true, roughness: .75, ...o });
const sph = (r, a = 14, b = 10) => new T3.SphereGeometry(r, a, b), cone = (r, h, n = 8) => new T3.ConeGeometry(r, h, n);
const cyl = (a, b, h, n = 10) => new T3.CylinderGeometry(a, b, h, n), ico = (r, d = 1) => new T3.IcosahedronGeometry(r, d);

/* Gökyüzü */
const skyU = { top: { value: col('#3fa3cf') }, bot: { value: col('#ffeec2') } };
const sky = new T3.Mesh(sph(400, 24, 16), new T3.ShaderMaterial({
  uniforms: skyU, side: T3.BackSide, depthWrite: false, fog: false,
  vertexShader: 'varying float h;void main(){h=normalize(position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'uniform vec3 top,bot;varying float h;void main(){gl_FragColor=vec4(mix(bot,top,smoothstep(-.12,.62,h)),1.);\n#include <colorspace_fragment>\n}',
}));
sky.renderOrder = -5; scene.add(sky);

const dot = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, '#fff'); g.addColorStop(.25, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new T3.CanvasTexture(c);
})();
const stars = (() => {
  const p = [], v = V(); for (let i = 0; i < 900; i++) { v.randomDirection().multiplyScalar(330); p.push(v.x, v.y * .9 + 40, v.z); }
  const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(p, 3));
  return new T3.Points(g, new T3.PointsMaterial({ map: dot, size: 5, transparent: true, opacity: 0, depthWrite: false, fog: false }));
})();
const aurU = { time: U.time, a: { value: 0 } };
const aurora = new T3.Mesh(new T3.CylinderGeometry(260, 260, 190, 60, 1, true), new T3.ShaderMaterial({
  uniforms: aurU, side: T3.BackSide, transparent: true, depthWrite: false, blending: T3.AdditiveBlending,
  vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform float time,a;varying vec2 u;void main(){float x=u.x*6.2832;
    float w=sin(x*3.+time*.12)*.12+sin(x*7.-time*.09)*.06+.3;float d=u.y-w;
    float c=smoothstep(0.,.05,d)*exp(-max(d,0.)*5.)*(.55+.45*sin(x*40.+sin(x*9.+time*.3)*3.));
    vec3 k=mix(vec3(.15,1.,.55),vec3(.55,.25,1.),clamp(d*2.2,0.,1.));gl_FragColor=vec4(k*c*a*.75,1.);}`,
}));
scene.add(stars, aurora);
const orb = new T3.Sprite(new T3.SpriteMaterial({ map: dot, color: '#fff6d8', transparent: true, depthWrite: false, fog: false })); orb.scale.setScalar(130); scene.add(orb);

/* Kule */
const stone = (() => {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const x = c.getContext('2d'); x.fillStyle = '#a89c88'; x.fillRect(0, 0, 1024, 512);
  const H = 64;
  for (let r = 0; r < 8; r++) for (let i = -1; i < 9; i++) {
    const w = 128, px = i * w + (r % 2) * 64, l = 78 + ((r * 37 + ((i + 8) % 8) * 53) % 17);
    x.fillStyle = `hsl(${34 + (i * 7 + r) % 10} 22% ${l}%)`; x.beginPath(); x.roundRect(px + 3, r * H + 3, w - 6, H - 6, 9); x.fill();
    x.fillStyle = 'rgba(255,255,255,.22)'; x.fillRect(px + 10, r * H + 6, w - 20, 5);
    x.fillStyle = 'rgba(60,45,30,.14)'; x.fillRect(px + 10, r * H + H - 13, w - 20, 6);
  }
  const t = new T3.CanvasTexture(c); t.wrapS = t.wrapT = T3.RepeatWrapping; t.repeat.set(2, 3.2); t.colorSpace = T3.SRGBColorSpace; t.anisotropy = 4; return t;
})();
const towerMat = new T3.MeshStandardMaterial({ map: stone, roughness: .95 });
const CH = 16, chunks = [];
{
  const g = new T3.CylinderGeometry(R, R, CH, 48, 1, true);
  const arch = new T3.Shape(); arch.moveTo(-.42, -.7); arch.lineTo(-.42, .3); arch.absarc(0, .3, .42, PI, 0, true); arch.lineTo(.42, -.7);
  const pane = new T3.ShapeGeometry(arch, 10), frame = new T3.ExtrudeGeometry(arch, { depth: .1, bevelEnabled: false, curveSegments: 10 });
  const win = model([[frame, '#8b7c68', [0, 0, -.12], [0, 0, 0], [1.28, 1.2, 1]], [pane, '#2c2433', [0, 0, .001]], [new T3.BoxGeometry(.06, 1.3, .03), '#8b7c68'], [new T3.BoxGeometry(.8, .06, .03), '#8b7c68']]);
  const wm = vmat();
  for (let i = 0; i < 6; i++) {
    const m = new T3.Mesh(g, towerMat); m.receiveShadow = true;
    for (let k = 0; k < 3; k++) {
      const w = new T3.Mesh(win, wm), a = k * 2.3 + i; polar(a, R + .015, k * 5 - 5, w.position); w.rotation.y = a; m.add(w);
    }
    m.userData.i = i; chunks.push(m); scene.add(m);
  }
}

/* Orman tabanı */
const land = new T3.Group(); scene.add(land);
{
  const add = (g, m, sh) => { const o = new T3.Mesh(g, m); o.receiveShadow = true; o.castShadow = !!sh; land.add(o); return o; };
  const grass = new T3.MeshStandardMaterial({ color: '#86bd52', roughness: 1 });
  add(new T3.CircleGeometry(190, 60).rotateX(-PI / 2), grass);
  const hill = new T3.InstancedMesh(sph(1, 24, 12), new T3.MeshStandardMaterial({ roughness: 1 }), 34), o = new T3.Object3D();
  for (let i = 0; i < 34; i++) {
    const a = i / 34 * TAU + rnd(.1), d = i % 2 ? rnd(100, 125) : rnd(68, 82); polar(a, d, -4, o.position);
    o.scale.set(rnd(17, 28), rnd(11, i % 2 ? 34 : 18), rnd(17, 26)); o.updateMatrix(); hill.setMatrixAt(i, o.matrix);
    hill.setColorAt(i, col(i % 2 ? '#5f9f6a' : '#79b257'));
  }
  land.add(hill);
  const round = model([[cyl(.16, .28, 2.2, 7), '#7b5539', [0, 1.1, 0]], [ico(1.35), '#ffffff', [0, 3, 0]], [ico(.95), '#e4e4e4', [.9, 2.5, .3]], [ico(.9), '#f0f0f0', [-.8, 2.6, -.3]]]);
  const pine = model([[cyl(.15, .24, 1.4, 7), '#6b4630', [0, .7, 0]], [cone(1.4, 2, 9), '#dcdcdc', [0, 2, 0]], [cone(1.1, 1.8, 9), '#ededed', [0, 3.1, 0]], [cone(.75, 1.5, 9), '#ffffff', [0, 4.1, 0]]]);
  const fm = vmat({ flatShading: true, roughness: 1 });
  for (const [g, n, cs] of [[round, 130, ['#6fae3f', '#8cc14d', '#569640', '#b5cc55']], [pine, 120, ['#3f8a5a', '#2f7550', '#559a5c']]]) {
    const im = new T3.InstancedMesh(g, fm, n);
    for (let i = 0; i < n; i++) {
      polar(rnd(TAU), 40 + 46 * random() ** .8, 0, o.position); o.rotation.y = rnd(TAU); o.scale.setScalar(rnd(1.1, 2.3)); o.updateMatrix();
      im.setMatrixAt(i, o.matrix); im.setColorAt(i, col(pick(cs)));
    }
    land.add(im);
  }
  const tuft = model([[cone(.09, .7, 4), '#5f9e3a', [0, .3, 0], [0, 0, .2]], [cone(.09, .6, 4), '#77b545', [.12, .25, .05], [0, 0, -.35]], [cone(.08, .5, 4), '#6cab40', [-.1, .2, .08], [.3, 0, .4]], [ico(.13, 0), '#ffffff', [.03, .72, 0]]]);
  const tm = new T3.InstancedMesh(tuft, fm, 260);
  for (let i = 0; i < 260; i++) { polar(rnd(TAU), rnd(4.4, 30), 0, o.position); o.rotation.y = rnd(TAU); o.scale.setScalar(rnd(.6, 1.3)); o.updateMatrix(); tm.setMatrixAt(i, o.matrix); tm.setColorAt(i, col(pick(['#ffffff', '#ffe58a', '#ffc4d2', '#dff5c0']))); }
  tm.receiveShadow = true; land.add(tm);
  const base = []; for (let i = 0; i < 22; i++) { const a = i / 22 * TAU, r = rnd(3.1, 3.7); base.push([ico(rnd(.35, .75), 0), pick(['#b9ab92', '#cbbda3', '#a4977f']), [sin(a) * r, .1, cos(a) * r], [rnd(3), rnd(3), 0]]); }
  add(model(base), fm, true);
}

/* Bulutlar ve yüzen adalar: kamera yükseldikçe başa sarar */
const drift = [];
{
  const puff = model([[ico(2.2, 2), '#ffffff'], [ico(1.6, 2), '#f4f7fb', [2.2, -.3, .3]], [ico(1.5, 2), '#eef3f9', [-2.1, -.4, 0]], [ico(1.1, 2), '#ffffff', [3.6, -.7, 0]], [ico(1, 2), '#f6f9fc', [-3.4, -.8, .2]]]);
  const cm = vmat({ roughness: 1, emissive: '#ffffff', emissiveIntensity: .12 });
  const isle = model([[cone(3, 5, 8), '#a58d74', [0, -2.6, 0], [PI, 0, 0]], [cyl(3.15, 2.9, .7, 8), '#86bd52', [0, 0, 0]], [cyl(.16, .26, 1.8, 6), '#7b5539', [.6, 1.2, 0]], [ico(1.25), '#6fae3f', [.6, 2.7, 0]], [ico(.8), '#8cc14d', [1.5, 2.3, .3]], [cone(.7, 1.9, 7), '#3f8a5a', [-1.4, 1.3, .5]]]);
  const im = vmat({ flatShading: true, roughness: 1 });
  for (let i = 0; i < 30; i++) {
    const is = i % 5 === 4, m = new T3.Mesh(is ? isle : puff, is ? im : cm), a = i * 2.4, d = is ? rnd(34, 48) : rnd(40, 76);
    m.scale.setScalar(is ? rnd(.8, 1.4) : rnd(.9, 2.1)); if (!is) m.scale.y *= .72;
    m.userData = { a, d, y: i / 30 * 110, from: is ? 100 : 22, sp: rnd(.004, .014) }; drift.push(m); scene.add(m);
  }
}

/* ───────── Ağacın kendisi ───────── */
const SEG = 7000, SIDES = 8, STEP = .3;
const trunk = (() => {
  const g = new T3.BufferGeometry(), P = new T3.BufferAttribute(new Float32Array((SEG + 1) * SIDES * 3), 3), N = new T3.BufferAttribute(new Float32Array((SEG + 1) * SIDES * 3), 3);
  P.setUsage(T3.DynamicDrawUsage); N.setUsage(T3.DynamicDrawUsage);
  const I = new Uint32Array(SEG * SIDES * 6); let k = 0;
  for (let i = 0; i < SEG; i++) for (let s = 0; s < SIDES; s++) {
    const a = i * SIDES + s, b = i * SIDES + (s + 1) % SIDES, c = a + SIDES, d = b + SIDES; I.set([a, b, c, b, d, c], k); k += 6;
  }
  g.setAttribute('position', P); g.setAttribute('normal', N); g.setIndex(new T3.BufferAttribute(I, 1));
  // Gövde yaşlandıkça kalınlaşır: yarıçap, uca uzaklıktan gölgelendiricide hesaplanır.
  const patch = m => (m.onBeforeCompile = s => {
    s.uniforms.uTip = U.tip;
    s.vertexShader = 'uniform float uTip;\n' + s.vertexShader.replace('#include <begin_vertex>',
      `float age=max(0.,uTip-position.y);float rr=mix(.12,.46,smoothstep(0.,34.,age))*(1.+.09*sin(position.y*2.3+normal.x*4.))+.55*exp(-position.y*.9)*smoothstep(0.,6.,age);
       vec3 transformed=position+normal*rr;`);
  }, m);
  const m = new T3.Mesh(g, patch(new T3.MeshStandardMaterial({ roughness: .9, flatShading: true })));
  m.customDepthMaterial = patch(new T3.MeshDepthMaterial({ depthPacking: T3.RGBADepthPacking }));
  m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m);
  return { m, P, N, n: 0, lastY: 0 };
})();
const ringP = V(), tan = V(), n1 = V(), n2 = V();
function writeRing(i, th, y, slope) {
  polar(th, PR, y, ringP); n1.set(sin(th), 0, cos(th));
  tan.set(cos(th) * slope, 1, -sin(th) * slope).normalize(); n2.crossVectors(tan, n1).normalize();
  const o = i * SIDES * 3;
  for (let s = 0; s < SIDES; s++) {
    const a = s / SIDES * TAU, c = cos(a), d = sin(a), q = o + s * 3;
    trunk.P.array[q] = ringP.x; trunk.P.array[q + 1] = ringP.y; trunk.P.array[q + 2] = ringP.z;
    trunk.N.array[q] = n1.x * c + n2.x * d; trunk.N.array[q + 1] = n1.y * c + n2.y * d; trunk.N.array[q + 2] = n1.z * c + n2.z * d;
  }
  for (const b of [trunk.P, trunk.N]) { b.addUpdateRange(o, SIDES * 3); b.needsUpdate = true; }
}
function growTrunk(th, y, slope) {
  if (trunk.n >= SEG) return;
  writeRing(trunk.n, th, y, slope);
  if (y - trunk.lastY >= STEP || trunk.n === 0) { trunk.lastY = y; trunk.n++; writeRing(trunk.n, th, y, slope); }
  trunk.m.geometry.setDrawRange(0, trunk.n * SIDES * 6);
  U.tip.value = y;
}

// Yaprak, dal ve çiçekler: doğum anı verilen, açılarak beliren örnekler
function sprouts(geo, cap, mat, shadow) {
  const B = new T3.InstancedBufferAttribute(new Float32Array(cap), 1); geo.setAttribute('aBirth', B);
  const patch = m => (m.onBeforeCompile = s => {
    s.uniforms.uTime = U.time;
    s.vertexShader = 'uniform float uTime;attribute float aBirth;\n' + s.vertexShader.replace('#include <begin_vertex>',
      `float k=clamp((uTime-aBirth)*2.,0.,1.)-1.;k=1.+2.7*k*k*k+1.7*k*k;
       vec3 transformed=position*k;transformed.xz+=vec2(sin(uTime*1.6+aBirth*7.),cos(uTime*1.3+aBirth*5.))*.07*position.y;`);
  }, m);
  const m = new T3.InstancedMesh(geo, patch(mat), cap); m.count = 0; m.frustumCulled = false;
  m.instanceColor = new T3.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
  if (shadow) { m.castShadow = true; m.customDepthMaterial = patch(new T3.MeshDepthMaterial({ depthPacking: T3.RGBADepthPacking, side: T3.DoubleSide })); }
  scene.add(m);
  const o = new T3.Object3D(), c = new T3.Color(), up = V(0, 1, 0), q = new T3.Quaternion(); let i = 0;
  return {
    m, clear() { i = 0; m.count = 0; },
    add(p, dir, sx, sy, color, delay = 0, roll = 0) {
      o.position.copy(p); o.quaternion.setFromUnitVectors(up, dir); o.quaternion.multiply(q.setFromAxisAngle(up, roll)); o.scale.set(sx, sy, sx); o.updateMatrix();
      m.setMatrixAt(i, o.matrix); c.set(color); m.setColorAt(i, c); B.array[i] = U.time.value + delay;
      m.instanceMatrix.addUpdateRange(i * 16, 16); m.instanceColor.addUpdateRange(i * 3, 3); B.addUpdateRange(i, 1);
      m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = B.needsUpdate = true;
      i = (i + 1) % cap; m.count = max(m.count, i);
    },
  };
}
const leafGeo = new T3.BufferGeometry();
leafGeo.setAttribute('position', new T3.Float32BufferAttribute([0, 0, 0, .3, .42, .1, 0, .5, 0, 0, .5, 0, .3, .42, .1, 0, 1, .04, 0, 0, 0, 0, .5, 0, -.3, .42, .1, -.3, .42, .1, 0, .5, 0, 0, 1, .04], 3));
leafGeo.computeVertexNormals();
const petal = i => [sph(.26, 7, 5), '#ffffff', [cos(i / 5 * TAU) * .3, .05, sin(i / 5 * TAU) * .3], [0, 0, 0], [1, .35, 1]];
const twigGeo = new T3.TubeGeometry(new T3.CatmullRomCurve3([V(0, 0, 0), V(.06, .35, .03), V(-.03, .7, .06), V(.04, 1, 0)]), 6, .06, 5);
{ const p = twigGeo.attributes.position; for (let i = 0; i < p.count; i++) { const t = 1.25 - p.getY(i) * .95; p.setX(i, p.getX(i) * t); p.setZ(i, p.getZ(i) * t); } }
const leaves = sprouts(leafGeo, 9000, new T3.MeshStandardMaterial({ side: T3.DoubleSide, roughness: .7, emissive: '#ffffff', emissiveIntensity: .03 }), true);
const twigs = sprouts(twigGeo, 1400, new T3.MeshStandardMaterial({ roughness: .9 }), true);
const blooms = sprouts(model([...[0, 1, 2, 3, 4].map(petal), [sph(.15, 7, 5), '#ffc93c', [0, .12, 0]]]), 1500, vmat({ roughness: .6 }), false);

const a1 = V(), a2 = V(), a3 = V(), a4 = V();
function cluster(c, dir, size, n, nb, delay) {
  for (let i = 0; i < n; i++) {
    a3.randomDirection(); a4.copy(a3).multiplyScalar(size * rnd(.35, 1)).add(c);
    a3.multiplyScalar(.8).add(dir).normalize(); const s = rnd(.55, .95);
    leaves.add(a4, a3, s * sp.w, s, pick(sp.leaf), delay + rnd(.35), rnd(TAU));
  }
  for (let i = 0; i < nb; i++) { a3.randomDirection().add(dir).normalize(); a4.copy(a3).multiplyScalar(size * 1.05).add(c); blooms.add(a4, a3, rnd(.5, .8), .7, sp.blo, delay + .3 + rnd(.4)); }
}
function branch(th, y, side, len, n, nb, delay = 0) {
  polar(th, PR, y, a1); n1.set(sin(th), 0, cos(th));
  a2.set(cos(th) * side, 0, -sin(th) * side).multiplyScalar(rnd(.5, 1)).addScaledVector(n1, rnd(.45, .8)); a2.y = rnd(.25, .7); a2.normalize();
  const d = a2.clone(), p = a1.clone(), fat = 1 + len * .35; twigs.add(p, d, fat, len, sp.bark, delay, rnd(TAU));
  cluster(p.clone().addScaledVector(d, len), d, len * .42, n, nb, delay + .15);
}
function crown(th, y, big = 1) {
  const c = polar(th, PR, y); const out = V(sin(th), 0, cos(th));
  for (let i = 0; i < 20; i++) {
    const d = V().randomDirection(); d.y = abs(d.y) * .9 + .1; if (d.dot(out) < -.1) d.addScaledVector(out, 1); d.normalize();
    const l = rnd(1.1, 2.7) * big; twigs.add(c, d, 1.9, l, sp.bark, i * .05);
    cluster(c.clone().addScaledVector(d, l), d, .85 * big, 30, 4, .25 + i * .05);
  }
}
function resetTree() {
  trunk.n = 0; trunk.lastY = 0; trunk.m.geometry.setDrawRange(0, 0); leaves.clear(); twigs.clear(); blooms.clear();
  trunk.m.material.color.set(sp.bark);
}

/* Filizin yüzü */
const hero = new T3.Group(); let lids, wings = [];
{
  const body = new T3.Mesh(model([
    [sph(.46, 22, 16), '#a6e05a', [0, 0, 0], [0, 0, 0], [1, 1.06, .95]], [sph(.3, 14, 10), '#c9f08a', [-.12, .2, .16], [0, 0, 0], [1, .8, .9]],
    [sph(.085, 10, 8), '#ff9d9d', [-.27, -.09, .34], [0, 0, 0], [1, .7, .5]], [sph(.085, 10, 8), '#ff9d9d', [.27, -.09, .34], [0, 0, 0], [1, .7, .5]],
    [new T3.TorusGeometry(.085, .022, 6, 10, PI), '#1d3a20', [0, -.06, .43], [0, 0, PI]],
    [cyl(.045, .07, .22, 7), '#6aa83c', [0, .54, 0]],
  ]), vmat({ roughness: .5 }));
  const eyes = new T3.Mesh(model([-1, 1].flatMap(s => [[sph(.09, 12, 10), '#16241a', [s * .16, .06, .405], [0, 0, 0], [.85, 1.2, .5]], [sph(.032, 8, 6), '#ffffff', [s * .16 + .03, .11, .45]]])), vmat({ roughness: .25 }));
  lids = eyes;
  const wg = new T3.Mesh(model([[sph(.3, 12, 8), '#5fb83a', [.32, .06, 0], [0, 0, .35], [1.1, .22, .62]], [sph(.2, 10, 6), '#8bd957', [.34, .1, 0], [0, 0, .35], [1.1, .2, .5]]]), vmat({ roughness: .5 }));
  for (const s of [0, PI]) { const g = new T3.Group(); g.position.y = .62; const w = wg.clone(); w.rotation.y = s; g.add(w); wings.push(g); hero.add(g); }
  hero.add(body, eyes); hero.traverse(o => o.isMesh && (o.castShadow = true));
}
const glow = new T3.Sprite(new T3.SpriteMaterial({ map: dot, color: '#ffd34d', transparent: true, blending: T3.AdditiveBlending, depthWrite: false, opacity: 0 }));
glow.scale.setScalar(4.2); hero.add(glow); scene.add(hero);

/* ───────── Engeller ve toplananlar ───────── */
class Arc extends T3.Curve { constructor(w, r) { super(); this.w = w; this.r = r; } getPoint(t, o = V()) { return polar((t - .5) * this.w, this.r + .05 * sin(t * this.w * 9), .06 * sin(t * this.w * 7), o); } }
function thorns(w) {
  const parts = [[new T3.TubeGeometry(new Arc(w, PR + .02), max(10, floor(w * 14)), .24, 8), '#7d1f45'], [new T3.TubeGeometry(new Arc(w - .06, PR + .1), max(10, floor(w * 12)), .15, 6), '#a82c55', [0, .1, 0]]];
  const n = floor(w * 5.5), up = V(0, 1, 0);
  for (let i = 0; i <= n; i++) {
    const a = (i / n - .5) * (w - .08), k = (i * 2.4) % 3 - 1.2, d = V(sin(a), k * .9, cos(a)).normalize(), e = new T3.Euler().setFromQuaternion(new T3.Quaternion().setFromUnitVectors(up, d));
    const p = polar(a, PR + .05, 0).addScaledVector(d, .38); parts.push([cone(.11, .46, 6), i % 2 ? '#ff6f7d' : '#ffd0b8', p.toArray(), [e.x, e.y, e.z]]);
  }
  for (const s of [-.5, .5]) parts.push([sph(.27, 10, 8), '#7d1f45', polar(s * w, PR + .02, 0).toArray()]);
  return model(parts);
}
const steel = '#dfe6ec';
const sawGeo = model([[cyl(.78, .78, .09, 28), steel, [0, 0, 0], [PI / 2, 0, 0]], ...Array.from({ length: 14 }, (_, i) => { const a = i / 14 * TAU; return [cone(.17, .32, 3), '#ffffff', [cos(a) * .86, sin(a) * .86, 0], [0, 0, a - PI / 2 - .5], [1, 1, .4]]; }),
  [cyl(.34, .34, .16, 18), '#d8344a', [0, 0, 0], [PI / 2, 0, 0]], [cyl(.12, .12, .26, 6), '#51303a', [0, 0, 0], [PI / 2, 0, 0]], [new T3.BoxGeometry(.5, .06, .1), '#aab6c0', [.55, 0, .01]], [new T3.BoxGeometry(.5, .06, .1), '#aab6c0', [-.55, 0, .01]]]);
const bugGeo = model([[sph(.46, 16, 10), '#d8344a', [0, 0, 0], [0, 0, 0], [1.1, .85, .7]], [sph(.3, 12, 8), '#2a1a26', [.46, 0, 0], [0, 0, 0], [.9, .95, .8]], [new T3.BoxGeometry(.95, .045, .05), '#2a1a26', [-.05, 0, .315]],
  ...[[-.25, .2], [.12, .22], [-.25, -.2], [.12, -.22]].map(([x, y]) => [sph(.09, 8, 6), '#2a1a26', [x, y, .24], [0, 0, 0], [1, 1, .5]]),
  ...[-1, 1].flatMap(s => [[sph(.07, 8, 6), '#ffffff', [.62, s * .12, .16]], [sph(.035, 6, 5), '#16141a', [.68, s * .12, .19]], ...[-.3, 0, .3].map(x => [cyl(.035, .02, .4, 5), '#2a1a26', [x, s * .46, -.08], [0, 0, s * x]])])]);
const railGeo = new T3.TubeGeometry(new Arc(1.5, R + .05), 20, .09, 5);
const OBS = {
  arcS: { g: thorns(1.1), w: 1.1 }, arcL: { g: thorns(1.7), w: 1.7 }, ring: { g: thorns(TAU - 1.8), w: TAU - 1.8 },
  saw: { g: sawGeo, r: .92 }, bug: { g: bugGeo, r: .5 },
};
const obsMat = vmat({ roughness: .55 }), sawMat = vmat({ roughness: .3, metalness: .25 }), railMat = new T3.MeshStandardMaterial({ color: '#4c3a48', roughness: .8 });
const sunGeo = model([[ico(.24, 2), '#ffd23f'], ...Array.from({ length: 8 }, (_, i) => { const a = i / 8 * TAU; return [cone(.07, .2, 4), '#ffa51f', [cos(a) * .36, sin(a) * .36, 0], [0, 0, a - PI / 2]]; })]);
const dropGeo = new T3.LatheGeometry([[0, .58], [.05, .42], [.17, .2], [.28, -.02], [.3, -.16], [.24, -.32], [.12, -.41], [0, -.43]].map(p => new T3.Vector2(...p)).reverse(), 18);
const sunMat = vmat({ roughness: .4, emissive: '#ff9a1a', emissiveIntensity: .45 }), dropMat = new T3.MeshStandardMaterial({ color: '#45baf0', roughness: .12, emissive: '#1a86cf', emissiveIntensity: .4 });
const haloS = new T3.SpriteMaterial({ map: dot, color: '#ffcf4a', transparent: true, opacity: .55, depthWrite: false, blending: T3.AdditiveBlending });
const haloW = haloS.clone(); haloW.color.set('#6fd2ff');

const pools = {}, live = [];
function spawn(kind, th, y, extra = {}) {
  const pool = pools[kind] ||= []; let m = pool.pop();
  if (!m) {
    if (kind === 'sun' || kind === 'drop') {
      m = new T3.Mesh(kind === 'sun' ? sunGeo : dropGeo, kind === 'sun' ? sunMat : dropMat); const h = new T3.Sprite(kind === 'sun' ? haloS : haloW); h.scale.setScalar(kind === 'sun' ? 1.5 : 1.9); m.add(h);
    } else {
      m = new T3.Mesh(OBS[kind].g, kind === 'saw' ? sawMat : obsMat); m.castShadow = true;
      if (kind === 'saw') { m = new T3.Group().add(m, new T3.Mesh(railGeo, railMat)); m.children[0].castShadow = true; }
    }
    scene.add(m);
  }
  m.visible = true; m.scale.setScalar(1);
  const o = { kind, m, th, th0: th, y, t: rnd(10), gone: 0, ...extra }; live.push(o); place(o); return o;
}
function place(o) {
  const { m, kind } = o;
  if (kind === 'sun' || kind === 'drop') { polar(o.th, PR + .1, o.y + sin(o.t * 2.5) * .08, m.position); m.rotation.set(0, o.th, 0); if (kind === 'sun') m.rotateZ(o.t * .8); }
  else if (kind === 'saw') { m.position.set(0, o.y, 0); m.children[1].rotation.y = o.th0; const s = m.children[0]; polar(o.th, PR + .08, 0, s.position); s.rotation.set(0, o.th, 0); s.rotateZ(o.t * -9); }
  else if (kind === 'bug') { polar(o.th, PR - .05, o.y, m.position); m.rotation.set(0, o.th, 0); if (o.sp < 0) m.rotateZ(PI); m.rotateZ(sin(o.t * 14) * .08); }
  else { m.position.set(0, o.y, 0); m.rotation.y = o.th; }
}
function drop(i) { const o = live[i]; o.m.visible = false; pools[o.kind].push(o.m); live[i] = live[live.length - 1]; live.pop(); }

/* Parçacıklar */
const PN = 320, bits = Array.from({ length: PN }, () => ({ l: 0, p: V(), v: V(), r: 0 })); let bi = 0;
const bitM = new T3.InstancedMesh(leafGeo.clone(), new T3.MeshBasicMaterial({ side: T3.DoubleSide }), PN); bitM.frustumCulled = false;
bitM.instanceColor = new T3.InstancedBufferAttribute(new Float32Array(PN * 3), 3); scene.add(bitM);
function burst(p, n, colors, pow = 4) {
  for (let i = 0; i < n; i++) {
    const b = bits[bi]; b.l = b.m = rnd(.6, 1.2); b.p.copy(p); b.v.randomDirection().multiplyScalar(rnd(.3, 1) * pow); b.v.y += pow * .35; b.r = rnd(9); b.s = rnd(.2, .42);
    bitM.setColorAt(bi, col(pick(colors))); bi = (bi + 1) % PN;
  }
  bitM.instanceColor.needsUpdate = true;
}
const bo = new T3.Object3D();
function moveBits(dt) {
  for (let i = 0; i < PN; i++) {
    const b = bits[i]; if (b.l > 0) { b.l -= dt; b.v.y -= 6 * dt; b.v.multiplyScalar(1 - dt); b.p.addScaledVector(b.v, dt); }
    bo.position.copy(b.p); bo.rotation.set(b.r + b.l * 5, b.r, b.l * 4); bo.scale.setScalar(b.l > 0 ? b.s * min(1, b.l * 3) : 0); bo.updateMatrix(); bitM.setMatrixAt(i, bo.matrix);
  }
  bitM.instanceMatrix.needsUpdate = true;
}
const recM = new T3.Mesh(new T3.CylinderGeometry(R + .03, R + .03, .4, 48, 1, true), new T3.MeshBasicMaterial({ color: '#ffc93c', transparent: true, opacity: .85 })); recM.visible = false; scene.add(recM);

/* ───────── Oyun durumu ───────── */
const G = { mode: 'menu', th: 0, om: 0, tgt: 0, y: 0, prevY: 0, water: 100, t: 0 };
const keys = { l: 0, r: 0 }; let run = null, gen = null;
const speedAt = y => 5 + 5 * (1 - exp(-y / 340));

function startRun() {
  Snd.wake(); clearWorld(); resetTree();
  Object.assign(G, { mode: 'play', th: 0, om: 0, tgt: 0, y: .2, prevY: .2, water: 100, t: 0, bloom: 0, meter: 0, safe: 0, slow: 1, inv: 0, biome: 0, leafY: 1, side: 1, streak: 0, streakT: 0, squint: 0, recorded: false });
  run = { y: 0, suns: 0, blooms: 0, smash: 0, hits: 0, clean: 0 };
  gen = { y: 14, safe: 0 };
  for (let i = 0; i < 4; i++) spawn('sun', .5 * smooth(i / 3), 6 + i * 1.5);
  gen.safe = .5; if (sp.head) startBloom();
  recM.visible = save.best > 30; recM.position.y = save.best;
  camera.userData.k = 0; hero.visible = true;
  show('hud'); hint(save.runs < 3 ? (matchMedia('(pointer:coarse)').matches ? 'Parmağını sağa sola sürükle' : 'Sağ ve sol ok tuşlarıyla ya da fareyi sürükleyerek yönlendir') : '');
  hudCache = {}; flower();
}
function clearWorld() { while (live.length) drop(live.length - 1); }

// Her satırda en az bir güvenli açı bırakılır; ışıklar o açıya giden yolu gösterir.
function genRow() {
  const y = gen.y, d = clamp(y / 620, 0, 1), sp0 = speedAt(y), gap = sp0 * lerp(1.75, 1.12, d), reach = min(1.5, TURN * gap / sp0 * .5), prev = gen.safe;
  const bag = ['arcS', 'arcS', 'arcL'];
  if (y > 45) bag.push('bug', 'gate'); if (y > 75) bag.push('ring', 'gate'); if (y > 105) bag.push('saw', 'saw'); if (y > 170) bag.push('spin', 'bug'); if (y > 320) bag.push('spin', 'ring', 'saw');
  const k = pick(bag), dir = random() < .5 ? -1 : 1; let safe;
  const away = m => prev + dir * min(max(reach, m), m + rnd(.35));
  if (k === 'arcS' || k === 'arcL') { const w = OBS[k].w, j = rnd(-.25, .25); safe = away(w / 2 + .3 + .25); spawn(k, prev + j, y); }
  else if (k === 'gate') { safe = away(1); spawn('arcS', safe - 1.15, y); spawn('arcS', safe + 1.15, y); if (d > .3) spawn('arcS', safe + PI, y); }
  else if (k === 'ring') { safe = prev + dir * rnd(.5, reach); spawn('ring', safe + PI, y); }
  else if (k === 'spin') { safe = prev + dir * rnd(.3, reach * .7); spawn('ring', safe + PI, y, { sp: dir * rnd(.25, .5) * (random() < .5 ? -1 : 1), at: y }); }
  else if (k === 'saw') { safe = away(1.35); spawn('saw', prev, y, { amp: .62, ph: rnd(TAU), f: lerp(1.7, 2.6, d) }); }
  else { safe = prev + rnd(-.6, .6); const s = lerp(.45, .85, d); spawn('bug', prev + rnd(-1, 1), y, { sp: s * dir }); spawn('bug', prev + rnd(-1, 1) + 2.2, y + 1.3, { sp: -s * dir }); }
  const mid = y - gap, n = 4;
  if (random() < .72) for (let i = 0; i < n; i++) { const t = i / (n - 1); spawn('sun', lerp(prev, safe, smooth(t)), mid + 1.2 + t * (gap - 2.3)); }
  if (random() < lerp(.8, .92, d)) {
    const off = random() < lerp(.15, .45, d) ? (random() < .5 ? -1 : 1) * rnd(.8, 1.2) : 0;     // bazen yoldan sapmak gerekir
    spawn('drop', safe + off, y + gap * .28);
  }
  gen.safe = safe; gen.y += gap;
}

function startBloom() {
  G.bloom = BLOOM_TIME + (sp.bloom || 0); G.meter = 0; run.blooms++; toast('Çiçek açtın!'); flower();
  [0, 2, 4, 7].forEach((n, i) => setTimeout(() => Snd.tone(Snd.penta(n + 3), .6, .16, 'triangle'), i * 70));
  burst(hero.position, 26, [sp.blo, '#ffd34d', '#ffffff'], 6);
}
function hit(o) {
  const p = o.kind === 'saw' || o.kind === 'bug' ? polar(o.th, PR + .2, o.y) : hero.position;
  o.gone = .001;
  if (G.bloom > 0) { run.smash++; burst(p, 20, ['#ffd34d', '#ff6f7d', '#ffd0b8'], 7); Snd.noise(.2, .35, 1800); Snd.tone(Snd.penta(8 + run.smash % 4), .25, .12, 'triangle'); return; }
  run.hits++; G.water -= 28 * (sp.tough || 1); G.inv = 1.1; G.slow = .3; G.squint = .9; G.streak = 0; G.shake = calm ? 0 : .5; G.why = o.kind;
  burst(p, 24, [...sp.leaf, '#7d1f45'], 5); Snd.noise(.35, .55, 700); Snd.tone(160, .35, .3, 'sawtooth', 55);
  if (navigator.vibrate) try { navigator.vibrate(40); } catch (e) { /* desteklenmiyor */ }
}
function step(dt) {
  G.t += dt; const d = clamp(G.y / 620, 0, 1);
  // yönlendirme
  const k = keys.r - keys.l;
  if (k) { G.om += clamp(k * TURN - G.om, -22 * dt, 22 * dt); G.tgt = G.th + G.om * .05; }
  else { const want = clamp((G.tgt - G.th) * 13, -TURN * 1.15, TURN * 1.15); G.om += (want - G.om) * min(1, dt * 22); }
  G.th += G.om * dt;
  G.slow = min(1, G.slow + dt * .9);
  const v = speedAt(G.y) * (G.bloom > 0 ? 1.45 : 1) * G.slow * min(1, .25 + G.t * .7);
  G.prevY = G.y; G.y += v * dt; growTrunk(G.th, G.y, clamp(G.om * PR / v, -2, 2));
  // kendi yaprakları
  if (G.y > G.leafY) {
    G.leafY += .8; G.side *= -1; polar(G.th, PR + .05, G.y - .5, a1); n1.set(sin(G.th), 0, cos(G.th)); a2.set(cos(G.th) * G.side, .5, -sin(G.th) * G.side).addScaledVector(n1, .55).normalize();
    const s = rnd(.45, .8); leaves.add(a1, a2, s * sp.w, s, pick(sp.leaf), 0, rnd(TAU)); if (G.bloom > 0) { a2.addScaledVector(n1, .6).normalize(); a1.addScaledVector(a2, .35); blooms.add(a1, a2, .7, .7, sp.blo); }
  }
  // su, çiçek
  G.inv = max(0, G.inv - dt); G.squint = max(0, G.squint - dt);
  if (G.bloom > 0) { G.bloom -= dt; if (G.bloom <= 0) { G.inv = max(G.inv, .7); flower(); } }
  else G.water -= (lerp(4.6, 7, d) + max(0, G.y - 620) / 170) * (sp.thrift || 1) * dt;
  G.streakT -= dt; if (G.streakT < 0) G.streak = 0;
  // dünya
  while (gen.y < G.y + 34) genRow();
  for (let i = live.length - 1; i >= 0; i--) {
    const o = live[i]; o.t += dt;
    if (o.gone) { o.gone += dt * 5; o.m.scale.setScalar(max(.001, 1 - o.gone)); if (o.gone >= 1) { drop(i); continue; } place(o); continue; }
    if (o.kind === 'saw') o.th = o.th0 + sin(G.t * o.f + o.ph) * o.amp; else if (o.sp && o.y < G.y + 16) o.th += o.sp * dt;
    if (o.y < G.y - 14) { drop(i); continue; }
    const dth = wrap(o.th - G.th), dy = o.y - G.y;
    if (o.kind === 'sun' || o.kind === 'drop') {
      const mag = G.bloom > 0 ? 3.4 : 0, dist = Math.hypot(dth * PR, dy);
      if (dist < mag) { o.th -= dth * min(1, dt * 11); o.y -= dy * min(1, dt * 11); }
      if (dist < .92) {
        o.gone = .3; const p = polar(o.th, PR + .2, o.y);
        if (o.kind === 'sun') {
          run.suns++; G.streak++; G.streakT = 1.6; Snd.tone(Snd.penta(5 + min(12, G.streak)), .35, .14, 'triangle'); burst(p, 5, ['#ffd23f', '#ffe9a0'], 3);
          if (run.suns % 2) { G.side *= -1; branch(G.th, G.y - 1, G.side, rnd(.9, 1.7), 9, random() < .4 ? 2 : 0); }
          if (G.bloom <= 0 && ++G.meter >= BLOOM_NEED) startBloom(); else flower();
        } else { G.water = min(100, G.water + 17); Snd.tone(520, .22, .2, 'sine', 1050); burst(p, 9, ['#5cc8f2', '#c8f0ff'], 3.5); }
      }
    } else if (G.inv <= 0 || G.bloom > 0) {
      let h; if (OBS[o.kind].w) h = abs(dth) < OBS[o.kind].w / 2 + .1 && o.y > G.prevY - .42 && o.y < G.y + .42;
      else h = Math.hypot(dth * PR, dy) < OBS[o.kind].r + .24;
      if (h) hit(o); else if (G.bloom > 0 && OBS[o.kind].w > 3 && abs(dy) < .45) hit(o);
    }
    place(o);
  }
  run.y = G.y; if (!run.hits) run.clean = G.y;
  const b = BIOMES.findLastIndex(b => G.y >= b.y); if (b > G.biome) { G.biome = b; toast(BIOMES[b].name); }
  if (!G.recorded && save.best > 30 && G.y > save.best) { G.recorded = true; recM.visible = false; toast('Yeni rekor!'); burst(hero.position, 40, ['#ffc93c', '#ffffff', sp.leaf[0]], 7); [5, 7, 9, 10].forEach((n, i) => setTimeout(() => Snd.tone(Snd.penta(n), .5, .16, 'triangle'), i * 90)); }
  if (G.y > 22) hint('');
  if (G.water <= 0) finish();
}
function finish() {
  G.mode = 'end'; G.water = 0; G.endT = 0; hero.visible = false; keys.l = keys.r = 0; clearWorld(); recM.visible = false; hint('');
  crown(G.th, G.y); burst(hero.position, 40, [...sp.leaf, sp.blo], 6);
  [7, 5, 4, 2, 5].forEach((n, i) => setTimeout(() => Snd.tone(Snd.penta(n), .9, .15, 'triangle'), i * 170));
  const m = floor(G.y), rec = m > save.best, old = save.best; let won = floor(run.suns * (sp.gain || 1)), g = GOALS[save.goal], txt = '';
  if (g) { if (g[2](run)) { won += g[1]; save.goal++; const nx = GOALS[save.goal]; txt = `Hedef tamam: ${g[0]} (+${g[1]} ışık).` + (nx ? ` Sıradaki: ${nx[0]}.` : ' Bütün hedefleri bitirdin!'); } else txt = `Hedefin: ${g[0]}.`; }
  save.suns += won; save.runs++; if (rec) save.best = m; store();
  $('eBadge').hidden = !rec; $('eBadge').textContent = old ? `Yeni rekor, eskisi ${old} m` : 'İlk ağacın';
  $('eTitle').textContent = `${sp.name} ${m} metre oldu`;
  $('eWhy').textContent = run.hits ? `Suyu bitti ve taç açtı. ${run.hits} çarpma sana ${floor(run.hits * 28 * (sp.tough || 1))} birim suya mal oldu.` : 'Suyu bitti ve taç açtı. Hiçbir şeye çarpmadın, daha çok damla topla.';
  $('eNums').innerHTML = [[won, 'ışık kazandın'], [run.blooms, 'kez çiçek açtın'], [save.best, "metre rekorun"]].map(([a, b]) => `<div><b>${a}</b>${b}</div>`).join('');
  $('eGoal').textContent = txt; show('', 1); setTimeout(() => G.mode === 'end' && !$('trees').classList.contains('on') && show('end'), 1700);
}

/* Menüdeki örnek ağaç */
const demoTh = y => y * .2 + .5 * sin(y * .35), DEMO = 17;
function demo() {
  clearWorld(); resetTree(); hero.visible = false; recM.visible = false;
  for (let y = .1; y <= DEMO; y += .15) growTrunk(demoTh(y), y, (demoTh(y + .1) - demoTh(y)) * 10 * PR);
  let s = 1; for (let y = 2.2; y < DEMO - 1; y += .95) { s = -s; branch(demoTh(y), y, s, rnd(1, 2), 13, random() < .5 ? 3 : 0, y * .05); }
  crown(demoTh(DEMO), DEMO, 1.15);
}
function toMenu() { G.mode = 'menu'; G.y = DEMO; G.th = demoTh(DEMO); demo(); show('menu'); menuText(); }

/* ───────── Kamera, ışık, hava ───────── */
const cam = { th: 0, y: 9, d: 24, look: 9, lx: 0 }, cA = col('#fff'), cB = col('#fff');
let wide = false, tall = false, W = 1, H = 1;
function mix(y, key, out) {
  let i = BIOMES.findLastIndex(b => y >= b.y); i = max(0, i); const a = BIOMES[i], n = BIOMES[i + 1], t = n ? smooth((y - (n.y - 45)) / 45) : 0;
  if (typeof a[key] === 'number') return n ? lerp(a[key], n[key], t) : a[key];
  cA.set(a[key]); if (n) cA.lerp(cB.set(n[key]), t); return out.copy(cA);
}
function view(dt) {
  const T = U.time.value, tw = tall ? 1 : 0; let th, y, d, look, k, lx = 0;
  if (G.mode === 'menu') { th = demoTh(DEMO) + sin(T * .16) * .5; y = 8; d = tall ? 31 : 25; look = tall ? 11.5 : 10; k = 3; lx = wide ? -.2 : 0; }
  else if (G.mode === 'end') { G.endT += dt; th = G.th + sin(G.endT * .22) * .7; d = tall ? 21 : 19; y = G.y - 1; look = G.y - (tall ? 5.5 : 2); k = 2; lx = wide ? -.2 : 0; }
  else { th = G.th; d = tall ? 15.5 : 16.5; y = G.y + 2.4; look = G.y + 3.4; k = 5; }
  cam.th += wrap(th - cam.th) * (1 - exp(-dt * k));
  const f = 1 - exp(-dt * (G.mode === 'play' ? min(9, 2 + G.t * 4) : 2.2));
  const lead = G.mode === 'play' ? speedAt(G.y) * dt : 0;            // kamera büyüme hızının gerisinde kalmasın
  cam.y += lead * (1 - f); cam.look += lead * (1 - f);
  cam.y = lerp(cam.y, y, f); cam.look = lerp(cam.look, look, f); cam.d = lerp(cam.d, d, f); cam.lx = lerp(cam.lx, lx, f);
  polar(cam.th, cam.d, cam.y, camera.position);
  G.shake = max(0, (G.shake || 0) - dt * 1.4); if (G.shake) camera.position.add(V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(G.shake * .5));
  camera.lookAt(0, cam.look, 0);
  if (abs(cam.lx) > .002) camera.setViewOffset(W, H, cam.lx * W, 0, W, H); else camera.clearViewOffset();

  const cy = cam.y;
  mix(cy, 'top', skyU.top.value); mix(cy, 'bot', skyU.bot.value); mix(cy, 'fog', scene.fog.color); mix(cy, 'stone', towerMat.color); mix(cy, 'sun', sunL.color); mix(cy, 'hemi', hemi.color);
  stars.material.opacity = mix(cy, 'star'); stars.visible = stars.material.opacity > .01; aurU.a.value = mix(cy, 'aur'); aurora.visible = aurU.a.value > .01;
  sky.position.copy(camera.position); stars.position.copy(camera.position); aurora.position.set(camera.position.x, camera.position.y + 40, camera.position.z);
  orb.position.set(-150, cy + 62, -170); orb.material.opacity = .85;
  polar(cam.th + .7, 20, cam.look + 24, sunL.position); sunL.target.position.set(0, cam.look, 0);
  const base = floor((cy - CH * 2) / CH);
  for (const c of chunks) { let i = c.userData.i; i += Math.ceil((base - i) / 6) * 6; c.position.y = i * CH + CH / 2; c.visible = i >= 0; }
  land.visible = cy < 110;
  for (const m of drift) {
    const u = m.userData; u.a += u.sp * dt; let yy = u.y + floor((cy - u.y + 55) / 110) * 110; m.visible = yy > u.from; polar(u.a, u.d, yy, m.position); m.rotation.y = u.a;
  }
}
function heroPose(dt) {
  if (!hero.visible) return; const T = U.time.value;
  polar(G.th, PR + .12, G.y + .12, hero.position); hero.rotation.set(0, G.th, 0); hero.rotateZ(-G.om * .13);
  const s = 1 + sin(T * 9) * .03; hero.scale.set(1 / s, s, 1 / s);
  if (G.inv > 0 && G.bloom <= 0) hero.scale.multiplyScalar(.85 + .15 * sin(T * 30));
  wings.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * (.25 + sin(T * (G.bloom > 0 ? 22 : 8)) * .22); });
  const blink = G.squint > 0 ? .25 : T % 3.1 < .12 ? .1 : 1; lids.scale.y = blink; lids.position.y = .06 * (1 - blink);
  glow.material.opacity = lerp(glow.material.opacity, G.bloom > 0 ? (G.bloom < 1 ? .35 + .3 * sin(T * 25) : .8) : 0, min(1, dt * 8));
}

/* ───────── Arayüz ───────── */
let hudCache = {}, toastT = 0, back = 'menu';
const PANELS = ['menu', 'hud', 'pause', 'end', 'trees'];
function show(id) { for (const p of PANELS) $(p).hidden = !(p === id || (p === 'hud' && id === 'pause')); $('hud').inert = id === 'pause'; const b = { menu: 'bStart', pause: 'bResume', end: 'bAgain' }[id]; if (b) $(b).focus({ preventScroll: true }); else if (document.activeElement) document.activeElement.blur(); }
function toast(t) { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('on'), 1300); }
let hintNow = ''; function hint(t) { if (t === hintNow) return; hintNow = t; $('hint').hidden = !t; $('hint').textContent = t; }
function flower() {
  const on = G.bloom > 0 ? BLOOM_NEED : G.meter;
  $('flower').innerHTML = Array.from({ length: BLOOM_NEED }, (_, i) => `<ellipse cx="0" cy="-9.5" rx="2.7" ry="5" transform="rotate(${i * 30})" fill="${i < on ? '#ffc93c' : '#3d6b5b'}"/>`).join('') + `<circle r="4.5" fill="${G.bloom > 0 ? '#fff' : '#f29a1c'}"/>`;
}
function set(id, key, val, f) { if (hudCache[key] !== val) { hudCache[key] = val; f($(id), val); } }
function hud() {
  set('hAlt', 'a', floor(G.y), (e, v) => e.textContent = v); set('hSun', 's', run.suns, (e, v) => e.textContent = v);
  set('hWat', 'w', Math.round(max(0, G.water) * 2) / 200, (e, v) => e.style.transform = `scaleX(${v})`);
  const low = G.water < 28 && G.mode === 'play'; set('wat', 'l', low, (e, v) => e.classList.toggle('low', v)); set('dry', 'd', low ? .55 : 0, (e, v) => e.style.opacity = v);
}
function menuText() {
  $('mBest').textContent = save.best + ' m'; $('mSun').textContent = save.suns; const g = GOALS[save.goal];
  $('mGoal').innerHTML = g ? `<span>Hedef: ${g[0]}</span><b><i class="sunic"></i>+${g[1]}</b>` : '<span>Bütün hedefleri tamamladın</span>';
  $('bSnd').innerHTML = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.500v5h3.500L12 18.500v-13L7.5 9.500z" fill="currentColor"/>${save.mute ? '<path d="M16 9.500l5 5m0-5l-5 5"/>' : '<path d="M15.5 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>'}</svg>`;
  $('bSnd').setAttribute('aria-pressed', !save.mute);
}
function treeList() {
  $('tSun').textContent = save.suns;
  $('list').innerHTML = SPECIES.map(s => {
    const own = save.own.includes(s.id), cur = s === sp, l = s.leaf;
    return `<button data-id="${s.id}" aria-pressed="${cur}"><svg width="46" height="50" viewBox="0 0 46 50" aria-hidden="true"><path d="M21 48V28h5v20z" fill="${s.bark}"/><circle cx="14" cy="22" r="10" fill="${l[2]}"/><circle cx="32" cy="22" r="10" fill="${l[0]}"/><circle cx="23" cy="14" r="12" fill="${l[0]}"/><circle cx="19" cy="11" r="6" fill="${l[1]}"/></svg><span>${s.name}<small>${s.note}</small></span><em>${cur ? 'Seçili' : own ? 'Seç' : `<i class="sunic"></i>${s.cost}`}</em></button>`;
  }).join('');
}
$('list').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const s = SPECIES.find(x => x.id === b.dataset.id);
  if (!save.own.includes(s.id)) {
    if (save.suns < s.cost) { b.querySelector('small').textContent = `${s.cost - save.suns} ışık daha toplaman gerek`; Snd.tone(200, .2, .15, 'triangle', 150); return; }
    save.suns -= s.cost; save.own.push(s.id); [3, 5, 7].forEach((n, i) => setTimeout(() => Snd.tone(Snd.penta(n), .5, .15, 'triangle'), i * 80));
  }
  sp = s; save.sp = s.id; store(); treeList(); if (back === 'menu') { demo(); menuText(); } $('list').querySelector(`[data-id=${s.id}]`).focus({ preventScroll: true });
};
function openTrees(from) { back = from; treeList(); show('trees'); $('trees').classList.add('on'); }
$('bTrees').onclick = () => openTrees('menu'); $('bEndTrees').onclick = () => openTrees('end');
$('bBack').onclick = () => { $('trees').classList.remove('on'); show(back); };
$('bStart').onclick = $('bAgain').onclick = $('bRestart').onclick = startRun;
$('bEndMenu').onclick = $('bQuit').onclick = () => { Snd.wake(); toMenu(); $('dry').style.opacity = 0; hint(''); };
$('bSnd').onclick = () => { save.mute = !save.mute; Snd.wake(); Snd.mute(save.mute); store(); menuText(); };
const pause = () => { if (G.mode !== 'play') return; G.mode = 'pause'; keys.l = keys.r = 0; const g = GOALS[save.goal]; $('pGoal').textContent = `${floor(G.y)} metredesin.` + (g ? ` Hedefin: ${g[0]}.` : ''); show('pause'); };
const resume = () => { if (G.mode === 'pause') { G.mode = 'play'; G.inv = max(G.inv, .8); G.slow = min(G.slow, .4); show('hud'); } };
$('bPause').onclick = pause; $('bResume').onclick = resume;
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); if (Snd.ctx) Snd.ctx.suspend(); } else if (Snd.ctx) Snd.ctx.resume().catch(() => {}); });

const KM = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' };
addEventListener('keydown', e => { if (KM[e.code] && G.mode === 'play') { keys[KM[e.code]] = 1; e.preventDefault(); } if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) G.mode === 'pause' ? resume() : pause(); });
addEventListener('keyup', e => { if (KM[e.code]) keys[KM[e.code]] = 0; }); addEventListener('blur', () => { keys.l = keys.r = 0; });
let pid = null, px = 0; const cv = $('c');
cv.addEventListener('pointerdown', e => { if (pid !== null) return; pid = e.pointerId; px = e.clientX; try { cv.setPointerCapture(pid); } catch (x) { /* sentetik olay */ } G.tgt = G.th; });
cv.addEventListener('pointermove', e => { if (e.pointerId !== pid || G.mode !== 'play') return; G.tgt = clamp(G.tgt + (e.clientX - px) / min(W, 520) * 3.6, G.th - 1.6, G.th + 1.6); px = e.clientX; });
for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, e => { if (e.pointerId === pid) pid = null; });
cv.addEventListener('contextmenu', e => e.preventDefault());

/* ───────── Döngü ───────── */
let q = min(devicePixelRatio || 1, 2), slowN = 0, last = 0;
function resize() { W = innerWidth; H = innerHeight; tall = W / H < .8; wide = W >= 820; renderer.setPixelRatio(q); renderer.setSize(W, H, false); camera.aspect = W / H; camera.fov = tall ? 70 : 56; camera.updateProjectionMatrix(); }
addEventListener('resize', resize);
function advance(dt) {
  if (G.mode !== 'pause') U.time.value += dt;
  if (G.mode === 'play') { const n = Math.ceil(dt / .02); for (let i = 0; i < n && G.mode === 'play'; i++) step(dt / n); hud(); }
  if (G.mode !== 'pause') { view(dt); heroPose(dt); moveBits(dt); Snd.music(mix(cam.y, 'note'), G.mode === 'play'); }
}
function frame(t) {
  requestAnimationFrame(frame); const raw = (t - last) / 1000; last = t; if (raw <= 0) return;
  // Yavaş cihazda önce çözünürlüğü, sonra gölgeleri kıs
  if (raw < .2) { slowN = clamp(slowN + (raw > .024 ? 1 : -1.5), 0, 90); if (slowN >= 90) { slowN = 0; if (q > 1) { q = max(1, q - .4); resize(); } else if (sunL.castShadow) sunL.castShadow = false; } }
  advance(min(raw, .05)); renderer.render(scene, camera);
}
if (document.fonts) document.fonts.load('40px "Lilita One"', 'Ağaç şıİ').catch(() => {});   // Türkçe harfler ilk başlıkta hazır olsun
resize(); toMenu(); cam.th = G.th; $('load').remove(); requestAnimationFrame(frame);
window.filiz = { G, live, save, start: startRun, advance, run: () => run, OBS, wrap, PR, speedAt };   // testler için
}
