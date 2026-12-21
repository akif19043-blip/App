/* Mahalle Potası — oyun akışı. Three.js r160 çizer, GSAP canlandırır, fizik.js topu yürütür. */
{
'use strict';
const $ = id => document.getElementById(id), T = THREE, S = Sahne, F = Fizik, { V } = S;
const { sin, cos, PI, min, max, abs, random, floor, round, exp, hypot, sign } = Math;
const kis = (v, a, b) => v < a ? a : v > b ? b : v, ara = (a, b, t) => a + (b - a) * t, rnd = (a, b) => a + random() * (b - a), sec = a => a[floor(random() * a.length)];
const gaus = () => Math.sqrt(-2 * Math.log(1 - random())) * cos(2 * PI * random()), sakin = matchMedia('(prefers-reduced-motion: reduce)').matches;
const EL = 1.45;                                    // topun elden çıktığı yükseklik

/* ───────── Kayıt ───────── */
const KEY = 'pota-1', kayit = { en: 0, yil: [], top: 'klasik', sessiz: false, sayi: 0 };
try { Object.assign(kayit, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* ilk açılış */ }
const yaz = () => { try { localStorage.setItem(KEY, JSON.stringify(kayit)); } catch (e) { /* gizli sekme */ } };
const yildizTop = () => kayit.yil.reduce((a, b) => a + (b || 0), 0);

/* ───────── Ses ───────── */
const Ses = {
  c: null, o: null, sonra: 0, n: 0,
  uyan() { if (!this.c) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; this.c = new A(); this.o = this.c.createGain(); this.o.gain.value = kayit.sessiz ? 0 : .55; this.o.connect(this.c.destination); } if (this.c.state === 'suspended') this.c.resume().catch(() => {}); },
  sus(m) { if (this.o) this.o.gain.setTargetAtTime(m ? 0 : .55, this.c.currentTime, .03); },
  ton(f, sure = .3, g = .2, tip = 'sine', son = 0, at = 0) { if (!this.c || kayit.sessiz) return; const t = max(this.c.currentTime, at), o = this.c.createOscillator(), v = this.c.createGain(); o.type = tip; o.frequency.setValueAtTime(f, t); if (son) o.frequency.exponentialRampToValueAtTime(son, t + sure); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + .004); v.gain.exponentialRampToValueAtTime(.0001, t + sure); o.connect(v); v.connect(this.o); o.start(t); o.stop(t + sure + .05); },
  hisir(sure = .2, g = .3, f = 900, tip = 'lowpass', at = 0, q = 1) { if (!this.c || kayit.sessiz) return; const c = this.c, n = floor(c.sampleRate * sure), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (random() * 2 - 1) * (1 - i / n) ** 2; const s = c.createBufferSource(), k = c.createBiquadFilter(), v = c.createGain(); s.buffer = b; k.type = tip; k.frequency.value = f; k.Q.value = q; v.gain.value = g; s.connect(k); k.connect(v); v.connect(this.o); s.start(max(c.currentTime, at)); },
  olay(ad, k) {
    const g = min(1, k / 7);
    if (ad === 'yer') { this.ton(125, .13, .5 * g, 'sine', 62); this.hisir(.04, .2 * g, 700); }
    else if (ad === 'cember') { for (const f of [523, 847, 1319, 1873]) this.ton(f * rnd(.99, 1.01), .35, .09 * g + .015, 'sine'); this.hisir(.03, .3 * g, 3000, 'highpass'); }
    else if (ad === 'pano') { this.ton(190, .12, .42 * g, 'triangle', 120); this.hisir(.06, .35 * g, 1200); }
    else if (ad === 'basket') { this.hisir(.32, .55, 3400, 'bandpass', 0, .8); }
    else if (ad === 'tel') { this.hisir(.3, .22, 2600, 'bandpass', 0, 4); }
    else if (ad === 'teneke') { for (const f of [210, 333, 512]) this.ton(f, .3, .12 * g, 'square', f * .9); }
    else if (ad === 'lastik') this.ton(95, .2, .5 * g, 'sine', 60); else if (ad === 'bez') this.hisir(.18, .35, 600); else if (ad === 'gecti') this.ton(660, .2, .15, 'triangle', 990);
  },
  seyirci(sevinc) { if (!this.c || kayit.sessiz) return; const t = this.c.currentTime; if (sevinc) { this.hisir(.9, .3, 1100, 'bandpass', t, .7); for (let i = 0; i < 5; i++) { const f = rnd(420, 760); this.ton(f, rnd(.35, .6), .035, 'sawtooth', f * rnd(1.1, 1.35), t + rnd(0, .12)); } } else for (let i = 0; i < 3; i++) { const f = rnd(300, 420); this.ton(f, .55, .035, 'sawtooth', f * .62, t + rnd(0, .1)); } },
  ritim(hiz) {    // davul, bas ve küçük bir ezgi
    if (!this.c || kayit.sessiz || this.c.state !== 'running') return; const c = this.c, d = (hiz ? .148 : .163), bas = [55, 55, 65.4, 49], ez = [440, 523, 587, 659, 784]; if (this.sonra < c.currentTime - 1) this.sonra = c.currentTime + .05;
    while (this.sonra < c.currentTime + .15) { const a = this.sonra, s = this.n++ % 16, b = floor(this.n / 16) % 4; if ([0, 6, 10].includes(s)) this.ton(120, .16, .3, 'sine', 42, a); if (s === 4 || s === 12) { this.hisir(.11, .16, 1900, 'bandpass', a, .8); } if (s % 2 === 0) this.hisir(.025, .05, 7500, 'highpass', a); if ([0, 3, 6, 11].includes(s)) this.ton(bas[b] * (s === 11 ? 1.5 : 1), .22, .16, 'triangle', 0, a); if (random() < .17) this.ton(sec(ez), .18, .028, 'square', 0, a); this.sonra += d; }
  },
};

