/**
 * The rules of the game, and nothing else.
 *
 * State is plain JSON. Each action checks that it is legal, changes the state,
 * and returns the list of things that happened; the board plays that list back
 * as animation. No drawing, no sound and no DOM in here, so the whole game runs
 * in Node -- which is how it is tested and how it was balanced.
 */

import { gridFor } from './hex.js';
import { nextRandom, pickOne } from './rng.js';
import { generateMap } from './mapgen.js';
import {
  CITY, DIFFICULTY, FACTIONS, RULES, TERRAIN, UNITS,
} from './data.js';

export const NOBODY = -1;

// ---------------------------------------------------------------- lookups

export const gridOf = (state) => gridFor(state.R);
export const unitAt = (state, pos) => state.units.find((u) => u.pos === pos);
export const unitById = (state, id) => state.units.find((u) => u.id === id);
export const cityAt = (state, pos) => state.cities.find((c) => c.pos === pos);
export const cityById = (state, id) => state.cities.find((c) => c.id === id);
export const citiesOf = (state, pid) => state.cities.filter((c) => c.owner === pid);
export const unitsOf = (state, pid) => state.units.filter((u) => u.owner === pid);

export function wallsOf(city) {
  if (city.owner === NOBODY) return 0;
  return CITY.walls[city.level] + (city.capital ? CITY.capitalWalls : 0);
}

export function cityIncome(state, city) {
  if (city.owner === NOBODY) return 0;
  const player = state.players[city.owner];
  let gold = CITY.income[city.level] + (city.capital ? CITY.capitalIncome : 0);
  gold *= FACTIONS[player.faction].incomeBonus ?? 1;
  if (player.ai) gold *= DIFFICULTY[state.difficulty].income;
  return Math.round(gold);
}

export const incomeOf = (state, pid) =>
  citiesOf(state, pid).reduce((sum, c) => sum + cityIncome(state, c), 0);

/** How many units a kingdom's cities can feed. */
export const roomOf = (state, pid) =>
  citiesOf(state, pid).reduce(
    (sum, c) => sum + CITY.room[c.level] + (c.capital ? CITY.capitalRoom : 0), 0);

export function costOf(state, pid, type) {
  const { infantryCost } = FACTIONS[state.players[pid].faction];
  return type === 'infantry' && infantryCost ? infantryCost : UNITS[type].cost;
}

/** Owner of the land under a tile: a city holds itself and its six neighbours. */
export function landOwner(state, pos) {
  const grid = gridOf(state);
  const city = state.cities.find((c) => c.owner !== NOBODY && grid.distance(c.pos, pos) <= 1);
  return city ? city.owner : NOBODY;
}

// ----------------------------------------------------------------- vision

export function sightOf(state, unit) {
  const high = state.tiles[unit.pos].t === 'mountain' && !UNITS[unit.type].fly;
  return UNITS[unit.type].sight + (high ? 1 : 0);
}

/** Set of tiles a kingdom can see right now. */
export function visibleTo(state, pid) {
  const grid = gridOf(state);
  const out = new Set();
  for (const c of state.cities) {
    if (c.owner === pid) grid.disc(c.pos, CITY.sight).forEach((i) => out.add(i));
  }
  for (const u of state.units) {
    if (u.owner === pid) grid.disc(u.pos, sightOf(state, u)).forEach((i) => out.add(i));
  }
  return out;
}

/** Mark tiles as explored; returns the ones that were new. */
function reveal(state, pid, tiles) {
  const { seen } = state.players[pid];
  const fresh = [];
  for (const i of tiles) {
    if (!seen[i]) { seen[i] = 1; fresh.push(i); }
  }
  return fresh;
}

// --------------------------------------------------------------- movement

export function stepCost(state, unit, pos) {
  if (UNITS[unit.type].fly) return 1;
  const { t } = state.tiles[pos];
  if (t === 'mountain' && unit.type === 'knight') return Infinity;
  if (t === 'forest') return FACTIONS[state.players[unit.owner].faction].forestCost ?? TERRAIN.forest.cost;
  return TERRAIN[t].cost;
}

/** Can this unit end its move inside this city? */
function mayEnter(unit, city) {
  if (!city || city.owner === unit.owner) return true;
  if (UNITS[unit.type].fly) return false;
  return city.owner === NOBODY || city.hp <= 0;
}

