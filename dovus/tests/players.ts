import { AiInput } from '../src/game/ai';
import { CHARACTER_IDS, type Level } from '../src/game/config';
import type { Fighter } from '../src/game/fighter';
import type { Button } from '../src/game/input';
import { createMatch, matchWinner, stepMatch } from '../src/game/match';
import { press } from './helpers';

/** Her çalıştırmada aynı sırayı veren rastgele sayı üreteci. */
export function seeded(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Rakibe olan mesafeye göre hangi tuşlara basacağını söyler. */
export type Style = (frame: number, gap: number, forward: Button, me: Fighter) => Button[];

/** Yürüyüp `range` metrede duran ve hep aynı tuşlara basan oyuncu. */
export const stopAndMash =
  (range: number, ...buttons: Button[]): Style =>
  (frame, gap, forward) =>
    gap > range ? [forward] : frame % 6 < 3 ? buttons : buttons.filter((button) => button === 'down');
/** İleri tuşunu hiç bırakmadan her `every` karede bir vuran oyuncu. */
export const walkAndMash =
  (every: number, button: Button): Style =>
  (frame, _gap, forward) =>
    frame % every < 4 ? [forward, button] : [forward];

/** `range` metreye yürüyüp ileri zıplayan ve havadaki `at`. karede tekmeye basan oyuncu. Sınır verilmezse durmadan zıplar. */
export const jumpKick =
  (at: number, range = Infinity): Style =>
  (_frame, gap, forward, me) => {
    if (me.state === 'jump') return me.stateFrame + 1 === at ? ['kick'] : [];
    if (me.state === 'attack') return [];
    return gap > range ? [forward] : [forward, 'up'];
  };

/** `range` metreye yürüyüp her `every` karede vuruş tuşlarından rastgele birine basan oyuncu. */
export function randomMash(every: number, range: number): Style {
  const random = seeded(every);
  const buttons = ['punch', 'kick', 'block', 'special', 'grab'] as const;
  let button: Button = 'punch';
  return (frame, gap, forward) => {
    if (gap > range) return [forward];
    if (frame % every === 0) button = buttons[Math.floor(random() * buttons.length)];
    return frame % every < every * 0.6 ? [button] : [];
  };
}

/** Dövüşe bakmadan her `every` karede sıradaki kombo tuşuna basan oyuncu. */
export const comboMash =
  (range: number, every: number, walking = false): Style =>
  (frame, gap, forward) => {
    if (gap > range) return [forward];
    const button = (['punch', 'punch', 'kick'] as const)[Math.floor(frame / every) % 3];
    return [...(walking ? [forward] : []), ...(frame % every < 3 ? [button] : [])];
  };

/** Bu oyuncu yüz maçın kaçını kazanır? Bütün dövüşçülerle, iki tarafta da farklı kişiyle oynar. */
export function winRate(level: Level, style: Style, matches = 60): number {
  let wins = 0;
  for (let n = 0; n < matches; n++) {
    const mine = n % 6;
    const theirs = (mine + 1 + (Math.floor(n / 6) % 5)) % 6;
    const match = createMatch([CHARACTER_IDS[mine], CHARACTER_IDS[theirs]]);
    const ai = new AiInput(match.fight, 1, level, seeded(n * 31 + 500));
    for (let frame = 0; match.phase !== 'matchEnd'; frame++) {
      const [me, rival] = match.fight.fighters;
      const buttons = style(frame, Math.abs(rival.x - me.x), rival.x > me.x ? 'right' : 'left', me);
      stepMatch(match, [press(...buttons), ai.read()]);
    }
    if (matchWinner(match) === 0) wins++;
  }
  return (wins / matches) * 100;
}
