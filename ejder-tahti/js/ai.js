/**
 * The rival kingdoms.
 *
 * The AI plays through the same actions as the player and sees only what its
 * own units and cities see: it scouts, forgets nothing it has explored, and can
 * be ambushed. Difficulty changes its income and how often it blunders, not
 * the rules.
 *
 * `playTurn` is a generator. It yields after every action so the board can
 * animate it before the next decision is made.
 */

import { CITY, UNITS } from './data.js';
import { nextRandom } from './rng.js';
import {
  NOBODY, attack, citiesOf, cityAt, costOf, forecast, gridOf, incomeOf, landOwner,
  moveUnit, reach, roomOf, stepCost, targetsOf, train, trainBlock, unitAt,
  unitById, unitsOf, upgrade, upgradeBlock, visibleTo, wallsOf,
} from './rules.js';

const worth = (unit) => UNITS[unit.type].cost / unit.max;

/** Distance in moves from `start` to everywhere, ignoring other units. */
function flood(state, unit, start) {
  const grid = gridOf(state);
  const { seen } = state.players[unit.owner];
  const best = new Map([[start, 0]]);
  const open = [start];
  while (open.length) {
    open.sort((a, b) => best.get(b) - best.get(a));
    const i = open.pop();
    for (const n of grid.near[i]) {
      if (!seen[n]) continue;
      const cost = best.get(i) + stepCost(state, unit, n);
      if (cost < (best.get(n) ?? Infinity)) { best.set(n, cost); open.push(n); }
    }
  }
  return best;
}

/** Rough damage a tile could take next turn from the enemies in sight. */
function dangerMap(state, pid, vis) {
  const grid = gridOf(state);
  const danger = new Map();
  for (const u of state.units) {
    if (u.owner === pid || !vis.has(u.pos)) continue;
    const spec = UNITS[u.type];
    for (const i of grid.disc(u.pos, spec.move + spec.range)) {
      danger.set(i, (danger.get(i) ?? 0) + spec.atk * 2 * (u.hp / u.max));
    }
  }
  return danger;
}

/** Places worth walking to, with how much each is wanted. */
function objectives(state, pid, vis) {
  const grid = gridOf(state);
  const { seen } = state.players[pid];
  const mine = unitsOf(state, pid);
  const list = [];
  const strength = mine.reduce((s, u) => s + costOf(state, pid, u.type) * (u.hp / u.max), 0);
  // Marching on a city with one squad only feeds it.
  const ready = mine.length >= 4 && strength >= 150;

  for (const c of state.cities) {
    if (!seen[c.pos] || c.owner === pid) continue;
    if (c.owner === NOBODY) list.push({ pos: c.pos, want: 14, land: true, limit: 1 });
    else {
      const holder = state.players[c.owner];
      const theirs = state.units.filter((u) => u.owner === c.owner && vis.has(u.pos)
        && grid.distance(u.pos, c.pos) <= 3).length;
      let want = ready ? 11 : 4;
      if (c.capital && c.founder === c.owner) want += 4;
      want += 5 * (1 - c.hp / Math.max(1, wallsOf(c)));
      want -= theirs * 0.6;
      if (!holder.alive) want = 0;
      list.push({ pos: c.pos, want, siege: true, limit: 9 });
    }
  }
  for (const c of citiesOf(state, pid)) {
    const near = state.units.filter((u) => u.owner !== pid && vis.has(u.pos)
      && grid.distance(u.pos, c.pos) <= 3).length;
    if (near) list.push({ pos: c.pos, want: 9 + near * 2 + (c.capital ? 6 : 0), limit: near + 1 });
  }
  for (const i of grid.cells) {
    if (!seen[i]) continue;
    if (state.tiles[i].ruin) list.push({ pos: i, want: 9, land: true, limit: 1 });
    else if (state.tiles[i].t !== 'water' && grid.near[i].some((n) => !seen[n])) {
      list.push({ pos: i, want: 5, limit: 1, scout: true });
    }
  }
  return list;
}

function chooseGoal(state, unit, goals, taken) {
  const field = flood(state, unit, unit.pos);
  let best = null;
  for (const goal of goals) {
    if (goal.land && UNITS[unit.type].fly) continue;
    if ((taken.get(goal.pos) ?? 0) >= goal.limit) continue;
    const far = field.get(goal.pos);
    if (far === undefined || far === Infinity) continue;
    const score = goal.want / (1 + far / UNITS[unit.type].move);
    if (!best || score > best.score) best = { goal, score };
  }
  if (!best) return null;
  taken.set(best.goal.pos, (taken.get(best.goal.pos) ?? 0) + 1);
  return best.goal;
}

