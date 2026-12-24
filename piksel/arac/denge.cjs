/* Zorluk ölçer: deneme oyuncuları (botlar) oyunu baştan sona oynar, nerede kaç kez yenildikleri yazılır.
   Sayılarla oynadıktan sonra (veri.js: BOLUM'daki g, ZOR, AYAR.kule, BONUS) bununla bakılır.

   node piksel/arac/denge.cjs bolum [bot] [kaç kişi]   60 bölüm: ilk 30'u normal, gerisi Zor mod
   node piksel/arac/denge.cjs kule  [bot] [kaç maç]    Endless Tower: dört ayrı seviyede kaç dalga geçiliyor

   bot: acemi (hazır olana rastgele basar), orta (birleştirir, Perfect'i ara sıra tutturur), usta (biriktirir, zayıflığa göre seçer, bossu keser), oto (oyundaki Auto).
   Bot yazılmazsa dördü sırayla denenir. Botlar gerçek oyuncu değildir: sayı bir fikir verir, son sözü arkadaşlarla deneme söyler. */
'use strict';
const vm = require('vm'), fs = require('fs'), path = require('path');
const kutu = vm.createContext({ Math, console });
for (const [dosya, ad] of [['veri', 'VERI'], ['savas', 'Savas']]) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', dosya + '.js'), 'utf8') + `;globalThis.${ad} = ${ad}`, kutu);
const { VERI: V, Savas: S } = kutu, A = V.AYAR, { min, max, round } = Math, KARE = 1 / 30;
const ELLE = ['acemi', 'orta', 'usta'], SAPMA = { orta: .3, usta: .13 }; // Perfect anını ne kadar şaşırır

const zar = t => { let x = t & 0x7fffffff; return () => { x = (x * 1103515245 + 12345) & 0x7fffffff; return x / 0x7fffffff; }; };
const tank = id => V.bul(id).rol === 'Tank';

/* ---- bir maç ---- */
/* Bu element karşıdaki canın ne kadarına zayıf noktadan vurur */
const tutar = (s, u) => { const L = S.canli(s, 1), top = L.reduce((a, d) => a + d.hp, 0) || 1; return L.reduce((a, d) => a + (d.h.zaaf === u.el ? d.hp : 0), 0) / top; };
const enIyi = (L, puan) => L.map(u => [puan(u), u]).sort((a, b) => b[0] - a[0])[0][1];

function hamle(s, bot, m, r) {
  if (s.faz !== 'savas' || bot === 'oto') return;
  m.bek -= KARE; const D = S.canli(s, 0), hazir = D.filter(u => S.hazir(s, u)); if (!hazir.length) { m.plan = null; return; }
  const birlesir = s.sira.length ? [] : hazir.filter(u => S.aday(s, u)); if (s.sira.length || (s.film?.f && !birlesir.length)) { m.plan = null; return; }
  if (bot === 'acemi') { if (m.bek <= 0) { S.guc(s, hazir[r() * hazir.length | 0].id); m.bek = 1 + r() * 2.5; } return; }
  if (birlesir.length) { /* ikinci (ya da üçüncü) kart: tam ana yakın bir yerde basar */
    if (!birlesir.some(u => u.id === m.plan?.id)) { const yarali = D.some(x => x.hp < x.enk * .55), u = bot === 'usta' ? enIyi(birlesir, u => tutar(s, u) + (u.h.guc.iyi && yarali ? 1 : 0) + r() * .1) : birlesir[r() * birlesir.length | 0]; m.plan = { id: u.id, an: 1 + (r() + r() + r() + r() - 2) * 1.73 * SAPMA[bot] }; }
    if (S.halka(s, S.bul(s, m.plan.id)) >= m.plan.an) { S.guc(s, m.plan.id); m.plan = null; m.bek = .4; } return;
  }
  m.plan = null; const acik = (s.film && !s.film.f) || (s.bag && s.bag.el.length < 2) || (s.bag && bot === 'usta' && D.some(u => u.en >= 75 && S.aday(s, u))); if (acik || m.bek > 0) return;
  if (bot === 'orta') { S.guc(s, hazir[r() * hazir.length | 0].id); m.bek = .3 + r() * .8; return; }
  /* usta: boss güç topluyorsa keser; değilse yanında birleşecek biri olanı seçer, Mega için üç elementi biraz bekler */
  const kes = S.canli(s, 1).some(u => u.boss && u.hal === 'sarj') && hazir.find(u => u.h.guc.don || u.h.guc.sers); if (kes) { S.guc(s, kes.id); m.bek = .3; return; }
  const say = L => new Set(L.map(u => u.el)).size, bekle = s.mega && say(D) > 2 && say(hazir) < 3 && (m.uc += KARE) < 2.5, esli = bekle ? [] : hazir.filter(u => D.some(o => o !== u && o.el !== u.el && o.en >= 55));
  if (esli.length) m.uc = 0; else m.bos += KARE;
  if (esli.length || m.bos > (s.mega ? 3 : 2) || D.length < 2) { S.guc(s, enIyi(esli.length ? esli : hazir, u => -(u.h.guc.iyi ? 1 : 0) - (u.h.guc.kalkan ? .5 : 0) - tutar(s, u) * .5 + r() * .1).id); m.bek = .25; m.bos = 0; }
}
/* Kule bonusu: usta bu sıradaki en iyiyi alır, ötekiler rastgele */
const SIRA = ['diril', 'guc', 'fuzyon', 'enerji', 'mega', 'sans', 'can', 'hiz', 'tam', 'krit', 'zaaf', 'kalkan', 'sifa', 'iyi', 'emme', 'patla', 'ilk', 'buz'];
const bonusSec = (s, bot, r) => bot === 'usta' ? s.sec.indexOf([...s.sec].sort((a, b) => SIRA.indexOf(a) - SIRA.indexOf(b))[0]) : r() * s.sec.length | 0;

