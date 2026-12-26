import { describe, expect, it } from 'vitest';
import { ARENA, ATTACKS, BODY, CHARACTER_IDS, CHARACTERS, FIGHTER, IMPACT, SPECIAL, type AttackId, type CharacterId } from '../src/game/config';
import { hurtbox } from '../src/game/boxes';
import { createFight, endFight, stepFight, type Fight, type FightEvent } from '../src/game/fight';
import type { Button } from '../src/game/input';
import { fightAt, press, run } from './helpers';

const FULL = FIGHTER.maxHealth;
const total = (id: AttackId) => ATTACKS[id].startup + ATTACKS[id].active + ATTACKS[id].recovery;
const farthest = (id: AttackId) => ATTACKS[id].box.to + BODY.halfWidth - 0.01;

/** Tuşlara `every` karede bir sırayla kısa basar. Başlayan saldırıları ve vuruşları verir. */
function tap(fight: Fight, order: Button[], every: number, defender: Button[] = []) {
  const attacks: AttackId[] = [];
  const hits: Extract<FightEvent, { type: 'hit' }>[] = [];
  for (let frame = 0; frame < order.length * every + 120; frame++) {
    const button = order[Math.floor(frame / every)];
    const down = button && frame % every < 4;
    stepFight(fight, [down ? press(button) : press(), press(...defender)]);
    for (const event of fight.events) {
      if (event.type === 'attack' && event.fighter === 0) attacks.push(event.attack);
      if (event.type === 'hit' && event.fighter === 1) hits.push(event);
    }
  }
  return { attacks, hits };
}

/** Bu dövüşçü solda, rakibi `distance` metre uzağında. */
function duel(id: CharacterId, distance: number): Fight {
  const fight = createFight([id, id === 'kor' ? 'derya' : 'kor']);
  fight.fighters.forEach((f, i) => (f.x = (i - 0.5) * distance));
  return fight;
}

const COMBO: Button[] = ['punch', 'punch', 'kick'];
const COMBO_DAMAGE = ATTACKS.punch.damage + ATTACKS.hook.damage + ATTACKS.finisher.damage;

