import { describe, expect, it } from 'vitest';
import { cuesFor } from '../src/audio/cues';
import { AiInput } from '../src/game/ai';
import {
  ARENA, CHANCE, CHARACTER_IDS, FIGHTER, FINALE_LOCK, FINALES, IMPACT, MATCH, SPECIAL, type CharacterId, type FinaleConfig, type FinaleKind, type Pair,
} from '../src/game/config';
import { landing, MOMENTS, turning, whirlAngle } from '../src/game/finale';
import type { Button } from '../src/game/input';
import { canSkipFinale, createMatch, matchWinner, resetMatch, skipFinale, stepMatch, type Match } from '../src/game/match';
import { closeUp, dusk, pace } from '../src/render/cinema';
import { heat } from '../src/render/acts/hotAir';
import { shine, sooty } from '../src/render/finales';
import { announcement, chanceLeft, charge, curtain } from '../src/ui/announce';
import { press } from './helpers';

/** O türün ayarları. */
function config<K extends FinaleKind>(id: CharacterId, kind: K): FinaleConfig<K> {
  const found = FINALES[id];
  if (found.kind !== kind) throw new Error(`${id}: ${found.kind}`);
  return found as unknown as FinaleConfig<K>;
}

const KOR = config('kor', 'hotAir');
/** Her dövüşçü bitirişini bu rakibe yapar. */
const RIVAL: Record<CharacterId, CharacterId> = { kor: 'derya', poyraz: 'toprak', derya: 'kor', toprak: 'simsek', simsek: 'ayaz', ayaz: 'poyraz' };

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
  /** Maçı bitiren raunt mu? */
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
  it('raundu kazandıran vuruştan sonra rakip düşmez, 3 saniye sallanır', () => {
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
    ['bilgisayar kazandıysa', { pair: ['derya', 'kor'], winner: 1 }],
    ['bilgisayar başka dövüşçüyle kazandıysa', { pair: ['kor', 'ayaz'], winner: 1 }],
  ])('%s verilmez; rakip hemen düşer', (_, setup) => {
    const match = win(setup);
    expect(match.phase).toBe('roundEnd');
    expect(match.fight.fighters[1 - (setup.winner ?? 0)].state).toBe('knockdown');
  });

  it.each<Button>(['punch', 'kick', 'special'])('ilk rauntta %s ile kazanınca da verilir; basılmazsa sonraki raunt başlar', (button) => {
    const match = win({ last: false, button });
    expect(match).toMatchObject({ phase: 'chance', wins: [1, 0] });
    run(match, IMPACT.koFreeze);
    expect(announcement(match)).toBe('Son söz senin!');
    run(match, CHANCE.frames);
    expect(match).toMatchObject({ phase: 'roundEnd', result: { winner: 0, reason: 'ko' } });
    run(match, MATCH.roundEndFrames);
    expect(match).toMatchObject({ phase: 'intro', round: 2, wins: [1, 0] });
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

  it('yazı çıkar çıkmaz basan bir daha basmak zorunda kalmaz', () => {
    const match = win();
    run(match, IMPACT.koFreeze);
    expect(announcement(match)).toBe('Son söz senin!');
    run(match, 1, ['special']);
    let seen = 0;
    for (; match.phase === 'chance'; seen++) {
      run(match, 1);
      if (match.phase === 'chance') expect(announcement(match)).toBe('Son söz senin!');
    }
    expect(match.phase).toBe('finale');
    expect(seen).toBeGreaterThanOrEqual(CHANCE.notice - 1);
    expect(seen).toBeLessThan(CHANCE.notice + 60);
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

  it('yeniden başlatınca iz kalmaz', () => {
    const match = win();
    call(match);
    run(match, 120);
    resetMatch(match);
    const fresh = createMatch(['kor', 'derya']);
    fresh.finishers = [true, false];
    expect(match).toEqual(fresh);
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
    expect(sooty({ config: KOR, frame: KOR.lift, cut: null })).toBe(0);
    expect(sooty({ config: KOR, frame: KOR.clap, cut: null })).toBe(1);
  });
});

interface Frame {
  frame: number;
  winner: { x: number; state: string };
  loser: { x: number; y: number; state: string };
  angle: number;
}

/** Bitirişi oynatır; kare kare yerleri, anları ve sesleri toplar. */
function play(match: Match): { frames: Frame[]; moments: string[]; heard: string[]; fell: number | null; seconds: number } {
  const frames: Frame[] = [];
  const moments: string[] = [];
  const heard: string[] = [];
  let fell: number | null = null;
  let seconds = 0;
  const { fight } = match;
  const { by } = fight.finale!;
  const record = () => {
    const [a, b] = [fight.fighters[by], fight.fighters[1 - by]];
    frames.push({ frame: fight.finale!.frame, winner: { x: a.x, state: a.state }, loser: { x: b.x, y: b.y, state: b.state }, angle: turning(fight)?.angle ?? 0 });
  };
  record();
  while (match.phase === 'finale') {
    seconds += 1 / 60 / pace(match);
    run(match, 1);
    for (const event of fight.events) {
      if (event.type === 'finale') moments.push(`${event.moment} ${fight.finale!.frame}`);
      if (event.type === 'fall') fell = fight.finale!.frame;
    }
    for (const { sound } of cuesFor(match)) heard.push(sound);
    record();
  }
  return { frames, moments, heard, fell, seconds };
}

describe.each(CHARACTER_IDS)('%s bitirişi', (id) => {
  const finale = FINALES[id];
  const pair: Pair = [id, RIVAL[id]];

  it.each<[string, Setup]>([
    ['ortada', {}],
    ['rakip duvara dayalıyken', { at: ARENA.halfWidth - 0.7, gap: 0.7 }],
    ['kazanan duvara dayalıyken', { at: -ARENA.halfWidth, gap: 0.7 }],
    ['ikinci oyuncu yaparken', { pair: [RIVAL[id], id], winner: 1, finishers: [true, true] }],
  ])('%s baştan sona oynar, kimse bir karede yer değiştirmez', (_, setup) => {
    const match = win({ pair, ...setup });
    call(match);
    const by = setup.winner ?? 0;
    const { frames, moments, fell, seconds } = play(match);
    const numbers = finale as unknown as Record<string, number>;
    expect(moments).toEqual(MOMENTS[finale.kind].map((name) => `${name} ${numbers[name]}`));
    expect(fell).toBe(landing(finale));
    expect(seconds).toBeGreaterThan(4);
    expect(seconds).toBeLessThan(5.6);
    for (let i = 1; i < frames.length; i++) {
      const [last, now] = [frames[i - 1], frames[i]];
      expect(Math.abs(now.loser.x - last.loser.x)).toBeLessThan(0.1);
      // En hızlısı, havadan serbest düşen Kor'un rakibidir.
      expect(Math.abs(now.loser.y - last.loser.y)).toBeLessThan((2 * KOR.height) / FIGHTER.fallFrames);
      // Yalnızca Şimşek ışık gibi hızlıdır.
      expect(Math.abs(now.winner.x - last.winner.x)).toBeLessThan(id === 'simsek' ? 0.85 : 0.06);
      expect(Math.abs(now.angle - last.angle)).toBeLessThan(0.7);
    }
    const end = frames.at(-1)!;
    expect(end.winner.state).toBe('win');
    expect(end.loser.state).toBe(id === 'toprak' ? 'buried' : 'knockdown');
    // İkisi birden ekrana sığar ve iç içe durmaz.
    expect(Math.abs(end.winner.x - end.loser.x)).toBeGreaterThan(0.7);
    expect(Math.abs(end.winner.x - end.loser.x)).toBeLessThan(2.2);
    expect(match).toMatchObject({ phase: 'roundEnd', result: { winner: by, reason: 'finale' } });
    expect(match.fight.fighters[by].health).toBe(FIGHTER.maxHealth);
    run(match, MATCH.finaleEndFrames);
    expect(match.phase).toBe('matchEnd');
    expect(matchWinner(match)).toBe(by);
    run(match, 300);
    expect(match.fight.fighters[1 - by].state).toBe(end.loser.state);
  });

  it('maç bitmediyse sonraki raunt tertemiz başlar', () => {
    for (const skipped of [false, true]) {
      const match = win({ pair: [id, RIVAL[id]], last: false });
      call(match);
      run(match, skipped ? FINALE_LOCK : FINALES[id].end);
      if (skipped) skipFinale(match);
      expect(match).toMatchObject({ phase: 'roundEnd', wins: [1, 0], result: { winner: 0, reason: 'finale' } });
      let dark = 0;
      for (let i = 0; i < MATCH.roundEndFrames && match.phase === 'roundEnd'; i++) {
        dark = curtain(match);
        run(match, 1);
      }
      const fresh = createMatch([id, RIVAL[id]]);
      expect(match).toMatchObject({ phase: 'intro', round: 2, wins: [1, 0], result: null, called: false, holding: false });
      expect(match.fight).toEqual(fresh.fight);
      // Dövüşçüler yerlerine dönerken ekran karanlıktır.
      expect(dark).toBeGreaterThan(0.9);
      expect(curtain(match)).toBe(1);
      expect([pace(match), dusk(match, 0), closeUp(match, 0)]).toEqual([1, 0, null]);
      run(match, MATCH.introFrames);
      expect(match.phase).toBe('fight');
    }
  });

  it('hemen geçilmez; sonra her anda geçilir, rakip olduğu yerde kalır', () => {
    for (let at = FINALE_LOCK; at < finale.end; at += 13) {
      const match = win({ pair });
      call(match);
      run(match, FINALE_LOCK - 1);
      skipFinale(match);
      expect(match.phase).toBe('finale');
      run(match, at - FINALE_LOCK + 1);
      expect(canSkipFinale(match)).toBe(true);
      const { fighters } = match.fight;
      const soot = sooty(match.fight.finale!);
      const before = fighters.map(({ x }) => x);
      skipFinale(match);
      expect(match.phase).toBe('roundEnd');
      expect(sooty(match.fight.finale!)).toBe(soot);
      expect(fighters.map(({ x }) => x)).toEqual(before);
      for (let i = 0; i < 60; i++) {
        run(match, 1);
        for (const event of match.fight.events) expect(event.type).not.toBe('finale');
        expect(Math.abs(fighters[1].x - before[1])).toBeLessThan(0.05);
      }
      const light = shine(finale, match.fight.finale!.frame);
      expect(light?.strength ?? 0).toBeLessThan(0.05);
      if (id === 'toprak') expect(fighters[1].state).toBe('buried');
      else expect(fighters[1]).toMatchObject({ state: 'knockdown', y: 0 });
      expect(fighters[0].state).toBe('win');
      run(match, MATCH.finaleEndFrames);
      expect(match.phase).toBe('matchEnd');
    }
  });

  it('kamera ve karanlık sıçramaz', () => {
    const match = win({ pair });
    run(match, IMPACT.koFreeze + CHANCE.notice);
    let last = { dusk: dusk(match, 0), weight: closeUp(match, 0)!.weight, kind: 'finale' };
    run(match, 1, ['special']);
    for (let i = 0; i < finale.end + 150; i++) {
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
});

describe('her bitirişin kendi hikâyesi', () => {
  const watch = (id: CharacterId) => {
    const match = win({ pair: [id, RIVAL[id]] });
    call(match);
    const start = { winner: match.fight.fighters[0].x, loser: match.fight.fighters[1].x };
    const { frames, heard } = play(match);
    return { start, heard, at: (frame: number) => frames[frame] };
  };

  it('Topaç: rakip tam turlar atar, yüzü yine Poyraz’a döner, sendeler ve düşer', () => {
    const poyraz = config('poyraz', 'whirl');
    const { at, start, heard } = watch('poyraz');
    expect(whirlAngle(poyraz, poyraz.gust)).toBe(0);
    expect(whirlAngle(poyraz, poyraz.still)).toBeCloseTo(poyraz.turns * 2 * Math.PI);
    expect(at(poyraz.full).loser).toMatchObject({ state: 'spin', x: start.loser });
    const places = [16, 32, 48].map((since) => at(poyraz.still + since).loser.x - start.loser);
    expect(places[0]).toBeLessThan(-0.2);
    expect(places[1]).toBeGreaterThan(0.1);
    expect(at(poyraz.drop - 1).loser.state).toBe('reel');
    expect(heard).toEqual(['gale', 'wind', 'wind', 'swing', 'fall']);
  });

  it('Gelgit: dalga rakibi uzağa götürür, Derya’nın önüne geri bırakır', () => {
    const derya = config('derya', 'ebb');
    const { at, start, heard } = watch('derya');
    expect(at(derya.far).loser.x - start.loser).toBeCloseTo(derya.reach);
    expect(at(derya.back).loser.x - start.winner).toBeCloseTo(derya.gap);
    expect(at(derya.end).winner.x).toBe(start.winner);
    expect(heard).toEqual(['tide', 'splash', 'tide', 'fall']);
  });

  it('Bahçıvan: rakip beline kadar gömülür ve öyle kalır', () => {
    const toprak = config('toprak', 'garden');
    const { at, start, heard } = watch('toprak');
    expect(at(toprak.sink).loser).toMatchObject({ state: 'buried', y: -0 });
    expect(at(toprak.deep).loser.y).toBeCloseTo(-toprak.depth);
    expect(at(toprak.end).loser).toEqual({ state: 'buried', x: start.loser, y: at(toprak.deep).loser.y });
    expect(toprak.bloom).toBeGreaterThan(toprak.deep);
    expect(heard).toEqual(['quake', 'bloom']);
  });

  it('Geç Gelen Gök Gürültüsü: Şimşek rakibi geçer, üçe kadar sayar, yıldırım ondan sonra düşer', () => {
    const simsek = config('simsek', 'thunder');
    const { at, start, heard } = watch('simsek');
    expect(at(simsek.past).winner.x - start.loser).toBeCloseTo(simsek.beyond);
    for (const frame of [simsek.past, simsek.one, simsek.two, simsek.three, simsek.strike - 1]) expect(at(frame).loser).toEqual({ state: 'dizzy', x: start.loser, y: 0 });
    expect(at(simsek.strike).loser.state).toBe('jolt');
    expect(simsek.two - simsek.one).toBe(simsek.three - simsek.two);
    expect(heard).toEqual(['bolt', 'click', 'click', 'click', 'thunder', 'zap', 'fall']);
    expect(sooty({ config: simsek, frame: simsek.strike, cut: null })).toBe(0);
    expect(sooty({ config: simsek, frame: simsek.end, cut: null })).toBeGreaterThan(0.5);
  });

  it('Buz Pisti: rakip kayıp düşer ve biraz daha gider, Ayaz arkasından süzülür', () => {
    const ayaz = config('ayaz', 'rink');
    const { at, start, heard } = watch('ayaz');
    expect(at(ayaz.slip).loser.state).toBe('slip');
    expect(at(ayaz.end).loser.x).toBeGreaterThan(at(ayaz.drop).loser.x + 0.2);
    expect(at(ayaz.glide).winner.x).toBe(start.winner);
    expect(at(ayaz.stop).winner.x).toBeGreaterThan(start.winner + 0.3);
    expect(at(ayaz.end).loser.x - at(ayaz.end).winner.x).toBeCloseTo(ayaz.gap);
    expect(at(ayaz.stop).angle).toBeCloseTo(2 * Math.PI);
    expect(heard).toEqual(['snap', 'frost', 'skid', 'skid', 'fall', 'swing']);
  });
});
