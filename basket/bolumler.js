/* Mahalle Potası — "Mahalle turu" bölümleri.
   yer: atış noktaları [x, z, yükseklik]; hedef: gereken basket; top: verilen top. */
const Bolumler = (() => {
  'use strict';
  const { sin, cos } = Math;
  const sal = (g, f, faz = 0) => ({ p: t => sin(t * f + faz) * g, v: t => cos(t * f + faz) * g * f });
  const kayan = (g, f) => { const s = sal(g, f); return t => ({ x: s.p(t), z: 0, vx: s.v(t), vz: 0 }); };
  const carsaf = (x, y, z, g, f, faz, renk) => { const s = sal(g, f, faz); return { tip: 'kutu', ad: 'carsaf', renk, h: [.62, .55, .03], e: .08, s: .5, ses: 'bez', p: t => [x + s.p(t), y, z], hiz: t => [s.v(t), 0, 0] }; };
  return [
    { ad: 'İlk atış', not: 'Topu tut, yukarı çek ve bırak.', isik: 'gun', yer: [[0, 4.2]], hedef: 3, top: 7 },
    { ad: 'Üç noktadan', not: 'Her baskette yer değişir. Uzaktan daha çok çek.', isik: 'gun', yer: [[-2.6, 2.6], [2.8, 3.2], [0, 6]], hedef: 3, top: 7 },
    { ad: 'Panya', not: 'Yalnız panyaya çarpıp giren sayılır.', isik: 'gun', yer: [[2.7, 2.7], [-2.7, 2.7]], hedef: 3, top: 7, kosul: 'panya', hazir: [{ v: 7.86, th: 1, a: .12, pay: .24 }, { v: 7.86, th: 1, a: -.12, pay: .24 }] },
    { ad: 'Çamaşır günü', not: 'Çarşaflar kayıyor, aradan ya da üstten geçir.', isik: 'gun', yer: [[0, 5.4]], hedef: 3, top: 8, engel: [carsaf(-.5, 3.3, 2.7, 1.3, .9, 0, '#ff7a59'), carsaf(.7, 2.2, 3, 1.1, 1.2, 2, '#fff3d6')] },
    { ad: 'Kaçan pota', not: 'Pota kayıyor. Gideceği yere at.', isik: 'aksam', yer: [[0, 4.6]], hedef: 3, top: 8, pota: kayan(1.1, 1.05) },
    { ad: 'Minibüsün üstünden', not: 'Minibüs çekilmiyor. Yüksek at.', isik: 'aksam', yer: [[0, 6.4]], hedef: 3, top: 8, engel: [{ tip: 'kutu', ad: 'minibus', h: [2.1, 1.05, .9], e: .3, ses: 'teneke', p: () => [0, 1.05, 3.6] }] },
    { ad: 'Lodos', not: 'Rüzgâr sağa üflüyor. Sola nişan al.', isik: 'aksam', yer: [[0, 5], [-2, 5]], hedef: 3, top: 8, ruzgar: 1 },
    { ad: 'Lastiğin içinden', not: 'Önce lastikten geçir, sonra potaya.', isik: 'aksam', yer: [[0, 5.2]], hedef: 2, top: 8, kosul: 'lastik', engel: [{ tip: 'halka', ad: 'lastik', R: .5, tel: .13, ses: 'lastik', p: () => [0, 3.72, 2.5] }] },
    { ad: 'Balkondan', not: 'Üçüncü kattasın. Az çek.', isik: 'aksam', yer: [[0, 7.5, 6.2]], hedef: 3, top: 8 },
    { ad: 'Kayan pota, kayan çarşaf', not: 'İkisini de kolla.', isik: 'gece', yer: [[0, 5]], hedef: 3, top: 9, pota: kayan(.85, .9), engel: [carsaf(0, 3.5, 2.6, 1.6, 1.1, 1, '#5fd3c4')] },
    { ad: 'Yarı saha', not: 'Dokuz metreden, rüzgâra karşı.', isik: 'gece', yer: [[0, 9], [-3, 8.6]], hedef: 2, top: 8, ruzgar: -.6 },
    { ad: 'Çatıdan son basket', not: 'Bütün mahalle seni izliyor.', isik: 'gece', yer: [[1.5, 12, 10]], hedef: 2, top: 9, pota: kayan(.6, .7) },
  ];
})();
