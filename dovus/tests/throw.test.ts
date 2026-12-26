import { describe, expect, it } from 'vitest';
import { ARENA, ATTACKS, BODY, CHANCE, CHARACTER_IDS, FIGHTER, IMPACT, MATCH, THROW, THROWS } from '../src/game/config';
import { hurtbox } from '../src/game/boxes';
import type { Fight, FightEvent } from '../src/game/fight';
import type { Button } from '../src/game/input';
import { createMatch, stepMatch, type Match } from '../src/game/match';
import { fightAt, press, run } from './helpers';

const NEAR = 0.8;
const { startup, active, recovery, damage } = ATTACKS.grab;

/** Soldaki tutar; rakip `b` tuşlarına basılı tutar. Tutuşun değdiği kareye kadar oynar. */
function seized(distance = NEAR, b: Button[] = []): Fight {
  const fight = fightAt(distance);
  run(fight, 1, [], b);
  run(fight, 1, ['grab'], b);
  for (let i = 0; i < startup + active && !fight.hold; i++) run(fight, 1, [], b);
  return fight;
}

describe('tutma', () => {
  it.each<[string, Button[]]>([['duran', []], ['bloklayan', ['block']], ['eğilen', ['down']]])('%s rakibi yakalar; canı yalnızca yere çarpınca azalır', (_, b) => {
    const fight = seized(NEAR, b);
    const [me, rival] = fight.fighters;
    expect([me.state, rival.state, rival.thrown]).toEqual(['throw', 'held', THROWS[me.character].kind]);
    run(fight, THROW.land - 1);
    expect(rival.health).toBe(FIGHTER.maxHealth);
    const seen: FightEvent[] = [];
    run(fight, 1);
    seen.push(...fight.events);
    expect(rival.health).toBe(FIGHTER.maxHealth - damage);
    expect(seen).toContainEqual(expect.objectContaining({ type: 'hit', fighter: 1, attack: 'grab', blocked: false, ko: false }));
    expect(seen).toContainEqual({ type: 'fall', fighter: 1 });
    expect(rival.state).toBe('knockdown');
    run(fight, THROW.end - THROW.land);
    expect(me.state).toBe('idle');
    run(fight, FIGHTER.downFrames + FIGHTER.riseFrames);
    expect(rival.state).not.toBe('rise');
    expect(rival.health).toBe(FIGHTER.maxHealth - damage);
  });

  it('uzaktakini ve zıplayanı ıskalar, boşa gidince açık bırakır', () => {
    const far = seized(1.6);
    expect(far.hold).toBeNull();
    const jumped = fightAt(NEAR);
    run(jumped, 1, [], ['up']);
    run(jumped, 1, ['grab'], []);
    run(jumped, startup + active);
    expect(jumped.hold).toBeNull();
    const [me] = jumped.fighters;
    run(jumped, recovery - 3, ['block']);
    expect(me.state).toBe('attack');
    run(jumped, 4, ['block']);
    expect(me.state).toBe('block');
  });

  it('1,4 metreden yakalar, daha uzağa yetişmez', () => {
    expect(seized(1.38).hold).not.toBeNull();
    expect(seized(1.45).hold).toBeNull();
  });

  it('tekmeden kısa, yumruktan yavaştır; aynı karede vurulan tutamaz', () => {
    expect(ATTACKS.grab.box.to + ATTACKS.grab.lunge).toBeLessThan(ATTACKS.kick.box.to);
    expect(startup).toBeGreaterThan(ATTACKS.punch.startup);
    const fight = fightAt(NEAR);
    run(fight, 1, ['grab']);
    run(fight, startup - ATTACKS.punch.startup - 1);
    run(fight, 1, [], ['punch']);
    run(fight, ATTACKS.punch.startup + 1);
    expect(fight.hold).toBeNull();
    expect(fight.fighters[0].state).toBe('hit');
  });

  it('vuruşla sersemleyen tutulamaz; kombodan kaçışsız atış çıkmaz', () => {
    const fight = fightAt(NEAR);
    const [, rival] = fight.fighters;
    run(fight, 1, ['grab']);
    Object.assign(rival, { state: 'hit', stun: 60 });
    run(fight, startup + active);
    expect(fight.hold).toBeNull();
  });

  it('ikisi de fırlatma boyunca vurulamaz ve birbirini itmez', () => {
    const fight = seized();
    for (let i = 0; i < THROW.land - 1; i++) {
      run(fight, 1);
      expect(fight.fighters.map(hurtbox)).toEqual([null, null]);
    }
    expect(Math.abs(fight.fighters[0].x - fight.fighters[1].x)).toBeGreaterThan(2 * BODY.halfWidth);
  });
});