describe('3 vuruşluk kombo', () => {
  // İnsan parmağı saniyede yaklaşık 4 ile 8 kez basar: 8 ile 15 kare arası.
  it.each([6, 8, 10, 12, 14])('yumruk, yumruk, tekme %i karede bir basılınca çıkar', (every) => {
    const fight = fightAt(1);
    const { attacks, hits } = tap(fight, COMBO, every);
    expect(attacks).toEqual(['punch', 'hook', 'finisher']);
    expect(hits.map((hit) => hit.combo)).toEqual([1, 2, 3]);
    expect(fight.fighters[1].health).toBe(FULL - COMBO_DAMAGE);
  });

  it('en uzaktan değen yumruktan sonra bile üç vuruş da yetişir', () => {
    const { hits } = tap(fightAt(farthest('punch')), COMBO, 9);
    expect(hits.map((hit) => hit.combo)).toEqual([1, 2, 3]);
  });

  it('vurulan kişi araya blok sokamaz', () => {
    const fight = fightAt(1);
    const hits: boolean[] = [];
    for (let frame = 0; frame < 120; frame++) {
      const button = frame < 27 && frame % 9 < 4 ? COMBO[Math.floor(frame / 9)] : null;
      // Rakip ilk yumruk değdikten sonra bloka asılır.
      const block = fight.fighters[1].health < FULL;
      stepFight(fight, [button ? press(button) : press(), block ? press('block') : press()]);
      for (const event of fight.events) if (event.type === 'hit') hits.push(event.blocked);
    }
    expect(hits).toEqual([false, false, false]);
  });

  it('boşa giden yumruk komboya dönmez', () => {
    const { attacks } = tap(fightAt(4), COMBO, 8);
    expect(attacks).not.toContain('hook');
    expect(attacks).not.toContain('finisher');
  });

  it.each(CHARACTER_IDS)('%s: yalnızca yumruğa basınca tekme çıkmaz ve sonsuza kadar vurulamaz', (id) => {
    const { attacks, hits } = tap(duel(id, 1), Array(20).fill('punch'), 8);
    expect(attacks).not.toContain('finisher');
    // Kendi serisinde kaç yumruk varsa o kadar: Kor'da üç, Şimşek'te dört.
    const { combo } = CHARACTERS[id];
    let longest = 2;
    for (let next = combo?.hook; next?.button === 'punch'; next = combo?.[next.attack]) longest++;
    expect(Math.max(...hits.map((hit) => hit.combo))).toBe(longest);
  });

  it.each([6, 8, 10, 12, 14])('Kor: yumruk, yumruk, yumruk %i karede bir basılınca ateşli aparkat çıkar ve yere düşürür', (every) => {
    const fight = fightAt(1);
    const { attacks, hits } = tap(fight, ['punch', 'punch', 'punch'], every);
    expect(attacks).toEqual(['punch', 'hook', 'uppercut']);
    expect(hits.map((hit) => hit.combo)).toEqual([1, 2, 3]);
    expect(hits.at(-1)!.blocked).toBe(false);
    // Döner tekme uzağa savurur ve biraz daha çok acıtır; aparkattan sonra rakip yakında kalır.
    const kicked = fightAt(1);
    tap(kicked, COMBO, every);
    const gap = ({ fighters: [a, b] }: Fight) => b.x - a.x;
    expect(gap(fight)).toBeLessThan(gap(kicked) - 0.5);
    expect(fight.fighters[1].health).toBeGreaterThan(kicked.fighters[1].health);
  });

  it('bir kez basılan yumruk tek vuruştur', () => {
    expect(tap(fightAt(1), ['punch'], 60).attacks).toEqual(['punch']);
  });

  it('dövüş donmuşken basılıp bırakılan tuş kaybolmaz', () => {
    const fight = fightAt(1);
    stepFight(fight, [press('punch'), press()]);
    while (fight.freeze === 0) stepFight(fight, [press(), press()]);
    stepFight(fight, [press('punch'), press()]);
    expect(fight.frozen).toBe(true);
    run(fight, 6);
    expect(fight.fighters[0].attack).toBe('hook');
  });

  it('bloklanan son vuruştan sonra rakip önce toparlanır', () => {
    for (const id of ['finisher', 'uppercut', 'ember'] as const) {
      const { active, recovery, blockStun } = ATTACKS[id];
      expect(active + recovery - blockStun).toBeGreaterThan(ATTACKS.punch.startup);
    }
  });
});

/** Komboyu değdirir; son vuruşun değdiği anda durur. */
function felled(defender: Button[] = []): Fight {
  const fight = fightAt(1);
  for (let frame = 0; frame < 120; frame++) {
    const button = frame < 27 && frame % 9 < 4 ? COMBO[Math.floor(frame / 9)] : null;
    stepFight(fight, [button ? press(button) : press(), press(...defender)]);
    if (fight.events.some((event) => event.type === 'hit' && event.attack === 'finisher')) return fight;
  }
  throw new Error('Son vuruş değmedi');
}
const DOWN = FIGHTER.downFrames + FIGHTER.riseFrames;

