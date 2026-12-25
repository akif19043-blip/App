import { describe, expect, it } from 'vitest';
import { ATTACKS, BLOCK, BODY, FIGHTER, type AttackId } from '../src/game/config';
import { attackPhase } from '../src/game/fighter';
import { hitbox } from '../src/game/boxes';
import type { Button } from '../src/game/input';
import { fightAt, run } from './helpers';

const FULL = FIGHTER.maxHealth;
const CLOSE = 0.9;
const ids = ['punch', 'kick', 'lowKick'] as const;
/** Saldırıyı başlatan tuşlar. */
const KEYS = { punch: ['punch'], kick: ['kick'], lowKick: ['down', 'kick'] } satisfies Record<string, Button[]>;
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
    run(fight, attack.startup, KEYS[id]);
    expect(fight.fighters[1].health).toBe(FULL);
    run(fight, 1);
    expect(fight.fighters[1].health).toBe(FULL - attack.damage);
    expect(fight.fighters[1].state).toBe('hit');
  });

  it('hitbox yalnızca active karelerde vardır', () => {
    const fight = fightAt(4);
    let frames = 0;
    for (let i = 0; i < total(id) + 5; i++) {
      run(fight, 1, i === 0 ? KEYS[id] : []);
      if (hitbox(fight.fighters[0])) frames++;
    }
    expect(frames).toBe(attack.active);
  });

  it('bir saldırı yalnızca bir kez değer', () => {
    const fight = fightAt(BODY.halfWidth * 2);
    run(fight, total(id) + 30, KEYS[id]); // Tuş basılı tutulsa da tekrar etmez.
    expect(fight.fighters[1].health).toBe(FULL - attack.damage);
  });

  it('menzil dışındaki rakibi ıskalar', () => {
    const reach = attack.box.to + BODY.halfWidth;
    const far = fightAt(reach + 0.01);
    run(far, total(id), KEYS[id]);
    expect(far.fighters[1].health).toBe(FULL);

    const near = fightAt(reach - 0.01);
    run(near, total(id), KEYS[id]);
    expect(near.fighters[1].health).toBe(FULL - attack.damage);
  });

  it('rakibi ayardaki mesafe kadar geri iter', () => {
    const fight = fightAt(CLOSE);
    const before = fight.fighters[1].x;
    run(fight, 60, KEYS[id]);
    expect(fight.fighters[1].x - before).toBeCloseTo(attack.pushback, 3);
  });

  it('sola bakarken de değer ve sola iter', () => {
    const fight = fightAt(CLOSE);
    const before = fight.fighters[0].x;
    run(fight, 60, [], KEYS[id]);
    expect(fight.fighters[0].health).toBe(FULL - attack.damage);
    expect(fight.fighters[0].x - before).toBeCloseTo(-attack.pushback, 3);
  });

  it('blok hasarı ve geri itmeyi azaltır', () => {
    const fight = fightAt(CLOSE);
    const before = fight.fighters[1].x;
    run(fight, attack.startup + 1, KEYS[id], ['block']);
    const defender = fight.fighters[1];
    expect(defender.state).toBe('block');
    expect(defender.health).toBe(FULL - Math.round(attack.damage * BLOCK.damage));
    expect(defender.health).toBeLessThan(FULL);
    run(fight, 60, [], ['block']);
    expect(defender.x - before).toBeCloseTo(attack.pushback * BLOCK.pushback, 3);
  });

  it('bloktan sonra blockStun bitmeden saldırılamaz', () => {
    const fight = fightAt(CLOSE);
    run(fight, attack.startup + 1, KEYS[id], ['block']);
    run(fight, attack.blockStun - 1);
    expect(fight.fighters[1].state).toBe('block');
    run(fight, 1, [], ['punch']);
    expect(fight.fighters[1].state).toBe('attack');
  });

  it('vurulan karakter hitStun bitene kadar hareket edemez', () => {
    const fight = fightAt(CLOSE);
    run(fight, attack.startup + 1, KEYS[id]);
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

  it('zıplarken ve eğilirken yumruk çıkmaz', () => {
    const fight = fightAt(4);
    run(fight, 5, ['up']);
    run(fight, 3, ['punch']);
    expect(fight.fighters[0].state).toBe('jump');
    run(fight, 80);
    run(fight, 3, ['down', 'punch']);
    expect(fight.fighters[0].state).toBe('crouch');
  });
});

