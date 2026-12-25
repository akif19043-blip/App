import { describe, expect, it } from 'vitest';
import { AiInput } from '../src/game/ai';
import { AI, CHARACTER_IDS, type AttackId, type Difficulty } from '../src/game/config';
import type { Fighter } from '../src/game/fighter';
import { createFight, stepFight } from '../src/game/fight';
import { NO_INPUT, type Button, type InputFrame } from '../src/game/input';
import { createMatch, matchWinner, stepMatch } from '../src/game/match';
import { press } from './helpers';

/** Her çalıştırmada aynı sırayı veren rastgele sayı üreteci. */
function seeded(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const levels: Difficulty[] = ['easy', 'medium', 'hard'];

/** İki bilgisayarı oynatır; soldakinin kazandığı maç sayısını verir. */
function winsOf(left: Difficulty, right: Difficulty, matches: number): number {
  let wins = 0;
  for (let i = 0; i < matches; i++) {
    const match = createMatch();
    const a = new AiInput(match.fight, 0, left, seeded(i * 7 + 1));
    const b = new AiInput(match.fight, 1, right, seeded(i * 13 + 5));
    for (let frame = 0; match.phase !== 'matchEnd'; frame++) {
      if (frame > 60 * 60 * 12) throw new Error('Maç bitmiyor');
      stepMatch(match, [a.read(), b.read()]);
    }
    if (matchWinner(match) === 0) wins++;
  }
  return wins;
}

describe.each(levels)('%s rakip', (level) => {
  /** Oyuncu `act` karesinde bir tuşa basar. Rakibin bastığı tuşları kaydeder. */
  function recordAi(seed: number, act: number | null, button: Button): InputFrame[] {
    const fight = createFight();
    fight.fighters[0].x = -1.1;
    fight.fighters[1].x = 1.1;
    const ai = new AiInput(fight, 1, level, seeded(seed));
    return Array.from({ length: 120 }, (_, frame) => {
      const input = ai.read();
      // Rakip yerinde durur ki aradaki tek fark oyuncunun yaptığı olsun.
      stepFight(fight, [frame === act ? press(button) : NO_INPUT, NO_INPUT]);
      return input;
    });
  }

  it('oyuncunun yaptığını tepki süresi dolmadan fark etmez', () => {
    const act = 40;
    const delays: number[] = [];
    for (let seed = 0; seed < 200; seed++) {
      const calm = recordAi(seed, null, 'kick');
      const kicked = recordAi(seed, act, 'kick');
      const first = calm.findIndex((input, i) => JSON.stringify(input) !== JSON.stringify(kicked[i]));
      if (first >= 0) delays.push(first - act);
    }
    expect(delays.length).toBeGreaterThan(20); // Sonunda gerçekten tepki verir.
    expect(Math.min(...delays)).toBeGreaterThan(AI[level].reaction);
  });

  it('aynı anda iki zıt yöne basmaz', () => {
    const fight = createFight();
    const a = new AiInput(fight, 0, level, seeded(1));
    const b = new AiInput(fight, 1, level, seeded(2));
    for (let i = 0; i < 3000 && !fight.over; i++) {
      const inputs = [a.read(), b.read()] as const;
      for (const input of inputs) expect(input.left && input.right).toBe(false);
      stepFight(fight, inputs);
    }
  });

  it('duran oyuncuyu yener', () => {
    const match = createMatch();
    const ai = new AiInput(match.fight, 1, level, seeded(3));
    for (let i = 0; i < 60 * 60 * 5 && match.phase !== 'matchEnd'; i++) {
      stepMatch(match, [NO_INPUT, ai.read()]);
    }
    expect(matchWinner(match)).toBe(1);
  });
});

describe('rakibin kullandığı hareketler', () => {
  /** Yirmi maçta soldaki orta seviyeye değen ve onun blokladığı vuruşlar. */
  function landed(level: Difficulty) {
    const hits: Partial<Record<AttackId, number>> = {};
    const blocks: Partial<Record<AttackId, number>> = {};
    for (let seed = 0; seed < 20; seed++) {
      const match = createMatch();
      const a = new AiInput(match.fight, 0, 'medium', seeded(seed));
      const b = new AiInput(match.fight, 1, level, seeded(seed + 100));
      while (match.phase !== 'matchEnd') {
        stepMatch(match, [a.read(), b.read()]);
        for (const event of match.fight.events) {
          if (event.type !== 'hit') continue;
          // Değen vuruşlar bu seviyenin saldırısı, bloklananlar savunması.
          if (event.fighter === 0 && !event.blocked) hits[event.attack] = (hits[event.attack] ?? 0) + 1;
          if (event.fighter === 1 && event.blocked) blocks[event.attack] = (blocks[event.attack] ?? 0) + 1;
        }
      }
    }
    return { hits, blocks };
  }
  const [easy, medium, hard] = levels.map(landed);

  it.each([['easy', easy], ['medium', medium], ['hard', hard]] as const)('%s bütün hareketleri değdirir, yeni tekmeleri bloklar', (_level, { hits, blocks }) => {
    for (const id of ['punch', 'kick', 'lowKick', 'airKick', 'finisher', 'gale'] as const) expect(hits[id] ?? 0, id).toBeGreaterThan(0);
    for (const id of ['lowKick', 'airKick'] as const) expect(blocks[id] ?? 0, id).toBeGreaterThan(0);
  });

  it('zor seviye komboyu çok daha sık tamamlar', () => {
    expect(hard.hits.finisher).toBeGreaterThan(medium.hits.finisher! * 2);
  });
});

describe('zorluk', () => {
  it('insandan hızlı tepki veren seviye yok', () => {
    // İnsanın gördüğüne basması yaklaşık çeyrek saniye, yani 15 kare sürer.
    for (const level of levels) expect(AI[level].reaction).toBeGreaterThanOrEqual(15);
    expect(AI.easy.reaction).toBeGreaterThan(AI.medium.reaction);
    expect(AI.medium.reaction).toBeGreaterThan(AI.hard.reaction);
  });

  it('orta kolayı, zor ortayı çoğunlukla yener', () => {
    expect(winsOf('medium', 'easy', 40)).toBeGreaterThan(26);
    expect(winsOf('hard', 'medium', 40)).toBeGreaterThan(26);
  });
});

/** Rakibe olan mesafeye göre hangi tuşlara basacağını söyler. */
type Style = (frame: number, gap: number, forward: Button, me: Fighter) => Button[];

/** Yürüyüp `range` metrede duran ve hep aynı tuşlara basan oyuncu. */
const stopAndMash =
  (range: number, ...buttons: Button[]): Style =>
  (frame, gap, forward) =>
    gap > range ? [forward] : frame % 6 < 3 ? buttons : buttons.filter((button) => button === 'down');
/** İleri tuşunu hiç bırakmadan her `every` karede bir vuran oyuncu. */
const walkAndMash =
  (every: number, button: Button): Style =>
  (frame, _gap, forward) =>
    frame % every < 4 ? [forward, button] : [forward];

const KICKERS: [string, Style][] = [
  ['ileri basılı tutup tekmeleyen', walkAndMash(9, 'kick')],
  ['yaklaşıp durup tekmeleyen', stopAndMash(1.4, 'kick')],
  ['dibine girip tekmeleyen', stopAndMash(1.1, 'kick')],
  ['menzilin dışında bekleyip tekmeleyen', (frame, gap, forward) => (gap > 1.42 && gap <= 1.8 ? [] : stopAndMash(1.42, 'kick')(frame, gap, forward, null!))],
];
const OTHERS: [string, Style][] = [
  ['hep yumruk atan', stopAndMash(1.2, 'punch')],
  ['hep alçak tekme atan', stopAndMash(1.3, 'down', 'kick')],
  ['zıplayıp hep uçan tekme atan', (_frame, gap, forward, me) => (me.state !== 'jump' ? (gap > 1.6 ? [forward, 'up'] : ['up']) : me.vy < 0.03 && me.stateFrame % 6 < 3 ? ['kick'] : [])],
];

/** Bu oyuncu yüz maçın kaçını kazanır? Bütün dövüşçülerle, iki tarafta da farklı kişiyle oynar. */
function winRate(level: Difficulty, style: Style, matches = 60): number {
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

describe('hep aynı hareketi yapan oyuncu', () => {
  it.each(KICKERS)('%s kolayda kazanır; ortada ve zorda maçların yarısını geçemez', (_name, style) => {
    expect(winRate('easy', style)).toBeGreaterThan(80);
    expect(winRate('medium', style)).toBeLessThanOrEqual(50);
    expect(winRate('hard', style)).toBeLessThanOrEqual(50);
  });

  it.each(OTHERS)('%s ortada ve zorda maçların yarısını geçemez', (_name, style) => {
    expect(winRate('medium', style)).toBeLessThanOrEqual(50);
    expect(winRate('hard', style)).toBeLessThanOrEqual(50);
  });

  it('hareketlerini karıştıran, yalnızca tekmeye basandan daha çok kazanır', () => {
    const mixed: Style = (frame, gap, forward, me) =>
      stopAndMash(1.3, ...(Math.floor(frame / 40) % 2 ? (['down', 'kick'] as const) : (['kick'] as const)))(frame, gap, forward, me);
    expect(winRate('medium', mixed)).toBeGreaterThan(winRate('medium', stopAndMash(1.3, 'kick')) + 10);
  });

  it('kolay ve zor rakip alışmaz; zorlukları ilk ayarlandığı gibi kalır', () => {
    expect(AI.easy.habit).toBe(0);
    expect(AI.hard.habit).toBe(0);
  });
});
