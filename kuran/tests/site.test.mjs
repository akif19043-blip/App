// End-to-end checks in a real browser:  node kuran/tests/site.test.mjs [screenshot-dir]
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
const test = async (n, f) => { await f(); done += 1; console.log('ok   ' + n); };

// ---- data ----
const load = (n) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', n + '.json'), 'utf8'));
const meta = load('meta');
await test('data: 114 surahs, 6236 complete verses, pages and juzs in order', () => {
  let total = 0;
  meta.surahs.forEach((s, i) => { const r = load(i + 1); assert.equal(r.length, s[3]); total += r.length; assert(r.every((v) => v.length === 5 && v.every((t) => t.trim()))); });
  assert.equal(total, 6236);
  for (const l of [meta.pages, meta.juzs]) for (let i = 1; i < l.length; i += 1) assert(l[i][0] > l[i - 1][0] || (l[i][0] === l[i - 1][0] && l[i][1] > l[i - 1][1]));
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
  assert.equal(await p.textContent('#v-112-1 .ok'), 'Kul huvallâhu ehad');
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
await test('bookmarks are kept and listed', async () => {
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
  await q.context().close();
});

// ---- phone, dark ----
await test('phone: nothing wider than the screen', async () => {
  const m = await open({ viewport: { width: 360, height: 740 }, colorScheme: 'dark', hasTouch: true, deviceScaleFactor: 2 });
  for (const [h, sel] of [['ana', '#list li'], ['sure-2-282', '#v-2-282.target'], ['sayfa-50', '.w'], ['ara', '#q'], ['hakkinda', '.prose']]) {
    await go(m, h, sel); await fits(m, h); await shot(m, 'phone-' + h);
  }
  await go(m, 'sayfa-1', '[data-pick=j]');
  await m.click('[data-pick=j]'); await shot(m, 'phone-juz');
  await m.click('#pick-s'); await shot(m, 'phone-pick'); await fits(m, 'picker');
  await m.click('#pick-close'); await shot(m, 'phone-page1');
});

assert.deepEqual(errors, []);
await browser.close();
server.close();
console.log(`${done} checks passed`);
