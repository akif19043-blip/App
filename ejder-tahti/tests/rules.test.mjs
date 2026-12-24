/**
 * The rules, tested without a browser.
 *
 *     node tests/rules.test.mjs
 *
 * Half of these are specific promises the help screen makes. The other half
 * let the AI play whole games and check after every action that nothing
 * impossible has happened.
 */

import { playTurn } from '../js/ai.js';
import { CITY, FACTION_ORDER, RULES, UNITS } from '../js/data.js';
import {
  NOBODY, attack, cityAt, endTurn, forecast, gridOf, incomeOf, moveUnit, newGame, reach, roomOf,
  stepCost, targetsOf, train, trainBlock, unitById, unitsOf, upgrade, visibleTo, wallsOf,
} from '../js/rules.js';

let failures = 0;
const check = (name, ok, extra = '') => {
  if (!ok) failures += 1;
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (extra ? '  ' + extra : ''));
};
const copy = (x) => JSON.parse(JSON.stringify(x));

// ---------------------------------------------------------------- the map

{
  let cut = 0; let close = 0; let poor = 0; let maps = 0;
  for (const kingdoms of [2, 3, 4]) {
    for (let seed = 1; seed <= 150; seed += 1) {
      const s = newGame({ factions: FACTION_ORDER.slice(0, kingdoms), seed });
      const grid = gridOf(s);
      maps += 1;
      const rider = { type: 'knight', owner: 0 };
      const met = new Set([s.cities[0].pos]);
      const open = [s.cities[0].pos];
      while (open.length) {
        for (const n of grid.near[open.pop()]) {
          if (!met.has(n) && stepCost(s, rider, n) !== Infinity) { met.add(n); open.push(n); }
        }
      }
      if (s.cities.some((c) => !met.has(c.pos))) cut += 1;
      s.cities.forEach((a, i) => s.cities.slice(i + 1).forEach((b) => {
        if (grid.distance(a.pos, b.pos) < 3) close += 1;
      }));
      for (const c of s.cities.filter((x) => x.capital)) {
        if (!s.cities.some((v) => v.owner === NOBODY && grid.distance(v.pos, c.pos) <= 4)) poor += 1;
      }
    }
  }
  check('every city can be reached on horseback', cut === 0, `${maps} maps`);
  check('cities never crowd each other', close === 0);
  check('every capital has a village within four tiles', poor === 0, `${poor} without`);
  const a = newGame({ factions: ['elf', 'orc'], seed: 42 });
  const b = newGame({ factions: ['elf', 'orc'], seed: 42 });
  check('the same seed gives the same world', JSON.stringify(a) === JSON.stringify(b));
}

// ------------------------------------------------- whole games, all rules on

{
  const broken = new Map();
  const wrong = (what) => broken.set(what, (broken.get(what) ?? 0) + 1);
  let actions = 0; let fights = 0; let open = 0;
  const inspect = (s) => {
    const spots = new Set();
    for (const u of s.units) {
      if (spots.has(u.pos)) wrong('two units on one tile');
      spots.add(u.pos);
      const { t } = s.tiles[u.pos];
      if (t === 'water' && !UNITS[u.type].fly) wrong(`${u.type} on water`);
      if (t === 'mountain' && u.type === 'knight') wrong('knight on a mountain');
      if (u.hp <= 0 || u.hp > u.max) wrong('impossible health');
      if (!s.players[u.owner].alive) wrong('army of a dead kingdom');
      const c = cityAt(s, u.pos);
      if (c && c.owner !== u.owner) wrong('unit inside a foreign city');
    }
    for (const p of s.players) if (p.gold < 0) wrong('negative gold');
    for (const c of s.cities) {
      if (c.hp < 0 || c.hp > wallsOf(c)) wrong('impossible walls');
      if (c.owner !== NOBODY && !s.players[c.owner].alive) wrong('city of a dead kingdom');
    }
  };
  for (let g = 0; g < 24; g += 1) {
    const s = newGame({
      factions: FACTION_ORDER.slice(0, 2 + (g % 3)), seed: g * 101 + 3, allAi: true,
      difficulty: ['easy', 'normal', 'hard'][g % 3],
    });
    while (!s.over && s.turn < 120) {
      let before = copy(s);
      for (const events of playTurn(s)) {
        actions += 1;
        inspect(s);
        for (const e of events) {
          if (e.k !== 'attack') continue;
          fights += 1;
          const plan = forecast(before, unitById(before, e.id), e.pos, e.from);
          if (['damage', 'walls', 'counter', 'kills', 'dies'].some((k) => plan[k] !== e[k])) {
            wrong('fight did not match its forecast');
          }
          if (before.players[before.current].id !== e.owner) wrong('attack out of turn');
        }
        before = copy(s);
      }
      if (!s.over) endTurn(s);
    }
    if (!s.over) open += 1;
  }
  check('nothing impossible happens in whole games', broken.size === 0,
    broken.size ? JSON.stringify([...broken]) : `${actions} actions, ${fights} fights`);
  check('every game reaches an end', open === 0);
}

