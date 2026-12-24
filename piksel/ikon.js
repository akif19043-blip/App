/* Fusion Squad — piksel simgeler ve portreler (data URI olarak bir kez üretilir). */
const Ikon = (() => {
  'use strict';
  const T = Cizim, b = {};
  const C = {
    ates: c => { c.poli([2, 9], [3, 5], [5, 6.4], [6.4, .6], [9.4, 4], [10.4, 3], [12, 8], [11, 12], [8, 13.6], [5, 13.4], [2.6, 12]); c.bas('#ff6a24', { g: 2 }); c.poli([5, 11], [6, 8], [7.4, 9], [8.2, 6.6], [10, 10], [8.6, 12.6], [6, 12.6]); c.bas('#ffd257', { g: 1, ic: false }); },
    buz: c => { for (const a of [0, 60, 120]) { c.eksen(7, 7, a); c.poli([-6.4, -.8], [6.4, -.8], [6.4, .9], [-6.4, .9]).poli([3, -3], [4.4, -3], [4.6, 0], [3.2, 0]).poli([-4.4, 0], [-3, 0], [-3, 3], [-4.4, 3]); } c.duz(); c.bas('#9fe0ff', { g: 1 }); c.elips(7, 7, 2, 2); c.bas('#ffffff', { g: 1 }); },
    simsek: c => { c.poli([8.6, 0], [2.4, 8], [6.4, 8], [4.6, 14], [12, 5.6], [7.8, 5.6], [10.6, 0]); c.bas('#ffd23e', { g: 1 }); },
    toprak: c => { c.poli([1, 12.6], [2.4, 6.4], [6, 2], [9, 3], [12.6, 8], [13, 12.6]); c.bas('#c98a4a', { g: 3 }); c.poli([5, 7], [7, 5], [9, 8], [7, 9.6]); c.bas('#ffd79a', { g: 1, ic: false }); },
    ruzgar: c => { c.kol(1, 4.6, 9, 4.6, 1).kol(9, 4.6, 10.6, 3, 1).kol(10.6, 3, 9, 1.6, .9).kol(1, 8, 12, 8, 1).kol(12, 8, 12.6, 10, 1).kol(12.6, 10, 10.6, 11, .9).kol(3, 11.4, 7, 11.4, 1); c.bas('#3fd394', { g: 1 }); },
    golge: c => { c.elips(7, 7, 6.4, 6.4); c.sil(10, 5, 5.4, 5.4); c.bas('#b45af0', { g: 2 }); c.nokta(10, 6, '#f0d0ff', 2, 2).nokta(8, 10, '#f0d0ff', 1, 1); },
    elmas: c => { c.poli([4, 2], [10, 2], [13, 6], [7, 13], [1, 6]); c.bas('#5cd8ff', { g: 2 }); c.poli([5, 3.4], [7, 3.4], [6, 6], [3.6, 6]); c.bas('#e8fbff', { ic: false, g: 1 }); },
    altin: c => { c.elips(7, 7, 6, 6); c.bas('#ffc93c', { g: 2 }); c.elips(7, 7, 3.6, 3.6); c.bas('#ffdf7a', { g: 1 }); c.nokta(6, 5, '#b8741a', 2, 4); },
    yildiz: c => { c.poli([7, .6], [9, 5], [13.6, 5.4], [10.2, 8.6], [11.4, 13.4], [7, 10.8], [2.6, 13.4], [3.8, 8.6], [.4, 5.4], [5, 5]); c.bas('#ffc93c', { g: 2 }); }, yildiz0: c => { c.poli([7, .6], [9, 5], [13.6, 5.4], [10.2, 8.6], [11.4, 13.4], [7, 10.8], [2.6, 13.4], [3.8, 8.6], [.4, 5.4], [5, 5]); c.bas('#4a4378', { g: 2, a: 0 }); },
    kilic: c => { c.poli([12, 0], [14, 2], [5.6, 10.4], [3.6, 8.4]); c.bas('#e8f0ff', { g: 1 }); c.poli([2, 7], [3.4, 5.6], [8.4, 10.6], [7, 12]); c.bas('#ffc93c', { g: 1 }); c.kol(1.4, 12.6, 3.8, 10.2, 1.2); c.bas('#a0603c', { g: 1 }); },
    grup: c => { c.elips(4, 4.4, 2.6, 2.6).poli([0, 13], [1, 8.6], [7, 8.6], [8, 13]); c.bas('#58b8f5', { g: 2 }); c.elips(9.6, 5, 3, 3).poli([5, 14], [6, 9.4], [13, 9.4], [14, 14]); c.bas('#ff7a5a', { g: 2 }); },
    kapi: c => { c.elips(7, 7, 6.4, 6.8); c.bas('#b45af0', { g: 2 }); c.elips(7, 7, 4.4, 4.8); c.bas('#f0d0ff', { g: 2 }); c.elips(7.4, 7, 2, 2.4); c.bas('#7a3ad0', { g: 1 }); },
    kitap: c => { c.poli([1, 2], [6.6, 3], [6.6, 13], [1, 12]).poli([7.4, 3], [13, 2], [13, 12], [7.4, 13]); c.bas('#fff4de', { g: 2 }); c.poli([2.6, 5], [5, 5.4], [5, 7.4], [2.6, 7]).poli([9, 5.4], [11.4, 5], [11.4, 7], [9, 7.4]); c.bas('#ff5b47', { ic: false, g: 1 }); },
    sandik: c => { c.poli([1, 6], [2, 2.6], [12, 2.6], [13, 6]); c.bas('#c9803c', { g: 1 }); c.poli([1, 6.6], [13, 6.6], [13, 13], [1, 13]); c.bas('#a0603c', { g: 2 }); c.poli([5.4, 5], [8.6, 5], [8.6, 9], [5.4, 9]); c.bas('#ffc93c', { g: 1 }); },
    kilit: c => { c.kol(4, 7, 4, 4, 1).kol(4, 4, 7, 1.8, 1).kol(7, 1.8, 10, 4, 1).kol(10, 4, 10, 7, 1); c.bas('#9a94c8', { g: 1 }); c.poli([2, 6.4], [12, 6.4], [12, 13], [2, 13]); c.bas('#c9c4e8', { g: 2 }); c.nokta(6, 8, '#2a2458', 2, 3); },
    geri: c => { c.poli([1, 7], [7, 1], [7, 4.6], [13, 4.6], [13, 9.4], [7, 9.4], [7, 13]); c.bas('#fff4de', { g: 2 }); }, dur: c => { c.poli([2, 1], [5.6, 1], [5.6, 13], [2, 13]).poli([8.4, 1], [12, 1], [12, 13], [8.4, 13]); c.bas('#fff4de', { g: 1 }); },
    ses: c => { c.poli([1, 5], [4, 5], [7.4, 1.4], [7.4, 12.6], [4, 9], [1, 9]); c.bas('#fff4de', { g: 1 }); c.kol(10, 4.4, 11, 7, .8).kol(11, 7, 10, 9.6, .8); c.bas('#58b8f5', { g: 1 }); }, muzik: c => { c.poli([5, 2], [12.6, .6], [12.6, 3.4], [5, 4.8]).poli([5, 2], [6.6, 2], [6.6, 11], [5, 11]).poli([11, 1], [12.6, 1], [12.6, 9.4], [11, 9.4]).elips(4.4, 11, 2.6, 2).elips(10.4, 9.6, 2.6, 2); c.bas('#ffc93c', { g: 1 }); },
    hediye: c => { c.poli([1.6, 6.6], [12.4, 6.6], [12.4, 13.4], [1.6, 13.4]); c.bas('#ff5b47', { g: 2 }); c.poli([.6, 4], [13.4, 4], [13.4, 7.4], [.6, 7.4]); c.bas('#ff8a6a', { g: 1 }); c.elips(4.4, 2.2, 2.4, 1.8).elips(9.6, 2.2, 2.4, 1.8).poli([5.6, 4], [8.4, 4], [8.4, 13.4], [5.6, 13.4]); c.bas('#ffc93c', { g: 1 }); },
    ayar: c => { for (const a of [0, 45, 90, 135]) { c.eksen(7, 7, a); c.poli([-6.6, -1.6], [6.6, -1.6], [6.6, 1.6], [-6.6, 1.6]); } c.duz(); c.elips(7, 7, 4.8, 4.8); c.sil(7, 7, 2, 2); c.bas('#c9c4e8', { g: 2 }); },
    tik: c => { c.poli([1, 7], [3.4, 4.8], [6, 7.6], [11.4, 1.6], [13.6, 3.8], [6, 12]); c.bas('#3fd394', { g: 1 }); }, ok: c => { c.poli([4, 1], [12, 7], [4, 13]); c.bas('#fff4de', { g: 2 }); },
  };
  /* Savaşta can çubuğunun yanında duran 9x9 element işaretleri. 1 ana, 2 açık, 3 koyu renk */
  const UFAK = {
    ates: '....1.......11.......111.....1121.1..11221.1..1122211..1222221..1223221...11111..', buz: '....2.....2..2..2...2.2.2.....222...222212222...222.....2.2.2...2..2..2.....2....', simsek: '....222.....222.....222.....2222222.....222.....222.....222......22.......2......',
    toprak: '.............1.......121.....11221....112211..1113211..1113321.111133211111111111', ruzgar: '...111.....1...1........1..1111111...........11111111.........1.....1..1......11.', golge: '...111.....11.......11.......11.......11.......111....1..111111....1111..........',
  };
  const ufak = el => { const k = 'u' + el; if (!b[k]) { const c = document.createElement('canvas'), e = VERI.ELEMENT[el], R = { 1: e.renk, 2: e.acik, 3: e.koyu }; c.width = c.height = 11; const q = c.getContext('2d'); for (const d of [1, 0]) for (let i = 0; i < 81; i++) { const h = UFAK[el][i]; if (h === '.') continue; q.fillStyle = d ? '#1a1228' : R[h]; const X = 1 + i % 9, Y = 1 + (i / 9 | 0); if (d) q.fillRect(X - 1, Y - 1, 3, 3); else q.fillRect(X, Y, 1, 1); } b[k] = c; } return b[k]; };
  const url = (ad) => { if (!b[ad]) { const c = T.Tuval(16, 16, 1, 1); C[ad](c); c.cizgi(); b[ad] = c.resim().toDataURL(); } return b[ad]; };
  const img = (ad, w = 24, alt = '') => `<img class="ik" src="${url(ad)}" width="${w}" height="${w}" alt="${alt}">`;
  /* Kesilmiş portre: kafa ve omuz */
  const kirp = (t, x, y, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(t, -Math.round(x), -Math.round(y)); return c; };
  const portre = id => { const k = 'p' + id; if (!b[k]) { const G = GORUNUS[id], S = G.boy > 1.05 ? 1.7 : 2, t = T.kare(G, 'dur', 0, S), kx = id === 'nil' ? 9 : 3, ky = id === 'nil' ? -40 : G.boy > 1.05 ? -54 : -48; b[k] = kirp(t, t.ox + kx * S - 26, t.oy + ky * S - 26, 52, 52).toDataURL(); } return b[k]; };
  const boy = (G, S = 2, an = 'dur', i = 0) => { const k = `b${G.id}${S}${an}${i}`; if (!b[k]) { const t = T.kare(G, an, i, S), d = t.getContext('2d').getImageData(0, 0, t.width, t.height).data; let x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0; for (let j = 0; j < t.height; j++) for (let q = 0; q < t.width; q++) if (d[(j * t.width + q) * 4 + 3]) { x0 = Math.min(x0, q); x1 = Math.max(x1, q); y0 = Math.min(y0, j); y1 = Math.max(y1, j); } b[k] = kirp(t, x0, y0, x1 - x0 + 1, y1 - y0 + 1); } return b[k]; };
  return { url, img, ufak, portre, boy };
})();