/* ───────── Sahne ───────── */
let rend; try { rend = new T.WebGLRenderer({ canvas: $('c'), antialias: true, powerPreference: 'high-performance' }); } catch (e) { $('yuk').textContent = 'Bu tarayıcı 3B grafikleri (WebGL) açamadı. Başka bir tarayıcıyla dener misin?'; throw e; }
rend.shadowMap.enabled = true; rend.shadowMap.type = T.PCFSoftShadowMap; const sahne = new T.Scene(), kam = new T.PerspectiveCamera(60, 1, .05, 400); sahne.add(S.kok); sahne.fog = new T.Fog('#d5ebea', 34, 120); S.hv.sis = sahne.fog.color; S.hava('gun', 0);
let W = 1, H = 1, dik = true, genis = false, oran = min(devicePixelRatio || 1, 2), sars = 0;
const K = { p: V(4, 2.4, 9), h: V(0, 2.4, 0), u: V(0, 1, 0), ox: 0, zum: 1 }; let kTw = null;
function kamera(p, h, sure = .8, { ox = 0, u } = {}) { if (kTw) kTw.kill(); const p0 = K.p.clone(), h0 = K.h.clone(), u0 = K.u.clone(), u1 = u || V(0, 1, 0), o0 = K.ox, a = { t: 0 }; const git = () => { K.p.lerpVectors(p0, p, a.t); K.h.lerpVectors(h0, h, a.t); K.u.lerpVectors(u0, u1, a.t).normalize(); K.ox = ara(o0, ox, a.t); }; if (!sure) { a.t = 1; git(); return; } kTw = gsap.to(a, { t: 1, duration: sure, ease: 'power2.inOut', onUpdate: git }); }
function atisKam(p, sure = .7) {   // topun arkasından, pota ve top birlikte görünecek şekilde
  const d = hypot(p[0], p[2]), bx = p[0] / d, bz = p[2] / d, yk = p[1] > 3, g = yk ? 2.3 : dik ? 2.5 : 2.6, k = V(p[0] + bx * g, p[1] + (yk ? 2.6 : .62), p[2] + bz * g), a = V(...p).sub(k).normalize(), b = V(0, 3.15, 0).sub(k).normalize(); kamera(k, k.clone().addScaledVector(a.multiplyScalar(dik ? .52 : .47).add(b.multiplyScalar(.5)).normalize(), 6), sure);
  const y = S.korkuluk; y.visible = yk; if (yk) { y.position.set(p[0] - bx * .55, p[1] - EL, p[2] - bz * .55); y.rotation.y = Math.atan2(bx, bz); }
}

/* İz, yıldız ve nişan noktaları */
const IZ = 90, iz = Array.from({ length: IZ }, () => ({ l: 0, p: V(), s: .1, a: 0 })), izM = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), new T.MeshBasicMaterial({ transparent: true, opacity: .8 }), IZ); let izi = 0; izM.frustumCulled = false; izM.instanceColor = new T.InstancedBufferAttribute(new Float32Array(IZ * 3), 3); sahne.add(izM);
const KN = 110, konf = Array.from({ length: KN }, () => ({ l: 0, p: V(), v: V(), r: 0 })), konM = new T.InstancedMesh(new T.PlaneGeometry(.09, .055), new T.MeshBasicMaterial({ side: T.DoubleSide }), KN); let koi = 0; konM.frustumCulled = false; konM.instanceColor = new T.InstancedBufferAttribute(new Float32Array(KN * 3), 3); sahne.add(konM);
const RENK = ['#ffc93c', '#ee5a34', '#fff3d6', '#28b3b0', '#4f8fd1'].map(c => new T.Color(c));
function konfeti(p, n, g = 3) { for (let i = 0; i < n; i++) { const k = konf[koi]; k.l = k.m = rnd(.8, 1.7); k.p.copy(p); k.v.set(rnd(-1, 1), rnd(-.1, 1.2), rnd(-1, 1)).multiplyScalar(g * rnd(.5, 1)); k.r = rnd(0, 9); konM.setColorAt(koi, sec(RENK)); koi = (koi + 1) % KN; } konM.instanceColor.needsUpdate = true; }
const NN = 22, noktaM = new T.InstancedMesh(new T.SphereGeometry(1, 10, 8), new T.MeshBasicMaterial({ color: '#fff3d6', transparent: true, opacity: .92 }), NN); noktaM.frustumCulled = false; noktaM.visible = false; sahne.add(noktaM);
const isaret = new T.Group(); { const m = new T.MeshBasicMaterial({ color: '#ffc93c' }), a = new T.Mesh(new T.RingGeometry(.42, .56, 40).rotateX(-PI / 2), m), b = new T.Mesh(new T.CircleGeometry(.16, 24).rotateX(-PI / 2), m); a.position.y = b.position.y = .03; isaret.add(a, b); isaret.visible = false; sahne.add(isaret); }
const o3 = new T.Object3D(), c3 = new T.Color();

/* ───────── Durum ───────── */
const G = { mod: 'menu', t: 0, akis: 1, atabilir: false, bekle: 0, yer: [0, EL, 4.2], cz: null, seri: 0, skor: 0, sure: 0, basket: 0, kalan: 0, kosul: null, hizX: 1 };
let dunya = F.dunya(), toplar = [], elde = null, tur = 0, bol = 0, E = null, nisan = null, kayma = 0;
const PANEL = ['hud', 'menu', 'yerSec', 'esekSec', 'turSec', 'topSec', 'mola', 'son'];
function goster(...ac) { for (const p of PANEL) { const e = $(p), g = ac.includes(p); if (g && e.hidden) { e.hidden = false; const k = e.querySelector('.kart'); if (k && !sakin) gsap.fromTo(k, { y: 50, opacity: 0 }, { y: 0, opacity: 1, duration: .35, ease: 'back.out(1.4)', clearProps: 'transform,opacity' }); } else if (!g) e.hidden = true; } }
const not = t => { $('not').hidden = !t; $('not').textContent = t || ''; };
function laf(t, sari, sn = .75) { const e = $('lafi'); e.textContent = t; e.className = sari ? 'sari' : ''; gsap.killTweensOf(e); gsap.timeline().set(e, { opacity: 1, y: 0 }).fromTo(e, { scale: sakin ? 1 : .5 }, { scale: 1, duration: .28, ease: 'back.out(2.6)' }).to(e, { opacity: 0, y: sakin ? 0 : -30, duration: .25, delay: sn }); }
const topTur = () => S.TOP.find(t => t.id === kayit.top) || S.TOP[0];

