/* Anneanne Geliyor! — oyun akışı. Three.js r160 çizer, GSAP canlandırır. */
{
'use strict';
const $ = id => document.getElementById(id), T = THREE, { V, nine, pelus, yuzeyler, yan, X, Z, BOY } = Salon;
const { sin, cos, PI, min, max, abs, random, floor, round, exp, hypot } = Math;
const kis = (v, a, b) => v < a ? a : v > b ? b : v, ara = (a, b, t) => a + (b - a) * t, rnd = (a, b) => a + random() * (b - a), sec = a => a[floor(random() * a.length)];
const sakin = matchMedia('(prefers-reduced-motion: reduce)').matches;

const GUN = [ // ad, boyama süresi, bakış sayısı, dikkat
  ['Pazartesi', 80, 3, 1], ['Salı', 75, 3, 1.1], ['Çarşamba', 70, 4, 1.15], ['Perşembe', 65, 4, 1.25], ['Cuma', 60, 5, 1.3], ['Cumartesi', 55, 5, 1.4], ['Pazar', 50, 6, 1.5]];
const SOZ = {
  gel: ['Kim var orada?', 'Bir ses duydum sanki…', 'Yine kim dağıttı burayı?', 'Çayı ocakta unuttum…'],
  don: ['Hımm?', 'O da ne?', 'Bir dakika…', 'Orası kıpırdadı mı?'],
  baska: ['Yok canım.', 'Toz almalı buraları.', 'Dizim başlamak üzere.', 'Gözlüğüm nerede benim?'],
  lens: ['Dur bir gözlüğümü takayım.', 'Yakından bakayım hele.'],
  git: ['Bana öyle gelmiş.', 'Yaşlılık işte…', 'Hayırdır inşallah.'],
  kiz: ['Seni gidi seni!', 'Gördüm seni!', 'Gel buraya!'],
  iska: ['Terliğime yazık!', 'Orada değilmiş…', 'Elim de alıştı.'],
};

/* ───────── Kayıt ───────── */
const KEY = 'anneanne-1', kayit = { alb: {}, hafta: null, enIyi: 0, sessiz: false, ogren: 0 };
try { Object.assign(kayit, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* ilk açılış */ }
const yaz = () => { try { localStorage.setItem(KEY, JSON.stringify(kayit)); } catch (e) { /* gizli sekme */ } };

/* ───────── Ses: hicaz gamında sazlı küçük bir müzik ───────── */
const Ses = {
  c: null, o: null, sonra: 0, n: 0, i: 3, tur: 'yok',
  uyan() { if (!this.c) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; this.c = new A(); this.o = this.c.createGain(); this.o.gain.value = kayit.sessiz ? 0 : .5; this.o.connect(this.c.destination); } if (this.c.state === 'suspended') this.c.resume().catch(() => {}); },
  sus(m) { if (this.o) this.o.gain.setTargetAtTime(m ? 0 : .5, this.c.currentTime, .03); },
  ton(f, sure = .3, g = .2, tip = 'sine', son = 0, at = 0) {
    if (!this.c || kayit.sessiz) return; const t = max(this.c.currentTime, at), o = this.c.createOscillator(), v = this.c.createGain(); o.type = tip; o.frequency.setValueAtTime(f, t); if (son) o.frequency.exponentialRampToValueAtTime(son, t + sure);
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + .008); v.gain.exponentialRampToValueAtTime(.0001, t + sure); o.connect(v); v.connect(this.o); o.start(t); o.stop(t + sure + .05);
  },
  hisir(sure = .2, g = .3, f = 900, tip = 'lowpass', at = 0) {
    if (!this.c || kayit.sessiz) return; const c = this.c, n = floor(c.sampleRate * sure), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (random() * 2 - 1) * (1 - i / n) ** 2;
    const s = c.createBufferSource(), q = c.createBiquadFilter(), v = c.createGain(); s.buffer = b; q.type = tip; q.frequency.value = f; v.gain.value = g; s.connect(q); q.connect(v); v.connect(this.o); s.start(max(c.currentTime, at));
  },
  // Sözsüz anneanne sesi
  mirilti(n = 3, kizgin) {
    if (!this.c || kayit.sessiz) return; const c = this.c; let t = c.currentTime + .02;
    for (let i = 0; i < n; i++) {
      const o = c.createOscillator(), q = c.createBiquadFilter(), v = c.createGain(), f = (kizgin ? 330 : 235) * rnd(.86, 1.16), s = rnd(.1, .2); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * rnd(.8, 1.2), t + s);
      q.type = 'bandpass'; q.Q.value = 5; q.frequency.setValueAtTime(rnd(500, 900), t); q.frequency.linearRampToValueAtTime(rnd(700, 1500), t + s); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(kizgin ? .5 : .3, t + .03); v.gain.linearRampToValueAtTime(0, t + s);
      o.connect(q); q.connect(v); v.connect(this.o); o.start(t); o.stop(t + s + .02); t += s * .95;
    }
  },
  not(i) { const h = [0, 1, 4, 5, 7, 8, 10]; return 293.66 * 2 ** ((h[((i % 7) + 7) % 7] + 12 * floor(i / 7)) / 12); },
  muzik() {
    if (!this.c || kayit.sessiz || this.c.state !== 'running' || this.tur === 'yok') return; const c = this.c, g = this.tur === 'gergin'; if (this.sonra < c.currentTime - 1) this.sonra = c.currentTime + .05;
    while (this.sonra < c.currentTime + .15) {
      const a = this.sonra, s = this.n++ % 8;
      if (g) { if (s % 4 === 0) { this.ton(s ? 1500 : 1900, .03, .06, 'square', 0, a); this.ton(this.not(-7 + (s ? 1 : 0)), .5, .1, 'triangle', 0, a); } }
      else {
        if (s === 0 || s === 3 || s === 6) this.ton(110, .16, .2, 'sine', 55, a); if (s === 2 || s === 5) this.hisir(.05, .09, 3200, 'highpass', a);
        if (random() < (s % 2 ? .45 : .85)) { this.i = kis(this.i + floor(rnd(-2, 3)), -2, 9); for (const d of [1, 1.004]) this.ton(this.not(this.i) * d, .32, .05, 'triangle', 0, a); }
      }
      this.sonra += g ? .25 : .19;
    }
  },
};

/* ───────── Sahne ───────── */
let rend; try { rend = new T.WebGLRenderer({ canvas: $('c'), antialias: true }); } catch (e) { $('yuk').textContent = 'Bu tarayıcı 3B grafikleri (WebGL) açamadı. Başka bir tarayıcıyla dener misin?'; throw e; }
rend.shadowMap.enabled = true; rend.shadowMap.type = T.PCFSoftShadowMap; rend.setClearColor('#e9d5a8');
const sahne = new T.Scene(), kam = new T.PerspectiveCamera(58, 1, .05, 60); sahne.add(Salon.oda, nine.g, pelus.g); nine.g.rotation.order = 'YXZ';
sahne.add(new T.AmbientLight('#ffe9cf', .75), new T.HemisphereLight('#fff6e6', '#b98d63', 1.35));
const isik = new T.DirectionalLight('#ffe6b8', 1.75); isik.position.set(2.6, 4.4, 3); isik.castShadow = true; isik.shadow.mapSize.set(2048, 2048); isik.shadow.bias = -.0006; isik.shadow.normalBias = .02; Object.assign(isik.shadow.camera, { left: -4.4, right: 4.4, top: 4.4, bottom: -4.4, near: .5, far: 12 });
const isik2 = new T.DirectionalLight('#dfe9ff', .8); isik2.position.set(-3, 3, -3); sahne.add(isik, isik2);

