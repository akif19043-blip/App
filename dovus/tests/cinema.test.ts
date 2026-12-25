import { describe, expect, it } from 'vitest';
import { ATTACKS, CHARACTER_IDS, CHARACTERS, IMPACT, MATCH } from '../src/game/config';
import { createMatch, stepMatch, type Match } from '../src/game/match';
import { closeUp, dusk, pace, SLOW_END } from '../src/render/cinema';
import { press } from './helpers';

const wait = (match: Match, frames: number) => {
  for (let i = 0; i < frames; i++) stepMatch(match, [press(), press()]);
};

/** İlk dövüşçü rakibini tek yumrukla devirir. */
function ko(): Match {
  const match = createMatch();
  wait(match, MATCH.introFrames);
  const [a, b] = match.fight.fighters;
  [a.x, b.x, b.health] = [-0.45, 0.45, 1];
  while (match.phase === 'fight') stepMatch(match, [press('punch'), press()]);
  return match;
}

describe('K.O. anı', () => {
  it('düşüş yaklaşık 1 saniye ağır çekimde görünür, sonra hız düzelir', () => {
    const match = ko();
    let slow = 0;
    let fell = -1;
    for (let i = 0; i < MATCH.roundEndFrames - 1; i++) {
      const speed = pace(match);
      if (speed < 1) slow += 1 / 60 / speed;
      if (match.fight.events.some((event) => event.type === 'fall')) fell = speed;
      wait(match, 1);
    }
    expect(slow).toBeGreaterThan(0.9);
    expect(slow).toBeLessThan(1.1);
    // Sırtın yere değdiği an ağır çekimdedir.
    expect(fell).toBeLessThan(0.5);
  });

  it('vuruşun donması yavaşlamaz', () => {
    const match = ko();
    expect(pace(match)).toBe(1);
    wait(match, IMPACT.koFreeze);
    expect(pace(match)).toBeLessThan(1);
  });

  it('kamera düşene yaklaşır ve kazananın adı çıkmadan uzaklaşır', () => {
    const match = ko();
    wait(match, IMPACT.koFreeze);
    expect(closeUp(match, 0)!.weight).toBeGreaterThan(0.8);
    wait(match, 8);
    expect(closeUp(match, 0)).toEqual({ weight: 1, on: [1], kind: 'ko' });
    wait(match, SLOW_END + 40 - IMPACT.koFreeze - 8);
    expect(closeUp(match, 0)).toBeNull();
  });

  it('süre bitince ağır çekim ve yakın plan olmaz', () => {
    const match = createMatch();
    match.fight.fighters[0].health = 40;
    match.timeLeft = 1;
    wait(match, MATCH.introFrames + 1);
    expect(match.result?.reason).toBe('time');
    for (let i = 0; i < 100; i++, wait(match, 1)) {
      expect(pace(match)).toBe(1);
      expect(closeUp(match, 0)).toBeNull();
    }
  });
});

describe('özel hareket', () => {
  it.each(CHARACTER_IDS)('%s: yarım saniyeden kısa sürer, vuruş çıkarken görüntü olağandır', (id) => {
    const match = createMatch([id, id === 'kor' ? 'ayaz' : 'kor']);
    wait(match, MATCH.introFrames);
    match.fight.fighters[0].specialWait = 0;
    const { startup } = ATTACKS[CHARACTERS[id].special];
    const weights: number[] = [];
    for (let i = 0; i < 60; i++) {
      stepMatch(match, [i === 0 ? press('special') : press(), press()]);
      const f = match.fight.fighters[0];
      const shot = closeUp(match, 0);
      if (shot) expect(shot).toMatchObject({ kind: 'special', on: [0] });
      expect(dusk(match, 0)).toBe(shot?.weight ?? 0);
      if (f.attack && f.stateFrame >= startup) expect(dusk(match, 0)).toBe(0);
      weights.push(dusk(match, 0));
      expect(pace(match)).toBe(1);
    }
    const seen = weights.filter((weight) => weight > 0).length;
    expect(seen).toBeGreaterThan(8);
    expect(seen).toBeLessThan(30);
    expect(Math.max(...weights)).toBeGreaterThan(0.95);
  });

  it('yumruk ve tekmede kamera kımıldamaz', () => {
    const match = createMatch();
    wait(match, MATCH.introFrames);
    for (const button of ['punch', 'kick'] as const) {
      for (let i = 0; i < 40; i++) {
        stepMatch(match, [i === 0 ? press(button) : press(), press()]);
        expect(closeUp(match, 0.5)).toBeNull();
      }
    }
  });
});