/**
 * Tiles a unit can move to: Map of tile -> previous tile on the path.
 *
 * Works from what the owner can see, never from the truth, so the highlighted
 * tiles cannot give away an enemy waiting in the fog. Coming alongside an
 * enemy ends a ground unit's move -- that is what makes a line of infantry
 * mean something.
 */
export function reach(state, unit, vis = visibleTo(state, unit.owner)) {
  const out = new Map();
  if (unit.moved || unit.attacked) return out;
  const grid = gridOf(state);
  const { fly, move } = UNITS[unit.type];
  const { seen } = state.players[unit.owner];
  const at = new Map(state.units.map((u) => [u.pos, u]));
  const cities = new Map(state.cities.map((c) => [c.pos, c]));
  const foe = (i) => at.has(i) && at.get(i).owner !== unit.owner && vis.has(i);
  const pinned = (i) => !fly && grid.near[i].some(foe);

  const best = new Map([[unit.pos, 0]]);
  const prev = new Map();
  const open = [unit.pos];
  while (open.length) {
    open.sort((a, b) => best.get(b) - best.get(a));
    const i = open.pop();
    if (i !== unit.pos && (pinned(i) || !mayPass(i))) continue;
    for (const n of grid.near[i]) {
      if (!seen[n] || foe(n)) continue;
      if (!mayEnter(unit, cities.get(n))) continue;
      // A step to the next tile is always allowed, however slow the ground.
      const price = stepCost(state, unit, n);
      let cost = best.get(i) + price;
      if (i === unit.pos && price !== Infinity) cost = Math.min(cost, move);
      if (cost > move || cost >= (best.get(n) ?? Infinity)) continue;
      best.set(n, cost); prev.set(n, i); open.push(n);
    }
  }
  function mayPass(i) {
    const c = cities.get(i);
    return !c || c.owner === unit.owner;
  }
  for (const [i, p] of prev) if (!at.has(i) || !vis.has(i)) out.set(i, p);
  // Keep the links through friends, or a path past one could not be walked.
  out.prev = prev;
  return out;
}

export function pathTo(unit, moves, dest) {
  const path = [dest];
  while (path[0] !== unit.pos) path.unshift(moves.prev.get(path[0]));
  return path;
}

export function moveUnit(state, id, dest) {
  const unit = unitById(state, id);
  const moves = reach(state, unit);
  if (!moves.has(dest)) return [];
  const full = pathTo(unit, moves, dest);

  // Walk it for real. Someone unseen may be standing on the way.
  let stop = full.length - 1;
  for (let k = 1; k < full.length; k += 1) {
    const other = unitAt(state, full[k]);
    if (other && other.owner !== unit.owner) { stop = k - 1; break; }
  }
  while (stop > 0 && unitAt(state, full[stop])) stop -= 1;
  const path = full.slice(0, stop + 1);
  const grid = gridOf(state);
  const reveals = path.map((pos) => {
    unit.pos = pos;
    return reveal(state, unit.owner, grid.disc(pos, sightOf(state, unit)));
  });
  unit.moved = true;
  unit.rested = false;
  const events = [{
    k: 'move', id, owner: unit.owner, path, reveals, ambush: path.length < full.length,
  }];

  const tile = state.tiles[unit.pos];
  if (tile.ruin && !UNITS[unit.type].fly) events.push(...exploreRuin(state, unit));
  const city = cityAt(state, unit.pos);
  if (city && city.owner !== unit.owner) events.push(...capture(state, unit, city));
  return events;
}

function exploreRuin(state, unit) {
  delete state.tiles[unit.pos].ruin;
  const player = state.players[unit.owner];
  const kinds = unit.vet ? ['gold', 'map'] : ['gold', 'map', 'veteran'];
  const kind = pickOne(state, kinds);
  const event = { k: 'ruin', id: unit.id, owner: unit.owner, pos: unit.pos, kind };
  if (kind === 'gold') { player.gold += RULES.ruinGold; event.amount = RULES.ruinGold; }
  if (kind === 'veteran') promote(unit);
  if (kind === 'map') {
    event.fresh = reveal(state, unit.owner, gridOf(state).disc(unit.pos, RULES.ruinReveal));
  }
  return [event];
}

function promote(unit) {
  unit.vet = true;
  unit.max += RULES.veteranHp;
  unit.hp = unit.max;
}