function yeniTop() {   // ele yeni top gelir
  if (elde) sahne.remove(elde.m); const m = S.topYap(topTur()); sahne.add(m); elde = { m, d: 0 }; m.position.set(...G.yer); m.rotation.set(.3, 0, .2); gsap.from(m.scale, { x: .01, y: .01, z: .01, duration: .28, ease: 'back.out(2.5)' }); G.atabilir = true;
}
function yerDegis(p, sure = .7) { G.yer = p; const b = Bolumler[bol], i = G.mod === 'tur' && b.hazir ? b.yer.findIndex(q => abs(q[0] - p[0]) < .01 && abs(q[1] - p[2]) < .01) : -1; G.cz = i >= 0 ? b.hazir[i] : F.coz(p, F.dunya({ engel: dunya.engel.filter(e => !e.hiz), ruzgar: dunya.ruzgar }), G.kosul); atisKam(p, sure); if (elde) gsap.to(elde.m.position, { x: p[0], y: p[1], z: p[2], duration: sure, ease: 'power2.inOut' }); }
function temizle() { tur++; for (const t of toplar) sahne.remove(t.m); toplar = []; if (elde) { sahne.remove(elde.m); elde = null; } nisan = null; noktaM.visible = false; $('guc').hidden = true; isaret.visible = false; G.akis = 1; K.zum = 1; gsap.killTweensOf(G); gsap.killTweensOf(K); G.atabilir = false; G.seri = 0; ipucu(false); S.korkuluk.visible = false; dunya = F.dunya(); S.engelKur([]); G.kosul = null; S.pota.position.set(0, 0, 0); $('esek').hidden = true; }

/* Nişan: ekran çekişi hız ve sapmaya döner. İdeale yakınsa hafifçe düzeltilir. */
const HIZ0 = 3.4, HIZ1 = 9.6;
function nisanAl(dx, dy) {
  const g = kis(dy / (H * .42), 0, 1.12), c = G.cz; let v = HIZ0 + HIZ1 * g, a = sign(dx) * abs(kis(dx / (min(W, 560) * .5), -1.2, 1.2)) ** 1.15 * .42; const e = (v - c.v) / c.v, pn = G.mod === 'tur' && bol < 2 ? .075 : .055, tam = abs(e) < pn;
  if (tam) v = c.v * (1.003 + e * .2); if (!dunya.pota) { const f = a - c.a, w = dunya.ruzgar ? .04 : .06; if (abs(f) < w) a = c.a + f * .2; } return { v, a, th: c.th, g, tam };
}
function onune(n) {   // pota kayıyorsa, topun ineceği andaki yerine doğru hafifçe düzelt
  if (!dunya.pota) return n; const vy = n.v * sin(n.th), T0 = (vy + Math.sqrt(max(0, vy * vy - 19.62 * (F.Y - G.yer[1])))) / 9.81, c = dunya.pota(G.t + T0), [x, , z] = G.yer, d = hypot(x, z), ux = -x / d, uz = -z / d, hx = c.x - x, hz = c.z - z, h = Math.atan2(hz * ux - hx * uz, hx * ux + hz * uz), f = n.a - h; if (abs(f) < .075) n.a = h + f * .35; n.v *= ara(1, hypot(hx, hz) / d, .5); return n;
}
function noktaCiz() {
  const n = nisan; if (!n || n.g < .1) { noktaM.visible = false; return; } noktaM.visible = true; const kolay = G.mod === 'tur' && bol < 2, oranU = kolay ? .8 : G.mod === 'tur' ? .5 : .55, b = F.atis(G.yer, n.v, n.th, n.a), T0 = 2 * b.vy / 9.81 * oranU, d = dunya;
  for (let i = 0; i < NN; i++) { const t = T0 * (i + 1 + (G.t * 3) % 1) / (NN + 1); o3.position.set(b.x + b.vx * t + d.ruzgar * t * t / 2, b.y + b.vy * t - 4.905 * t * t, b.z + b.vz * t); o3.scale.setScalar(ara(.042, .016, i / NN)); o3.updateMatrix(); noktaM.setMatrixAt(i, o3.matrix); } noktaM.instanceMatrix.needsUpdate = true; noktaM.material.color.set(n.tam && kolay ? '#ffc93c' : '#fff3d6');
}
function at(n, oyuncu) {
  if (!elde) return; const m = elde.m; gsap.killTweensOf([m.position, m.scale]); m.scale.setScalar(1); elde = null; G.atabilir = false; const b = F.atis(G.yer, n.v, n.th, n.a), t = { m, b, t0: G.t, ates: G.seri >= 3 && G.mod === 'sure', w: V(-rnd(9, 13), rnd(-1, 1), 0).applyAxisAngle(V(0, 1, 0), Math.atan2(G.yer[0], G.yer[2])), uzak: hypot(G.yer[0], G.yer[2]), yer: G.yer, oyuncu, omur: 0 };
  // Atışın sonunu önceden hesapla: kritik basketlerde ağır çekim için
  const s = F.dene(G.yer, n.v, n.th, n.a, dunya, G.t); t.girer = F.kabul(s, G.kosul); t.agir = t.girer && !sakin && ((G.mod === 'tur' && G.basket === Bolumler[bol].hedef - 1) || (G.mod !== 'sure' && t.uzak > 8.5) || (E && (E.harf[0] === 3 || E.harf[1] === 3)));
  toplar.push(t); Ses.hisir(.16, .22, 1500, 'bandpass'); nisan = null; noktaM.visible = false; $('guc').hidden = true; if (G.mod === 'tur') { G.kalan--; hud(); }
  if (G.mod === 'sure') G.bekle = .32; else if (G.mod === 'tur' && G.kalan > 0) G.bekle = .55;
}
let ipT = null; function ipucu(ac) { const e = $('ipucu'); if (ipT) { ipT.kill(); ipT = null; } e.toggleAttribute('hidden', !ac); if (ac) ipT = gsap.timeline({ repeat: -1, repeatDelay: .4 }).fromTo(e, { y: 0, opacity: 0 }, { opacity: 1, duration: .25 }).to(e, { y: -H * .2, duration: .75, ease: 'power2.inOut' }).to(e, { opacity: 0, duration: .25 }); }

