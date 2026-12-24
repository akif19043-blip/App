/**
 * Balance check: let the AI play itself and count who wins.
 *
 *     node tools/simulate.mjs [games] [kingdoms]
 *
 * Without a second argument it plays 2, 3 and 4 kingdoms in turn; give one to
 * run the three side by side in separate processes.
 */
import { endTurn, newGame } from '../js/rules.js';
import { playTurn } from '../js/ai.js';
import { FACTION_ORDER, FACTIONS } from '../js/data.js';
import { shuffle } from '../js/rng.js';

const GAMES = Number(process.argv[2] ?? 60);
const LIMIT = 80;
const SIZES = process.argv[3] ? [Number(process.argv[3])] : [2, 3, 4];

for (const kingdoms of SIZES) {
  const wins = Object.fromEntries(FACTION_ORDER.map((f) => [f, 0]));
  const played = { ...wins };
  const seats = new Array(kingdoms).fill(0);
  const types = {};
  const lengths = [];
  let open = 0;
  let dragons = 0;
  let slowest = 0;
  for (let g = 0; g < GAMES; g += 1) {
    const factions = shuffle({ rng: g * 977 + 5 }, FACTION_ORDER.slice()).slice(0, kingdoms);
    const state = newGame({ factions, seed: g * 7919 + 13, allAi: true });
    factions.forEach((f) => { played[f] += 1; });
    let flew = false;
    while (!state.over && state.turn <= LIMIT) {
      const t0 = performance.now();
      for (const events of playTurn(state)) {
        for (const e of events) {
          if (e.k !== 'train') continue;
          types[e.type] = (types[e.type] ?? 0) + 1;
          flew ||= e.type === 'dragon';
        }
      }
      slowest = Math.max(slowest, performance.now() - t0);
      if (!state.over) endTurn(state);
    }
    dragons += flew;
    if (!state.over) { open += 1; continue; }
    wins[factions[state.over.winner]] += 1;
    seats[state.over.winner] += 1;
    lengths.push(state.turn);
  }
  lengths.sort((a, b) => a - b);
  console.log(`\n${kingdoms} kingdoms, ${GAMES} games: ${open} unfinished after ${LIMIT} turns`);
  console.log(`  turns: shortest ${lengths[0]}, median ${lengths[lengths.length >> 1]}, longest ${lengths.at(-1)}`);
  console.log('  wins:  ' + FACTION_ORDER.map((f) =>
    `${FACTIONS[f].name} ${Math.round((100 * wins[f]) / played[f])}%`).join(', '));
  console.log('  seats: ' + seats.join(' / ') + `   slowest AI turn ${slowest.toFixed(0)} ms`);
  console.log(`  units: ${JSON.stringify(types)}   games with a dragon: ${Math.round((100 * dragons) / GAMES)}%`);
}
