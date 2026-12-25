import { describe, expect, it } from 'vitest';
import { FIGHTER, MATCH } from '../src/game/config';
import { createMatch, introduce, introduced, matchWinner, resetMatch, skipEntrance, stepMatch, type Match } from '../src/game/match';
import { SLOW_END } from '../src/render/cinema';
import type { Button } from '../src/game/input';
import { announcement, curtain, secondsLeft } from '../src/ui/announce';
import { press } from './helpers';

function run(match: Match, frames: number, a: Button[] = [], b: Button[] = []): void {
  for (let i = 0; i < frames; i++) stepMatch(match, [press(...a), press(...b)]);
}

/** Dövüş başlayınca verilen kişinin canını tek vuruşluk bırakıp rakibine vurdurur. */
function knockOut(match: Match, loser: 0 | 1): void {
  run(match, MATCH.introFrames);
  const [a, b] = match.fight.fighters;
  a.x = -0.45;
  b.x = 0.45;
  match.fight.fighters[loser].health = 1;
  const punch: Button[] = ['punch'];
  for (let i = 0; i < 20 && match.phase === 'fight'; i++) {
    run(match, 1, loser === 1 ? punch : [], loser === 0 ? punch : []);
  }
  expect(match.phase).toBe('roundEnd');
}

describe('maç başındaki tanıtım', () => {
  it('dövüşçüleri sırayla tanıtır, tuşlar dövüştürmez, süre akmaz', () => {
    const match = createMatch();
    introduce(match);
    expect(introduced(match)).toBe(0);
    run(match, MATCH.entranceFrames, ['right', 'punch']);
    expect(introduced(match)).toBe(1);
    expect(match.fight.fighters.map((f) => f.state)).toEqual(['idle', 'idle']);
    run(match, MATCH.entranceFrames);
    expect(introduced(match)).toBeNull();
    expect(match).toMatchObject({ phase: 'intro', phaseFrame: 0, timeLeft: MATCH.roundFrames });
    expect(announcement(match)).toBe('1. raunt');
    expect(curtain(match)).toBe(0);
  });

  it('istenince geçilir', () => {
    const match = createMatch();
    introduce(match);
    run(match, 5);
    skipEntrance(match);
    expect(match.phase).toBe('intro');
    run(match, MATCH.introFrames);
    skipEntrance(match);
    expect(match.phase).toBe('fight');
  });

  it('sonraki rauntlarda çıkmaz', () => {
    const match = createMatch();
    introduce(match);
    skipEntrance(match);
    knockOut(match, 1);
    run(match, MATCH.roundEndFrames);
    expect(match).toMatchObject({ phase: 'intro', round: 2 });
    expect(curtain(match)).toBe(1);
  });
});

describe('raunt başlangıcı', () => {
  it('"Dövüş!" denene kadar tuşlar işlemez ve süre akmaz', () => {
    const match = createMatch();
    const { x } = match.fight.fighters[0];
    run(match, MATCH.introFrames - 1, ['right']);
    expect(match.phase).toBe('intro');
    expect(match.fight.fighters[0].x).toBe(x);
    expect(match.timeLeft).toBe(MATCH.roundFrames);
    run(match, 2, ['right']);
    expect(match.fight.fighters[0].x).toBeGreaterThan(x);
  });
});

describe('süre', () => {
  it('99 saniyedir ve saniyede 60 kare azalır', () => {
    const match = createMatch();
    expect(secondsLeft(match)).toBe(99);
    run(match, MATCH.introFrames + 60);
    expect(secondsLeft(match)).toBe(98);
    run(match, 98 * 60 - 1);
    expect(secondsLeft(match)).toBe(1);
    expect(match.phase).toBe('fight');
    run(match, 1);
    expect(match.phase).toBe('roundEnd');
  });

  it('bitince canı çok olan kazanır, diğeri ayakta kalır', () => {
    const match = createMatch();
    match.fight.fighters[0].health = 40;
    match.fight.fighters[1].health = 41;
    run(match, MATCH.introFrames + MATCH.roundFrames + 5);
    expect(match.result).toEqual({ winner: 1, reason: 'time' });
    expect(match.wins).toEqual([0, 1]);
    expect(match.fight.fighters.map((f) => f.state)).toEqual(['idle', 'win']);
  });

  it('bittikten sonra değen vuruş can götürmez', () => {
    const match = createMatch();
    run(match, MATCH.introFrames);
    const [a, b] = match.fight.fighters;
    a.x = -0.45;
    b.x = 0.45;
    match.timeLeft = 3;
    run(match, 40, ['punch']);
    expect(b.health).toBe(FIGHTER.maxHealth);
  });

  it('canlar eşitse raunt kimseye yazılmaz ve tekrar oynanır', () => {
    const match = createMatch();
    run(match, MATCH.introFrames + MATCH.roundFrames);
    expect(match.result?.winner).toBeNull();
    run(match, MATCH.roundEndFrames);
    expect(match.phase).toBe('intro');
    expect(match.round).toBe(1);
    expect(match.wins).toEqual([0, 0]);
  });
});

