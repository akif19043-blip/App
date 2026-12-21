/* Pota Kahramanları — blok karakterler ve hareketleri. Hazır animasyon yok: her durumun eklem açıları hesaplanıp yumuşatılır.
   Karakter +z'ye bakar, sağ eli -x tarafındadır. */
const Model = (() => {
  'use strict';
  const T = THREE, { sin, cos, PI, min, max, abs, hypot, exp } = Math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  const kis = (v, a, b) => v < a ? a : v > b ? b : v, ort = (v, a, b) => { const t = kis((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const TAKIM = [{ ad: 'Kızıllar', renk: '#ef3e2b', koyu: '#a81c12', yazi: '#fff4e0' }, { ad: 'Maviler', renk: '#2b5df0', koyu: '#1734a0', yazi: '#eaf2ff' }];
  const ton = (() => { const t = new T.DataTexture(new Uint8Array([120, 190, 255]), 3, 1, T.RedFormat); t.minFilter = t.magFilter = T.NearestFilter; t.needsUpdate = true; return t; })();

  /* ───── Yuvarlak köşeli kutu ve birleştirme ───── */
  function kutu(w, h, d, r = .05) { const g = new T.BoxGeometry(2, 2, 2, 3, 3, 3), p = g.attributes.position, n = g.attributes.normal, H = [w / 2, h / 2, d / 2], c = [0, 0, 0], i0 = [0, 0, 0]; r = min(r, ...H) * .999; for (let i = 0; i < p.count; i++) { for (let k = 0; k < 3; k++) { const v = p.getComponent(i, k), a = abs(v) > .9 ? H[k] : H[k] - r; c[k] = Math.sign(v) * a; i0[k] = kis(c[k], -(H[k] - r), H[k] - r); } const dx = c[0] - i0[0], dy = c[1] - i0[1], dz = c[2] - i0[2], L = hypot(dx, dy, dz) || 1; p.setXYZ(i, i0[0] + dx / L * r, i0[1] + dy / L * r, i0[2] + dz / L * r); n.setXYZ(i, dx / L, dy / L, dz / L); } return g; }
  const koni = (r, h, n = 6) => new T.ConeGeometry(r, h, n), kure = (r, a = 10, b = 8) => new T.SphereGeometry(r, a, b);
  const m4 = new T.Matrix4(), q4 = new T.Quaternion(), e4 = new T.Euler(), nm = new T.Matrix3(), v1 = V(), v2 = V(), v3 = V();
  function birlestir(parca, deri) {   // [geometri, renk, konum, dönüş, ölçek, kemik]
    const P = [], N = [], C = [], S = [], W = [], I = []; let o = 0; const rk = new T.Color();
    for (const [g, c, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], k = 0] of parca) { q4.setFromEuler(e4.set(...r)); m4.compose(v1.set(...p), q4, v2.set(...s)); nm.getNormalMatrix(m4); rk.set(c); const a = g.attributes.position, b = g.attributes.normal; for (let i = 0; i < a.count; i++) { v3.fromBufferAttribute(a, i).applyMatrix4(m4); P.push(v3.x, v3.y, v3.z); v3.fromBufferAttribute(b, i).applyMatrix3(nm).normalize(); N.push(v3.x, v3.y, v3.z); C.push(rk.r, rk.g, rk.b); if (deri) { S.push(k, 0, 0, 0); W.push(1, 0, 0, 0); } } const ix = g.index; if (ix) for (let i = 0; i < ix.count; i++) I.push(ix.getX(i) + o); else for (let i = 0; i < a.count; i++) I.push(i + o); o += a.count; }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); if (deri) { g.setAttribute('skinIndex', new T.Uint8BufferAttribute(S, 4)); g.setAttribute('skinWeight', new T.Float32BufferAttribute(W, 4)); } g.setIndex(I); return g;
  }

  /* ───── Kemikler ───── */
  const KEM = [['kok', -1, 0, .9, 0], ['govde', 0, 0, .02, 0], ['kafa', 1, 0, .64, 0], ['sol1', 1, .37, .53, 0], ['sol2', 3, 0, -.3, 0], ['sag1', 1, -.37, .53, 0], ['sag2', 5, 0, -.3, 0], ['bsol1', 0, .135, -.02, 0], ['bsol2', 7, 0, -.43, 0], ['bsag1', 0, -.135, -.02, 0], ['bsag2', 9, 0, -.43, 0]];
  const DUNYA = KEM.map(([, u, x, y, z]) => { let a = x, b = y, c = z; while (u >= 0) { const k = KEM[u]; a += k[2]; b += k[3]; c += k[4]; u = k[1]; } return [a, b, c]; });
  const TEN = { efe: '#f0b98d', can: '#d99667', ela: '#f7d3b4', bora: '#b97a4c', mert: '#eab389', nil: '#e2a87c' };

  function sac(id, k) {   // kafa merkezine göre saç, sakal, aksesuar
    const y = '#ffc21a', L = [];
    if (id === 'efe') { L.push([kutu(.46, .16, .46, .07), '#3a2413', [0, .2, -.02]], [kutu(.47, .07, .47, .03), y, [0, .1, 0]]); for (const [x, z, a, b] of [[-.14, .1, -.5, .5], [.02, .14, 0, .7], [.16, .08, .5, .5], [-.1, -.08, -.3, -.3], [.1, -.1, .4, -.4], [0, .02, 0, .1]]) L.push([koni(.115, x === .02 ? .34 : .24, 5), x === .02 || x === .16 ? y : '#3a2413', [x, .33, z], [b, 0, -a]]); }
    if (id === 'can') { for (const [x, z, h, a, b, c] of [[0, 0, .42, 0, 0, '#ff8a1c'], [-.13, .08, .34, .35, .25, '#ff4a1c'], [.13, .08, .34, -.35, .25, '#ff4a1c'], [-.13, -.1, .36, .3, -.4, '#d42a0c'], [.13, -.1, .36, -.3, -.4, '#d42a0c'], [0, .14, .3, 0, .5, '#ffb52e']]) L.push([koni(.12, h, 5), c, [x, .24 + h / 3, z], [b, 0, a]]); L.push([kutu(.45, .14, .45, .06), '#d42a0c', [0, .17, -.02]], [kutu(.2, .09, .05, .02), '#7a1c0a', [0, -.17, .21]]); }
    if (id === 'ela') { const s = '#dff3ff', b = '#8fd6f7'; L.push([kutu(.47, .18, .47, .08), s, [0, .18, -.02]], [kutu(.47, .34, .14, .06), s, [0, .02, -.19]], [kutu(.08, .28, .1, .03), b, [.215, .02, .14]], [kutu(.08, .28, .1, .03), b, [-.215, .02, .14]], [kutu(.3, .09, .06, .03), b, [.05, .15, .22], [0, 0, -.2]], [kutu(.15, .15, .15, .05), '#35c3f3', [0, .26, -.26]], [kutu(.15, .46, .15, .06), s, [0, .02, -.36], [.25, 0, 0]], [kutu(.1, .2, .1, .04), b, [0, -.25, -.42], [.1, 0, 0]]); }
    if (id === 'bora') { const s = '#2c1a10'; L.push([kutu(.46, .22, .13, .05), s, [0, -.16, .16]], [kutu(.3, .14, .1, .04), s, [0, -.29, .17]], [kutu(.06, .2, .2, .03), s, [.21, -.03, .06]], [kutu(.06, .2, .2, .03), s, [-.21, -.03, .06]], [kutu(.24, .05, .05, .02), s, [0, -.035, .215]], [kutu(.47, .08, .47, .03), k.renk, [0, .13, 0]], [kutu(.14, .1, .14, .04), s, [0, .25, -.08]]); }
    if (id === 'mert') { const s = '#1f7a4a', a = '#5fe39c'; L.push([kutu(.46, .13, .46, .05), '#17502f', [0, .15, -.02]], [kutu(.4, .15, .44, .06), s, [.03, .27, 0], [0, 0, -.14]], [kutu(.3, .1, .16, .04), a, [.1, .27, .18], [.2, 0, -.35]], [kutu(.12, .1, .3, .04), a, [.2, .24, -.02], [0, 0, -.6]], [kutu(.48, .07, .48, .02), '#22332b', [0, .1, 0]], [kutu(.15, .1, .05, .03), '#bff5ff', [-.1, .1, .23]], [kutu(.15, .1, .05, .03), '#bff5ff', [.1, .1, .23]]); }
    if (id === 'nil') { const s = '#3b1450', a = '#b03bd6'; L.push([kutu(.48, .2, .48, .08), s, [0, .17, -.02]], [kutu(.48, .4, .16, .06), s, [0, -.02, -.18]], [kutu(.09, .36, .26, .04), s, [.215, -.02, -.02]], [kutu(.09, .36, .26, .04), s, [-.215, -.02, -.02]], [kutu(.26, .1, .07, .03), a, [-.07, .13, .22], [0, 0, .3]], [kutu(.455, .17, .455, .06), '#241030', [0, -.135, .005]], [kutu(.1, .3, .05, .02), a, [.14, -.26, -.24], [.5, 0, .3]], [kutu(.1, .24, .05, .02), a, [.02, -.25, -.26], [.7, 0, 0]]); }
    return L;
  }
  const onbellek = {};
  function geometri(h, t) {
    const an = h.id + t; if (onbellek[an]) return onbellek[an]; const f = TAKIM[t], ten = TEN[h.id], kadin = h.id === 'ela' || h.id === 'nil', iri = h.id === 'bora' ? 1.22 : 1, P = [], ek = (k, g, c, p, r, s) => { const d = DUNYA[k]; P.push([g, c, [d[0] + p[0], d[1] + p[1], d[2] + p[2]], r, s, k]); }, gw = (kadin ? .5 : .56) * iri;
    ek(0, kutu(gw * .92, .24, .3 * iri, .06), f.koyu, [0, .02, 0]); ek(1, kutu(gw, .6, .31 * iri, .08), f.renk, [0, .3, 0]); ek(1, kutu(gw + .012, .07, .322 * iri, .02), h.renk, [0, .06, 0]); ek(1, kutu(.09, .6, .325 * iri, .02), f.koyu, [gw / 2 - .035, .3, 0]); ek(1, kutu(.09, .6, .325 * iri, .02), f.koyu, [-gw / 2 + .035, .3, 0]); ek(1, kutu(.2, .1, .2, .03), ten, [0, .62, 0]);
    ek(2, kutu(.44, .44, .44, .1), ten, [0, .22, 0]); const K0 = '#1a1210', gz = (x, y, z, w, hh, c, r = [0, 0, 0]) => ek(2, kutu(w, hh, .02, .008), c, [x, .22 + y, z], r); for (const s of [-1, 1]) { gz(s * .1, .02, .218, .085, .12, '#ffffff'); gz(s * .092, .015, .224, .052, .1, K0); gz(s * .08, .045, .231, .02, .03, '#ffffff'); gz(s * .1, .115, .222, .12, .032, h.id === 'ela' ? '#7fb9d6' : K0, [0, 0, s * (kadin ? .12 : -.2)]); } if (h.id !== 'nil' && h.id !== 'bora') { gz(.015, -.11, .219, .17, .06, '#7a2018', [0, 0, .07]); gz(.015, -.097, .223, .14, .026, '#ffffff', [0, 0, .07]); }
    for (const [g, c, p, r, s] of sac(h.id, h)) ek(2, g, c, [p[0], p[1] + .22, p[2]], r, s);
    for (const [a, b] of [[3, 4], [5, 6]]) { const s = a === 3 ? 1 : -1; ek(a, kutu(.17 * iri, .16, .19 * iri, .05), f.renk, [0, .0, 0]); ek(a, kutu(.145 * iri, .32, .15 * iri, .05), ten, [0, -.14, 0]); ek(b, kutu(.135 * iri, .28, .14 * iri, .045), ten, [0, -.12, 0]); ek(b, kutu(.155 * iri, .09, .16 * iri, .03), s < 0 ? h.renk : f.koyu, [0, -.17, 0]); ek(b, kutu(.14 * iri, .13, .15 * iri, .05), ten, [0, -.29, .005]); }
    for (const [a, b] of [[7, 8], [9, 10]]) { ek(a, kutu(.235 * iri, .36, .26 * iri, .06), f.renk, [0, -.13, 0]); ek(a, kutu(.24 * iri, .05, .265 * iri, .02), f.koyu, [0, -.29, 0]); ek(a, kutu(.16 * iri, .26, .17 * iri, .05), ten, [0, -.33, 0]); ek(b, kutu(.15 * iri, .32, .16 * iri, .05), ten, [0, -.13, 0]); ek(b, kutu(.165 * iri, .13, .175 * iri, .03), '#ffffff', [0, -.25, 0]); ek(b, kutu(.19 * iri, .13, .32 * iri, .05), h.renk, [0, -.37, .05]); ek(b, kutu(.2 * iri, .05, .335 * iri, .02), '#ffffff', [0, -.425, .05]); }
    return onbellek[an] = birlestir(P, true);
  }
  const cizgiM = new T.MeshBasicMaterial({ color: '#1a0f14', side: T.BackSide }); cizgiM.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * .017;'); };
  const no = {}; function numara(n, t) { const an = n + '-' + t; if (no[an]) return no[an]; const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.font = '104px "Dela Gothic One", Impact, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 14; x.lineJoin = 'round'; x.strokeStyle = TAKIM[t].koyu; x.fillStyle = TAKIM[t].yazi; const g = min(1, 106 / x.measureText(n).width); x.translate(64, 68); x.scale(g, min(1, g * 1.35)); x.strokeText(n, 0, 0); x.fillText(n, 0, 0); const d = new T.CanvasTexture(c); d.colorSpace = T.SRGBColorSpace; return no[an] = new T.MeshBasicMaterial({ map: d, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }); }
  const NO = { efe: 7, can: 23, ela: 30, bora: 55, mert: 11, nil: 13 }, noG = (() => { const g = new T.PlaneGeometry(.32, .32); return g; })();

  function kur(h, t) {
    const g = new T.Group(), ic = new T.Group(), kem = KEM.map(([ad, , x, y, z]) => { const b = new T.Bone(); b.name = ad; b.position.set(x, y, z); return b; }); KEM.forEach(([, u], i) => { if (u >= 0) kem[u].add(kem[i]); }); ic.add(kem[0]); g.add(ic); ic.updateMatrixWorld(true);
    const geo = geometri(h, t), mat = new T.MeshToonMaterial({ vertexColors: true, gradientMap: ton }), sk = new T.Skeleton(kem), m = new T.SkinnedMesh(geo, mat), c = new T.SkinnedMesh(geo, cizgiM), I = new T.Matrix4(); ic.add(m, c); m.bind(sk, I); c.bind(sk, I); m.castShadow = true; m.boundingSphere = c.boundingSphere = new T.Sphere(V(0, 1, 0), 1.9);
    const iri = h.id === 'bora' ? 1.22 : 1; for (const s of [1, -1]) { const p = new T.Mesh(noG, numara(NO[h.id], t)); p.position.set(0, .33, s * (.157 * iri + .003)); if (s < 0) p.rotation.y = PI; kem[1].add(p); } g.scale.setScalar(h.boy);
    return { h, t, g, ic, m, c, mat, kem, d: { ...DUR0 }, faz: Math.random() * 6, ri: 0, olcek: 1, top: V(), gor: 1, coskuT: 0 };
  }

  /* ───── Duruşlar ───── */
  const DUR0 = { y: 0, kx: 0, ky: 0, kz: 0, gx: 0, gy: 0, gz: 0, hx: 0, hy: 0, lx: 0, lz: .12, le: .15, rx: 0, rz: .12, re: .15, Lx: 0, Lz: .03, Lk: 0, Rx: 0, Rz: .03, Rk: 0 };
  function durus(o, p, M, dt) {
    const d = { ...DUR0 }, v = hypot(p.vx, p.vz), n = kis(v / 6, 0, 1.25), ileri = v > .3 ? cos(Math.atan2(p.vx, p.vz) - p.yon) : 1, top = M && M.top.hal === 'el' && M.top.sahip === p.id, t = o.zaman; o.faz += v * dt * 1.75 * (ileri < -.3 ? -1 : 1); const s = sin(o.faz), c = cos(o.faz); let k = 16;
    const nefes = sin(t * 2.2 + o.faz) * .02; d.gx = .04 + nefes; d.y = -.01;
    if (p.hal === 'serbest' || p.hal === 'pas' || p.hal === 'cal' || p.hal === 'calim' || p.hal === 'sutson' || p.hal === 'guc') {
      if (v > .4) { d.Lx = -s * .95 * n; d.Rx = s * .95 * n; d.Lk = max(0, c * .5 + .55) * 1.35 * n; d.Rk = max(0, -c * .5 + .55) * 1.35 * n; d.lx = s * .95 * n; d.rx = -s * .95 * n; d.le = d.re = .5 + .85 * n; d.gx = .1 + .22 * n * max(0, ileri); d.gy = s * .16 * n; d.y = -.05 * n + abs(c) * .07 * n; d.hx = -.12 * n; }
      const savun = M && M.hucum !== p.takim && M.faz === 'oyun' && !top && hypot(M.top.x - p.x, M.top.z - p.z) < 6; if (savun && v < 4.8) { d.y -= .13; d.Lk = max(d.Lk, .75); d.Rk = max(d.Rk, .75); d.Lx -= .42; d.Rx -= .42; d.Lz = d.Rz = .2; d.lz = d.rz = 1; d.lx = d.rx = -.55; d.le = d.re = .5; d.gx = .26; d.hx = -.2; }
      if (top) { o.ri += dt * (6.6 + v * .5); const e = (1 + sin(o.ri)) / 2; d.rx = -.38 - e * .5; d.re = .75 + e * .4; d.rz = .26; d.lx = -.35; d.lz = .5; d.le = .8; d.gx += .08; d.y -= .04; }
      if (p.hal === 'calim') { d.gz = .34 * sin(t * 24); d.y -= .16; d.Lz = d.Rz = .36; d.Lk = d.Rk = .9; d.Lx = d.Rx = -.5; }
      if (p.hal === 'cal') { d.rx = -1.45; d.re = .05; d.gx = .4; d.gy = .5; k = 30; } if (p.hal === 'pas') { d.lx = d.rx = -1.5; d.le = d.re = .1; d.gx = .2; k = 30; } if (p.hal === 'sutson') { d.lx = -2.3; d.rx = -2.75; d.re = .1; d.le = .5; d.hx = -.25; }
      if (p.hal === 'guc') { const e = p.h.element; k = 26; if (e === 'toprak') { d.y = -.34; d.Lk = d.Rk = 1.5; d.Lx = d.Rx = -.85; d.gx = .75; d.lx = d.rx = -.9; d.le = d.re = .1; } else if (e === 'buz') { d.lz = d.rz = 1.75; d.le = d.re = .1; d.gx = -.18; d.hx = -.3; d.y = -.08; d.Lz = d.Rz = .25; } else { d.rx = -1.6; d.re = .05; d.lx = .6; d.gy = .45; d.Lx = -.5; d.Rx = .5; d.Lk = .5; } }
    } else if (p.hal === 'sut') { const a = ort(p.m, 0, .28), b = ort(p.m, .28, .62); d.y = -.22 * a * (1 - b); d.Lk = d.Rk = 1.1 * a * (1 - b) + .25 * b; d.Lx = d.Rx = -.6 * a * (1 - b); d.lx = -1.1 * a - 1.15 * b; d.rx = -1.1 * a - 1.35 * b; d.le = 1.5 - .7 * b; d.re = 1.7 - .55 * b; d.lz = .3; d.rz = .06; d.hx = -.2 * b; k = 22; }
    else if (p.hal === 'smac') { const u = p.sp ? p.ht / p.sp.sure : 1, v0 = ort(u, .86, 1.02); d.rx = -2.95 + v0 * 1.25; d.re = .25; d.lx = .4 - .9 * v0; d.lz = .7; d.Lx = -1.05 + v0 * .7; d.Lk = 1.55 - v0; d.Rx = .55 - v0 * .3; d.Rk = .9; d.gx = -.22 + v0 * .6; d.hx = -.3 + v0 * .3; d.gy = -.25; k = 20; }
    else if (p.hal === 'blok') { d.lx = d.rx = -2.95; d.lz = .1; d.rz = .1; d.le = d.re = .05; d.hx = -.4; d.gx = -.1; d.Lx = .25; d.Rx = -.1; d.Lk = .5; d.Rk = .3; k = 24; }
    else if (p.hal === 'dus') { const u = p.ht, kalk = u < .3 ? ort(u, 0, .3) : 1; d.y = -.62 * kalk; d.kx = -.5 * kalk; d.gx = -.2 * kalk; d.Lx = -1.25 * kalk; d.Rx = -1 * kalk; d.Lk = .35; d.Rk = .85 * kalk; d.Lz = d.Rz = .3; d.lx = d.rx = .85 * kalk; d.lz = d.rz = .55; d.hx = .35 * sin(t * 9) * kalk; if (p.y > .3) { d.kx = t * 9 % (PI * 2); d.y = 0; k = 60; } k = max(k, 14); }
    if (p.ucT > 0 && p.hal !== 'sut') { d.lz = d.rz = 1.35; d.lx = d.rx = 0; d.Lx = .35; d.Rx = .1; d.Lk = .7; d.Rk = .4; d.gx = .12; }
    if (o.coskuT > 0) { o.coskuT -= dt; const z = abs(sin(t * 7)); d.y = z * .22; d.rx = -2.9; d.lx = o.h.id === 'bora' ? -2.9 : -.4; d.re = .3 + z * .4; d.le = 1.1; d.lz = .5; d.Lk = d.Rk = .35 * (1 - z); d.gy = sin(t * 3.5) * .25; }
    if (o.poz) Object.assign(d, o.poz(t)); return [d, k];
  }
  const EK = (b, x, y, z) => b.rotation.set(x, y, z, 'YXZ');
  function guncelle(o, p, M, dt) {
    o.zaman = (o.zaman || 0) + dt; if (p.hal !== 'don') { const [d, k] = durus(o, p, M, dt), a = 1 - exp(-dt * k); for (const e in d) o.d[e] += (d[e] - o.d[e]) * a; }
    const d = o.d, K = o.kem; K[0].position.y = .9 + d.y; EK(K[0], d.kx, d.ky, d.kz); EK(K[1], d.gx, d.gy, d.gz); EK(K[2], d.hx - d.gx * .6, d.hy - d.gy * .7, -d.gz * .6); EK(K[3], d.lx, 0, d.lz); EK(K[4], -d.le, 0, 0); EK(K[5], d.rx, 0, -d.rz); EK(K[6], -d.re, 0, 0); EK(K[7], d.Lx, 0, d.Lz); EK(K[8], d.Lk, 0, 0); EK(K[9], d.Rx, 0, -d.Rz); EK(K[10], d.Rk, 0, 0);
    const iri = p.auraT > 0 && p.h.id === 'bora' ? 1.42 : 1; o.olcek += (iri - o.olcek) * min(1, dt * 6); o.g.scale.setScalar(p.h.boy * o.olcek); o.g.position.set(p.x, p.y, p.z); o.g.rotation.y = p.yon;
    const gor = p.gorT > 0 ? (p.ai && p.takim === 1 ? .1 : .32) : 1; if (gor !== o.gor) { o.gor = gor; o.mat.transparent = gor < 1; o.mat.opacity = gor; o.mat.needsUpdate = true; o.c.visible = gor === 1; o.m.castShadow = gor === 1; }
  }
  /* Top elde nerede? */
  function topYeri(o, p, M, cikis) {
    o.g.updateMatrixWorld(true); const el = v1.set(0, -.33, .06).applyMatrix4(o.kem[6].matrixWorld); if (p.hal === 'sut' || p.hal === 'smac' || p.hal === 'sutson') { const e2 = v2.set(0, -.33, .06).applyMatrix4(o.kem[4].matrixWorld); if (p.hal === 'sut') cikis.copy(el).lerp(e2, .35).add(v3.set(0, .1, 0)); else cikis.copy(el).add(v3.set(sin(p.yon) * .06, .1, cos(p.yon) * .06)); return cikis; }
    if (p.y > .3 || p.hal === 'guc' || p.hal === 'don' || (M && M.faz === 'bekle')) { cikis.set(-.2, 1.05 + p.y, .36).applyAxisAngle(v3.set(0, 1, 0), p.yon); cikis.x += p.x; cikis.z += p.z; return cikis; }
    const e = (1 + sin(o.ri)) / 2, z = Math.pow(e, .55); cikis.set(el.x + sin(p.yon) * .08, .13 + z * max(.2, el.y - .22), el.z + cos(p.yon) * .08); return cikis;
  }
  /* Ardıl görüntü için tek parça siluet */
  const siluet = birlestir([[kutu(.55, .62, .3, .08), '#fff', [0, 1.22, .05], [.2, 0, 0]], [kutu(.44, .44, .44, .1), '#fff', [0, 1.78, .16]], [kutu(.14, .55, .15, .05), '#fff', [.4, 1.2, .2], [-.9, 0, .2]], [kutu(.14, .55, .15, .05), '#fff', [-.4, 1.2, -.12], [.8, 0, -.2]], [kutu(.2, .85, .22, .06), '#fff', [.14, .52, .2], [-.6, 0, 0]], [kutu(.2, .85, .22, .06), '#fff', [-.14, .5, -.22], [.7, 0, 0]]]);
  return { T, V, kur, guncelle, topYeri, kutu, koni, kure, birlestir, siluet, TAKIM, ton, cizgiM, kis, ort, NO };
})();
