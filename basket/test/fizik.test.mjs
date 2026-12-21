// node --test basket/test  — fizik ve bölümlerin gerçekten oynanabilir olduğunu denetler
import test from 'node:test'; import assert from 'node:assert'; import { readFileSync } from 'node:fs';
const al = (d, ad) => new Function(readFileSync(new URL(d, import.meta.url), 'utf8') + ';return ' + ad)(), F = al('../fizik.js', 'Fizik'), B = al('../bolumler.js', 'Bolumler');
test('serbest atış: ideal hız deliksiz girer, zayıf atış girmez', () => {
  const p = [0, 1.45, 4.2], w = F.dunya(), c = F.coz(p, w); assert(c.pay > .08, 'pay ' + c.pay);
  assert(F.dene(p, c.v, c.th, 0, w).deliksiz); assert(!F.dene(p, c.v * .85, c.th, 0, w).sayi); assert(!F.dene(p, c.v, c.th, .15, w).sayi);
});
test('top çemberin ve panonun içinden geçmez', () => {
  const w = F.dunya(); for (let i = 0; i < 400; i++) { const b = F.atis([0, 1.45, 3 + i % 5], 6 + (i * .37) % 6, .7 + (i % 9) * .07, ((i % 11) - 5) * .02); for (let k = 0; k < 720; k++) { F.adim(b, w, k * F.DT); assert(Number.isFinite(b.x + b.y + b.z)); const ic = Math.abs(b.x) < .85 && Math.abs(b.y - 3.43) < .48 && Math.abs(b.z + .395) < .1; assert(!ic, 'pano içinde'); } }
});
for (const [i, b] of B.entries()) test(`bölüm ${i + 1} ${b.ad}: her noktadan çözülebilir`, () => {
  for (const [j, [x, z, h]] of b.yer.entries()) {
    const p = [x, (h || 0) + 1.45, z], dur = F.dunya({ engel: (b.engel || []).filter(e => !e.hiz), ruzgar: b.ruzgar || 0 }), t0 = performance.now(), c = b.hazir ? b.hazir[j] : F.coz(p, dur, b.kosul), ms = performance.now() - t0; assert(F.kabul(F.dene(p, c.v, c.th, c.a, dur), b.kosul)); assert(c.pay > .04, `(${x},${z}) pay ${c.pay}`);
    const w = F.dunya({ engel: b.engel || [], pota: b.pota, ruzgar: b.ruzgar || 0 }); let gir = 0, n = 0; for (let t = 0; t < 7; t += .5) for (let a = c.a - .3; a <= c.a + .3; a += .03) for (const k of [.98, 1, 1.02]) { n++; if (F.kabul(F.dene(p, c.v * k, c.th, a, w, t), b.kosul)) gir++; }
    console.log(`  ${b.ad} (${x},${z}) v=${c.v.toFixed(2)} açı=${(c.th * 57.3).toFixed(0)} sapma=${c.a.toFixed(2)} pay=${c.pay.toFixed(2)} ${ms.toFixed(0)}ms giren=${gir}/${n}`); assert(gir > 3);
  }
});
