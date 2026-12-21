/* Mahalle Potası — seyirciler. Modeller ve hareketler insanlar.js içinde (Microsoft Rocketbox, MIT).
   Oyun açıldıktan sonra yüklenir; gelene kadar saha boş görünür. */
const Insan = (() => {
  'use strict';
  const { T, V, kok } = Sahne, { atan2, hypot, max, min, exp, random, floor, PI } = Math;
  const rnd = (a, b) => a + random() * (b - a), sec = a => a[floor(random() * a.length)], kis = (v, a, b) => v < a ? a : v > b ? b : v;
  // yer: x, z ve dönüş. bos: arada yaptığı küçük hareketler. otur: bankta oturan.
  const KADRO = [
    { k: 'cocuk', x: 1.7, z: -1.8, ry: -.25, dur: 'dur_e', bos: ['bak', 'kas'], sev: ['sevin3', 'sevin1', 'sevin2'], uz: ['omuz', 'yok'] },
    { k: 'kiz', x: 2.6, z: -2, ry: -.35, dur: 'dur_k', bos: ['sac', 'bak'], sev: ['sevin4', 'sevin3', 'alkis_k'], uz: ['omuz_k', 'yok'] },
    { k: 'abi', x: 4.3, z: -1.5, ry: -.6, dur: 'dur_e', bos: ['bak', 'kas'], sev: ['alkis_e', 'sevin1', 'sevin2'], uz: ['yok', 'omuz'] },
    { k: 'teyze', x: -2.95, z: -1.95, ry: .35, dur: 'dur_k', bos: ['bak'], sev: ['alkis_k', 'sevin4'], uz: ['yok', 'omuz_k'] },
    { k: 'genc', x: -5.86, z: -1.86, ry: .7, dur: 'otur', bos: ['otur'], sev: ['otur_alkis', 'otur_sevin'], uz: ['otur_omuz'], otur: true },
    { k: 'bakkal', x: -9.2, z: -6.75, ry: .75, dur: 'dur_e', bos: ['kas', 'bak'], sev: ['alkis_e'], uz: ['yok'] },
  ];
  const kisiler = [], bakis = V(0, 1.6, 6); let veri = null;
  const coz = (s, C) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new C(u.buffer); };

  /* ───── Hareket klipleri ───── */
  const izler = {}, UST = /Clavicle|Arm|Forearm|Hand|Finger/;
  function izAl(ad) {   // dosyadaki kısa sayılardan Three.js izleri
    if (izler[ad]) return izler[ad]; const h = veri.hareket[ad], t = Float32Array.from({ length: h.n }, (_, i) => h.sure * i / (h.n - 1)), l = {};
    for (const [k, s] of Object.entries(h.iz)) if (k !== '_yer') { const q = Float32Array.from(coz(s, Int16Array), x => x / 32767); l[k] = new T.QuaternionKeyframeTrack(k + '.quaternion', q.length === 4 ? [0] : t, q); }
    return izler[ad] = { sure: h.sure, l, t, yer: coz(h.iz._yer, Float32Array) };
  }
  function klip(p, ad) {
    if (p.klip[ad]) return p.klip[ad]; let a, l;
    if (ad === 'otur_alkis' || ad === 'otur_sevin') { a = izAl('otur'); const u = izAl(ad === 'otur_alkis' ? 'alkis_e' : 'sevin1'); l = Object.keys(a.l).map(k => (UST.test(k) ? u : a).l[k]); a = { ...a, sure: u.sure }; } else { a = izAl(ad); l = Object.values(a.l); }
    const o = p.boy / a.yer[1] * (p.otur ? a.yer[1] / 89.5 : 1); return p.klip[ad] = p.mix.clipAction(new T.AnimationClip(ad, a.sure, [...l, new T.VectorKeyframeTrack('Kok.position', a.t, a.yer.map(v => v * o))]));
  }

  /* ───── Kişi kurma ───── */
  function kur(r) {
    const d = veri.kisi[r.k], n = d.n, P = coz(d.pos, Uint16Array), U = coz(d.uv, Uint16Array), pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), g = new T.BufferGeometry();
    for (let i = 0; i < n * 3; i++) pos[i] = P[i] / 65535 * d.boy[i % 3] + d.min[i % 3]; for (let i = 0; i < n * 2; i++) uv[i] = U[i] / 65535 * (d.uv1[i % 2] - d.uv0[i % 2]) + d.uv0[i % 2];
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(coz(d.nor, Int8Array), 3, true)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setAttribute('skinIndex', new T.BufferAttribute(coz(d.si, Uint8Array), 4)); g.setAttribute('skinWeight', new T.BufferAttribute(coz(d.sw, Uint8Array), 4, true)); g.setIndex(new T.BufferAttribute(coz(d.ucgen, Uint16Array), 1)); d.grup.forEach(([a, b], i) => g.addGroup(a, b, i));
    const mat = d.mat.map((ad, i) => { const im = new Image(), t = new T.Texture(im); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; im.onload = () => { t.needsUpdate = true; }; im.src = d.doku[i]; return new T.MeshStandardMaterial({ map: t, roughness: ad === 'head' ? .7 : .9, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: .06, ...(ad === 'opacity' ? { alphaTest: .4, side: T.DoubleSide } : {}) }); });
    const f = coz(d.trs, Float32Array), kem = d.kemik.map((ad, i) => { const b = new T.Bone(); b.name = ad; b.position.fromArray(f, i * 7); b.quaternion.fromArray(f, i * 7 + 3); return b; }); d.ust.forEach((u, i) => { if (u >= 0) kem[u].add(kem[i]); });
    const c = coz(d.ters, Float32Array), m = new T.SkinnedMesh(g, mat), k = new T.Group(); k.add(kem[d.ust.indexOf(-1)], m); m.bind(new T.Skeleton(d.ek.map(i => kem[i]), d.ek.map((_, i) => new T.Matrix4().fromArray(c, i * 16))), new T.Matrix4()); m.castShadow = m.receiveShadow = true; m.boundingSphere = new T.Sphere(V(0, 95, 0), 140);
    k.scale.setScalar(.01); k.position.set(r.x, 0, r.z); k.rotation.y = r.ry; kok.add(k);
    const B = ad => kem[d.kemik.indexOf(ad)], p = { ...r, g: k, m, mix: new T.AnimationMixer(k), klip: {}, boy: kem[d.ust.indexOf(-1)].position.y, zincir: ['Kok', 'Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'].map(B), yaw: 0, eg: 0, sira: [], kalan: 0, mod: 'bos' };
    kisiler.push(p); oyna(p, r.dur, rnd(3, 9), 0); p.simdi.time = rnd(0, 5);
  }
  function oyna(p, ad, sure, gecis = .35, bas = 0) { const a = klip(p, ad); if (a === p.simdi) { p.kalan = sure; return; } a.reset(); a.time = bas; a.setEffectiveTimeScale(rnd(.92, 1.08)); a.setEffectiveWeight(1); a.setLoop(T.LoopRepeat, Infinity); a.play(); if (p.simdi && gecis) a.crossFadeFrom(p.simdi, gecis, false); p.simdi = a; p.kalan = sure ?? a.getClip().duration - .4; }

  /* ───── Tepkiler ───── */
  function tepki(alan, guc, mod, oran) { for (const p of kisiler) { if (random() > oran || (p.mod === 'sevin' && p.kalan > 1.2)) continue; let ad = sec(p[alan]); if (p.simdi === p.klip[ad]) ad = p[alan].find(x => p.klip[x] !== p.simdi) || ad; p.sira = [{ t: rnd(.03, .38), ad, mod, guc }]; } }
  const sevin = (guc = 1) => tepki('sev', guc, 'sevin', 1), uzul = () => tepki('uz', 1, 'uzul', .7);

  /* ───── Her kare ───── */
  const q1 = new T.Quaternion(), q2 = new T.Quaternion(), eu = new T.Euler(0, 0, 0, 'YXZ'), h = V();
  function bak(p, dt) {   // boyun ve baş topa döner; ana hareketin üstüne eklenir
    p.zincir[5].getWorldPosition(h); const dx = bakis.x - h.x, dy = bakis.y - h.y, dz = bakis.z - h.z; let y = atan2(dx, dz) - p.ry; y = atan2(Math.sin(y), Math.cos(y)); const arka = Math.abs(y) > 2.1, k = 1 - exp(-dt * 7), ag = p.mod === 'sevin' ? .55 : 1;
    p.yaw += ((arka ? 0 : kis(y, -1.15, 1.15) * ag) - p.yaw) * k; p.eg += ((arka ? 0 : kis(atan2(dy, hypot(dx, dz)), -.5, .8) * ag) - p.eg) * k;
    q2.identity(); for (let i = 0; i < 5; i++) q2.multiply(p.zincir[i].quaternion); for (const i of [5, 6]) { const b = p.zincir[i], o = i === 5 ? .42 : .58; eu.set(-p.eg * o, p.yaw * o, 0); q1.setFromEuler(eu); const ters = q2.clone().invert(); b.quaternion.premultiply(ters.multiply(q1).multiply(q2)); q2.multiply(b.quaternion); }
  }
  function guncelle(dt, hedef) {
    if (hedef) bakis.copy(hedef); for (const p of kisiler) {
      const s = p.sira[0]; if (s && (s.t -= dt) <= 0) { p.sira = []; p.mod = s.mod; const d = klip(p, s.ad).getClip().duration; oyna(p, s.ad, s.mod === 'sevin' ? min(d - .6, s.guc > 1.6 ? 5.5 : rnd(2.4, 3.4)) : d - .4, .28, s.mod === 'sevin' ? .25 : 0); }
      else if ((p.kalan -= dt) <= 0) { const bos = p.mod !== 'bos' || p.simdi !== p.klip[p.dur]; p.mod = 'bos'; bos ? oyna(p, p.dur, rnd(4, 11), .5) : oyna(p, sec(p.bos), p.otur ? 9 : undefined, .5); }
      p.mix.update(dt); bak(p, dt);
    }
  }
  function carp(b, r) { for (const p of kisiler) { if (p.otur) continue; const dx = b.x - p.x, dz = b.z - p.z, d = hypot(dx, dz), u = .24 + r; if (d > u || d < 1e-4 || b.y > p.boy * .0205) continue; const nx = dx / d, nz = dz / d, v = b.vx * nx + b.vz * nz; b.x = p.x + nx * u; b.z = p.z + nz * u; if (v < 0) { b.vx -= 1.45 * v * nx; b.vz -= 1.45 * v * nz; } } }   // top seyircinin içinden geçmesin

  const s = document.createElement('script'); s.src = 'insanlar.js'; s.onload = () => { veri = INSANLAR; KADRO.forEach((r, i) => setTimeout(() => { try { kur(r); } catch (e) { console.error('seyirci', r.k, e); } }, 60 * i)); }; document.body.appendChild(s);
  return { sevin, uzul, guncelle, carp, kisiler };
})();
