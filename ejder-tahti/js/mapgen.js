/**
 * World generation.
 *
 * Capitals go on a ring first and the land is grown around them, because a
 * strategy map has to be fair before it is pretty: every kingdom gets the same
 * room, two villages of its own to claim, and a road to every city.
 */

import { gridFor } from './hex.js';
import { nextRandom, shuffle } from './rng.js';
import { VILLAGES, WORLD_RADIUS } from './data.js';

/** Smooth noise: random values per tile, blurred over the neighbours. */
function noise(holder, grid, passes) {
  let field = new Array(grid.size).fill(0);
  for (const i of grid.cells) field[i] = nextRandom(holder);
  for (let p = 0; p < passes; p += 1) {
    const next = field.slice();
    for (const i of grid.cells) {
      let sum = field[i] * 2;
      for (const n of grid.near[i]) sum += field[n];
      next[i] = sum / (grid.near[i].length + 2);
    }
    field = next;
  }
  // Blurring squeezes the range; rank the tiles so thresholds are exact shares.
  const order = grid.cells.slice().sort((a, b) => field[a] - field[b]);
  const ranked = new Array(grid.size).fill(0);
  order.forEach((i, k) => { ranked[i] = k / (order.length - 1); });
  return ranked;
}

function placeCapitals(holder, grid, count) {
  const ring = grid.cells.filter((i) => grid.distance(i, grid.index(0, 0)) === grid.R - 2);
  const angle = (i) => { const c = grid.center(i); return Math.atan2(c.z, c.x); };
  ring.sort((a, b) => angle(a) - angle(b));
  const start = nextRandom(holder) * ring.length;
  const seats = [];
  for (let k = 0; k < count; k += 1) {
    seats.push(ring[Math.floor(start + (k * ring.length) / count) % ring.length]);
  }
  return seats;
}

export function generateMap(holder, kingdoms) {
  const grid = gridFor(WORLD_RADIUS[kingdoms]);
  const { R } = grid;
  const middle = grid.index(0, 0);
  const capitals = placeCapitals(holder, grid, kingdoms);

  // Two villages in reach of each capital, then a few contested ones.
  const sites = capitals.slice();
  const roomFor = (i, gap) => sites.every((s) => grid.distance(s, i) >= gap);
  const villages = [];
  const claim = (i) => { sites.push(i); villages.push(i); };
  for (let round = 0; round < 2; round += 1) {
    for (const seat of capitals) {
      const options = shuffle(holder, grid.cells.filter((i) => {
        const d = grid.distance(i, seat);
        return d >= 3 && d <= 4 && grid.distance(i, middle) < R
          && capitals.every((c) => c === seat || grid.distance(i, c) > d);
      })).filter((i) => roomFor(i, 3));
      if (options.length) claim(options[0]);
    }
  }
  const contested = shuffle(holder, grid.cells.filter((i) => grid.distance(i, middle) < R));
  let extra = kingdoms;
  for (const i of contested) {
    if (!extra) break;
    if (roomFor(i, 3)) { claim(i); extra -= 1; }
  }

  // Terrain, from two independent noise fields.
  const height = noise(holder, grid, 2);
  const growth = noise(holder, grid, 1);
  const tiles = new Array(grid.size).fill(null);
  for (const i of grid.cells) {
    const rim = grid.distance(i, middle) === R;
    let t = 'plain';
    if (height[i] < (rim ? 0.42 : 0.1)) t = 'water';
    else if (height[i] > 0.86) t = 'mountain';
    else if (growth[i] > 0.7) t = 'forest';
    tiles[i] = { t, shade: Math.round(nextRandom(holder) * 100) / 100 };
  }

  for (const s of sites) {
    tiles[s].t = 'plain';
    // A settlement hemmed in by water or rock is one nobody can fight over.
    for (const n of grid.near[s]) {
      if (tiles[n].t === 'water' && nextRandom(holder) < 0.6) tiles[n].t = 'plain';
    }
  }
  for (const seat of capitals) {
    grid.near[seat].forEach((n) => { if (tiles[n].t !== 'forest') tiles[n].t = 'plain'; });
  }

  connect(grid, tiles, sites);

  // Ruins sit away from cities, in the parts nobody would otherwise visit.
  const ruinSpots = shuffle(holder, grid.cells.filter((i) =>
    tiles[i].t !== 'water' && sites.every((s) => grid.distance(s, i) >= 2)));
  const ruins = [];
  for (const i of ruinSpots) {
    if (ruins.length >= kingdoms + 1) break;
    if (ruins.every((r) => grid.distance(r, i) >= 4)) { ruins.push(i); tiles[i].ruin = true; }
  }

  const names = shuffle(holder, VILLAGES.slice());
  return {
    R, tiles, capitals,
    villages: villages.map((pos, k) => ({ pos, name: names[k % names.length] })),
  };
}

/**
 * Make every site reachable on horseback (no water, no mountain): cheapest
 * path from the first capital, levelling whatever stands in the way.
 */
function connect(grid, tiles, sites) {
  const price = (i) => ({ plain: 1, forest: 1, mountain: 6, water: 9 }[tiles[i].t]);
  for (const target of sites.slice(1)) {
    const best = new Map([[sites[0], 0]]);
    const prev = new Map();
    const open = [sites[0]];
    while (open.length) {
      open.sort((a, b) => best.get(b) - best.get(a));
      const i = open.pop();
      if (i === target) break;
      for (const n of grid.near[i]) {
        const cost = best.get(i) + price(n);
        if (cost < (best.get(n) ?? Infinity)) {
          best.set(n, cost); prev.set(n, i); open.push(n);
        }
      }
    }
    for (let i = target; i !== undefined; i = prev.get(i)) {
      if (tiles[i].t === 'water' || tiles[i].t === 'mountain') tiles[i].t = 'plain';
    }
  }
}