/* ───────── Atış sonucu ───────── */
function sonuclandi(t, girdi) {
  t.bitti = true; const p = V(S.pota.position.x, 2.7, 0);
  if (girdi) { kayit.sayi++; S.agSavur(); Ses.seyirci(true); Insan.sevin(t.b.deliksiz ? 1.5 : 1); if (!sakin) sars = .12; }
  if (G.mod === 'sure') {
    if (girdi) { G.seri++; const kat = G.seri >= 4 ? 2 : 1, s = (t.uzak >= 6.75 ? 3 : 2) * kat + (t.b.deliksiz ? 1 : 0); G.skor += s; G.basket++; konfeti(p, t.b.deliksiz ? 26 : 12); G.seri === 3 ? laf('Alev aldın! x2', true) : laf(`${t.b.deliksiz ? 'Deliksiz' : t.b.pano ? 'Panyadan' : 'Basket'} +${s}`, t.b.deliksiz, .4); if (G.seri === 3) Ses.ton(300, .5, .2, 'sawtooth', 1200); kayma = 1; }
    else { if (G.seri >= 3) laf('Alev söndü', false, .4); G.seri = 0; if (!t.b.cember && !t.b.pano) Ses.seyirci(false); } hud();
  } else if (G.mod === 'tur') {
    const B = Bolumler[bol]; if (girdi && G.basket < B.hedef) { G.basket++; konfeti(p, t.b.deliksiz ? 34 : 18); laf(t.b.deliksiz ? 'Deliksiz!' : t.b.lastik ? 'Lastikten geçti!' : t.b.pano ? 'Panyadan!' : 'Basket!', t.b.deliksiz, .5); hud(); if (G.basket >= B.hedef) return bolumBitti(true); kayma = 1; }
    else if (!girdi) { Insan.uzul(); if (t.b.sayi) laf(B.kosul === 'panya' ? 'Panyaya çarpmadı' : 'Lastikten geçmedi', false, .7); else laf(t.b.cember ? 'Çemberden döndü' : t.b.pano ? 'Panyadan sekti' : t.b.lastikC ? 'Lastiğe takıldı' : 'Hava!', false, .4); }
    if (G.kalan <= 0 && !toplar.some(x => !x.bitti) && G.basket < B.hedef) bolumBitti(false);
  } else if (E) esekSonuc(girdi, t);
}
const olay = t => (ad, k, e) => { if (t.demo && ad !== 'basket') return; if (G.mod !== 'menu') Ses.olay(ad, k); if (ad === 'basket') { S.agSavur(); if (t.demo) Insan.sevin(); } if (e && e.ad === 'lastik') t.b.lastikC = true; };

/* ───────── 60 saniye ───────── */
function sure60() {
  temizle(); Object.assign(G, { mod: 'sure', skor: 0, sure: 60, basket: 0, seri: 0 }); G.kosul = null; const t0 = G.t; S.hava('gun'); goster('hud'); not('Topu tut, yukarı çek, bırak'); dunya = F.dunya({ pota: t => { const k = kis((t - t0 - 32) / 6, 0, 1) * .95, f = .95, s = t - t0; return { x: sin(s * f) * k, z: 0, vx: cos(s * f) * k * f, vz: 0 }; } });
  yerDegis([0, EL, 4.2], .8); yeniTop(); hud(); if (!kayit.sayi) ipucu(true); Ses.ton(880, .25, .2, 'square');
}
function sureYeri() { const s = G.skor, d = rnd(3, 3.8 + min(4.4, s * .11)), a = rnd(-1.15, 1.15); return [sin(a) * d, EL, cos(a) * d]; }
function sureBitti() { const t = tur; G.mod = 'bitti'; G.atabilir = false; if (elde) { sahne.remove(elde.m); elde = null; } nisan = null; noktaM.visible = false; $('guc').hidden = true; Ses.ton(220, .9, .35, 'square'); laf('Süre doldu', true, 1); const rek = G.skor > kayit.en; if (rek) kayit.en = G.skor; yaz(); if (rek) { konfeti(V(0, 3.4, 1), 70, 4); Insan.sevin(2); } gsap.delayedCall(1.5, () => { if (tur !== t) return; bitis(rek ? 'Yeni rekor!' : 'Süre doldu', null, rek ? 'Mahallenin en iyisi sensin.' : `Rekorun ${kayit.en}. Üst üste üç basketten sonra sayılar ikiye katlanır.`, [[G.skor, 'sayı'], [G.basket, 'basket'], [kayit.en, 'rekor']], null, null, sure60); }); }

/* ───────── Mahalle turu ───────── */
function bolum(i) {
  temizle(); bol = i; const B = Bolumler[i]; Object.assign(G, { mod: 'tur', basket: 0, kalan: B.top, kosul: B.kosul || null }); const t0 = G.t; dunya = F.dunya({ engel: B.engel || [], ruzgar: B.ruzgar || 0, pota: B.pota ? t => B.pota(t - t0) : null }); S.engelKur(B.engel); S.hava(B.isik); goster('hud'); not(B.not); yerDegis(yerAl(0), 1); yeniTop(); hud(); if (!kayit.sayi) ipucu(true); laf(`${i + 1}. ${B.ad}`, true, 1.1);
}
const yerAl = i => { const y = Bolumler[bol].yer, q = y[i % y.length]; return [q[0], EL + (q[2] || 0), q[1]]; };
function bolumBitti(ok) {
  const t = tur, B = Bolumler[bol], iska = B.top - G.kalan - G.basket, y = ok ? iska <= 1 ? 3 : iska <= 3 ? 2 : 1 : 0; G.mod = 'bitti'; G.atabilir = false; if (elde) { sahne.remove(elde.m); elde = null; } nisan = null; noktaM.visible = false; not('');
  if (ok) { kayit.yil[bol] = max(kayit.yil[bol] || 0, y); konfeti(V(S.pota.position.x, 3.4, .6), 80, 4.2); Insan.sevin(2); [523, 659, 784, 1047].forEach((f, i) => gsap.delayedCall(i * .11, () => Ses.ton(f, .4, .16, 'triangle'))); } else Insan.uzul(); yaz(); const sonB = bol === Bolumler.length - 1, i = bol;
  gsap.delayedCall(ok ? 1.5 : 1, () => { if (tur !== t) return; bitis(ok ? (sonB ? 'Mahallenin kralı!' : 'Bölüm geçildi') : 'Olmadı', ok ? y : 0, ok ? (iska ? `${iska} top kaçırdın.` : 'Hiç top kaçırmadın.') : `${G.basket} basket attın, ${B.hedef} gerekiyordu. ${B.not}`, null, ok ? (sonB ? 'Bölümlere dön' : `Sıradaki: ${Bolumler[i + 1].ad}`) : null, ok ? (sonB ? turEkran : () => bolum(i + 1)) : null, () => bolum(i)); });
}

