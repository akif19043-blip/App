/**
 * Every screen on every shape of device: nothing off the edge, nothing
 * overlapping, and the fingers have something big enough to hit.
 *
 *     node tests/layout.test.mjs [upright|wide]
 */

import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checker, openGame } from './browser.mjs';

const ALL = [
  ['small phone', 360, 640], ['phone', 390, 844], ['phone, sideways', 844, 390],
  ['small phone, sideways', 640, 360], ['tablet', 820, 1180], ['computer', 1280, 800],
];
const only = process.argv[2];
const SIZES = ALL.filter(([, w, h]) => !only || (only === 'wide') === (w > h));
const SHOTS = fileURLToPath(new URL('../.test-shots/', import.meta.url));
mkdirSync(SHOTS, { recursive: true });

const check = checker();
const { page, problems, close } = await openGame();

/** Visible controls that are cut off by the screen, or too small to touch. */
const faults = () => page.evaluate(() => {
  const out = [];
  if (document.documentElement.scrollWidth > innerWidth) out.push('page scrolls sideways');
  for (const el of document.querySelectorAll('button,h1,.stat,#panel,.sheet,.book')) {
    if (!el.checkVisibility({ visibilityProperty: true })) continue;
    const r = el.getBoundingClientRect();
    const name = el.id || el.className || el.textContent.trim().slice(0, 20);
    const scroller = el.parentElement.closest('.book,.sheet,#panel');
    const scrolls = scroller && scroller !== el && scroller.scrollHeight > scroller.clientHeight + 1;
    if (r.left < -1 || r.right > innerWidth + 1) out.push(name + ' off the side');
    if (!scrolls && (r.top < -1 || r.bottom > innerHeight + 1)) out.push(name + ' off the end');
    if (el.tagName === 'BUTTON') {
      if (r.height < 40 || r.width < 40) out.push(`${name} only ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    if (el.matches('button,.stat') && el.scrollWidth > el.clientWidth + 1) out.push(name + ' text cut off');
  }
  for (const parent of document.querySelectorAll('.sheet,.book,#home-buttons,#panel,#top')) {
    const kids = [...parent.children].filter((el) => el.checkVisibility());
    kids.forEach((a, i) => kids.slice(i + 1).forEach((b) => {
      const p = a.getBoundingClientRect();
      const q = b.getBoundingClientRect();
      if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1
        && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1) {
        out.push(`${a.id || a.className} overlaps ${b.id || b.className}`);
      }
    }));
  }
  // Text taller than its box runs into whatever comes next. Not the titles:
  // blackletter overshoots its own line box by design.
  for (const el of document.querySelectorAll('p,button')) {
    if (el.checkVisibility() && el.scrollHeight > el.clientHeight + 8) out.push(`${el.id || el.className} text spills out`);
  }
  // The button that moves the game along must not need scrolling to find.
  for (const id of ['btn-new', 'btn-start', 'btn-resume']) {
    const el = document.getElementById(id);
    if (!el.checkVisibility()) continue;
    const r = el.getBoundingClientRect();
    const hold = el.closest('.sheet,.book').getBoundingClientRect();
    if (r.bottom > hold.bottom + 5 || r.bottom > innerHeight) out.push(id + ' hidden below the fold');
  }
  const box = (id) => document.getElementById(id).getBoundingClientRect();
  if (!document.getElementById('hud').hidden) {
    const panel = box('panel');
    for (const el of document.querySelectorAll('#top > *')) {
      const r = el.getBoundingClientRect();
      if (r.right > panel.left && r.left < panel.right && r.bottom > panel.top) out.push('panel covers the top bar');
    }
  }
  return [...new Set(out)];
});

for (const [name, width, height] of SIZES) {
  await page.setViewportSize({ width, height });
  const found = [];
  const look = async (screen) => {
    await page.waitForTimeout(120);
    (await faults()).forEach((f) => found.push(`${screen}: ${f}`));
    await page.screenshot({ path: `${SHOTS}${width}x${height}-${screen}.png` });
  };
  await page.evaluate(() => { game.saves.storeGame(null); });
  await look('home');
  await page.click('#btn-new');
  await look('setup');
  await page.click('#btn-start');
  await page.waitForFunction(() => game.app.state && !game.app.busy);
  await look('board');
  // The busiest panel: a city with a unit chosen and somebody in the way.
  await page.evaluate(() => {
    const s = game.app.state;
    Object.assign(s.players[0], { gold: 1234 });
    game.app.pick = { kind: 'city', id: s.cities[0].id, type: 'mage' };
    game.refresh();
  });
  await look('city');
  await page.click('#btn-menu');
  await look('pause');
  await page.click('#btn-pause-help');
  await look('help');
  await page.click('#btn-help-close');
  await page.click('#btn-quit');
  check(`${name} (${width}x${height})`, found.length === 0, found.join('; '));
}
check('nothing was logged as an error', problems.length === 0, problems.slice(0, 3).join(' | '));
await close();
check.finish(only ? `layout, ${only}` : 'layout');