/** Best place to stand and thing to hit, all scored in gold. */
function bestAction(state, unit, goal, vis, danger, clumsy) {
  const grid = gridOf(state);
  const moves = reach(state, unit, vis);
  const field = goal ? flood(state, unit, goal.pos) : null;
  const spots = [unit.pos, ...moves.keys()];
  const value = worth(unit);
  const spec = UNITS[unit.type];
  let best = null;

  for (const spot of spots) {
    let place = 0;
    const city = cityAt(state, spot);
    if (city && city.owner !== unit.owner) {
      place += city.owner === NOBODY ? 130 : 260 + (city.capital ? 500 : 0);
    } else if (!spec.fly && state.tiles[spot].ruin) place += 55;
    if (field) {
      const far = field.get(spot);
      if (far !== undefined) place -= far * 7;
      else place -= 60;
    }
    const cover = stepCost(state, { ...unit, type: 'infantry' }, spot) > 1 ? 0.75 : 1;
    const expected = (danger.get(spot) ?? 0) * cover;
    // Being hit costs something; being killed costs everything.
    place -= Math.min(expected, unit.hp) * value * (expected >= unit.hp ? 0.7 : 0.3);
    if (unit.hp < unit.max * 0.45 && landOwner(state, spot) === unit.owner) place += 14;
    if (city && city.owner === unit.owner && danger.has(spot)) place += spec.def * 8;

    const consider = (score, target) => {
      const jitter = clumsy ? (nextRandom(state) - 0.5) * clumsy : 0;
      if (!best || score + jitter > best.score) best = { score: score + jitter, spot, target };
    };
    consider(place, null);
    if (unit.attacked || (city && city.owner !== unit.owner)) continue;
    for (const target of targetsOf(state, unit, vis, spot)) {
      const plan = forecast(state, unit, target, spot);
      const victim = unitAt(state, target);
      let gain = 0;
      if (victim) gain += plan.damage * worth(victim) + (plan.kills ? 30 : 0);
      if (plan.walls) {
        const held = cityAt(state, target);
        gain += plan.walls * (held.capital ? 5 : 3.6);
        if (held.hp - plan.walls <= 0) gain += 35;
      }
      for (const hit of plan.splash) gain += hit.damage * worth(unitById(state, hit.id));
      gain -= plan.counter * value * 0.8 + (plan.dies ? 40 : 0);
      // The dead do not hit back next turn.
      if (plan.kills) gain += UNITS[victim.type].atk * 3;
      if (grid.distance(spot, target) > 1) gain += 4;
      consider(place + gain, target);
    }
  }
  return best;
}

function* command(state, pid, clumsy) {
  const vis = visibleTo(state, pid);
  const goals = objectives(state, pid, vis);
  const taken = new Map();
  // Shooters soften the target before anyone has to stand next to it.
  const order = { mage: 0, archer: 1, dragon: 2, knight: 3, infantry: 4 };
  const roster = unitsOf(state, pid)
    .sort((a, b) => order[a.type] - order[b.type] || b.hp - a.hp)
    .map((u) => u.id);

  for (const id of roster) {
    for (let again = 0; again < 4; again += 1) {
      const unit = unitById(state, id);
      if (!unit || state.over || (unit.moved && unit.attacked)) break;
      const now = visibleTo(state, pid);
      const danger = dangerMap(state, pid, now);
      const goal = unit.moved ? null : chooseGoal(state, unit, goals, taken);
      const plan = bestAction(state, unit, goal, now, danger, clumsy);
      if (!plan) break;
      let acted = false;
      if (plan.spot !== unit.pos) {
        const events = moveUnit(state, id, plan.spot);
        if (events.length) { acted = true; yield events; }
      }
      const still = unitById(state, id);
      if (!still || state.over) break;
      if (plan.target !== null && !still.attacked) {
        const events = attack(state, id, plan.target);
        if (events.length) { acted = true; yield events; }
      }
      if (!acted) break;
    }
  }
}

function* spend(state, pid, clumsy) {
  const player = state.players[pid];
  const grid = gridOf(state);
  const vis = visibleTo(state, pid);
  const foes = state.units.filter((u) => u.owner !== pid && vis.has(u.pos));
  const pressure = (c) => foes.filter((u) => grid.distance(u.pos, c.pos) <= 3).length;

  for (let guard = 0; guard < 12; guard += 1) {
    const cities = citiesOf(state, pid).sort((a, b) =>
      pressure(b) - pressure(a) || Number(b.capital) - Number(a.capital));
    const army = unitsOf(state, pid);
    const count = (type) => army.filter((u) => u.type === type).length;
    const threatened = cities.some((c) => pressure(c) > 0);
    const enough = army.length >= Math.min(roomOf(state, pid), cities.length + 2);

    // Invest once the ground is held; an empty kingdom has nothing to protect it.
    if (!threatened || enough) {
      const next = cities
        .filter((c) => c.level < CITY.maxLevel)
        .sort((a, b) => Number(b.capital) - Number(a.capital) || b.level - a.level)[0];
      if (next && enough && !(clumsy && nextRandom(state) < 0.5)) {
        if (!upgradeBlock(state, next)) { yield upgrade(state, next.id); continue; }
        const short = CITY.upgradeCost[next.level] - player.gold;
        if (!threatened && short <= incomeOf(state, pid) * 2) return; // save for it
      }
    }

    const wish = [];
    const hurry = threatened;
    if (!hurry && count('dragon') < 2) wish.push(['dragon', 3 - count('dragon')]);
    wish.push(['mage', 1.6 - count('mage') * 0.5]);
    wish.push(['knight', 1.7 - count('knight') * 0.4]);
    wish.push(['archer', 1.3 - count('archer') * 0.35]);
    wish.push(['infantry', 1.5 - count('infantry') * 0.3]);
    wish.sort((a, b) => b[1] - a[1]);

    let bought = false;
    for (const city of cities) {
      for (const [type] of wish) {
        if (trainBlock(state, city, type)) continue;
        yield train(state, city.id, type);
        bought = true;
        break;
      }
      if (bought) break;
    }
    if (!bought) return;
  }
}

export function* playTurn(state) {
  const pid = state.current;
  const clumsy = state.difficulty === 'easy' ? 34 : 0;
  yield* command(state, pid, clumsy);
  if (!state.over) yield* spend(state, pid, clumsy);
}
