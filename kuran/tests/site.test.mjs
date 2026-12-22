// End-to-end checks in a real browser:  node kuran/tests/site.test.mjs [screenshot-dir]
// ONLY / SKIP (patterns) run a part of the checks, so two halves can run side by side.
// Recitation is answered by a short silent WAV, so the test needs no internet.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const shots = process.argv[2];
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', woff2: 'font/woff2', webmanifest: 'application/manifest+json' };
const server = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404).end(); return; }
  r.writeHead(200, { 'content-type': TYPES[f.split('.').pop()] ?? 'text/plain' }).end(fs.readFileSync(f));
}).listen(0);
await new Promise((ok) => server.once('listening', ok));
const URL0 = `http://localhost:${server.address().port}/`;

const wav = Buffer.alloc(44 + 3200);
wav.write('RIFF', 0); wav.writeUInt32LE(36 + 3200, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(8000, 28); wav.writeUInt16LE(1, 32); wav.writeUInt16LE(8, 34); wav.write('data', 36); wav.writeUInt32LE(3200, 40); wav.fill(128, 44);

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const errors = [];
let asked = [];
async function open(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, ...opts });
  await ctx.route('https://everyayah.com/**', (r) => { asked.push(r.request().url().split('/').pop()); return r.fulfill({ contentType: 'audio/wav', body: wav }); });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return p;
}
const go = async (p, h, sel) => { await p.goto(URL0 + '#' + h); await p.waitForSelector(sel); await p.evaluate(() => document.fonts.ready); };
const shot = (p, n, o) => shots && p.screenshot({ path: path.join(shots, n + '.png'), ...o });
const fits = async (p, what) => assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0, true, 'sideways scroll: ' + what);
let done = 0;
const test = async (n, f) => {
  if ((process.env.ONLY && !n.match(process.env.ONLY)) || (process.env.SKIP && n.match(process.env.SKIP))) return; await f(); done += 1; console.log('ok   ' + n); };

// ---- data ----
const load = (n) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', n + '.json'), 'utf8'));
const meta = load('meta');
await test('data: 114 surahs, 6236 complete verses, pages and juzs in order', () => {
  let total = 0;
  meta.surahs.forEach((s, i) => { const r = load(i + 1); assert.equal(r.length, s[3]); total += r.length; assert(r.every((v) => v.length === 6 && v.every((t) => t.trim()))); });
  assert.equal(total, 6236);
  for (const l of [meta.pages, meta.juzs]) for (let i = 1; i < l.length; i += 1) assert(l[i][0] > l[i - 1][0] || (l[i][0] === l[i - 1][0] && l[i][1] > l[i - 1][1]));
});

await test('data: the reading follows the vowels and joined letters', () => {
  const ok = (s, a) => load(s)[a - 1][1];
  assert.equal(ok(112, 4), 'Ve lem yekül lehû küfüven ehad');
  assert.equal(ok(1, 5), 'İyyâke na’büdü ve iyyâke nestaîn');
  assert.equal(ok(36, 58), 'Selâmün kavlem mir rabbir rahîm');      // tanwin and n into m and r
  assert.match(ok(2, 27), /mim ba’di/);                             // n before b
  assert.match(ok(2, 256), /kat tebeyyene/);                        // d into t
  assert.match(ok(48, 29), /^Muhammedür resûlüllâh/);
  assert.equal(ok(68, 1), 'Nûn vel kalemi ve mâ yesturûn');         // read apart in Hafs
  meta.surahs.forEach((s, i) => load(i + 1).forEach((v) => assert.doesNotMatch(v[1], /,\S|\s{2}|[a-zçğışöüâîû][A-ZÇĞİÖŞÜ]/)));
});

await test('data: a commentary for every verse', () => {
  meta.surahs.forEach((s, i) => { const t = load(`tefsir/${i + 1}`); assert.equal(t.text.length, s[3]); assert(t.version && t.text.every((x) => x.trim())); });
});