describe('fırlatmadan kurtulma', () => {
  const pressLater = (frames: number) => {
    const fight = seized();
    run(fight, frames);
    run(fight, 1, [], ['grab']);
    run(fight, 2);
    return fight;
  };

  it('tutulan zamanında Tut’a basarsa ikisi ayrılır, kimsenin canı azalmaz', () => {
    const fight = pressLater(THROW.escape - 3);
    expect(fight.hold).toBeNull();
    const [me, rival] = fight.fighters;
    const gap = rival.x - me.x;
    run(fight, THROW.apart.stun + 2);
    expect([me.state, rival.state, me.health, rival.health]).toEqual(['idle', 'idle', 100, 100]);
    expect(rival.x - me.x).toBeGreaterThan(gap);
    expect(rival.x - me.x).toBeGreaterThan(1.2);
  });

  it('geç basan kurtulamaz', () => {
    const fight = pressLater(THROW.escape + 1);
    expect(fight.hold).not.toBeNull();
    run(fight, THROW.land);
    expect(fight.fighters[1].health).toBe(100 - damage);
  });

  it('ikisi birden tutmaya çalışırsa ayrılırlar', () => {
    for (const late of [0, 2, 5]) {
      const fight = fightAt(NEAR);
      run(fight, 1, ['grab'], late === 0 ? ['grab'] : []);
      if (late > 0) {
        run(fight, late - 1);
        run(fight, 1, [], ['grab']);
      }
      const seen: string[] = [];
      for (let i = 0; i < 20; i++) {
        run(fight, 1);
        seen.push(...fight.events.map(({ type }) => type));
      }
      expect(seen).toContain('part');
      expect(fight.fighters.map(({ health }) => health)).toEqual([100, 100]);
    }
  });
});

describe.each(CHARACTER_IDS)('%s fırlatırken', (id) => {
  const config = THROWS[id];

  it.each([
    ['ortada', 0, 1], ['rakip duvardayken', ARENA.halfWidth - NEAR, 1], ['kendisi duvardayken', -ARENA.halfWidth, 1],
    ['sola doğru', 0, -1], ['sola doğru, kendisi duvardayken', ARENA.halfWidth, -1],
  ] as const)('%s: kimse bir karede yer değiştirmez, rakip arenanın içine düşer', (_, at, side) => {
    const match = createMatch([id, id === 'kor' ? 'derya' : 'kor']);
    const { fight } = match;
    const [me, rival] = fight.fighters;
    [me.x, rival.x] = [at, at + NEAR * side];
    me.facing = side;
    run(fight, 1);
    run(fight, 1, ['grab']);
    for (let i = 0; i < 20 && !fight.hold; i++) run(fight, 1);
    expect(fight.hold).not.toBeNull();
    let last = [me.x, rival.x];
    for (let i = 0; i < THROW.end; i++) {
      run(fight, 1);
      const now = [me.x, rival.x];
      now.forEach((x, n) => expect(Math.abs(x - last[n])).toBeLessThan(0.17));
      last = now;
    }
    expect(Math.abs(rival.x)).toBeLessThanOrEqual(ARENA.halfWidth);
    expect(Math.abs(me.x)).toBeLessThanOrEqual(ARENA.halfWidth);
    expect((rival.x - me.x) * side).toBeCloseTo(config.to, 5);
    // Döndüyse artık rakibin yattığı yana bakar.
    expect(me.facing).toBe(rival.x > me.x ? 1 : -1);
    expect(config.lift).toBeGreaterThanOrEqual(THROW.escape);
  });

  it('kendi atışını yapar; rakibin düştüğü uzaklık herkeste aynıdır', () => {
    expect(CHARACTER_IDS.filter((other) => THROWS[other].kind === config.kind)).toEqual([id]);
    expect(Math.abs(config.to)).toBe(Math.abs(THROWS.kor.to));
    // Arkasına atan döner, önüne atan dönmez; dönüş rakip yere çarpmadan biter.
    expect(config.turn !== undefined).toBe(config.to < 0);
    expect(config.turn ?? 0).toBeLessThan(THROW.land);
  });
});

