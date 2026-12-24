// JS ve Luau kuralları aynı mı? 270 maç (son 30'u bitmeyen mod), iki dilde, olay olay karşılaştırılır.
// LUAU: "program <klasör> <dosya>" biçiminde çalışan bir Luau çalıştırıcısı (yoksa test atlanır).
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { execFileSync } from 'node:child_process'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const yol = p => fileURLToPath(new URL(p, import.meta.url));
test('Luau sürümü JS ile aynı sonucu verir', { skip: !process.env.LUAU && 'LUAU verilmedi' }, () => {
  const c = vm.createContext({ Math }); for (const [f, n] of [['veri', 'VERI'], ['savas', 'Savas']]) vm.runInContext(readFileSync(yol(`../../${f}.js`), 'utf8') + `;globalThis.${n}=${n}`, c); const V = c.VERI, B = c.Savas, ids = V.KADRO.map(h => h.id), L = [];
  for (let no = 1; no <= 270; no++) { const takim = []; for (let i = 0; i <= no % 4; i++) takim.push({ id: ids[(no * 3 + i * 7) % ids.length], lv: 1 + no % 11, yil: 1 + no % 4 }); const S = B.kur({ takim, ...(no > 240 ? B.kule(no) : { bolum: (no - 1) % V.BOLUM.length }), tohum: no * 7919, oto: no % 3 === 0 }); let n = 0;
    while (S.faz !== 'bitti' && n < 24000) { n++; B.adim(S, 1 / 60); if (no % 3 && n % 40 === 0) for (const u of B.canli(S, 0)) if (B.hazir(S, u)) { B.guc(S, u.id); break; } }
    let t = 0, h = 7; for (const o of S.olay) { if (o.tip === 'vurus') t += o.d; for (const s of [o.tip, o.kim || '', o.kime || '', String(o.d ?? ''), o.k || '']) for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) % 1000000007; } L.push([no, n, S.olay.length, t, S.fuzyon.length, String(S.kazandi ?? 'nil'), h].join('\t')); }
  for (let lv = 1; lv <= 30; lv++) L.push(['lv', lv, V.AYAR.lvBedel(lv), V.AYAR.odul(lv, lv % 2 === 0, lv % 4).altin, V.AYAR.kule.odul(lv)].join('\t'));
  const C = execFileSync(process.env.LUAU, [yol('../ortak'), yol('./ana.luau')], { encoding: 'utf8' }).trim().split('\n'); assert.equal(C.length, L.length); L.forEach((s, i) => assert.equal(C[i], s));
});
