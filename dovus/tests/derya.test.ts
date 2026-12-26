import { describe, expect, it } from 'vitest';
import { ATTACKS, CHARACTERS, FIGHTER, type CharacterId } from '../src/game/config';
import { duel as duelOf, FULL, lost, play, total } from './duel';
import { run } from './helpers';

const duel = (distance: number, rival: CharacterId = 'poyraz') => duelOf('derya', distance, rival);

describe('Su Kamçısı', () => {
  it('yumruk ve tekmeden çok uzağa yetişir, eğilene de değer', () => {
    const fight = duel(2.5);
    play(fight, ['right', 'special'], total('whip'));
    expect(lost(fight)).toBe(ATTACKS.whip.damage);
    const low = duel(2.5);
    play(low, ['right', 'special'], total('whip'), () => ['down']);
    expect(lost(low)).toBe(ATTACKS.whip.damage);
    const far = duel(3);
    play(far, ['right', 'special'], total('whip'));
    expect(lost(far)).toBe(0);
  });

  it('boşa giderse veya bloklanırsa Derya açık kalır', () => {
    const { active, recovery, blockStun } = ATTACKS.whip;
    expect(active + recovery).toBeGreaterThan(blockStun + ATTACKS.punch.startup);
  });
});

describe('Su Aynası', () => {
  it.each(['poyraz', 'toprak', 'ayaz'] as const)('%s ne atarsa atsın kendisine döner', (rival) => {
    const id = CHARACTERS[rival].special;
    const fight = duel(rival === 'toprak' ? 2.2 : 3, rival);
    // Rakip atar, atış gelirken Derya aynasını açar.
    run(fight, 1, [], ['special']);
    const seen = play(fight, [], ATTACKS[id].startup - 2);
    seen.push(...play(fight, ['left', 'special'], 110));
    expect(seen).toContainEqual(expect.objectContaining({ type: 'reflected', fighter: 0, attack: id }));
    expect(fight.fighters[0].health).toBe(FULL);
    expect(seen).toContainEqual(expect.objectContaining({ type: 'hit', fighter: 1, attack: id, direction: 1 }));
  });

  it('dibine geleni iter, blokla durur', () => {
    const fight = duel(1);
    play(fight, ['left', 'special'], total('backwash'));
    expect(lost(fight)).toBe(ATTACKS.backwash.damage);
    expect(fight.fighters[1].x - fight.fighters[0].x).toBeGreaterThan(2);
  });

  it('yumruğu ve tutmayı geri çevirmez', () => {
    const fight = duel(1);
    run(fight, 4, [], ['punch']);
    play(fight, ['left', 'special'], 6);
    expect(fight.fighters[0].health).toBe(FULL - ATTACKS.punch.damage);
  });
});

describe('Girdap', () => {
  const { startup, projectile, roots } = ATTACKS.whirlpool;
  const open = startup + projectile!.delay!;

  it('yakalananın ayağı yerden kalkmaz: yürüyemez, atılamaz, zıplayamaz; ama vurur ve korunur', () => {
    const fight = duel(2.6);
    play(fight, ['down', 'special'], open + 2);
    expect(lost(fight)).toBe(ATTACKS.whirlpool.damage);
    const caught = fight.fighters[1];
    expect(caught.rooted).toBeGreaterThan(roots! - 4);
    run(fight, ATTACKS.whirlpool.freeze + ATTACKS.whirlpool.hitStun);
    const { x } = caught;
    for (const buttons of [['right'], ['left'], ['up'], ['right', 'up']] as const) {
      run(fight, 6, [], [...buttons]);
      run(fight, 2);
      run(fight, 4, [], [...buttons]);
    }
    expect([caught.x, caught.y]).toEqual([x, 0]);
    run(fight, 3, [], ['block']);
    expect(caught.state).toBe('block');
    run(fight, 2, [], ['punch']);
    expect(caught.attack).toBe('punch');
    run(fight, roots!);
    run(fight, 10, [], ['right']);
    expect(caught.x).toBeGreaterThan(x);
  });

  it('zıplayan, yürüyen ve bloklayan yakalanmaz', () => {
    for (const [name, answer] of Object.entries({
      zıplayan: (i: number) => (i > open - 12 && i < open - 8 ? ['up' as const] : []),
      yürüyen: (i: number) => (i > startup + 4 ? ['right' as const] : []),
      bloklayan: () => ['block' as const],
    })) {
      const fight = duel(2.4);
      play(fight, ['down', 'special'], open + 20, answer);
      expect(fight.fighters[1].rooted, name).toBe(0);
    }
  });

  it('yere düşen kurtulur', () => {
    const fight = duel(1.2);
    play(fight, ['down', 'special'], open + 2);
    run(fight, ATTACKS.whirlpool.freeze + ATTACKS.whirlpool.hitStun);
    expect(fight.fighters[1].rooted).toBeGreaterThan(0);
    play(fight, ['grab'], 60);
    expect(fight.fighters[1].rooted).toBe(0);
  });
});

describe('Kabaran Dalga', () => {
  it('değen yumruktan sonra tekme rakibi biraz havaya kaldırır', () => {
    for (const distance of [0.8, 1.1, 1.25]) {
      const fight = duel(distance);
      play(fight, ['punch'], 6);
      const seen = play(fight, ['kick'], 30);
      expect(seen, `${distance} metreden`).toContainEqual(expect.objectContaining({ type: 'hit', attack: 'swell', combo: 2 }));
      expect(fight.fighters[1].state).toBe('aloft');
    }
  });

  it('havadaki bir kez daha vurulur, sonra düşer: bitmeyen kombo yok', () => {
    let most = 0;
    for (let every = 3; every < 14; every++) {
      const fight = duel(1);
      let combo = 0;
      for (let i = 0; i < 400; i++) {
        const near = fight.fighters[1].x - fight.fighters[0].x < 1.2;
        run(fight, 1, near ? (i % every < 2 ? [Math.floor(i / every) % 2 ? 'kick' : 'punch'] : []) : ['right']);
        for (const event of fight.events) if (event.type === 'hit') combo = Math.max(combo, event.combo);
        fight.fighters[1].health = FIGHTER.maxHealth;
      }
      most = Math.max(most, combo);
    }
    expect(most).toBeGreaterThanOrEqual(2);
    expect(most).toBeLessThanOrEqual(4);
  });
});
