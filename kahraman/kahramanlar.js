/* Pota Kahramanları — kahramanlar ve özel güçleri.
   s: özellikler (1-10). guc: iki özel güç. aura: çubuk dolunca açılan güç.
   kullan(M, p, K) gücü uygular, uygun değilse false döner. ai(M, p, K, c) bilgisayarın ne zaman kullanacağını söyler. */
const KAHRAMAN = (() => {
  'use strict';
  const { sin, cos, atan2, hypot, PI, max, min } = Math;
  const yakin = (M, p, K, r) => K.rakip(M, p).filter(q => K.ayik(q) && K.uz(p, q) < r).sort((a, b) => K.uz(a, p) - K.uz(b, p));
  const yonVar = p => hypot(p.g.x, p.g.z) > .3 ? atan2(p.g.x, p.g.z) : p.yon;
  const isin = (M, p, K, a, d) => { const x = p.x, z = p.z; p.x = K.kis(p.x + sin(a) * d, -K.SAHA.x + .4, K.SAHA.x - .4); p.z = K.kis(p.z + cos(a) * d, -K.SAHA.z + .4, K.SAHA.z - .4); p.yon = a; return { x, z }; };
  const L = [
    { id: 'efe', ad: 'Şimşek Efe', rol: 'Oyun kurucu', renk: '#ffc21a', koyu: '#7a4a00', element: 'simsek', fiyat: 0, boy: .96, s: { hiz: 10, sut: 9, smac: 7, top: 10, def: 8, guc: 5 }, soz: 'Göz açıp kapayana kadar yanından geçer.',
      guc: [
        { ad: 'Şimşek Adım', kisa: 'Adım', cd: 6, acik: 'Dört metre ileri ışınlanır. Topu taşıyanın içinden geçerse topu kapabilir.', kullan(M, p, K) { const a = yonVar(p), e = isin(M, p, K, a, 4.2), s = K.sahip(M); p.vx = sin(a) * 6; p.vz = cos(a) * 6; p.koruma = max(p.koruma, .3); K.ev(M, 'isin', { p, x: e.x, z: e.z }); if (s && s.takim !== p.takim && s.koruma <= 0) { const t = K.kis(((s.x - e.x) * sin(a) + (s.z - e.z) * cos(a)), 0, 4.4), d = hypot(e.x + sin(a) * t - s.x, e.z + cos(a) * t - s.z); if (d < 1 && M.r() < .55) K.kap(M, p, s, 'simsek'); } },
          ai: (M, p, K, c) => c.top ? c.dn < 2.2 && c.d > 3.4 : c.topTakim === false && c.s && K.uz(p, c.s) < 3.8 && K.uz(p, c.s) > 1.5 && M.r() < .3 },
        { ad: 'Bilek Kıran', kisa: 'Bilek', cd: 11, acik: 'Yakındaki savunmacıların dengesini bozar, yere otururlar.', kullan(M, p, K) { const v = yakin(M, p, K, K.tut(M, p) ? 3.2 : 4.5).slice(0, K.tut(M, p) ? 3 : 1); if (!v.length) return false; p.hal = 'guc'; p.ht = .22; for (const q of v) { K.ev(M, 'yildirim', { p, q }); K.dusur(M, q, 1.35, 'bilek'); } },
          ai: (M, p, K, c) => c.top ? c.dn < 1.8 : c.s && c.topTakim === false && K.uz(p, c.s) < 3.5 && c.d < 7 },
      ], aura: { ad: 'Fırtına', sure: 8, hiz: 1.35, pencere: 1.8, acik: 'Çok hızlanır, çalımı hiç bitmez, şut çubuğundaki yeşil bölge büyür.' } },
    { id: 'can', ad: 'Alev Can', rol: 'Smaççı', renk: '#ff4a1c', koyu: '#6d1200', element: 'ates', fiyat: 0, boy: 1.03, s: { hiz: 9, sut: 6, smac: 10, top: 8, def: 7, guc: 8 }, soz: 'Potayı yakmadan maç bitirmez.',
      guc: [
        { ad: 'Alev Smacı', kisa: 'Smaç', cd: 10, acik: 'Sekiz metreden havalanıp yanarak smaç basar. Topu yoksa alevli omuz atar.', kullan(M, p, K) { if (K.tut(M, p)) { const d = K.uz(p, K.pota(p.takim)); if (d > 8.5) return false; K.smacBas(M, p, .55 + d * .05, 'ates'); return; } const a = yonVar(p); const e = { x: p.x, z: p.z }; isin(M, p, K, a, 3.6); K.ev(M, 'isin', { p, x: e.x, z: e.z }); for (const q of K.rakip(M, p)) { const t = K.kis((q.x - e.x) * sin(a) + (q.z - e.z) * cos(a), 0, 3.8); if (hypot(e.x + sin(a) * t - q.x, e.z + cos(a) * t - q.z) < 1) K.dusur(M, q, 1, 'ates'); } p.vx = sin(a) * 4; p.vz = cos(a) * 4; },
          ai: (M, p, K, c) => c.top ? c.d < 8.2 && c.d > 2.4 : c.s && c.topTakim === false && K.uz(p, c.s) < 3.4 && M.r() < .4 },
        { ad: 'Kor Yol', kisa: 'Kor', cd: 10, acik: 'Üç saniye hızlanır, ayağının bastığı yer yanar ve peşindekileri yavaşlatır.', kullan(M, p, K) { p.hizT = 3; p.korT = 3; }, ai: (M, p, K, c) => c.top ? c.d > 6 : false },
      ], aura: { ad: 'Cehennem', sure: 9, hiz: 1.2, smac: 2.4, acik: 'Her basketi bir sayı fazla sayılır, uzaktan smaç basar.' } },
    { id: 'ela', ad: 'Buz Ela', rol: 'Şutör', renk: '#35c3f3', koyu: '#0b3f66', element: 'buz', fiyat: 0, boy: .97, s: { hiz: 6, sut: 10, smac: 3, top: 7, def: 5, guc: 4 }, soz: 'Eli titremez, içi buz gibidir.',
      guc: [
        { ad: 'Buz Zemin', kisa: 'Buz', cd: 11, acik: 'Çevresindeki rakipleri dondurur, yerde kaygan buz bırakır.', kullan(M, p, K) { p.hal = 'guc'; p.ht = .3; K.ev(M, 'buz', { p, r: 3.2 }); for (const q of yakin(M, p, K, 3.2)) K.dondur(M, q, 1.35); M.alan.push({ tip: 'buz', x: p.x, z: p.z, r: 2.8, t: 3.5, takim: p.takim }); }, ai: (M, p, K, c) => c.top ? c.dn < 1.9 : c.s && c.topTakim === false && K.uz(p, c.s) < 2.8 },
        { ad: 'Kristal Atış', kisa: 'Kristal', cd: 10, acik: 'Geri sıçrar. Üç saniye boyunca şutu bloklanamaz ve yeşil bölge ikiye katlanır.', kullan(M, p, K) { if (!K.tut(M, p)) return false; const a = K.yonu(p, K.pota(p.takim)), e = isin(M, p, K, a + PI, 2.1); p.yon = a; p.vx = p.vz = 0; p.keskinT = 3; K.ev(M, 'isin', { p, x: e.x, z: e.z }); }, ai: (M, p, K, c) => c.top && c.d < 8 && c.d > 3.5 },
      ], aura: { ad: 'Kutup Işığı', sure: 8, pencere: 3, acik: 'Sahanın her yerinden atabilir, yeşil bölge üç katına çıkar.' } },
    { id: 'bora', ad: 'Dev Bora', rol: 'Pivot', renk: '#c98a3c', koyu: '#4a2c10', element: 'toprak', fiyat: 350, boy: 1.16, s: { hiz: 4, sut: 3, smac: 8, top: 4, def: 8, guc: 10 }, soz: 'Potanın altı onun evi.',
      guc: [
        { ad: 'Deprem', kisa: 'Deprem', cd: 12, acik: 'Yere vurur, çevresindeki rakipler yıkılır ve topu düşürür.', kullan(M, p, K) { p.hal = 'guc'; p.ht = .4; K.ev(M, 'deprem', { p, r: 3.5 }); for (const q of yakin(M, p, K, 3.5)) if (q.y < .6) K.dusur(M, q, 1.2, 'deprem'); }, ai: (M, p, K, c) => c.top ? c.dn < 1.9 : c.s && c.topTakim === false && K.uz(p, c.s) < 3 },
        { ad: 'Kaya Duvar', kisa: 'Duvar', cd: 12, acik: 'Önüne duvar diker. Rakip geçemez, şutu ve pası duvara çarpar.', kullan(M, p, K) { const a = p.yon, x = p.x + sin(a) * 1.7, z = p.z + cos(a) * 1.7; M.alan.push({ tip: 'duvar', x, z, yon: a, en: 1.8, t: 3.6, takim: p.takim, sahip: p.id }); K.ev(M, 'duvar', { p, x, z, yon: a }); }, ai: (M, p, K, c) => c.topTakim === false && c.s && K.uz(p, c.s) < 3.2 && K.uz(p, c.s) > 1.6 },
      ], aura: { ad: 'Titan', sure: 9, hiz: 1.12, smac: 2.2, acik: 'Dev gibi büyür, onu kimse deviremez, smacı durdurulamaz.' } },
    { id: 'mert', ad: 'Rüzgâr Mert', rol: 'Pasör', renk: '#2fbf71', koyu: '#0c4a2b', element: 'ruzgar', fiyat: 600, boy: 1, s: { hiz: 7, sut: 6, smac: 5, top: 8, def: 5, guc: 5 }, soz: 'Topu rüzgârla konuşturur.',
      guc: [
        { ad: 'Hortum', kisa: 'Hortum', cd: 14, acik: 'İleri bir hortum yollar. Çarptığını havaya savurur, topu sana getirir.', kullan(M, p, K) { const a = yonVar(p); p.hal = 'guc'; p.ht = .25; p.yon = a; M.alan.push({ tip: 'hortum', x: p.x + sin(a), z: p.z + cos(a), vx: sin(a) * 7.5, vz: cos(a) * 7.5, r: 1, t: 1.3, takim: p.takim, sahip: p.id, vur: {} }); }, ai(M, p, K, c) { const q = c.top ? yakin(M, p, K, 3)[0] : c.topTakim === false && c.s && K.uz(p, c.s) < 6 ? c.s : null; if (!q) return false; p.g.x = q.x - p.x; p.g.z = q.z - p.z; return true; } },
        { ad: 'Süzülüş', kisa: 'Süzül', cd: 10, acik: 'Havaya yükselip asılı kalır. Oradan attığı şut bloklanamaz, savunmada şutları keser.', kullan(M, p, K) { p.ucT = 1.5; K.ev(M, 'suzul', { p }); }, ai: (M, p, K, c) => c.top ? c.d < 7 && c.dn < 2.2 : c.s && c.s.hal === 'sut' && K.uz(p, c.s) < 2.3 },
      ], aura: { ad: 'Kasırga Gözü', sure: 8, pencere: 1.15, acik: 'Bütün takım hızlanır, paslar kesilemez, herkesin yeşil bölgesi büyür.' } },
    { id: 'nil', ad: 'Gölge Nil', rol: 'Top hırsızı', renk: '#b03bd6', koyu: '#33083f', element: 'golge', fiyat: 900, boy: .98, s: { hiz: 9, sut: 6, smac: 6, top: 8, def: 10, guc: 4 }, soz: 'Topun gittiğini son sen anlarsın.',
      guc: [
        { ad: 'Gölge Kapma', kisa: 'Kapma', cd: 12, acik: 'Top rakipteyse yanında belirip topu kapar. Top sendeyse savunmacının arkasına geçer.', kullan(M, p, K) { const s = K.sahip(M), e = { x: p.x, z: p.z }; if (s && s.takim !== p.takim) { if (K.uz(p, s) > 8 || s.hal === 'smac') return false; p.x = K.kis(s.x - sin(s.yon) * .9, -6.3, 6.3); p.z = K.kis(s.z - cos(s.yon) * .9, -10.6, 10.6); p.yon = K.yonu(p, s); K.ev(M, 'isin', { p, x: e.x, z: e.z }); if (s.koruma <= 0 && M.r() < .68) K.kap(M, p, s, 'golge'); return; } if (!K.tut(M, p)) return false; const a = K.yonu(p, K.pota(p.takim)), d = K.uz(p, K.pota(p.takim)); isin(M, p, K, a, min(4.2, max(.5, d - 1.6))); p.vx = sin(a) * 5; p.vz = cos(a) * 5; K.ev(M, 'isin', { p, x: e.x, z: e.z }); }, ai: (M, p, K, c) => c.top ? c.dn < 2 && c.d > 3.5 : c.s && c.topTakim === false && K.uz(p, c.s) < 6 && M.r() < .35 },
        { ad: 'Kayboluş', kisa: 'Kaybol', cd: 12, acik: 'Görünmez olur, arkasında bir kopya bırakır. Savunma kopyaya aldanır.', kullan(M, p, K) { p.gorT = 2.6; p.hizT = max(p.hizT, 1.2); p.iz = { x: p.x, z: p.z, vx: p.vx || sin(p.yon) * 3, vz: p.vz || cos(p.yon) * 3 }; K.ev(M, 'kaybol', { p }); }, ai: (M, p, K, c) => c.top && c.dn < 2.4 },
      ], aura: { ad: 'Gece Yarısı', sure: 8, hiz: 1.1, acik: 'Rakiplerin hepsi yavaşlar, dokunduğun topu alırsın.' } },
  ];
  return Object.assign(L, { bul: id => L.find(h => h.id === id) });
})();