/* ───────── Eşek ───────── */
function esekBasla(pc) { temizle(); G.mod = 'esek'; E = { pc, ad: pc ? ['Sen', 'Bilgisayar'] : ['1. oyuncu', '2. oyuncu'], harf: [0, 0], lider: random() < .5 ? 0 : 1, sira: 0, faz: 'sec', yer: [0, EL, 4.2] }; S.hava('aksam'); esekSec(); }
function esekHud() { $('esek').hidden = false; $('esek').innerHTML = [0, 1].map(i => `<div class="${E.sira === i ? 'on' : ''}">${E.ad[i]}<p>${[...'EŞEK'].map((h, k) => k < E.harf[i] ? `<b>${h}</b>` : `<span>${h}</span>`).join('')}</p></div>`).join(''); $('hSol').hidden = $('hOrta').hidden = true; }
function esekSec() {   // öndeki oyuncu yer seçer
  E.faz = 'sec'; E.sira = E.lider; G.atabilir = false; if (elde) { sahne.remove(elde.m); elde = null; } esekHud(); const pc = E.pc && E.lider === 1; kamera(V(0, dik ? 15.5 : 17, dik ? 3.5 : 4.3), V(0, 0, dik ? 3.5 : 4.3), .9, { u: V(0, 0, -1) }); isaret.visible = true; isaretKoy(E.yer[0], E.yer[2]); laf(pc ? 'Bilgisayar seçiyor' : E.pc ? 'Sıra sende' : `${E.ad[E.lider]}`, true, .9);
  if (pc) { goster('hud'); const t = tur, a = rnd(-1.2, 1.2), d = rnd(2.8, 7.6); gsap.delayedCall(1.3, () => { if (tur !== t) return; isaretKoy(sin(a) * d, cos(a) * d); Ses.ton(500, .12, .15, 'triangle'); }); gsap.delayedCall(2.4, () => tur === t && esekAt()); } else { goster('hud', 'yerSec'); not('Sahada atacağın yere dokun'); }
}
function isaretKoy(x, z) { x = kis(x, -6.6, 6.6); z = kis(z, 1.1, 11); const d = hypot(x, z); if (d < 2) { x *= 2 / d; z *= 2 / d; } E.yer = [x, EL, z]; gsap.to(isaret.position, { x, z, duration: .25, ease: 'power2.out' }); if (E.faz === 'sec' && !(E.pc && E.lider === 1)) not(`${hypot(x, z).toFixed(1).replace('.', ',')} metre`); }
function esekAt() { if (E.faz !== 'sec' && E.faz !== 'takip') return; E.faz = E.faz === 'sec' ? 'lider' : 'takipAt'; isaret.visible = false; goster('hud'); esekHud(); yerDegis(E.yer, .9); yeniTop(); const pc = E.pc && E.sira === 1; not(pc ? 'Bilgisayar atıyor' : E.pc ? 'Sen at' : `${E.ad[E.sira]} atıyor`); if (pc) { G.atabilir = false; const t = tur; gsap.delayedCall(1.7, () => { if (tur !== t || !elde) return; const c = G.cz, z = .009 + E.harf[0] * .0005; at({ v: c.v * (1.003 + gaus() * z), a: c.a + gaus() * z * 1.4, th: c.th }, 1); }); } }
function esekSonuc(girdi, t) {
  const s = E.sira, k = 1 - s, tr = tur; if (girdi) { konfeti(V(0, 2.8, 0), 20); laf(t.b.deliksiz ? 'Deliksiz!' : t.b.pano ? 'Panyadan!' : 'Basket!', t.b.deliksiz, .5); } else Insan.uzul();
  const sonra = (sn, f) => gsap.delayedCall(sn, () => tur === tr && f());
  if (E.faz === 'lider') { if (girdi) sonra(1.2, () => { E.sira = k; E.faz = 'takip'; laf(E.pc ? (k ? 'Bilgisayarın sırası' : 'Şimdi sen at') : `${E.ad[k]}`, true, .8); esekAt(); }); else { laf('Kaçtı, sıra değişti', false, .7); sonra(1.3, () => { E.lider = k; esekSec(); }); } }
  else if (girdi) sonra(1.2, esekSec);
  else { E.harf[s]++; Ses.seyirci(false); [233, 185].forEach((f, i) => gsap.delayedCall(i * .18, () => Ses.ton(f, .3, .2, 'sawtooth'))); laf('EŞEK'.slice(0, E.harf[s]), false, 1); esekHud(); if (E.harf[s] >= 4) { G.mod = 'bitti'; sonra(1.6, () => { const pc = E.pc, kz = E.ad[k]; if (!pc || k === 0) { konfeti(V(0, 3.2, 1), 80, 4); Insan.sevin(2); } bitis(pc ? (k === 0 ? 'Kazandın!' : 'Eşek oldun') : `${kz} kazandı`, null, pc ? (k === 0 ? 'Bilgisayar eşek oldu.' : 'Bir daha dene, uzaktan at ki zorlansın.') : `${E.ad[s]} eşek oldu.`, null, null, null, () => esekBasla(pc)); }); } else sonra(1.7, esekSec); }
}

