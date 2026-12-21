/* Mahalle Potası — top fiziği. Three.js'e bağlı değildir, Node içinde de çalışır.
   Birimler metre ve saniye. Çemberin merkezi dinlenmede (0, 3.05, 0), saha +z yönünde uzanır. */
const Fizik = (() => {
  'use strict';
  const { hypot, sin, cos, tan, sqrt, atan2, PI, max, min, abs } = Math;
  const YER = 9.81, r = .12, R = .225, Y = 3.05, TEL = .014, DT = 1 / 240;
  const PANO = { y: 3.43, z: -.395, h: [.9, .53, .02] };

  // Hızı n yönündeki çarpmaya göre yansıtır; e: esneklik, s: sürtünme. Çarpma şiddetini döndürür.
  function sek(b, nx, ny, nz, e, s, wx = 0, wy = 0, wz = 0) {
    const vx = b.vx - wx, vy = b.vy - wy, vz = b.vz - wz, vn = vx * nx + vy * ny + vz * nz; if (vn >= 0) return 0;
    const tx = vx - vn * nx, ty = vy - vn * ny, tz = vz - vn * nz;
    b.vx = wx + tx * s - e * vn * nx; b.vy = wy + ty * s - e * vn * ny; b.vz = wz + tz * s - e * vn * nz; return -vn;
  }
  function kutu(b, x, y, z, h, e, s, wx, wy, wz) {
    const dx = b.x - x, dy = b.y - y, dz = b.z - z, qx = max(-h[0], min(h[0], dx)), qy = max(-h[1], min(h[1], dy)), qz = max(-h[2], min(h[2], dz));
    let nx = dx - qx, ny = dy - qy, nz = dz - qz, d = hypot(nx, ny, nz); if (d >= r) return 0;
    if (d < 1e-6) { const a = [h[0] - abs(dx), h[1] - abs(dy), h[2] - abs(dz)], k = a.indexOf(min(...a)); nx = ny = nz = 0; if (k === 0) nx = dx < 0 ? -1 : 1; else if (k === 1) ny = dy < 0 ? -1 : 1; else nz = dz < 0 ? -1 : 1; b.x += nx * (a[k] + r); b.y += ny * (a[k] + r); b.z += nz * (a[k] + r); }
    else { nx /= d; ny /= d; nz /= d; b.x += nx * (r - d); b.y += ny * (r - d); b.z += nz * (r - d); }
    return sek(b, nx, ny, nz, e, s, wx, wy, wz);
  }
  // Halka: eksen 'y' (çember) ya da 'z' (asılı lastik)
  function halka(b, x, y, z, RR, tel, eks, e, wx = 0, wy = 0, wz = 0) {
    const dx = b.x - x, dy = b.y - y, dz = b.z - z, p = eks === 'y' ? dz : dy, d = hypot(dx, p) || 1e-6, qx = dx / d * RR, qp = p / d * RR;
    let nx = dx - qx, ny = eks === 'y' ? dy : dy - qp, nz = eks === 'y' ? dz - qp : dz; const L = hypot(nx, ny, nz); if (L >= r + tel || L < 1e-6) return 0;
    nx /= L; ny /= L; nz /= L; const it = r + tel - L; b.x += nx * it; b.y += ny * it; b.z += nz * it; return sek(b, nx, ny, nz, e, .96, wx, wy, wz);
  }

  const dunya = (o = {}) => ({ pota: null, engel: [], ruzgar: 0, ...o });
  const sabit = { x: 0, z: 0, vx: 0, vz: 0 };
  // Bir fizik adımı. ol(ad, şiddet) ses ve efekt için çağrılır.
  function adim(b, w, t, ol) {
    const dt = DT, c = w.pota ? w.pota(t) : sabit, py = b.y, pz = b.z; let k;
    b.vy -= YER * dt; b.vx += w.ruzgar * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.t = (b.t || 0) + dt;
    if ((k = halka(b, c.x, Y, c.z, R, TEL, 'y', .5, c.vx, 0, c.vz)) > .15) { b.cember = (b.cember || 0) + 1; if (ol) ol('cember', k); }
    if ((k = kutu(b, c.x, PANO.y, c.z + PANO.z, PANO.h, .62, .97, c.vx, 0, c.vz)) > .15) { if (!b.gir) b.pano = true; if (ol) ol('pano', k); }
    kutu(b, c.x, Y - .02, c.z - .31, [.05, .02, .07], .4, .95, c.vx, 0, c.vz);
    kutu(b, c.x, 1.5, c.z - 1.35, [.09, 1.5, .09], .4, .95);
    for (const e of w.engel) {
      const p = e.p(t), g = e.hiz ? e.hiz(t) : null, v = g || [0, 0, 0];
      if (e.tip === 'kutu') k = kutu(b, p[0], p[1], p[2], e.h, e.e, e.s ?? .9, ...v);
      else if (e.tip === 'halka') { k = halka(b, p[0], p[1], p[2], e.R, e.tel, 'z', .5, ...v); if (pz > p[2] && b.z <= p[2] && hypot(b.x - p[0], b.y - p[1]) < e.R) { if (!b.lastik && ol) ol('gecti', 1); b.lastik = true; } }
      if (k > .15 && ol) ol(e.ses || 'pano', k, e);
    }
    const dx = b.x - c.x, dz = b.z - c.z, d = hypot(dx, dz);
    if (!b.gir && py > Y && b.y <= Y && b.vy < 0 && d < R) { b.gir = true; }
    if (b.gir && !b.sayi) {      // file topu yavaşlatır
      if (b.y > Y - .45 && b.y < Y + .05) { const f = 1 - 7 * dt; b.vx = c.vx + (b.vx - c.vx) * f; b.vz = c.vz + (b.vz - c.vz) * f; if (b.vy < -2.6) b.vy += 26 * dt; if (d > .11 && b.y < Y - .1) { const a = (d - .11) / d; b.x -= dx * a; b.z -= dz * a; } }
      if (b.y > Y + r) b.gir = false;
      if (b.y < Y - .3) { b.sayi = true; b.deliksiz = !b.cember && !b.pano; if (ol) ol('basket', 1); }
    }
    if (b.y < r) { b.y = r; k = -b.vy; b.vy = k > .5 ? k * .74 : 0; b.vx *= .985; b.vz *= .985; b.yer = (b.yer || 0) + 1; if (k > .5 && ol) ol('yer', k); }
    if (b.z < -2.88) { b.z = -2.88; b.vz = abs(b.vz) * .35; b.vy *= .8; if (ol) ol('tel', 1); }
    if (abs(b.x) > 11) { b.x = 11 * Math.sign(b.x); b.vx *= -.4; }
  }
  // p: atış noktası, v: hız, th: yükseliş açısı, a: sağa sola sapma (radyan, + sağ)
  function atis(p, v, th, a = 0) { const d = hypot(p[0], p[2]) || 1, x = -p[0] / d, z = -p[2] / d, c = cos(a), s = sin(a), h = v * cos(th); return { x: p[0], y: p[1], z: p[2], vx: (x * c - z * s) * h, vy: v * sin(th), vz: (z * c + x * s) * h }; }
  function dene(p, v, th, a, w, t0 = 0, sure = 4) { const b = atis(p, v, th, a); for (let i = 0, n = sure / DT; i < n; i++) { adim(b, w, t0 + i * DT); if (b.sayi || b.yer) break; } return b; }
  const kabul = (b, k) => !!b.sayi && (!k || (k === 'panya' ? !!b.pano : k === 'lastik' ? !!b.lastik : true));
  // Verilen açıyla çemberin tam ortasından geçen atış (rüzgâr hesaba katılır)
  function orta(p, th, ruz) {
    const dy = Y - p[1], bx = -p[0], bz = -p[2]; let T = 0, v = 0, hx = bx, hz = bz;
    for (let i = 0; i < 8; i++) { hx = bx - ruz * T * T / 2; const D = hypot(hx, hz), alt = D * tan(th) - dy; if (alt <= 0) return null; v = sqrt(YER * D * D / (2 * cos(th) ** 2 * alt)); T = D / (v * cos(th)); }
    return { v, th, a: atan2(bx * hz - bz * hx, bx * hx + bz * hz) };
  }
  // Bir noktadan en rahat atış: ideal hız, açı, sapma ve hız payı (m/sn)
  function coz(p, w, kosul) {
    const o = PI / 4 + atan2(Y - p[1], hypot(p[0], p[2])) / 2; let son = null;
    const olc = c => { let n = 0; for (const y of [-1, 1]) for (let k = y > 0 ? 0 : 1; k < 14; k++) { if (!kabul(dene(p, c.v + y * k * .02, c.th, c.a, w), kosul)) break; n++; } return n * .02; };
    if (kosul === 'panya') { for (const th of [1.0, 1.08]) for (let a = -.24; a <= .24; a += .015) for (let v = 6; v < 11; v += .06) if (kabul(dene(p, v, th, a, w), kosul)) { const c = { v, th, a }; c.pay = olc(c); if (!son || c.pay > son.pay) son = c; } }
    else for (const ek of [.1, .16, .05, .24, .32, -.05]) { const c = orta(p, min(1.35, o + ek), w.ruzgar); if (!c) continue; c.pay = olc(c); if (!son || c.pay > son.pay) son = c; if (c.pay >= .1) break; }
    return son || { v: 8, th: o + .1, a: 0, pay: 0 };
  }
  return { r, R, Y, DT, PANO, adim, atis, dene, coz, kabul, dunya };
})();
