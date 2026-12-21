/* Anneanne Geliyor! — salon, anneanne, pelüş ve terlik. Bütün modeller kodla kurulur. */
const Salon = (() => {
  'use strict';
  const T = THREE, { sin, cos, PI, max, min } = Math, TAU = PI * 2;
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), col = c => new T.Color(c);
  const sph = (r, a = 16, b = 12) => new T.SphereGeometry(r, a, b), cyl = (a, b, h, n = 16) => new T.CylinderGeometry(a, b, h, n), box = (a, b, c) => new T.BoxGeometry(a, b, c);
  const tor = (r, t, a = TAU, n = 20) => new T.TorusGeometry(r, t, 8, n, a), con = (r, h, n = 10) => new T.ConeGeometry(r, h, n), kap = (r, l) => new T.CapsuleGeometry(r, l, 6, 12);
  // [geometri, renk, konum, dönüş, ölçek] parçalarını tek geometride birleştirir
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
  function doku(d, rep) { const t = new T.CanvasTexture(d.c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; if (rep) t.wrapS = t.wrapT = T.RepeatWrapping; return t; }

  const X = 3.4, Z = 2.8, H = 2.9;
  const oda = new T.Group(), yuzeyler = [];
  // Duvarlara asılı eşyalar kendi duvarının grubunda durur; kamera o duvarın dışına çıkınca gizlenir.
  const yan = { k: new T.Group(), g: new T.Group(), d: new T.Group(), b: new T.Group() }; oda.add(...Object.values(yan));
  const D = Object.fromEntries(['hali', 'duvar', 'koltuk', 'battaniye', 'kitaplik', 'perde', 'cini'].map(k => [k, Desen[k]()]));

  /* Desenli düzlem. m: merkez, n: yüzey yönü, u: yukarı. karo verilirse desen dünya ölçüsünde tekrar eder. */
  function duzlem(d, w, h, m, n, u, karo, grup) {
    const r = V().crossVectors(u, n), g = new T.PlaneGeometry(w, h);
    if (karo) { const uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < p.count; i++) uv.setXY(i, (m.dot(r) + p.getX(i)) / karo, (m.dot(u) + p.getY(i)) / karo); }
    const o = new T.Mesh(g, new T.MeshStandardMaterial({ map: doku(d, karo), roughness: 1 }));
    o.position.copy(m); o.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(r, u, n)); o.receiveShadow = true; grup.add(o); return o;
  }
  function yuzey(id, ad, w, h, m, n, u, grup, karo) {
    const d = D[id], o = duzlem(d, w, h, m, n, u, karo, grup), r = V().crossVectors(u, n);
    const y = {
      id, ad, w, h, m, n, u, r, mesh: o, d,
      nokta: (a, b, z = 0, o = V()) => o.copy(m).addScaledVector(r, a).addScaledVector(u, b).addScaledVector(n, z),
      // yüzeydeki yerel (a,b) metre noktasının rengi
      renk(a, b) {
        let s, t; if (karo) { s = (m.dot(r) + a) / karo; t = (m.dot(u) + b) / karo; s -= Math.floor(s); t -= Math.floor(t); } else { s = min(.999, max(0, a / w + .5)); t = min(.999, max(0, b / h + .5)); }
        const i = (Math.floor((1 - t) * .9999 * d.h) * d.w + Math.floor(s * d.w)) * 4; return [d.data[i], d.data[i + 1], d.data[i + 2]];
      },
    };
    o.userData.y = y; yuzeyler.push(y); return y;
  }
  const UP = V(0, 1, 0), K = V(0, 0, 1), G = V(0, 0, -1), DG = V(-1, 0, 0), B = V(1, 0, 0);
  // Kabuk
  for (const [w, m, n, g] of [[2 * X, V(0, H / 2, -Z), K, yan.k], [2 * X, V(0, H / 2, Z), G, yan.g], [2 * Z, V(X, H / 2, 0), DG, yan.d], [2 * Z, V(-X, H / 2, 0), B, yan.b]]) {
    duzlem(D.duvar, w, H, m, n, UP, .8, g); const r = V().crossVectors(UP, n), rot = Math.atan2(n.x, n.z);
    const s = mesh([[box(w, .16, .04), '#fff7e6', [0, .08, .02]], [box(w, .09, .06), '#fff7e6', [0, H - .045, .03]]], false); s.position.copy(m).setY(0); s.rotation.y = rot; g.add(s);
  }
  { const p = new T.Mesh(new T.PlaneGeometry(2 * X, 2 * Z), new T.MeshStandardMaterial({ map: doku(Desen.parke(), true), roughness: .7 })); p.material.map.repeat.set(2, 3); p.rotation.x = -PI / 2; p.receiveShadow = true; oda.add(p);
    const t = new T.Mesh(new T.PlaneGeometry(2 * X, 2 * Z), new T.MeshStandardMaterial({ color: '#fff4dd', roughness: 1 })); t.rotation.x = PI / 2; t.position.y = H; oda.add(t); }

  /* Saklanılabilen yüzeyler */
  yuzey('hali', 'halı', 3.3, 2.27, V(0, .012, .2), UP, V(0, 0, -1), oda);
  yuzey('koltuk', 'koltuk', 2.2, 1.1, V(-1, .95, -2.3), K, UP, yan.k);
  yuzey('kitaplik', 'kitaplık', 1.68, 2.16, V(1.75, 1.18, -2.44), K, UP, yan.k);
  yuzey('perde', 'perde', 1.7, 2.35, V(3.24, 1.36, -1.15), DG, UP, yan.d);
  yuzey('duvar', 'duvar kâğıdı', 1.9, 1.7, V(X - .004, 1.35, 1.35), DG, UP, yan.d, .8);
  yuzey('cini', 'çini', 1.75, 1.53, V(.35, 1.5, Z - .03), G, UP, yan.g);
  yuzey('battaniye', 'battaniye', 1.33, 1.14, V(-2.66, .98, .75), B, UP, yan.b);

  /* Eşyalar */
  const ahsap = '#7a4526', koyu = '#55301a', krem = '#fff4dc', altin = '#dca440';
  const dantel = (r = .2) => [[cyl(r, r, .006, 24), krem], ...Array.from({ length: 12 }, (_, i) => [cyl(r * .17, r * .17, .006, 8), krem, [cos(i / 12 * TAU) * r, 0, sin(i / 12 * TAU) * r]])];
  const koy = (g, parts, p, ry = 0, sh) => { const m = mesh(parts, sh); m.position.set(...p); m.rotation.y = ry; g.add(m); return m; };
  const kayma = (parts, dx, dy, dz) => parts.map(([g, c, p = [0, 0, 0], ...r]) => [g, c, [p[0] + dx, p[1] + dy, p[2] + dz], ...r]);
  // koltuk
  koy(yan.k, [[box(2.36, 1.16, .3), '#b8894a', [0, .94, -.17]], [box(2.3, .34, .72), '#e8cd9b', [0, .24, .36]], [box(1.1, .14, .7), '#f0d9ae', [-.56, .4, .37]], [box(1.1, .14, .7), '#f0d9ae', [.56, .4, .37]],
    ...[-1, 1].flatMap(s => [[box(.2, .66, .84), '#d9b87c', [s * 1.24, .4, .28]], [cyl(.12, .12, .84), '#d9b87c', [s * 1.24, .74, .28], [PI / 2, 0, 0]], [cyl(.04, .03, .12), koyu, [s * 1.2, .05, .62]], [box(.23, .012, .4), krem, [s * 1.24, .865, .3]]])], [-1, 0, -2.31]);
  // kitaplık çerçevesi ve üstü
  koy(yan.k, [[box(.07, 2.36, .34), ahsap, [-.875, 1.18, 0]], [box(.07, 2.36, .34), ahsap, [.875, 1.18, 0]], [box(1.9, .09, .38), koyu, [0, 2.33, 0]], [box(1.82, .1, .34), koyu, [0, .05, 0]],
    [cyl(.12, .08, .2), '#c65f3a', [-.5, 2.47, 0]], [sph(.2, 10, 8), '#4b9150', [-.5, 2.68, 0], [0, 0, 0], [1, .7, .8]], [sph(.12, 10, 8), '#1c4fa3', [.45, 2.49, 0]], [cyl(.04, .06, .12), '#1c4fa3', [.45, 2.62, 0]]], [1.75, 0, -2.62]);
  // koltuk üstü çerçeveler, saat, nazar
  const cerceve = (w, h, c, ic) => [[box(w, h, .04), c], [box(w - .08, h - .08, .05), '#fbf3df'], ...ic];
  const kafa = (x, c, s) => [[sph(.045), '#e9bb95', [x, .02, .03], [0, 0, 0], [1, 1, .3]], [sph(.075), c, [x, -.075, .025], [0, 0, 0], [1, .75, .3]], [sph(.05), s, [x, .035, .02], [0, 0, 0], [1, .9, .3]]];
  koy(yan.k, cerceve(.46, .36, altin, [...kafa(-.08, '#2d3b55', '#2b1d18'), ...kafa(.08, '#f3efe6', '#6b4128')]), [-1.72, 2.07, -2.77], 0, false);
  koy(yan.k, cerceve(.34, .42, koyu, kafa(0, '#a33', '#ddd')), [-1.15, 2.12, -2.77], 0, false);
  koy(yan.k, [[cyl(.22, .22, .05, 28), ahsap, [0, 0, 0], [PI / 2, 0, 0]], [cyl(.18, .18, .06, 28), '#fffaf0', [0, 0, 0], [PI / 2, 0, 0]], [box(.018, .12, .01), '#222', [0, .05, .035]], [box(.09, .014, .01), '#222', [.04, 0, .035]], ...Array.from({ length: 12 }, (_, i) => [box(.012, .03, .01), '#a33', [sin(i / 12 * TAU) * .15, cos(i / 12 * TAU) * .15, .032], [0, 0, -i / 12 * TAU]])], [-.45, 2.12, -2.77], 0, false);
  koy(yan.k, [[cyl(.12, .12, .03, 24), '#1440a8', [0, 0, 0], [PI / 2, 0, 0]], [cyl(.08, .08, .036, 24), '#ffffff', [0, 0, 0], [PI / 2, 0, 0]], [cyl(.052, .052, .042, 20), '#5cc3ee', [0, 0, 0], [PI / 2, 0, 0]], [cyl(.025, .025, .048, 16), '#111', [0, 0, 0], [PI / 2, 0, 0]], [box(.012, .2, .01), '#b33', [0, .2, 0]]], [.42, 2.15, -2.77], 0, false);
  // pencere, tül, korniş
  koy(yan.d, [[box(1.25, 1.5, .03), '#bfe6f7', [0, 1.55, 0]], [box(1.35, .07, .07), '#ffffff', [0, .8, .02]], [box(1.35, .07, .07), '#ffffff', [0, 2.3, .02]], [box(.06, 1.5, .06), '#ffffff', [0, 1.55, .02]], [box(.07, 1.55, .07), '#ffffff', [-.64, 1.55, .02]], [box(.07, 1.55, .07), '#ffffff', [.64, 1.55, .02]], [box(1.45, .05, .2), '#ffffff', [0, .76, .1]],
    [cyl(.1, .07, .15), '#c65f3a', [-.3, .86, .11]], [sph(.12, 8, 6), '#d8344a', [-.3, 1.02, .11]], [sph(.09, 8, 6), '#4b9150', [-.2, .98, .12]]], [X - .03, 0, .02 - .15], -PI / 2, false);
  koy(yan.d, [[cyl(.03, .03, 3.1), altin, [0, 0, 0], [0, 0, PI / 2]], [sph(.06), altin, [-1.55, 0, 0]], [sph(.06), altin, [1.55, 0, 0]]], [3.2, 2.58, -.7], -PI / 2);
  // televizyon, dantel, dolap
  koy(yan.g, [[box(1.05, .56, .44), ahsap, [0, .3, 0]], [box(.48, .42, .02), koyu, [-.25, .3, .225]], [box(.48, .42, .02), koyu, [.25, .3, .225]], [sph(.02), altin, [-.05, .32, .245]], [sph(.02), altin, [.05, .32, .245]], [box(.8, .6, .42), '#3b2a26', [0, .9, 0]], [box(.54, .44, .02), '#22343a', [-.08, .91, .215]], [box(.5, .4, .025), '#5f8a8f', [-.08, .91, .216]], [cyl(.03, .03, .03), altin, [.3, 1, .22], [PI / 2, 0, 0]], [cyl(.03, .03, .03), altin, [.3, .9, .22], [PI / 2, 0, 0]],
    [cyl(.006, .006, .5), '#999', [-.12, 1.42, 0], [0, 0, .5]], [cyl(.006, .006, .5), '#999', [.12, 1.42, 0], [0, 0, -.5]], ...kayma(dantel(.24), 0, 1.205, .02), [con(.18, .16, 3), krem, [0, 1.13, .222], [0, 0, PI], [1, 1, .05]]], [2.4, 0, 2.52], PI);
  // kapı
  const kapi = new T.Group(); kapi.position.set(-1.75, 0, Z - .03); kapi.add(mesh([[box(.92, 2.1, .05), '#8a5530', [-.46, 1.05, 0]], [box(.66, .8, .02), '#a56a3e', [-.46, 1.55, -.03]], [box(.66, .7, .02), '#a56a3e', [-.46, .6, -.03]], [sph(.04), altin, [-.83, 1, -.07]]])); yan.g.add(kapi);
  koy(yan.g, [[box(.1, 2.2, .1), krem, [-.52, 1.1, 0]], [box(.1, 2.2, .1), krem, [.52, 1.1, 0]], [box(1.14, .1, .1), krem, [0, 2.2, 0]], [box(.94, 2.12, .01), '#33211d', [0, 1.06, .03]]], [-2.21, 0, Z - .02], 0, false);
  koy(yan.g, [[box(1.9, .07, .05), '#1c4fa3', [0, .8, 0]], [box(1.9, .07, .05), '#1c4fa3', [0, -.8, 0]], [box(.07, 1.6, .05), '#1c4fa3', [-.92, 0, 0]], [box(.07, 1.6, .05), '#1c4fa3', [.92, 0, 0]]], [.35, 1.5, Z - .02], 0, false);
  // berjer
  koy(yan.b, [[box(1.46, 1.2, .26), '#5c3a55', [0, .98, -.15]], [box(1.3, .42, .74), '#7a4d70', [0, .26, .36]], ...[-1, 1].flatMap(s => [[box(.18, .56, .8), '#5c3a55', [s * .74, .4, .3]], [cyl(.1, .1, .8), '#5c3a55', [s * .74, .68, .3], [PI / 2, 0, 0]]])], [-2.68, 0, .75], PI / 2);
  // soba ve borusu
  koy(yan.b, [[box(.62, .7, .5), '#3d3f45', [0, .5, 0]], [box(.7, .06, .58), '#2a2b30', [0, .88, 0]], [box(.36, .26, .02), '#ff8a2a', [0, .42, .255]], ...[-.12, 0, .12].map(x => [box(.03, .28, .03), '#2a2b30', [x, .42, .26]]), ...[-1, 1].flatMap(a => [-1, 1].map(b => [cyl(.03, .02, .16), '#2a2b30', [a * .25, .08, b * .18]])), [cyl(.08, .08, 1.35), '#8d9096', [0, 1.55, -.05]], [cyl(.08, .08, .5), '#8d9096', [0, 2.22, -.27], [PI / 2, 0, 0]], [sph(.082), '#8d9096', [0, 2.22, -.05]],
    [sph(.15), '#c7ccd1', [.12, 1.03, .03], [0, 0, 0], [1, .8, 1]], [cyl(.03, .05, .06), '#2a2b30', [.12, 1.17, .03]], [cyl(.02, .03, .16), '#c7ccd1', [.29, 1.06, .03], [0, 0, -.9]]], [-2.95, 0, -1.7], PI / 2);
  // sehpa, çay, şekerlik
  koy(yan.b, [[cyl(.27, .27, .04, 24), ahsap, [0, .5, 0]], [cyl(.03, .03, .5), koyu, [0, .25, 0]], [cyl(.18, .2, .03), koyu, [0, .02, 0]], ...kayma(dantel(.2), 0, .525, 0), [cyl(.07, .07, .008), '#ffffff', [.06, .535, .05]], [cyl(.035, .022, .1, 12), '#b5341a', [.06, .59, .05]], [cyl(.036, .036, .02, 12), '#ffe7d6', [.06, .645, .05]], [cyl(.07, .04, .06), '#1fa3a0', [-.1, .56, -.03]], [sph(.025), '#ff6f91', [-.12, .6, -.03]], [sph(.025), '#ffd23f', [-.08, .6, -.01]], [sph(.025), '#7bd46a', [-.1, .605, -.06]]], [-2.55, 0, 1.85]);
  // tavan lambası
  const lamba = koy(oda, [[cyl(.012, .012, .5), altin, [0, -.25, 0]], [cyl(.12, .34, .26, 20), '#ffdf9a', [0, -.6, 0]], [tor(.34, .015), altin, [0, -.73, 0], [PI / 2, 0, 0]], ...Array.from({ length: 14 }, (_, i) => [con(.02, .08, 5), altin, [cos(i / 14 * TAU) * .34, -.78, sin(i / 14 * TAU) * .34], [PI, 0, 0]])], [0, H, .2], 0, false);

  /* ───────── Terlik ───────── */
  const terlikParca = [[sph(.12), '#b3243e', [0, 0, 0], [0, 0, 0], [.62, .16, 1.15]], [sph(.115), '#ffd9c9', [0, .014, 0], [0, 0, 0], [.55, .1, 1.08]], [tor(.068, .03, PI), '#d8344a', [0, .01, .035], [0, 0, 0], [1, 1, 1.9]], [sph(.032), '#fff1dd', [0, .1, .045]]];
  const terlik = () => mesh(terlikParca);

  /* ───────── Anneanne ───────── */
  const nine = (() => {
    const g = new T.Group(), dok = d => new T.MeshStandardMaterial({ map: doku(d, true), roughness: .9 }), ten = '#f0c19c';
    const etek = new T.Mesh(new T.LatheGeometry([[.36, .1], [.375, .16], [.34, .4], [.29, .66], [.25, .84], [.2, .92]].map(p => new T.Vector2(...p)), 28), dok(Desen.basma())); etek.material.map.repeat.set(2.4, 1); etek.castShadow = true;
    const govde = mesh([[sph(.27), '#2f9e98', [0, .98, 0], [0, 0, 0], [1, .82, .82]], [sph(.26), '#f6e8d0', [0, 1.0, .035], [0, 0, 0], [.62, .74, .84]], ...[.86, .96, 1.06].map(y => [sph(.017), altin, [0, y, .252 - Math.abs(y - .98) * .3]]), [cyl(.09, .11, .12), ten, [0, 1.19, 0]]]);
    const bas = new T.Group(); bas.position.y = 1.36;
    const yaz = new T.Mesh(sph(.232, 28, 20), dok(Desen.yazma())); yaz.position.set(0, .025, -.045); yaz.scale.set(1.02, 1.06, 1); yaz.castShadow = true;
    bas.add(yaz, mesh([[sph(.2, 24, 18), ten, [0, 0, .035], [0, 0, 0], [1, 1.02, .96]], [sph(.13), '#d9d6d2', [-.07, .15, .1], [0, 0, .5], [1, .42, .7]], [sph(.13), '#d9d6d2', [.07, .15, .1], [0, 0, -.5], [1, .42, .7]], [sph(.046), '#e9a886', [0, -.02, .24], [0, 0, 0], [1, .9, 1]], [sph(.045), '#f08f83', [-.12, -.055, .17], [0, 0, 0], [1, .8, .5]], [sph(.045), '#f08f83', [.12, -.055, .17], [0, 0, 0], [1, .8, .5]], [sph(.009), '#6b3a2a', [.07, -.1, .205]],
      [con(.075, .16, 4), '#fff8ec', [-.045, -.235, .1], [.2, 0, -.5], [1, 1, .4]], [con(.075, .16, 4), '#fff8ec', [.045, -.235, .1], [.2, 0, .5], [1, 1, .4]], [sph(.04), '#e4465f', [0, -.185, .13]]]));
    const goz = [-1, 1].map(s => { const e = new T.Group(); e.position.set(s * .083, .035, .195); e.add(mesh([[sph(.047), '#ffffff', [0, 0, 0], [0, 0, 0], [1, 1.1, .6]]], false)); const p = mesh([[sph(.021), '#33211d', [0, 0, .024]], [sph(.007), '#ffffff', [.008, .009, .043]]], false); e.add(p); bas.add(e); return p; });
    const gozluk = mesh([[tor(.07, .01), altin, [-.084, .035, .235]], [tor(.07, .01), altin, [.084, .035, .235]], [tor(.018, .008, PI), altin, [0, .045, .238]], [box(.01, .012, .17), altin, [-.158, .05, .15]], [box(.01, .012, .17), altin, [.158, .05, .15]]], false);
    const kas = [-1, 1].map(s => { const k = mesh([[kap(.012, .06), '#c9c5c0', [0, 0, 0], [0, 0, PI / 2]]], false); k.position.set(s * .085, .13, .222); bas.add(k); return k; });
    const agiz = mesh([[tor(.045, .009, PI, 12), '#b14a4a']], false); agiz.position.set(0, -.1, .215); bas.add(gozluk, agiz);
    const kol = [-1, 1].map(s => { const k = new T.Group(); k.position.set(s * .24, 1.1, 0); k.add(mesh([[kap(.068, .3), '#f6e8d0', [0, -.18, 0]], [tor(.06, .018), '#e4465f', [0, -.33, 0], [PI / 2, 0, 0]], [sph(.062), ten, [0, -.4, 0]]])); g.add(k); return k; });
    const elde = terlik(); elde.position.set(0, -.47, .07); elde.rotation.set(.3, 0, 0); kol[1].add(elde);
    const ayak = [-1, 1].map(s => { const a = terlik(); a.position.set(s * .13, .03, .16); g.add(a); return a; });
    g.add(etek, govde, bas); let t = 0, adim = 0;
    return {
      g, bas, kol, elde, agiz, gozluk, kas, goz, yuru: 0, bak: null, sinir: 0, adimSes: null,
      guncelle(dt) {
        t += dt; const y = this.yuru;
        const f = t * 9; g.position.y = y * Math.abs(sin(f)) * .025; etek.rotation.z = y * sin(f) * .05; govde.rotation.z = -y * sin(f) * .04; ayak.forEach((a, i) => { a.position.z = .16 + y * sin(f + i * PI) * .12; a.position.y = .03 + y * max(0, cos(f + i * PI)) * .05; });
        const n = Math.floor(f / PI); if (y > .5 && n !== adim && this.adimSes) this.adimSes(); adim = n;
        // başını ve göz bebeklerini baktığı yere çevir
        let ay = sin(t * .8) * .15, ax = 0; if (this.bak) { const p = bas.parent.worldToLocal(this.bak.clone()).sub(bas.position); ay = max(-1.25, min(1.25, Math.atan2(p.x, p.z))); ax = max(-.5, min(.85, -Math.atan2(p.y, Math.hypot(p.x, p.z)))); }
        const k = 1 - Math.exp(-dt * 8); bas.rotation.y += (ay - bas.rotation.y) * k; bas.rotation.x += (ax - bas.rotation.x) * k; bas.rotation.z = sin(t * 1.3) * .03;
        kol[0].rotation.x = -y * sin(f) * .4; if (!this.elMesgul) { kol[1].rotation.x = -.55 + y * sin(f) * .3 + (1 - y) * sin(t * 7) * .12; } kol[0].rotation.z = -.16; kol[1].rotation.z = .16;
        const s = this.sinir; kas.forEach((b, i) => { b.rotation.z = (i ? -1 : 1) * (-.12 - s * .55); b.position.y = .135 - s * .02; }); agiz.rotation.z = s > .5 ? 0 : PI; agiz.position.y = s > .5 ? -.135 : -.095;
      },
    };
  })();

  /* ───────── Pelüş: dinlenme pozundaki ön izdüşümü boya tuvalinin UV'sidir ───────── */
  const BOY = 512;
  const pelus = (() => {
    const c = document.createElement('canvas'); c.width = c.height = BOY; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, BOY, BOY);
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4; const mat = new T.MeshStandardMaterial({ map: tex, roughness: 1 });
    const g = new T.Group(), ic = new T.Group(); ic.scale.z = .34; g.add(ic); const parca = [];
    function uzuv(geos, px, py, z = 0) {      // geos dinlenme pozunda, pivot etrafında dönecek
      const piv = new T.Group(); piv.position.set(px, py, z);
      for (const [geo, p, r = 0, s = [1, 1, 1]] of geos) {
        geo.applyMatrix4(new T.Matrix4().compose(V(...p), new T.Quaternion().setFromEuler(new T.Euler(0, 0, r)), V(...s)));
        const q = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < q.count; i++) uv.setXY(i, q.getX(i) + .5, q.getY(i) + .5);
        geo.translate(-px, -py, 0); const m = new T.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; piv.add(m); parca.push(m);
      }
      ic.add(piv); return piv;
    }
    const ust = uzuv([[sph(.165, 26, 20), [0, .18, 0], 0, [1.08, 1, 1]], [sph(.062, 14, 10), [-.13, .32, 0]], [sph(.062, 14, 10), [.13, .32, 0]]], 0, .06, .02);
    const govde = uzuv([[sph(.17, 24, 18), [0, -.085, 0], 0, [1, 1.12, 1]]], 0, -.1);
    const kolL = uzuv([[kap(.055, .15), [-.235, .035, 0], 1.05]], -.13, -.01, -.01), kolR = uzuv([[kap(.055, .15), [.235, .035, 0], -1.05]], .13, -.01, -.01);
    const bacL = uzuv([[kap(.064, .11), [-.13, -.3, 0], -.4]], -.085, -.2, -.01), bacR = uzuv([[kap(.064, .11), [.13, -.3, 0], .4]], .085, -.2, -.01);
    // yüz
    const yuz = new T.Group(); yuz.position.set(0, .12, 0); ust.add(yuz);
    const acik = mesh([-1, 1].flatMap(s => [[sph(.021), '#2a1a1c', [s * .058, .015, .163], [0, 0, 0], [1, 1.25, .5]], [sph(.007), '#ffffff', [s * .058 + .007, .025, .176]]]), false), kapali = mesh([-1, 1].map(s => [tor(.02, .0055, PI, 10), '#2a1a1c', [s * .058, .02, .168], [0, 0, PI]]), false);
    const burun = mesh([[sph(.014), '#e4687a', [0, -.018, .178], [0, 0, 0], [1.3, .9, .5]], [tor(.018, .0045, PI, 10), '#2a1a1c', [0, -.034, .172], [0, 0, PI]]], false); yuz.add(acik, kapali, burun); kapali.visible = false;
    const POZ = [['Yıldız', 0, 0, 0, 0, 0], ['Asker', .95, -.95, .42, -.42, 0], ['Eller yukarı', -1.1, 1.1, .1, -.1, 0], ['Dansçı', -1.1, -.9, .4, .55, .18], ['Uykucu', .6, 1, -.2, -.5, -.35]];
    return {
      g, ic, x, c, tex, parca, POZ, poz: 0,
      pozVer(i, sure = .35) { this.poz = i; const [, a, b, d, e, h] = POZ[i]; const o = { duration: sure, ease: 'back.out(2)' }; gsap.to(kolL.rotation, { z: a, ...o }); gsap.to(kolR.rotation, { z: b, ...o }); gsap.to(bacL.rotation, { z: d, ...o }); gsap.to(bacR.rotation, { z: e, ...o }); gsap.to(ust.rotation, { z: h, ...o }); },
      goz(a) { acik.visible = a; kapali.visible = !a; },
      temizle() { x.globalCompositeOperation = 'source-over'; x.fillStyle = '#fff'; x.fillRect(0, 0, BOY, BOY); tex.needsUpdate = true; },
      nefes(k) { govde.scale.set(1 + k * .06, 1 + k * .03, 1 + k * .2); ust.position.y = .06 + k * .012; },
    };
  })();
  return { T, V, col, oda, yan, yuzeyler, nine, pelus, terlik, kapi, lamba, model, mesh, sph, X, Z, H, BOY };
})();