const kamD = { p: V(0, 1.75, 5), q: new T.Quaternion(), oy: 0, ox: 0, serbest: false, yaw: 0, pit: 0, vy: 0, vp: 0 };
const GOZ = V(0, 1.72, .5), mat = new T.Matrix4();
const bak = (p, h, u) => new T.Quaternion().setFromRotationMatrix(mat.lookAt(p, h, u || V(0, 1, 0)));
let kTw = null, W = 1, H = 1, dik = true, genis = false, sars = 0;
function kamera(p, h, { u, sure = 1, oy = 0, ox = 0, ease = 'power2.inOut', bitti } = {}) {
  kamD.serbest = false; if (kTw) kTw.kill(); const p0 = kamD.p.clone(), q0 = kamD.q.clone(), q1 = bak(p, h, u), a = { t: 0 }, o0 = kamD.oy, x0 = kamD.ox;
  const git = () => { kamD.p.lerpVectors(p0, p, a.t); kamD.q.slerpQuaternions(q0, q1, a.t); kamD.oy = ara(o0, oy, a.t); kamD.ox = ara(x0, ox, a.t); };
  if (!sure) { a.t = 1; git(); if (bitti) bitti(); return; }
  kTw = gsap.to(a, { t: 1, duration: sure, ease, onUpdate: git, onComplete: bitti });
}
const yp = (yaw, pit) => new T.Quaternion().setFromEuler(new T.Euler(pit, yaw, 0, 'YXZ'));
function serbest(yaw, pit, sure = 1) {   // odanın ortasında durup çevreye bakma
  if (kTw) kTw.kill(); const p0 = kamD.p.clone(), q0 = kamD.q.clone(), q1 = yp(yaw, pit), a = { t: 0 }, o0 = kamD.oy, x0 = kamD.ox; kamD.serbest = false;
  kTw = gsap.to(a, { t: 1, duration: sure, ease: 'power2.inOut', onUpdate() { kamD.p.lerpVectors(p0, GOZ, a.t); kamD.q.slerpQuaternions(q0, q1, a.t); kamD.oy = ara(o0, 0, a.t); kamD.ox = ara(x0, 0, a.t); }, onComplete() { Object.assign(kamD, { yaw, pit, vy: 0, vp: 0, serbest: true }); } });
}
const yonu = h => { const d = h.clone().sub(GOZ); return [Math.atan2(-d.x, -d.z), Math.atan2(d.y, hypot(d.x, d.z))]; };

/* Yıldız patlaması */
const yildizG = (() => { const s = new T.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? .4 : 1, a = i / 10 * PI * 2 + PI / 2; s[i ? 'lineTo' : 'moveTo'](cos(a) * r, sin(a) * r); } return new T.ShapeGeometry(s); })();
const yildizlar = Array.from({ length: 26 }, (_, i) => { const m = new T.Mesh(yildizG, new T.MeshBasicMaterial({ color: ['#ffc23d', '#fff4dc', '#ff6f7d', '#5fd3e6'][i % 4], side: T.DoubleSide })); m.visible = false; sahne.add(m); return m; }); let yi = 0;
function patla(p, n = 12, r = .7) { for (let i = 0; i < n; i++) { const m = yildizlar[yi = (yi + 1) % yildizlar.length], d = V().randomDirection().multiplyScalar(rnd(.4, 1) * r); gsap.killTweensOf([m.position, m.scale]); m.visible = true; m.position.copy(p); m.scale.setScalar(.01); m.quaternion.copy(kamD.q); gsap.to(m.position, { x: p.x + d.x, y: p.y + d.y + .15, z: p.z + d.z, duration: .7, ease: 'power3.out' }); gsap.timeline().to(m.scale, { x: .07, y: .07, z: .07, duration: .15 }).to(m.scale, { x: 0, y: 0, z: 0, duration: .5, onComplete: () => m.visible = false }); } }
const ucan = Salon.terlik(); ucan.visible = false; sahne.add(ucan);

/* ───────── Pelüşün yeri ───────── */
const Yer = { y: null, a: 0, b: 0, don: 0 }; const mb = new T.Matrix4();
function yerlestir(y, a, b, zipla) {
  Yer.y = y; Yer.a = kis(a, -y.w / 2 + .36, y.w / 2 - .36); Yer.b = kis(b, -y.h / 2 + .42, y.h / 2 - .38); const p = y.nokta(Yer.a, Yer.b, .05);
  pelus.g.quaternion.setFromRotationMatrix(mb.makeBasis(y.r, y.u, y.n)); pelus.g.rotateZ(Yer.don);
  gsap.killTweensOf(pelus.g.position); gsap.killTweensOf(pelus.g.scale); pelus.g.visible = true; pelus.g.scale.setScalar(1);
  if (zipla) { pelus.g.position.copy(p).addScaledVector(y.n, .45); gsap.to(pelus.g.position, { x: p.x, y: p.y, z: p.z, duration: .45, ease: 'bounce.out' }); gsap.fromTo(pelus.g.scale, { x: .7, y: 1.25, z: 1 }, { x: 1, y: 1, z: 1, duration: .6, ease: 'elastic.out(1,.5)' }); } else pelus.g.position.copy(p);
}
const merkez = () => Yer.y.nokta(Yer.a, Yer.b, .05);

