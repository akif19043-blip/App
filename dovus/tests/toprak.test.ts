import { describe, expect, it } from 'vitest';
import { ATTACKS, THROW, type CharacterId } from '../src/game/config';
import { duel as duelOf, FULL, lost, play, total } from './duel';
import { run } from './helpers';

const duel = (distance: number, rival: CharacterId = 'poyraz') => duelOf('toprak', distance, rival);

describe('Boğa Koşusu', () => {
  const { startup, active, damage } = ATTACKS.charge;
  const whole = startup + active + THROW.land + 20;

  it('uzaktan koşup yakalar ve fırlatır; blok durdurmaz', () => {
    for (const distance of [1, 2, 3.2]) {
      for (const answer of [[], ['block'], ['down']] as const) {
        const fight = duel(distance);
        const seen = play(fight, ['right', 'special'], whole, () => [...answer]);
        expect(seen, `${distance} metre, ${answer}`).toContainEqual(expect.objectContaining({ type: 'seize', fighter: 0 }));
        expect(seen).toContainEqual(expect.objectContaining({ type: 'hit', fighter: 1, attack: 'charge', blocked: false }));
        expect(lost(fight)).toBe(damage);
      }
    }
  });

  it('Tut\'a basan kurtulur, zıplayan ve vuran yakalanmaz', () => {
    const free = duel(2.4);
    let held = false;
    play(free, ['right', 'special'], whole, () => (held = !held && free.fighters[1].state === 'held') ? ['grab'] : []);
    expect(lost(free)).toBe(0);
    const over = duel(2.4);
    play(over, ['right', 'special'], whole, (i) => (i > 18 && i < 22 ? ['up', 'left'] : []));
    expect(lost(over)).toBe(0);
    let blows = 0;
    for (let wait = 10; wait < 34; wait++) {
      const fight = duel(2.4);
      play(fight, ['right', 'special'], whole, (i) => (i === wait ? ['kick'] : []));
      if (fight.fighters[0].health < FULL && lost(fight) === 0) blows++;
    }
    expect(blows).toBeGreaterThanOrEqual(5);
  });

  it('boşa giderse uzun süre açık kalır', () => {
    expect(ATTACKS.charge.recovery).toBeGreaterThan(ATTACKS.kick.startup + ATTACKS.kick.active + 10);
  });
});

describe('Taş Zırh', () => {
  const { startup, armours } = ATTACKS.stoneskin;

  it('ilk vuruşu yutar, ikinci vuruş can götürür', () => {
    const fight = duel(1);
    play(fight, ['left', 'special'], total('stoneskin'));
    expect(fight.fighters[0].armour).toBeGreaterThan(0);
    const seen = play(fight, [], 20, (i) => (i < 2 ? ['punch'] : []));
    expect(seen).toContainEqual(expect.objectContaining({ type: 'absorbed', fighter: 0, attack: 'punch' }));
    expect(fight.fighters[0].health).toBe(FULL);
    expect(fight.fighters[0].armour).toBe(0);
    play(fight, [], 20, (i) => (i < 2 ? ['punch'] : []));
    expect(fight.fighters[0].health).toBe(FULL - ATTACKS.punch.damage);
  });

  it('vurulunca hareketi yarıda kalmaz', () => {
    const fight = duel(1);
    play(fight, ['left', 'special'], total('stoneskin'));
    // Rakip önce vurur, Toprak'ın tekmesi yine de değer.
    run(fight, 3, [], ['punch']);
    run(fight, 2, ['kick']);
    run(fight, 30);
    expect(lost(fight)).toBe(ATTACKS.kick.damage);
    expect(fight.fighters[0].health).toBe(FULL);
  });

  it('atılanı da yutar; tutmayı durdurmaz, bloklarken harcanmaz, süresi dolunca dökülür', () => {
    const shot = duel(3);
    play(shot, ['left', 'special'], total('stoneskin'));
    play(shot, [], 80, (i) => (i < 2 ? ['special'] : []));
    expect(shot.fighters[0].health).toBe(FULL);
    const grabbed = duel(1);
    play(grabbed, ['left', 'special'], total('stoneskin'));
    play(grabbed, [], 80, (i) => (i < 2 ? ['grab'] : []));
    expect(grabbed.fighters[0].health).toBe(FULL - ATTACKS.grab.damage);
    const guarded = duel(1);
    play(guarded, ['left', 'special'], total('stoneskin'));
    run(guarded, 2, ['block'], ['punch']);
    run(guarded, 10, ['block']);
    expect(guarded.fighters[0].armour).toBeGreaterThan(0);
    const late = duel(3);
    play(late, ['left', 'special'], startup + armours! + 2);
    expect(late.fighters[0].armour).toBe(0);
  });

  it('taş kaplanana kadar vurulabilir', () => {
    const fight = duel(1);
    play(fight, ['left', 'special'], 30, (i) => (i < 2 ? ['punch'] : []));
    expect(fight.fighters[0].health).toBeLessThan(FULL);
  });
});