describe('fırlatarak kazanma', () => {
  function knockedOut(finishers: [boolean, boolean], by: 0 | 1 = 0): Match {
    const match = createMatch(['kor', 'derya']);
    match.finishers = finishers;
    const step = (frames: number, buttons: Button[] = []) => {
      for (let i = 0; i < frames; i++) stepMatch(match, by === 0 ? [press(...buttons), press()] : [press(), press(...buttons)]);
    };
    step(MATCH.introFrames + 1);
    const [a, b] = match.fight.fighters;
    [a.x, b.x] = [-NEAR / 2, NEAR / 2];
    match.fight.fighters[1 - by].health = damage;
    step(1, ['grab']);
    for (let i = 0; i < 80 && match.phase === 'fight'; i++) step(1);
    return match;
  }

  it('yere çarpan rakip kalkıp sallanır; Özel’e basınca bitiriş oynar', () => {
    const match = knockedOut([true, false]);
    const [me, rival] = match.fight.fighters;
    expect(match).toMatchObject({ phase: 'chance', result: { winner: 0, reason: 'ko' } });
    const facing = rival.facing;
    const seen = new Set<string>();
    for (let i = 0; i < IMPACT.koFreeze + CHANCE.notice; i++) {
      stepMatch(match, [press(), press()]);
      seen.add(rival.state);
      // Yerdeyken ve kalkarken dönmez.
      if (rival.state === 'rise') expect(rival.facing).toBe(facing);
    }
    expect([...seen]).toEqual(['rise', 'dizzy']);
    expect(rival.facing).toBe(me.x > rival.x ? 1 : -1);
    stepMatch(match, [press('special'), press()]);
    for (let i = 0; i < 90 && match.phase === 'chance'; i++) stepMatch(match, [press(), press()]);
    expect(match.phase).toBe('finale');
  });

  it('bilgisayar fırlatarak kazanınca oyuncu yerde kalır', () => {
    const match = knockedOut([true, false], 1);
    expect(match).toMatchObject({ phase: 'roundEnd', result: { winner: 1, reason: 'ko' } });
    for (let i = 0; i < 150; i++) stepMatch(match, [press(), press()]);
    expect(match.fight.fighters.map(({ state }) => state)).toEqual(['knockdown', 'win']);
  });

  it('süre fırlatma sırasında biterse rakibin canı azalmaz', () => {
    const match = createMatch(['kor', 'derya']);
    for (let i = 0; i <= MATCH.introFrames; i++) stepMatch(match, [press(), press()]);
    const [a, b] = match.fight.fighters;
    [a.x, b.x] = [-NEAR / 2, NEAR / 2];
    stepMatch(match, [press('grab'), press()]);
    while (!match.fight.hold) stepMatch(match, [press(), press()]);
    b.health = 40;
    match.timeLeft = 5;
    for (let i = 0; i < THROW.end + 20; i++) stepMatch(match, [press(), press()]);
    expect(match).toMatchObject({ phase: 'roundEnd', result: { winner: 0, reason: 'time' } });
    expect(b.health).toBe(40);
    expect(a.state).toBe('win');
  });
});
