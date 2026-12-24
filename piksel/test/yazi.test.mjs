import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import vm from 'node:vm';
const oku = f => readFileSync(new URL(`../${f}.js`, import.meta.url), 'utf8');
/* efekt.js harfleri kendi çizer; listede olmayan harf ekranda boş kalır ("ANGRY!" yerine "A    !") */
test('savaşta çıkan yazıların bütün harfleri çizilebilir', () => {
  const HARF = vm.runInNewContext('(' + oku('efekt').match(/const HARF = (\{[^}]*\})/)[1] + ')'), kod = oku('oyun') + oku('mega');
  for (const h of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+!') assert.match(HARF[h] || '', /^[01]{35}$/, h);
  const L = [...kod.matchAll(/E\.yazi\([^;']*'([A-Z0-9!+ ]+)'/g)].map(m => m[1]); assert.ok(L.includes('ANGRY!') && L.includes('MISS'), L.join());
  for (const y of L) for (const h of y.replaceAll(' ', '')) assert.ok(HARF[h], `${y}: ${h}`);
});