describe('maç', () => {
  it('K.O. raunt kazandırır; yeni raunt dolu can ve süreyle başlar', () => {
    const match = createMatch();
    const { fight } = match;
    knockOut(match, 1);
    expect(match.result).toEqual({ winner: 0, reason: 'ko' });
    run(match, MATCH.roundEndFrames);
    expect(match).toMatchObject({ phase: 'intro', round: 2, wins: [1, 0], result: null });
    expect(match.timeLeft).toBe(MATCH.roundFrames);
    expect(match.fight).toBe(fight); // Çizim aynı nesneyi izler.
    expect(fight.fighters.map((f) => f.health)).toEqual([FIGHTER.maxHealth, FIGHTER.maxHealth]);
  });

  it('2 raunt alan kazanır ve maç durur', () => {
    const match = createMatch();
    knockOut(match, 1);
    run(match, MATCH.roundEndFrames);
    knockOut(match, 1);
    expect(matchWinner(match)).toBe(0);
    run(match, MATCH.roundEndFrames + 600, ['punch'], ['kick']);
    expect(match).toMatchObject({ phase: 'matchEnd', round: 2, wins: [2, 0] });
  });

  it('1-1 olunca üçüncü ve son raunt oynanır', () => {
    const match = createMatch();
    knockOut(match, 1);
    run(match, MATCH.roundEndFrames);
    knockOut(match, 0);
    run(match, MATCH.roundEndFrames);
    expect(match).toMatchObject({ phase: 'intro', round: 3, wins: [1, 1] });
    expect(announcement(match)).toBe('Son raunt');
    knockOut(match, 0);
    run(match, MATCH.roundEndFrames);
    expect(match).toMatchObject({ phase: 'matchEnd', wins: [1, 2] });
  });

  it('yeniden başlatınca her şey sıfırlanır', () => {
    const match = createMatch();
    knockOut(match, 1);
    resetMatch(match);
    expect(match).toEqual(createMatch());
  });
});

describe('yazılar', () => {
  it('sırayla raunt, Dövüş!, K.O. ve kazanan', () => {
    const match = createMatch();
    expect(announcement(match)).toBe('1. raunt');
    run(match, MATCH.introFrames - 1);
    expect(announcement(match)).toBe('Dövüş!');
    run(match, 60);
    expect(announcement(match)).toBeNull();
    const next = createMatch();
    knockOut(next, 0);
    // Yazı düşüşü kapatmasın diye ağır çekimin bitmesini bekler.
    expect(announcement(next)).toBeNull();
    run(next, SLOW_END);
    expect(announcement(next)).toBe('K.O.');
    run(next, MATCH.roundEndFrames - SLOW_END - 1);
    expect(announcement(next)).toBe('Poyraz kazandı');
  });

  it('rauntlar arasında ekran kararır, maç sonunda kararmaz', () => {
    const match = createMatch();
    knockOut(match, 1);
    run(match, MATCH.roundEndFrames - 1);
    expect(curtain(match)).toBeGreaterThan(0.9);
    run(match, 1);
    expect(curtain(match)).toBe(1);
    run(match, 30);
    expect(curtain(match)).toBe(0);
    resetMatch(match);
    match.wins = [1, 0];
    knockOut(match, 1);
    run(match, MATCH.roundEndFrames - 1);
    expect(curtain(match)).toBe(0);
  });
});
