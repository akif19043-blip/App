import { describe, expect, it } from 'vitest';
import { AiInput } from '../src/game/ai';
import { AI, type AttackId, type Difficulty } from '../src/game/config';
import { createFight, stepFight } from '../src/game/fight';
import { NO_INPUT, type Button, type InputFrame } from '../src/game/input';
import { createMatch, matchWinner, stepMatch } from '../src/game/match';
import { press } from './helpers';
import { seeded } from './players';

const levels: Difficulty[] = ['easy', 'normal', 'medium', 'hard'];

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
  /** Kırk maçta soldaki orta seviyeye değen ve onun blokladığı vuruşlar. */
  function landed(level: Difficulty) {
    const hits: Partial<Record<AttackId, number>> = {};
    const blocks: Partial<Record<AttackId, number>> = {};
    for (let seed = 0; seed < 40; seed++) {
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
  const [easy, normal, medium, hard] = levels.map(landed);

  it.each([['easy', easy], ['normal', normal], ['medium', medium], ['hard', hard]] as const)('%s bütün hareketleri değdirir, yeni tekmeleri bloklar', (_level, { hits, blocks }) => {
    for (const id of ['punch', 'kick', 'lowKick', 'airKick', 'finisher', 'gale'] as const) expect(hits[id] ?? 0, id).toBeGreaterThan(0);
    for (const id of ['lowKick', 'airKick'] as const) expect(blocks[id] ?? 0, id).toBeGreaterThan(0);
  });

  it('zor seviye komboyu çok daha sık tamamlar', () => {
    expect(hard.hits.finisher).toBeGreaterThan(medium.hits.finisher! * 2);
  });
});

describe('rakibin tutması, atılması ve kurtulması', () => {
  /** Kırk maçta, maç başına: attığı, atıldığı, kurtulduğu ve bunun kendisine yapılan tutmalara oranı. */
  function moves(level: Difficulty) {
    const seen = { throw: 0, dash: 0, held: 0, part: 0 };
    for (let n = 0; n < 40; n++) {
      const match = createMatch();
      const a = new AiInput(match.fight, 0, 'medium', seeded(n + 40));
      const b = new AiInput(match.fight, 1, level, seeded(n + 900));
      while (match.phase !== 'matchEnd') {
        stepMatch(match, [a.read(), b.read()]);
        for (const { type, ...event } of match.fight.events as { type: string; fighter?: number }[]) {
          if ((type === 'throw' || type === 'dash') && event.fighter === 1) seen[type]++;
          if (type === 'seize' && event.fighter === 0) seen.held++;
          if (type === 'part' && event.fighter === 0) seen.part++;
        }
      }
    }
    return { throws: seen.throw / 40, dashes: seen.dash / 40, escapes: seen.part / seen.held };
  }
  const [easy, , medium, hard] = levels.map(moves);

  it('orta ve zor her maçta birkaç kez yapar, kolay çok az', () => {
    for (const { throws, dashes } of [medium, hard]) {
      expect(throws).toBeGreaterThan(1.5);
      expect(dashes).toBeGreaterThan(1.5);
    }
    expect(easy.throws).toBeLessThan(medium.throws * 0.7);
    expect(easy.dashes).toBeLessThan(medium.dashes * 0.7);
  });

  it('tutulunca seviyesine göre kurtulur; hiçbiri hep kurtulamaz', () => {
    expect(easy.escapes).toBeLessThan(0.25);
    expect(medium.escapes).toBeGreaterThan(easy.escapes);
    expect(hard.escapes).toBeGreaterThan(medium.escapes);
    expect(hard.escapes).toBeLessThan(0.75);
  });
});

describe('zorluk', () => {
  it('insandan hızlı tepki veren seviye yok', () => {
    // İnsanın gördüğüne basması yaklaşık çeyrek saniye, yani 15 kare sürer.
    for (const level of levels) expect(AI[level].reaction).toBeGreaterThanOrEqual(15);
    levels.slice(1).forEach((level, i) => expect(AI[level].reaction).toBeLessThan(AI[levels[i]].reaction));
  });

  it.each([['normal', 'easy'], ['medium', 'normal'], ['hard', 'medium']] as const)('%s, bir altındakini (%s) çoğunlukla yener', (level, below) => {
    expect(winsOf(level, below, 60)).toBeGreaterThan(36);
  });
});
