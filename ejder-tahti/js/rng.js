/**
 * Seeded random numbers (mulberry32).
 *
 * The generator's whole state is one integer that lives in the game state, so
 * a saved game carries its future with it and a seed always gives one map.
 */

export function nextRandom(holder) {
  holder.rng = (holder.rng + 0x6D2B79F5) | 0;
  let t = holder.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const randomInt = (holder, n) => Math.floor(nextRandom(holder) * n);

export const pickOne = (holder, list) => list[randomInt(holder, list.length)];

export function shuffle(holder, list) {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = randomInt(holder, i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
