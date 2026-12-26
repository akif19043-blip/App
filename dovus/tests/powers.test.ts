import { describe, expect, it } from 'vitest';
import { AiInput } from '../src/game/ai';
import { ATTACKS, CHARACTER_IDS, CHARACTERS, FIGHTER, SPECIAL, type AttackId, type CharacterId } from '../src/game/config';
import { createFight, type Fight, type FightEvent } from '../src/game/fight';
import type { Button } from '../src/game/input';
import { createMatch, stepMatch } from '../src/game/match';
import { summary } from '../src/net/rollback';
import { ROSTER } from '../src/ui/roster';
import { press, run } from './helpers';
import { seeded } from './players';

const FULL = FIGHTER.maxHealth;
const total = (id: AttackId) => ATTACKS[id].startup + ATTACKS[id].active + ATTACKS[id].recovery;

/** Özeli dolu iki dövüşçü; `side` 1 ise Kor sağdadır. */
function duel(distance: number, rival: CharacterId = 'derya', side: 0 | 1 = 0): Fight {
  const fight = createFight(side === 0 ? ['kor', rival] : [rival, 'kor']);
  fight.fighters.forEach((f, i) => Object.assign(f, { specialWait: 0, x: (i - 0.5) * distance }));
  return fight;
}

/** Kor `buttons` ile gücünü yapar, rakip her karede `answer(kare)` tuşlarına basar. Olanları verir. */
function play(fight: Fight, buttons: Button[], frames: number, answer: (frame: number) => Button[] = () => []): FightEvent[] {
  const seen: FightEvent[] = [];
  for (let i = 0; i < frames; i++) {
    run(fight, 1, i === 0 ? buttons : [], answer(i));
    seen.push(...fight.events);
  }
  return seen;
}
const lost = (fight: Fight) => FULL - fight.fighters[1].health;

describe('yön + Özel', () => {
  it.each([[0, 'right', 'left'], [1, 'left', 'right']] as const)('%i. taraftaki Kor: yön, baktığı yere göre okunur', (side, ahead, back) => {
    const chosen = (...buttons: Button[]) => {
      const fight = duel(4, 'derya', side);
      run(fight, 1, side === 0 ? buttons : [], side === 1 ? buttons : []);
      return fight.fighters[side].attack;
    };
    expect(chosen('special')).toBe('ember');
    expect(chosen(ahead, 'special')).toBe('knee');
    expect(chosen(back, 'special')).toBe('firewall');
    expect(chosen('down', 'special')).toBe('pillar');
    expect(chosen('down', ahead, 'special')).toBe('pillar');
  });

  it('eğilirken basılınca da çıkar', () => {
    const fight = duel(3);
    run(fight, 10, ['down']);
    run(fight, 1, ['down', 'special']);
    expect(fight.fighters[0].attack).toBe('pillar');
  });

  it('bütün güçler aynı dolmayı harcar', () => {
    for (const way of [[], ['right'], ['left'], ['down']] as Button[][]) {
      const fight = duel(5);
      run(fight, 1, [...way, 'special']);
      expect(fight.fighters[0].specialWait).toBe(SPECIAL.cooldown);
      run(fight, 60);
      for (const other of [[], ['right'], ['left'], ['down']] as Button[][]) {
        run(fight, 1, [...other, 'special']);
        expect(ATTACKS[fight.fighters[0].attack ?? 'punch']).toBe(ATTACKS.punch);
        run(fight, 1);
      }
    }
  });

  it('gücü olmayan dövüşçüde yön bir şey değiştirmez', () => {
    for (const id of CHARACTER_IDS.filter((id) => !CHARACTERS[id].powers)) {
      const fight = createFight([id, 'kor']);
      fight.fighters[0].specialWait = 0;
      run(fight, 1, ['right', 'special']);
      expect(fight.fighters[0].attack).toBe(CHARACTERS[id].special);
    }
  });

  it('her gücün ve kendi kombosunun menüde adı var', () => {
    for (const id of CHARACTER_IDS) {
      const { powers, combo } = CHARACTERS[id];
      expect(Object.keys(ROSTER[id].powers ?? {}).sort()).toEqual(Object.keys(powers ?? {}).sort());
      expect(Boolean(ROSTER[id].combo)).toBe(Boolean(combo));
    }
  });
});

describe('Alevli Diz', () => {
  it('yakındakine değer, uzağa yetişmez; Özel yumruktan çabuktur', () => {
    const near = duel(1.8);
    play(near, ['right', 'special'], total('knee'));
    expect(lost(near)).toBe(ATTACKS.knee.damage);
    const far = duel(2.6);
    play(far, ['right', 'special'], total('knee'));
    expect(lost(far)).toBe(0);
    expect(ATTACKS.knee.startup).toBeLessThan(ATTACKS.ember.startup);
  });

  it('bloklanınca Kor rakipten sonra toparlanır', () => {
    const { active, recovery, blockStun } = ATTACKS.knee;
    expect(active + recovery).toBeGreaterThan(blockStun);
    const fight = duel(1.6);
    play(fight, ['right', 'special'], total('knee'), () => ['block']);
    expect(lost(fight)).toBeLessThan(ATTACKS.knee.damage / 2);
  });
});