describe('yere düşme', () => {
  it('kombonun son vuruşu düşürür; rakip yaklaşık 1 saniyede kalkıp serbest kalır', () => {
    const fight = felled();
    const victim = fight.fighters[1];
    expect(victim.state).toBe('knockdown');
    expect(victim.health).toBeGreaterThan(0);
    expect(DOWN).toBeGreaterThanOrEqual(50);
    expect(DOWN).toBeLessThanOrEqual(75);
    run(fight, FIGHTER.downFrames);
    expect(victim.state).toBe('rise');
    // Tuşlar kalkana kadar işlemez.
    run(fight, FIGHTER.riseFrames - 1, [], ['punch']);
    expect(victim.state).toBe('rise');
    run(fight, 2, [], ['block']);
    expect(victim.state).toBe('block');
  });

  it('yerdeyken ve kalkarken vurulamaz', () => {
    const fight = felled();
    const [attacker, victim] = fight.fighters;
    const { health } = victim;
    for (let i = 0; i < DOWN; i++) {
      expect(hurtbox(victim)).toBeNull();
      attacker.x = victim.x - 0.8;
      attacker.specialWait = 0;
      const presses: Button[][] = [['punch'], ['kick'], ['down', 'kick'], ['special']];
      run(fight, 1, i % 3 === 0 ? presses[Math.floor(i / 20) % presses.length] : []);
    }
    expect(victim.health).toBe(health);
  });

  it('kalktıktan sonra yine vurulabilir', () => {
    const fight = felled();
    const [attacker, victim] = fight.fighters;
    run(fight, DOWN + 1);
    const { health } = victim;
    attacker.x = victim.x - 0.8;
    run(fight, 20, ['punch']);
    expect(victim.health).toBeLessThan(health);
  });

  it('içinden yürünmez', () => {
    const fight = felled();
    const [attacker, victim] = fight.fighters;
    run(fight, DOWN, ['right']);
    expect(victim.x - attacker.x).toBeGreaterThan(BODY.halfWidth * 2 - ARENA.maxSeparation);
  });

  it('bloklanan son vuruş ve öteki saldırılar düşürmez', () => {
    const fight = fightAt(1);
    const attacker = fight.fighters[0];
    run(fight, 1, [], ['block']);
    Object.assign(attacker, { state: 'attack', attack: 'finisher', stateFrame: 0 });
    run(fight, total('finisher'), [], ['block']);
    expect(fight.fighters[1].state).toBe('block');
    expect(fight.fighters[1].health).toBeLessThan(FULL);
    const felling = Object.entries(ATTACKS).filter(([, attack]) => attack.fells).map(([id]) => id);
    expect(felling).toEqual(['finisher', 'uppercut', 'pillar', 'anvil']);
  });

  it('canı biten kalkmaz; süre yerdeyken biterse canı kalan kalkar', () => {
    const last = felled();
    last.fighters[1].health = 0;
    run(last, DOWN * 2);
    expect(last.fighters[1].state).toBe('knockdown');
    const time = felled();
    time.fighters[0].health = 1;
    endFight(time);
    run(time, DOWN + 1);
    expect(time.fighters[1].state).toBe('win');
  });
});

describe('vuruşta donma', () => {
  it.each(['punch', 'kick'] as const)('%s değince iki dövüşçü de ayardaki kadar durur', (id) => {
    const fight = fightAt(0.9);
    run(fight, ATTACKS[id].startup + 1, [id]);
    const before = structuredClone(fight.fighters);
    for (let i = 0; i < ATTACKS[id].freeze; i++) {
      stepFight(fight, [press(), press()]);
      expect(fight.frozen).toBe(true);
      expect(fight.events).toEqual([]);
      for (const side of [0, 1]) {
        // Donmuşken de tuşlar dinlenir.
        const { previousInput: _, tap: __, ...now } = fight.fighters[side];
        expect(before[side]).toMatchObject(now);
      }
    }
    stepFight(fight, [press(), press()]);
    expect(fight.frozen).toBe(false);
  });

  it('blokta daha kısa, raundu bitiren vuruşta daha uzun sürer', () => {
    const blocked = fightAt(0.9);
    run(blocked, ATTACKS.kick.startup + 1, ['kick'], ['block']);
    expect(blocked.freeze).toBe(Math.round(ATTACKS.kick.freeze * IMPACT.blocked));

    const last = fightAt(0.9);
    last.fighters[1].health = 1;
    run(last, ATTACKS.punch.startup + 1, ['punch']);
    expect(last.freeze).toBe(IMPACT.koFreeze);
    expect(last.events).toContainEqual(expect.objectContaining({ type: 'hit', ko: true }));
  });
});

