/**
 * Plays the real page the way a person does: by touching the map and buttons.
 *
 *     node tests/play.test.mjs
 */

import { checker, openGame } from './browser.mjs';

const check = checker();
const { page, problems, context, server, close } = await openGame();
const idle = () => page.waitForFunction(() => game.app.state && !game.app.busy);
const S = (fn, arg) => page.evaluate(fn, arg);

/** Touch a tile where it is actually drawn on the screen. */
async function touch(pos) {
  await S((p) => game.board.follow(p, true), pos);
  await page.waitForTimeout(120);
  const at = await S((p) => {
    const { board } = game;
    board.placeCamera();
    board.camera.updateMatrixWorld();
    const v = board.spot(p).project(board.camera);
    return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight };
  }, pos);
  await page.touchscreen.tap(at.x, at.y);
  await page.waitForTimeout(80);
}

check('no saved game, so nothing to continue', await page.isHidden('#btn-continue'));
await page.click('#btn-new');
await page.click('[data-faction="elf"]');
await page.click('[data-rivals="1"]');
await page.click('[data-level="easy"]');
await page.click('#btn-start');
await idle();
const start = await S(() => {
  const s = game.app.state;
  return { f: s.players.map((p) => p.faction), d: s.difficulty, unit: s.units[0].pos, city: s.cities[0].pos };
});
check('the chosen kingdom, rivals and difficulty are used',
  start.f[0] === 'elf' && start.f.length === 2 && start.d === 'easy', start.f.join(' v '));

await touch(start.unit);
check('touching a unit selects it', await S(() => game.app.pick?.kind === 'unit'));
const dest = await S(() => game.board.selection.moves.find((i) => !game.app.state.cities.some((c) => c.pos === i)));
await touch(dest);
await idle();
check('touching a lit tile walks there', await S((d) => game.app.state.units[0].pos === d, dest));

const undone = await S(async () => {
  // Uncover everything first: only a walk that reveals nothing can be undone.
  const s = game.app.state;
  s.players[0].seen = s.players[0].seen.map(() => 1);
  s.units[0].moved = false;
  game.board.sync();
  const from = s.units[0].pos;
  game.app.pick = null;
  game.tap(from);
  const to = game.board.selection.moves.find((i) => !s.cities.some((c) => c.pos === i) && !s.tiles[i].ruin);
  game.tap(to);
  while (game.app.busy) await new Promise((r) => { setTimeout(r, 30); });
  return { from, to, now: game.app.state.units[0].pos };
});
check('undo is offered after a walk that uncovered nothing', undone.now === undone.to && await page.isEnabled('#btn-undo'));
await page.click('#btn-undo');
check('undo puts the unit back', await S((p) => game.app.state.units[0].pos === p && !game.app.state.units[0].moved, undone.from));

await touch(start.city);
if (await S(() => game.app.pick?.kind === 'unit')) await touch(start.city);
check('touching the city opens it', await page.isVisible('.shop'));
await page.click('[data-type="infantry"]');
const gold = await S(() => game.app.state.players[0].gold);
await page.click('[data-buy="infantry"]');
await idle();
check('training costs gold and adds a unit', await S((g) =>
  game.app.state.players[0].gold === g - 30 && game.app.state.units.filter((u) => u.owner === 0).length === 2, gold));

await page.click('#btn-end');
await idle();
check('the rivals play and the turn comes back', await S(() =>
  game.app.state.turn === 2 && game.app.state.current === 0 && game.app.state.units.some((u) => u.owner === 1)));

const before = await S(() => JSON.stringify(game.app.state));
await page.reload();
await page.waitForSelector('#btn-continue:not([hidden])');
await page.click('#btn-continue');
await idle();
check('closing the page loses nothing', await S((b) => JSON.stringify(game.app.state) === b, before));