describe('Ateş Duvarı', () => {
  const { startup, projectile } = ATTACKS.firewall;
  const wall = (fight: Fight) => fight.projectiles.find(({ attack }) => attack === 'firewall');

  it('olduğu yerde yanar, süresi dolunca söner', () => {
    const fight = duel(5);
    run(fight, 1, ['left', 'special']);
    run(fight, startup);
    const { x } = wall(fight)!;
    expect(x).toBeGreaterThan(fight.fighters[0].x);
    run(fight, projectile!.frames - 2);
    expect(wall(fight)!.x).toBe(x);
    run(fight, 3);
    expect(wall(fight)).toBeUndefined();
  });

  it('içine yürüyen yanar ve geldiği yana itilir', () => {
    const fight = duel(3.2);
    play(fight, ['left', 'special'], startup + 60, () => ['left']);
    expect(lost(fight)).toBeGreaterThanOrEqual(ATTACKS.firewall.damage);
    const { fighters } = fight;
    expect(fighters[1].x).toBeGreaterThan(fighters[0].x + 1);
  });

  it('üstünden zıplanır', () => {
    for (const distance of [2.4, 2.8, 3.2]) {
      const fight = duel(distance);
      const seen = play(fight, ['left', 'special'], startup + 10);
      const { x } = wall(fight)!;
      seen.push(...play(fight, [], 50, (i) => (i < 4 ? ['left', 'up'] : [])));
      expect(seen.some(({ type }) => type === 'hit')).toBe(false);
      expect(wall(fight)).toBeDefined();
      expect(fight.fighters[1].x, `${distance} metreden`).toBeLessThan(x);
    }
  });

  it.each(['poyraz', 'derya', 'toprak', 'ayaz'] as const)('%s ne atarsa atsın duvarda söner, duvar yanmayı sürdürür', (rival) => {
    const id = CHARACTERS[rival].special;
    const fight = duel(3, rival);
    const seen = play(fight, ['left', 'special'], startup + 50, (i) => (i === 4 ? ['special'] : []));
    expect(seen).toContainEqual(expect.objectContaining({ type: 'stopped', fighter: 0, attack: id }));
    expect(fight.fighters[0].health).toBe(FULL);
    expect(wall(fight)).toBeDefined();
  });

  it('Kor kendi duvarında yanmaz', () => {
    const fight = duel(5);
    run(fight, 1, ['left', 'special']);
    run(fight, startup + 70, ['right']);
    expect(fight.fighters[0].health).toBe(FULL);
  });
});

describe('Alev Sütunu', () => {
  const { startup, projectile } = ATTACKS.pillar;
  const burst = startup + projectile!.delay!;

  it('rakibin durduğu yerden fışkırır ve yere düşürür; önce uyarır', () => {
    for (const distance of [1.2, 2.4, 3.5]) {
      const fight = duel(distance);
      const { x } = fight.fighters[1];
      const early = play(fight, ['down', 'special'], burst - 1);
      expect(early.some(({ type }) => type === 'hit')).toBe(false);
      expect(fight.projectiles[0].x).toBeCloseTo(x);
      const seen = play(fight, [], 6);
      expect(seen.map(({ type }) => type)).toEqual(expect.arrayContaining(['erupt', 'hit']));
      expect(lost(fight)).toBe(ATTACKS.pillar.damage);
      expect(fight.fighters[1].state).toBe('knockdown');
    }
    // İnsan ekranda gördüğüne yaklaşık çeyrek saniyede karşılık verir.
    expect(projectile!.delay).toBeGreaterThanOrEqual(20);
  });

  it('çok uzaktakine yetişmez', () => {
    const fight = duel(5);
    play(fight, ['down', 'special'], burst + 20);
    expect(lost(fight)).toBe(0);
  });

  it('yer kızarınca iki yana yürüyen de, bloklayan da kurtulur', () => {
    for (const way of ['left', 'right'] as const) {
      const fight = duel(3);
      play(fight, ['down', 'special'], burst + 20, (i) => (i > startup + 4 ? [way] : []));
      expect(lost(fight), way).toBe(0);
    }
    const blocked = duel(3);
    play(blocked, ['down', 'special'], burst + 20, (i) => (i > startup + 4 ? ['block'] : []));
    expect(lost(blocked)).toBeLessThan(ATTACKS.pillar.damage / 2);
    expect(blocked.fighters[1].state).not.toBe('knockdown');
  });
});

describe('bilgisayarın Kor\'u', () => {
  it('dört gücünü de kullanır, kendi kombosunu da yapar', () => {
    const used = new Set<AttackId>();
    for (let n = 0; n < 12; n++) {
      const match = createMatch(['kor', CHARACTER_IDS[1 + (n % 5)]]);
      const players = [0, 1].map((side) => new AiInput(match.fight, side as 0 | 1, 'medium', seeded(n * 2 + side)));
      while (match.phase !== 'matchEnd') {
        stepMatch(match, [players[0].read(), players[1].read()]);
        for (const event of match.fight.events) if (event.type === 'attack' && event.fighter === 0) used.add(event.attack);
      }
    }
    expect([...used]).toEqual(expect.arrayContaining(['ember', 'knee', 'firewall', 'pillar', 'uppercut', 'finisher']));
  });

  it('aynı tuşlarla güçler de hep aynı sonucu verir', () => {
    const play = () => {
      const match = createMatch(['kor', 'ayaz']);
      const random = seeded(5);
      const ways: Button[][] = [['special'], ['right', 'special'], ['left', 'special'], ['down', 'special'], ['punch'], ['up', 'right'], []];
      const pick = () => press(...ways[Math.floor(random() * ways.length)]);
      for (let i = 0; i < 1500; i++) stepMatch(match, [pick(), pick()]);
      return summary(match);
    };
    expect(play()).toBe(play());
  });
});
