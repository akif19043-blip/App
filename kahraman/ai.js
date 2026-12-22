/* Pota Kahramanları — bilgisayar oyuncuları. Aynı girdileri (yön, tuşlar) üretir, hile yapmaz. */
const Ai = (() => {
  'use strict';
  const { sin, cos, atan2, hypot, min, max, PI, abs } = Math;
  const gaus = r => Math.sqrt(-2 * Math.log(1 - r())) * cos(2 * PI * r());
  const NOKTA = [[-7.2, 1.2], [7.2, 1.2], [-5.6, 5.2], [5.6, 5.2], [0, 7.9], [-2.8, 3.1], [2.8, 3.1]];   // potaya göre: yan, uzaklık
  const git = (p, x, z, tam = .35) => { const dx = x - p.x, dz = z - p.z, d = hypot(dx, dz); if (d < tam) { p.g.x = p.g.z = 0; return d; } const k = min(1, d / .8); p.g.x = dx / d * k; p.g.z = dz / d * k; return d; };
  function dusun(M, p, dt, K) {
    const a = p.zihin, zor = M.zor[p.takim], b = M.top, s = K.sahip(M), H = K.pota(p.takim), kendi = K.pota(1 - p.takim), g = p.g, top = K.tut(M, p); a.t = (a.t ?? M.r() * .3) - dt;
    const karar = a.t <= 0; if (karar) a.t = .3 - zor * .14 + M.r() * .1; g.x = g.z = 0;
    if (M.faz === 'bekle') { if (!top) return; return; }
    const rk = K.rakip(M, p), dn = min(9, ...rk.filter(q => K.ayik(q)).map(q => K.uz(q, p))), d = K.uz(p, H), c = { top, d, dn, s, topTakim: s ? s.takim === p.takim : null, zor };
    if (p.hal === 'sut') { g.sut = p.m < a.birak; return; } g.sut = false;
    if (M.faz === 'oyun' && karar) { if (p.aura >= 100 && (top || M.r() < .25)) g.b.au = true; const k = p.takim ? M.kolay : 0, o = k && M.t < 14 ? 0 : (M.t - (M.gucT || 0) < 1.6 ? .02 : .08 + zor * .3) * (1 - .5 * k); for (const i of [0, 1]) if (p.cd[i] <= 0 && M.r() < o && p.hal === 'serbest' && p.h.guc[i].ai(M, p, K, c)) { g.b[i ? 'g2' : 'g1'] = true; if (p.h.guc[i].ik === 'Hortum') return; break; } }
    if (top) return hucum(M, p, K, a, c, karar, H, rk, zor);
    if (b.hal === 'bos' || (b.hal === 'sut' && b.u.t > b.u.T * .45)) {   // ribaunt ve sahipsiz top
      const hx = b.hal === 'sut' ? b.x * .2 : b.x + b.vx * .25, hz = b.hal === 'sut' ? K.pota(M.p[b.u.atan].takim).z * .86 : b.z + b.vz * .25, sira = M.p.filter(q => q.takim === p.takim && K.ayik(q)).sort((x, y) => hypot(x.x - hx, x.z - hz) - hypot(y.x - hx, y.z - hz)).indexOf(p);
      if (sira === 0 || (b.hal === 'bos' && sira === 1 && !b.olu)) { git(p, hx, hz, .1); if (b.hal === 'bos' && b.y > 2 && b.y < 3.4 && b.vy < 0 && hypot(b.x - p.x, b.z - p.z) < 1.1 && p.y <= 0 && M.r() < .15 * zor) g.b.sut = true; return; }
    }
    if (M.hucum === p.takim) return bosta(M, p, K, a, karar, H, s); savun(M, p, K, a, karar, kendi, s, rk, zor, dt);
  }
  function sutAt(M, p, a, K, zor) { const w = K.pencere(M, p), si = .15 - zor * .06; a.birak = K.IDEAL + gaus(M.r) * si; if (M.r() < .04 + zor * .16) a.birak = K.IDEAL + (M.r() - .5) * w * .8; p.g.b.sut = true; p.g.sut = true; }
  function hucum(M, p, K, a, c, karar, H, rk, zor) {
    const g = p.g, { d, dn } = c; if (M.faz !== 'oyun') return; if (p.hal === 'pas' || p.hal === 'guc' || p.hal === 'calim') { const u = K.yonu(p, H); g.x = sin(u); g.z = cos(u); return; }
    const menzil = 2.1 + p.h.s.smac * .16 + (p.auraT > 0 ? p.h.aura.smac || 0 : 0), yolda = rk.filter(q => K.ayik(q) && K.uz(q, H) < d - .2 && abs(K.acFark(K.yonu(p, q), K.yonu(p, H))) < .5).sort((x, y) => K.uz(x, p) - K.uz(y, p))[0];
    if (karar) {
      if (M.iste && M.iste.id !== p.id && M.p[M.iste.id].takim === p.takim) { const q = M.p[M.iste.id]; M.iste = null; if (K.ayik(q)) { K.pasVer(M, p, q); return; } }
      if (d < menzil && (dn > .9 || M.r() < .6)) { p.vx += (H.x - p.x) / d * 1.5; p.vz += (H.z - p.z) / d * 1.5; g.b.sut = true; g.sut = true; a.birak = K.IDEAL; return; }
      const o = K.olasilik(M, p) * (1 - K.baski(M, p) * .7) + (p.keskinT > 0 || p.ucT > 0 ? .35 : 0) + (d > K.UC ? .2 : .04) + (p.auraT > 0 && p.h.aura.pencere ? .2 : 0), esik = .3 + .24 * min(1, M.ks / 11) - (M.sure < 4 ? .3 : 0); if (d < 9.5 && o > esik && (dn > 1.25 || p.keskinT > 0 || p.ucT > 0 || M.ks < 3)) { sutAt(M, p, a, K, zor); return; }
      const es = K.dost(M, p).filter(K.ayik).map(q => ({ q, acik: min(4, ...rk.filter(r => K.ayik(r)).map(r => K.uz(r, q))), d: K.uz(q, H) })).sort((x, y) => (y.acik - y.d * .12) - (x.acik - x.d * .12))[0]; if (es && ((dn < 1.6 && es.acik > 1.9) || (es.acik > 3 && es.d < d - 1)) && M.r() < .3 + zor * .15 && uzak(p, es.q, rk, K)) { K.pasVer(M, p, es.q); return; }
      if (dn < 1.6 && p.cd[3] <= 0 && M.r() < .35 + zor * .25) { const u = K.yonu(p, H) + (M.r() < .5 ? 1 : -1) * 1.05; g.x = sin(u); g.z = cos(u); g.b.cal = true; return; } a.yan = yolda ? (K.acFark(K.yonu(p, yolda), K.yonu(p, H)) > 0 ? -1 : 1) : 0;
    } let u = K.yonu(p, H); if (yolda && K.uz(yolda, p) < 3) u += (a.yan || 1) * .85 * (1 - K.uz(yolda, p) / 4); if (a.yan && abs(p.x) > K.SAHA.x - 1.1) u = K.yonu(p, H); g.x = sin(u); g.z = cos(u); if (d < 1.5) g.x = g.z = 0;
  }
  const uzak = (p, q, rk, K) => { const a = K.yonu(p, q), D = K.uz(p, q); return !rk.some(r => { const t = (r.x - p.x) * sin(a) + (r.z - p.z) * cos(a); return t > .8 && t < D - .3 && hypot(p.x + sin(a) * t - r.x, p.z + cos(a) * t - r.z) < .8 && K.ayik(r); }); };
  function bosta(M, p, K, a, karar, H, s) {
    if (!a.nokta || (a.nt = (a.nt || 0) - 1 / 60) <= 0) { a.nt = 2.2 + M.r() * 2.4; const y = p.takim ? -1 : 1, dolu = K.dost(M, p).map(q => q === s || !q.zihin.nokta ? [q.x, q.z] : q.zihin.nokta); let e = null, es = -99; for (const [nx, nd] of NOKTA) { const n = [nx, H.z + y * nd], k = min(...dolu.map(q => hypot(q[0] - n[0], q[1] - n[1])), 5) + M.r() * 1.8 - hypot(n[0] - p.x, n[1] - p.z) * .08 - (nd === 3.1 ? .8 - p.h.s.smac * .1 : 0) + (nd > 5 || nd < 2 ? (p.h.s.sut - 5) * .12 : 0); if (k > es) { es = k; e = n; } } a.nokta = e; } git(p, a.nokta[0], a.nokta[1], .4);
  }
  function savun(M, p, K, a, karar, kendi, s, rk, zor, dt) {
    const g = p.g, ben = M.p.filter(q => q.takim === p.takim); if (karar && M.r() < .3 || a.adam === undefined) { const es = ben.map((q, i) => ({ q, i })), bosAdam = new Set(rk.map(q => q.id)), sirali = [...es].sort((x, y) => (s ? K.uz(x.q, s) - K.uz(y.q, s) : 0)); for (const { q } of sirali) { let e = -1, ed = 99; for (const id of bosAdam) { const r = M.p[id], u = K.uz(q, r) + K.uz(r, kendi) * .25 - (s && r === s ? 2 : 0) - (q.zihin.adam === id ? 1 : 0); if (u < ed) { ed = u; e = id; } } bosAdam.delete(e); q.zihin.adam = e; } }
    const r = M.p[a.adam]; if (!r) return; let ax = r.x, az = r.z; if (r.gorT > 0 && r.iz) { r.iz.x += r.iz.vx * dt * .5; r.iz.z += r.iz.vz * dt * .5; ax = r.iz.x; az = r.iz.z; } const top = s === r, u = atan2(kendi.x - ax, kendi.z - az), D = hypot(kendi.x - ax, kendi.z - az), ara = min(D * .5, top ? 1.45 - zor * .4 : 1.5 + min(2.5, D * .16)); git(p, ax + sin(u) * ara + r.vx * .12, az + cos(u) * ara + r.vz * .12, .15);
    if (!top || r.gorT > 0) return; const dd = K.uz(p, r); if (r.hal === 'sut' || r.hal === 'smac') { if (a.tepki === undefined) a.tepki = .34 - zor * .16 + M.r() * .16, a.atla = M.r() < .45 + zor * .4; if ((a.tepki -= dt) <= 0 && a.atla && dd < 1.9 && p.y <= 0) { g.b.sut = true; a.atla = false; } } else { if (a.tepki !== undefined && !r.ai && dd < 1.9 && p.y <= 0 && M.r() < .55 - zor * .3) g.b.sut = true; a.tepki = undefined; if (karar && dd < 1.35 && p.cd[2] <= 0 && r.koruma <= 0 && M.r() < .05 + zor * .13) g.b.cal = true; }
  }
  return { dusun };
})();
