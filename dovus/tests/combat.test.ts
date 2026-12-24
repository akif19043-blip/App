import { describe, expect, it } from 'vitest';
import { ATTACKS, BLOCK, BODY, FIGHTER, type AttackId } from '../src/game/config';
import { attackPhase } from '../src/game/fighter';
import { hitbox } from '../src/game/boxes';
import { fightAt, run } from './helpers';

const FULL = FIGHTER.maxHealth;
const CLOSE = 0.9;
const ids: AttackId[] = ['punch', 'kick'];
const total = (id: AttackId) => ATTACKS[id].startup + ATTACKS[id].active + ATTACKS[id].recovery;

describe.each(ids)('%s', (id) => {
  const attack = ATTACKS[id];

  it('startup, active ve recovery sürelerine uyar', () => {
    const phases = Array.from({ length: total(id) + 1 }, (_, frame) => attackPhase(id, frame));
    const count = (phase: string) => phases.filter((p) => p === phase).length;
    expect(count('startup')).toBe(attack.startup);
    expect(count('active')).toBe(attack.active);
    expect(count('recovery')).toBe(attack.recovery);
    expect(phases.at(-1)).toBe('done');
  });

  it('startup bitmeden değmez, ilk active karede değer', () => {
    const fight = fightAt(CLOSE);
    run(fight, attack.startup, [id]);
    expect(fight.fighters[1].health).toBe(FULL);
    run(fight, 1);
    expect(fight.fighters[1].health).toBe(FULL - attack.damage);
    expect(fight.fighters[1].state).toBe('hit');
  });

  it('hitbox yalnızca active karelerde vardır', () => {
    const fight = fightAt(4);
    let frames = 0;
    for (let i = 0; i < total(id) + 5; i++) {
      run(fight, 1, i === 0 ? [id] : []);
      if (hitbox(fight.fighters[0])) frames++;
    }
    expect(frames).toBe(attack.active);
  });

  it('bir saldırı yalnızca bir kez değer', () => {
    const fight = fightAt(BODY.halfWidth * 2);
    run(fight, total(id) + 30, [id]); // Tuş basılı tutulsa da tekrar etmez.
    expect(fight.fighters[1].health).toBe(FULL - attack.damage);
  });

  it('menzil dışındaki rakibi ıskalar', () => {
    const reach = attack.box.to + BODY.halfWidth;
    const far = fightAt(reach + 0.01);
    run(far, total(id), [id]);
    expect(far.fighters[1].health).toBe(FULL);

    const near = fightAt(reach - 0.01);
    run(near, total(id), [id]);
    expect(near.fighters[1].health).toBe(FULL - attack.damage);
  });

  it('rakibi ayardaki mesafe kadar geri iter', () => {
    const fight = fightAt(CLOSE);
    const before = fight.fighters[1].x;
    run(fight, 60, [id]);
    expect(fight.fighters[1].x - before).toBeCloseTo(attack.pushback, 3);
  });

  it('sola bakarken de değer ve sola iter', () => {
    const fight = fightAt(CLOSE);
    const before = fight.fighters[0].x;
    run(fight, 60, [], [id]);
    expect(fight.fighters[0].health).toBe(FULL - attack.damage);
    expect(fight.fighters[0].x - before).toBeCloseTo(-attack.pushback, 3);
  });

  it('blok hasarı ve geri itmeyi azaltır', () => {
    const fight = fightAt(CLOSE);
    const before = fight.fighters[1].x;
    run(fight, attack.startup + 1, [id], ['block']);
    const defender = fight.fighters[1];
    expect(defender.state).toBe('block');
    expect(defender.health).toBe(FULL - Math.round(attack.damage * BLOCK.damage));
    expect(defender.health).toBeLessThan(FULL);
    run(fight, 60, [], ['block']);
    expect(defender.x - before).toBeCloseTo(attack.pushback * BLOCK.pushback, 3);
  });

  it('bloktan sonra blockStun bitmeden saldırılamaz', () => {
    const fight = fightAt(CLOSE);
    run(fight, attack.startup + 1, [id], ['block']);
    run(fight, attack.blockStun - 1);
    expect(fight.fighters[1].state).toBe('block');
    run(fight, 1, [], ['punch']);
    expect(fight.fighters[1].state).toBe('attack');
  });

  it('vurulan karakter hitStun bitene kadar hareket edemez', () => {
    const fight = fightAt(CLOSE);
    run(fight, attack.startup + 1, [id]);
    run(fight, attack.hitStun - 1, [], ['right']);
    expect(fight.fighters[1].state).toBe('hit');
    run(fight, 1, [], ['right']);
    expect(fight.fighters[1].state).toBe('walk');
  });
});

