/**
 * What survives closing the page: the game in progress, the settings and the
 * record. Storage can be missing or full (private tabs, embedded pages), so
 * every access is guarded and the game simply goes on without it.
 */

const KEY = { game: 'ejder-tahti.oyun.v1', settings: 'ejder-tahti.ayarlar.v1', record: 'ejder-tahti.kayit.v1' };

function read(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch (err) { return null; }
}
function write(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch (err) { /* playing on without saving */ }
}

let current = null;

export const saves = {
  loadGame() {
    const state = current ?? read(KEY.game);
    return state?.v === 1 && Array.isArray(state.units) && !state.over ? state : null;
  },
  /** Kept as text: the live state goes on changing after this. */
  storeGame(state) {
    current = state ? JSON.parse(JSON.stringify(state)) : null;
    write(KEY.game, current);
  },
  settings: { sfx: true, music: true, fast: false, ...read(KEY.settings) },
  storeSettings() { write(KEY.settings, saves.settings); },
  record: { played: 0, won: 0, best: {}, ...read(KEY.record) },
  /** Count a finished game; true if it is the quickest win on this difficulty. */
  finish(won, difficulty, turns) {
    const { record } = saves;
    record.played += 1;
    let best = false;
    if (won) {
      record.won += 1;
      if (!record.best[difficulty] || turns < record.best[difficulty]) {
        record.best[difficulty] = turns;
        best = true;
      }
    }
    write(KEY.record, record);
    return best;
  },
};
