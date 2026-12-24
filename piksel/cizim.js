/* Fusion Squad — piksel çizim motoru.
   Resim dosyası yoktur: her sprite katman katman boyanır. Bir katman = bir malzeme. Katmanın ışığı ve gölgesi kenarına bakarak,
   dış çizgisi ise altındaki katmana göre kendiliğinden çıkar. S ölçeği büyütülünce aynı tarif büyük portre verir. */
const Cizim = (() => {
  'use strict';
  const { min, max, round, floor, ceil, abs, sin, cos, hypot, PI, sqrt, atan2 } = Math, D = PI / 180;
  const kis = (v, a, b) => v < a ? a : v > b ? b : v, ara = (a, b, t) => a + (b - a) * t;

  /* ---- renk ---- */
  const oku = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const paket = (r, g, b) => (255 << 24 | b << 16 | g << 8 | r) >>> 0;
  const hsl = ([r, g, b]) => { r /= 255; g /= 255; b /= 255; const M = max(r, g, b), m = min(r, g, b), l = (M + m) / 2, d = M - m; if (!d) return [0, 0, l]; const s = d / (1 - abs(2 * l - 1)); return [(M === r ? (g - b) / d + 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 % 360, s, l]; };
  const rgb = (h, s, l) => { const f = n => { const k = (n + h / 30) % 12; return round(255 * (l - s * min(l, 1 - l) * max(-1, min(k - 3, 9 - k, 1)))); }; return [f(0), f(8), f(4)]; };
  const kay = (h, hedef, m) => { let d = ((hedef - h + 540) % 360) - 180; return (h + kis(d, -m, m) + 360) % 360; };
  const onbellek = {};
  /* Tek renkten beş ton: çizgi, gölge, ana, ışık, parıltı. Gölge mora, ışık sarıya kayar. */
  const tonlar = hex => onbellek[hex] || (onbellek[hex] = (() => { const [h, s, l] = hsl(oku(hex)), t = (dh, m, ds, L) => paket(...rgb(s < .04 ? 250 : kay(h, dh, m), kis(s < .04 ? .08 : s * ds, 0, 1), kis(L, 0, 1))); return { k: t(255, 26, .95, l * .34 + .02), g: t(255, 16, 1, l * .7), o: paket(...oku(hex)), a: t(52, 12, 1, l + (1 - l) * .34), p: t(52, 16, .8, l + (1 - l) * .72) }; })());
  const tenler = {}; const tenTon = hex => tenler[hex] || (tenler[hex] = (() => { const [h, s, l] = hsl(oku(hex)), t = (dh, m, ds, L) => paket(...rgb(kay(h, dh, m), kis(s * ds, 0, 1), kis(L, 0, 1))); return { k: t(300, 12, .7, l * .42), g: t(330, 9, .82, l * .8), o: paket(...oku(hex)), a: t(50, 8, 1, l + (1 - l) * .3), p: t(50, 8, .8, l + (1 - l) * .6) }; })());
  const css = u => `rgb(${u & 255},${u >> 8 & 255},${u >> 16 & 255})`;
  const tek = hex => paket(...oku(hex));

  /* ---- tuval ---- */
  function Tuval(gen, yuk, ox, oy, S = 1) {
    const W = round(gen * S), H = round(yuk * S), px = new Uint32Array(W * H), m = new Uint8Array(W * H); let x0, y0, x1, y1;
    const c = { W, H, S, px, ox: ox * S, oy: oy * S, d: null };
    const temiz = () => { m.fill(0); x0 = W; y0 = H; x1 = -1; y1 = -1; }; temiz();
    /* d: o an geçerli dönüşüm (konum + açı), gövde parçaları kendi ekseninde yazılabilsin diye */
    const X = (x, y) => { const d = c.d; if (d) { const q = x * d.c - y * d.s + d.x; y = x * d.s + y * d.c + d.y; x = q; } return [x * S + c.ox, y * S + c.oy]; };
    const isle = (x, y) => { if (x < 0 || y < 0 || x >= W || y >= H) return; m[y * W + x] = 1; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; };
    c.eksen = (x, y, a = 0) => { c.d = { x, y, c: cos(a * D), s: sin(a * D) }; return c; }; c.duz = () => { c.d = null; return c; };
    c.poli = (...n) => { const P = n.map(([x, y]) => X(x, y)); let a = 1e9, b = -1e9; for (const p of P) { a = min(a, p[1]); b = max(b, p[1]); } for (let y = max(0, floor(a)); y <= min(H - 1, ceil(b)); y++) { const k = []; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], Y = y + .5; if ((p[1] <= Y) !== (q[1] <= Y)) k.push(p[0] + (Y - p[1]) / (q[1] - p[1]) * (q[0] - p[0])); } k.sort((u, v) => u - v); for (let i = 0; i + 1 < k.length; i += 2) for (let x = round(k[i]); x < max(round(k[i + 1]), round(k[i]) + 1); x++) isle(x, y); } return c; };
    c.elips = (x, y, rx, ry = rx) => { const [a, b] = X(x, y); rx *= S; ry *= S; for (let j = floor(b - ry); j <= b + ry; j++) for (let i = floor(a - rx); i <= a + rx; i++) if (((i + .5 - a) / rx) ** 2 + ((j + .5 - b) / ry) ** 2 <= 1) isle(i, j); return c; };
    c.kol = (xa, ya, xb, yb, r1, r2 = r1) => { const [a, b] = X(xa, ya), [e, f] = X(xb, yb); r1 *= S; r2 *= S; const R = max(r1, r2), dx = e - a, dy = f - b, L = dx * dx + dy * dy || 1; for (let j = floor(min(b, f) - R); j <= max(b, f) + R; j++) for (let i = floor(min(a, e) - R); i <= max(a, e) + R; i++) { const u = i + .5, v = j + .5, t = kis(((u - a) * dx + (v - b) * dy) / L, 0, 1), r = ara(r1, r2, t); if ((u - a - dx * t) ** 2 + (v - b - dy * t) ** 2 <= r * r) isle(i, j); } return c; };
    c.sil = (x, y, rx, ry = rx) => { const [a, b] = X(x, y); rx *= S; ry *= S; for (let j = max(0, floor(b - ry)); j <= min(H - 1, b + ry); j++) for (let i = max(0, floor(a - rx)); i <= min(W - 1, a + rx); i++) if (((i + .5 - a) / rx) ** 2 + ((j + .5 - b) / ry) ** 2 <= 1) m[j * W + i] = 0; return c; };
    const M = (x, y) => x >= 0 && y >= 0 && x < W && y < H && m[y * W + x];
    const G = (x, y) => x < 0 || y < 0 || x >= W || y >= H || m[y * W + x]; // ışık hesabında tuvalin dışı dolu sayılır, kenarda çizgi çıkmaz
    /* Katmanı bas. g: gölge kalınlığı, a: ışık kalınlığı, ic: altındakine çizgi çek, kes: yalnız dolu yere bas */
    c.bas = (renk, { g = 2, a = 1, ic = true, kes = false, duz = false, y = 1 } = {}) => {
      const T = typeof renk === 'string' ? tonlar(renk) : renk; g = max(1, round(g * S)); const ai = a ? max(1, round(a * S)) : 0;
      if (x1 >= x0) { if (ic) for (let j = max(0, y0 - 1); j <= min(H - 1, y1 + 1); j++) for (let i = max(0, x0 - 1); i <= min(W - 1, x1 + 1); i++) { const k = j * W + i; if (!m[k] && px[k] && (M(i - 1, j) || M(i + 1, j) || M(i, j - 1) || M(i, j + 1))) px[k] = T.k; }
        for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const k = j * W + i; if (!m[k] || (kes && !px[k])) continue; px[k] = duz ? T.o : !G(i - g * y, j + ceil(g / 2)) || !G(i, j + g) ? T.g : ai && (!G(i + ai * y, j - ai) || !G(i, j - ai)) ? T.a : T.o; } }
      temiz(); return c; };
    c.nokta = (x, y, renk, w = 1, h = 1) => { const [a, b] = X(x, y), u = typeof renk === 'string' ? tek(renk) : renk; for (let j = 0; j < round(h * S); j++) for (let i = 0; i < round(w * S); i++) { const p = round(a) + i, q = round(b) + j; if (p >= 0 && q >= 0 && p < W && q < H) px[q * W + p] = u; } return c; };
    /* Bütün sprite'ın dış çizgisi */
    c.cizgi = (renk = '#1a1228') => { const u = tek(renk), n = px.slice(); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i; if (!n[k] && ((i && n[k - 1]) || (i < W - 1 && n[k + 1]) || (j && n[k - W]) || (j < H - 1 && n[k + W]))) px[k] = u; } return c; };
    c.don = (a) => { if (!a) return c; const n = px.slice(), C = cos(-a * D), Z = sin(-a * D), mx = c.ox, my = c.oy - 20 * S; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const u = i + .5 - mx, v = j + .5 - my, p = floor(u * C - v * Z + mx), q = floor(u * Z + v * C + my); px[j * W + i] = p >= 0 && q >= 0 && p < W && q < H ? n[q * W + p] : 0; } return c; };
    c.kaydir = (dx, dy) => { dx = round(dx * S); dy = round(dy * S); const n = px.slice(); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const p = i - dx, q = j - dy; px[j * W + i] = p >= 0 && q >= 0 && p < W && q < H ? n[q * W + p] : 0; } return c; };
    c.resim = () => { const t = document.createElement('canvas'); t.width = W; t.height = H; const x = t.getContext('2d'), d = x.createImageData(W, H); new Uint32Array(d.data.buffer).set(px); x.putImageData(d, 0, 0); t.ox = c.ox; t.oy = c.oy; return t; };
    return c;
  }

  /* ---- iskelet ---- */
  const eklem = (ax, ay, bx, by, l1, l2, yon) => { let dx = bx - ax, dy = by - ay, d = hypot(dx, dy) || .01; const L = l1 + l2 - .05; if (d > L) { dx *= L / d; dy *= L / d; d = L; } const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = sqrt(max(0, l1 * l1 - a * a)); return { x: ax + dx * a / d + yon * dy * h / d, y: ay + dy * a / d - yon * dx * h / d, ux: ax + dx, uy: ay + dy }; };
  /* Duruş alanları: h kalça kayması, t gövde eğimi, k kafa kayması, e1/e2 yakın/uzak el (omuza göre), a1/a2 ayaklar, s silah açısı, y yükseklik, r bütün dönüş, w kumaş savrulması */
  const TEMEL = { h: [0, 0], t: 3, k: [0, 0], e1: [2, 13], e2: [7, 11], a1: [-5, 0], a2: [5, 0], s: -45, y: 0, r: 0, w: 0, x: 0 };
  const karis = (A, B, t) => { const o = {}; for (const n in A) { const a = A[n], b = B[n] ?? a; o[n] = Array.isArray(a) ? [ara(a[0], b[0], t), ara(a[1], b[1], t)] : ara(a, b, t); } return o; };
  const yum = t => t * t * (3 - 2 * t);
  /* K: [[t, duruş, 'keskin'?], ...] */
  const anahtar = (B, K, t) => { let a = [0, {}]; for (const k of K) { if (t <= k[0]) { const u = (t - a[0]) / (k[0] - a[0] || 1); return karis({ ...B, ...a[1] }, { ...B, ...k[1] }, k[2] ? 1 - (1 - u) ** 3 : yum(u)); } a = k; } return { ...B, ...a[1] }; };

  /* Silah türüne göre bekleme, vuruş ve güç duruşları */
  const TUR = {
    katana: { dur: { h: [0, 1], t: 8, e1: [4, 10], e2: [9, 9], a1: [-8, 0], a2: [6, 0], s: -38 },
      vur: [[.28, { t: -10, e1: [-7, -4], e2: [0, 0], s: -150, h: [-2, 2], k: [-1, 0], a1: [-9, 0], a2: [8, -1] }], [.45, { t: 24, e1: [14, 8], e2: [12, 10], s: 38, h: [5, 4], a1: [-12, 0], a2: [14, 0], w: 3 }, 1], [.68, { t: 22, e1: [13, 10], e2: [11, 11], s: 48, h: [5, 4], a1: [-12, 0], a2: [14, 0], w: 1 }], [1, {}]],
      guc: [[.3, { t: 26, h: [-2, 7], e1: [-6, 10], e2: [-1, 11], s: 172, a1: [-12, 0], a2: [8, 0], k: [2, 1] }], [.62, { t: 28, h: [-2, 8], e1: [-7, 10], e2: [-2, 11], s: 176, a1: [-13, 0], a2: [8, 0], k: [2, 1] }], [.74, { t: 34, h: [8, 6], e1: [16, 0], e2: [-6, 8], s: -8, a1: [-14, 0], a2: [18, 0], w: 4 }, 1], [1, { t: 26, h: [6, 5], e1: [15, 1], e2: [-5, 9], s: -4, a1: [-13, 0], a2: [16, 0], w: 2 }]] },
    yumruk: { dur: { h: [0, 1], t: 9, e1: [4, 10], e2: [12, 6], a1: [-8, 0], a2: [6, 0], s: 0 },
      vur: [[.28, { t: -8, e1: [-9, 5], e2: [12, 1], h: [-3, 2], a1: [-10, 0], a2: [7, 0] }], [.45, { t: 26, e1: [17, 0], e2: [-3, 7], h: [6, 3], a1: [-13, 0], a2: [13, 0], w: 3 }, 1], [.68, { t: 24, e1: [16, 1], e2: [-3, 8], h: [6, 3], a1: [-13, 0], a2: [13, 0], w: 1 }], [1, {}]],
      guc: [[.3, { t: -14, e1: [-9, -3], e2: [9, -7], h: [-2, 5], a1: [-10, 0], a2: [8, 0] }], [.6, { t: -18, e1: [-10, -5], e2: [10, -9], h: [-3, 6], a1: [-10, 0], a2: [8, 0], w: -2 }], [.74, { t: 32, e1: [17, 3], e2: [-6, 6], h: [8, 5], a1: [-14, 0], a2: [17, 0], w: 4 }, 1], [1, { t: 28, e1: [16, 4], e2: [-5, 7], h: [7, 5], a1: [-14, 0], a2: [16, 0], w: 2 }]] },
    yay: { dur: { h: [0, 0], t: 2, e1: [3, 11], e2: [13, 7], a1: [-6, 0], a2: [5, 0], s: 14 },
      vur: [[.3, { t: -3, e1: [-6, 0], e2: [16, 0], s: 0, h: [-1, 1], a1: [-9, 0], a2: [8, 0] }], [.5, { t: -4, e1: [-8, 0], e2: [16, 0], s: 0, h: [-1, 1], a1: [-9, 0], a2: [8, 0] }], [.58, { t: 2, e1: [-9, 2], e2: [16, 0], s: 4, h: [0, 1], a1: [-9, 0], a2: [8, 0], w: 2 }, 1], [1, {}]],
      guc: [[.3, { t: -14, e1: [-2, 4], e2: [10, -13], s: -58, h: [-1, 3], k: [-1, -1], a1: [-9, 0], a2: [7, 0] }], [.62, { t: -18, e1: [-7, 6], e2: [10, -14], s: -58, h: [-2, 3], k: [-2, -1], a1: [-9, 0], a2: [7, 0], w: 2 }], [.72, { t: -10, e1: [-8, -2], e2: [11, -13], s: -52, h: [-1, 2], a1: [-9, 0], a2: [7, 0], w: 4 }, 1], [1, { t: -8, e1: [-8, 0], e2: [12, -11], s: -46, h: [-1, 2], a1: [-9, 0], a2: [7, 0], w: 1 }]] },
    cekic: { dur: { h: [0, 1], t: 5, e1: [4, 3], e2: [9, 9], a1: [-9, 0], a2: [7, 0], s: -148 },
      vur: [[.34, { t: -16, e1: [-7, -7], e2: [1, -8], s: -140, h: [-3, 2], a1: [-10, 0], a2: [8, -1] }], [.5, { t: 34, e1: [12, 11], e2: [14, 9], s: 44, h: [6, 6], a1: [-13, 0], a2: [14, 0], w: 3 }, 1], [.74, { t: 32, e1: [12, 12], e2: [14, 10], s: 47, h: [6, 6], a1: [-13, 0], a2: [14, 0], w: 1 }], [1, {}]],
      guc: [[.32, { t: -20, e1: [-3, -12], e2: [5, -13], s: -100, h: [-1, 0], a1: [-9, 0], a2: [8, 0], y: 4 }], [.58, { t: -20, e1: [-3, -13], e2: [5, -14], s: -104, h: [-1, 0], a1: [-7, -3], a2: [7, -5], y: 14 }], [.72, { t: 34, e1: [11, 13], e2: [14, 11], s: 55, h: [5, 9], a1: [-13, 0], a2: [14, 0], w: 5 }, 1], [1, { t: 30, e1: [11, 13], e2: [14, 11], s: 53, h: [5, 8], a1: [-13, 0], a2: [14, 0], w: 1 }]] },
    yelpaze: { dur: { h: [0, 0], t: 1, e1: [6, 11], e2: [7, 12], a1: [-5, 0], a2: [5, 0], s: -4 },
      vur: [[.32, { t: -8, e1: [-9, 0], e2: [8, 8], s: -165, h: [-2, 1], a1: [-8, 0], a2: [6, 0] }], [.5, { t: 16, e1: [15, -1], e2: [-3, 9], s: -14, h: [4, 2], a1: [-10, 0], a2: [11, 0], w: 5 }, 1], [.72, { t: 14, e1: [15, 1], e2: [-3, 9], s: 0, h: [4, 2], a1: [-10, 0], a2: [11, 0], w: 2 }], [1, {}]],
      guc: [[.3, { t: 6, e1: [9, 9], e2: [6, 6], s: 20, h: [0, 3], a1: [-7, 0], a2: [7, 0] }], [.6, { t: -12, e1: [6, -13], e2: [-7, 4], s: -80, h: [0, -1], k: [-1, -1], a1: [-5, 0], a2: [6, 0], y: 5, w: 4 }, 1], [.8, { t: -14, e1: [7, -13], e2: [-8, 2], s: -66, h: [0, -1], k: [-1, -1], a1: [-4, 0], a2: [5, -1], y: 7, w: 6 }], [1, { t: -8, e1: [6, -10], e2: [-7, 4], s: -70, h: [0, 0], a1: [-5, 0], a2: [5, 0], y: 2, w: 3 }]] },
    hancer: { dur: { h: [0, 4], t: 20, e1: [-5, 9], e2: [12, 5], a1: [-10, 0], a2: [7, 0], s: 150, k: [2, 1] },
      vur: [[.26, { t: 6, e1: [-9, -2], e2: [6, 8], s: -150, h: [-3, 6], a1: [-11, 0], a2: [8, 0] }], [.42, { t: 34, e1: [16, 3], e2: [-8, 3], s: 22, h: [7, 6], a1: [-15, 0], a2: [14, 0], w: 5 }, 1], [.68, { t: 32, e1: [15, 6], e2: [-8, 2], s: 40, h: [7, 6], a1: [-15, 0], a2: [14, 0], w: 3 }], [1, {}]],
      guc: [[.3, { t: 10, e1: [8, -3], e2: [9, -2], s: -95, h: [0, 3], k: [1, 1], a1: [-8, 0], a2: [6, 0] }], [.58, { t: 8, e1: [8, -4], e2: [9, -3], s: -92, h: [0, 3], k: [1, 1], a1: [-8, 0], a2: [6, 0], w: 3 }], [.72, { t: 40, e1: [17, -3], e2: [-10, -2], s: -20, h: [8, 8], a1: [-16, 0], a2: [15, 0], w: 6 }, 1], [1, { t: 36, e1: [16, 0], e2: [-9, 0], s: -10, h: [7, 7], a1: [-15, 0], a2: [14, 0], w: 3 }]] },
  };
  TUR.mizrak = { dur: { h: [0, 1], t: 7, e1: [-1, 11], e2: [12, 8], a1: [-9, 0], a2: [7, 0], s: -10 },
      vur: [[.28, { t: -6, e1: [-11, 4], e2: [6, 3], s: -4, h: [-4, 3], a1: [-11, 0], a2: [8, 0] }], [.45, { t: 26, e1: [9, 4], e2: [16, -2], s: 0, h: [7, 4], a1: [-15, 0], a2: [15, 0], w: 4 }, 1], [.68, { t: 24, e1: [8, 5], e2: [16, -1], s: 2, h: [7, 4], a1: [-15, 0], a2: [15, 0], w: 2 }], [1, {}]],
      guc: [[.3, { t: -12, e1: [-9, -4], e2: [4, -9], s: -28, h: [-3, 3], a1: [-11, 0], a2: [8, 0] }], [.6, { t: -14, e1: [-11, -3], e2: [3, -8], s: -24, h: [-4, 5], a1: [-12, 0], a2: [8, 0], w: 2 }], [.73, { t: 34, e1: [13, 2], e2: [16, -4], s: 4, h: [9, 6], a1: [-17, 0], a2: [17, 0], w: 6 }, 1], [1, { t: 30, e1: [12, 3], e2: [16, -3], s: 4, h: [8, 6], a1: [-16, 0], a2: [16, 0], w: 3 }]] };
  /* Asa ön elde durur, yüzü kapatmaz */
  TUR.asa = { dur: { h: [0, 0], t: 1, e1: [0, 11], e2: [14, 5], a1: [-5, 0], a2: [5, 0], s: -80 },
      vur: [[.32, { t: -10, e1: [-6, 6], e2: [7, -7], s: -112, h: [-2, 1], a1: [-8, 0], a2: [6, 0] }], [.5, { t: 16, e1: [-6, 7], e2: [16, -2], s: -28, h: [4, 2], a1: [-10, 0], a2: [11, 0], w: 5 }, 1], [.72, { t: 14, e1: [-5, 8], e2: [16, -1], s: -24, h: [4, 2], a1: [-10, 0], a2: [11, 0], w: 2 }], [1, {}]],
      guc: [[.3, { t: 6, e1: [5, 7], e2: [12, 4], s: -84, h: [0, 3], a1: [-7, 0], a2: [7, 0] }], [.6, { t: -12, e1: [-10, 1], e2: [11, -11], s: -76, h: [0, -1], k: [-1, -1], a1: [-5, 0], a2: [6, 0], y: 5, w: 4 }, 1], [.8, { t: -10, e1: [-11, -2], e2: [13, -10], s: -66, h: [0, -1], k: [0, -1], a1: [-4, 0], a2: [5, -1], y: 7, w: 6 }], [1, { t: -4, e1: [-7, 4], e2: [13, -5], s: -74, h: [0, 0], a1: [-5, 0], a2: [5, 0], y: 2, w: 3 }]] };
  /* Kılıç ve kalkan: kalkan ön elde, kılıç yakın elde */
  TUR.kalkan = { dur: { h: [0, 1], t: 5, e1: [-6, 9], e2: [10, 7], a1: [-8, 0], a2: [6, 0], s: -212 },
      vur: [[.28, { t: -10, e1: [-9, -5], e2: [9, 5], s: -140, h: [-2, 2], a1: [-9, 0], a2: [8, -1] }], [.45, { t: 24, e1: [15, 6], e2: [2, 8], s: 30, h: [6, 4], a1: [-13, 0], a2: [14, 0], w: 4 }, 1], [.68, { t: 22, e1: [14, 8], e2: [3, 8], s: 42, h: [6, 4], a1: [-13, 0], a2: [14, 0], w: 2 }], [1, {}]],
      guc: [[.3, { t: 14, e1: [-8, 6], e2: [9, 6], s: -190, h: [-1, 6], a1: [-10, 0], a2: [8, 0] }], [.6, { t: -8, e1: [3, -14], e2: [8, 4], s: -92, h: [0, -1], k: [-1, -1], a1: [-6, 0], a2: [6, 0], y: 5, w: 4 }, 1], [.8, { t: -10, e1: [4, -14], e2: [9, 2], s: -88, h: [0, -1], k: [-1, -1], a1: [-5, 0], a2: [6, -1], y: 8, w: 6 }], [1, { t: -4, e1: [4, -12], e2: [9, 4], s: -84, h: [0, 0], a1: [-6, 0], a2: [6, 0], y: 2, w: 3 }]] };
  /* Tırpan: omuzda taşınır, yatay biçer */
  TUR.tirpan = { dur: { h: [0, 1], t: 4, e1: [1, 7], e2: [9, 10], a1: [-7, 0], a2: [6, 0], s: -142 },
      vur: [[.32, { t: -14, e1: [-9, -3], e2: [0, -3], s: -160, h: [-3, 2], a1: [-10, 0], a2: [8, -1] }], [.48, { t: 22, e1: [14, 2], e2: [6, 5], s: -12, h: [6, 4], a1: [-13, 0], a2: [14, 0], w: 5 }, 1], [.72, { t: 20, e1: [14, 3], e2: [6, 6], s: -6, h: [6, 4], a1: [-13, 0], a2: [14, 0], w: 2 }], [1, {}]],
      guc: [[.3, { t: -8, e1: [-2, -12], e2: [5, -12], s: -112, h: [-1, 0], a1: [-7, 0], a2: [7, 0], y: 4, w: 2 }], [.6, { t: -12, e1: [-4, -13], e2: [4, -13], s: -122, h: [-1, 0], a1: [-5, -3], a2: [6, -5], y: 13, w: 5 }], [.73, { t: 26, e1: [15, 1], e2: [7, 5], s: -10, h: [8, 5], a1: [-15, 0], a2: [16, 0], w: 7 }, 1], [1, { t: 22, e1: [14, 2], e2: [6, 6], s: -4, h: [7, 5], a1: [-14, 0], a2: [15, 0], w: 3 }]] };
  /* Hazır animasyonlar: n kare, hiz kare/sn, f(t, temel duruş, tür) */
  const ANIM = {
    dur: { n: 8, hiz: 8, don: true, f: (t, B) => { const s = sin(t * 2 * PI), c = cos(t * 2 * PI); return { ...B, h: [B.h[0], B.h[1] + s * .7 + .4], k: [B.k[0], B.k[1] + s * .5], e1: [B.e1[0], B.e1[1] + c * .7], e2: [B.e2[0], B.e2[1] + c * .7], w: s * 1.2 }; } },
    kos: { n: 8, hiz: 15, don: true, f: (t, B) => { const a = t * 2 * PI, ayak = u => { const c = cos(u), s = sin(u); return [c * 12, s > 0 ? -s * 8 : 0]; }; return { ...B, t: 22, h: [2, 2 + abs(sin(a)) * -2], k: [2, 0], a1: ayak(a), a2: ayak(a + PI), e1: [B.e1[0] * .4 - 3 + cos(a + PI) * 3, B.e1[1]], e2: [B.e2[0] * .6 + cos(a) * 4, B.e2[1]], y: abs(sin(a)) * 1.5, w: 5 + sin(a * 2) }; } },
    vur: { n: 12, hiz: 18, f: (t, B, T) => anahtar(B, T.vur, t) },
    guc: { n: 14, hiz: 14, f: (t, B, T) => anahtar(B, T.guc, t) },
    ac: { n: 5, hiz: 12, f: (t, B) => karis(B, { ...B, t: -18, h: [-4, 2], k: [-3, 0], e1: [-6, 4], e2: [2, 6], a1: [-10, 0], a2: [6, 0], w: -4 }, sin(min(1, t * 1.2) * PI)) },
    ol: { n: 9, hiz: 14, f: (t, B) => ({ ...karis(B, { ...B, t: -10, k: [-2, 1], e1: [-6, 6], e2: [4, 2], a1: [-3, 0], a2: [6, 0], s: 100 }, min(1, t * 2.5)), y: sin(min(1, t * 1.4) * PI) * 9 - 8 * yum(kis(t * 1.6 - .5, 0, 1)), r: -88 * yum(kis(t * 1.5, 0, 1)), x: -8 * t }) },
    sevin: { n: 10, hiz: 10, don: true, f: (t, B) => { const s = abs(sin(t * PI)); return { ...B, t: -4, h: [0, 0], k: [0, -1], e1: [4, -13 - s], e2: [-1, 11], s: -72, a1: [-4, 0], a2: [4, 0], y: s * 6, w: s * 3 }; } },
  };

  /* ---- gövde ---- */
  /* Yüz: küçük boyda elle yerleştirilmiş pikseller, büyük boyda biraz daha ayrıntı */
  function yuz(c, x, y, G, hal) {
    const { goz, kas, ten } = G, T = tenTon(ten), K = '#20142e', q = c.S >= 1.8;
    if (hal === 'kapali') { c.nokta(x - 1.5, y + 1, K, 3, 1).nokta(x + 4.5, y + 1, K, 2, 1); return; }
    if (q) {
      c.nokta(x - 1.6, y - .8, '#ffffff', 3.4, 3.2).nokta(x + 4, y - .8, '#ffffff', 2.4, 3.2); c.nokta(x - .2, y - .8, goz, 2, 3.4).nokta(x + 4.6, y - .8, goz, 1.6, 3.4); c.nokta(x + .3, y, K, 1, 1.8).nokta(x + 5, y, K, .9, 1.8); c.nokta(x - .2, y - .5, '#ffffff', .9, .9).nokta(x + 4.7, y - .5, '#ffffff', .8, .9);
      c.nokta(x - 2.2, y - 1.4, K, 4.4, .8).nokta(x + 3.8, y - 1.4, K, 3, .8).nokta(x - 2.4, y - 1, K, .7, 1.4); c.nokta(x - 2, y - 3.2, kas, 3.6, .8).nokta(x + 3.8, y - 3.2, kas, 2.6, .8); c.nokta(x + 1.2, y - 2.8, kas, .8, .6).nokta(x + 3.6, y - 2.8, kas, .6, .6);
      c.nokta(x + 3.6, y + 3, T.g, .8, .6); if (!G.maske) { if (hal === 'guc') c.nokta(x + 1.6, y + 4.6, '#7a1f2b', 2.8, 1.4).nokta(x + 1.8, y + 4.6, '#ffffff', 2.4, .6); else c.nokta(x + 1.8, y + 5, T.k, 2.2, .6).nokta(x + 4, y + 4.6, T.k, .5, .5); }
    } else {
      c.nokta(x - 2, y - 1, K, 3, 1).nokta(x + 4, y - 1, K, 2, 1); c.nokta(x - 1, y, '#ffffff', 1, 3).nokta(x, y, goz, 1, 3).nokta(x, y, K).nokta(x + 4, y, goz, 1, 3).nokta(x + 4, y, K).nokta(x + 5, y, '#ffffff', 1, 2); c.nokta(x - 2, y, K);
      if (!G.maske) c.nokta(x + 2, y + 4, hal === 'guc' ? '#7a1f2b' : T.g, 2, 1);
    }
  }
  const BOY = { bacak1: 10.5, bacak2: 10.5, kol1: 7.8, kol2: 7.8 };
  /* G: kahraman tarifi, P: duruş */
  function insan(G, P, S = 1, hal) {
    const b = G.boy || 1, n = G.gen || 1, c = Tuval(140, 128, 62, 112, S), L = BOY;
    const hx = P.h[0], hy = -20.5 * b + P.h[1], ta = P.t * D, uz = 14.5 * b, gx = hx + sin(ta) * uz, gy = hy - cos(ta) * uz;       // kalça, omuz ortası
    const R = (x, y) => [gx + x * cos(ta) - y * sin(ta), gy + x * sin(ta) + y * cos(ta)];
    const o1 = [gx - 4.4 * n * cos(ta), gy + 1.5 - 4.4 * n * sin(ta)], o2 = [gx + 3.8 * n * cos(ta), gy + 1 + 3.8 * n * sin(ta)];
    const el = (o, e) => { const [x, y] = R(e[0] * b, e[1] * b); return eklem(o[0], o[1], x, y, L.kol1 * b, L.kol2 * b, 1); };
    const k1 = el(o1, P.e1), k2 = el(o2, P.e2), bk = (x, a) => eklem(hx + x * n, hy, a[0], a[1] - 2, L.bacak1 * b, L.bacak2 * b, 1);
    const b1 = bk(-2.4, P.a1), b2 = bk(2.6, P.a2), kx = gx + 1.6 + sin(ta) * 9 + P.k[0], ky = gy - 9.5 * (b > 1.05 ? 1.02 : 1) + P.k[1] + (1 - cos(ta)) * 3;
    const J = { hx, hy, gx, gy, ta: P.t, o1, o2, k1, k2, b1, b2, kx, ky, w: P.w, s: P.s, n, b, P };
    const Rx = G.kr || 7, Ry = (G.kr || 7) + .4;
    const bacak = (k, ay, x, koyu) => { const r = (G.bacakKal || 3.1) * (n > 1.15 ? 1.18 : 1); c.kol(hx + x * n, hy, k.x, k.y, r + .5, r - .3).kol(k.x, k.y, k.ux, k.uy - 2, r - .3, r - .9); const pt = koyu ? koyult(G.pant, .8) : G.pant; c.bas(pt, { g: 2 });
      const u = G.botBoy ?? .5, tx = ara(k.ux, k.x, u), ty = ara(k.uy, k.y, u); { const m = n > 1.15 ? 1.3 : 1, X = k.ux, Y = k.uy; c.kol(tx, ty, X, Y - 1, r, r - .7).poli([X - 2.3 * m, Y - 2], [X + 2 * m, Y - 2.4], [X + 5.2 * m, Y + .2], [X + 5.6 * m, Y + 2], [X - 2.4 * m, Y + 2]); } c.bas(koyu ? koyult(G.bot, .8) : G.bot, { g: 2 }); };
    const kol = (o, k, koyu) => { const r = (G.kolKal || 2.5) * (n > 1.15 ? 1.45 : 1), z = h => { h = h || G.ten; const u = koyu ? koyult(h, .82) : h; return h === G.ten ? tenTon(u) : u; }; c.kol(o[0], o[1], k.x, k.y, r + .5, r); c.bas(z(G.kolUst), { g: 2 }); c.kol(k.x, k.y, k.ux, k.uy, r, r - .5); c.bas(z(G.kolAlt), { g: 2 }); c.elips(k.ux, k.uy, r + .2, r + .2); c.bas(z(G.eldiven), { g: 1 }); };
    const agir = G.agir && P.s < -80; G.arka?.(c, J); if (agir) G.silah(c, J, k1);
    kol(o2, k2, true); G.uzakKol?.(c, J); if (G.uzakSilah) G.silah?.(c, J, k2, true);
    bacak(b2, P.a2, 2.6, true); bacak(b1, P.a1, -2.4, false);
    /* gövde */
    const om = 6.6 * n, be = 4.6 * n * (G.bel || 1); c.eksen(hx, hy, P.t); c.poli([-be, 2.5], [-be * .95, -4 * b], [-om, -13.5 * b], [-om * .6, -uz - 1.5], [om * .55, -uz - 1.5], [om * .92, -13 * b], [be * .95, -4 * b], [be * .95, 2.5]); c.bas(G.ust, { g: 3 }); G.govde?.(c, J); c.duz();
    /* kafa */
    c.kol(gx, gy, kx - .6, ky + 4, 2.2, 2.2); c.bas(tenTon(koyult(G.ten, .84)), { g: 1 }); G.arkaSac?.(c, J);
    c.elips(kx, ky, Rx, Ry); c.poli([kx - 4.5, ky + 3], [kx + Rx - .4, ky + 1], [kx + Rx - 1, ky + 5], [kx + 3.6, ky + Ry + .9], [kx + .5, ky + Ry + .4]); c.bas(tenTon(G.ten), { g: 2, a: 0 });
    yuz(c, round((kx + 1) * S) / S, round((ky + .5) * S) / S, G, hal);
    c.eksen(kx, ky, P.t * .25 + P.k[0]); G.sac?.(c, J); c.duz();
    if (!agir && !G.uzakSilah) G.silah?.(c, J, k1); kol(o1, k1, false); G.yakinKol?.(c, J);
    c.cizgi(G.cizgi); if (P.r) c.don(P.r); if (P.y || P.x) c.kaydir(P.x, -P.y);
    return c;
  }
  const koyult = (hex, k) => { const [r, g, b] = oku(hex); return '#' + [r * k, g * k, b * (k + (1 - k) * .3)].map(v => round(kis(v, 0, 255)).toString(16).padStart(2, '0')).join(''); };
  const duzPoz = (G) => ({ ...TEMEL, ...TUR[G.tur].dur });
  const poz = (G, an, i) => { const A = ANIM[an], t = A.don ? i / A.n : A.n < 2 ? 1 : i / (A.n - 1); return A.f(t, duzPoz(G), TUR[G.tur]); };
  const kareler = new Map();
  /* Kare önbelleği: bir kare ilk istendiğinde çizilir */
  const kare = (G, an, i, S = 1) => { const k = `${G.id}|${an}|${i}|${S}`; let r = kareler.get(k); if (!r) { r = (G.ciz ? G.ciz(an, i, S) : insan(G, poz(G, an, i), S, an === 'ol' || an === 'ac' ? 'kapali' : an === 'guc' || an === 'vur' || an === 'sevin' ? 'guc' : '')).resim(); kareler.set(k, r); } return r; };
  return { tenTon, Tuval, insan, kare, kareler, poz, ANIM, TUR, TEMEL, tonlar, tek, css, koyult, oku, paket, kis, ara, yum, eklem };
})();
if (typeof module !== 'undefined') module.exports = Cizim;
