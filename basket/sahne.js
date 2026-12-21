/* Mahalle Potası — mahalle, saha, pota, file, toplar ve seyirciler. Bütün modeller ve dokular kodla kurulur. */
const Sahne = (() => {
  'use strict';
  const T = THREE, { sin, cos, PI, max, min, floor, random, hypot } = Math, TAU = PI * 2;
  let tohum = 11; const R = (a = 1, b) => { tohum = (tohum * 16807) % 2147483647; const r = tohum / 2147483647; return b === undefined ? r * a : a + r * (b - a); }, sec = a => a[floor(R() * a.length)];
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), col = c => new T.Color(c);
  const sph = (r, a = 16, b = 12) => new T.SphereGeometry(r, a, b), cyl = (a, b, h, n = 14) => new T.CylinderGeometry(a, b, h, n), box = (a, b, c) => new T.BoxGeometry(a, b, c), tor = (r, t, a = TAU, n = 28, k = 8) => new T.TorusGeometry(r, t, k, n, a), con = (r, h, n = 10) => new T.ConeGeometry(r, h, n), kap = (r, l) => new T.CapsuleGeometry(r, l, 5, 12), ico = (r, d = 1) => new T.IcosahedronGeometry(r, d);
  function model(parts) {
    const P = [], N = [], C = [], m = new T.Matrix4(), q = new T.Quaternion();
    for (const [g0, c, p = [0, 0, 0], r = [0, 0, 0], s = 1] of parts) {
      const g = g0.index ? g0.toNonIndexed() : g0.clone(), k = col(c); m.compose(V(...p), q.setFromEuler(new T.Euler(...r)), typeof s === 'number' ? V(s, s, s) : V(...s)); g.applyMatrix4(m);
      for (const v of g.attributes.position.array) P.push(v); for (const v of g.attributes.normal.array) N.push(v); for (let i = 0; i < g.attributes.position.count; i++) C.push(k.r, k.g, k.b);
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); return g;
  }
  const vm = new T.MeshStandardMaterial({ vertexColors: true, roughness: .8 });
  const mesh = (parts, sh = true) => { const m = new T.Mesh(model(parts), vm); m.castShadow = sh; m.receiveShadow = true; return m; };
  function doku(w, h, ciz, tekrar) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); ciz(x, w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; if (tekrar) t.wrapS = t.wrapT = T.RepeatWrapping; t.userData = { x, w, h, ciz }; return t; }
  const kok = new T.Group();

  /* ───── Gök ve ışık ───── */
  const gokU = { ust: { value: col('#3d9be0') }, alt: { value: col('#e4f4f4') } };
  const gok = new T.Mesh(sph(180, 24, 14), new T.ShaderMaterial({ uniforms: gokU, side: T.BackSide, depthWrite: false, fog: false, vertexShader: 'varying float h;void main(){h=normalize(position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 ust,alt;varying float h;void main(){gl_FragColor=vec4(mix(alt,ust,smoothstep(0.,.55,h)),1.);\n#include <colorspace_fragment>\n}' })); gok.renderOrder = -5; kok.add(gok);
  const hemi = new T.HemisphereLight('#ffffff', '#8a7a66', 1.7), gunes = new T.DirectionalLight('#fff3dc', 2.6); gunes.castShadow = true; gunes.shadow.mapSize.set(2048, 2048); gunes.shadow.bias = -.0006; gunes.shadow.normalBias = .03; Object.assign(gunes.shadow.camera, { left: -11, right: 11, top: 12, bottom: -9, near: 1, far: 50 }); gunes.target.position.set(0, 0, 4);
  const lamba = [-6.6, 6.6].map(x => { const s = new T.SpotLight('#ffe2a8', 0, 26, .85, .6, 1.4); s.position.set(x, 7.4, -1.6); s.target.position.set(x * .1, 0, 4.4); kok.add(s, s.target); return s; });
  kok.add(hemi, gunes, gunes.target);
  const yildiz = (() => { const p = []; for (let i = 0; i < 260; i++) { const v = V().randomDirection().multiplyScalar(150); p.push(v.x, Math.abs(v.y) + 14, v.z); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); const m = new T.Points(g, new T.PointsMaterial({ color: '#ffffff', size: .7, transparent: true, opacity: 0, fog: false, depthWrite: false })); kok.add(m); return m; })();
  const bulut = new T.MeshStandardMaterial({ color: '#ffffff', roughness: 1, emissive: '#ffffff', emissiveIntensity: .25, fog: false }), bulutlar = Array.from({ length: 7 }, (_, i) => { const m = new T.Mesh(model([[ico(3, 2), '#fff'], [ico(2.2, 2), '#fff', [3, -.5, 0]], [ico(2, 2), '#fff', [-3, -.6, 0]], [ico(1.3, 2), '#fff', [5, -1, 0]]]), bulut); m.position.set(-75 + i * 24, 34 + (i * 7) % 15, -95 + (i * 13) % 20); m.scale.set(1.5, .75, 1); kok.add(m); return m; });

  const HAVA = {
    gun:   { ust: '#2f8fdc', alt: '#dff3f1', sis: '#d5ebea', gRenk: '#fff2d8', g: 2.7, gp: [7, 13, 10], hUst: '#f4fbff', hAlt: '#a08e76', h: 1.75, bul: '#ffffff', pen: 0, lam: 0, yil: 0 },
    aksam: { ust: '#4a7fc0', alt: '#ffc78e', sis: '#f6c79d', gRenk: '#ffb469', g: 2.9, gp: [-11, 8, 9], hUst: '#ffe6d2', hAlt: '#8d6f62', h: 1.45, bul: '#ffd9bd', pen: .35, lam: 0, yil: 0 },
    gece:  { ust: '#0a1434', alt: '#34508a', sis: '#24396b', gRenk: '#a9bfff', g: .7, gp: [6, 14, 6], hUst: '#7f95d8', hAlt: '#2c3550', h: .95, bul: '#4a629c', pen: 1.15, lam: 90, yil: .9 },
  };

  /* ───── Saha ───── */
  const saha = doku(1024, 1024, (x, w) => {   // 15 x 14.2 m, üst kenar dip çizgisi
    const k = w / 15, m = w / 2, y = z => (z + 1.4) * k * 15 / 14.2 * (14.2 / 15), cz = '#fff1cf'; x.fillStyle = '#0f7478'; x.fillRect(0, 0, w, w);
    x.fillStyle = '#17898b'; x.beginPath(); x.arc(m, y(0), 6.75 * k, 0, TAU); x.fill(); x.fillStyle = '#ee5a34'; x.fillRect(m - 2.45 * k, y(-1.4), 4.9 * k, 5.65 * k); x.fillStyle = '#ffc93c'; x.beginPath(); x.arc(m, y(4.25), 1.8 * k, 0, TAU); x.fill(); x.fillStyle = '#ee5a34'; x.beginPath(); x.arc(m, y(4.25), 1.15 * k, 0, TAU); x.fill();
    x.fillStyle = '#ffc93c'; x.beginPath(); x.arc(m, y(12.8), 1.8 * k, 0, TAU); x.fill();
    x.strokeStyle = cz; x.lineWidth = 6; x.strokeRect(5, 5, w - 10, y(12.7) - 5); x.strokeRect(m - 2.45 * k, y(-1.35), 4.9 * k, 5.6 * k); x.beginPath(); x.arc(m, y(4.25), 1.8 * k, 0, TAU); x.stroke(); x.beginPath(); x.arc(m, y(0), 6.75 * k, .1, PI - .1); x.stroke(); x.beginPath(); x.moveTo(m - 6.72 * k, y(.67)); x.lineTo(m - 6.72 * k, y(-1.4)); x.moveTo(m + 6.72 * k, y(.67)); x.lineTo(m + 6.72 * k, y(-1.4)); x.stroke(); x.beginPath(); x.arc(m, y(0), 1.25 * k, 0, PI); x.stroke();
    for (let i = 0; i < 2600; i++) { x.fillStyle = R() < .5 ? 'rgba(0,0,0,.07)' : 'rgba(255,255,255,.06)'; x.fillRect(R(w), R(w), R(1, 4), R(1, 4)); }
    x.strokeStyle = 'rgba(10,30,35,.25)'; x.lineWidth = 2; for (let i = 0; i < 7; i++) { let a = R(w), b = R(w); x.beginPath(); x.moveTo(a, b); for (let j = 0; j < 7; j++) x.lineTo(a += R(-30, 30), b += R(8, 34)); x.stroke(); }
  });
  const zemin = new T.Mesh(new T.PlaneGeometry(15, 15), new T.MeshStandardMaterial({ map: saha, roughness: .9 })); zemin.rotation.x = -PI / 2; zemin.position.set(0, .005, 6.1); zemin.receiveShadow = true; kok.add(zemin);
  const asfalt = new T.Mesh(new T.CircleGeometry(75, 40), new T.MeshStandardMaterial({ color: '#7b8286', roughness: 1 })); asfalt.rotation.x = -PI / 2; asfalt.position.y = -.01; asfalt.receiveShadow = true; kok.add(asfalt);

  /* Boyalı duvar ve tel örgü */
  const duvarYazi = doku(1536, 128, (x, w, h) => {
    x.fillStyle = '#f2e3c2'; x.fillRect(0, 0, w, h); const r = ['#ee5a34', '#ffc93c', '#12777a', '#2b4c8c', '#e8879b']; for (let i = 0; i < 13; i++) { x.fillStyle = r[i % 5]; x.beginPath(); x.moveTo(i * 128 - 60, h); x.lineTo(i * 128 + 30, 0); x.lineTo(i * 128 + 100, 0); x.lineTo(i * 128 + 10, h); x.fill(); }
    x.font = '92px Bungee, Impact, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 22; x.lineJoin = 'round'; x.strokeStyle = '#0f2a2f'; x.strokeText('MAHALLE POTASI', w / 2, h / 2 + 6); x.fillStyle = '#fff3d6'; x.fillText('MAHALLE POTASI', w / 2, h / 2 + 6);
  });
  const dv = new T.Mesh(box(15.6, 1.3, .22), [0, 0, 0, 0, 1, 0].map(k => new T.MeshStandardMaterial(k ? { map: duvarYazi, roughness: 1 } : { color: '#d8c8a4', roughness: 1 }))); dv.position.set(0, .65, -3.15); dv.castShadow = dv.receiveShadow = true; kok.add(dv);
  const telD = doku(64, 64, x => { x.clearRect(0, 0, 64, 64); x.strokeStyle = '#e6ecec'; x.lineWidth = 4; x.beginPath(); x.moveTo(0, 32); x.lineTo(32, 0); x.lineTo(64, 32); x.lineTo(32, 64); x.closePath(); x.stroke(); }, true);
  function tel(w, h, p, ry) { const d = telD.clone(); d.needsUpdate = true; d.repeat.set(w / .28, h / .28); const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: d, alphaTest: .35, side: T.DoubleSide, roughness: .6 })); m.position.set(...p); m.rotation.y = ry; kok.add(m); }
  tel(15.4, 2.9, [0, 2.75, -3.15], 0); tel(10, 3.4, [-7.75, 1.7, 1.9], PI / 2); tel(10, 3.4, [7.75, 1.7, 1.9], PI / 2);
  { const p = []; for (let x = -7.7; x < 7.8; x += 2.57) p.push([cyl(.045, .045, 4.2), '#4f6a70', [x, 2.1, -3.15]]); for (const s of [-1, 1]) for (let z = -3; z < 7; z += 2.45) p.push([cyl(.045, .045, 3.4), '#4f6a70', [s * 7.75, 1.7, z]]); p.push([cyl(.04, .04, 15.4), '#4f6a70', [0, 4.2, -3.15], [0, 0, PI / 2]]); for (const s of [-1, 1]) p.push([cyl(.04, .04, 10), '#4f6a70', [s * 7.75, 3.4, 1.9], [PI / 2, 0, 0]]); kok.add(mesh(p)); }
  // saha lambaları
  const ampul = new T.MeshStandardMaterial({ color: '#fff6dc', emissive: '#ffe2a0', emissiveIntensity: 0 });
  for (const s of [-1, 1]) { kok.add(mesh([[cyl(.09, .13, 7.4), '#3d5157', [s * 7.1, 3.7, -2.5]], [box(1.3, .12, .5), '#3d5157', [s * 6.7, 7.45, -2.2], [.3, 0, 0]]])); const a = new T.Mesh(box(1.1, .06, .36), ampul); a.position.set(s * 6.7, 7.37, -2.16); a.rotation.x = .3; kok.add(a); }

  /* ───── Apartmanlar ───── */
  const pencere = [];
  function apartman(x, z, w, kat, renk, ry = 0, d = 8) {
    const g = new T.Group(), n = max(2, floor(w / 2.6)), kh = 3, h = kat * kh + 1, W = n * 128, H = kat * 148 + 48, isikli = []; for (let i = 0; i < n * kat; i++) isikli.push(R() < .55);
    const say = (c, em) => doku(W, H, q => { q.fillStyle = em ? '#000' : c; q.fillRect(0, 0, W, H); for (let k = 0; k < kat; k++) for (let i = 0; i < n; i++) { const a = i * 128 + 26, b = 40 + k * 148, l = isikli[k * n + i]; if (em) { if (l) { q.fillStyle = (k + i) % 3 ? '#ffcf7a' : '#ffe9b8'; q.fillRect(a + 6, b + 6, 64, 78); } } else { q.fillStyle = '#fbf5e6'; q.fillRect(a, b, 76, 90); q.fillStyle = l ? '#b8d3d8' : '#6f8f9c'; q.fillRect(a + 6, b + 6, 64, 78); q.fillStyle = ['#f3e2c4', '#e9b7a0', '#cfe0c8'][(k * 3 + i) % 3]; q.fillRect(a + 6, b + 6, 15, 78); q.fillStyle = '#fbf5e6'; q.fillRect(a + 36, b + 6, 5, 78); } } if (!em) { q.fillStyle = 'rgba(0,0,0,.08)'; for (let k = 1; k < kat; k++) q.fillRect(0, 22 + k * 148, W, 5); } });
    const em = say(renk, true), m = new T.MeshStandardMaterial({ map: say(renk), emissiveMap: em, emissive: '#ffffff', emissiveIntensity: 0, roughness: 1 }), duz = new T.MeshStandardMaterial({ color: renk, roughness: 1 }), cati = new T.MeshStandardMaterial({ color: '#b5533a', roughness: 1 }); pencere.push(m);
    const b = new T.Mesh(box(w, h, d), [duz, duz, cati, duz, m, duz]); b.position.y = h / 2; g.add(b); const p = [[box(w + .5, .3, d + .5), '#f1e6cf', [0, h, 0]]];
    for (let k = 1; k < kat; k++) for (let i = 0; i < n; i++) { if (R() < .42) continue; const px = (i + .5) / n * w - w / 2, py = h - (k + 1) * kh + .35; p.push([box(w / n * .82, .12, .9), '#f1e6cf', [px, py, d / 2 + .45]], [box(w / n * .82, .09, .06), '#51636a', [px, py + .95, d / 2 + .87]]); for (let q = -4; q <= 4; q++) p.push([box(.035, .9, .035), '#51636a', [px + q * w / n * .1, py + .5, d / 2 + .87]]); const t = R(); if (t < .35) for (let q = 0; q < 4; q++) p.push([box(.34, .55, .02), sec(['#ee5a34', '#fff3d6', '#ffc93c', '#4f8fd1', '#e8879b']), [px - .6 + q * .4, py + .62, d / 2 + .95]]); else if (t < .6) p.push([sph(.34, 10, 6), '#e7ecec', [px + .5, py + 1.4, d / 2 + .85], [.5, .4, 0], [1, 1, .3]]); else if (t < .8) p.push([ico(.2), '#4c9a52', [px - .5, py + 1.1, d / 2 + .8]], [ico(.14), '#ee5a34', [px - .3, py + 1.12, d / 2 + .84]]); }
    p.push([cyl(.5, .5, .9), '#d9dfe0', [w * .25, h + .8, 0]], [box(.9, .06, 1.6), '#23415c', [-w * .2, h + .75, 1], [.6, 0, 0]], [cyl(.4, .4, 1.3), '#e7ecec', [-w * .2, h + 1.2, .4], [0, 0, PI / 2]]); g.add(mesh(p, false)); g.position.set(x, 0, z); g.rotation.y = ry; kok.add(g);
  }
  [[-25, -20, 11, 6, '#e8b7a2'], [-12.5, -16.5, 11, 5, '#f3dba6'], [0, -19, 12, 7, '#a9cbb7'], [13, -16.5, 11, 5, '#e59a86'], [26, -20, 11, 6, '#c9d3e4']].forEach(a => apartman(...a)); [[-19, -3, 13, 5, '#d5dfc0'], [-20, 11, 12, 6, '#f0c795'], [-19, 25, 12, 5, '#bcd3de']].forEach(a => apartman(...a, PI / 2)); [[19, -3, 13, 6, '#f5e2b8'], [20, 11, 12, 5, '#dba9a0'], [19, 25, 12, 6, '#b8d0b0']].forEach(a => apartman(...a, -PI / 2));
  // bakkal, ağaçlar, kediler
  const tabela = doku(512, 96, (x, w, h) => { x.fillStyle = '#c62f2f'; x.fillRect(0, 0, w, h); x.font = '66px Bungee, Impact, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff3d6'; x.fillText('BAKKAL', w / 2, h / 2 + 4); });
  { const g = new T.Group(); g.position.set(-11.2, 0, -8.4); g.rotation.y = .35; const p = [[box(5, 3, 3), '#efe0bd', [0, 1.5, 0]], [box(2, 1.7, .06), '#8fc0c9', [-1.1, 1.25, 1.51]], [box(1, 2.1, .06), '#5a4032', [1.3, 1.05, 1.51]]]; for (let i = 0; i < 10; i++) p.push([box(.5, .05, 1.3), i % 2 ? '#fff3d6' : '#c62f2f', [-2.25 + i * .5, 2.35, 2.05], [.35, 0, 0]]); for (let i = 0; i < 4; i++) { p.push([box(.7, .4, .5), '#b98046', [-2 + i * .78, .5, 2.1], [.3, 0, 0]]); for (let k = 0; k < 6; k++) p.push([sph(.1, 8, 6), ['#ee5a34', '#ffc93c', '#5aa84a', '#c62f2f'][i], [-2.2 + i * .78 + (k % 3) * .2, .75, 1.98 + floor(k / 3) * .2]]); } g.add(mesh(p)); const t = new T.Mesh(new T.PlaneGeometry(4.6, .75), new T.MeshStandardMaterial({ map: tabela, roughness: .8 })); t.position.set(0, 2.75, 1.52); g.add(t); kok.add(g); }
  for (const [x, z, s] of [[-9.6, 3.2, 1], [9.8, -1.5, 1.15], [-10.4, 9, 1.2], [10.5, 7.5, 1], [7.5, -8, 1.2], [-4, -8.6, 1]]) { const m = mesh([[cyl(.16, .25, 2.8, 8), '#7a5a3e', [0, 1.4, 0]], [ico(1.5), '#5f9e47', [0, 3.9, 0]], [ico(1.1), '#79b655', [1, 3.3, .3]], [ico(1.05), '#4f8a3f', [-.95, 3.4, -.2]], [ico(.8), '#8bc563', [.2, 4.8, .5]], [cyl(.7, .75, .35, 12), '#d9c9a8', [0, .17, 0]]]); m.position.set(x, 0, z); m.scale.setScalar(s); m.rotation.y = x; kok.add(m); }
  const kedi = new T.Group(); { kedi.add(mesh([[sph(.17, 14, 10), '#e08a3c', [0, .16, 0], [0, 0, 0], [1.35, .95, .9]], [sph(.125, 14, 10), '#e08a3c', [.24, .33, .02]], [con(.045, .1, 4), '#c97327', [.19, .45, -.04]], [con(.045, .1, 4), '#c97327', [.29, .45, .04]], [sph(.05), '#fff3d6', [.31, .29, .07], [0, 0, 0], [.8, .7, .8]], [sph(.017), '#1c2a2c', [.3, .355, .1]], [sph(.017), '#1c2a2c', [.35, .355, .02]], ...[-.1, .12].map(x => [cyl(.035, .035, .12), '#fff3d6', [x, .05, .07]])])); const k = new T.Group(); k.position.set(-.22, .2, 0); k.add(mesh([[kap(.028, .3), '#e08a3c', [-.08, .14, 0], [0, 0, .5]]])); kedi.add(k); kedi.userData.kuyruk = k; kedi.position.set(-3.4, 1.3, -3.12); kok.add(kedi); }

  /* ───── Seyirciler ───── */
  const cocuklar = [['#ee5a34', '#3a2418', '#f0bd95', 0], ['#ffc93c', '#1e1714', '#d99b6c', 1], ['#4f8fd1', '#6e4526', '#f3c9a5', 2]].map(([ust, sac, ten, i]) => {
    const g = new T.Group(), govde = mesh([[kap(.17, .22), ust, [0, .72, 0]], [kap(.075, .3), '#2b4c6e', [-.09, .3, 0]], [kap(.075, .3), '#2b4c6e', [.09, .3, 0]], [sph(.09), '#ffffff', [-.09, .06, .05], [0, 0, 0], [1, .65, 1.4]], [sph(.09), '#ffffff', [.09, .06, .05], [0, 0, 0], [1, .65, 1.4]], [sph(.175, 18, 14), ten, [0, 1.17, 0]], [sph(.182, 18, 12), sac, [0, 1.215, -.03], [0, 0, 0], [1, .9, 1]], [sph(.02), '#1c2a2c', [-.06, 1.17, .168]], [sph(.02), '#1c2a2c', [.06, 1.17, .168]], [tor(.045, .011, PI, 10), '#8a3b2d', [0, 1.115, .162], [0, 0, PI]], ...(i === 1 ? [[sph(.07), sac, [-.17, 1.28, -.03]], [sph(.07), sac, [.17, 1.28, -.03]]] : i === 2 ? [[sph(.187, 18, 8), '#c62f2f', [0, 1.24, -.005], [0, 0, 0], [1, .72, 1]], [box(.2, .025, .16), '#c62f2f', [0, 1.24, .2]]] : [])]);
    const kol = [-1, 1].map(s => { const k = new T.Group(); k.position.set(s * .2, .86, 0); k.add(mesh([[kap(.05, .24), ten, [0, -.15, 0]], [kap(.062, .06), ust, [0, -.03, 0]]])); k.rotation.z = s * .25; g.add(k); return k; }); g.add(govde); g.position.set(4.7 + i * .72, 0, -1.7 + i * .5); g.rotation.y = -.75; kok.add(g); return { g, kol, i };
  });
  kok.add((() => { const m = mesh([[box(2.2, .08, .42), '#b98046', [0, .45, 0]], [box(.1, .45, .4), '#3d5157', [-.9, .22, 0]], [box(.1, .45, .4), '#3d5157', [.9, .22, 0]], [cyl(.06, .07, .22), '#4fb3e8', [.6, .6, 0]], [sph(.12, 14, 10), '#f4702a', [-.5, .61, 0]]]); m.position.set(-5.9, 0, -1.9); m.rotation.y = .7; return m; })());
  function sevin(guc = 1) { for (const c of cocuklar) { gsap.killTweensOf([c.g.position, c.kol[0].rotation, c.kol[1].rotation]); gsap.to(c.g.position, { y: .28 * guc, duration: .2, delay: c.i * .07, yoyo: true, repeat: guc > 1 ? 5 : 3, ease: 'power2.out', onComplete: () => c.g.position.y = 0 }); c.kol.forEach((k, s) => gsap.to(k.rotation, { z: (s ? 1 : -1) * 2.7, duration: .18, delay: c.i * .07, yoyo: true, repeat: 1, repeatDelay: .55 * guc })); } }
  function uzul() { for (const c of cocuklar) c.kol.forEach((k, s) => gsap.to(k.rotation, { x: -2.3, z: (s ? 1 : -1) * -.35, duration: .25, delay: c.i * .06, yoyo: true, repeat: 1, repeatDelay: .5 })); }

  /* ───── Pota ───── */
  const pota = new T.Group(); kok.add(pota); const cember = new T.Group();
  { const pano = doku(512, 300, (x, w, h) => { x.fillStyle = '#fff8e8'; x.fillRect(0, 0, w, h); x.strokeStyle = '#ee5a34'; x.lineWidth = 16; x.strokeRect(8, 8, w - 16, h - 16); x.lineWidth = 12; x.strokeRect(w / 2 - 84, h - 152, 168, 128); x.fillStyle = 'rgba(15,42,47,.06)'; for (let i = 0; i < 60; i++) x.fillRect(R(w), R(h), R(3, 26), 2); });
    const yan = new T.MeshStandardMaterial({ color: '#12777a', roughness: .7 }), on = new T.MeshStandardMaterial({ map: pano, roughness: .55 }), b = new T.Mesh(box(1.8, 1.06, .04), [yan, yan, yan, yan, on, yan]); b.position.set(0, 3.43, -.395); b.castShadow = b.receiveShadow = true;
    pota.add(b, mesh([[box(.16, 3.1, .16), '#0f4c55', [0, 1.6, -1.35]], [box(.12, .12, 1), '#0f4c55', [0, 3.2, -.9]], [box(.08, .08, 1), '#0f4c55', [0, 2.75, -.93], [-.45, 0, 0]], [box(1.1, .32, .9), '#ee5a34', [0, .26, -1.5]], ...[-1, 1].flatMap(s => [-1.15, -1.85].map(z => [cyl(.1, .1, .08), '#1c2a2c', [s * .5, .1, z], [0, 0, PI / 2]])), [box(1.84, .07, .1), '#0f4c55', [0, 2.88, -.4]]]));
    cember.add(mesh([[tor(.225, .014, TAU, 40, 10), '#ff5a1f', [0, 3.05, 0], [PI / 2, 0, 0]], [box(.16, .1, .03), '#ff5a1f', [0, 3.02, -.36]], [box(.1, .02, .14), '#ff5a1f', [0, 3.04, -.3]]])); pota.add(cember); }

  /* File: çembere asılı düğümler, topun itişine yaylanır */
  const SU = 12, SA = 6, ag = [], ip = [], agM = new T.InstancedMesh(cyl(.0055, .0055, 1, 5), new T.MeshStandardMaterial({ color: '#ffffff', roughness: .9, emissive: '#ffffff', emissiveIntensity: .12 }), SU * (SA - 1) * 2); agM.frustumCulled = false; agM.castShadow = true; kok.add(agM);
  const RR = [.222, .2, .172, .15, .136, .14]; for (let j = 0; j < SA; j++) for (let i = 0; i < SU; i++) { const a = (i + (j % 2) / 2) / SU * TAU; ag.push({ j, rx: cos(a) * RR[j], ry: 3.045 - j * .083, rz: sin(a) * RR[j], p: V(cos(a) * RR[j], 3.045 - j * .083, sin(a) * RR[j]), v: V() }); }
  for (let j = 0; j < SA - 1; j++) for (let i = 0; i < SU; i++) { const a = j * SU + i; ip.push([a, (j + 1) * SU + i], [a, (j + 1) * SU + (j % 2 ? (i + 1) % SU : (i + SU - 1) % SU)]); }
  const yukari = V(0, 1, 0), d1 = V(), d2 = V(), q1 = new T.Quaternion(), m1 = new T.Matrix4();
  function agGuncelle(dt, toplar) {
    const px = pota.position.x, pz = pota.position.z; for (const n of ag) {
      if (!n.j) { n.p.set(n.rx + px, n.ry, n.rz + pz); continue; } n.v.x += ((n.rx + px - n.p.x) * 170 - n.v.x * 8) * dt; n.v.y += ((n.ry - n.p.y) * 170 - n.v.y * 7) * dt; n.v.z += ((n.rz + pz - n.p.z) * 170 - n.v.z * 8) * dt; n.p.addScaledVector(n.v, dt);
      for (const t of toplar) { const dx = n.p.x - t.x, dy = n.p.y - t.y, dz = n.p.z - t.z, L = hypot(dx, dy, dz), s = .128; if (L < s && L > 1e-4) { const k = (s - L) / L; n.p.x += dx * k; n.p.y += dy * k * .4; n.p.z += dz * k; n.v.x += dx / L * 1.2; n.v.z += dz / L * 1.2; n.v.y += t.vy * .1; } }
    }
    ip.forEach(([a, b], i) => { const p = ag[a].p, q = ag[b].p; d1.subVectors(q, p); const L = d1.length(); d2.addVectors(p, q).multiplyScalar(.5); q1.setFromUnitVectors(yukari, d1.divideScalar(L || 1)); m1.compose(d2, q1, V(1, L, 1)); agM.setMatrixAt(i, m1); }); agM.instanceMatrix.needsUpdate = true;
  }
  const agSavur = () => { for (const n of ag) if (n.j) { n.v.y += n.j * .55; n.v.x += (random() - .5) * .8; n.v.z += (random() - .5) * .8; } };

  /* ───── Toplar ───── */
  const dikis = (x, w, h, c, k = 7) => { x.strokeStyle = c; x.lineWidth = k; x.beginPath(); x.moveTo(0, h / 2); x.lineTo(w, h / 2); for (const u of [0, .5, 1]) { x.moveTo(w * u, 0); x.lineTo(w * u, h); } x.stroke(); for (const s of [-1, 1]) { x.beginPath(); for (let i = 0; i <= 64; i++) { const u = i / 64, y = h / 2 + s * h * (.27 + .1 * cos(u * TAU * 2)); i ? x.lineTo(u * w, y) : x.moveTo(0, y); } x.stroke(); } };
  const TOP = [
    { id: 'klasik', ad: 'Klasik', y: 0, c: (x, w, h) => { x.fillStyle = '#ef7a2d'; x.fillRect(0, 0, w, h); for (let i = 0; i < 5200; i++) { x.fillStyle = R() < .5 ? 'rgba(110,40,0,.16)' : 'rgba(255,210,150,.16)'; x.fillRect(R(w), R(h), 2, 2); } dikis(x, w, h, '#2a1712'); } },
    { id: 'karpuz', ad: 'Karpuz', y: 5, c: (x, w, h) => { x.fillStyle = '#5fb54a'; x.fillRect(0, 0, w, h); x.fillStyle = '#1e6b38'; for (let i = 0; i < 9; i++) { const a = (i + .5) / 9 * w; x.beginPath(); for (let j = 0; j <= 20; j++) x.lineTo(a - 11 + sin(j * 1.9 + i) * 8, j / 20 * h); for (let j = 20; j >= 0; j--) x.lineTo(a + 11 + sin(j * 2.3 + i) * 8, j / 20 * h); x.fill(); } } },
    { id: 'nazar', ad: 'Nazarlık', y: 11, c: (x, w, h) => { x.fillStyle = '#1643b0'; x.fillRect(0, 0, w, h); for (const u of [.25, .75]) for (const [r, c] of [[78, '#ffffff'], [54, '#63c8f0'], [28, '#0d1c33']]) { x.fillStyle = c; x.beginPath(); x.ellipse(u * w, h / 2, r, r, 0, 0, TAU); x.fill(); } } },
    { id: 'pilates', ad: 'Mahalle', y: 17, c: (x, w, h) => { const c = ['#12777a', '#ffc93c', '#ee5a34', '#fff3d6']; for (let i = 0; i < 8; i++) { x.fillStyle = c[i % 4]; x.fillRect(i * w / 8, 0, w / 8 + 1, h); } dikis(x, w, h, '#0f2a2f', 6); } },
    { id: 'disko', ad: 'Disko', y: 24, metal: .75, puruz: .18, c: (x, w, h) => { x.fillStyle = '#39424e'; x.fillRect(0, 0, w, h); for (let j = 0; j < 16; j++) for (let i = 0; i < 32; i++) { x.fillStyle = `hsl(${sec([190, 45, 330, 210])} ${R(20, 80)}% ${R(62, 95)}%)`; x.fillRect(i * w / 32 + 1, j * h / 16 + 1, w / 32 - 2, h / 16 - 2); } } },
    { id: 'altin', ad: 'Altın', y: 32, metal: .8, puruz: .28, c: (x, w, h) => { x.fillStyle = '#ffc53a'; x.fillRect(0, 0, w, h); dikis(x, w, h, '#8a5a08'); } },
  ];
  const topGeo = sph(.12, 30, 22); for (const t of TOP) { t.tex = doku(512, 256, t.c); t.mat = new T.MeshStandardMaterial({ map: t.tex, roughness: t.puruz || .72, metalness: t.metal || 0, emissive: '#ffffff', emissiveMap: t.tex, emissiveIntensity: t.metal ? .28 : .17 }); }
  const topYap = t => { const m = new T.Mesh(topGeo, t.mat); m.castShadow = true; return m; };

  /* ───── Engeller ───── */
  const engelG = new T.Group(); kok.add(engelG); let engelL = [];
  function engelKur(liste) {
    engelG.clear(); engelL = (liste || []).map(e => {
      const p = e.p(0); let m, dalga = null;
      if (e.ad === 'minibus') { const c = '#f3ead2'; m = mesh([[box(4.1, 1.15, 1.75), '#2f8fc4', [0, .1, 0]], [box(3.7, .75, 1.66), c, [.1, .98, 0]], [box(4.14, .2, 1.79), c, [0, .16, 0]], [box(3.3, .5, 1.7), '#8fc0c9', [.12, .98, 0]], ...[-1.2, -.3, .6, 1.5].map(x => [box(.09, .56, 1.73), c, [x, .98, 0]]), ...[-1.3, 1.3].flatMap(x => [-.8, .8].map(z => [cyl(.36, .36, .24, 20), '#1c2a2c', [x, -.68, z], [PI / 2, 0, 0]])), ...[-1.3, 1.3].map(x => [cyl(.17, .17, .26, 14), '#d9dfe0', [x, -.68, .81], [PI / 2, 0, 0]]), [box(.04, .2, .3), '#ffd98a', [-2.07, 0, .6]], [box(.04, .2, .3), '#ffd98a', [-2.07, 0, -.6]], [box(1.5, .1, 1.2), '#8a6a45', [.3, 1.42, 0]]]); m.position.y = -.0; }
      else if (e.ad === 'lastik') { m = mesh([[tor(e.R, e.tel, TAU, 36, 12), '#22282b'], [tor(e.R - .02, e.tel * .82, TAU, 36, 10), '#3a4347'], [cyl(.02, .02, 5), '#d9b77a', [0, e.R + 2.5, 0]]]); }
      else { m = new T.Group(); const w = e.h[0] * 2, h = e.h[1] * 2, g = new T.PlaneGeometry(w, h, 10, 8), s = new T.Mesh(g, new T.MeshStandardMaterial({ color: e.renk, side: T.DoubleSide, roughness: 1 })); s.castShadow = s.receiveShadow = true; m.add(s, mesh([[box(.04, .13, .05), '#b98046', [-w / 2 + .1, h / 2 + .02, 0]], [box(.04, .13, .05), '#b98046', [w / 2 - .1, h / 2 + .02, 0]]])); const u = g.attributes.position; dalga = t => { for (let i = 0; i < u.count; i++) { const x = u.getX(i), y = u.getY(i); u.setZ(i, sin(x * 5 + t * 4) * .05 * (h / 2 - y)); } u.needsUpdate = true; g.computeVertexNormals(); }; const ipm = mesh([[cyl(.012, .012, 15.4), '#e9dcc0', [0, p[1] + h / 2 + .03, p[2]], [0, 0, PI / 2]]]); engelG.add(ipm); }
      m.position.set(...p); engelG.add(m); return { e, m, dalga };
    });
  }
  const engelGuncelle = t => { for (const { e, m, dalga } of engelL) { const p = e.p(t); m.position.set(p[0], p[1], p[2]); if (dalga) dalga(t); } };
  // Balkon ve çatı atışları için korkuluk
  const korkuluk = mesh([[box(3.4, .16, 1.8), '#e9dcc0', [0, -.08, .75]], [box(3.4, .08, .09), '#0f4c55', [0, .95, 0]], ...Array.from({ length: 15 }, (_, i) => [box(.035, .95, .035), '#0f4c55', [-1.68 + i * .24, .47, 0]]), [cyl(.16, .12, .26), '#c65f3a', [-1.35, 1.12, .05]], [ico(.2), '#5f9e47', [-1.35, 1.38, .05]], [ico(.08), '#ee5a34', [-1.25, 1.5, .15]]]); korkuluk.visible = false; kok.add(korkuluk);
  // Rüzgâr çorabı
  const corap = new T.Group(); { const k = new T.Group(); k.position.y = 4.6; for (let i = 0; i < 5; i++) { const m = mesh([[cyl(.11 - i * .013, .125 - i * .013, .24, 12), i % 2 ? '#fff3d6' : '#ee5a34', [0, -.12 - i * .24, 0]]]); k.add(m); } corap.add(mesh([[cyl(.03, .04, 4.7), '#4f6a70', [0, 2.35, 0]]]), k); corap.userData.k = k; corap.position.set(-3.3, 0, -2.4); corap.visible = false; kok.add(corap); }

  function yaziYenile() { for (const t of [duvarYazi, tabela]) { const u = t.userData; u.ciz(u.x, u.w, u.h); t.needsUpdate = true; } }
  const hv = {}; let hvAd = '';
  function hava(ad, sure = 1.2) {
    if (hvAd === ad) return; hvAd = ad; const h = HAVA[ad], ilk = { t: 0 }, renkler = [[gokU.ust.value, h.ust], [gokU.alt.value, h.alt], [hv.sis, h.sis], [gunes.color, h.gRenk], [hemi.color, h.hUst], [hemi.groundColor, h.hAlt], [bulut.color, h.bul]].filter(r => r[0]).map(([c, k]) => [c, c.clone(), col(k)]);
    const s = [[gunes, 'intensity', h.g], [hemi, 'intensity', h.h], [gunes.position, 'x', h.gp[0]], [gunes.position, 'y', h.gp[1]], [gunes.position, 'z', h.gp[2] + 4], [yildiz.material, 'opacity', h.yil], [ampul, 'emissiveIntensity', h.lam ? 2 : 0], ...lamba.map(l => [l, 'intensity', h.lam]), ...pencere.map(p => [p, 'emissiveIntensity', h.pen])].map(([o, k, v]) => [o, k, o[k], v]);
    const git = () => { for (const [c, a, b] of renkler) c.lerpColors(a, b, ilk.t); for (const [o, k, a, b] of s) o[k] = a + (b - a) * ilk.t; }; if (!sure) { ilk.t = 1; git(); } else gsap.to(ilk, { t: 1, duration: sure, ease: 'power1.inOut', onUpdate: git });
  }
  function guncelle(t, dt, ruzgar) { kedi.userData.kuyruk.rotation.z = sin(t * 2.1) * .35; for (const b of bulutlar) { b.position.x += dt * .5; if (b.position.x > 95) b.position.x = -95; } corap.visible = !!ruzgar; if (ruzgar) { const k = corap.userData.k; k.rotation.z = Math.sign(ruzgar) * (1.15 + sin(t * 5) * .1); k.rotation.x = sin(t * 3.3) * .12; } }
  return { T, V, col, kok, pota, agGuncelle, agSavur, TOP, topYap, engelKur, engelGuncelle, korkuluk, hava, hv, sevin, uzul, guncelle, yaziYenile, zemin, mesh, model, tor, cyl, kedi, TAU };
})();
