// veri.js -> ortak/Veri.luau. Sayılar tek yerde (veri.js) değişir, sonra: node piksel/roblox/cevir.mjs
import { readFileSync, writeFileSync } from 'node:fs'; import vm from 'node:vm';
const c = vm.createContext({ Math }); vm.runInContext(readFileSync(new URL('../veri.js', import.meta.url), 'utf8') + ';globalThis.V=VERI', c); const V = c.V;
const L = (v, g = '') => { const i = g + '\t'; if (typeof v === 'string') return JSON.stringify(v); if (typeof v !== 'object') return String(v); const A = Array.isArray(v), k = Object.keys(v).filter(n => typeof v[n] !== 'function' && v[n] !== undefined), S = k.map(n => (A ? '' : /^[a-z_]\w*$/i.test(n) ? n + ' = ' : `[${JSON.stringify(n)}] = `) + L(v[n], i)), duz = `{ ${S.join(', ')} }`; return !S.length ? '{}' : duz.length < 110 && !duz.includes('\n') ? duz : `{\n${S.map(s => i + s + ',').join('\n')}\n${g}}`; };
writeFileSync(new URL('./ortak/Veri.luau', import.meta.url), `--!strict
-- BU DOSYA ELLE DEĞİŞTİRİLMEZ: veri.js'ten cevir.mjs ile üretilir.
local Veri = {}

${['ELEMENT', 'NADIR', 'KADRO', 'FUZYON', 'DUSMAN', 'DUNYA', 'BOLUM', 'AYAR'].map(k => `Veri.${k} = ${L(V[k])} :: any`).join('\n\n')}

function Veri.lvBedel(lv: number): number
	return math.floor(28 * lv ^ 1.32 + 0.5)
end

function Veri.odul(n: number, ilk: boolean, yil: number)
	return { altin = math.floor((55 + n * 28) * (if ilk then 1.6 else 1) + 0.5), elmas = (if ilk then 60 else 0) + (if yil == 3 then 5 else 0) }
end

function Veri.kuleOdul(n: number): number
	return 35 * n + 5 * n * n
end

local sozluk: { [string]: any } = {}
for _, h in Veri.KADRO do
	sozluk[h.id] = h
end

function Veri.bul(id: string): any
	return sozluk[id]
end

function Veri.ciftId(a: string, b: string): string
	return if a < b then a .. "+" .. b else b .. "+" .. a
end

function Veri.cift(a: string, b: string): any
	return Veri.FUZYON[Veri.ciftId(a, b)]
end

return Veri
`);