/* ───────── Menü ve sonuç ───────── */
const yil = (d, b = 26) => `<svg width="${b}" height="${b}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.500l3.2 6.8 7.3.9-5.4 5.1 1.4 7.300L12 18l-6.5 3.6 1.4-7.300L1.5 9.200l7.3-.9z" fill="${d ? '#ffc93c' : '#c9b98d'}" stroke="${d ? '#b9770a' : '#a89768'}" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
let devam = null, tekrar = null;
function bitis(b, y, m, r, d, f, tk) { $('sBas').textContent = b; $('sYil').hidden = y === null; $('sYil').innerHTML = y === null ? '' : [1, 2, 3].map(i => yil(i <= y, 44)).join(''); $('sYaz').textContent = m; $('sRak').hidden = !r; $('sRak').innerHTML = (r || []).map(([a, c]) => `<div><b>${a}</b>${c}</div>`).join(''); tekrar = tk; devam = f || tk; $('bDev').textContent = d || 'Tekrar oyna'; $('bTek').hidden = !f; goster('son'); if (y && !sakin) gsap.from('#sYil svg', { scale: 0, rotation: -90, transformOrigin: '50% 50%', duration: .5, stagger: .14, ease: 'back.out(2.5)', delay: .2 }); }
let demoT = 0;
function menu() { temizle(); E = null; G.mod = 'menu'; S.hava('gun'); $('hSol').hidden = $('hOrta').hidden = false; not(''); $('m60').textContent = kayit.en ? `Rekor ${kayit.en}` : ''; $('mTur').innerHTML = `${yil(1, 19)} ${yildizTop()}/${Bolumler.length * 3}`; sesIkon(); goster('menu'); menuKam(1.1); demoT = .6; }
function menuKam(s) { if (dik) kamera(V(2.5, 1.55, 6.6), V(-.15, 2.35, 0), s); else kamera(V(3, 1.7, 6.2), V(-.2, 2.55, 0), s, { ox: genis ? -.2 : -.24 }); }
function demo() { const a = rnd(-1, 1), d = rnd(3.5, 6), p = [sin(a) * d, EL, cos(a) * d], c = F.coz(p, dunya), m = S.topYap(topTur()); m.position.set(...p); sahne.add(m); toplar.push({ m, b: F.atis(p, c.v * (random() < .8 ? 1.003 : 1.03), c.th, 0), t0: G.t, w: V(-11, 0, 0), omur: 0, demo: true, bitti: true }); demoT = 2.4; }
function hud() {
  $('hSol').hidden = $('hOrta').hidden = false; if (G.mod === 'sure') { $('hSol').textContent = G.skor; $('hSol').classList.toggle('sicak', G.seri >= 3); }
  else if (G.mod === 'tur') { const B = Bolumler[bol]; $('hSol').classList.remove('sicak'); $('hSol').textContent = `${G.basket}/${B.hedef}`; $('hOrta').className = 'tab'; $('hOrta').innerHTML = `<div id="top" role="img" aria-label="${G.kalan} top kaldı">${Array.from({ length: B.top }, (_, i) => `<i class="${i < G.kalan ? '' : 'yok'}"></i>`).join('')}</div>`; }
}
function turEkran() { if (G.mod !== 'menu') menu(); $('bol').innerHTML = Bolumler.map((b, i) => { const ac = !i || kayit.yil[i - 1]; return `<button data-i="${i}" ${ac ? '' : 'disabled'} aria-label="${i + 1}. bölüm, ${b.ad}${ac ? '' : ', kilitli'}">${i + 1}<span>${[1, 2, 3].map(k => yil((kayit.yil[i] || 0) >= k, 17)).join('')}</span></button>`; }).join(''); goster('turSec'); }
function topEkran() {
  const y = yildizTop(); $('tNot').textContent = `Mahalle turunda topladığın yıldızlarla açılır. Şu an ${y} yıldızın var.`; $('topl').innerHTML = S.TOP.map(t => `<button data-t="${t.id}" aria-pressed="${t.id === topTur().id}"><canvas width="124" height="124"></canvas>${t.ad}<small>${y >= t.y ? (t.id === topTur().id ? 'Seçili' : 'Seç') : yil(1, 15) + t.y}</small></button>`).join('');
  $('topl').querySelectorAll('canvas').forEach((c, i) => { const x = c.getContext('2d'), t = S.TOP[i], s = t.tex.image; x.save(); x.beginPath(); x.arc(62, 62, 58, 0, 7); x.clip(); for (let k = 0; k < 116; k++) { const v = (k - 58) / 58, w = 58 * Math.sqrt(1 - v * v); x.drawImage(s, 0, (Math.asin(v) / PI + .5) * 254, 256, 1.5, 62 - w, 4 + k, w * 2, 1.6); } const g = x.createRadialGradient(44, 38, 6, 62, 62, 60); g.addColorStop(0, 'rgba(255,255,255,.4)'); g.addColorStop(.45, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,.42)'); x.fillStyle = g; x.fillRect(0, 0, 124, 124); x.restore(); if (y < t.y) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(243,223,174,.62)'; x.fillRect(0, 0, 124, 124); } }); goster('topSec');
}
function sesIkon() { $('bSes').innerHTML = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.500v5h3.500L12 18.500v-13L7.5 9.500z" fill="currentColor"/>${kayit.sessiz ? '<path d="M16 9.500l5 5m0-5l-5 5"/>' : '<path d="M15.5 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>'}</svg>`; $('bSes').setAttribute('aria-pressed', !kayit.sessiz); }
$('b60').onclick = () => { Ses.uyan(); sure60(); }; $('bTur').onclick = () => { Ses.uyan(); turEkran(); }; $('bEsek').onclick = () => { Ses.uyan(); goster('esekSec'); }; $('bTop').onclick = () => { Ses.uyan(); topEkran(); };
$('bE2').onclick = () => esekBasla(false); $('bE1').onclick = () => esekBasla(true); $('bEg').onclick = $('bTg').onclick = $('bOg').onclick = $('bMenu').onclick = () => G.mod === 'menu' ? goster('menu') : menu(); $('bYer').onclick = () => { if (E && E.faz === 'sec') esekAt(); };
$('bol').onclick = e => { const b = e.target.closest('button'); if (b && !b.disabled) bolum(+b.dataset.i); };
$('topl').onclick = e => { const b = e.target.closest('button'); if (!b) return; const t = S.TOP.find(x => x.id === b.dataset.t); if (yildizTop() < t.y) { $('tNot').textContent = `${t.ad} için ${t.y - yildizTop()} yıldız daha topla.`; return; } kayit.top = t.id; yaz(); topEkran(); Ses.olay('yer', 6); };
$('bSes').onclick = () => { kayit.sessiz = !kayit.sessiz; Ses.uyan(); Ses.sus(kayit.sessiz); yaz(); sesIkon(); }; $('bDev').onclick = () => devam && devam(); $('bTek').onclick = () => tekrar && tekrar();
let once = null; function mola() { if (!['sure', 'tur', 'esek'].includes(G.mod)) return; once = [G.mod, PANEL.filter(p => !$(p).hidden)]; G.mod = 'mola'; nisan = null; noktaM.visible = false; $('guc').hidden = true; gsap.globalTimeline.pause(); $('mola').hidden = false; $('yerSec').hidden = true; }
function cik() { gsap.globalTimeline.resume(); G.mod = once ? once[0] : 'menu'; } function surdur() { if (G.mod !== 'mola') return; cik(); goster(...once[1]); }
$('bMola').onclick = mola; $('bSur').onclick = surdur; $('bCik').onclick = () => { cik(); menu(); }; $('bBas').onclick = () => { cik(); G.mod === 'sure' ? sure60() : G.mod === 'tur' ? bolum(bol) : esekBasla(E.pc); };
document.addEventListener('visibilitychange', () => { if (document.hidden) { mola(); if (Ses.c) Ses.c.suspend(); } else if (Ses.c) Ses.c.resume().catch(() => {}); });
addEventListener('keydown', e => { if (e.code === 'Escape' || e.code === 'KeyP') G.mod === 'mola' ? surdur() : mola(); });

