/* Pota Kahramanları — ortak yapı taşları: takım renkleri, yuvarlak köşeli kutu ve parça birleştirici. Karakterler insan.js içinde bu nesneye eklenir. */
const Model = (() => {
  'use strict';
  const T = THREE, { sin, cos, PI, min, max, abs, hypot, exp } = Math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  const kis = (v, a, b) => v < a ? a : v > b ? b : v, ort = (v, a, b) => { const t = kis((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const TAKIM = [{ ad: 'Reds', renk: '#d3261a', koyu: '#7d100a', yazi: '#fff8ea' }, { ad: 'Blues', renk: '#1f4fd6', koyu: '#0f2773', yazi: '#eaf2ff' }];
  /* ───── Yuvarlak köşeli kutu: s köşe bölmesi, alt/ust uç inceltme [x, z] ───── */
  const depo = new Map();
  function kutu(w, h, d, r = .05, s = 1, alt = null, ust = null) {
    const an = [w, h, d, r, s, alt, ust].join(); if (depo.has(an)) return depo.get(an); const n = 2 * s + 1, g = new T.BoxGeometry(2, 2, 2, n, n, n), p = g.attributes.position, N = g.attributes.normal, H = [w / 2, h / 2, d / 2], v = [0, 0, 0]; r = min(r, ...H) * .999;
    for (let i = 0; i < p.count; i++) { for (let k = 0; k < 3; k++) { const e = Math.round((p.getComponent(i, k) + 1) / 2 * n); v[k] = e <= s ? -(s - e) / s : (e - s - 1) / s; if (!v[k]) v[k] = e <= s ? -1e-6 : 1e-6; } const L = hypot(...v) || 1, q = v.map((a, k) => Math.sign(a) * (H[k] - r) + a / L * r), t = q[1] / h + .5, a = alt || [1, 1], u = ust || [1, 1]; p.setXYZ(i, q[0] * (a[0] + (u[0] - a[0]) * t), q[1], q[2] * (a[1] + (u[1] - a[1]) * t)); N.setXYZ(i, v[0] / L, v[1] / L - ((u[0] - a[0]) * abs(v[0]) + (u[1] - a[1]) * abs(v[2])) / L * w / h * .5, v[2] / L); } g.userData.yk = h; g.userData.r = r; depo.set(an, g); return g;
  }
  const koni = (r, h, n = 6) => { const g = new T.ConeGeometry(r, h, n); g.userData.yk = h; return g; }, kure = (r, a = 10, b = 8) => { const g = new T.SphereGeometry(r, a, b); g.userData.yk = 2 * r; return g; };
  const m4 = new T.Matrix4(), q4 = new T.Quaternion(), e4 = new T.Euler(), nm = new T.Matrix3(), v1 = V(), v2 = V(), v3 = V(), rk = new T.Color(), rk2 = new T.Color();
  function birlestir(parca) {   // [geometri, renk ya da [alt, üst], konum, dönüş, ölçek, (boş), [pürüz, ışıma, tür]]
    const P = [], N = [], C = [], Z = [], I = []; let o = 0;
    for (const [g, c, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], , z = [.75, 0, 0]] of parca) { q4.setFromEuler(e4.set(...r)); m4.compose(v1.set(...p), q4, v2.set(...s)); nm.getNormalMatrix(m4); const iki = Array.isArray(c), Y = g.userData.yk || 1; rk.set(iki ? c[0] : c); rk2.set(iki ? c[1] : c); const a = g.attributes.position, b = g.attributes.normal;
      for (let i = 0; i < a.count; i++) { v3.fromBufferAttribute(a, i); const t = iki ? kis(v3.y / Y + .5, 0, 1) : 0; v3.applyMatrix4(m4); P.push(v3.x, v3.y, v3.z); v3.fromBufferAttribute(b, i).applyMatrix3(nm).normalize(); N.push(v3.x, v3.y, v3.z); C.push(rk.r + (rk2.r - rk.r) * t, rk.g + (rk2.g - rk.g) * t, rk.b + (rk2.b - rk.b) * t); Z.push(z[0], z[1], z[2]); } const ix = g.index; if (ix) for (let i = 0; i < ix.count; i++) I.push(ix.getX(i) + o); else for (let i = 0; i < a.count; i++) I.push(i + o); o += a.count; }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setAttribute('mz', new T.Float32BufferAttribute(Z, 3)); g.setIndex(I); return g;
  }

  return { T, V, kutu, koni, kure, birlestir, TAKIM, kis, ort };
})();
