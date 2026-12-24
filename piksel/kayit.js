/* Fusion Squad — kayıt: hangi alanlar var, ilk değerleri ne, bozuk değer nasıl temizlenir, yedek kodu nasıl yazılır ve okunur.
   Ekranı yoktur, Node'da denenir. Yeni bir alan eklenecekse yalnız ALAN listesine yazılır. */
const Kayit = (() => {
  'use strict';
  const V = typeof VERI !== 'undefined' ? VERI : require('./veri.js'), A = V.AYAR, SON = V.BOLUM.length, { min, max, floor } = Math;
  const sayi = (v, a, b, y) => typeof v === 'number' && !Number.isNaN(v) ? min(b, max(a, floor(v))) : y, evet = (v, y) => typeof v === 'boolean' ? v : y, dizi = v => Array.isArray(v) ? v : [];
  const gunMu = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s), GOREV = A.gunluk.gorev.flat(), yildizL = v => Array.from(dizi(v).slice(0, SON), n => sayi(n, 0, 3, 0)), FUZ = Object.keys(V.FUZYON), MEG = Object.keys(V.MEGA);
  const ilkH = () => Object.fromEntries(A.basla.takim.map(i => [i, { lv: 1, yil: 1 }]));
  /* alan: (eski değer, temizlenen kayıt) => temiz değer. Değer yoksa ilk değer döner. */
  const ALAN = {
    altin: v => sayi(v, 0, 1e9, A.basla.altin), elmas: v => sayi(v, 0, 1e9, A.basla.elmas),
    h: v => { const H = {}; for (const h of V.KADRO) { const k = v?.[h.id]; if (k && typeof k === 'object') H[h.id] = { lv: sayi(k.lv, 1, A.enCok.lv, 1), yil: sayi(k.yil, 1, A.enCok.yil, 1) }; } return Object.keys(H).length ? H : ilkH(); },
    takim: (v, K) => { const T = [...new Set(dizi(v))].filter(i => K.h[i]).slice(0, 4); return T.length ? T : Object.keys(K.h).slice(0, 4); },
    bolum: v => sayi(v, 0, SON, 0), yildiz: yildizL, fz: v => [...new Set(dizi(v))].filter(k => FUZ.includes(k)), mg: v => [...new Set(dizi(v))].filter(k => MEG.includes(k)),
    cek: v => sayi(v, 0, 1e9, 0), sandikT: v => { const s = Date.now(); return sayi(v, 0, s, s); }, surum: v => sayi(v, 1, 1e6, 1),
    ses: v => evet(v, true), muzik: v => evet(v, true), oto: v => evet(v, false), hiz: v => v === 2 ? 2 : 1, ders: v => sayi(v, 0, 9, 0), tam: v => sayi(v, 0, 1e9, 0),
    kule: v => sayi(v, 0, 1e6, 0), kayip: v => v && typeof v === 'object' && sayi(v.b, 0, SON - 1, -1) >= 0 ? { b: sayi(v.b, 0, SON - 1, 0), n: sayi(v.n, 1, 99, 1) } : null,
    gun: v => { const q = dizi(v?.q).filter(q => GOREV.some(g => g.k === q?.k)).map(q => ({ k: q.k, n: sayi(q.n, 0, 1e6, 0), al: q.al ? 1 : 0 })); return gunMu(v?.t) && q.length === A.gunluk.gorev.length ? { t: v.t, q, bonus: v.bonus ? 1 : 0 } : null; },
    hed: v => v && gunMu(v.t) ? { t: v.t, n: sayi(v.n, 0, 1e6, 0) } : null,
    /* yen: bölüm bölüm kaç kez yenildi. Arkadaşların nerede takıldığını buradan görürüz. */
    yen: v => Array.from(dizi(v).slice(0, SON), n => sayi(n, 0, 9999, 0)),
  };
  /* Kayıt değilse yeni oyun, kayıtsa bozuk değerleri düzeltilmiş hâli */
  const duzelt = k => { const var_ = k && typeof k === 'object' && !Array.isArray(k) && k.h, K = {}; for (const a in ALAN) K[a] = ALAN[a](var_ ? k[a] : undefined, K); if (!var_) K.surum = A.surum; return K; }, bos = () => duzelt(null);

  /* ---- yedek kodu: FS1-uzunluk-özet-veri. Özet, yarım kopyalanan ya da değişen kodu yakalar. Mesaj uygulamalarının bozmadığı harfler kullanılır. ---- */
  const EL = Object.keys(V.ELEMENT), ozet = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36).padStart(7, '0'); };
  const elS = L => L.map(k => k.split('+').map(e => EL.indexOf(e)).join('')).join(), elA = s => s ? s.split(',').map(s => [...s].map(n => EL[n]).join('+')) : [];
  /* ac: eski kodlarda olmayan alanlar boş gelir */
  const sik = K => ({ ...K, h: Object.entries(K.h).map(([i, h]) => `${i}.${h.lv}.${h.yil}`).join(), takim: K.takim.join(), yildiz: K.yildiz.join(''), fz: elS(K.fz), mg: elS(K.mg), yen: K.yen.join() });
  const ac = o => ({ ...o, h: Object.fromEntries(o.h.split(',').map(s => { const [i, lv, yil] = s.split('.'); return [i, { lv: +lv, yil: +yil }]; })), takim: o.takim.split(','), yildiz: [...o.yildiz].map(Number), fz: elA(o.fz), mg: elA(o.mg), yen: o.yen ? o.yen.split(',').map(Number) : [] });
  const kodla = K => { const p = btoa(JSON.stringify(sik(duzelt(K)))).replace(/=+$/, '').replace(/\+/g, '.').replace(/\//g, '!'); return `FS1-${p.length.toString(36)}-${ozet(p)}-${p}`; };
  const coz = kod => { const m = typeof kod === 'string' && kod.replace(/\s+/g, '').match(/FS1-([0-9a-z]{1,4})-([0-9a-z]{7})-([A-Za-z0-9.!]+)/); if (!m) return null; const n = parseInt(m[1], 36), p = m[3].slice(0, n); if (p.length !== n || ozet(p) !== m[2]) return null; try { return duzelt(ac(JSON.parse(atob(p.replace(/\./g, '+').replace(/!/g, '/'))))); } catch (e) { return null; } };
  return { bos, duzelt, kodla, coz };
})();
if (typeof module !== 'undefined') module.exports = Kayit;
