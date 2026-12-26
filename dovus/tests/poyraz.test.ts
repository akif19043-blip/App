import { describe, expect, it } from 'vitest';
import { ATTACKS, FIGHTER } from '../src/game/config';
import { duel as duelOf, FULL, lost, play, total } from './duel';
import { run } from './helpers';

const duel = (distance: number, side?: 0 | 1) => duelOf('poyraz', distance, 'derya', side);
const between = ({ fighters }: ReturnType<typeof duel>) => Math.abs(fighters[1].x - fighters[0].x);

describe('Çeken Rüzgâr', () => {
  it.each([0, 1] as const)('%i. taraftan uzaktakini dibine çeker, hemen ardından yumruk yetişir', (side) => {
    const fight = duel(2.9, side);
    const [ahead] = side === 0 ? ['right' as const] : ['left' as const];
    const both = (...mine: Parameters<typeof run>[2][]) => (side === 0 ? mine : [[], ...mine]) as [never, never?];
    run(fight, 1, ...both([ahead, 'special'] as never));
    run(fight, total('pull') + ATTACKS.pull.freeze - 1);
    expect(fight.fighters[1 - side].health).toBe(FULL - ATTACKS.pull.damage);
    expect(between(fight)).toBeLessThan(1.3);
    run(fight, 1, ...both(['punch'] as never));
    run(fight, ATTACKS.punch.startup + 2);
    expect(fight.fighters[1 - side].health).toBe(FULL - ATTACKS.pull.damage - ATTACKS.punch.damage);
  });

  it('kimse kimsenin içinden geçmez', () => {
    const fight = duel(1.1);
    play(fight, ['right', 'special'], total('pull'));
    expect(fight.fighters[1].x - fight.fighters[0].x).toBeGreaterThan(0.55);
  });

  it('üstünden zıplanır; bloklayan az çekilir', () => {
    const jumped = duel(2.6);
    play(jumped, ['right', 'special'], total('pull'), (i) => (i > 2 && i < 6 ? ['up'] : []));
    expect(lost(jumped)).toBe(0);
    const blocked = duel(2.6);
    play(blocked, ['right', 'special'], total('pull') + 10, () => ['block']);
    expect(lost(blocked)).toBeLessThan(ATTACKS.pull.damage / 2);
    expect(between(blocked)).toBeGreaterThan(1.6);
  });
});

describe('Süzülüş', () => {
  it('geriye kayar, yere değmeden iner', () => {
    const fight = duel(1.4);
    const { x } = fight.fighters[0];
    play(fight, ['left', 'special'], total('drift'));
    expect(x - fight.fighters[0].x).toBeCloseTo(-ATTACKS.drift.lunge, 1);
  });

  it('başladıktan sonra vuruşlar ve tutma içinden geçer', () => {
    for (const button of ['punch', 'kick', 'grab'] as const) {
      const fight = duel(1);
      const [from] = ATTACKS.drift.evades!;
      run(fight, 1, [], [button]);
      run(fight, ATTACKS[button].startup - from - 2);
      play(fight, ['left', 'special'], 20);
      expect(fight.fighters[0].health, button).toBe(FULL);
      expect(fight.fighters[0].state, button).not.toBe('held');
    }
  });

  it('bıraktığı esinti peşinden geleni iter', () => {
    const fight = duel(1.6);
    play(fight, ['left', 'special'], 40, () => ['left']);
    expect(lost(fight)).toBe(ATTACKS.drift.damage);
    expect(between(fight)).toBeGreaterThan(2.5);
  });

  it('duvarın dibinde dışarı çıkmaz', () => {
    const fight = duel(2);
    fight.fighters[0].x = -4.8;
    play(fight, ['left', 'special'], total('drift'));
    expect(fight.fighters[0].x).toBeGreaterThanOrEqual(-5);
  });
});

describe('Hortum', () => {
  const { startup, projectile, lifts } = ATTACKS.twister;
  const burst = startup + projectile!.delay!;

  it('rakibi havaya kaldırır; vurulmazsa sırtüstü iner ve kalkar', () => {
    const fight = duel(3);
    play(fight, ['down', 'special'], burst + 2);
    expect(fight.fighters[1].state).toBe('aloft');
    let top = 0;
    let frames = 0;
    for (; fight.fighters[1].state === 'aloft' && frames < 100; frames++) {
      run(fight, 1, [], ['punch']);
      top = Math.max(top, fight.fighters[1].y);
    }
    expect(top).toBeGreaterThan(1.2);
    expect(frames).toBeGreaterThan(2 * (lifts! / FIGHTER.gravity) - 4);
    expect(fight.fighters[1].state).toBe('knockdown');
    expect(lost(fight)).toBe(ATTACKS.twister.damage);
    run(fight, FIGHTER.downFrames + FIGHTER.riseFrames);
    expect(fight.fighters[1].state).toBe('idle');
  });

  it('Poyraz inerken vurabilir; vuruş kombodan sayılır', () => {
    const caught = [...Array(40).keys()].filter((wait) => {
      const fight = duel(1.2);
      play(fight, ['down', 'special'], burst + 2 + wait);
      const seen = play(fight, ['kick'], 60);
      expect(fight.fighters[1].y).toBe(0);
      return seen.some((event) => event.type === 'hit' && event.attack === 'kick' && event.combo === 2);
    });
    // Zamanlaması kolay olmasın ama imkânsız da olmasın.
    expect(caught.length).toBeGreaterThanOrEqual(8);
    expect(caught.length).toBeLessThanOrEqual(20);
  });

  it('yer tozuyunca yürüyen veya bloklayan havaya kalkmaz', () => {
    for (const way of ['left', 'right', 'block'] as const) {
      const fight = duel(2.8);
      play(fight, ['down', 'special'], burst + 20, (i) => (i > startup + 4 ? [way] : []));
      expect(fight.fighters[1].y, way).toBe(0);
      expect(lost(fight), way).toBeLessThan(ATTACKS.twister.damage / 2);
    }
  });
});

describe('Fırdöndü', () => {
  it('değen tekmeden sonra ikinci tekme de değer ve uzağa savurur', () => {
    for (const distance of [0.9, 1.2, 1.4]) {
      const fight = duel(distance);
      play(fight, ['kick'], 12);
      const seen = play(fight, ['kick'], 30);
      expect(seen, `${distance} metreden`).toContainEqual(expect.objectContaining({ type: 'hit', attack: 'whirlkick', combo: 2 }));
      expect(lost(fight)).toBe(ATTACKS.kick.damage + ATTACKS.whirlkick.damage);
      run(fight, 30);
      expect(between(fight)).toBeGreaterThan(2);
    }
  });

  it('başkası aynı tuşlarla yapamaz', () => {
    const fight = duelOf('kor', 1.2);
    play(fight, ['kick'], 12);
    const seen = play(fight, ['kick'], 30);
    expect(seen.some((event) => event.type === 'hit' && event.combo > 1)).toBe(false);
  });
});
