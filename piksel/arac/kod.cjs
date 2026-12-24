/* Arkadaşların yedek kodunu okur: nereye gelmişler, en çok nerede yenilmişler.
   Kod oyunda Settings > Copy my code ile alınır. Birden çok kod verilebilir, sonda toplamı yazılır.

   node piksel/arac/kod.cjs "FS1-..." "FS1-..." */
'use strict';
const vm = require('vm'), fs = require('fs'), path = require('path');
const kutu = vm.createContext({ Math, Date, btoa, atob, console });
for (const [dosya, ad] of [['veri', 'VERI'], ['kayit', 'Kayit']]) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', dosya + '.js'), 'utf8') + `;globalThis.${ad} = ${ad}`, kutu);
const { VERI: V, Kayit } = kutu, SON = V.BOLUM.length, topla = L => L.reduce((a, x) => a + x, 0), top = Array(SON).fill(0), ulasan = Array(SON).fill(0);
const zor = L => L.map((n, b) => [b, n]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([b, n]) => `${V.bolumAd(b)} (${n} kez)`).join(', ') || 'yok';
const kodlar = process.argv.slice(2); if (!kodlar.length) { console.log('Kullanım: node piksel/arac/kod.cjs "FS1-..." ["FS1-..." ...]'); process.exit(1); }
let okunan = 0;
kodlar.forEach((kod, i) => {
  const K = Kayit.coz(kod); console.log(`\n${i + 1}. oyuncu`); if (!K) { console.log('  Kod okunamadı: eksik kopyalanmış olabilir.'); return; } okunan++;
  K.yen.forEach((n, b) => { top[b] += n; }); for (let b = 0; b <= Math.min(K.bolum, SON - 1); b++) ulasan[b]++;
  const b = K.bolum, takim = K.takim.map(id => `${V.bul(id).ad} ${K.h[id].lv}/${K.h[id].yil}★`).join(', ');
  console.log(`  Geldiği yer: ${b >= SON ? 'hepsini bitirdi' : `${V.bolumAd(b)}, ${V.DUNYA[V.BOLUM[b].d].ad}`} | yıldız ${topla(K.yildiz)}/${b * 3} | kule rekoru ${K.kule}`);
  console.log(`  Yenilgi: ${topla(K.yen)} | en çok: ${zor(K.yen)}${K.kayip ? ` | şu an ${V.bolumAd(K.kayip.b)} üst üste ${K.kayip.n} yenilgi` : ''}`);
  console.log(`  Takım (seviye/yıldız): ${takim} | ${Object.keys(K.h).length} kahraman | füzyon ${K.fz.length}/15, Mega ${K.mg.length}/20, Perfect ${K.tam}`);
  console.log(`  Alınan günlük hediye: ${K.hed?.n || 0} | Auto ${K.oto ? 'açık' : 'kapalı'}, hız x${K.hiz} | duran altın ${K.altin}, elmas ${K.elmas}`);
});
if (okunan > 1) { console.log(`\nToplam (${okunan} oyuncu)\n  En çok yenilinen: ${zor(top)}\n  O bölüme gelen oyuncu başına: ${top.map((n, b) => [b, ulasan[b] ? n / ulasan[b] : 0]).filter(x => x[1] >= 1).map(([b, n]) => `${V.bolumAd(b)} ${n.toFixed(1)}`).join(', ') || 'hiçbirinde 1 yenilgiyi geçmiyor'}`); }
