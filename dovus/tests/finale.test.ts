import { describe, expect, it } from 'vitest';
import { cuesFor } from '../src/audio/cues';
import { AiInput } from '../src/game/ai';
import { ARENA, CHANCE, FIGHTER, FINALE_LOCK, FINALES, IMPACT, MATCH, SPECIAL, type Pair } from '../src/game/config';
import type { Button } from '../src/game/input';
import { canSkipFinale, createMatch, matchWinner, resetMatch, skipFinale, stepMatch, type Match } from '../src/game/match';
import { closeUp, dusk, pace } from '../src/render/cinema';
import { heat, sooty } from '../src/render/finales';
import { announcement, chanceLeft, charge } from '../src/ui/announce';
import { press } from './helpers';

const KOR = FINALES.kor!;

function run(match: Match, frames: number, a: Button[] = [], b: Button[] = []): void {
  for (let i = 0; i < frames; i++) stepMatch(match, [press(...a), press(...b)]);
}

interface Setup {
  pair?: Pair;
  winner?: 0 | 1;
  finishers?: [boolean, boolean];
  /** Kazananın yeri ve aradaki uzaklık. */
  at?: number;
  gap?: number;
  /** Son rauntta mı? */
  last?: boolean;
  button?: Button;
}

/** Bir tarafın son vuruşu değer. */
function win({ pair = ['kor', 'derya'], winner = 0, finishers = [true, false], at, gap = 0.9, last = true, button = 'punch' }: Setup = {}): Match {
  const match = createMatch(pair);
  match.finishers = finishers;
  if (last) match.wins[winner] = MATCH.winsNeeded - 1;
  run(match, MATCH.introFrames);
  const { fighters } = match.fight;
  const side = winner === 0 ? 1 : -1;
  fighters[winner].x = at ?? (-gap / 2) * side;
  fighters[1 - winner].x = fighters[winner].x + gap * side;
  fighters[1 - winner].health = 1;
  fighters[winner].specialWait = button === 'special' ? 0 : SPECIAL.cooldown;
  for (let i = 0; i < 60 && match.phase === 'fight'; i++) {
    const keys: Button[] = button === 'special' || i === 0 ? [button] : [];
    run(match, 1, winner === 0 ? keys : [], winner === 1 ? keys : []);
  }
  expect(match.result).toEqual({ winner, reason: 'ko' });
  return match;
}

/** Özel'e basar ve bitirişin başlamasını bekler. */
function call(match: Match): void {
  const keys: Button[] = ['special'];
  run(match, Math.max(0, IMPACT.koFreeze + CHANCE.notice - match.phaseFrame));
  run(match, 1, keys, keys);
  for (let i = 0; i < 120 && match.phase === 'chance'; i++) run(match, 1);
  expect(match.phase).toBe('finale');
}