// --------------------------------------------------------------- conquest

function capture(state, unit, city) {
  const from = city.owner;
  const player = state.players[unit.owner];
  const loot = from === NOBODY ? 0 : CITY.plunder * city.level;
  const fellCapital = city.capital;
  player.gold += loot;
  player.stats.captured += 1;
  if (from !== NOBODY) city.level = Math.max(1, city.level - 1);
  city.owner = unit.owner;
  city.hp = Math.round(wallsOf(city) / (from === NOBODY ? 1 : 3));
  city.struck = false;
  unit.moved = true;
  unit.attacked = true;
  const fresh = reveal(state, unit.owner, gridOf(state).disc(city.pos, CITY.sight));
  const events = [{
    k: 'capture', city: city.id, pos: city.pos, by: unit.owner, from, loot, fresh,
    capital: fellCapital,
  }];
  if (from !== NOBODY && fellCapital && city.founder === from) {
    events.push(...fall(state, from, unit.owner));
  }
  return events;
}

/** A kingdom dies with its capital: its army scatters, its towns go free. */
function fall(state, pid, by) {
  const player = state.players[pid];
  player.alive = false;
  const gone = unitsOf(state, pid).map((u) => u.id);
  state.units = state.units.filter((u) => u.owner !== pid);
  for (const c of citiesOf(state, pid)) {
    c.owner = NOBODY; c.level = 1; c.hp = 0; c.capital = false;
  }
  const events = [{ k: 'fall', pid, by, gone }];
  const alive = state.players.filter((p) => p.alive);
  const human = state.players.find((p) => !p.ai);
  if (alive.length === 1) state.over = { winner: alive[0].id };
  else if (human && !human.alive) state.over = { winner: by };
  if (state.over) events.push({ k: 'over', winner: state.over.winner });
  return events;
}

// ----------------------------------------------------------------- combat

export function attackOf(state, unit) {
  const { atkBonus } = FACTIONS[state.players[unit.owner].faction];
  return UNITS[unit.type].atk + (unit.vet ? RULES.veteranAtk : 0) + (atkBonus?.[unit.type] ?? 0);
}

/** A wounded unit fights worse, but never uselessly. */
const vigour = (hp, max) => 0.4 + 0.6 * (hp / max);

/** Everything a unit could strike from where it stands. */
export function targetsOf(state, unit, vis = visibleTo(state, unit.owner), from = unit.pos) {
  if (unit.attacked) return [];
  const grid = gridOf(state);
  const { range } = UNITS[unit.type];
  return grid.disc(from, range).filter((pos) => {
    if (!vis.has(pos)) return false;
    const other = unitAt(state, pos);
    if (other) return other.owner !== unit.owner;
    const city = cityAt(state, pos);
    return !!city && city.owner !== unit.owner && city.owner !== NOBODY && city.hp > 0;
  });
}

/**
 * What an attack will do. Combat has no dice: the panel shows this forecast
 * and the attack then does exactly this, so losing a unit is always a decision
 * and never bad luck.
 */
export function forecast(state, attacker, pos, from = attacker.pos) {
  const grid = gridOf(state);
  const magic = attacker.type === 'mage';
  const victim = unitAt(state, pos);
  const found = cityAt(state, pos);
  const city = found && found.owner !== attacker.owner && found.owner !== NOBODY ? found : null;
  const distance = grid.distance(from, pos);
  const atk = attackOf(state, attacker);
  const force = atk * vigour(attacker.hp, attacker.max);
  const scale = RULES.damageScale;
  const out = { damage: 0, walls: 0, counter: 0, splash: [], kills: false, dies: false };
  let raw;

  if (victim) {
    const { def, range } = UNITS[victim.type];
    const ground = magic || UNITS[victim.type].fly
      ? 1 : TERRAIN[state.tiles[pos].t].defense;
    const guard = def * vigour(victim.hp, victim.max) * ground;
    raw = Math.max(1, Math.round((force / (force + guard)) * atk * scale));
    if (city && city.hp > 0 && !magic) out.walls = Math.min(city.hp, Math.ceil(raw / 2));
    out.damage = Math.min(victim.hp, raw - out.walls);
    out.kills = out.damage >= victim.hp;
    if (!out.kills && distance <= range) {
      const left = def * vigour(victim.hp - out.damage, victim.max) * ground;
      out.counter = Math.round((left / (left + force)) * def * scale);
    }
  } else if (city) {
    const siege = attacker.type === 'infantry' ? RULES.siegeBonus : 1;
    const guard = CITY.wallDefense * vigour(city.hp, wallsOf(city));
    raw = Math.max(1, Math.round((force / (force + guard)) * atk * scale * siege));
    out.walls = Math.min(city.hp, raw);
    if (out.walls < city.hp && distance === 1) {
      const left = CITY.wallDefense * vigour(city.hp - out.walls, wallsOf(city));
      out.counter = Math.round((left / (left + force)) * CITY.wallDefense * scale * 0.7);
    }
  }
  out.counter = Math.min(out.counter, attacker.hp);
  out.dies = out.counter >= attacker.hp;

  if (magic || attacker.type === 'dragon') {
    for (const n of grid.near[pos]) {
      const other = unitAt(state, n);
      if (!other || other.owner === attacker.owner) continue;
      const shelter = cityAt(state, n);
      if (shelter && shelter.hp > 0) continue; // walls keep stray fire out
      const damage = Math.min(other.hp, Math.max(1, Math.floor(raw / 2)));
      out.splash.push({ id: other.id, damage });
    }
  }
  return out;
}

