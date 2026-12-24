/* Fusion Squad — günlük hediye ve görevlerin kuralları. Ekranı oyun.js çizer, sayılar veri.js içindeki AYAR.gunluk.
   K: kayıt. K.hed = { t: son hediyenin günü, n: alınan hediye sayısı }, K.gun = { t: gün, q: [{ k, n, al }], bonus } */
const Gunluk = (() => {
  'use strict';
  const V = typeof VERI !== 'undefined' ? VERI : require('./veri.js'), A = V.AYAR, G = A.gunluk;
  const iki = n => String(n).padStart(2, '0');
  /* Gün, oyuncunun kendi saatine göredir: '2026-12-24' */
  const gun = (d = new Date()) => `${d.getFullYear()}-${iki(d.getMonth() + 1)}-${iki(d.getDate())}`;
  const kalan = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1) - d;
  const sira = t => { const [y, a, g] = t.split('-').map(Number); return Math.round(Date.UTC(y, a - 1, g) / 864e5); };
  /* altin: oyuncunun geldiği bölümün ödülünün katı, böylece hediye hep işe yarar */
  const miktar = (K, h) => ({ ...(h.altin ? { altin: Math.round(h.altin * A.odul(Math.max(1, K.bolum), false, 0).altin / 10) * 10 } : {}), ...(h.elmas ? { elmas: h.elmas } : {}) });
  const ver = (K, h) => { const o = miktar(K, h); K.altin += o.altin || 0; K.elmas += o.elmas || 0; return o; };

  /* ---- hediye: yedi günlük döngü, gün atlayan kaldığı yerden devam eder ---- */
  const hediyeVar = (K, t = gun()) => K.hed?.t !== t;
  const hediyeNo = K => (K.hed?.n || 0) % G.hediye.length;
  const hediyeAl = (K, t = gun()) => { if (!hediyeVar(K, t)) return null; const o = ver(K, G.hediye[hediyeNo(K)]); K.hed = { t, n: (K.hed?.n || 0) + 1 }; return o; };

  /* ---- görevler ---- */
  const tanim = k => G.gorev.flat().find(g => g.k === k), bitti = q => q.n >= (tanim(q.k)?.n ?? Infinity);
  const uygun = (K, g) => K.bolum >= (g.ac || 0) && (g.k !== 'seviye' || Object.values(K.h).some(h => h.lv < A.enCok.lv));
  /* Her gruptan sıradaki görev: gün gün döner, üst üste aynısı gelmez */
  const sec = (K, t) => G.gorev.map((L, j) => { const U = L.filter(g => uygun(K, g)); return { k: U[(sira(t) + j) % U.length].k, n: 0, al: 0 }; });
  /* Yeni gün başladıysa görevleri değiştirir. Dün bitip alınmamış ödüller kendiliğinden verilir. */
  const yenile = (K, t = gun()) => { if (K.gun?.t === t) return null; let elmas = 0; if (K.gun) { const e = K.elmas; K.gun.q.forEach((_, i) => gorevAl(K, i)); bonusAl(K); elmas = K.elmas - e; } K.gun = { t, q: sec(K, t), bonus: 0 }; return { elmas }; };
  /* İlerlemeyi sayar; görev bu adımda bittiyse tanımını döndürür */
  const ilerle = (K, k, n = 1) => { const q = K.gun?.q.find(q => q.k === k); if (!q || bitti(q)) return null; const g = tanim(k); q.n = Math.min(g.n, q.n + n); return q.n >= g.n ? g : null; };
  const gorevAl = (K, i) => { const q = K.gun?.q[i]; if (!q || q.al || !bitti(q)) return null; q.al = 1; return ver(K, G.odul); };
  const bonusVar = K => !!K.gun && !K.gun.bonus && K.gun.q.every(bitti);
  const bonusAl = K => { if (!bonusVar(K)) return null; K.gun.bonus = 1; return ver(K, G.bonus); };
  /* Ana ekrandaki ünlem: alınacak bir şey var mı? */
  const bekleyen = (K, t = gun()) => hediyeVar(K, t) || (K.gun?.t === t && (K.gun.q.some(q => !q.al && bitti(q)) || bonusVar(K)));
  return { gun, kalan, miktar, hediyeVar, hediyeNo, hediyeAl, tanim, bitti, yenile, ilerle, gorevAl, bonusVar, bonusAl, bekleyen };
})();
if (typeof module !== 'undefined') module.exports = Gunluk;