// ------------------------------------------------------- a small, bare arena

/** Flat land, no villages, no units: whatever the test puts there. */
function arena(factions = ['human', 'orc']) {
  const s = newGame({ factions, seed: 7 });
  s.units = [];
  s.cities = s.cities.filter((c) => c.capital);
  s.tiles.forEach((t) => { if (t) { t.t = 'plain'; delete t.ruin; } });
  s.players.forEach((p) => { p.seen = p.seen.map(() => 1); });
  const grid = gridOf(s);
  const add = (type, owner, q, r, extra = {}) => {
    const u = {
      id: s.nextId, type, owner, pos: grid.index(q, r), hp: UNITS[type].hp, max: UNITS[type].hp,
      moved: false, attacked: false, rested: true, kills: 0, vet: false, ...extra,
    };
    s.nextId += 1;
    s.units.push(u);
    return u;
  };
  // Capitals out of the way, so the middle of the board is empty.
  s.cities[0].pos = grid.index(-4, 0);
  s.cities[1].pos = grid.index(4, 0);
  return { s, grid, add };
}

{
  const { s, grid, add } = arena();
  const foot = add('infantry', 0, 0, 0);
  const rider = add('knight', 0, 0, -3);
  check('infantry walks two tiles', Math.max(...[...reach(s, foot).keys()].map((i) => grid.distance(i, foot.pos))) === 2);
  s.tiles[grid.index(1, 0)].t = 'forest';
  s.tiles[grid.index(2, 0)].t = 'forest';
  check('a forest slows it down', reach(s, foot).has(grid.index(1, 0)) && !reach(s, foot).has(grid.index(2, 0)));
  s.tiles[grid.index(0, 1)].t = 'water';
  check('it cannot enter water', !reach(s, foot).has(grid.index(0, 1)));
  s.tiles[grid.index(0, -2)].t = 'mountain';
  check('a knight cannot climb', !reach(s, rider).has(grid.index(0, -2)));
  const wyrm = add('dragon', 0, 0, 3);
  s.tiles[grid.index(0, 2)].t = 'water';
  check('a dragon flies over water', reach(s, wyrm).has(grid.index(0, 2)));
}
{
  const { s, grid, add } = arena(['elf', 'orc']);
  const foot = add('infantry', 0, 0, 0);
  s.tiles[grid.index(1, 0)].t = 'forest';
  s.tiles[grid.index(2, 0)].t = 'forest';
  check('elves are not slowed by forest', reach(s, foot).has(grid.index(2, 0)));
}
{
  const { s, grid, add } = arena();
  const rider = add('knight', 0, 0, 0);
  const behind = grid.index(3, -1); // three steps away, past the enemy
  const free = reach(s, rider).has(behind);
  add('infantry', 1, 2, -1);
  const moves = reach(s, rider);
  check('an enemy pins whoever comes alongside', free && moves.has(grid.index(1, 0)) && !moves.has(behind));
}
{
  const { s, grid, add } = arena();
  const rider = add('knight', 0, -3, 1);
  const hidden = add('infantry', 1, 1, 1);
  const vis = visibleTo(s, 0);
  check('an unseen enemy does not show in the moves', !vis.has(hidden.pos) && reach(s, rider).has(hidden.pos));
  const [event] = moveUnit(s, rider.id, hidden.pos);
  check('walking into one is an ambush', event.ambush && rider.pos !== hidden.pos
    && grid.distance(rider.pos, hidden.pos) === 1 && s.units.length === 2);
}
{
  const { s, add } = arena();
  const bow = add('archer', 0, 0, 0);
  const foe = add('infantry', 1, 2, 0);
  const plan = forecast(s, bow, foe.pos);
  check('an archer at range is not struck back', plan.damage > 0 && plan.counter === 0);
  attack(s, bow.id, foe.pos);
  check('attacking ends a unit’s turn', bow.attacked && reach(s, bow).size === 0);
}
{
  const { s, grid, add } = arena();
  const rider = add('knight', 0, 0, 0);
  const weak = add('archer', 1, 1, 0, { hp: 1 });
  const next = add('archer', 1, 0, 1);
  attack(s, rider.id, weak.pos);
  check('a knight that kills may strike again', targetsOf(s, rider).includes(next.pos));
  const wizard = add('mage', 0, -2, 2);
  s.tiles[next.pos].t = 'mountain';
  const magic = forecast(s, wizard, next.pos).damage;
  s.tiles[next.pos].t = 'plain';
  check('magic ignores the ground', magic === forecast(s, wizard, next.pos).damage);
  add('infantry', 1, 0, 2);
  check('and splashes onto neighbours', forecast(s, wizard, next.pos).splash.length === 1);
  s.tiles[next.pos].t = 'mountain';
  const arrow = forecast(s, add('archer', 0, -1, 3), next.pos).damage;
  s.tiles[next.pos].t = 'plain';
  check('a mountain protects from everything else', arrow < forecast(s, s.units.at(-1), next.pos).damage);
  check('grid distances agree', grid.distance(next.pos, wizard.pos) === 2);
}
{
  const { s, add } = arena(['undead', 'orc']);
  const bones = add('infantry', 0, 0, 0, { hp: 4, kills: 0 });
  add('archer', 1, 1, 0, { hp: 1 });
  attack(s, bones.id, s.units[1].pos);
  check('the undead heal by killing', bones.hp === 9);
  bones.attacked = false;
  add('archer', 1, 1, 0, { hp: 1 });
  attack(s, bones.id, s.units[1].pos);
  check('two kills make a veteran at full health', bones.vet && bones.hp === bones.max
    && bones.max === UNITS.infantry.hp + RULES.veteranHp);
}
{
  const { s, grid, add } = arena();
  const keep = s.cities[1];
  const foot = add('infantry', 0, 3, 0);
  const guard = add('infantry', 1, 4, 0);
  const plan = forecast(s, foot, keep.pos);
  check('walls take half of a blow at the garrison', plan.walls > 0 && Math.abs(plan.walls - plan.damage) <= 1);
  s.units = s.units.filter((u) => u !== guard);
  check('standing walls keep attackers out', !reach(s, foot).has(keep.pos));
  keep.hp = 0;
  keep.level = 2;
  add('archer', 1, 0, 4);
  s.players[0].gold = 0;
  const events = moveUnit(s, foot.id, keep.pos);
  check('a breached capital can be taken', keep.owner === 0 && events.some((e) => e.k === 'capture'));
  check('its kingdom falls and its army with it', !s.players[1].alive && unitsOf(s, 1).length === 0);
  check('the last kingdom standing wins', s.over?.winner === 0);
  check('the city is plundered', s.players[0].gold === CITY.plunder * 2 && keep.level === 1);
  check('capture ends the unit’s turn', foot.moved && foot.attacked && grid.distance(foot.pos, keep.pos) === 0);
}
{
  const { s, add } = arena();
  const home = s.cities[0];
  const wyrm = add('dragon', 0, 3, 0);
  s.cities[1].hp = 0;
  check('a dragon cannot take a city', !reach(s, wyrm).has(s.cities[1].pos));
  s.players[0].gold = 1000;
  check('a first-level city trains no knights', train(s, home.id, 'knight').length === 0);
  upgrade(s, home.id);
  check('a second-level city does', train(s, home.id, 'knight').length === 1);
  check('one unit at a time', trainBlock(s, home, 'infantry') !== '');
  check('gold is spent exactly', s.players[0].gold === 1000 - CITY.upgradeCost[1] - UNITS.knight.cost);
  s.units = [];
  while (unitsOf(s, 0).length < roomOf(s, 0)) add('infantry', 0, unitsOf(s, 0).length - 2, 2);
  check('the army is limited by its cities', trainBlock(s, home, 'infantry') === 'Ordu dolu');
}
{
  const { s, add } = arena();
  const hurt = add('infantry', 0, 0, 0, { hp: 3 });
  const home = add('infantry', 0, -3, 0, { hp: 3 });
  const busy = add('infantry', 0, 0, 3, { hp: 3 });
  moveUnit(s, busy.id, [...reach(s, busy).keys()][0]);
  const gold = s.players[0].gold;
  endTurn(s);
  endTurn(s);
  check('resting heals, and faster at home', hurt.hp === 3 + RULES.healAway && home.hp === 3 + RULES.healHome);
  check('moving does not', busy.hp === 3);
  check('income arrives once a turn', s.players[0].gold === gold + incomeOf(s, 0));
}
{
  // A saved game must have the same future as the one it was saved from.
  const s = newGame({ factions: ['human', 'elf', 'orc'], seed: 99, allAi: true, difficulty: 'easy' });
  const run = (x, turns) => { for (let i = 0; i < turns && !x.over; i += 1) { for (const _ of playTurn(x)); if (!x.over) endTurn(x); } return JSON.stringify(x); };
  run(s, 12);
  const kept = copy(s);
  check('a saved game continues identically', run(s, 12) === run(kept, 12));
}

console.log(failures ? `\n${failures} check(s) failed` : '\nrules: all passed');
process.exit(failures ? 1 : 0);