export function attack(state, id, pos) {
  const unit = unitById(state, id);
  const vis = visibleTo(state, unit.owner);
  if (!targetsOf(state, unit, vis).includes(pos)) return [];
  const plan = forecast(state, unit, pos);
  const victim = unitAt(state, pos);
  const city = cityAt(state, pos);
  const player = state.players[unit.owner];
  const dead = [];

  if (plan.walls) { city.hp -= plan.walls; city.struck = true; }
  if (victim) victim.hp -= plan.damage;
  for (const hit of plan.splash) unitById(state, hit.id).hp -= hit.damage;
  unit.hp -= plan.counter;
  unit.attacked = true;
  unit.moved = true;
  unit.rested = false;

  const event = {
    k: 'attack', id, owner: unit.owner, type: unit.type, from: unit.pos, pos,
    victim: victim ? victim.id : null, city: plan.walls ? city.id : null, ...plan, dead,
  };

  const slain = state.units.filter((u) => u.hp <= 0 && u !== unit);
  for (const u of slain) {
    dead.push(u.id);
    state.players[u.owner].stats.lost += 1;
    player.stats.kills += 1;
  }
  if (unit.hp <= 0) {
    dead.push(unit.id);
    player.stats.lost += 1;
    if (victim) { state.players[victim.owner].stats.kills += 1; victim.kills += 1; }
  } else if (slain.length) {
    unit.kills += slain.length;
    const { killHeal } = FACTIONS[player.faction];
    if (killHeal) {
      const healed = Math.min(unit.max - unit.hp, killHeal);
      if (healed) { unit.hp += healed; event.healed = healed; }
    }
    if (unit.type === 'knight' && plan.kills) { unit.attacked = false; event.again = true; }
    if (!unit.vet && unit.kills >= RULES.veteranKills) { promote(unit); event.veteran = unit.id; }
  }
  if (victim && victim.hp > 0 && !victim.vet && victim.kills >= RULES.veteranKills) {
    promote(victim); event.veteran = victim.id;
  }
  state.units = state.units.filter((u) => u.hp > 0);
  return [event];
}

// ---------------------------------------------------------------- economy

/** Why a unit cannot be trained here, or '' if it can. */
export function trainBlock(state, city, type) {
  const player = state.players[city.owner];
  if (city.level < UNITS[type].needs) return `${CITY.titles[UNITS[type].needs]} gerekir`;
  if (unitAt(state, city.pos)) return 'Şehirde yer yok';
  if (unitsOf(state, city.owner).length >= roomOf(state, city.owner)) return 'Ordu dolu';
  if (player.gold < costOf(state, city.owner, type)) return 'Altın yetmiyor';
  return '';
}

function spawn(state, owner, type, pos, ready) {
  const unit = {
    id: state.nextId, owner, type, pos, hp: UNITS[type].hp, max: UNITS[type].hp,
    moved: !ready, attacked: !ready, rested: false, kills: 0, vet: false,
  };
  state.nextId += 1;
  state.units.push(unit);
  return unit;
}