describe('Taş Duvar', () => {
  const { startup, projectile, damage } = ATTACKS.rampart;
  const up = startup + projectile!.solid! + 14;

  it('çıkarken dibindekine vurur ve önüne iter; sonra can yakmaz', () => {
    const fight = duel(1);
    play(fight, ['down', 'special'], up + 60);
    expect(lost(fight)).toBe(damage);
    expect(fight.fighters[1].x).toBeGreaterThan(fight.projectiles[0].x);
  });

  it('yürüyen ve atılan geçemez, zıplayan geçer', () => {
    const fight = duel(2.6);
    play(fight, ['down', 'special'], up);
    const [wall] = fight.projectiles;
    run(fight, 60, [], ['left']);
    expect(fight.fighters[1].x).toBeCloseTo(wall.x + projectile!.halfWidth + 0.3);
    expect(lost(fight)).toBe(0);
    const leap = duel(2.6);
    play(leap, ['down', 'special'], up);
    const { x } = leap.projectiles[0];
    // Tam önünden değil, bir adım geriden zıplar.
    run(leap, 3, [], ['left', 'up']);
    run(leap, 60, ['left']);
    expect(leap.fighters[1].x).toBeLessThan(x + 0.2);
    expect(leap.projectiles).toHaveLength(1);
  });

  it('atılanı durdurur', () => {
    for (const rival of ['poyraz', 'derya', 'ayaz'] as const) {
      const fight = duel(3.2, rival);
      play(fight, ['down', 'special'], up);
      const seen = play(fight, [], 70, (i) => (i < 2 ? ['special'] : []));
      expect(seen, rival).toContainEqual(expect.objectContaining({ type: 'stopped', fighter: 0 }));
      expect(fight.fighters[0].health).toBe(FULL);
    }
  });

  it('rakibin vuruşuyla kırılır; o vuruş arkasındakine değmez', () => {
    const fight = duel(2);
    play(fight, ['down', 'special'], up);
    const seen = play(fight, [], 20, (i) => (i < 2 ? ['kick'] : []));
    expect(seen).toContainEqual(expect.objectContaining({ type: 'crumbled', fighter: 0 }));
    expect(fight.projectiles).toHaveLength(0);
    expect(fight.fighters[0].health).toBe(FULL);
  });

  it('kendi yürürse yıkılır; yenisi çıkmadan eskisi çöker', () => {
    const fight = duel(3.5);
    play(fight, ['down', 'special'], total('rampart'));
    run(fight, 30, ['right']);
    expect(fight.projectiles).toHaveLength(0);
    const wait = duel(3.5);
    play(wait, ['down', 'special'], startup + projectile!.frames + 2);
    expect(wait.projectiles).toHaveLength(0);
    expect(wait.fighters[0].specialWait).toBeGreaterThan(0);
  });

  it('köşeye sıkışanı duvarın içine almaz', () => {
    const fight = duel(1);
    fight.fighters[0].x = 3.7;
    fight.fighters[1].x = 4.9;
    play(fight, ['down', 'special'], up + 20);
    expect(Math.abs(fight.fighters[1].x)).toBeLessThanOrEqual(5);
    run(fight, 40, [], ['left']);
    expect(fight.fighters[0].x).toBeLessThan(fight.fighters[1].x);
  });
});

describe('Örs', () => {
  it('değen tekmeden sonra yumruk rakibi yere serer', () => {
    for (const distance of [0.8, 1.1, 1.4]) {
      const fight = duel(distance);
      play(fight, ['kick'], 8);
      const seen = play(fight, ['punch'], 40);
      expect(seen, `${distance} metreden`).toContainEqual(expect.objectContaining({ type: 'hit', attack: 'anvil', combo: 2 }));
      expect(fight.fighters[1].state).toBe('knockdown');
    }
  });
});