describe('yumruk ve tekme farkı', () => {
  it('yumruk daha hızlı, tekme daha güçlü ve daha çok iter', () => {
    expect(total('punch')).toBeLessThan(total('kick'));
    expect(ATTACKS.punch.damage).toBeLessThan(ATTACKS.kick.damage);
    expect(ATTACKS.punch.pushback).toBeLessThan(ATTACKS.kick.pushback);
  });

  it('yumruk eğilen rakibi ıskalar, tekme değer', () => {
    const punch = fightAt(CLOSE);
    run(punch, total('punch'), ['punch'], ['down']);
    expect(punch.fighters[1].health).toBe(FULL);

    const kick = fightAt(CLOSE);
    run(kick, total('kick'), ['kick'], ['down']);
    expect(kick.fighters[1].health).toBe(FULL - ATTACKS.kick.damage);
  });

  it('zıplayan rakip tekmenin üstünden geçer', () => {
    const fight = fightAt(CLOSE);
    run(fight, 1, ['kick'], ['up']);
    run(fight, total('kick') - 1);
    expect(fight.fighters[1].health).toBe(FULL);
  });
});

describe('saldırıların karşılaşması', () => {
  it('erken gelen yumruk rakibin tekmesini keser', () => {
    const fight = fightAt(CLOSE);
    run(fight, 60, ['punch'], ['kick']);
    expect(fight.fighters[0].health).toBe(FULL);
    expect(fight.fighters[1].health).toBe(FULL - ATTACKS.punch.damage);
  });

  it('aynı karede vuran iki yumruk da değer', () => {
    const fight = fightAt(CLOSE);
    run(fight, ATTACKS.punch.startup + 1, ['punch'], ['punch']);
    for (const fighter of fight.fighters) {
      expect(fighter.health).toBe(FULL - ATTACKS.punch.damage);
      expect(fighter.state).toBe('hit');
    }
  });

  it('zıplarken ve eğilirken saldırı başlamaz', () => {
    const fight = fightAt(4);
    run(fight, 5, ['up']);
    run(fight, 3, ['punch']);
    expect(fight.fighters[0].state).toBe('jump');
    run(fight, 80);
    run(fight, 3, ['down', 'kick']);
    expect(fight.fighters[0].state).toBe('crouch');
  });
});

describe('canın bitmesi', () => {
  it('canı biten yere düşer, diğeri kazanır ve can eksiye inmez', () => {
    const fight = fightAt(CLOSE);
    fight.fighters[1].health = 3;
    run(fight, ATTACKS.punch.startup + 1, ['punch']);
    expect(fight.fighters[1].health).toBe(0);
    expect(fight.fighters[1].state).toBe('knockdown');
    expect(fight.over).toBe(true);
    run(fight, 60, ['kick'], ['punch']);
    expect(fight.fighters[0].state).toBe('win');
    expect(fight.fighters[1].state).toBe('knockdown');
  });

  it('havada canı biten karakter yere iner', () => {
    const fight = fightAt(CLOSE);
    fight.fighters[1].health = 1;
    fight.fighters[1].y = 0.5;
    fight.fighters[1].vy = 0.01;
    fight.fighters[1].state = 'jump';
    run(fight, 60, ['punch']);
    expect(fight.fighters[1].state).toBe('knockdown');
    expect(fight.fighters[1].y).toBe(0);
  });

  it('ikisi birden düşerse kimse kazanmaz', () => {
    const fight = fightAt(CLOSE);
    for (const fighter of fight.fighters) fighter.health = 1;
    run(fight, 60, ['punch'], ['punch']);
    expect(fight.fighters.map((f) => f.state)).toEqual(['knockdown', 'knockdown']);
  });
});