export function train(state, cityId, type) {
  const city = cityById(state, cityId);
  if (city.owner !== state.current || trainBlock(state, city, type)) return [];
  state.players[city.owner].gold -= costOf(state, city.owner, type);
  const unit = spawn(state, city.owner, type, city.pos, false);
  const fresh = reveal(state, city.owner, gridOf(state).disc(city.pos, sightOf(state, unit)));
  return [{ k: 'train', id: unit.id, owner: unit.owner, pos: city.pos, type, fresh }];
}

export function upgradeBlock(state, city) {
  if (city.level >= CITY.maxLevel) return 'En üst seviye';
  if (state.players[city.owner].gold < CITY.upgradeCost[city.level]) return 'Altın yetmiyor';
  return '';
}

export function upgrade(state, cityId) {
  const city = cityById(state, cityId);
  if (city.owner !== state.current || upgradeBlock(state, city)) return [];
  state.players[city.owner].gold -= CITY.upgradeCost[city.level];
  const before = wallsOf(city);
  city.level += 1;
  city.hp += wallsOf(city) - before;
  return [{ k: 'upgrade', city: city.id, owner: city.owner, pos: city.pos, level: city.level }];
}

// ------------------------------------------------------------------ turns

export function endTurn(state) {
  if (state.over) return [];
  let next = state.current;
  do {
    next += 1;
    if (next >= state.players.length) { next = 0; state.turn += 1; }
  } while (!state.players[next].alive);
  state.current = next;
  return beginTurn(state, next);
}

function beginTurn(state, pid) {
  const player = state.players[pid];
  const gold = incomeOf(state, pid);
  player.gold += gold;
  const heals = [];
  for (const u of unitsOf(state, pid)) {
    if (u.rested && u.hp < u.max) {
      const home = landOwner(state, u.pos) === pid;
      const amount = Math.min(u.max - u.hp, home ? RULES.healHome : RULES.healAway);
      u.hp += amount;
      heals.push({ id: u.id, amount });
    }
    u.moved = false;
    u.attacked = false;
    u.rested = true; // until it does something
  }
  for (const c of citiesOf(state, pid)) {
    if (!c.struck) c.hp = Math.min(wallsOf(c), c.hp + CITY.repair);
    c.struck = false;
  }
  return [{ k: 'turn', pid, gold, heals }];
}

// ------------------------------------------------------------------ setup

/**
 * @param options.factions  faction ids; the first one is the player's
 * @param options.allAi     let the computer play every side (for balancing)
 */
export function newGame({ factions, difficulty = 'normal', seed, allAi = false }) {
  const state = {
    v: 1, seed, rng: seed | 0, turn: 1, current: 0, difficulty, over: null, nextId: 1,
    R: 0, tiles: [], cities: [], units: [], players: [],
  };
  for (let k = 0; k < 5; k += 1) nextRandom(state); // small seeds start out alike
  const map = generateMap(state, factions.length);
  state.R = map.R;
  state.tiles = map.tiles;
  factions.forEach((faction, id) => {
    state.players.push({
      id, faction, ai: allAi || id > 0, alive: true, gold: RULES.startGold + id * RULES.lateGold,
      seen: state.tiles.map(() => 0), stats: { kills: 0, lost: 0, captured: 0 },
    });
    const city = {
      id: state.nextId, pos: map.capitals[id], name: FACTIONS[faction].cities[0],
      owner: id, founder: id, level: 1, hp: 0, capital: true, struck: false,
    };
    state.nextId += 1;
    city.hp = wallsOf(city);
    state.cities.push(city);
  });
  for (const v of map.villages) {
    state.cities.push({
      id: state.nextId, pos: v.pos, name: v.name, owner: NOBODY, founder: NOBODY,
      level: 1, hp: 0, capital: false, struck: false,
    });
    state.nextId += 1;
  }
  for (const p of state.players) {
    const home = map.capitals[p.id];
    const scout = spawn(state, p.id, 'infantry', home, true);
    scout.rested = true;
    reveal(state, p.id, gridOf(state).disc(home, 3));
    reveal(state, p.id, gridOf(state).disc(home, CITY.sight));
  }
  return state;
}

/** Units that still have something to do this turn. */
export function idleUnits(state, pid) {
  const vis = visibleTo(state, pid);
  return unitsOf(state, pid).filter((u) =>
    (!u.moved && !u.attacked) || targetsOf(state, u, vis).length > 0);
}
