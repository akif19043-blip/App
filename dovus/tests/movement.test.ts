import { describe, expect, it } from 'vitest';
import { ARENA, BODY, FIGHTER } from '../src/game/config';
import { fightAt, run } from './helpers';

const GAP = BODY.halfWidth * 2;

describe('hareket', () => {
  it('ileri yürüme geri yürümeden hızlıdır', () => {
    const fight = fightAt(4);
    run(fight, 10, ['right'], ['right']);
    expect(fight.fighters[0].x).toBeCloseTo(-2 + 10 * FIGHTER.walkForward);
    expect(fight.fighters[1].x).toBeCloseTo(2 + 10 * FIGHTER.walkBack);
    run(fight, 1);
    expect(fight.fighters[0].state).toBe('idle');
  });

  it('zıplar ve yere iner', () => {
    const fight = fightAt(4);
    run(fight, 1, ['up']);
    let peak = 0;
    for (let i = 0; i < 60; i++) {
      run(fight, 1);
      peak = Math.max(peak, fight.fighters[0].y);
    }
    expect(peak).toBeGreaterThan(BODY.standHeight - BODY.airBottom);
    expect(fight.fighters[0].y).toBe(0);
    expect(fight.fighters[0].state).toBe('idle');
  });

  it('yürüyen karakterler iç içe geçmez', () => {
    const fight = fightAt(2);
    for (let i = 0; i < 120; i++) {
      run(fight, 1, ['right'], ['left']);
      expect(fight.fighters[1].x - fight.fighters[0].x).toBeGreaterThanOrEqual(GAP - 1e-9);
    }
  });

  it('arenadan çıkmaz, duvarda da iç içe geçmez', () => {
    const fight = fightAt(2);
    run(fight, 600, ['right'], ['right']);
    expect(fight.fighters[1].x).toBeCloseTo(ARENA.halfWidth);
    expect(fight.fighters[0].x).toBeCloseTo(ARENA.halfWidth - GAP);
  });

  it('dibindeki rakibin üstünden atlayınca ikisi de birbirine döner', () => {
    const fight = fightAt(GAP);
    run(fight, 1, ['up', 'right']);
    run(fight, 60);
    const [a, b] = fight.fighters;
    expect(a.x).toBeGreaterThan(b.x);
    expect(a.x - b.x).toBeGreaterThanOrEqual(GAP - 1e-9);
    expect([a.facing, b.facing]).toEqual([-1, 1]);
  });

  it('köşedeki rakibin üstüne inince iç içe kalmaz', () => {
    const fight = fightAt(2);
    fight.fighters[1].x = ARENA.halfWidth;
    fight.fighters[0].x = ARENA.halfWidth - 2;
    run(fight, 1, ['up', 'right']);
    run(fight, 80);
    const [a, b] = fight.fighters;
    expect(Math.abs(a.x - b.x)).toBeGreaterThanOrEqual(GAP - 1e-9);
    expect(Math.max(a.x, b.x)).toBeLessThanOrEqual(ARENA.halfWidth);
  });
});