// Put an enemy next to us, look at the forecast, then strike.
const duel = await S(() => {
  const s = game.app.state;
  const mine = s.units.find((u) => u.owner === 0);
  const grid = game.board.grid;
  const spot = grid.near[mine.pos].find((i) => s.tiles[i].t !== 'water'
    && !s.units.some((u) => u.pos === i) && !s.cities.some((c) => c.pos === i));
  s.units.push({ ...mine, id: 900, owner: 1, type: 'archer', pos: spot, hp: 9, max: 9 });
  mine.moved = false; mine.attacked = false;
  game.board.sync();
  game.app.pick = { kind: 'unit', id: mine.id };
  game.refresh();
  return { spot, mine: mine.id };
});
await touch(duel.spot);
const told = await page.textContent('.duel > div:last-child b');
check('the first touch on an enemy only shows the forecast', /9 → \d/.test(told)
  && await S(() => game.app.state.units.some((u) => u.id === 900 && u.hp === 9)), told);
await page.click('[data-strike]');
await idle();
check('the strike does what the forecast said', await S((n) =>
  (game.app.state.units.find((u) => u.id === 900)?.hp ?? 0) === n, Number(told.split('→')[1])));

// Win, by walking into the last capital.
await S(async () => {
  const s = game.app.state;
  const { grid } = game.board;
  const goal = s.cities.find((c) => c.capital && c.owner === 1);
  goal.hp = 0;
  s.units = s.units.filter((u) => u.owner === 0);
  const door = grid.near[goal.pos].find((i) => s.tiles[i].t !== 'water');
  Object.assign(s.units[0], { pos: door, moved: false, attacked: false });
  s.players[0].seen = s.players[0].seen.map(() => 1);
  game.board.sync();
  game.app.pick = { kind: 'unit', id: s.units[0].id };
  game.refresh();
  game.tap(goal.pos);
});
await page.waitForSelector('#over:not([hidden])');
check('taking the last capital wins', (await page.textContent('#over-title')) === 'Taht senin!');
await page.click('#btn-over-home');
check('a finished game cannot be continued', await page.isHidden('#btn-continue'));
check('and is on the record', /1 oyunda 1 zafer/.test(await page.textContent('#record')));

// Lose, by letting a rival do the same.
await S(async () => {
  const { newGame } = await import('./js/rules.js');
  const s = newGame({ factions: ['human', 'orc'], seed: 5 });
  game.begin(s);
  s.units = s.units.filter((u) => u.owner === 1);
  s.cities[0].hp = 0;
  const { grid } = game.board;
  const door = grid.near[s.cities[0].pos].find((i) => s.tiles[i].t !== 'water');
  Object.assign(s.units[0], { pos: door });
  s.players[1].seen = s.players[1].seen.map(() => 1);
  game.board.sync();
  game.passTurn();
});
await page.waitForSelector('#over:not([hidden])');
check('losing the capital ends the game', (await page.textContent('#over-title')) === 'Başkent düştü');

// Leaving in the middle of the rivals' turn must not let it run on.
await page.click('#btn-over-new');
await page.click('[data-rivals="3"]');
await page.click('#btn-start');
await idle();
await page.click('#btn-end');
await page.click('#btn-menu');
await page.click('#btn-quit');
await page.waitForTimeout(700);
check('quitting mid-turn leads to a clean menu', await page.isVisible('#home')
  && await S(() => game.app.state === null) && await page.isVisible('#btn-continue'));

// Offline: the page must come back with the server gone.
await S(() => navigator.serviceWorker.ready.then(() => true));
await page.waitForFunction(async () => (await caches.keys()).length > 0
  && !!(await caches.match('js/main.js')) && !!(await caches.match('js/board.js')));
server.closeAllConnections();
await context.setOffline(true);
await page.reload();
await page.waitForSelector('#home-buttons:not([hidden])');
check('it opens without a connection', await page.isVisible('#btn-new'));

check('nothing was logged as an error', problems.length === 0, problems.slice(0, 3).join(' | '));
await close();
check.finish('play');
