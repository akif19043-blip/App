import { describe, expect, it } from 'vitest';
import { AI, CHARACTER_IDS, TOURNAMENT } from '../src/game/config';
import { createTournament, isWon, nextRival, readTournament, record } from '../src/game/tournament';
import { comboMash, jumpKick, seeded, stopAndMash, winRate, type Style } from './players';

describe.each(CHARACTER_IDS)('%s ile turnuva', (fighter) => {
  it('öbür beş dövüşçü birer kez gelir, zorluk sırası değişmez', () => {
    let cup = createTournament(fighter, seeded(4));
    const met: string[] = [];
    while (!isWon(cup)) {
      const { id, level } = nextRival(cup);
      expect(level).toBe(TOURNAMENT[met.length]);
      met.push(id);
      cup = record(cup, true);
    }
    expect([...met, fighter].sort()).toEqual([...CHARACTER_IDS].sort());
    expect(met).toHaveLength(5);
  });
});

describe('turnuva', () => {
  it('kaybeden aynı rakiple yeniden dövüşür', () => {
    const cup = record(createTournament('kor'), true);
    const again = record(cup, false);
    expect(again.beaten).toBe(1);
    expect(nextRival(again)).toEqual(nextRival(cup));
  });

  it('bitince daha fazla ilerlemez', () => {
    let cup = createTournament('ayaz');
    for (let i = 0; i < 9; i++) cup = record(cup, true);
    expect(cup.beaten).toBe(5);
    expect(nextRival(cup).id).toBe(cup.rivals[4]);
  });

  it('rakiplerin sırası her seferinde aynı değildir', () => {
    const orders = new Set(Array.from({ length: 20 }, (_, i) => createTournament('kor', seeded(i)).rivals.join()));
    expect(orders.size).toBeGreaterThan(10);
  });

  it('kaydedilen geri okunur, bozuk kayıt yok sayılır', () => {
    const cup = record(record(createTournament('derya'), true), true);
    expect(readTournament(JSON.parse(JSON.stringify(cup)))).toEqual(cup);
    const { rivals } = cup;
    const broken = [null, 3, [], {}, { ...cup, fighter: 'biri' }, { ...cup, rivals: rivals.slice(1) }, { ...cup, rivals: [...rivals.slice(1), 'derya'] }, { ...cup, rivals: [...rivals.slice(1), rivals[1]] }, { ...cup, beaten: 6 }, { ...cup, beaten: -1 }, { ...cup, beaten: 1.5 }, { ...cup, beaten: '2' }];
    for (const value of broken) expect(readTournament(value), JSON.stringify(value)).toBeNull();
  });
});

describe('turnuvanın zorluğu', () => {
  const mixed: Style = (frame, gap, forward, me) => {
    const parts = [jumpKick(2, 1.8), comboMash(1.2, 6), stopAndMash(1, 'grab'), stopAndMash(1.3, 'down', 'kick')];
    const part = Math.floor(frame / 90) % 5;
    return part === 4 ? ['block'] : parts[part](frame, gap, forward, me);
  };

  it('hareketlerini karıştıran oyuncu her rakipte bir öncekinden az kazanır', () => {
    const [medium, expert, champion] = TOURNAMENT.slice(2).map((level) => winRate(level, mixed));
    expect(winRate('normal', mixed)).toBeGreaterThan(medium);
    expect(medium).toBeGreaterThan(expert + 10);
    expect(expert).toBeGreaterThan(champion + 10);
  });

  it.each(['expert', 'champion'] as const)('%s ezbere oynayana yenilmez', (level) => {
    for (const style of [comboMash(1.3, 5), comboMash(1.4, 6), comboMash(9, 9, true), stopAndMash(1.4, 'kick'), jumpKick(2, 1.8)]) {
      expect(winRate(level, style)).toBeLessThanOrEqual(50);
    }
  });

  it('şampiyon, zor gibidir; yalnızca ezberi de öğrenir', () => {
    expect({ ...AI.champion, habit: 0 }).toEqual(AI.hard);
    expect(AI.champion.habit).toBeGreaterThan(0.5);
  });
});