function mac(kurulus, bot, tohum, yardim = 1) {
  const s = S.kur({ ...kurulus, tohum, oto: bot === 'oto' }), r = zar(tohum * 7919 + 13), m = { bek: 0, plan: null, uc: 0, bos: 0 };
  if (yardim > 1) { s.yardim = yardim; for (const u of s.b) u.hp = u.enk = round(u.enk * yardim); }
  for (let i = 0; i < 9e4 && s.faz !== 'bitti'; i++) { if (s.sec) S.sec(s, bonusSec(s, bot, r)); S.adim(s, KARE); s.olay.length = 0; hamle(s, bot, m, r); }
  return s;
}

/* ---- bir oyuncunun bütün yolculuğu ---- */
function takimSec(H, bolum, bot) {
  const can = {}; let top = 0; for (const d of V.BOLUM[bolum].dalga.flat()) { const q = V.DUSMAN[d]; can[q.zaaf] = (can[q.zaaf] || 0) + q.hp; top += q.hp; }
  const puan = (id, x) => x.lv * 10 + x.yil * 16 + (id === 'mert' ? 10 : 0) + (tank(id) ? 10 : 0) + (V.bul(id).nadir === 'legend' ? 10 : 0) + (bot === 'usta' ? 25 * (can[V.bul(id).el] || 0) / top : 0);
  const L = Object.keys(H).sort((a, b) => puan(b, H[b]) - puan(a, H[a])), T = L.slice(0, 4), el = id => V.bul(id).el;
  if (new Set(T.map(el)).size === 1) { const y = L.find(id => el(id) !== el(T[0])); if (y) T[T.length - 1] = y; } return T;
}
function kisi(bot, no) {
  const K = { altin: A.basla.altin, elmas: A.basla.elmas, h: Object.fromEntries(A.basla.takim.map(i => [i, { lv: 1, yil: 1 }])), T: [...A.basla.takim] }, r = zar(no * 104729 + 7), bulunan = new Set(), yen = [], sn = [], lv = []; let tohum = no * 999;
  const agirlikli = L => { let p = r() * L.reduce((a, h) => a + V.NADIR[h.nadir].pay, 0); return (L.find(h => (p -= V.NADIR[h.nadir].pay) <= 0) || L[0]).id; }, ort = k => max(1, round(K.T.reduce((a, i) => a + K.h[i][k], 0) / K.T.length));
  const cagir = () => { while (K.elmas >= A.cekme) { K.elmas -= A.cekme; const yok = V.KADRO.filter(h => !K.h[h.id]), sahip = Object.keys(K.h); let id;
    if (yok.length && sahip.length < 4) { const L = sahip.length === 3 && !sahip.some(tank) ? yok.filter(h => tank(h.id)) : yok; id = L[r() * L.length | 0].id; } else { const eksik = K.T.filter(i => K.h[i].yil < A.enCok.yil).map(V.bul), z = r(); id = agirlikli(yok.length && z < A.yeniPay ? yok : eksik.length && z < A.yeniPay + A.takimPay ? eksik : V.KADRO); }
    if (!K.h[id]) { K.h[id] = { lv: ort('lv'), yil: ort('yil') }; if (K.T.length < 4) K.T.push(id); } else if (K.h[id].yil < A.enCok.yil) K.h[id].yil++; else K.altin += 200; } };
  const yukselt = () => { for (;;) { const h = K.T.map(i => K.h[i]).sort((a, b) => a.lv - b.lv)[0], b = A.lvBedel(h.lv); if (h.lv >= A.enCok.lv || K.altin < b) return; K.altin -= b; h.lv++; } };
  for (let b = 0; b < V.BOLUM.length; b++) for (let y = 0, sure = 0; ; y++) {
    cagir(); K.T = takimSec(K.h, b, bot); yukselt(); const s = mac({ takim: K.T.map(id => ({ id, ...K.h[id] })), bolum: b, mega: b >= A.mega.ac }, bot, ++tohum, 1 + min(A.yardim.en, y * A.yardim.adim)); sure += s.t;
    for (const f of s.fuzyon) if (!bulunan.has(f)) { bulunan.add(f); K.elmas += V.MEGA[f] ? A.mega.odul : A.fuzyonOdul; } K.altin += round(s.t / 60 * A.sandik.dk * (1 + b * .25));
    if (s.kazandi || y > 30) { const o = A.odul(b + 1, true, s.yildiz); K.altin += o.altin; K.elmas += o.elmas; yen.push(y); sn.push(sure); lv.push(K.T.reduce((a, i) => a + K.h[i].lv, 0) / K.T.length); break; } K.altin += round(A.odul(max(1, b), false, 0).altin * .6);
  }
  return { yen, sn, lv };
}

