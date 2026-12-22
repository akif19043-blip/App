/* Pota Kahramanları — maçın kendisi. Çizimden bağımsızdır: tick() ile ilerler, olanları M.olay listesine yazar.
   Saha: x yan, z boy ekseni. 0. takım z = -PZ'deki potaya, 1. takım z = +PZ'dekine atar.
   M.kolay (0-1): oyuncuya verilen yardım. 0 iken herkes eşit şartlarda oynar. */
const Mac = (() => {
  'use strict';
  const { sin, cos, PI, min, max, abs, hypot, atan2, floor } = Math;
  const SAHA = { x: 8.6, z: 14 }, RY = 3.05, PZ = 12.5, UC = 7, DT = 1 / 60, YER = 12.5, IDEAL = .78, METRE = .8, SAAT = 18;
  const kis = (v, a, b) => v < a ? a : v > b ? b : v, uz = (a, b) => hypot(a.x - b.x, a.z - b.z), yonu = (a, b) => atan2(b.x - a.x, b.z - a.z), pota = t => ({ x: 0, z: t ? PZ : -PZ });
  const acFark = (a, b) => atan2(sin(a - b), cos(a - b));
  const ev = (M, ad, o) => M.olay.push({ ad, ...o });

  function kisi(M, h, takim, sira) {
    const y = takim ? -1 : 1; return { id: M.p.length, takim, sira, h, x: [0, -4.2, 4.2][sira], z: y * [2.4, 5, 5][sira], y: 0, vx: 0, vz: 0, vy: 0, yon: takim ? 0 : PI, hal: 'serbest', ht: 0, cd: [0, 0, 0, 0], aura: 0, auraT: 0, hizT: 0, yavT: 0, gorT: 0, ucT: 0, keskinT: 0, koruma: 0, m: 0, sp: null, ai: true, zihin: {}, g: { x: 0, z: 0, sut: false, b: {} }, ist: { sayi: 0, asist: 0, rib: 0, cal: 0, blok: 0, yesil: 0, atis: 0 } };
  }
  function kur(o) {
    const M = { t: 0, r: o.rng || Math.random, sure: o.sure ?? 150, skor: [0, 0], faz: 'bekle', fazT: o.bekle ?? 3, ks: SAAT, hucum: -1, p: [], alan: [], olay: [], uzatma: false, zor: o.zor || [.6, .6], kolay: o.kolay || 0, iste: null, serbestMod: !!o.serbestMod, sonAtan: -1, sonPas: null,
      top: { hal: 'bos', sahip: -1, x: 0, y: 1, z: 0, vx: 0, vy: 0, vz: 0, yasak: -1, yasakT: 0, olu: true, u: null, hedef: -1, iska: false } };
    o.kadro.forEach((l, t) => l.forEach((h, i) => M.p.push(kisi(M, h, t, i)))); if (o.oyuncu !== undefined) M.p[o.oyuncu].ai = false; ver(M, M.p[0], true); return M;
  }
  const tut = (M, p) => M.top.hal === 'el' && M.top.sahip === p.id, sahip = M => M.top.hal === 'el' ? M.p[M.top.sahip] : null, rakip = (M, p) => M.p.filter(q => q.takim !== p.takim), dost = (M, p) => M.p.filter(q => q.takim === p.takim && q !== p), ayik = p => p.hal !== 'dus' && p.hal !== 'don';
  const yardim = (M, p) => p.ai ? 0 : M.kolay, karsi = (M, p) => p.ai && p.takim === 1 ? M.kolay : 0;   // oyuncunun payı, rakip takımın payı
  const auraVar = (M, id, takim) => M.p.some(q => q.h.id === id && q.takim === takim && q.auraT > 0);
  const auraEkle = (M, p, n) => { if (p.auraT > 0) return; const o = p.aura; p.aura = min(100, p.aura + n * (1 + .5 * yardim(M, p))); if (o < 100 && p.aura >= 100) ev(M, 'auraHazir', { p }); };

  function ver(M, p, sessiz) { const b = M.top; b.hal = 'el'; b.sahip = p.id; b.olu = false; b.u = null; p.koruma = max(p.koruma, .3); if (M.hucum !== p.takim) { M.hucum = p.takim; M.ks = SAAT; if (!sessiz) ev(M, 'hucum', { takim: p.takim }); } }
  function birakTop(M, x, y, z, vx, vy, vz, yasak = -1, olu = false) { Object.assign(M.top, { hal: 'bos', sahip: -1, x, y, z, vx, vy, vz, yasak, yasakT: .35, olu, u: null }); }
  function kaybet(M, p, itme = 2) { if (!tut(M, p)) return; const a = M.r() * PI * 2; birakTop(M, p.x, 1.1 + p.y, p.z, sin(a) * itme, 2.6, cos(a) * itme, p.id); }
  const saglam = p => p.auraT > 0 && p.h.id === 'bora';
  function dusur(M, p, sure, neden) { if (saglam(p) || p.hal === 'dus') return false; kaybet(M, p); p.hal = 'dus'; p.ht = p.dusT = sure *= 1 - .4 * yardim(M, p); p.vx *= .3; p.vz *= .3; p.ucT = 0; p.sp = null; ev(M, 'dus', { p, neden }); return true; }
  function dondur(M, p, sure) { if (saglam(p) || p.hal === 'dus') return false; if (p.hal === 'sut' || p.hal === 'smac') kaybet(M, p, 1); p.hal = 'don'; p.ht = sure *= 1 - .4 * yardim(M, p); p.vx = p.vz = 0; p.sp = null; ev(M, 'don', { p, sure }); return true; }

  /* ───── Hız ve hareket ───── */
  function hiz(M, p) { let v = 4.7 + p.h.s.hiz * .24; if (tut(M, p)) v *= .95; if (p.hizT > 0) v *= 1.3; if (p.yavT > 0) v *= .55; if (p.auraT > 0) v *= p.h.aura.hiz || 1; if (auraVar(M, 'mert', p.takim)) v *= 1.05; if (auraVar(M, 'nil', 1 - p.takim)) v *= .72; if (p.ai) v *= .92 + .1 * M.zor[p.takim]; return v * (1 + .06 * yardim(M, p) - .1 * karsi(M, p)); }
  const duvarYerel = (d, x, z) => { const dx = x - d.x, dz = z - d.z; return [dx * cos(d.yon) - dz * sin(d.yon), dx * sin(d.yon) + dz * cos(d.yon)]; };
  function yuru(M, p, dt) {
    const v = hiz(M, p), L = hypot(p.g.x, p.g.z) || 1, k = min(1, L), hx = p.g.x / L * k * v, hz = p.g.z / L * k * v, iv = (p.y > .05 && p.ucT <= 0 ? 7 : p.yavT > 0 ? 14 : 34) * dt, dx = hx - p.vx, dz = hz - p.vz, dl = hypot(dx, dz); if (dl <= iv) { p.vx = hx; p.vz = hz; } else { p.vx += dx / dl * iv; p.vz += dz / dl * iv; }
  }
  function don(p, a, dt, h = 11) { p.yon += kis(acFark(a, p.yon), -h * dt, h * dt); }

  /* ───── Şut ───── */
  function baski(M, p) { let c = 0; const H = pota(p.takim); for (const q of rakip(M, p)) if (ayik(q)) { const d = uz(p, q); if (d < 2.1) { const on = cos(acFark(yonu(p, q), yonu(p, H))); c = max(c, (1 - d / 2.1) * (.65 + .35 * on) * (q.hal === 'blok' ? 1.35 : .85)); } } return min(1, c); }
  function pencere(M, p) { const d = uz(p, pota(p.takim)), sinirsiz = p.auraT > 0 && p.h.id === 'ela'; let w = .055 + .011 * p.h.s.sut; if (d > UC && !sinirsiz) w *= max(.4, 1 - (d - UC) * .13); w *= 1 - .45 * baski(M, p); if (p.keskinT > 0) w *= 2.2; if (p.auraT > 0) w *= p.h.aura.pencere || 1; if (auraVar(M, 'mert', p.takim)) w *= 1.12; if (!p.ai) w = w * (1.12 + .55 * M.kolay) + .02 + .05 * M.kolay; return min(w, .5); }
  function olasilik(M, p) { const d = uz(p, pota(p.takim)), s = p.h.s.sut; let o = d < 3 ? .6 + .025 * s : d < UC ? .4 + .032 * s : .26 + .036 * s; if (d > UC + .8 && !(p.auraT > 0 && p.h.id === 'ela')) o -= (d - UC - .8) * .09; return kis(o, .02, .9); }
  function sutBas(M, p) {
    const H = pota(p.takim), d = uz(p, H), k = yardim(M, p), menzil = 2.1 + p.h.s.smac * .16 + (p.auraT > 0 ? p.h.aura.smac || 0 : 0) + .7 * k, dogru = (p.vx * (H.x - p.x) + p.vz * (H.z - p.z)) / (d || 1); if (p.ucT <= 0 && d < menzil && (dogru > 1.2 - .7 * k || d < 1.7 + .6 * k)) return smacBas(M, p, .5 + d * .05);
    p.hal = 'sut'; p.m = 0; p.ht = 0; p.oto = 0; p.zipladi = false; p.vx *= .25; p.vz *= .25; ev(M, 'sutBas', { p });
  }
  function smacBas(M, p, sure, ozel) { const H = pota(p.takim), a = yonu(p, H), y = p.takim ? -1 : 1; p.hal = 'smac'; p.ht = 0; p.sp = { sure, ozel, x0: p.x, z0: p.z, x1: H.x - sin(a) * .3, z1: H.z + y * .42, y0: p.y, oldu: false, blokDenendi: {} }; p.yon = a; p.vx = p.vz = 0; ev(M, 'smacBas', { p, ozel }); }
  function ucusKur(b, x1, y1, z1, T, ek) { b.u = { x0: b.x, y0: b.y, z0: b.z, vx: (x1 - b.x) / T, vz: (z1 - b.z) / T, vy: (y1 - b.y + .5 * 9.8 * T * T) / T, T, t: 0, ...ek }; }
  function birak(M, p) {
    const H = pota(p.takim), d = uz(p, H), b = M.top, off = abs(p.m - IDEAL), w = pencere(M, p), c = baski(M, p), engelsiz = p.keskinT > 0 || p.ucT > 0, yesil = off < w / 2, k = yardim(M, p); let o = yesil ? (c > .8 && !engelsiz ? .86 : 1) : min(1, olasilik(M, p) * (1 + .3 * k)) * kis(1.02 - (off - w / 2) * (2.1 - k), .12 + .2 * k, 1) * (1 - c * (.5 - .2 * k)) * (1 - .2 * karsi(M, p));
    if (p.ucT > 0 && !yesil) o = min(1, o * 1.15); const girer = M.r() < o, puan = d > UC ? 3 : 2; p.ist.atis++; if (yesil) { p.ist.yesil++; auraEkle(M, p, 8); }
    Object.assign(b, { hal: 'sut', sahip: -1, x: p.x + sin(p.yon) * .3, y: p.y + 2.25 * p.h.boy, z: p.z + cos(p.yon) * .3 }); const a = M.r() * PI * 2, T = .62 + d * .062; ucusKur(b, H.x + (girer ? 0 : sin(a) * .23), RY + (girer ? 0 : .13), H.z + (girer ? 0 : cos(a) * .23), T, { girer, puan, atan: p.id, yesil, engelsiz, d, denendi: {} });
    p.hal = 'sutson'; p.ht = .4; p.keskinT = 0; ev(M, 'sut', { p, yesil, off: p.m - IDEAL, d, c });
  }
  function sayi(M, p, puan, nasil, yesil) {
    if (p.auraT > 0 && p.h.id === 'can') puan++; M.skor[p.takim] += puan; p.ist.sayi += puan; auraEkle(M, p, nasil === 'smac' ? 26 : 20); const s = M.sonPas; let asist = null; if (s && s.kime === p.id && M.t - s.t < 5) { asist = M.p[s.kim]; asist.ist.asist++; auraEkle(M, asist, 16); } M.sonPas = null;
    const H = pota(p.takim); birakTop(M, H.x, RY - .25, H.z, 0, -2.2, 0, -1, true); M.sonAtan = p.takim; M.faz = 'sayi'; M.fazT = M.serbestMod ? .7 : 1.7; ev(M, 'sayi', { p, puan, nasil, yesil, asist });
  }
  function bloklandi(M, q, atan, x, y, z) { q.ist.blok++; auraEkle(M, q, 24); const a = yonu(pota(1 - q.takim), q) + (M.r() - .5) * 1.4; birakTop(M, x, y, z, sin(a) * 4.5, 2.4, cos(a) * 4.5, atan.id); ev(M, 'blok', { p: q, atan, x, y, z }); }

  /* ───── Pas, çalma, çalım ───── */
  function pasHedef(M, p) { const L = hypot(p.g.x, p.g.z), H = pota(p.takim); let e = null, es = -9; for (const q of dost(M, p)) { if (!ayik(q)) continue; const a = yonu(p, q), bos = min(4, ...rakip(M, q).map(r => uz(r, q))), s = (L > .3 ? cos(acFark(a, atan2(p.g.x, p.g.z))) * 2.2 : 0) + bos * .22 - uz(q, H) * .05; if (s > es) { es = s; e = q; } } return e; }
  function pasVer(M, p, q) { if (!q) return false; const b = M.top; Object.assign(b, { hal: 'pas', sahip: -1, x: p.x + sin(p.yon) * .4, y: 1.4 + p.y, z: p.z + cos(p.yon) * .4, hedef: q.id, atan: p.id, pt: 0, denendi: {}, hizli: auraVar(M, 'mert', p.takim) }); p.yon = yonu(p, q); p.hal = 'pas'; p.ht = .25; M.sonPas = { kim: p.id, kime: q.id, t: M.t }; ev(M, 'pas', { p, q }); return true; }
  function calDene(M, p) {
    if (p.cd[2] > 0) return; p.cd[2] = 1; p.hal = 'cal'; p.ht = .28; const s = sahip(M); ev(M, 'calDene', { p }); if (!s || s.takim === p.takim || uz(p, s) > (1.45 + .4 * yardim(M, p)) * p.h.boy || s.koruma > 0 || s.hal === 'smac') return;
    if (s.hal === 'calim' && M.r() >= .7 * yardim(M, p)) { dusur(M, p, 1.1, 'bilek'); auraEkle(M, s, 14); return; } let o = .2 + p.h.s.def * .028 - s.h.s.top * .014; if (s.hal === 'don') o = 1; if (s.hal === 'sut') o *= .6; if (p.auraT > 0 && p.h.id === 'nil') o = min(.95, o * 2.6); if (!p.ai) o += .1 + .22 * M.kolay; if (p.ai) o *= 1 - .6 * yardim(M, s); if (M.r() < o) kap(M, p, s, 'cal');
  }
  function kap(M, p, s, nasil) { ver(M, p); p.koruma = .8; p.ist.cal++; auraEkle(M, p, 24); ev(M, 'cal', { p, s, nasil }); }
  function calimAt(M, p) {
    if (p.cd[3] > 0) return; const f = p.auraT > 0 && p.h.id === 'efe'; p.cd[3] = f ? .45 : 1.9; let a = hypot(p.g.x, p.g.z) > .3 ? atan2(p.g.x, p.g.z) : p.yon + (M.r() < .5 ? 1.4 : -1.4); p.hal = 'calim'; p.ht = .26; const v = hiz(M, p) * 1.65; p.vx = sin(a) * v; p.vz = cos(a) * v; ev(M, 'calim', { p });
    for (const q of rakip(M, p)) if (ayik(q) && uz(p, q) < 1.7 && M.r() < .14 + (p.h.s.top - q.h.s.def) * .025 + (f ? .3 : 0) + (q.hal === 'cal' ? .5 : 0)) { dusur(M, q, 1, 'bilek'); auraEkle(M, p, 14); }
  }
  function zipla(M, p) { const k = yardim(M, p), s = sahip(M); p.hal = 'blok'; p.vy = 4.7 + p.h.s.def * .06 + .3 * k; p.ht = 0; if (k && s && s.takim !== p.takim && uz(p, s) < 3.4) { const a = yonu(p, s), v = min(5.5, uz(p, s) * 2.4) * k; p.yon = a; p.vx = sin(a) * v; p.vz = cos(a) * v; } ev(M, 'zipla', { p }); }
  const K = { SAHA, RY, PZ, UC, kis, uz, yonu, pota, acFark, ev, tut, sahip, rakip, dost, ayik, auraEkle, auraVar, ver, birakTop, kaybet, dusur, dondur, hiz, baski, pencere, olasilik, sutBas, smacBas, pasVer, pasHedef, kap, IDEAL, METRE };

  /* ───── Bir oyuncunun adımı ───── */
  function gucKullan(M, p, i) { const g = p.h.guc[i]; if (p.cd[i] > 0 || p.auraKilit) return false; if (g.kullan(M, p, K) === false) return false; p.cd[i] = g.cd * (p.auraT > 0 ? .6 : 1) * (1 - .2 * yardim(M, p) + .8 * karsi(M, p)); M.gucT = M.t; ev(M, 'guc', { p, i, g }); return true; }
  function auraAc(M, p) { if (p.aura < 100 || p.auraT > 0) return false; p.aura = 0; p.auraT = p.h.aura.sure; p.cd[0] = p.cd[1] = 0; ev(M, 'aura', { p }); return true; }
  function oyuncu(M, p, dt) {
    const g = p.g, b = g.b, oyna = M.faz === 'oyun', t = tut(M, p); for (let i = 0; i < 4; i++) p.cd[i] = max(0, p.cd[i] - dt); for (const k of ['auraT', 'hizT', 'yavT', 'gorT', 'ucT', 'keskinT', 'koruma']) if (p[k] > 0) { p[k] = max(0, p[k] - dt); if (k === 'auraT' && !p[k]) ev(M, 'auraBitti', { p }); } if (oyna) auraEkle(M, p, dt * 1.1);
    if (p.korT > 0) { p.korT -= dt; if ((p.korN = (p.korN || 0) - dt) <= 0) { p.korN = .16; M.alan.push({ tip: 'ates', x: p.x, z: p.z, r: .75, t: 2.2, takim: p.takim }); } }
    if (p.hal === 'dus' || p.hal === 'don') { p.vx *= .9; p.vz *= .9; if ((p.ht -= dt) <= 0) { if (p.hal === 'don') ev(M, 'cozuldu', { p }); p.hal = 'serbest'; p.koruma = max(p.koruma, .4); } }
    else if (p.hal === 'smac') {
      const s = p.sp; p.ht += dt; const u = min(1, p.ht / s.sure), e = u * u * (3 - 2 * u); p.x = s.x0 + (s.x1 - s.x0) * e; p.z = s.z0 + (s.z1 - s.z0) * e; p.y = s.y0 * (1 - u) + sin(min(1, u * 1.02) * PI * .58) * (1.22 / p.h.boy + (s.ozel ? .35 : 0));
      if (u > .3 && u < 1) for (const q of rakip(M, p)) if (q.hal === 'blok' && q.y > .3 && uz(p, q) < 1.35 + .4 * yardim(M, q) && !s.blokDenendi[q.id]) { s.blokDenendi[q.id] = 1; const o = kis(.34 + q.h.s.def * .035 - p.h.s.smac * .03 + (q.ai ? 0 : .12) - (s.ozel ? .3 : 0) + (saglam(q) ? .4 : 0), .04, .9) * (1 - .6 * yardim(M, p)); if (!saglam(p) && M.r() < o) { bloklandi(M, q, p, p.x, 2.7, p.z); dusur(M, p, .7, 'blok'); return; } }
      if (u >= 1 && !s.oldu) { s.oldu = true; ev(M, 'smac', { p, ozel: s.ozel }); sayi(M, p, 2, 'smac'); if (s.ozel || saglam(p)) for (const q of rakip(M, p)) if (uz(p, q) < 2.6) dusur(M, q, .9, 'smac'); } if (p.ht > s.sure + .45) { p.hal = 'serbest'; p.sp = null; p.vy = 0; } b.sut = b.pas = b.cal = b.g1 = b.g2 = false; return;
    } else if (p.hal === 'sut') {
      p.m += dt / (METRE * (1 + .25 * yardim(M, p))); p.vx *= .92; p.vz *= .92; don(p, yonu(p, pota(p.takim)), dt, 14); if (p.m > .3 && !p.zipladi && p.ucT <= 0) { p.zipladi = true; p.vy = 4.1; } if (!t) p.hal = 'serbest'; else if (yardim(M, p) && !p.oto && !g.sut && p.m < .3) p.oto = IDEAL + (M.r() + M.r() - 1) * .24;   // kısa dokunuş: şutu oyun kendisi zamanlar
      else if (p.oto) { if (p.m >= p.oto) birak(M, p); } else if (!g.sut && p.m < .16) { p.hal = 'serbest'; ev(M, 'feyk', { p }); } else if (!g.sut || p.m >= 1) birak(M, p);
    } else if (p.hal === 'calim') { if ((p.ht -= dt) <= 0) p.hal = 'serbest'; }
    else if (p.hal === 'blok') { p.ht += dt; yuru(M, p, dt); if (p.y <= 0 && p.vy <= 0 && p.ht > .1) p.hal = 'serbest'; }
    else {
      if (p.ht > 0 && p.hal !== 'serbest') { p.ht -= dt; if (p.ht <= 0) p.hal = 'serbest'; } if (p.hal === 'guc') { p.vx *= .85; p.vz *= .85; } else yuru(M, p, dt);
      const s = sahip(M), hz = hypot(p.vx, p.vz); if (t) don(p, hz > 1.2 ? atan2(p.vx, p.vz) : yonu(p, pota(p.takim)), dt); else { const bk = yonu(p, M.top), hr = atan2(p.vx, p.vz); don(p, hz > 2.5 && (abs(acFark(bk, hr)) < 1.2 || uz(p, M.top) > 7) ? hr : bk, dt); }
      if (p.hal === 'serbest') {
        if (b.au && oyna) auraAc(M, p); if (oyna && b.g1) gucKullan(M, p, 0); else if (oyna && b.g2) gucKullan(M, p, 1);
        if (p.hal === 'serbest') { if (tut(M, p)) { if (oyna && b.pas) pasVer(M, p, pasHedef(M, p)); else if (oyna && b.sut) sutBas(M, p); else if (oyna && b.cal) calimAt(M, p); } else { if (b.sut && p.y <= .01) zipla(M, p); else if (oyna && b.cal) calDene(M, p); else if (b.pas && s && s.takim === p.takim) { M.iste = { id: p.id, t: 1.4 }; ev(M, 'iste', { p }); } } }
      }
    }
    for (const k in b) b[k] = false; p.x += p.vx * dt; p.z += p.vz * dt;
    if (p.ucT > 0) { p.y += (1.7 - p.y) * min(1, dt * 7); p.vy = 0; } else if (p.y > 0 || p.vy > 0) { p.vy -= YER * dt; p.y += p.vy * dt; if (p.y <= 0) { p.y = 0; p.vy = 0; ev(M, 'yere', { p }); } }
    p.x = kis(p.x, -SAHA.x + .3, SAHA.x - .3); p.z = kis(p.z, -SAHA.z + .3, SAHA.z - .3); for (const d of M.alan) if (d.tip === 'duvar' && d.takim !== p.takim) { const [lx, lz] = duvarYerel(d, p.x, p.z); if (abs(lx) < d.en + .3 && abs(lz) < .6) { const n = (lz < 0 ? -1 : 1) * (.6 - abs(lz)); p.x += sin(d.yon) * n; p.z += cos(d.yon) * n; } }
  }

  /* ───── Top ───── */
  function topAdim(M, dt) {
    const b = M.top; b.yasakT = max(0, b.yasakT - dt);
    if (b.hal === 'el') { const p = M.p[b.sahip]; b.x = p.x + sin(p.yon) * .4; b.z = p.z + cos(p.yon) * .4; b.y = p.y + (p.hal === 'sut' ? 2.1 : 1); return; }
    if (b.hal === 'pas') {
      const q = M.p[b.hedef]; b.pt += dt; const dx = q.x - b.x, dz = q.z - b.z, d = hypot(dx, dz), v = b.hizli ? 24 : 14.5; b.x += dx / (d || 1) * v * dt; b.z += dz / (d || 1) * v * dt; b.y += (1.35 + q.y - b.y) * min(1, dt * 7);
      if (d < .55) { if (ayik(q) && q.hal !== 'smac') { ver(M, q); ev(M, 'yakala', { p: q }); } else birakTop(M, b.x, b.y, b.z, dx, 2, dz); return; }
      if (!b.hizli && b.pt > .06) for (const r of rakip(M, q)) if (ayik(r) && !b.denendi[r.id] && hypot(r.x - b.x, r.z - b.z) < .75 + .35 * yardim(M, r)) { b.denendi[r.id] = 1; if (M.r() < (.12 + r.h.s.def * .03 + (r.ai ? 0 : .2) + (r.auraT > 0 && r.h.id === 'nil' ? .4 : 0)) * (1 - .6 * max(yardim(M, M.p[b.atan]), yardim(M, q)))) { kap(M, r, M.p[b.atan], 'pas'); return; } }
      if (duvarVar(M, M.p[b.atan].takim, b)) birakTop(M, b.x, b.y, b.z, -dx * .3, 2.5, -dz * .3); return;
    }
    if (b.hal === 'sut') {
      const u = b.u; u.t += dt; b.x = u.x0 + u.vx * u.t; b.z = u.z0 + u.vz * u.t; b.y = u.y0 + u.vy * u.t - 4.9 * u.t * u.t; const p = M.p[u.atan];
      if (!u.engelsiz && u.t < .42) for (const q of rakip(M, p)) if (!u.denendi[q.id] && u.t < .3 + .12 * yardim(M, q) && (q.hal === 'blok' && q.y > .25 || q.ucT > 0) && hypot(q.x - b.x, q.z - b.z) < (q.ucT > 0 ? 2.1 : 1.15 + .5 * yardim(M, q)) && q.y + 2.5 * q.h.boy > b.y - .1) { u.denendi[q.id] = 1; if (M.r() < kis(.42 + q.h.s.def * .045 + (q.ai ? -.12 : .1 + .2 * M.kolay) + (q.ucT > 0 ? .3 : 0), 0, .96) * (1 - .5 * yardim(M, p))) { bloklandi(M, q, p, b.x, b.y, b.z); return; } }
      if (b.y < 3.3 && u.t < u.T * .5 && !u.engelsiz && duvarVar(M, p.takim, b)) { const d = duvarVar(M, p.takim, b); bloklandi(M, M.p[d.sahip], p, b.x, b.y, b.z); return; }
      if (u.t >= u.T) { if (u.girer) sayi(M, p, u.puan, u.puan === 3 ? 'uc' : 'sut', u.yesil); else { const y = p.takim ? -1 : 1; ev(M, 'cember', { x: b.x, y: b.y, z: b.z, p }); birakTop(M, b.x, b.y, b.z, (M.r() - .5) * 5, 1.8 + M.r() * 2, y * (.5 + M.r() * 3.2)); b.iska = true; } } return;
    }
    // boşta: sekme ve kapma
    b.vy -= 9.8 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.y < .12) { b.y = .12; if (b.vy < -1) ev(M, 'sek', { s: -b.vy, x: b.x, z: b.z }); b.vy = b.vy < -.8 ? -b.vy * .7 : 0; b.vx *= .82; b.vz *= .82; } if (abs(b.x) > SAHA.x - .15) { b.x = kis(b.x, -SAHA.x + .15, SAHA.x - .15); b.vx *= -.6; } if (abs(b.z) > SAHA.z - .15) { b.z = kis(b.z, -SAHA.z + .15, SAHA.z - .15); b.vz *= -.6; } b.vx *= 1 - .25 * dt; b.vz *= 1 - .25 * dt;
    if (b.olu || M.faz !== 'oyun') return; let e = null, ed = 9; for (const p of M.p) { if (!ayik(p) || p.hal === 'smac' || (p.id === b.yasak && b.yasakT > 0)) continue; const d = hypot(p.x - b.x, p.z - b.z), er = p.y + 2.2 * p.h.boy + (p.hal === 'blok' ? .35 : 0); if (d < (.8 + .4 * yardim(M, p)) * p.h.boy && b.y < er && d < ed) { ed = d; e = p; } } if (e) { const rib = b.iska; b.iska = false; ver(M, e); if (rib) { e.ist.rib++; auraEkle(M, e, 10); ev(M, 'ribaunt', { p: e }); } else ev(M, 'yakala', { p: e }); }
  }
  function duvarVar(M, takim, b) { return M.alan.find(d => { if (d.tip !== 'duvar' || d.takim === takim) return false; const [lx, lz] = duvarYerel(d, b.x, b.z); return abs(lx) < d.en && abs(lz) < .28; }); }

  /* ───── Sahadaki güç alanları ───── */
  function alanlar(M, dt) {
    for (const d of M.alan) {
      d.t -= dt; if (d.tip === 'buz' || d.tip === 'ates') { for (const q of M.p) if (q.takim !== d.takim && q.y < .3 && hypot(q.x - d.x, q.z - d.z) < d.r) q.yavT = max(q.yavT, d.tip === 'ates' ? .5 : .12); }
      else if (d.tip === 'hortum') { d.x += d.vx * dt; d.z += d.vz * dt; if (abs(d.x) > SAHA.x || abs(d.z) > SAHA.z) d.t = 0; const s = M.p[d.sahip]; for (const q of M.p) if (q.takim !== d.takim && !d.vur[q.id] && q.hal !== 'dus' && hypot(q.x - d.x, q.z - d.z) < d.r) { d.vur[q.id] = 1; const v = tut(M, q); if (dusur(M, q, 1.3, 'hortum')) { q.vy = 4; q.y = max(q.y, .05); if (v && M.r() < .3) { kap(M, s, q, 'hortum'); Object.assign(M.top, { hal: 'pas', sahip: -1, x: d.x, z: d.z, hedef: s.id, atan: s.id, pt: 0, denendi: {}, hizli: true }); } } } const b = M.top; if (b.hal === 'bos' && !b.olu && hypot(b.x - d.x, b.z - d.z) < 1.2) Object.assign(b, { hal: 'pas', sahip: -1, hedef: s.id, atan: s.id, pt: 0, denendi: {}, hizli: true }); }
    } M.alan = M.alan.filter(d => d.t > 0);
  }

  /* ───── Maç adımı ───── */
  function tick(M, dt = DT) {
    if (M.faz === 'bitti') { for (const p of M.p) { p.g.x = p.g.z = 0; p.vx *= .9; p.vz *= .9; if (p.y > 0) { p.vy -= YER * dt; p.y = max(0, p.y + p.vy * dt); } if (p.hal !== 'serbest' && (p.ht -= dt) <= 0) p.hal = 'serbest'; } topAdim(M, dt); return; }
    M.t += dt; if (M.iste && (M.iste.t -= dt) <= 0) M.iste = null;
    if (M.faz === 'bekle' && (M.fazT -= dt) <= 0) { M.faz = 'oyun'; ev(M, 'basla', {}); }
    if (M.faz === 'sayi' && (M.fazT -= dt) <= 0) { if (M.uzatma || (M.sure <= 0 && M.skor[0] !== M.skor[1])) return bitir(M); M.faz = 'oyun'; const t = M.serbestMod ? 0 : 1 - M.sonAtan, H = pota(M.sonAtan), q = M.p.filter(p => p.takim === t).sort((a, b) => uz(a, H) - uz(b, H) + (ayik(a) ? 0 : 9) - (ayik(b) ? 0 : 9))[0]; Object.assign(M.top, { hal: 'pas', x: H.x + .8, y: 1.2, z: H.z * 1.06, hedef: q.id, atan: q.id, pt: 0, denendi: {}, hizli: true, olu: false, iska: false }); M.hucum = t; M.ks = SAAT; ev(M, 'hucum', { takim: t }); for (const p of M.p) if (p.takim === t) p.koruma = 1.4; }
    if (M.faz === 'oyun' && !M.serbestMod) {
      M.sure = max(0, M.sure - dt); if (M.top.hal === 'el' || M.top.hal === 'pas') { M.ks -= dt; const s = sahip(M); if (M.ks <= 0 && !(s && (s.hal === 'sut' || s.hal === 'smac'))) { const t = 1 - M.hucum; ev(M, 'saat', { takim: M.hucum }); const b = M.top, q = M.p.filter(p => p.takim === t && ayik(p)).sort((a, c) => uz(a, b) - uz(c, b))[0] || M.p.find(p => p.takim === t); Object.assign(b, { hal: 'pas', sahip: -1, hedef: q.id, atan: q.id, pt: 0, denendi: {}, hizli: true }); M.hucum = t; M.ks = SAAT; q.koruma = 1.5; } }
      if (M.sure <= 0 && !M.uzatma && M.top.hal !== 'sut' && !M.p.some(p => p.hal === 'smac' || p.hal === 'sut')) { if (M.skor[0] === M.skor[1]) { M.uzatma = true; ev(M, 'uzatma', {}); } else return bitir(M); }
    }
    for (const p of M.p) if (p.ai && typeof Ai !== 'undefined') Ai.dusun(M, p, dt, K); for (const p of M.p) oyuncu(M, p, dt);
    for (let i = 0; i < M.p.length; i++) for (let j = i + 1; j < M.p.length; j++) { const a = M.p[i], c = M.p[j]; if (a.hal === 'smac' || c.hal === 'smac' || a.y > .8 || c.y > .8 || a.hal === 'dus' || c.hal === 'dus') continue; const dx = c.x - a.x, dz = c.z - a.z, d = hypot(dx, dz), r = .36 * (a.h.boy + c.h.boy) * (saglam(a) || saglam(c) ? 1.35 : 1); if (d < r && d > 1e-4) { const n = (r - d) / d, ka = saglam(a) ? 0 : saglam(c) ? 1 : c.h.s.guc / (a.h.s.guc + c.h.s.guc); a.x -= dx * n * ka; a.z -= dz * n * ka; c.x += dx * n * (1 - ka); c.z += dz * n * (1 - ka); } }
    topAdim(M, dt); alanlar(M, dt);
    if (M.serbestMod && M.top.hal === 'el' && M.p[M.top.sahip].takim) { Object.assign(M.top, { hal: 'pas', sahip: -1, hedef: 0, atan: 0, pt: 0, denendi: {}, hizli: true }); M.hucum = 0; }   // antrenmanda top hep sende
  }
  function bitir(M) { M.faz = 'bitti'; M.kazanan = M.skor[0] > M.skor[1] ? 0 : 1; ev(M, 'bitti', { kazanan: M.kazanan }); }
  return { kur, tick, DT, K, pota, SAHA, RY, PZ, UC, IDEAL, pencere, baski, tut, sahip };
})();