/* ───────── Benzerlik: anneannenin gözünden her ışında boya ile arkadaki desen karşılaştırılır ───────── */
const LIN = Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
function lab(r, g, b) { r = LIN[r]; g = LIN[g]; b = LIN[b]; const l = Math.cbrt(.4122 * r + .5363 * g + .0515 * b), m = Math.cbrt(.2119 * r + .6807 * g + .1074 * b), s = Math.cbrt(.0883 * r + .2817 * g + .63 * b); return [.2105 * l + .7936 * m - .0041 * s, 1.978 * l - 2.4286 * m + .4506 * s, .0259 * l + .7828 * m - .8087 * s]; }
const isin = new T.Raycaster(), IZ = 40, nA = new Float32Array(IZ * IZ * 3), nB = new Float32Array(IZ * IZ * 3), nM = new Uint8Array(IZ * IZ);
// Anneannenin eğilip baktığı nokta
function gozNoktasi() { const y = Yer.y, c = merkez(); return y.id === 'hali' ? c.add(V(.15, 1.25, .5)) : c.addScaledVector(y.n, 1.25).addScaledVector(y.r, yon() * .3).add(V(0, .22, 0)); }
const yon = () => { const y = Yer.y, c = merkez(); return -c.dot(y.r) >= 0 ? 1 : -1; };
function olc() {
  const y = Yer.y, e = gozNoktasi(), c = merkez(), d = c.clone().sub(e).normalize(), r = V().crossVectors(d, y.u).normalize(), u = V().crossVectors(r, d), px = pelus.x.getImageData(0, 0, BOY, BOY).data, p = V(), q = V(), ham = [];
  pelus.g.updateMatrixWorld(true); nM.fill(0);
  for (let j = 0; j < IZ; j++) for (let i = 0; i < IZ; i++) {
    p.copy(c).addScaledVector(r, (i + .5) / IZ - .5).addScaledVector(u, (j + .5) / IZ - .5).sub(e).normalize(); isin.set(e, p); const h = isin.intersectObjects(pelus.parca, false)[0]; if (!h) continue;
    const k = j * IZ + i, o = (floor((1 - kis(h.uv.y, 0, .999)) * .999 * BOY) * BOY + floor(kis(h.uv.x, 0, .999) * BOY)) * 4, A = lab(px[o], px[o + 1], px[o + 2]);
    q.copy(y.m).sub(e); const t = q.dot(y.n) / p.dot(y.n); q.copy(e).addScaledVector(p, t).sub(y.m); const z = y.renk(q.dot(y.r), q.dot(y.u)), B = lab(z[0], z[1], z[2]); ham.push(z);
    nM[k] = 1; for (let s = 0; s < 3; s++) { nA[k * 3 + s] = A[s]; nB[k * 3 + s] = B[s]; }
  }
  // gözün bir bakışta seçemeyeceği ince farkları yumuşat
  let top = 0, n = 0;
  for (let j = 0; j < IZ; j++) for (let i = 0; i < IZ; i++) {
    if (!nM[j * IZ + i]) continue; const f = [0, 0, 0]; let m = 0;
    for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const x = i + a, z = j + b; if (x < 0 || z < 0 || x >= IZ || z >= IZ || !nM[z * IZ + x]) continue; const k = (z * IZ + x) * 3; m++; for (let s = 0; s < 3; s++) f[s] += nA[k + s] - nB[k + s]; }
    top += hypot(f[0] / m, f[1] / m * 1.6, f[2] / m * 1.6); n++;
  }
  const fark = n ? top / n : 1; return { fark, benz: kis(1 - max(0, fark - .015) / .34, 0, 1), ham };
}
// Arkadaki desenin başlıca renkleri
function palet(ham, n = 6) {
  const L = ham.map(c => lab(...c)), M = [L[0].slice()], uz = (a, b) => (a[0] - b[0]) ** 2 + 2.5 * ((a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);
  while (M.length < n) { let en = -1, k = 0; L.forEach((c, i) => { const d = min(...M.map(m => uz(c, m))) * (.6 + .4 * ((i * 7919) % 100) / 100); if (d > en) { en = d; k = i; } }); M.push(L[k].slice()); }
  let gr; for (let t = 0; t < 8; t++) { gr = M.map(() => [0, 0, 0, 0, 0, 0, 0]); L.forEach((c, i) => { let b = 0, e = 9; M.forEach((m, k) => { const d = uz(c, m); if (d < e) { e = d; b = k; } }); const g = gr[b]; for (let s = 0; s < 3; s++) { g[s] += c[s]; g[s + 3] += ham[i][s]; } g[6]++; }); gr.forEach((g, k) => { if (g[6]) M[k] = [g[0] / g[6], g[1] / g[6], g[2] / g[6]]; }); }
  return gr.filter(g => g[6]).sort((a, b) => b[6] - a[6]).map(g => '#' + [3, 4, 5].map(s => round(g[s] / g[6]).toString(16).padStart(2, '0')).join(''));
}
// Menüdeki örnek (ve testler) için: deseni pelüşe kopyala
function kopyala(kare = 4, yarim) {
  const y = Yer.y, x = pelus.x, co = cos(Yer.don), si = sin(Yer.don);
  for (let j = 0; j < BOY; j += kare) for (let i = 0; i < BOY; i += kare) { const u = (i + kare / 2) / BOY - .5, v = .5 - (j + kare / 2) / BOY; if (yarim && u > .02) continue; const c = y.renk(Yer.a + u * co - v * si, Yer.b + u * si + v * co); x.fillStyle = `rgb(${c})`; x.fillRect(i, j, kare, kare); }
  pelus.tex.needsUpdate = true;
}

/* ───────── Durum ───────── */
const O = { mod: 'menu', arkadas: false, tut: false, sure: 0, supe: 0, nefes: 1, benz: 0, bakiyor: false, hiz: 1 }; let H_ = null, sira = [], adim = null, adT = 0, tur = 0;
const PANEL = ['menu', 'ust', 'sec', 'boya', 'sakla', 'ver', 'sonuc', 'mola', 'album'];
function goster(...ac) { for (const p of PANEL) { const g = ac.includes(p), e = $(p); if (g && e.hidden) { e.hidden = false; const k = e.querySelector('.kart'); if (k && !sakin) gsap.fromTo(k, { y: 60, opacity: 0 }, { y: 0, opacity: 1, duration: .45, ease: 'back.out(1.5)', clearProps: 'transform,opacity' }); } else if (!g) e.hidden = true; } }
function ipucu(t) { $('ipucu').hidden = !t; $('ipucu').textContent = t || ''; }
let bTw = null; const bal = { p: null };
function balon(t, sn = 1.7, kizgin) { $('balon').textContent = t; bal.p = nine; if (bTw) bTw.kill(); bTw = gsap.timeline().set($('balon'), { opacity: 1 }).fromTo($('balon'), { scale: .4 }, { scale: 1, duration: .3, ease: 'back.out(3)' }).to($('balon'), { opacity: 0, duration: .2, delay: sn }); Ses.mirilti(kis(floor(t.length / 5), 2, 6), kizgin); }
const kalp = n => Array.from({ length: 3 }, (_, i) => `<svg width="24" height="22" viewBox="0 0 24 22" aria-hidden="true"><path d="M12 21C4 15 1 11 1 7a5.5 5.5 0 0 1 11-1.500A5.5 5.5 0 0 1 23 7c0 4-3 8-11 14z" fill="${i < n ? '#ff6078' : '#3f0a1d'}"/></svg>`).join('') + `<span style="position:absolute;clip-path:inset(50%)">${n} can</span>`;
const terlikIk = n => Array.from({ length: 3 }, (_, i) => `<svg width="17" height="30" viewBox="0 0 17 30" aria-hidden="true"><path d="M8.5 1C14 1 16 6 15 12c-.7 4-1 5-.5 9 .6 5-2 8-6 8s-6.6-3-6-8c.5-4 .2-5-.5-9C1 6 3 1 8.5 1z" fill="${i < n ? '#ffd9c9' : '#3f0a1d'}"/><path d="M1.5 9c4-3 10-3 14 0l-.7 6c-4-2.5-8.6-2.5-12.6 0z" fill="${i < n ? '#d8344a' : '#5a1730'}"/></svg>`).join('');

function menu() {
  O.mod = 'menu'; tur++; gsap.killTweensOf(nine.g.position); Ses.tur = 'normal'; O.bakiyor = false; $('mercek').hidden = true; ipucu(''); bitir3B();
  Yer.don = .12; pelus.temizle(); pelus.pozVer(3, 0); yerlestir(yuzeyler.find(y => y.id === 'koltuk'), .72, .1); kopyala(4, true); pelus.goz(true);
  nine.g.position.set(-.15, 0, -.35); nine.g.rotation.set(0, .5, 0); nine.bak = null; nine.sinir = 1; nine.yuru = 0;
  $('bHafta').textContent = kayit.hafta ? `Devam et: ${GUN[kayit.hafta.gun][0]}` : 'Bir hafta dayan'; sesIkon(); goster('menu'); menuKam(1.2);
}
function menuKam(s) { if (dik) kamera(V(2.5, 2.05, 3.7), V(-.12, 1.13, -.75), { sure: s, oy: .015 }); else kamera(V(2.3, 1.7, 2.75), V(-.15, 1.02, -.8), { sure: s, ox: genis ? -.2 : -.22 }); }
function bitir3B() { nine.g.visible = true; nine.elMesgul = false; nine.elde.visible = true; ucan.visible = false; nine.sinir = 0; nine.g.rotation.x = 0; nine.bak = null; gsap.set(nine.kol[1].rotation, { x: -.5 }); Salon.kapi.rotation.y = 0; }

/* 1. Yer seç */
function secim(ark) {
  Ses.uyan(); O.arkadas = ark; O.mod = 'sec'; tur++; O.bakiyor = false; Ses.tur = 'normal'; $('mercek').hidden = true; bitir3B(); nine.g.visible = false; pelus.g.visible = false; pelus.temizle(); pelus.goz(true); pelus.pozVer(0, 0); Yer.don = 0; Yer.y = null; $('bPoz').textContent = 'Poz: Yıldız';
  if (!ark && !kayit.hafta) { kayit.hafta = { gun: 0, can: 3, oldu: [], puan: 0 }; yaz(); } H_ = ark ? null : kayit.hafta;
  $('hSol').textContent = ark ? 'Saklanan oyuncu' : GUN[H_.gun][0]; $('hSol').classList.remove('acele'); $('hSag').hidden = ark; $('hSag').innerHTML = ark ? '' : kalp(H_.can); $('cubuk').hidden = $('goz').hidden = true; $('secAlt').hidden = true;
  $('yerler').innerHTML = ''; for (const y of yuzeyler) { const b = document.createElement('button'), c = document.createElement('canvas'); c.width = 88; c.height = 76; const k = y.id === 'duvar' ? 260 : 380; c.getContext('2d').drawImage(y.d.c, y.d.w / 2 - k / 2, y.d.h / 2 - k * .43, k, k * .86, 0, 0, 88, 76); b.append(c, y.ad); b.dataset.y = y.id; b.disabled = !!H_ && H_.oldu.includes(y.id); b.onclick = () => koy(y, rnd(-.2, .2), 0); $('yerler').append(b); }
  ipucu(H_ && H_.oldu.length ? 'Yeni bir desen seç. Anneanne eskilerini öğrendi.' : 'Saklanacağın deseni seç'); goster('ust', 'sec'); serbest(0, -.18, 1.1);
}
function koy(y, a, b) {
  if (H_ && H_.oldu.includes(y.id)) { ipucu(`${y.ad[0].toUpperCase() + y.ad.slice(1)} olmaz, anneanne orayı öğrendi`); return; }
  const yeni = Yer.y !== y; yerlestir(y, a, b, true); Ses.ton(300, .16, .2, 'triangle', 620); $('secAlt').hidden = false; ipucu('Dokunarak kaydır, sonra boyan');
  for (const e of $('yerler').children) { const s = e.dataset.y === y.id; e.setAttribute('aria-pressed', s); if (s) e.scrollIntoView({ inline: 'center', block: 'nearest', behavior: sakin ? 'auto' : 'smooth' }); }
  if (yeni) { const [q, p] = yonu(y.id === 'hali' ? merkez().add(V(0, 0, -.2)) : merkez()); let d = q - kamD.yaw; d = Math.atan2(sin(d), cos(d)); serbest(kamD.yaw + d, kis(p, -1.25, .4), .8); }
}

/* 2. Boyan */
let renk = '#ffffff', firca = 24, geri = [], sonOlc = 0, boyandi = false;
function boyama() {
  O.mod = 'boya'; O.sure = O.arkadas ? 90 : GUN[H_.gun][1]; geri = []; boyandi = false; $('mercek').hidden = true;
  const y = Yer.y, c = merkez(), alt = H < 540 ? 0 : .17, uz = dik ? 1.62 : H < 540 ? 1.25 : 1.6; kamera(c.clone().addScaledVector(y.n, uz), c, { u: y.u, sure: .9, oy: alt, ox: H < 540 ? .22 : 0 });
  const o = olc(); const P = palet(o.ham); $('renk').innerHTML = '<div id="secili"></div>'; P.forEach(r => { const b = document.createElement('button'); b.style.background = r; b.dataset.r = r; b.setAttribute('aria-label', 'Renk ' + r); b.onclick = () => renkSec(r); $('renk').append(b); });
  renkSec(P[0]); fircaSec(24); benzGoster(o.benz); ipucu(kayit.ogren < 2 ? 'Pelüşü boya. Arkadaki desene dokunursan o rengi alırsın.' : ''); goster('ust', 'boya');
}
function renkSec(r) { renk = r; $('secili').style.background = r; for (const b of $('renk').querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.r === r); if (!sakin) gsap.fromTo($('secili'), { scale: .7 }, { scale: 1, duration: .3, ease: 'back.out(3)' }); }
function fircaSec(f) { firca = f; for (const b of $('arac').querySelectorAll('[data-f]')) b.setAttribute('aria-pressed', +b.dataset.f === f); }
function benzGoster(b) { O.benz = b; const p = round(b * 100); $('yYaz').textContent = `Benzerlik %${p}`; $('yCub').style.clipPath = `inset(0 ${100 - p}% 0 0)`; }
const sakGeri = () => { geri.push(pelus.x.getImageData(0, 0, BOY, BOY)); if (geri.length > 12) geri.shift(); };
let sonUv = null;
function surt(uv) {
  const x = pelus.x, a = uv.x * BOY, b = (1 - uv.y) * BOY; x.strokeStyle = x.fillStyle = renk; x.lineWidth = firca * 2; x.lineCap = 'round';
  if (sonUv && hypot(a - sonUv[0], b - sonUv[1]) < 110) { x.beginPath(); x.moveTo(...sonUv); x.lineTo(a, b); x.stroke(); } else { x.beginPath(); x.arc(a, b, firca, 0, PI * 2); x.fill(); }
  sonUv = [a, b]; pelus.tex.needsUpdate = true; boyandi = true; sonOlc = min(sonOlc, .35);
}

/* 3. Anneanne geliyor */
const YUR = { x0: -1.65, x1: 2.25, z0: -1.4, z1: 1.9 };
function saklan() {
  O.mod = 'sakla'; tur++; if (kayit.ogren < 9) { kayit.ogren++; yaz(); } const g = GUN[H_.gun], y = Yer.y, c = merkez(), s = yon(); O.benz = olc().benz; O.supe = 0; O.nefes = 1; O.tut = false; O.oksur = 0; O.dikkat = g[3]; O.bakiyor = false; O.lens = false; pelus.goz(false); Ses.tur = 'gergin';
  const dur = y.id === 'hali' ? c.clone().add(V(s * .5, 0, -.8)) : c.clone().addScaledVector(y.n, .98).addScaledVector(y.r, s * .85); dur.set(kis(dur.x, YUR.x0, YUR.x1), 0, kis(dur.z, YUR.z0, YUR.z1));
  const orta = V(ara(-1.2, dur.x, .45), 0, ara(1.7, dur.z, .4)); if (y.id === 'hali') orta.z = min(orta.z, c.z - .1);
  nine.g.visible = true; nine.g.position.set(-2.2, 0, 3.5); nine.g.rotation.set(0, PI, 0); nine.sinir = 0; gsap.to(Salon.kapi.rotation, { y: 1.9, duration: .9, ease: 'power2.out' }); Ses.ton(180, .7, .07, 'sawtooth', 320); yan.g.visible = true;
  let kp, kh; if (y.id === 'hali') { kp = c.clone().add(V(-s * .5, dik ? 2.3 : 1.75, dik ? 2.3 : 1.9)); kh = c.clone().add(V(s * .16, .42, -.4)); }
  else { kp = c.clone().addScaledVector(y.n, dik ? 3 : 2.35).addScaledVector(y.r, -s * (dik ? .55 : .85)); kp.y = ara(c.y, 1.35, .6); kh = c.clone().addScaledVector(y.n, .45).addScaledVector(y.r, s * .33); kh.y = ara(c.y, 1.05, .6); }
  O.kp = kp; O.kh = kh; kamera(kp, kh, { sure: 1.2, oy: dik ? .02 : 0 });
  $('hSol').textContent = g[0]; $('hSol').classList.remove('acele'); $('cubuk').hidden = false; $('goz').hidden = false; ipucu(kayit.ogren < 3 ? 'Anneanne bakarken ekrana basılı tut, bakmazken bırak ve nefes al' : ''); goster('ust', 'sakla');
  sira = [['bekle', .7], ['git', orta, sec(SOZ.gel)], ['bak'], ['bos', rnd(1.4, 2)], ['git', dur]]; for (let i = 1; i < g[2]; i++) sira.push(['bak'], ['bos', rnd(1.2, 2.2)]); sira.push(['lens'], ['son']); adim = null; adT = 0; gozDurum('');
}
function gozDurum(d) { const e = $('goz'); if (e.dataset.d === d) return; e.dataset.d = d; e.className = d; const ac = d ? 1 : 0; e.innerHTML = `<svg width="34" height="24" viewBox="0 0 34 24" aria-hidden="true"><path d="${ac ? 'M1 12Q17 -7 33 12Q17 31 1 12z' : 'M2 9Q17 24 32 9'}" fill="${ac ? '#fff' : 'none'}" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>${ac ? `<circle cx="${d === 'bak' ? 17 : 25}" cy="12" r="6" fill="#3f0a1d"/>` : ''}</svg>` + ({ uyar: 'Dönüyor!', bak: 'Bakıyor!' }[d] || 'Bakmıyor'); if (d && !sakin) gsap.fromTo(e, { scale: 1.25 }, { scale: 1, duration: .3 }); }
function git(p, soz) { const g = nine.g, d = p.clone().sub(g.position).setY(0), uz = d.length(), a = Math.atan2(d.x, d.z); donus(a, .35); nine.yuru = 1; gsap.to(g.position, { x: p.x, z: p.z, duration: max(.5, uz / 1.15), ease: 'sine.inOut', onComplete: () => { nine.yuru = 0; } }); if (soz) balon(soz); return max(.5, uz / 1.15); }
function donus(a, s = .45) { let d = a - nine.g.rotation.y; d = Math.atan2(sin(d), cos(d)); gsap.to(nine.g.rotation, { y: nine.g.rotation.y + d, duration: s, ease: 'power2.out' }); }
const pelYonu = () => { const c = merkez(), g = nine.g.position; return Math.atan2(c.x - g.x, c.z - g.z); };
function sonraki() {
  adim = sira.shift(); const [k, a, b] = adim; O.bakiyor = false;
  if (k === 'bekle') adT = a;
  else if (k === 'git') { adT = git(a, b) + .15; nine.bak = null; gsap.to(nine.g.rotation, { x: 0, duration: .3 }); gozDurum(''); }
  else if (k === 'bos') { adT = a; gozDurum(''); O.bakiyor = false; nine.sinir = 0; donus(pelYonu() + sec([-1, 1]) * rnd(1.2, 1.9)); nine.bak = null; gsap.to(nine.g.rotation, { x: 0, duration: .3 }); if (random() < .5) balon(sec(SOZ.baska), 1); }
  else if (k === 'bak') { adT = .6 + rnd(1.5, 2.5); adim.uyari = .6; gozDurum('uyar'); nine.bak = merkez(); donus(pelYonu(), .6); balon(sec(SOZ.don), .9); Ses.ton(520, .12, .15, 'square', 700); }
  else if (k === 'lens') { adT = 3.7; adim.uyari = 1; gozDurum('uyar'); nine.bak = merkez(); donus(pelYonu(), .5); balon(sec(SOZ.lens), 1); }
  else if (k === 'son') kurtuldun();
}
function saklaAdim(dt) {
  adT -= dt; if (adT <= 0) { sonraki(); if (O.mod !== 'sakla') return; }
  if (adim.uyari) { adim.uyari -= dt; if (adim.uyari <= 0) {
    adim.uyari = 0; O.bakiyor = true; gozDurum('bak'); nine.sinir = .7; gsap.to(nine.g.rotation, { x: .16, duration: .4, ease: 'back.out(2)' });
    if (adim[0] === 'lens') { O.lens = true; nine.g.visible = false; $('balon').style.opacity = 0; $('mercek').hidden = false; const y = Yer.y, c = merkez(), e = gozNoktasi(); fotoCek(); kamera(e.clone().lerp(c, -.35), c, { u: y.u, sure: 0 }); kamera(e.clone().lerp(c, .22), c, { u: y.u, sure: 2.6, ease: 'sine.inOut', oy: .06 }); Ses.ton(700, .3, .15, 'sine', 1100); }
  } }
  if (O.oksur > 0) { O.oksur -= dt; if (O.oksur <= 0) O.oksur = 0; }
  const tut = O.tut && !O.oksur; O.nefes = kis(O.nefes + (tut ? -dt / 4.6 : dt / 1.5), 0, 1);
  if (O.nefes <= 0) { O.oksur = .7; O.supe += O.bakiyor ? 24 : 9; Ses.hisir(.16, .6, 1500); Ses.ton(420, .16, .25, 'square', 200); patla(merkez(), 5, .3); ipucu('Hapşu! Nefesin bitti.'); gsap.fromTo(pelus.g.scale, { x: 1.2, y: .85 }, { x: 1, y: 1, duration: .5, ease: 'elastic.out(1,.4)' }); }
  const acik = max(0, .93 - O.benz), temel = 2 + 60 * acik ** 1.6; if (O.bakiyor) O.supe += (temel * O.dikkat + (tut ? 0 : 34)) * dt; else O.supe = max(0, O.supe - 1.5 * dt);
  pelus.nefes(tut ? sin(performance.now() / 40) * .12 : .5 + .5 * sin(performance.now() / 170)); pelus.goz(!O.bakiyor && !tut);
  $('iSup').style.transform = `scaleX(${kis(O.supe / 100, 0, 1)})`; $('iNef').style.transform = `scaleX(${O.nefes})`; $('tut').classList.toggle('bas', tut); $('tut').textContent = O.oksur ? 'Hapşu!' : tut ? 'Nefesini tutuyorsun' : 'Basılı tut: nefesini tut';
  if (O.supe >= 100) yakalandin();
}
let foto = '';
function fotoCek() {   // anneannenin gözünden kare fotoğraf
  const y = Yer.y, e = gozNoktasi(), k = new T.PerspectiveCamera(48, W / H, .05, 30); if (W < H) k.fov = 2 * Math.atan(Math.tan(24 * PI / 180) * H / W) * 180 / PI; k.position.copy(e); k.quaternion.copy(bak(e, merkez(), y.u)); k.updateProjectionMatrix(); k.updateMatrixWorld();
  const g = nine.g.visible; nine.g.visible = false; duvarlar(e); rend.render(sahne, k); const c = document.createElement('canvas'), s = min(W, H) * rend.getPixelRatio(), d = rend.domElement; c.width = c.height = 260; try { c.getContext('2d').drawImage(d, (d.width - s) / 2, (d.height - s) / 2, s, s, 0, 0, 260, 260); foto = c.toDataURL('image/jpeg', .82); } catch (x) { foto = ''; } nine.g.visible = g;
}
const yuzdeYaz = () => `%${round(O.benz * 100)} ${Yer.y.ad} oldun`;
function kurtuldun() {
  O.mod = 'bitti'; O.bakiyor = false; Ses.tur = 'normal'; $('mercek').hidden = true; nine.g.visible = true; nine.sinir = 0; nine.bak = null; gsap.to(nine.g.rotation, { x: 0, duration: .3 }); kamera(O.kp, O.kh, { sure: .7, oy: dik ? .12 : 0, ox: genis ? -.2 : 0 }); $('cubuk').hidden = $('goz').hidden = true; ipucu(''); goster();
  const t = tur; balon(sec(SOZ.git), 1.6); pelus.goz(true); pelus.nefes(0); [0, 2, 4, 7].forEach((n, i) => gsap.delayedCall(i * .1, () => Ses.ton(Ses.not(n + 2), .4, .16, 'triangle')));
  gsap.delayedCall(.9, () => { if (tur !== t) return; git(V(-2.1, 0, 2.2)); patla(merkez(), 14); gsap.to(pelus.ic.rotation, { z: PI * 2, duration: .7, ease: 'back.out(1.4)', onComplete: () => pelus.ic.rotation.z = 0 }); });
  const p = round(O.benz * 100), puan = p * 10 + round((100 - min(100, O.supe)) * 3), id = Yer.y.id, eski = kayit.alb[id]; H_.puan += puan; H_.oldu.push(id); H_.gun++; if (!eski || p > eski.p) kayit.alb[id] = { p, f: foto };
  const son = H_.gun >= GUN.length, top = H_.puan; if (son) { kayit.enIyi = max(kayit.enIyi, top); kayit.hafta = null; } yaz();
  gsap.delayedCall(2.1, () => { if (tur !== t) return; sonuc(son ? 'Bir hafta dayandın!' : 'Terlikten kurtuldun', son ? `Anneanne pes etti, sana börek açıyor. Haftalık puanın ${top}, en iyi haftan ${kayit.enIyi}.` : p >= 85 ? 'Seni eşyadan ayıramadı.' : 'Biraz şüphelendi ama gidip çayına baktı.', [[puan, 'puan'], [top, 'hafta toplamı'], [`${H_.oldu.length}/7`, 'gün']], son ? 'Yeni haftaya başla' : `${GUN[H_.gun][0]} gününe geç`, () => secim(false)); });
}
function vur(basla, hedef, sonra) {   // terlik fırlatma
  ucan.visible = true; ucan.position.copy(basla); ucan.rotation.set(0, 0, 0); const a = { t: 0 }, tepe = max(basla.y, hedef.y) + .35, orta = basla.clone().lerp(hedef, .5).setY(tepe); Ses.hisir(.35, .35, 1400, 'bandpass');
  gsap.to(ucan.rotation, { x: PI * 5, z: PI * 2, duration: .5, ease: 'none' });
  gsap.to(a, { t: 1, duration: .5, ease: 'power1.in', onUpdate() { const t = a.t, s = 1 - t; ucan.position.set(0, 0, 0).addScaledVector(basla, s * s).addScaledVector(orta, 2 * s * t).addScaledVector(hedef, t * t); }, onComplete() { Ses.hisir(.12, .9, 1000); Ses.ton(150, .18, .5, 'sine', 60); if (!sakin) sars = .5; sonra(); gsap.to(ucan.position, { y: .05, duration: .6, ease: 'bounce.out' }); gsap.to(ucan.rotation, { x: PI * 6, duration: .5 }); } });
}
function dusur() { const c = merkez(), y = Yer.y; pelus.goz(false); pelus.nefes(0); gsap.timeline().to(pelus.g.scale, { x: 1.45, y: .6, duration: .09 }).to(pelus.g.scale, { x: 1, y: 1, duration: .5, ease: 'elastic.out(1,.4)' }); if (y.id !== 'hali') { gsap.to(pelus.g.position, { x: c.x + y.n.x * .35, z: c.z + y.n.z * .35, duration: .5 }); gsap.to(pelus.g.position, { y: y.id === 'koltuk' || y.id === 'battaniye' ? .75 : .42, duration: .8, ease: 'bounce.out' }); } else gsap.to(pelus.g.position, { y: .4, duration: .25, yoyo: true, repeat: 1, ease: 'power2.out' }); }
function yakalandin() {
  O.mod = 'bitti'; O.bakiyor = false; Ses.tur = 'yok'; if (!O.lens) fotoCek(); $('mercek').hidden = true; nine.g.visible = true; nine.yuru = 0; gsap.killTweensOf(nine.g.position); nine.bak = merkez(); nine.sinir = 1; donus(pelYonu(), .2); $('cubuk').hidden = $('goz').hidden = true; ipucu(''); goster(); kamera(O.kp, O.kh, { sure: .35, oy: dik ? .12 : 0, ox: genis ? -.2 : 0 }); pelus.goz(true); balon(sec(SOZ.kiz), 1.4, true);
  const t = tur; nine.elMesgul = true; gsap.timeline().to(nine.kol[1].rotation, { x: -2.9, duration: .45, ease: 'back.out(2)' }, .35).to(nine.kol[1].rotation, { x: -1.1, duration: .14, ease: 'power3.in' }, 1.05).add(() => { if (tur !== t) return; nine.elde.visible = false; const p = nine.elde.getWorldPosition(V()); vur(p, merkez(), () => { patla(merkez(), 20, .9); dusur(); }); }, 1.13);
  H_.can--; const bit = H_.can <= 0, top = H_.puan, gun = GUN[H_.gun][0], oldu = H_.oldu.length; if (bit) { kayit.enIyi = max(kayit.enIyi, top); kayit.hafta = null; } yaz(); const neden = O.benz < .6 ? 'Rengin arkandaki desene pek benzemedi.' : O.benz < .78 ? 'Fena boyanmadın ama desenin çizgilerini de ekle.' : 'Boyan iyiydi, bakarken kıpırdadın.';
  gsap.delayedCall(3, () => { if (tur !== t) return; sonuc(bit ? 'Hafta bitti' : 'Terlik geldi!', neden + (bit ? ` ${gun} gününe kadar dayandın, en iyi haftan ${kayit.enIyi} puan.` : ''), [[top, 'puan'], [bit ? 0 : H_.can, 'can kaldı'], [`${oldu}/7`, 'gün']], bit ? 'Yeni haftaya başla' : `${gun} gününü tekrar dene`, () => secim(false)); });
}
let devam = null;
function sonuc(b, y, r, d, f) { $('sBas').textContent = b; $('sYaz').textContent = y; $('sRak').innerHTML = r.map(([a, c]) => `<div><b>${a}</b>${c}</div>`).join(''); $('foto').hidden = !foto; $('fImg').src = foto; $('fYaz').textContent = yuzdeYaz(); $('bDevam').textContent = d; devam = f; goster('sonuc'); }

/* Arkadaş modu */
const skor = { s: 0, a: 0 };
function verEkran() { O.mod = 'ver'; O.benz = olc().benz; fotoCek(); $('vBas').textContent = 'Telefonu arkadaşına ver'; $('vYaz').textContent = 'Arkadaşın şimdi anneanne. 3 terliği ve 60 saniyesi var. Sürükleyerek etrafa bakar, şüphelendiği yere dokunup terliği atar.'; $('bVer').textContent = 'Ben anneanneyim, başla'; goster('ver'); }
function aramaBasla() { O.mod = 'ara'; tur++; O.sure = 60; O.terlik = 3; O.atiyor = false; pelus.goz(false); pelus.nefes(0); nine.g.visible = false; Ses.tur = 'gergin'; const [q] = yonu(merkez()); serbest(q + PI + rnd(-.6, .6), -.12, .01); $('hSag').hidden = false; $('hSag').innerHTML = terlikIk(3); ipucu('Pelüşü bul, dokun ve terliği at'); goster('ust'); O.kik = [38, 18]; }
function terlikAt(x, y) {
  if (O.atiyor || !O.terlik) return; const b = isinAt(x, y).intersectObjects([...pelus.parca, Salon.oda], true).find(h => h.object.visible); if (!b) return;
  O.atiyor = true; O.terlik--; $('hSag').innerHTML = terlikIk(O.terlik); const buldu = pelus.parca.includes(b.object), t = tur; const el = V(.25, -.3, -.4).applyQuaternion(kamD.q).add(kamD.p);
  vur(el, b.point, () => { if (tur !== t) return; if (buldu) { patla(merkez(), 20, .8); dusur(); aramaBitti(true); return; } patla(b.point, 4, .25); ipucu(sec(SOZ.iska)); Ses.mirilti(3); O.atiyor = false; if (!O.terlik) aramaBitti(false); });
}
function aramaBitti(b) {
  if (O.mod !== 'ara') return; O.mod = 'bitti'; const t = tur, gec = round(60 - O.sure); Ses.tur = 'normal'; ipucu(''); b ? skor.a++ : skor.s++; const c = merkez(), y = Yer.y;
  kamera(c.clone().addScaledVector(y.n, 1.7), c, { u: y.u, sure: 1.1, oy: dik ? .2 : 0, ox: genis ? -.2 : 0 }); pelus.goz(true); if (!b) { patla(c, 16); [0, 2, 4, 7].forEach((n, i) => gsap.delayedCall(i * .1, () => Ses.ton(Ses.not(n + 2), .4, .16, 'triangle'))); }
  gsap.delayedCall(1.7, () => { if (tur !== t) return; sonuc(b ? 'Anneanne buldu!' : 'Saklanan kazandı!', b ? `${gec} saniyede, ${3 - O.terlik}. terlikle.` : 'Anneanne koca salonda bulamadı.', [[skor.s, 'saklanan'], [skor.a, 'anneanne']], 'Yeni tur, rolleri değişin', () => secim(true)); });
}

/* ───────── Girdi ───────── */
const cv = $('c'), fare = new T.Vector2(); let pid = null, bx = 0, by = 0, sx = 0, sy = 0, surer = false, boyuyor = false;
function isinAt(x, y) { fare.set(x / W * 2 - 1, 1 - y / H * 2); isin.setFromCamera(fare, kam); return isin; }
addEventListener('pointerdown', e => { if (O.mod === 'sakla' && !e.target.closest('button')) { O.tut = true; Ses.uyan(); } });
for (const n of ['pointerup', 'pointercancel', 'blur']) addEventListener(n, () => { O.tut = false; });
cv.addEventListener('pointerdown', e => {
  if (pid !== null) return; pid = e.pointerId; bx = sx = e.clientX; by = sy = e.clientY; surer = false; boyuyor = false; try { cv.setPointerCapture(pid); } catch (x) { /* sentetik */ }
  if (O.mod === 'boya') { const r = isinAt(bx, by), h = r.intersectObjects(pelus.parca, false)[0]; if (h) { sakGeri(); sonUv = null; boyuyor = true; surt(h.uv); } else { const g = r.intersectObjects(yuzeyler.map(y => y.mesh), false)[0]; if (g) { const y = g.object.userData.y, d = g.point.clone().sub(y.m), c = y.renk(d.dot(y.r), d.dot(y.u)); renkSec('#' + c.map(v => v.toString(16).padStart(2, '0')).join('')); Ses.ton(700, .08, .12, 'triangle'); } } }
});
cv.addEventListener('pointermove', e => {
  if (e.pointerId !== pid) return; const dx = e.clientX - sx, dy = e.clientY - sy; if (hypot(e.clientX - bx, e.clientY - by) > 8) surer = true;
  if (boyuyor && O.mod === 'boya') { for (const o of (e.getCoalescedEvents ? e.getCoalescedEvents() : [e]).concat(e)) { const h = isinAt(o.clientX, o.clientY).intersectObjects(pelus.parca, false)[0]; if (h) surt(h.uv); else sonUv = null; } }
  else if ((O.mod === 'sec' || O.mod === 'ara') && kamD.serbest && surer) { const k = 1.5 / min(W, H); kamD.yaw += dx * k; kamD.pit = kis(kamD.pit + dy * k, -1.3, .8); kamD.vy = dx * k * 40; }
  sx = e.clientX; sy = e.clientY;
});
const birak = e => {
  if (e.pointerId !== pid) return; pid = null; if (boyuyor) { boyuyor = false; sonOlc = 0; return; } if (surer || e.type === 'pointercancel') return;
  if (O.mod === 'sec') { const g = isinAt(e.clientX, e.clientY).intersectObjects(yuzeyler.map(y => y.mesh), false)[0]; if (g) { const y = g.object.userData.y, d = g.point.clone().sub(y.m); koy(y, d.dot(y.r), d.dot(y.u)); } } else if (O.mod === 'ara') terlikAt(e.clientX, e.clientY);
}; cv.addEventListener('pointerup', birak); cv.addEventListener('pointercancel', birak); cv.addEventListener('contextmenu', e => e.preventDefault());
const tus = new Set(); addEventListener('keydown', e => { if (e.code === 'Space' && O.mod === 'sakla') { O.tut = true; e.preventDefault(); } if (e.code.startsWith('Arrow')) tus.add(e.code); if (e.code === 'Escape') O.mod === 'mola' ? surdur() : mola(); if (e.code === 'KeyZ' && (e.ctrlKey || e.metaKey) && O.mod === 'boya') $('bGeri').click(); }); addEventListener('keyup', e => { if (e.code === 'Space') O.tut = false; tus.delete(e.code); });

/* ───────── Düğmeler ───────── */
function sesIkon() { $('bSes').innerHTML = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.500v5h3.500L12 18.500v-13L7.5 9.500z" fill="currentColor"/>${kayit.sessiz ? '<path d="M16 9.500l5 5m0-5l-5 5"/>' : '<path d="M15.5 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>'}</svg>`; $('bSes').setAttribute('aria-pressed', !kayit.sessiz); }
$('bHafta').onclick = () => secim(false); $('bArk').onclick = () => { skor.s = skor.a = 0; secim(true); };
$('bSes').onclick = () => { kayit.sessiz = !kayit.sessiz; Ses.uyan(); Ses.sus(kayit.sessiz); yaz(); sesIkon(); };
$('bAlb').onclick = () => { Ses.uyan(); $('resim').innerHTML = yuzeyler.map(y => { const a = kayit.alb[y.id]; return `<div>${a ? (a.f ? `<img src="${a.f}" alt="">` : '<span>✓</span>') : '<span>?</span>'}${a ? '%' + a.p + ' ' : ''}${y.ad}</div>`; }).join(''); goster('album'); }; $('bAlbK').onclick = () => goster('menu');
$('bPoz').onclick = () => { const i = (pelus.poz + 1) % pelus.POZ.length; pelus.pozVer(i); $('bPoz').textContent = 'Poz: ' + pelus.POZ[i][0]; Ses.ton(440 + i * 60, .12, .15, 'triangle'); };
$('bDon').onclick = () => { Yer.don += PI / 6; yerlestir(Yer.y, Yer.a, Yer.b); Ses.ton(500, .1, .12, 'triangle'); };
$('bYer').onclick = boyama;
$('arac').onclick = e => { const b = e.target.closest('[data-f]'); if (b) fircaSec(+b.dataset.f); };
$('bDol').onclick = () => { sakGeri(); pelus.x.fillStyle = renk; pelus.x.fillRect(0, 0, BOY, BOY); pelus.tex.needsUpdate = true; boyandi = true; sonOlc = 0; Ses.ton(260, .2, .2, 'sine', 520); };
$('bGeri').onclick = () => { const g = geri.pop(); if (g) { pelus.x.putImageData(g, 0, 0); pelus.tex.needsUpdate = true; sonOlc = 0; } };
const hazir = () => { if (O.mod !== 'boya') return; pid = null; boyuyor = false; O.arkadas ? verEkran() : saklan(); }; $('bHazir').onclick = hazir;
$('bVer').onclick = aramaBasla; $('bDevam').onclick = () => devam && devam(); $('bMenu').onclick = $('bCik').onclick = () => { gsap.globalTimeline.resume(); menu(); };
let onceki = null; function mola() { if (!['sec', 'boya', 'sakla', 'ara'].includes(O.mod)) return; onceki = [O.mod, PANEL.filter(p => !$(p).hidden)]; O.mod = 'mola'; O.tut = false; gsap.globalTimeline.pause(); $('mola').hidden = false; for (const p of ['sec', 'boya', 'sakla']) $(p).hidden = true; }
function surdur() { if (O.mod !== 'mola') return; O.mod = onceki[0]; gsap.globalTimeline.resume(); goster(...onceki[1]); } $('bMola').onclick = mola; $('bSur').onclick = surdur;
document.addEventListener('visibilitychange', () => { if (document.hidden) { mola(); if (Ses.c) Ses.c.suspend(); } else if (Ses.c) Ses.c.resume().catch(() => {}); });
nine.adimSes = () => { Ses.hisir(.12, .22, 1300, 'bandpass'); };

/* ───────── Döngü ───────── */
let oran = min(devicePixelRatio || 1, 2), yavas = 0;
function boyut() { W = innerWidth; H = innerHeight; dik = W / H < .85; genis = W >= 820; rend.setPixelRatio(oran); rend.setSize(W, H, false); kam.aspect = W / H; kam.fov = dik ? 68 : 52; kam.updateProjectionMatrix(); if (O.mod === 'menu') menuKam(0); }
addEventListener('resize', boyut);
function duvarlar(p) { yan.k.visible = p.z > -Z; yan.g.visible = p.z < Z; yan.d.visible = p.x < X; yan.b.visible = p.x > -X; }
const bp = V(); let sonSn = -1;
function kare(dt) {
  if (O.mod === 'boya' || O.mod === 'ara') {
    O.sure -= dt; const s = max(0, Math.ceil(O.sure)); if (s !== sonSn) { sonSn = s; $('hSol').textContent = `${floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; $('hSol').classList.toggle('acele', s <= 10); if (s <= 10 && s) Ses.ton(900, .05, .1, 'square'); }
    if (O.mod === 'boya') { sonOlc -= dt; if (sonOlc <= 0 && boyandi) { sonOlc = 9; benzGoster(olc().benz); if (O.benz > .5) ipucu(''); } if (O.sure <= 0) hazir(); }
    else { if (O.kik.length && O.sure < O.kik[0]) { O.kik.shift(); [0, 1, 2].forEach(i => gsap.delayedCall(i * .13, () => Ses.ton(900 + i * 120, .1, .12, 'sine', 700))); ipucu('Kıkırdadı! Sağa sola iyi bak'); gsap.fromTo(pelus.ic.rotation, { z: .09 }, { z: 0, duration: 1.4, ease: 'elastic.out(1,.15)' }); } if (O.sure <= 0) aramaBitti(false); }
  }
  if (O.mod === 'sakla') saklaAdim(dt);
  if (kamD.serbest) { if (pid === null) { kamD.yaw += kamD.vy * dt; kamD.vy *= exp(-dt * 6); } const k = 1.4 * dt; if (tus.has('ArrowLeft')) kamD.yaw += k; if (tus.has('ArrowRight')) kamD.yaw -= k; if (tus.has('ArrowUp')) kamD.pit = min(.8, kamD.pit + k); if (tus.has('ArrowDown')) kamD.pit = max(-1.3, kamD.pit - k); kamD.q.copy(yp(kamD.yaw, kamD.pit)); kamD.p.copy(GOZ); }
  nine.guncelle(dt);
}
function ciz(dt) {
  kam.position.copy(kamD.p); kam.quaternion.copy(kamD.q); if (sars > 0) { sars -= dt * 1.6; kam.position.add(V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(max(0, sars) * .09)); }
  if (abs(kamD.oy) + abs(kamD.ox) > .001) kam.setViewOffset(W, H, kamD.ox * W, kamD.oy * H, W, H); else kam.clearViewOffset(); duvarlar(kam.position); rend.render(sahne, kam);
  if (+$('balon').style.opacity > 0) { nine.bas.getWorldPosition(bp); bp.y += .3; bp.project(kam); const w = $('balon').offsetWidth, h = $('balon').offsetHeight; $('balon').style.left = kis((bp.x + 1) / 2 * W - w / 2, 10, W - w - 10) + 'px'; $('balon').style.top = kis((1 - bp.y) / 2 * H - h - 12, 8, H - h - 10) + 'px'; }
  Ses.muzik();
}
boyut(); menu(); menuKam(0); $('yuk').remove();
gsap.ticker.add((t, ms) => {
  const h = ms / 1000; if (h < .2) { yavas = kis(yavas + (h > .026 ? 1 : -1.5), 0, 90); if (yavas >= 90) { yavas = 0; if (oran > 1) { oran = max(1, oran - .4); boyut(); } else if (isik.castShadow) isik.castShadow = false; } }
  const dt = min(h, .05) * O.hiz; if (O.mod !== 'mola') kare(dt); ciz(dt);
});
window.oyun = { O, Yer, kayit, olc, kopyala, saklan, yerlestir, boyama, secim, koy, pelus, nine, yuzeyler, kamD, hizla(k) { O.hiz = k; gsap.globalTimeline.timeScale(k); }, merkezEkran() { const v = merkez().project(kam); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; } };   // testler için
}