/* ---- rapor ---- */
const topla = L => L.reduce((a, x) => a + x, 0), ort = L => topla(L) / L.length;
function bolumRapor(bot, n) {
  const R = Array.from({ length: n }, (_, i) => kisi(bot, i + 1)); console.log(`\n${bot} (${n} kişi)`);
  for (const [ad, a] of [['Normal', 0], ['Zor   ', V.NORMAL]]) { const p = L => L.slice(a, a + V.NORMAL), y = R.map(q => topla(p(q.yen))).sort((x, z) => x - z);
    console.log(`  ${ad} yenilgi ortalama ${ort(y).toFixed(1)}, ortanca ${y[n >> 1]} | üst üste en çok ${max(...R.map(q => max(...p(q.yen))))} | savaş ${(ort(R.map(q => topla(p(q.sn)))) / 60).toFixed(0)} dk | seviye ${ort(R.map(q => p(q.lv)[0])).toFixed(0)} → ${ort(R.map(q => p(q.lv).at(-1))).toFixed(0)}`);
    console.log('         ' + p(V.BOLUM).map((_, i) => (i && i % 5 === 0 ? '| ' : '') + ort(R.map(q => p(q.yen)[i])).toFixed(1)).join(' ')); }
}
function kuleRapor(bot, n) {
  const TK = [['can', 'mert', 'bora', 'ela'], ['nil', 'roxy', 'kai', 'vera'], ['can', 'mert', 'efe', 'zoe'], ['luna', 'flint', 'bjorn', 'bolt']];
  console.log(`\n${bot} (her seviyede ${n} maç)`); for (const [lv, yil] of [[9, 1], [14, 2], [21, 3], [30, 6]]) { const R = Array.from({ length: n }, (_, i) => mac({ takim: TK[i % 4].map(id => ({ id, lv, yil })), ...S.kule(i + 1), mega: true }, bot, i + 1)), d = R.map(s => s.dalga); console.log(`  seviye ${lv}, ${yil} yıldız: ortalama ${ort(d).toFixed(1)} dalga (${min(...d)}-${max(...d)}), ${(ort(R.map(s => s.t)) / 60).toFixed(1)} dk`); }
}
const [is = 'bolum', bot, n] = process.argv.slice(2), botlar = bot ? [bot] : [...ELLE, 'oto'];
if (!['bolum', 'kule'].includes(is) || !botlar.every(b => b === 'oto' || ELLE.includes(b))) { console.log('Kullanım: node piksel/arac/denge.cjs bolum|kule [acemi|orta|usta|oto] [sayı]'); process.exit(1); }
for (const b of botlar) (is === 'kule' ? kuleRapor : bolumRapor)(b, +n || (is === 'kule' ? 24 : 12));