/* ───────── Girdi ───────── */
const cv = $('c'); let pid = null, x0 = 0, y0 = 0; const isin = new T.Raycaster(), yerD = new T.Plane(V(0, 1, 0), 0);
cv.addEventListener('pointerdown', e => {
  Ses.uyan(); if (pid !== null) return; pid = e.pointerId; x0 = e.clientX; y0 = e.clientY; try { cv.setPointerCapture(pid); } catch (x) { /* sentetik */ }
  if (G.mod === 'esek' && E.faz === 'sec' && !(E.pc && E.lider === 1)) { isin.setFromCamera(new T.Vector2(x0 / W * 2 - 1, 1 - y0 / H * 2), kam); const p = isin.ray.intersectPlane(yerD, V()); if (p) { isaretKoy(p.x, p.z); Ses.ton(500, .1, .12, 'triangle'); } }
});
cv.addEventListener('pointermove', e => { if (e.pointerId !== pid || !elde || !G.atabilir) return; if (ipT) ipucu(false); nisan = nisanAl(e.clientX - x0, y0 - e.clientY); $('guc').hidden = nisan.g < .06; $('guc').firstElementChild.style.transform = `scaleX(${min(1, nisan.g)})`; });
for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, e => { if (e.pointerId !== pid) return; pid = null; const a = nisan; nisan = null; noktaM.visible = false; $('guc').hidden = true; if (n === 'pointerup' && a && a.g >= .1 && G.atabilir && elde) { if (G.mod === 'sure' || (G.mod === 'tur' && G.basket === 0 && bol > 1)) not(''); ipucu(false); at(onune(a), 0); } });
cv.addEventListener('contextmenu', e => e.preventDefault());

