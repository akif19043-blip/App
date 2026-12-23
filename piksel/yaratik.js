/* Fusion Squad — düşman tarifleri. Hepsi sağa bakar, sahnede aynalanır.
   Kare sayıları kahramanlarla aynı (Cizim.ANIM). olc: boss boyu; aynı tarif büyük ölçekte daha ayrıntılı çıkar. */
const YARATIK = (() => {
  'use strict';
  const { Tuval, ANIM, kis, yum, ara, eklem } = Cizim, { sin, cos, abs, PI, max } = Math;
  const K = '#20142e';
  /* Ortak zamanlama: z sıkışma (+ yassı), x ileri atılma, y yükseklik, o ölüm (0-1), v vuruş gücü (0-1), g güç toplama */
  const faz = (an, i) => { const A = ANIM[an], t = A.don ? i / A.n : i / (A.n - 1), s = sin(t * 2 * PI), r = { t, an, s, z: 0, x: 0, y: 0, o: 0, v: 0, g: 0, ac: 0 };
    if (an === 'dur') r.z = s * .06; else if (an === 'kos') { r.z = s * .14; r.y = max(0, s) * 5; }
    else if (an === 'vur') { r.g = t < .35 ? yum(t / .35) : max(0, 1 - (t - .35) * 6); r.v = t < .35 ? 0 : t < .7 ? 1 : 1 - yum((t - .7) / .3); r.z = r.g * .2 - r.v * .08; r.x = r.v * 7 - r.g * 4; }
    else if (an === 'guc') { r.g = t < .6 ? yum(t / .6) : max(0, 1 - (t - .6) * 8); r.v = t < .62 ? 0 : 1; r.z = r.g * .16 - r.v * .06; r.x = r.v * 5 - r.g * 4; }
    else if (an === 'ac') { r.ac = sin(t * PI); r.x = -5 * r.ac; r.z = r.ac * .12; } else if (an === 'ol') { r.o = t; r.x = -8 * t; } else if (an === 'sevin') r.y = abs(sin(t * PI)) * 6;
    return r; };
  /* Kızgın göz çifti; kapali: vurulunca kısılır */
  const gozler = (c, x, y, ara_, F, { b = 2.2, renk = '#ffffff', bebek = K, kas = true } = {}) => { const kap = F.ac > .3 || F.o > .2; for (const s of [0, 1]) { const X = x + s * ara_, r = s ? b * .85 : b; if (kap) { c.kol(X - r, y - r * .5, X + r * .4, y, .7).kol(X + r * .4, y, X - r, y + r * .5, .7); c.bas(K, { duz: true, ic: false }); continue; } c.elips(X, y, r, r * 1.15); c.bas(renk, { g: 1, a: 0, ic: false }); c.elips(X + r * .4, y + r * .15, r * .5, r * .7); c.bas(bebek, { duz: true, ic: false, a: 0 }); if (kas) { c.poli([X - r - .6, y - r * (s ? .2 : 1.2) - 1], [X + r + .4, y - r * (s ? 1.2 : .2) - 1], [X + r + .4, y - r * (s ? 1.7 : .9) - 1.4], [X - r - .6, y - r * (s ? .9 : 1.7) - 1.4]); c.bas(K, { duz: true, ic: false }); } } };
  const son = (c, F) => { c.cizgi(); if (F.y) c.kaydir(0, -F.y); return c.resim ? c : c; };

  const jole = P => ({ ciz(an, i, S = 1) { const F = faz(an, i), c = Tuval(84, 70, 40, 58, S), e = F.o ? ara(1, 1.7, yum(F.o)) : 1 + F.z, b = F.o ? ara(1, .18, yum(F.o)) : 1 - F.z, w = 15 * e, h = 23 * b, x = F.x;
    c.poli([x - w, 0], [x - w * 1.02, -h * .35], [x - w * .82, -h * .72], [x - w * .45, -h * .95], [x, -h], [x + w * .45, -h * .95], [x + w * .82, -h * .72], [x + w * 1.02, -h * .35], [x + w, 0]).elips(x - w * .9, -1.6, 3.4, 2.2).elips(x + w * .9, -1.6, 3.4, 2.2); c.bas(P.ana, { g: 4, a: 1 });
    if (F.o < .5) { c.elips(x - w * .1, -h * .34, w * .5, h * .2); c.bas(P.ic, { g: 2, a: 0, ic: false, kes: true }); c.elips(x - w * .45, -h * .74, 2.6, 1.8).elips(x - w * .68, -h * .56, 1.2, 1.4); c.bas('#ffffff', { duz: true, ic: false, kes: true });
      gozler(c, x + 1.5, -h * .58, 8.5, F, { b: 2.6 }); if (F.v > .3) { c.elips(x + 6, -h * .3, 4.6, 3.4); c.bas('#5a1230', { g: 1, a: 0 }); c.poli([x + 3, -h * .3 - 3], [x + 5, -h * .3 - 3], [x + 4, -h * .3 - .6]).poli([x + 7, -h * .3 - 3], [x + 9, -h * .3 - 3], [x + 8, -h * .3 - .6]); c.bas('#ffffff', { duz: true, ic: false }); } else c.kol(x + 3.5, -h * .3, x + 8.5, -h * .32, .7), c.bas(K, { duz: true, ic: false });
      if (P.tepe) { c.poli([x - 3, -h + 1], [x - 1, -h - 8], [x + 2, -h + 1]).poli([x + 2, -h + 2], [x + 6, -h - 4], [x + 7, -h + 4]).poli([x - 8, -h + 4], [x - 7, -h - 4], [x - 3, -h + 1]); c.bas(P.tepe, { g: 1 }); } }
    return son(c, F); } });

  const yengec = P => ({ ciz(an, i, S = 1) { const F = faz(an, i), c = Tuval(104, 86, 48, 72, S), x = F.x, d = F.o ? yum(F.o) : 0, y = -14 + F.z * 12 + d * 8, yur = an === 'kos' ? F.t * 2 * PI : 0;
    const bacak = (s, k) => { for (let j = 0; j < 3; j++) { const u = yur + j * 2.1 + k, a = [x + s * (8 + j * 3), y + 3], bb = [x + s * (15 + j * 4.5), y - 4 + j * 2 + (yur ? sin(u) * 2 : 0) - d * 6], z = [x + s * (17 + j * 5.5) + (yur ? cos(u) * 2 : 0), d ? y - 8 : 0]; c.kol(...a, ...bb, 1.9, 1.6).kol(...bb, ...z, 1.6, .7); c.bas(k ? P.koyu : P.ana, { g: 1 }); } };
    bacak(-1, 1); bacak(1, 0);
    const kiskac = (s, X, Y, r, ac, R, a) => { c.eksen(X, Y, a); c.elips(0, 0, r, r * .82); c.bas(R, { g: 2 }); c.poli([r * .2, -r * .7], [r * 1.7, -r * (1.05 + ac)], [r * 2.3, -r * (.3 + ac * .8)], [r * 1.3, -r * .35], [r * .6, -r * .02]); c.bas(R, { g: 1 }); c.poli([r * .4, r * .75], [r * 1.5, r * (.75 + ac * .4)], [r * 2.1, r * (.15 + ac * .5)], [r * 1.2, r * .22], [r * .6, r * .05]); c.bas(R, { g: 2 }); c.duz(); };
    const uz = 15 + F.v * 12 - F.g * 6, uy = y - 5 - F.g * 13 + F.v * 2; c.kol(x + 9, y, x + uz - 3, uy + 3, 2.2, 2); c.bas(P.koyu, { g: 1 }); if (!d || d < .9) kiskac(1, x + uz + 1, uy, 4.4, F.g * .5, P.koyu, -20 - F.g * 40);
    c.poli([x - 15, y + 2], [x - 14, y - 6], [x - 8, y - 12], [x, y - 13.5], [x + 8, y - 12], [x + 14, y - 6], [x + 15, y + 2], [x + 10, y + 7], [x - 10, y + 7]); c.bas(P.ana, { g: 3 }); c.poli([x - 11, y + 2], [x + 14, y + 1], [x + 10, y + 7], [x - 9, y + 7]); c.bas(P.karin, { g: 2, a: 0, kes: true, ic: false });
    c.poli([x - 11, y - 9], [x - 12, y - 15], [x - 6, y - 12]).poli([x - 4, y - 12], [x - 3, y - 18], [x + 1, y - 13]); c.bas(P.diken, { g: 1 });
    for (const s of [0, 1]) { c.kol(x + 2 + s * 7, y - 10, x + 3 + s * 7.5, y - 17 + F.ac * 4, 1.1); c.bas(P.ana, { g: 1 }); } gozler(c, x + 3, y - 18 + F.ac * 4, 7.6, F, { b: 2.7 });
    c.kol(x + 4, y + 1, x + 9, y + 1 + (F.v > .3 ? 1.6 : 0), F.v > .3 ? 1.8 : .7); c.bas(F.v > .3 ? '#5a1230' : K, { duz: true, ic: false });
    P.sapka?.(c, x, y, F); const nx = x - 5 + F.v * 19 - F.g * 10, ny = y + 3 - F.g * 21 + F.v * 1; c.kol(x - 9, y + 3, nx - 5, ny + 2, 2.8, 2.6); c.bas(P.ana, { g: 2 }); kiskac(-1, nx, ny, 6.4, F.g * .6 + (an === 'dur' ? max(0, F.s) * .25 : 0), P.ana, -8 - F.g * 45 + F.v * 14);
    if (d) c.don(0); return son(c, F); } });

  const yarasa = P => ({ uc: 24, ciz(an, i, S = 1) { const F = faz(an, i), c = Tuval(100, 86, 48, 74, S), u = an === 'dur' ? F.t * 2 * PI * 1 : an === 'kos' ? F.t * 4 * PI : F.v ? 2.4 : F.t * 2 * PI, k = sin(u) * 9 * (1 - F.o), x = F.x, y = F.o ? ara(-26, -7, yum(F.o)) : -26 - cos(u) * 1.6 - F.g * 5 + F.v * 5;
    const kanat = (s, R) => { c.poli([x + s * 5, y - 3], [x + s * 13, y - 9 - k], [x + s * 26, y - 5 - k * 1.7], [x + s * 23, y + 3 - k * .8], [x + s * 18, y + 1 - k * .5], [x + s * 15, y + 7 - k * .2], [x + s * 10, y + 3], [x + s * 6, y + 6]); c.bas(R, { g: 2 }); c.kol(x + s * 5, y - 2, x + s * 13, y - 8 - k, .8).kol(x + s * 13, y - 8 - k, x + s * 25, y - 5 - k * 1.6, .7).kol(x + s * 13, y - 7 - k, x + s * 15, y + 5 - k * .2, .6); c.bas(P.ana, { g: 1, a: 0, ic: false, kes: true }); };
    kanat(1, P.kanat2); kanat(-1, P.kanat); c.poli([x - 7, y - 4], [x - 8, y - 14], [x - 1.5, y - 8]).poli([x + 1.5, y - 8], [x + 7, y - 13.4], [x + 7, y - 4]); c.bas(P.ana, { g: 1 }); c.elips(x, y, 8.6, 8); c.bas(P.ana, { g: 3 }); c.elips(x + 1.5, y + 4, 5, 3.6); c.bas(P.karin, { g: 1, a: 0, ic: false, kes: true });
    gozler(c, x + .6, y - 1, 5.4, F, { b: 2.1, renk: P.goz }); c.poli([x + 1.4, y + 3], [x + 3, y + 3], [x + 2.2, y + 6 + F.v * 2]).poli([x + 5, y + 3], [x + 6.6, y + 3], [x + 5.8, y + 6 + F.v * 2]); c.bas('#ffffff', { duz: true, ic: false }); c.poli([x - 3, y + 7], [x - 1.4, y + 10], [x - .4, y + 7]).poli([x + 2, y + 7], [x + 3.4, y + 10], [x + 4.4, y + 7]); c.bas(P.kanat, { g: 1 });
    return son(c, F); } });

  const mantar = P => ({ ciz(an, i, S = 1) { const F = faz(an, i), c = Tuval(84, 78, 40, 66, S), a = F.o ? -80 * yum(F.o) : F.v * 20 - F.g * 16 - F.ac * 14, yr = an === 'kos' ? sin(F.t * 2 * PI) * 4 : 0, x = F.x;
    c.poli([x - 8 + yr, 0], [x - 7 + yr, -4], [x - 2 + yr, -4.4], [x + 1 + yr, 0]).poli([x + 1 - yr, 0], [x + 2 - yr, -4], [x + 7 - yr, -4.4], [x + 10 - yr, 0]); c.bas(P.ayak, { g: 1 });
    c.eksen(x, -4, a); const b = 1 - F.z; c.poli([-7, 1], [-8, -6 * b], [-6, -18 * b], [6.6, -18 * b], [8.6, -6 * b], [7, 1]); c.bas(P.govde, { g: 3 }); gozler(c, 1.2, -8 * b, 5.8, F, { b: 2.2 }); c.kol(3, -2.8 * b, 6.4, -3 * b, F.v > .3 ? 1.4 : .7); c.bas(F.v > .3 ? '#5a1230' : K, { duz: true, ic: false });
    const H = -18 * b; c.poli([-17, H + 3], [-16.4, H - 4], [-11, H - 11], [-3, H - 15], [4, H - 15], [12, H - 11], [17, H - 4], [17.6, H + 3], [10, H + 5.4], [-9, H + 5.4]); c.bas(P.sapka, { g: 4 }); c.elips(-8, H - 5, 3.4, 3).elips(2, H - 10, 3.6, 2.8).elips(11, H - 3.6, 2.6, 3); c.bas(P.benek, { g: 1, kes: true, ic: false }); if (P.kristal) { c.poli([-5, H - 12], [-3, H - 24], [1, H - 13]).poli([0, H - 13], [6, H - 20], [7, H - 11]); c.bas(P.kristal, { g: 2 }); } c.duz();
    return son(c, F); } });

  const golem = P => ({ ciz(an, i, S = 1) { const F = faz(an, i), c = Tuval(116, 104, 52, 88, S), x = F.x, d = yum(kis(F.o * 1.3, 0, 1)), y = -24 + F.z * 14 + d * 15, yr = an === 'kos' ? sin(F.t * 2 * PI) * 5 : 0;
    const tas = (X, Y, r, R, a = 0) => { c.eksen(X, Y, a); c.poli([-r, r * .3], [-r * .85, -r * .6], [-r * .2, -r], [r * .6, -r * .85], [r, -r * .1], [r * .75, r * .75], [-r * .1, r], [-r * .8, r * .8]); c.bas(R, { g: max(2, r * .35) }); c.duz(); };
    const ky = (X, Y, w, h, a) => { c.eksen(X, Y, a); c.poli([-w, 0], [-w * .8, -h * .7], [0, -h], [w * .8, -h * .7], [w, 0]); c.bas(P.kristal, { g: w * .9 }); c.duz(); };
    ky(x - 12, y - 8, 4, 17 + d * -8, -42); ky(x - 5, y - 13, 4.6, 21 - d * 8, -16); ky(x - 15, y + 2, 3, 12, -68);
    const e2x = x + 16 + F.v * 9 - F.g * 3, e2y = y + 6 - F.g * 18 - F.v * 4 + d * 12; tas(x + 13, y - 5 + d * 6, 5, P.koyu, 20); tas(e2x, e2y, 6.4, P.koyu, -10);
    tas(x + 6 - yr, -5, 5.6, P.koyu, 10); tas(x - 7 + yr, -5, 6.2, P.ana, -6);
    c.poli([x - 14, y + 4], [x - 15, y - 8], [x - 8, y - 16], [x + 6, y - 17], [x + 14, y - 10], [x + 13, y + 5], [x + 6, y + 13], [x - 7, y + 13]); c.bas(P.ana, { g: 5 }); c.poli([x - 9, y - 4], [x - 4, y - 7], [x - 5, y + 1]).poli([x - 6, y + 8], [x, y + 5], [x + 3, y + 11]); c.bas(P.koyu, { g: 1, a: 0, ic: false, kes: true });
    c.poli([x + 1, y + 2], [x + 5, y - 3], [x + 9, y + 2], [x + 5, y + 8]); c.bas(P.kristal, { g: 2 });
    tas(x + 5, y - 17 + d * 9, 8.6, P.ana, 4); { const X = x + 5, Y = y - 18 + d * 9; if (F.o > .4 || F.ac > .4) { c.kol(X, Y, X + 3, Y, .7).kol(X + 5.6, Y, X + 7.6, Y, .7); c.bas(K, { duz: true, ic: false }); } else { c.poli([X - .6, Y - 2.4], [X + 3.4, Y - .8], [X + 3, Y + 1.6], [X - .4, Y + 1.2]).poli([X + 5.2, Y - .8], [X + 8, Y - 2], [X + 7.6, Y + 1.2], [X + 5.4, Y + 1.6]); c.bas(P.goz, { g: 1, a: 1, ic: true }); } c.kol(X + 1.6, Y + 4.6, X + 6.4, Y + 4.4, F.v > .3 ? 1.5 : .7); c.bas(K, { duz: true, ic: false }); if (P.tac) { ky(X - 5, Y - 6, 2.4, 10, -24); ky(X, Y - 8, 3, 14, -4); ky(X + 5, Y - 6, 2.4, 9, 20); } }
    const ex = x - 13 + F.v * 28 - F.g * 5, ey = y + 9 - F.g * 32 - F.v * 6 + d * 9; tas(x - 13 + F.v * 5, y - 6 + d * 6, 6.6, P.ana, -14); tas((x - 13 + ex) / 2 - 1, (y - 4 + ey) / 2, 4.6, P.koyu); tas(ex, ey, 8.6, P.ana, 8); c.kol(ex + 2, ey - 3, ex + 6, ey - 2, .6).kol(ex + 2.6, ey + 1, ex + 6.6, ey + 1.6, .6); c.bas(P.koyu, { duz: true, ic: false, kes: true });
    return son(c, F); } });

  const korsan = (c, x, y, F) => { const X = x - 7, Y = y - 12; c.poli([X - 14, Y + 1], [X - 15, Y - 5], [X - 9, Y - 3.4], [X - 6, Y - 12], [X, Y - 14.5], [X + 5, Y - 11], [X + 6, Y - 3.6], [X + 12, Y - 6], [X + 12.4, Y], [X + 5, Y + 2.6], [X - 7, Y + 3]); c.bas('#2c2750', { g: 3 }); c.poli([X - 14, Y + .4], [X - 9, Y - 1.6], [X - 1, Y - .4], [X + 6, Y - 1.8], [X + 12, Y - 1.2], [X + 12, Y + .4], [X + 5, Y + 1.8], [X - 7, Y + 2.2]); c.bas('#f2c14a', { g: 1, kes: true }); c.elips(X - .4, Y - 7, 2.5, 2.3).poli([X - 1.8, Y - 5.4], [X + 1, Y - 5.4], [X + .7, Y - 3.4], [X - 1.4, Y - 3.4]); c.bas('#fff7e8', { g: 1, a: 0, ic: false }); c.nokta(X - 1.6, Y - 7.4, '#2c2750', .9, 1.1).nokta(X + .2, Y - 7.4, '#2c2750', .9, 1.1);
    c.poli([X - 13, Y - 3], [X - 22 - F.s, Y - 12], [X - 18, Y - 14], [X - 24, Y - 20], [X - 14, Y - 17], [X - 9, Y - 6]); c.bas('#ff5b47', { g: 2 }); };

  /* Bulut yavrusu: uçar, yıldırım tükürür */
  const bulut = P => ({ ciz(an, i, S = 1) { const F = faz(an, i), c = Tuval(92, 84, 44, 72, S), d = F.o ? yum(F.o) : 0, x = F.x, y = -27 - F.s * 1.6 - F.g * 4 + F.v * 4 + d * 20, e = 1 + F.z + d * .3, b = 1 - F.z - d * .5;
    c.poli([x - 4, y + 6], [x + 3, y + 6], [x, y + 11 + F.g * 2], [x + 4, y + 11], [x - 3, y + 20 + F.s], [x - .6, y + 13], [x - 4.6, y + 13]); c.bas(P.simsek, { g: 1 });
    for (const [q, r, s] of [[-12, 2, 6], [-6, -6, 7.4], [4, -8, 8], [12, -1, 6.6], [2, 2, 9], [-5, 3, 7], [9, 4, 5.6]]) c.elips(x + q * e, y + r * b, s * e, s * b); c.bas(P.ana, { g: 4 }); c.elips(x - 5, y - 8, 3.4, 2.2).elips(x + 4, y - 11, 3.6, 2); c.bas('#ffffff', { duz: true, ic: false, kes: true });
    gozler(c, x + 1.6, y - 1.4, 7, F, { b: 2.6 }); if (F.v > .3) { c.elips(x + 6, y + 5, 3.2, 2.8); c.bas('#3a2a5c', { g: 1, a: 0 }); } else c.kol(x + 3.6, y + 4.4, x + 7.6, y + 4, .7), c.bas(K, { duz: true, ic: false }); return son(c, F); } });

  /* Tapınak bekçisi: taş maske, altın süs */
  const totem = P => ({ ciz(an, i, S = 1) { const F = faz(an, i), c = Tuval(100, 100, 46, 86, S), d = yum(kis(F.o * 1.2, 0, 1)), x = F.x, y = -4, a = F.v * 15 - F.g * 13 - F.ac * 10 - d * 84, yr = an === 'kos' ? F.s * 3 : 0;
    for (const s of [-1, 1]) { c.poli([x + s * 6 - 5, 0], [x + s * 6 - 4, -7 - max(0, s * yr)], [x + s * 6 + 4, -7 - max(0, s * yr)], [x + s * 6 + 5.4, 0]); c.bas(P.koyu, { g: 2 }); }
    c.eksen(x, y, a); const kol = (s, R) => { const u = s < 0 ? F.v * 20 - F.g * 6 : 0, v = s < 0 ? -F.g * 16 + F.v * 4 : F.s; c.poli([s * 13 + u, -16 + v], [s * 13 + u + 8, -17 + v], [s * 13 + u + 9, -7 + v], [s * 13 + u + 3, -4 + v], [s * 13 + u - 2, -8 + v]); c.bas(R, { g: 2 }); }; kol(1, P.koyu);
    c.poli([-13, -3], [-14, -34], [-9, -39], [10, -39], [15, -34], [14, -3], [8, 0], [-8, 0]); c.bas(P.ana, { g: 4 }); c.poli([-14.4, -31], [-8, -44], [-4, -37], [1, -49], [6, -37], [10, -44], [15.4, -31], [1, -34]); c.bas(P.altin, { g: 2 }); c.elips(1.6, -39, 2.2, 2.6); c.bas(P.tas, { g: 1 });
    c.poli([-9, -28], [-1, -25], [-1, -20], [-8, -21]).poli([5, -25], [13, -28], [12, -21], [5, -20]); c.bas('#2a2145', { duz: true }); if (F.o < .4 && F.ac < .4) { c.nokta(-4.6, -25, P.goz, 2.6, 2.6).nokta(8, -25, P.goz, 2.6, 2.6); } c.poli([0, -24], [4, -24], [5, -14], [-1, -14]); c.bas(P.koyu, { g: 1 }); const m = F.v > .3 ? 6 : 3.4; c.poli([-7, -11], [11, -11], [10, -11 + m], [-6, -11 + m]); c.bas('#2a2145', { duz: true }); for (const q of [-5, -.6, 3.8, 8]) c.nokta(q, -11, '#fff4d6', 2.4, 1.8);
    kol(-1, P.ana); c.duz(); return son(c, F); } });

  /* Fırtına ejderi: kıvrılan gövde üç parçada boyanır, üst üste gelen yerler ayrışsın */
  const ejder = P => ({ ciz(an, i, S = 1) { const F = faz(an, i), c = Tuval(140, 122, 70, 106, S), d = yum(kis(F.o * 1.1, 0, 1)), s = F.s, kx = F.v * 22 - F.g * 13 - F.ac * 8, ky = -F.g * 9 + F.v * 16 + d * 46;
    const P0 = [[-52, -24 + s * 2], [-49, -10], [-32, -5], [-8, -6], [16, -8], [26, -17], [15, -26 + d * 8], [-6, -28 + d * 12], [-20, -38 + d * 22 + s], [-18, -53 + d * 34 + s], [-5 + kx * .45, -63 + ky * .6 + d * 4 + s], [10 + kx * .8, -65 + ky * .9 + s]], r0 = [1.4, 3.6, 5.6, 7.6, 9, 9.6, 9.6, 9.4, 9, 8.4, 7.8, 7.4], N = [];
    for (let k = 0; k < P0.length - 1; k++) for (let j = 0; j < 8; j++) { const t = j / 8, q = [P0[Math.max(0, k - 1)], P0[k], P0[k + 1], P0[Math.min(P0.length - 1, k + 2)]], h = n => .5 * (2 * q[1][n] + (q[2][n] - q[0][n]) * t + (2 * q[0][n] - 5 * q[1][n] + 4 * q[2][n] - q[3][n]) * t * t + (3 * q[1][n] - q[0][n] - 3 * q[2][n] + q[3][n]) * t * t * t); N.push([h(0) + F.x * .4, h(1), ara(r0[k], r0[k + 1], t)]); }
    const nor = k => { const a = N[max(0, k - 1)], b = N[Math.min(N.length - 1, k + 1)], x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
    for (const [a, b] of [[0, 34], [32, 66], [64, N.length - 1]]) { for (let k = a + 3; k < b; k += 5) { const [x, y, r] = N[k], [u, v] = nor(k), m = r * .95; c.poli([x - u * 3.4 + v * m * .7, y - v * 3.4 - u * m * .7], [x - u * 5 + v * (m + 6), y - v * 5 - u * (m + 6)], [x + u * 3 + v * m * .7, y + v * 3 - u * m * .7]); } c.bas(P.diken, { g: 1 }); for (let k = a; k < b; k++) c.kol(N[k][0], N[k][1], N[k + 1][0], N[k + 1][1], N[k][2], N[k + 1][2]); c.bas(P.ana, { g: 4 }); for (let k = a; k < b; k++) { const [u, v] = nor(k), q = N[k], z = N[k + 1]; c.kol(q[0] - v * q[2] * .6, q[1] + u * q[2] * .6, z[0] - v * z[2] * .6, z[1] + u * z[2] * .6, q[2] * .42); } c.bas(P.karin, { g: 1, a: 0, ic: false, kes: true }); for (let k = a + 2; k < b; k += 4) { const [u, v] = nor(k), [x, y, r] = N[k]; c.kol(x - v * r * .3, y + u * r * .3, x - v * r * .95, y + u * r * .95, .5); } c.bas(P.cizgi, { duz: true, ic: false, kes: true }); }
    c.poli([-52 + F.x * .4, -20], [-62, -30 + s * 3], [-55, -31], [-56, -40 + s * 3], [-48, -28]); c.bas(P.diken, { g: 2 });
    const [hx, hy] = N[N.length - 1], ac = F.v > .3 ? 1 : F.g * .5; c.eksen(hx, hy, F.v * 14 - F.g * 18 + d * 30);
    c.poli([-3, -5], [-16, -14 + s], [-11, -6], [-21, -5 + s], [-12, 0], [-19, 7 + s], [-9, 5], [-9, 12], [0, 6]); c.bas(P.yele, { g: 3 });
    c.kol(0, -6, -8, -15, 2, 1.5).kol(-8, -15, -7, -23, 1.5, .7).kol(-8, -14, -15, -18, 1.3, .6); c.bas(P.boynuz, { g: 1 });
    c.poli([-2, 3], [6, 4 + ac * 3], [19, 5 + ac * 9], [17, 8.6 + ac * 9], [5, 10 + ac * 4], [-3, 8]); c.bas(P.koyu, { g: 2 }); if (ac > .3) { c.poli([2, 2], [19, 2], [18, 4 + ac * 8], [5, 4 + ac * 4]); c.bas('#6a1a3c', { duz: true }); c.poli([16, 5 + ac * 8], [17.6, 1 + ac * 8], [18.6, 5.4 + ac * 8]).poli([11, 4.4 + ac * 6.4], [12.4, 1.4 + ac * 6], [13.6, 5 + ac * 6.6]); c.bas('#ffffff', { duz: true, ic: false }); }
    c.poli([-8, 1], [-7, -6], [0, -9], [8, -7], [12, -4.6], [21, -5], [24, -1], [22, 3.4], [10, 5], [0, 7], [-6, 6]); c.bas(P.ana, { g: 3 }); c.poli([18, 3], [19.4, 7.4], [21, 2.8]).poli([12, 4], [13.2, 7.4], [14.6, 3.8]); c.bas('#ffffff', { g: 1, a: 0 }); c.nokta(20.6, -3, K, 1.4, 1.2);
    if (F.ac > .4 || F.o > .3) { c.kol(2, -2.4, 8, -1.4, .8); c.bas(K, { duz: true, ic: false }); } else { c.poli([1, -4.6], [8.6, -2.6], [7, .6], [2, .2]); c.bas(P.goz, { g: 1 }); c.nokta(5, -2.8, K, 1.2, 2.6); c.poli([-.6, -6.6], [9.6, -4], [9.4, -2.4], [0, -4.4]); c.bas(P.koyu, { g: 1 }); }
    for (let j = 0; j < 14; j++) c.nokta(20 - j * 1.1, 1.4 + j * .9 + sin(j * .5 + F.t * 6.28) * 1.6, P.yele, 1.2, 1.2); c.duz(); return son(c, F); } });

  const Y = {
    gjole: jole({ ana: '#f0a83a', ic: '#fff0a8' }), bulut: bulut({ ana: '#c9d4f5', simsek: '#ffd23e' }), totem: totem({ ana: '#c9b79c', koyu: '#8f7d72', altin: '#ffc93c', tas: '#3fd3c4', goz: '#5cf0ff' }), gyarasa: yarasa({ ana: '#e8e0ff', karin: '#ffffff', kanat: '#8a7ad8', kanat2: '#6a5cb8', goz: '#ff7a8a' }),
    ejder: Object.assign(ejder({ ana: '#3f8fd8', koyu: '#2a5fa8', karin: '#ffe9b8', cizgi: '#d9a86a', diken: '#ffd23e', yele: '#f4f0ff', boynuz: '#ffe0a0', goz: '#ffe45c' }), { olc: 1.5 }),
    jole: jole({ ana: '#2fb8a6', ic: '#8df0d4' }), kjole: jole({ ana: '#8a5be0', ic: '#d8b2ff', tepe: '#7ff0ff' }),
    yengec: yengec({ ana: '#ff6a4a', koyu: '#c23c3c', karin: '#ffd0a0', diken: '#ffd257' }),
    yarasa: yarasa({ ana: '#5a4a8c', karin: '#9a86d0', kanat: '#3c2f66', kanat2: '#2f2452', goz: '#ffe45c' }), kyarasa: yarasa({ ana: '#2f7f9e', karin: '#8fe0ea', kanat: '#1f5676', kanat2: '#17405c', goz: '#ff9ad8' }),
    mantar: mantar({ sapka: '#e0524e', benek: '#fff1d6', govde: '#ffe0b8', ayak: '#b0704a' }), kmantar: mantar({ sapka: '#3f6fd8', benek: '#a8f4ff', govde: '#d5dcff', ayak: '#5a5a9c', kristal: '#7ff0ff' }),
    golem: golem({ ana: '#7d86a8', koyu: '#59607f', kristal: '#ff7ac8', goz: '#ffe45c' }),
    kaptan: Object.assign(yengec({ ana: '#e8453c', koyu: '#a82a38', karin: '#ffc48a', diken: '#f2c14a', sapka: korsan }), { olc: 1.9 }),
    titan: Object.assign(golem({ ana: '#5c5a94', koyu: '#403c70', kristal: '#5cf0ff', goz: '#ff5ca8', tac: true }), { olc: 1.7 }),
  };
  for (const k in Y) { Y[k].id = k; const f = Y[k].ciz, o = Y[k].olc || 1; Y[k].ciz = (an, i, S = 1) => f(an, i, S * o); }
  return Y;
})();
if (typeof module !== 'undefined') module.exports = YARATIK;