/** Özel hareketleri dolu olarak başlatır. */
function charged(distance: number): Fight {
  const fight = fightAt(distance);
  for (const fighter of fight.fighters) fighter.specialWait = 0;
  return fight;
}

describe('özel hareket', () => {
  it('dolmadan çıkmaz, dolunca çıkar ve yeniden dolmaya başlar', () => {
    const fight = fightAt(4);
    run(fight, SPECIAL.cooldown - 2);
    run(fight, 1, ['special']);
    expect(fight.fighters[0].state).toBe('idle');
    run(fight, 1);
    run(fight, 1, ['special']);
    expect(fight.fighters[0].attack).toBe('ember');
    expect(fight.fighters[0].specialWait).toBe(SPECIAL.cooldown);
    run(fight, total('ember') + 5);
    run(fight, 1, ['special']);
    expect(fight.fighters[0].state).toBe('idle');
  });

  it('Kor ayardaki kadar ileri atılır ve uzaktaki rakibe değer', () => {
    const miss = charged(4.5);
    const start = miss.fighters[0].x;
    run(miss, total('ember'), ['special']);
    expect(miss.fighters[0].x - start).toBeCloseTo(ATTACKS.ember.lunge, 5);
    expect(miss.fighters[1].health).toBe(FULL);

    const hit = charged(2.6);
    run(hit, total('ember'), ['special']);
    expect(hit.fighters[1].health).toBe(FULL - ATTACKS.ember.damage);
  });

  it('Poyraz’ın rüzgârı uzaktan gider ve bir kez değer', () => {
    const fight = charged(5);
    run(fight, ATTACKS.gale.startup, [], ['special']);
    expect(fight.projectiles).toHaveLength(0);
    run(fight, 1);
    expect(fight.projectiles).toHaveLength(1);
    expect(fight.fighters[0].health).toBe(FULL);
    run(fight, 120);
    expect(fight.projectiles).toHaveLength(0);
    expect(fight.fighters[0].health).toBe(FULL - ATTACKS.gale.damage);
  });

  it('rüzgâr zıplanınca ıskalar, eğilince değer, bloklanınca az can götürür', () => {
    const outcome = (defense: Button[]) => {
      const fight = charged(3);
      run(fight, ATTACKS.gale.startup + 1, [], ['special']);
      const arrive = Math.ceil((3 - ATTACKS.gale.box.to) / ATTACKS.gale.projectile!.speed);
      run(fight, arrive - 14);
      run(fight, 50, defense);
      return FULL - fight.fighters[0].health;
    };
    expect(outcome(['up'])).toBe(0);
    expect(outcome(['down'])).toBe(ATTACKS.gale.damage);
    expect(outcome(['block'])).toBeLessThan(ATTACKS.gale.damage / 2);
  });

  it('ıskalayan rüzgâr arenadan çıkınca kaybolur', () => {
    const fight = charged(3);
    fight.fighters[1].x = -ARENA.halfWidth;
    fight.fighters[0].x = ARENA.halfWidth;
    fight.fighters[0].facing = -1;
    fight.fighters[1].facing = 1;
    run(fight, ATTACKS.gale.startup + ATTACKS.gale.projectile!.frames + 5, [], ['special']);
    expect(fight.projectiles).toHaveLength(0);
  });

  it('yeni rauntta havadaki rüzgâr ve dolan özel hareket sıfırlanır', () => {
    const fight = createFight();
    expect(fight.projectiles).toEqual([]);
    expect(fight.fighters.map((f) => f.specialWait)).toEqual([SPECIAL.cooldown, SPECIAL.cooldown]);
  });
});