/* ───────── Döngü ───────── */
function boyut() { W = innerWidth; H = innerHeight; dik = W / H < .85; genis = W >= 820; rend.setPixelRatio(oran); rend.setSize(W, H, false); kam.aspect = W / H; kam.updateProjectionMatrix(); if (G.mod === 'menu') menuKam(0); else if (elde) atisKam(G.yer, 0); }
addEventListener('resize', boyut); let artik = 0, saniye = -1; const eksen = V(), dq = new T.Quaternion();
function ilerle(ham) {
  const dt = ham * G.akis; artik += dt; let n = floor(artik / F.DT); artik -= n * F.DT;
  for (let i = 0; i < n; i++) { for (const t of toplar) { const gir = t.b.sayi, yr = t.b.yer; F.adim(t.b, dunya, G.t, t.ol ||= olay(t)); if (!t.bitti) { if (!gir && t.b.sayi) sonuclandi(t, F.kabul(t.b, G.kosul)); else if (!yr && t.b.yer) sonuclandi(t, false); } } G.t += F.DT; }
  if (dunya.pota) { const c = dunya.pota(G.t); S.pota.position.set(c.x, 0, c.z); } S.engelGuncelle(G.t); S.agGuncelle(min(dt, .033), toplar.map(t => t.b).filter(b => b.y > 2.3 && b.y < 3.4));
  for (let i = toplar.length - 1; i >= 0; i--) {
    const t = toplar[i], b = t.b, m = t.m; m.position.set(b.x, b.y, b.z); if (b.yer || b.cember) { eksen.set(b.vz, 0, -b.vx); t.w.lerp(eksen.multiplyScalar(1 / F.r), min(1, dt * 6)); } const wl = t.w.length(); if (wl > .01) { dq.setFromAxisAngle(eksen.copy(t.w).divideScalar(wl), wl * dt); m.quaternion.premultiply(dq); }
    if (!t.bitti || t.demo) { t.iz = (t.iz || 0) + dt; if (t.iz > (t.ates ? .012 : .035) && !b.yer && !b.sayi) { t.iz = 0; const z = iz[izi]; z.l = z.m = t.ates ? .5 : .32; z.p.copy(m.position); if (t.ates) z.p.add(V(rnd(-.06, .06), rnd(-.06, .06), rnd(-.06, .06))); z.s = t.ates ? .125 : .055; izM.setColorAt(izi, t.ates ? c3.set(sec(['#ff5a1f', '#ffc93c', '#ff8a2a'])) : c3.set('#fff3d6')); izM.instanceColor.needsUpdate = true; izi = (izi + 1) % IZ; } }
    if (t.agir && !t.yavas && b.vy < 0 && b.y < F.Y + 1.25 && hypot(b.x - S.pota.position.x, b.z) < 1.5) { t.yavas = true; gsap.to(G, { akis: .28, duration: .12 }); gsap.to(K, { zum: 1.5, duration: .5, ease: 'power2.out' }); } if (t.yavas && !t.cozuldu && (b.sayi || b.yer)) { t.cozuldu = true; gsap.to(G, { akis: 1, duration: .5, delay: .25 }); gsap.to(K, { zum: 1, duration: .7, delay: .4 }); }
    if (b.yer || b.sayi) { t.omur += dt; if (t.omur > 2.2) m.scale.setScalar(max(.001, 1 - (t.omur - 2.2) * 3)); if (t.omur > 2.55) { sahne.remove(m); toplar.splice(i, 1); } }
  }
  if (G.mod === 'sure') { G.sure -= dt; const s = max(0, Math.ceil(G.sure)); if (s !== saniye) { saniye = s; $('hOrta').textContent = s; $('hOrta').className = 'tab' + (s <= 10 ? ' sicak' : ''); if (s && s <= 5) Ses.ton(880, .07, .16, 'square'); if (s === 27) laf('Pota kaçıyor!', true, .8); } if (G.sure <= 0) { G.atabilir = false; if (elde) { sahne.remove(elde.m); elde = null; nisan = null; noktaM.visible = false; $('guc').hidden = true; } if (!toplar.some(t => !t.bitti)) sureBitti(); } }
  if ((G.mod === 'sure' && G.sure > 0) || G.mod === 'tur') { if (kayma && !nisan) { if (G.mod === 'sure') { kayma = 0; yerDegis(sureYeri(), .45); } else if (!toplar.some(t => !t.bitti)) { kayma = 0; if (Bolumler[bol].yer.length > 1) yerDegis(yerAl(G.basket), .6); } } if (!elde && (G.bekle -= dt) <= 0 && (G.mod === 'sure' || G.kalan > 0)) yeniTop(); }
  if (G.mod === 'menu' && (demoT -= dt) <= 0) demo();
  if (elde) { const g = nisan ? nisan.g : 0; elde.d = ara(elde.d, g, 1 - exp(-ham * 14)); if (!gsap.isTweening(elde.m.position)) elde.m.position.set(G.yer[0] + G.yer[0] / 60 * elde.d, G.yer[1] - elde.d * .1 + sin(G.t * 2.4) * .012, G.yer[2] * (1 + elde.d * .022)); elde.m.rotation.x -= ham * (.6 + elde.d * 5); }
  noktaCiz(); if (isaret.visible) isaret.children[0].scale.setScalar(1 + sin(G.t * 5) * .08);
  for (let i = 0; i < IZ; i++) { const z = iz[i]; z.l = max(0, z.l - dt); o3.position.copy(z.p); o3.scale.setScalar(z.l > 0 ? z.s * z.l / z.m : 0); o3.quaternion.identity(); o3.updateMatrix(); izM.setMatrixAt(i, o3.matrix); } izM.instanceMatrix.needsUpdate = true;
  for (let i = 0; i < KN; i++) { const k = konf[i]; if (k.l > 0) { k.l -= dt; k.v.y -= 4.5 * dt; k.v.multiplyScalar(1 - 1.4 * dt); k.p.addScaledVector(k.v, dt); } o3.position.copy(k.p); o3.rotation.set(k.r + k.l * 7, k.r * 2 + k.l * 4, k.r); o3.scale.setScalar(k.l > 0 ? min(1, k.l * 3) : 0); o3.updateMatrix(); konM.setMatrixAt(i, o3.matrix); } konM.instanceMatrix.needsUpdate = true;
  S.guncelle(G.t, dt, dunya.ruzgar); { const u = toplar.length ? toplar[toplar.length - 1] : null; Insan.guncelle(dt, u && u.omur < .8 ? u.m.position : elde ? elde.m.position : d9.set(0, 2, 7)); for (const t of toplar) Insan.carp(t.b, F.r); } Ses.ritim(G.mod === 'sure');
}
function ciz(dt) {
  kam.position.copy(K.p); kam.up.copy(K.u); if (sars > 0) { sars -= dt; kam.position.add(V(rnd(-1, 1), rnd(-1, 1), 0).multiplyScalar(max(0, sars) * .12)); }
  const y = toplar.length && !toplar[toplar.length - 1].demo && !toplar[toplar.length - 1].bitti ? toplar[toplar.length - 1] : null; hedefK.lerp(y && G.mod !== 'sure' ? d9.set(0, kis((y.b.y - 3) * .22, 0, 1.1), 0) : d9.set(0, 0, 0), 1 - exp(-dt * 5)); kam.lookAt(d9.copy(K.h).add(hedefK));
  const f = (dik ? 63 : 50) / K.zum; if (abs(kam.fov - f) > .01) { kam.fov = f; kam.updateProjectionMatrix(); } if (abs(K.ox) > .001) kam.setViewOffset(W, H, K.ox * W, 0, W, H); else if (kam.view && kam.view.enabled) kam.clearViewOffset(); rend.render(sahne, kam);
}
const hedefK = V(), d9 = V(); let yavasN = 0; boyut(); menu(); menuKam(0); $('yuk').remove(); if (document.fonts) document.fonts.load('40px Bungee', 'MAHLEPOTSIBK').then(S.yaziYenile).catch(() => {});
gsap.ticker.add((t, ms) => { const h = ms / 1000; if (h < .2) { yavasN = kis(yavasN + (h > .026 ? 1 : -1.5), 0, 90); if (yavasN >= 90) { yavasN = 0; if (oran > 1) { oran = max(1, oran - .4); boyut(); } else if (rend.shadowMap.enabled) { rend.shadowMap.enabled = false; sahne.traverse(o => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; }); } } } const dt = min(h, .05) * G.hizX; if (G.mod !== 'mola') for (let k = dt; k > 0; k -= .05) ilerle(min(k, .05)); ciz(min(h, .05)); });
window.potaOyun = { rend, kamera, G, kayit, at, bolum, sure60, esekBasla, menu, toplar: () => toplar, E: () => E, elde: () => elde, dunya: () => dunya, nisanAl, hizla(k) { G.hizX = k; gsap.globalTimeline.timeScale(k); } };   // testler için
}