describe('son söz', () => {
  it('maçı kazandıran vuruştan sonra rakip düşmez, 3 saniye sallanır', () => {
    const match = win();
    expect(match.phase).toBe('chance');
    expect(match.wins).toEqual([MATCH.winsNeeded, 0]);
    run(match, IMPACT.koFreeze);
    expect(announcement(match)).toBe('Son söz senin!');
    expect(chanceLeft(match)).toBe(1);
    expect(charge(match, 0)).toBe(1);
    run(match, 3 * 60 - 1);
    expect(match.phase).toBe('chance');
    expect(match.fight.fighters.map((f) => f.state)).toEqual(['idle', 'dizzy']);
    expect(chanceLeft(match)).toBeLessThan(0.02);
  });

  it('basılmazsa rakip olağan biçimde, ağır çekimde düşer ve maç biter', () => {
    const match = win();
    run(match, IMPACT.koFreeze + CHANCE.frames);
    expect(match).toMatchObject({ phase: 'roundEnd', result: { winner: 0, reason: 'ko' } });
    expect(match.fight.finale).toBeNull();
    expect(match.fight.fighters[1].state).toBe('knockdown');
    expect(pace(match)).toBeLessThan(1);
    let fell = 0;
    for (let i = 0; i < 60; i++) {
      run(match, 1);
      if (match.fight.events.some((event) => event.type === 'fall')) fell = pace(match);
    }
    expect(fell).toBeLessThan(0.5);
    expect(match.fight.fighters[0].state).toBe('win');
    run(match, MATCH.roundEndFrames);
    expect(match.phase).toBe('matchEnd');
    expect(match.fight.fighters[1].state).toBe('knockdown');
  });

  it.each<[string, Setup]>([
    ['maç daha bitmediyse', { last: false }],
    ['bilgisayar kazandıysa', { pair: ['derya', 'kor'], winner: 1 }],
    ['kazananın bitirişi yoksa', { pair: ['derya', 'kor'] }],
  ])('%s verilmez; rakip hemen düşer', (_, setup) => {
    const match = win(setup);
    expect(match.phase).toBe('roundEnd');
    expect(match.fight.fighters[1 - (setup.winner ?? 0)].state).toBe('knockdown');
  });

  it('süre bitince verilmez', () => {
    const match = createMatch(['kor', 'derya']);
    match.finishers = [true, true];
    match.wins = [1, 0];
    match.fight.fighters[1].health = 10;
    match.timeLeft = 1;
    run(match, MATCH.introFrames + 1);
    expect(match).toMatchObject({ phase: 'roundEnd', result: { winner: 0, reason: 'time' } });
  });

  it('ikisi birden düşerse verilmez', () => {
    const match = createMatch(['kor', 'derya']);
    match.finishers = [true, true];
    match.wins = [1, 1];
    run(match, MATCH.introFrames);
    const [a, b] = match.fight.fighters;
    [a.x, b.x, a.health, b.health] = [-0.45, 0.45, 1, 1];
    for (let i = 0; i < 20 && match.phase === 'fight'; i++) run(match, 1, ['punch'], ['punch']);
    expect(match).toMatchObject({ phase: 'roundEnd', result: { winner: null } });
  });

  it('iki kişilik oyunda ikinci oyuncu da yapabilir; birincinin tuşu saymaz', () => {
    const match = win({ pair: ['derya', 'kor'], winner: 1, finishers: [true, true] });
    run(match, IMPACT.koFreeze + CHANCE.notice);
    expect(announcement(match)).toBe('Son söz senin, Kor!');
    run(match, 1, ['special']);
    run(match, 60);
    expect(match.phase).toBe('chance');
    run(match, 1, [], ['special']);
    run(match, 2);
    expect(match.phase).toBe('finale');
  });

  it('özel hareketle kazanan, tuşu bırakıp yeniden basmadıkça bitiriş başlamaz', () => {
    const match = win({ button: 'special', gap: 1.6 });
    run(match, 60, ['special']);
    expect(match.phase).toBe('chance');
    run(match, 1);
    call(match);
  });

  it('tuşlara hızlı hızlı basan da yazıyı görür ve bitirişi yanlışlıkla geçmez', () => {
    const match = win();
    let seen = 0;
    for (let i = 0; match.phase === 'chance'; i++) {
      run(match, 1, i % 6 < 3 ? ['special'] : []);
      if (announcement(match) === 'Son söz senin!') seen++;
    }
    expect(match.phase).toBe('finale');
    expect(seen).toBeGreaterThanOrEqual(CHANCE.notice);
    for (let i = 0; i < 90; i++) {
      run(match, 1);
      if (i % 6 === 0) skipFinale(match);
    }
    expect(match.phase).toBe('finale');
  });

  it('bilgisayarın bastığı tuşlar hiçbir şey başlatmaz', () => {
    const match = win({ pair: ['derya', 'kor'], winner: 1 });
    const ai = new AiInput(match.fight, 1, 'hard');
    for (let i = 0; i < MATCH.roundEndFrames; i++) stepMatch(match, [press('special'), ai.read()]);
    expect(match.phase).toBe('matchEnd');
  });
});

