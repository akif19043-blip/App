import { describe, expect, it } from 'vitest';
import type { Level } from '../src/game/config';
import { comboMash, jumpKick, randomMash, stopAndMash, winRate, type Style } from './players';

const JUMPERS: [string, number[]][] = [
  ['erken', [1, 2, 3, 4]],
  ['orta', [8, 12, 16, 20]],
  ['geç', [25, 30, 36]],
];

describe('hep uçan tekme atan oyuncu', () => {
  it.each(JUMPERS)('ileri zıplayıp hep uçan tekme atan (%s basan) ortada ve zorda maçların yarısını geçemez', (_name, frames) => {
    for (const at of frames) {
      for (const range of [1.8, Infinity]) expect(winRate('medium', jumpKick(at, range), 30), `ortada ${at}. kare`).toBeLessThanOrEqual(50);
      expect(winRate('hard', jumpKick(at, 1.8), 30), `zorda ${at}. kare`).toBeLessThanOrEqual(50);
    }
  });

  it('uçan tekmeyi, tutmayı, bloğu ve komboyu karıştıran ortada maçların çoğunu kazanır', () => {
    const parts = [jumpKick(2, 1.8), comboMash(1.2, 6), stopAndMash(1, 'grab'), stopAndMash(1.3, 'down', 'kick')];
    const mixed: Style = (frame, gap, forward, me) => {
      const part = Math.floor(frame / 90) % 5;
      return part === 4 ? ['block'] : parts[part](frame, gap, forward, me);
    };
    expect(winRate('medium', mixed)).toBeGreaterThan(60);
  });
});

describe('tuşlara rastgele basan oyuncu', () => {
  // Herkes rakibine aynı uzaklıkta durmaz: tek bir uzaklık, tek bir vuruşun menziline bağlı kalır.
  const STANDS = [1.1, 1.25, 1.4, 1.55];
  const average = (level: Level, every: number, matches: number) =>
    STANDS.reduce((sum, range) => sum + winRate(level, randomMash(every, range), matches), 0) / STANDS.length;

  it.each([8, 14, 22])('tuşlara rastgele basan (%i karede bir) normalde maçların %%30-75 kadarını kazanır', (every) => {
    const rate = average('normal', every, 45);
    expect(rate).toBeGreaterThanOrEqual(30);
    expect(rate).toBeLessThanOrEqual(75);
    expect(average('easy', every, 18)).toBeGreaterThan(rate + 15);
    expect(average('medium', every, 18)).toBeLessThan(rate - 10);
  });
});
