import { describe, expect, it } from 'vitest';
import { ATTACKS, FIGHTER, type CharacterId } from '../src/game/config';
import { duel as duelOf, FULL, lost, play, total } from './duel';
import { run } from './helpers';

const duel = (distance: number, rival: CharacterId = 'poyraz') => duelOf('ayaz', distance, rival);

describe('Buz Dikenleri', () => {
  const { damage, startup } = ATTACKS.spikes;

  it('uzaktakine de yetişir, eğilen kaçamaz', () => {
    for (const answer of [[], ['down']] as const) {
      const fight = duel(2.5);
      play(fight, ['right', 'special'], total('spikes'), () => [...answer]);
      expect(lost(fight)).toBe(damage);
    }
    const far = duel(3);
    play(far, ['right', 'special'], total('spikes'));
    expect(lost(far)).toBe(0);
  });

  it('zıplayan kaçar', () => {
    const fight = duel(2);
    play(fight, ['right', 'special'], total('spikes'), (i) => (i > startup - 9 && i < startup - 5 ? ['up'] : []));
    expect(lost(fight)).toBe(0);
  });
});

describe('Buz Aynası', () => {
  const { startup, active, recovery, damage } = ATTACKS.glass;

  it.each(['punch', 'kick'] as const)('%s vuran kendi vurulur', (button) => {
    const fight = duel(1);
    const seen = play(fight, ['left', 'special'], total('glass'), (i) => (i > 4 && i < 7 ? [button] : []));
    expect(seen).toContainEqual(expect.objectContaining({ type: 'countered', fighter: 0, attack: button }));
    expect(seen).toContainEqual(expect.objectContaining({ type: 'hit', fighter: 1, attack: 'glass', blocked: false }));
    expect(fight.fighters[0].health).toBe(FULL);
    expect(lost(fight)).toBe(damage);
  });

  it('Kor\'un uzaktan atıldığı yumruğu da geri çevirir', () => {
    const fight = duel(1.6, 'kor');
    run(fight, 2, [], ['special']);
    play(fight, ['left', 'special'], 50);
    expect(fight.fighters[0].health).toBe(FULL);
    expect(lost(fight)).toBe(damage);
  });

  it('atılanı kırar ama atana zarar vermez', () => {
    const fight = duel(3);
    run(fight, 2, [], ['special']);
    play(fight, [], ATTACKS.gale.startup + 6);
    const seen = play(fight, ['left', 'special'], 60);
    expect(seen).toContainEqual(expect.objectContaining({ type: 'countered', attack: 'gale' }));
    expect([fight.fighters[0].health, lost(fight)]).toEqual([FULL, 0]);
  });

  it('tutmayı ve arkadan geleni durdurmaz', () => {
    const grabbed = duel(1);
    play(grabbed, ['left', 'special'], 80, (i) => (i > 4 && i < 7 ? ['grab'] : []));
    expect(grabbed.fighters[0].health).toBe(FULL - ATTACKS.grab.damage);
    const behind = duel(1.5, 'simsek');
    play(behind, ['left', 'special'], 40, (i) => (i > 4 && i < 7 ? ['left', 'special'] : []));
    expect(behind.fighters[0].health).toBe(FULL - ATTACKS.blink.damage);
  });

  it('vuran olmazsa Ayaz açık kalır', () => {
    const fight = duel(1);
    play(fight, ['left', 'special'], total('glass'), (i) => (i === startup + active - 3 || i === startup + active - 2 ? ['kick'] : []));
    expect(fight.fighters[0].health).toBeLessThan(FULL);
    expect(recovery).toBeGreaterThan(ATTACKS.kick.startup);
  });
});

describe('Ağır Kar', () => {
  const { startup, projectile, slows, damage } = ATTACKS.snow;
  const falls = startup + projectile!.delay! + 2;
  const walk = (slowed: number) => {
    const fight = duel(3);
    fight.fighters[1].slowed = slowed;
    const { x } = fight.fighters[1];
    run(fight, 20, [], ['right']);
    return fight.fighters[1].x - x;
  };

  it('altında kalan yarı hızla yürür, atılır ve zıplar; sonra geçer', () => {
    const fight = duel(3);
    play(fight, ['down', 'special'], falls);
    expect(lost(fight)).toBe(damage);
    expect(fight.fighters[1].slowed).toBeGreaterThan(slows! - 4);
    expect(walk(100)).toBeCloseTo(walk(0) * FIGHTER.slowed);
    run(fight, slows! + 10);
    expect(fight.fighters[1].slowed).toBe(0);
  });

  it('yürüyüp çıkan kurtulur, zıplayan kurtulmaz; bloklayan yavaşlamaz', () => {
    const walked = duel(3);
    play(walked, ['down', 'special'], falls + 6, (i) => (i > startup - 6 ? ['right'] : []));
    expect(lost(walked)).toBe(0);
    const jumped = duel(3);
    play(jumped, ['down', 'special'], falls + 40, (i) => (i > falls - 14 && i < falls - 10 ? ['up'] : []));
    expect(jumped.fighters[1].slowed).toBeGreaterThan(0);
    const guarded = duel(3);
    play(guarded, ['down', 'special'], falls + 4, () => ['block']);
    expect(guarded.fighters[1].slowed).toBe(0);
  });
});

describe('Donduran El', () => {
  it('değen tekmeden sonra yumruk dondurur; ardından bir vuruş daha sığmaz', () => {
    for (const distance of [0.8, 1.1, 1.4]) {
      const fight = duel(distance);
      play(fight, ['kick'], 8);
      const seen = play(fight, ['punch'], 30);
      expect(seen, `${distance} metreden`).toContainEqual(expect.objectContaining({ type: 'hit', attack: 'icepalm', combo: 2 }));
    }
    let most = 0;
    for (let every = 3; every < 14; every++) {
      const fight = duel(1);
      for (let i = 0; i < 400; i++) {
        const near = fight.fighters[1].x - fight.fighters[0].x < 1.4;
        run(fight, 1, near ? (i % every < 2 ? [Math.floor(i / every) % 2 ? 'kick' : 'punch'] : []) : ['right']);
        for (const event of fight.events) if (event.type === 'hit') most = Math.max(most, event.combo);
        fight.fighters[1].health = FIGHTER.maxHealth;
      }
    }
    expect(most).toBeLessThanOrEqual(4);
  });
});