describe('Sıcak Hava', () => {
  it.each([
    ['dip dibeyken', { gap: 0.6 }],
    ['rakip duvara dayalıyken', { at: ARENA.halfWidth - 0.7, gap: 0.7 }],
    ['kazanan duvara dayalıyken', { at: -ARENA.halfWidth, gap: 0.7 }],
  ])('%s ikisi uygun uzaklığa geçince başlar', (_, setup) => {
    const match = win(setup);
    call(match);
    const [a, b] = match.fight.fighters;
    const gap = b.x - a.x;
    expect(gap).toBeGreaterThanOrEqual(CHANCE.near - 0.05);
    expect(gap).toBeLessThanOrEqual(CHANCE.far);
    expect(match.phaseFrame).toBe(0);
    expect(a.facing).toBe(1);
  });

  it('uzaktaki rakibe önce yaklaşır', () => {
    const match = win();
    match.fight.fighters[1].x = 4;
    match.fight.fighters[1].pushVelocity = 0;
    call(match);
    const [a, b] = match.fight.fighters;
    expect(b.x - a.x).toBeLessThanOrEqual(CHANCE.far);
  });

  it('havada vurulan önce yere iner', () => {
    const match = win();
    match.fight.fighters[1].y = 1;
    call(match);
    expect(match.fight.fighters[1].y).toBe(0);
  });

  it('rakip yükselir, el çırpılınca düşer; can ve sonuç değişmez', () => {
    const match = win();
    call(match);
    const { fight } = match;
    const [kor, rival] = fight.fighters;
    const heights: number[] = [];
    const moments: string[] = [];
    let fell = -1;
    let landed = -1;
    let seconds = 0;
    while (match.phase === 'finale') {
      seconds += 1 / 60 / pace(match);
      run(match, 1, ['punch']);
      const { frame } = fight.finale!;
      heights[frame] = rival.y;
      for (const event of fight.events) {
        if (event.type === 'finale') moments.push(`${event.moment} ${frame}`);
        if (event.type === 'fall') fell = frame;
        if (event.type === 'land') landed = frame;
      }
      if (frame < KOR.cheer) expect(kor.state).toBe('finale');
    }
    expect(moments).toEqual([`slam ${KOR.slam}`, `clap ${KOR.clap}`]);
    expect(heights[KOR.lift]).toBeLessThan(0.05);
    expect(Math.max(...heights.slice(1))).toBeLessThan(KOR.height + 0.06);
    expect(heights[KOR.drop]).toBeCloseTo(KOR.height);
    // Hiçbir karede sıçramaz.
    for (let i = 2; i < KOR.drop; i++) expect(Math.abs(heights[i] - heights[i - 1])).toBeLessThan(0.04);
    // Sırtı, havadan tam indiği karede yere değer.
    expect(fell).toBe(KOR.drop + FIGHTER.fallFrames);
    expect(landed).toBe(fell);
    expect(seconds).toBeGreaterThan(4);
    expect(seconds).toBeLessThan(5.6);
    expect(kor.state).toBe('win');
    expect(match).toMatchObject({ phase: 'roundEnd', result: { winner: 0, reason: 'finale' }, wins: [2, 0] });
    expect(kor.health).toBe(FIGHTER.maxHealth);
    expect(announcement(match)).toBe('Kor kazandı');
    run(match, MATCH.finaleEndFrames);
    expect(match.phase).toBe('matchEnd');
    expect(matchWinner(match)).toBe(0);
    run(match, 400);
    expect(rival.state).toBe('knockdown');
    expect(kor.state).toBe('win');
  });

  it('hemen geçilmez; sonra her anda geçilir ve rakip olağan biçimde düşer', () => {
    for (let at = FINALE_LOCK; at < KOR.end; at += 13) {
      const match = win();
      call(match);
      run(match, FINALE_LOCK - 1);
      skipFinale(match);
      expect(match.phase).toBe('finale');
      run(match, at - FINALE_LOCK + 1);
      expect(canSkipFinale(match)).toBe(true);
      skipFinale(match);
      expect(match.phase).toBe('roundEnd');
      const { fighters, finale } = match.fight;
      expect(heat(KOR, finale!.frame)).toBe(0);
      run(match, 60);
      expect(fighters[1]).toMatchObject({ state: 'knockdown', y: 0 });
      expect(fighters[0].state).toBe('win');
      run(match, MATCH.finaleEndFrames);
      expect(match.phase).toBe('matchEnd');
    }
  });

  it('yeniden başlatınca iz kalmaz', () => {
    const match = win();
    call(match);
    run(match, 120);
    resetMatch(match);
    const fresh = createMatch(['kor', 'derya']);
    fresh.finishers = [true, false];
    expect(match).toEqual(fresh);
  });

  it('kamera, karanlık ve yazı sıçramaz', () => {
    const match = win();
    run(match, IMPACT.koFreeze + CHANCE.notice);
    let last = { dusk: dusk(match, 0), weight: closeUp(match, 0)!.weight, kind: 'finale' };
    run(match, 1, ['special']);
    for (let i = 0; i < KOR.end + 150; i++) {
      const shot = closeUp(match, 0);
      const now = { dusk: dusk(match, 0), weight: shot?.weight ?? 0, kind: shot?.kind ?? last.kind };
      expect(Math.abs(now.dusk - last.dusk)).toBeLessThan(0.13);
      expect(Math.abs(now.weight - last.weight)).toBeLessThan(0.13);
      if (now.kind !== last.kind) expect(now.weight).toBeLessThan(0.1);
      last = now;
      run(match, 1);
    }
    expect(last).toMatchObject({ dusk: 0, weight: 0 });
    expect(match.phase).toBe('matchEnd');
  });

  it('sesler ve alev bitirişin anlarını izler', () => {
    const match = win();
    call(match);
    const heard: string[] = [];
    while (match.phase === 'finale') {
      run(match, 1);
      for (const { sound } of cuesFor(match)) heard.push(sound);
    }
    expect(heard).toEqual(['blast', 'flames', 'flames', 'flames', 'clap', 'land', 'fall']);
    expect(heat(KOR, KOR.slam)).toBe(0);
    expect(heat(KOR, KOR.top)).toBe(1);
    expect(heat(KOR, KOR.drop)).toBe(0);
    expect(sooty(KOR, KOR.lift)).toBe(0);
    expect(sooty(KOR, KOR.clap)).toBe(1);
  });
});
