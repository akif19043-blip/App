import { describe, expect, it } from 'vitest';
import { AI } from '../src/game/config';
import { comboMash, stopAndMash, walkAndMash, winRate, type Style } from './players';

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

const COMBOS: [string, Style][] = [
  ['dibinde duran', comboMash(1.1, 6)],
  ['hızlı basan', comboMash(1.3, 5)],
  ['uzaktan basan', comboMash(1.4, 6)],
  ['hep üstüne yürüyen', comboMash(9, 6, true)],
  ['yavaş basıp üstüne yürüyen', comboMash(9, 9, true)],
  ['her vuruşu zamanında basan', (frame, gap, forward, me) => (gap > 1.2 && me.state !== 'attack' ? [forward] : frame % 6 < 3 ? [me.attack === 'hook' ? 'kick' : 'punch'] : [])],
];
const GRABBERS: [string, Style][] = [
  ['hep tutan', stopAndMash(1, 'grab')],
  ['blokla yaklaşıp tutan', (frame, gap, forward) => (gap > 1.05 ? [forward] : frame % 40 < 3 ? ['grab'] : ['block'])],
];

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

  it.each(COMBOS)('kombo tuşlarına hiç durmadan basan (%s) ortada maçların yarısını geçemez', (_name, style) => {
    expect(winRate('medium', style)).toBeLessThanOrEqual(50);
  });

  it.each(GRABBERS)('%s ortada ve zorda maçların yarısını geçemez', (_name, style) => {
    expect(winRate('medium', style)).toBeLessThanOrEqual(50);
    expect(winRate('hard', style)).toBeLessThanOrEqual(50);
  });

  it('komboyu blokla ve tutmayla karıştıran ortada maçların çoğunu kazanır', () => {
    const mixed: Style = (frame, gap, forward, me) => {
      const part = Math.floor(frame / 90) % 4;
      if (part === 1) return ['block'];
      if (part === 2) return gap > 1 ? [forward] : frame % 12 < 3 ? ['grab'] : [];
      if (part === 3) return stopAndMash(1.3, 'down', 'kick')(frame, gap, forward, me);
      return comboMash(1.2, 6)(frame, gap, forward, me);
    };
    expect(winRate('medium', mixed)).toBeGreaterThan(60);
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
