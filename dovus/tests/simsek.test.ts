import { describe, expect, it } from 'vitest';
import { ARENA, ATTACKS, type CharacterId } from '../src/game/config';
import { duel as duelOf, FULL, lost, play, total } from './duel';
import { run } from './helpers';

const duel = (distance: number, rival: CharacterId = 'poyraz') => duelOf('simsek', distance, rival);

describe('Göz Kırpma', () => {
  const { startup, active, recovery, blockStun, damage, behind } = ATTACKS.blink;

  it('rakibin arkasında belirir ve vurur', () => {
    for (const distance of [0.8, 2, 3.6]) {
      const fight = duel(distance);
      const seen = play(fight, ['right', 'special'], total('blink'));
      const [me, rival] = fight.fighters;
      expect(seen, `${distance} metre`).toContainEqual(expect.objectContaining({ type: 'blink', fighter: 0 }));
      expect(me.x).toBeGreaterThan(rival.x);
      expect(me.facing).toBe(-1);
      expect(lost(fight)).toBe(damage);
    }
  });

  it('kaybolurken atılan içinden geçer', () => {
    const fight = duel(1);
    run(fight, 1, [], ['punch']);
    play(fight, ['right', 'special'], total('blink'));
    expect(fight.fighters[0].health).toBe(FULL);
  });

  it('çok uzaktakinin önüne kadar gelir, duvara dayananın önünde kalır', () => {
    const far = duel(6);
    const { x } = far.fighters[0];
    play(far, ['right', 'special'], behind!.at + 1);
    expect(far.fighters[0].x - x).toBeCloseTo(behind!.reach);
    expect(far.fighters[0].facing).toBe(1);
    const cornered = duel(2);
    cornered.fighters[0].x = ARENA.halfWidth - 2;
    cornered.fighters[1].x = ARENA.halfWidth;
    play(cornered, ['right', 'special'], total('blink'));
    expect(cornered.fighters[0].x).toBeLessThan(cornered.fighters[1].x);
    expect(lost(cornered)).toBe(damage);
  });

  it('blok durdurur ve Şimşek açık kalır', () => {
    const fight = duel(2);
    play(fight, ['right', 'special'], startup + active, () => ['block']);
    expect(lost(fight)).toBeLessThan(damage / 2);
    expect(active + recovery).toBeGreaterThan(blockStun + ATTACKS.kick.startup);
  });
});

describe('Elektrik Tuzağı', () => {
  const { startup, damage, projectile, hitStun } = ATTACKS.snare;
  const ready = startup + projectile!.delay! + 2;

  it('kurulunca basanı uzun süre çarpar; kurulana kadar zararsızdır', () => {
    const fight = duel(2.4);
    play(fight, ['left', 'special'], startup + 6);
    expect(lost(fight)).toBe(0);
    let steps = 0;
    while (lost(fight) === 0 && steps++ < 90) run(fight, 1, [], ['left']);
    expect(lost(fight)).toBe(damage);
    expect(fight.fighters[1].stun).toBe(hitStun);
    expect(hitStun).toBeGreaterThan(ATTACKS.kick.startup + 20);
    expect(fight.projectiles).toHaveLength(0);
  });

  it('zıplayan üstünden geçer, bloklayan çarpılmaz', () => {
    const over = duel(2.2);
    play(over, ['left', 'special'], ready);
    run(over, 3, [], ['left', 'up']);
    run(over, 50);
    expect(lost(over)).toBe(0);
    expect(over.projectiles).toHaveLength(1);
    const guarded = duel(1);
    play(guarded, ['left', 'special'], ready + 4, () => ['block']);
    expect(lost(guarded)).toBeLessThan(damage / 2);
  });

  it('sahibine değmez; aynı anda tek tuzak olur ve süresi dolunca söner', () => {
    const fight = duel(4);
    play(fight, ['left', 'special'], ready);
    run(fight, 40, ['right']);
    expect(fight.fighters[0].health).toBe(FULL);
    fight.fighters[0].specialWait = 0;
    run(fight, 1);
    play(fight, ['left', 'special'], ready);
    expect(fight.projectiles).toHaveLength(1);
    run(fight, projectile!.frames);
    expect(fight.projectiles).toHaveLength(0);
  });
});

describe('Gök Yıldırımı', () => {
  const { startup, damage, projectile } = ATTACKS.skybolt;

  it('en uzaktakinin bile durduğu yere düşer', () => {
    for (const distance of [1, 5, 9]) {
      const fight = duel(1);
      fight.fighters[0].x = -4.5;
      fight.fighters[1].x = -4.5 + distance;
      play(fight, ['down', 'special'], startup + projectile!.frames + 4);
      expect(lost(fight), `${distance} metre`).toBe(damage);
    }
  });

  it('yürüyen kurtulur, bloklayan az zarar görür', () => {
    const walked = duel(4);
    play(walked, ['down', 'special'], startup + projectile!.frames + 4, (i) => (i > startup + 6 ? ['right'] : []));
    expect(lost(walked)).toBe(0);
    const guarded = duel(4);
    play(guarded, ['down', 'special'], startup + projectile!.frames + 4, () => ['block']);
    expect(lost(guarded)).toBeLessThan(damage / 2);
  });
});

describe('Dörtlü Çakış', () => {
  it('dört yumruk da değer; sonuncusu uzağa iter', () => {
    for (const distance of [0.8, 1.1, 1.25]) {
      const fight = duel(distance);
      const combos: number[] = [];
      for (let i = 0; i < 90; i++) {
        run(fight, 1, i % 4 < 2 && i < 60 ? ['punch'] : []);
        for (const event of fight.events) if (event.type === 'hit' && !event.blocked) combos.push(event.combo);
        if (combos.length === 4) break;
      }
      expect(combos, `${distance} metreden`).toEqual([1, 2, 3, 4]);
      expect(lost(fight)).toBe((['punch', 'hook', 'flurry', 'spark'] as const).reduce((sum, id) => sum + ATTACKS[id].damage, 0));
      run(fight, 40);
      expect(fight.fighters[1].x - fight.fighters[0].x).toBeGreaterThan(2);
    }
  });

  it('kroşeden sonra tekme de basılabilir', () => {
    const fight = duel(1);
    play(fight, ['punch'], 6);
    play(fight, ['punch'], 12);
    const seen = play(fight, ['kick'], 30);
    expect(seen).toContainEqual(expect.objectContaining({ type: 'hit', attack: 'finisher', combo: 3 }));
  });
});