await test('data: Cevşen has 100 babs and the closing prayer', () => {
  const { babs, refrain } = load('cevsen');
  assert.equal(babs.length, 101); assert.equal(refrain.length, 3);
  assert.deepEqual(babs.map((b) => b.length).map((n, i) => (n === 10 ? 0 : [i + 1, n])).filter(Boolean), [[1, 11], [9, 11], [24, 11], [73, 9], [86, 9], [101, 8]]);
  assert([...babs.flat(), ...refrain].every((r) => r.length === 3 && r.every((t) => t.trim() === t && t)));
  const ok = (b, i) => babs[b - 1][i - 1][1];
  assert.equal(ok(50, 10), 'Ve lem yekül lehû küfüven ehad');
  assert.equal(ok(4, 2), "Yâ Mel lehü'l-mülkü ve'l-celâl");
  assert.equal(ok(94, 1), 'Yâ Hayra zâkiriv ve mezkûr');
  assert.equal(ok(73, 1), 'Yâ Men hüve ehadüm bilâ dıdd');
  assert.equal(ok(1, 10), 'Yâ Mükîm');
  const tr = (b, i) => babs[b - 1][i - 1][2];
  assert.equal(tr(41, 6), 'Ey bütün mahlûkatı yoktan var eden Fâtır,');
  assert.equal(tr(39, 1), "Ey Kendisinden korkulanların en hayırlısı,");
  for (const [, , t] of babs.slice(0, 100).flat()) {
    assert.match(t, /^(Ey |Allah'ım! ).*[,:]$/); assert.doesNotMatch(t, / ,|  |kendisi|mükafat|nimet|\p{Ll}\p{Lu}/u, t);
  }
  for (const [, t] of babs.flat()) assert.doesNotMatch(t, /n [lrmyvb]|nb/, t);      // every n melts into these
  assert.deepEqual(load('ses'), {}, 'the repository streams its audio');
});

await test('data: special days have a prayer, a source and dates in order', () => {
  const { dates, days, duas } = load('gunler');
  for (const [a, b, id] of dates) { assert(days[id], id); assert(!Number.isNaN(Date.parse(a)) && (!b || b > a), a); }
  assert.deepEqual(dates.map((x) => x[0]), dates.map((x) => x[0]).sort());
  for (const d of Object.values(days)) for (const k of d.dua) assert(duas[k]?.length === 4 || load(k.split(':')[0])[k.split(':')[1] - 1], k);
});

// ---- desktop ----
const p = await open();
await test('home lists every surah, filters, and shows juzs', async () => {
  await go(p, 'ana', '#list li');
  assert.equal(await p.locator('#list li').count(), 114);
  await shot(p, 'home');
  await p.fill('#filter', 'yasin');
  assert.equal(await p.locator('#list li').count(), 1);
  await p.click('#tab-j');
  assert.equal(await p.locator('#list li').count(), 30);
  await fits(p, 'home');
});
await test('surah: basmala, verse count, neighbours', async () => {
  await go(p, 'sure-2', '#v-2-286');
  assert.equal(await p.locator('.verse').count(), 286);
  assert.equal(await p.locator('.basmala').count(), 1);
  await shot(p, 'surah');
  for (const s of [1, 9]) { await go(p, 'sure-' + s, `#v-${s}-1`); assert.equal(await p.locator('.basmala').count(), 0); }
});
await test('deep link scrolls to the verse and is remembered', async () => {
  await go(p, 'sure-2-255', '#v-2-255.target');
  const top = await p.locator('#v-2-255').evaluate((e) => e.getBoundingClientRect().top);
  assert(top >= 60 && top < 200, 'top ' + top);
  await shot(p, 'verse');
  await go(p, 'ana', '#list li');
  assert.match(await p.textContent('.go .solid'), /Bakara 255/);
});
await test('transliteration is on from the start and the show buttons work', async () => {
  await go(p, 'sure-112', '#v-112-4');
  assert.equal(await p.textContent('#v-112-1 .ok'), 'Kul hüvallâhü ehad');
  await p.click('[data-show=ok]');
  await p.waitForFunction(() => !document.querySelector('.verse .ok'));
  await p.click('[data-show=meal]');
  await p.waitForFunction(() => !document.querySelector('.verse .meal'));
  await p.reload(); await p.waitForSelector('#v-112-4');
  assert.equal(await p.locator('.verse .ok, .verse .meal').count(), 0);
  await p.click('[data-show=meal]'); await p.waitForSelector('.verse .meal');
  await p.click('[data-show=ok]'); await p.waitForSelector('.verse .ok');
});
await test('settings add a second translation', async () => {
  await p.click('#open-settings');
  await p.check('#s-m1');
  await shot(p, 'settings');
  await p.click('#settings .primary');
  await p.waitForFunction(() => document.querySelectorAll('#v-112-1 .meal').length === 2);
  await shot(p, 'two-meals');
  await p.click('#open-settings'); await p.uncheck('#s-m1'); await p.click('#settings .primary');
  await p.waitForFunction(() => document.querySelectorAll('#v-112-1 .meal').length === 1);
});
await test('tefsir opens under the verse, names its source and links to Diyanet', async () => {
  await go(p, 'sure-2-255', '#v-2-255.target');
  const v = p.locator('#v-2-255 .tef');
  assert.equal(await v.locator('.src').count(), 0);
  await v.locator('summary').click(); await v.locator('.src').waitFor();
  assert.equal(await v.locator('.meal').textContent(), load('tefsir/2').text[254]);
  assert.match(await v.locator('.src').textContent(), /QuranEnc\.com, sürüm \d/);
  assert.equal(await v.locator('.out').getAttribute('href'), 'https://kuran.diyanet.gov.tr/tefsir/Bakara-suresi/262/255-ayet-tefsiri');
  await shot(p, 'tefsir');
  await go(p, 'sure-112-1', '#v-112-1'); // 6222 is the number in Diyanet's own address for this verse
  await p.click('#v-112-1 .tef summary'); await p.waitForSelector('#v-112-1 .src');
  assert.equal(decodeURIComponent(await p.getAttribute('#v-112-1 .out', 'href')), 'https://kuran.diyanet.gov.tr/tefsir/İhlâs-suresi/6222/1-ayet-tefsiri');
});
await test('Arabic: familiar spelling first, Medina spelling as a setting', async () => {
  const same = (t) => t.normalize('NFC'), ar = async (k) => same(await p.textContent(`#v-${k} .ar`));
  await go(p, 'sure-2-7', '#v-2-7.target');
  assert.match(await ar('2-7'), /غِشَاوَةٌ/); assert.match(await ar('2-1'), /\u06e4/);
  assert.equal(await p.locator('#v-2-7 .wq').count(), 2);
  assert.match(await p.evaluate(() => getComputedStyle(document.querySelector('.verse .ar')).fontFamily), /Scheherazade/);
  assert(await p.evaluate(() => document.fonts.check('500 34px "Scheherazade New"')));
  await go(p, 'sure-95', '#v-95-1'); // the basmala is on its own line, not in the verse too
  assert((await ar('95-1')).startsWith(same('وَالتِّينِ')));
  assert.equal(await p.textContent('.basmala'), load(1)[0][5]);
  await p.click('#open-settings'); await shot(p, 'settings-ar'); await p.selectOption('#s-yazi', 'medine'); await p.click('#settings .primary');
  await p.waitForFunction(() => document.querySelector('.basmala').textContent.includes('ٱ'));
  await go(p, 'sure-2-7', '#v-2-7.target'); assert.match(await ar('2-7'), /غِشَـٰوَةࣱ/);
  await p.click('#open-settings'); await p.selectOption('#s-yazi', 'kolay'); await p.click('#settings .primary');
  await p.waitForFunction(() => !document.querySelector('.basmala').textContent.includes('ٱ'));
  await go(p, 'sayfa-3', '.w[data-k="2:7"]'); // an open mushaf page follows the setting too
  await p.click('#open-settings'); await p.selectOption('#s-yazi', 'medine'); await p.click('#settings .primary');
  await p.waitForFunction(() => /\u08f1/.test(document.querySelector('.w[data-k="2:7"]').textContent));
  await p.click('#open-settings'); await p.selectOption('#s-yazi', 'kolay'); await p.click('#settings .primary');
  await p.waitForFunction(() => /\u064c/.test(document.querySelector('.w[data-k="2:7"]').textContent));
});
await test('bookmarks are kept and listed', async () => {
  await go(p, 'sure-112', '#v-112-1');
  await p.click('#v-112-1 [data-do=mark]');
  await go(p, 'kayitlar', '.verse');
  await p.reload(); await p.waitForSelector('#v-112-1 [aria-pressed=true]');
});
await test('search: reference, name, word with and without Turkish letters, Arabic', async () => {
  await go(p, 'ara', '#q');
  const ask = async (q) => { await p.fill('#q', q); await p.press('#q', 'Enter'); };
  await ask('2:255'); await p.waitForSelector('.refs a[href="#sure-2-255"]');
  await ask('bakara 255'); await p.waitForSelector('.refs a[href="#sure-2-255"]');
  await ask('yasin'); await p.waitForSelector('.refs a[href="#sure-36"]');
  await ask('sabır'); await p.waitForSelector('#hits mark');
  const a = await p.textContent('.results h2');
  await shot(p, 'search');
  await ask('sabir'); await p.waitForSelector('#hits mark');
  assert.equal(await p.textContent('.results h2'), a);
  await ask('العالمين'); await p.waitForSelector('#hits a[href="#sure-1-2"]');
  await ask('<img src=x>'); await p.waitForFunction(() => /Sonuç yok/.test(document.querySelector('.results h2')?.textContent));
});
await test('mushaf page: right verses, translation card, arrow keys', async () => {
  await go(p, 'sayfa-604', '.w[data-k="114:6"]');
  assert.equal(await p.locator('.leaf h2').count(), 3);
  await go(p, 'sayfa-3', '.w[data-k="2:6"]');
  assert.equal(await p.locator('.w').count(), 11);
  await p.click('.w[data-k="2:7"]', { position: { x: 20, y: 20 } });
  await p.waitForSelector('#peek .meal');
  await p.click('#peek .tef summary'); await p.waitForSelector('#peek .src');
  await shot(p, 'page');
  await p.keyboard.press('ArrowLeft');
  await p.waitForSelector('.w[data-k="2:17"]');
});
await test('mushaf page: surah and juz buttons open a chooser', async () => {
  await go(p, 'sayfa-1', '[data-pick=s]');
  await p.click('[data-pick=s]');
  assert.equal(await p.locator('#pick-list li').count(), 114);
  await p.fill('#pick-find', 'yasin');
  assert.equal(await p.locator('#pick-list li').count(), 1);
  await p.click('#pick-list a');
  await p.waitForSelector('.w[data-k="36:1"]');
  assert.equal(await p.locator('#picker[open]').count(), 0);
  await p.click('[data-pick=j]');
  assert.equal(await p.locator('#pick-list li').count(), 30);
  assert.match(await p.textContent('#pick-list [aria-current] b'), /22\. cüz/);
  await p.click('#pick-list li:nth-child(30) a');
  await p.waitForSelector('.w[data-k="78:1"]');
});
await test('recitation: basmala first, then moves on and stops at the end', async () => {
  asked = [];
  await go(p, 'sure-112', '#play-all');
  await p.click('#play-all');
  await p.waitForSelector('#v-112-4.on-air', { timeout: 15000 });
  await shot(p, 'playing');
  await p.waitForFunction(() => document.querySelector('#p-toggle').getAttribute('aria-label') === 'Çal');
  assert.equal(asked[0], '001001.mp3');
  assert(['112001.mp3', '112002.mp3', '112003.mp3', '112004.mp3'].every((f) => asked.includes(f)), asked.join());
  assert.match(await p.textContent('#p-where'), /İhlâs 4/);
  await p.click('#p-close');
  assert.equal(await p.isHidden('#player'), true);
});
await test('recitation bundled with the page: no outside sound, clear word when a surah is missing', async () => {
  asked = [];
  const q = await open();
  const cut = (n) => Object.fromEntries([...Array(n)].map((_, i) => [i + 1, [i * wav.length, (i + 1) * wav.length]]));
  await q.context().route('**/data/ses.json', (x) => x.fulfill({ json: { reciter: 'Husary_128kbps', surahs: { 1: cut(1), 112: cut(4) } } }));
  await q.context().route('**/ses/*.mp3', (x) => x.fulfill({ contentType: 'audio/mpeg', body: Buffer.concat(Array(4).fill(wav)) }));
  await go(q, 'sure-112', '#play-all'); await q.click('#play-all');
  await q.waitForSelector('#v-112-1.on-air');
  await q.waitForSelector('#v-112-4.on-air', { timeout: 15000 });
  await q.waitForFunction(() => document.querySelector('#p-toggle').getAttribute('aria-label') === 'Çal');
  assert.match(await q.textContent('#p-where'), /İhlâs 4.*Husarî/s);
  await q.click('#p-toggle');
  await q.waitForFunction(() => document.querySelector('#p-toggle').getAttribute('aria-label') === 'Duraklat');
  await go(q, 'sure-4', '#play-all'); await q.click('#play-all');
  assert.match(await q.textContent('#toast'), /önizlemede yok/);
  assert.deepEqual(asked.filter((f) => f !== '001001.mp3'), []);
  assert.equal(asked.length, 0);
  await q.context().close();
});
await test('Cevşen: all babs, refrains, jump, show buttons, remembered place', async () => {
  await go(p, 'ana', '#list li'); await p.click('nav [data-nav=cevsen]');
  await p.waitForSelector('#b-101');
  assert.equal(await p.locator('.bab').count(), 101);
  assert.equal(await p.locator('.refrain').count(), 100);
  for (const [n, w] of [[30, 'hallisnâ'], [31, 'ecirnâ'], [61, 'neccinâ'], [91, 'hallisnâ']]) assert.match(await p.textContent(`#b-${n} .refrain`), new RegExp(w));
  await shot(p, 'cevsen');
  await p.selectOption('#jump', '57');
  await p.waitForFunction(() => { const t = document.querySelector('#b-57').getBoundingClientRect().top; return t > 0 && t < 200; });
  await shot(p, 'cevsen-57');
  await p.click('[data-show=ar]');
  assert.equal(await p.locator('.bab .ar').count(), 0);
  await p.waitForTimeout(400);
  assert.equal(await p.inputValue('#jump'), '57');
  assert(await p.evaluate(() => { const y = document.querySelector('#b-57').getBoundingClientRect().top; return y > 0 && y < 200; }), 'the place moved');
  await p.click('[data-show=ar]');
  await go(p, 'ana', '#list li'); await go(p, 'cevsen', '#b-1');
  assert.match(await p.textContent('.acts .solid'), /57\. bab/);
  await go(p, 'cevsen-101', '#b-101');
  assert.equal(await p.inputValue('#jump'), '101');
});
await test('home shortcuts all lead somewhere, prayer surahs in one page', async () => {
  await go(p, 'ana', '.cuts li');
  const links = await p.locator('.cuts a').evaluateAll((x) => x.map((e) => e.getAttribute('href').slice(1)));
  assert.equal(links.length, 13);
  for (const h of links) { await go(p, h, h.startsWith('sayfa') ? '.leaf' : '.head'); assert.equal(await p.locator('.loading, .cuts').count(), 0, h); }
  await go(p, 'namaz', '#v-114-6');
  assert.equal(await p.locator('.short').count(), 11);
  assert.equal(await p.locator('.basmala').count(), 10);
  await shot(p, 'namaz');
});
await test('special days: the prayer of the day on the home page', async () => {
  const at = async (time, view = 'ana') => {
    const q = await open({ timezoneId: 'Europe/Istanbul' });
    await q.clock.setFixedTime(new Date(`${time}:00+03:00`));
    await go(q, view, view === 'ana' ? '#list li' : '.gun');
    return q;
  };
  const cases = [
    ['2026-12-22T12:00', null, /Miraç Kandili, 4 Ocak 2027 Pazartesi \(13 gün sonra\)/],
    ['2026-12-25T12:00', 'Bugün: Cuma', /salli alâ Muhammed/],
    ['2027-01-04T20:00', 'Bu gece: Miraç Kandili', /yükellifüllâhü/],
    ['2027-01-05T03:00', 'Bu gece: Miraç Kandili', /yükellifüllâhü/],
    ['2027-01-05T09:00', null, /Berat Kandili/],
    ['2027-02-10T18:00', 'Bugün: Ramazan', /Zehebez zameü/],
    ['2027-03-05T21:00', 'Bu gece: Kadir Gecesi', /afüvvün[^]*Bugün ayrıca: Ramazan, Cuma/],
    ['2027-03-09T08:00', 'Bugün: Ramazan Bayramı', /mükîmas salâti/],
    ['2027-05-19T08:00', 'Bugün: Kurban Bayramı', /lillâhil hamd/],
    ['2029-06-05T08:00', null, /^((?!Yaklaşan)[^])*$/],
  ];
  await Promise.all(cases.map(async ([time, title, text]) => {
    const q = await at(time);
    assert.equal(await q.locator('.today').count(), title ? 1 : 0, time);
    if (title) assert.equal(await q.textContent('.today h2'), title);
    assert.match(await q.textContent('#main'), text, time);
    if (title && /Kadir/.test(title)) await shot(q, 'gun-kadir');
    if (/12-22/.test(time)) await shot(q, 'gun-yok');
    await q.context().close();
  }));
  const q = await at('2026-12-25T12:00', 'gunler');
  assert.equal(await q.locator('.gun').count(), 13);
  assert.equal(await q.locator('.gun h2').first().textContent(), 'Cuma');
  await shot(q, 'gunler');
  await go(q, 'gunler-kadir', '#g-kadir'); await fits(q, 'gunler');
  await q.waitForFunction(() => Math.abs(document.querySelector('#g-kadir').getBoundingClientRect().top - 84) < 4);
  await q.context().close();
});
await test('hatim: page button, daily target, juz button, undo, reset asks twice', async () => {
  await go(p, 'sayfa-1', '#read');
  await p.click('#read'); await p.waitForSelector('.w[data-k="2:1"]');
  await p.click('#read'); await p.waitForSelector('.w[data-k="2:6"]');
  assert.match(await p.textContent('.done a'), /2 \/ 604/);
  await go(p, 'hatim', '#h-days');
  assert.match(await p.textContent('.acts .solid'), /Devam et: 3\. sayfa/);
  await p.selectOption('#h-days', '30');
  // 602 pages left and 2 read today: 604 / 30 rounds up to 21
  assert.match(await p.textContent('.plan'), /Bugün 21 sayfa; 2 sayfası okundu/);
  await p.click('[data-juz="1"]');
  assert.match(await p.textContent('.juzs li:first-child small'), /Tamam/);
  assert.match(await p.textContent('.head p'), /21 sayfası okundu/);
  await shot(p, 'hatim');
  await p.reload(); await p.waitForSelector('[data-juz="1"][aria-pressed=true]');
  await go(p, 'sayfa-5', '#read[aria-pressed=true]'); await p.click('#read'); await p.waitForSelector('#read[aria-pressed=false]');
  await go(p, 'hatim', '#h-reset');
  assert.match(await p.textContent('.acts .solid'), /5\. sayfa/);
  await p.click('#h-reset'); assert.match(await p.textContent('#h-reset'), /20 sayfanın işareti silinecek/);
  await p.click('#h-reset'); await p.waitForFunction(() => /Başla: 1\. sayfa/.test(document.querySelector('.acts .solid').textContent));
  // every page exactly once across the 30 juzs, then the finish
  for (let j = 1; j <= 30; j += 1) await p.click(`[data-juz="${j}"]`);
  assert.match(await p.textContent('.pct'), /%100/);
  assert.match(await p.textContent('.plan'), /Hatminiz tamam/);
  await p.click('#h-new'); await p.waitForFunction(() => /Tamamlanan hatim: 1/.test(document.querySelector('.head p').textContent));
});
await test('memorising: range, repeats, waiting, hidden text, known verses', async () => {
  await go(p, 'ezber-112', '#v-112-4');
  await p.selectOption('#e-b', '2'); await p.waitForFunction(() => document.querySelectorAll('.verse').length === 2);
  await p.selectOption('#e-each', '2');
  await p.evaluate(() => { window.heard = []; const f = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { window.heard.push(this.src.split('/').pop()); return f.call(this); }; });
  await p.click('#e-go');
  await p.waitForFunction(() => window.heard.length === 4 && document.querySelector('#p-toggle').getAttribute('aria-label') === 'Çal', null, { timeout: 15000 });
  await p.waitForTimeout(700);
  assert.deepEqual(await p.evaluate(() => window.heard), ['112001.mp3', '112001.mp3', '112002.mp3', '112002.mp3']);
  await p.check('#e-gap'); await p.evaluate(() => { window.heard = []; });
  await p.click('#v-112-2 [data-do=play]');
  await p.waitForTimeout(1000);           // the clip lasts 0.4 s; at least 1.5 s of silence follows
  assert.equal(await p.evaluate(() => window.heard.length), 1);
  assert.equal(await p.getAttribute('#p-toggle', 'aria-label'), 'Duraklat');
  assert.match(await p.textContent('#p-where'), /Tekrar 2 \/ 2/);
  await p.waitForFunction(() => window.heard.length === 2);
  await p.click('#p-close'); await p.uncheck('#e-gap');
  await p.selectOption('#e-hide', 'ar');
  const seen = () => p.locator('#v-112-1 .ar').evaluate((e) => getComputedStyle(e).visibility);
  assert.equal(await seen(), 'hidden'); await shot(p, 'ezber');
  await p.click('#v-112-1 [data-do=open]'); assert.equal(await seen(), 'visible');
  await p.click('#v-112-1 [data-do=known]'); assert.match(await p.textContent('#e-score'), /4 âyetin 1 tanesi/);
  await p.reload(); await p.waitForSelector('#v-112-1 [data-do=known][aria-pressed=true]');
  await p.selectOption('#e-hide', '');
  await p.selectOption('#e-s', '2'); await p.waitForSelector('#v-2-5');
  assert.equal(await p.locator('.verse').count(), 5);
  await p.click('.near a'); await p.waitForSelector('#v-2-10'); assert.equal(await p.locator('.verse').count(), 5);
});
await test('about page and unknown address', async () => {
  await go(p, 'hakkinda', '.prose'); await shot(p, 'about');
  await go(p, 'sure-999', '#list li');
});
await test('works offline after the first visit', async () => {
  const q = await open();
  await go(q, 'ana', '#list li');
  await q.evaluate(() => navigator.serviceWorker.ready);
  await q.waitForFunction(() => navigator.serviceWorker.controller);
  await go(q, 'sure-36', '#v-36-83');
  await q.context().setOffline(true);
  await q.reload(); await q.waitForSelector('#v-36-83');
  await q.context().setOffline(false);
  await q.click('#open-settings'); await q.click('#get-all');
  await q.waitForFunction(() => /indirildi/.test(document.querySelector('#get-all').textContent), null, { timeout: 30000 });
  await q.click('#settings .primary'); await q.context().setOffline(true);
  await q.goto(URL0 + '#sure-73'); await q.reload(); await q.waitForSelector('#v-73-20'); // never opened before
  await q.click('#v-73-1 .tef summary'); await q.waitForSelector('#v-73-1 .out'); assert.equal(await q.locator('#v-73-1 .tef .meal').count(), 1);
  await q.context().close();
});

// ---- phone, dark ----
await test('phone: nothing wider than the screen', async () => {
  const m = await open({ viewport: { width: 360, height: 740 }, colorScheme: 'dark', hasTouch: true, deviceScaleFactor: 2 });
  for (const [h, sel] of [['ana', '#list li'], ['sure-2-282', '#v-2-282.target'], ['sayfa-50', '.w'], ['ara', '#q'], ['cevsen-34', '#b-34'], ['hakkinda', '.prose'], ['hatim', '.juzs'], ['namaz', '.short'], ['gunler', '.gun'], ['ezber-36', '#v-36-5']]) {
    await go(m, h, sel); await fits(m, h); await shot(m, 'phone-' + h);
  }
  await go(m, 'sure-36-12', '#v-36-12.target'); await m.click('#v-36-12 .tef summary'); await m.waitForSelector('#v-36-12 .src');
  await fits(m, 'tefsir'); await shot(m, 'phone-tefsir');
  await go(m, 'sayfa-3', '.w[data-k="2:7"]'); await m.click('.w[data-k="2:7"]', { position: { x: 20, y: 20 } }); await m.waitForSelector('#peek .meal');
  await m.click('#peek .tef summary'); await m.waitForSelector('#peek .src');
  await m.waitForFunction(() => { const c = document.querySelector('#peek').getBoundingClientRect(), t = document.querySelector('#peek .tef .meal').getBoundingClientRect(); return t.top > c.top && t.top < c.top + 90; });
  await shot(m, 'phone-peek');
  assert(await m.isVisible('#dock')); assert.equal(await m.locator('#top .wide:visible').count(), 0);
  await m.click('#dock [data-nav=ezber]'); await m.waitForSelector('#v-36-5'); await m.click('#e-go'); await shot(m, 'phone-drill');
  const gap = await m.evaluate(() => document.querySelector('#dock').getBoundingClientRect().top - document.querySelector('#player').getBoundingClientRect().bottom);
  assert(Math.abs(gap) < 1, 'player and tab bar overlap: ' + gap); await m.click('#p-close');
  await go(m, 'ana', '.cuts li'); await m.locator('.cuts').scrollIntoViewIfNeeded(); await shot(m, 'phone-cuts');
  await go(m, 'sayfa-1', '[data-pick=j]');
  await m.click('[data-pick=j]'); await shot(m, 'phone-juz');
  await m.click('#pick-s'); await shot(m, 'phone-pick'); await fits(m, 'picker');
  await m.click('#pick-close'); await shot(m, 'phone-page1');
});

await test('no typing slips are left in the texts', async () => {
  const bad = [];
  for (let s = 1; s <= 114; s++) {
    JSON.parse(fs.readFileSync(path.join(ROOT, 'data', s + '.json'), 'utf8')).forEach((r, i) => {
      // Letters tripled, a capital inside a word, a stray quote; "innallâh", never "innellâh".
      for (const c of [2, 3]) if (/(\p{Ll})\1\1|\p{Ll}\p{Lu}|""|\( | \)|[{}]/u.test(r[c])) bad.push(`${s}:${i + 1} meal ${c}`);
      if (/(\p{Ll})\1\1|\p{Ll}\p{Lu}|(inn|il)ellâh/u.test(r[1])) bad.push(`${s}:${i + 1} ${r[1]}`);
    });
  }
  assert.deepEqual(bad, []);
});

assert.deepEqual(errors, []);
await browser.close();
server.close();
console.log(`${done} checks passed`);