describe('alçak tekme', () => {
  const { startup, damage } = ATTACKS.lowKick;

  it('yalnızca eğilirken çıkar; bitince eğik kalınabilir', () => {
    const fight = fightAt(4);
    run(fight, 5, ['down']);
    run(fight, 1, ['down', 'kick']);
    expect(fight.fighters[0].attack).toBe('lowKick');
    run(fight, total('lowKick'), ['down', 'kick']);
    expect(fight.fighters[0].state).toBe('crouch');
  });

  it('ayakta durana da eğilene de değer, zıplayan kaçar', () => {
    const results = (['punch', 'down', 'up'] as const).map((move) => {
      const fight = fightAt(CLOSE);
      run(fight, move === 'punch' ? 0 : 6, [], [move]);
      run(fight, startup + 3, ['down', 'kick'], move === 'down' ? ['down'] : []);
      return fight.fighters[1].health;
    });
    expect(results).toEqual([FULL - damage, FULL - damage, FULL]);
  });

  it('atan alçakta kaldığı için yumruk üstünden geçer', () => {
    const fight = fightAt(CLOSE);
    run(fight, total('lowKick'), ['down', 'kick'], ['punch']);
    expect(fight.fighters[0].health).toBe(FULL);
  });
});

describe('uçan tekme', () => {
  const { startup, active, recovery, damage } = ATTACKS.airKick;
  /** Soldaki zıplar ve `at` karesinde tekmeye basar. */
  function leap(distance: number, at: number, a: Button[] = [], b: Button[] = []) {
    const fight = fightAt(distance);
    run(fight, 1, ['up', ...a], b);
    run(fight, at, [], b);
    run(fight, 1, ['kick'], b);
    return fight;
  }

  it('havada çıkar ve zıplamanın yolunu değiştirmez', () => {
    const plain = fightAt(6);
    run(plain, 1, ['up', 'right']);
    run(plain, 11);
    const kicking = leap(6, 10, ['right']);
    expect(kicking.fighters[0].attack).toBe('airKick');
    for (let i = 0; i < 40; i++) {
      expect(kicking.fighters[0].x).toBeCloseTo(plain.fighters[0].x);
      expect(kicking.fighters[0].y).toBeCloseTo(plain.fighters[0].y);
      run(plain, 1);
      run(kicking, 1);
    }
  });

  it('inerken önündekine değer', () => {
    const fight = leap(1, 28);
    run(fight, 20);
    expect(fight.fighters[1].health).toBe(FULL - damage);
  });

  it('blok ikisini de durdurur', () => {
    const air = leap(1, 28, [], ['block']);
    run(air, 20, [], ['block']);
    const low = fightAt(CLOSE);
    run(low, total('lowKick'), ['down', 'kick'], ['block']);
    for (const [fight, id] of [[air, 'airKick'], [low, 'lowKick']] as const) {
      expect(fight.fighters[1].state).toBe('block');
      expect(FULL - fight.fighters[1].health).toBe(Math.round(ATTACKS[id].damage * BLOCK.damage));
    }
  });

  it('alçak tekmenin üstünden geçer', () => {
    const fight = fightAt(1);
    run(fight, 1, ['up']);
    run(fight, 24);
    run(fight, 20, ['kick'], ['down', 'kick']);
    expect(fight.fighters[0].health).toBe(FULL);
    expect(fight.fighters[1].health).toBe(FULL - damage);
  });

  it('bir zıplayışta bir kez çıkar, yere değince toparlanma başlar', () => {
    const fight = leap(6, 2);
    const kicker = fight.fighters[0];
    let kicks = 0;
    let hits = 0;
    while (kicker.y > 0) {
      run(fight, 1, kicks++ % 2 ? ['kick'] : []);
      if (hitbox(kicker)) hits++;
      expect(kicker.attack).toBe('airKick');
    }
    expect(hits).toBe(active);
    expect(kicker.stateFrame).toBe(startup + active);
    run(fight, recovery - 1, ['block']);
    expect(kicker.state).toBe('attack');
    run(fight, 1, ['block']);
    expect(kicker.state).toBe('block');
  });

  it('yere çok yakınken basılırsa değmeden biter', () => {
    const fight = leap(6, 41);
    expect(fight.fighters[0].attack).toBe('airKick');
    run(fight, 3);
    expect(fight.fighters[0].y).toBe(0);
    expect(attackPhase('airKick', fight.fighters[0].stateFrame)).toBe('recovery');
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
