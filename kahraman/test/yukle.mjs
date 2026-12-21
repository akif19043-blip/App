import fs from 'node:fs';
const d = new URL('..', import.meta.url).pathname;
export const { Mac, KAHRAMAN, Ai } = new Function(['mac.js', 'kahramanlar.js', 'ai.js'].map(f => fs.readFileSync(d + f, 'utf8')).join('\n') + ';return { Mac, KAHRAMAN, Ai }')();
export const zar = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export function oyna(kadro, tohum, ek = {}) { const M = Mac.kur({ kadro, rng: zar(tohum), bekle: .1, ...ek }), say = {}; let n = 0; while (M.faz !== 'bitti' && n++ < 60 * 400) { Mac.tick(M); for (const e of M.olay) say[e.ad] = (say[e.ad] || 0) + 1; if (ek.her) ek.her(M); M.olay.length = 0; } return { M, say, n }; }
