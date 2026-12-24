import { describe, expect, it } from 'vitest';
import { AiInput } from '../src/game/ai';
import { AI, type Difficulty } from '../src/game/config';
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

describe('kombo ve özel hareket', () => {
  /** Rakibin maç başına kaç kez son vuruşu ve özel hareketi değdirdiğini sayar. */
  function landed(level: Difficulty) {
    const count = { finisher: 0, special: 0 };
    for (let seed = 0; seed < 20; seed++) {
      const match = createMatch();
      const a = new AiInput(match.fight, 0, 'medium', seeded(seed));
      const b = new AiInput(match.fight, 1, level, seeded(seed + 100));
      while (match.phase !== 'matchEnd') {
        stepMatch(match, [a.read(), b.read()]);
        for (const event of match.fight.events) {
          if (event.type !== 'hit' || event.fighter !== 0 || event.blocked) continue;
          if (event.attack === 'finisher') count.finisher++;
          if (event.attack === 'gale') count.special++;
        }
      }
    }
    return count;
  }

  it('her seviye ikisini de kullanır, zor seviye komboyu çok daha sık tamamlar', () => {
    const [easy, medium, hard] = levels.map(landed);
    for (const { finisher, special } of [easy, medium, hard]) {
      expect(finisher).toBeGreaterThan(0);
      expect(special).toBeGreaterThan(0);
    }
    expect(hard.finisher).toBeGreaterThan(medium.finisher * 2);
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

  /** Telefonda ileri tuşunu bırakmadan aynı saldırıya asılan oyuncu. */
  function masherWins(level: Difficulty, attack: Button): number {
    let wins = 0;
    for (let seed = 0; seed < 40; seed++) {
      const match = createMatch();
      const ai = new AiInput(match.fight, 1, level, seeded(seed + 500));
      for (let frame = 0; match.phase !== 'matchEnd'; frame++) {
        const [me, rival] = match.fight.fighters;
        const forward: Button = rival.x > me.x ? 'right' : 'left';
        const buttons: Button[] = frame % 9 < 4 ? [forward, attack] : [forward];
        stepMatch(match, [press(...buttons), ai.read()]);
      }
      if (matchWinner(match) === 0) wins++;
    }
    return wins;
  }

  it('tek tuşa asılmak kolayda kazandırır, zorda garanti kazandırmaz', () => {
    expect(masherWins('easy', 'kick')).toBeGreaterThan(30);
    expect(masherWins('hard', 'kick')).toBeLessThan(24);
    expect(masherWins('hard', 'punch')).toBeLessThan(8);
  });
});
