import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ATTACKS, CHARACTER_IDS, CHARACTERS, FIGHTER, FINALES, THROW, THROWS } from '../src/game/config';
import { MOMENTS } from '../src/game/finale';
import { createFighter } from '../src/game/fighter';
import { attackClipTime, BLEND_FRAMES, clipFor, ClipPlayer, hitClip, wrapClipTime, type ClipTable } from '../src/render/clips';
import { MATCH, type AttackId, type CharacterId } from '../src/game/config';
import { BREATH } from '../src/render/face';
import type { Button } from '../src/game/input';
import { fightAt, run } from './helpers';

const models = CHARACTER_IDS;
/** Kendi güçleri ve kombosunun son vuruşu yalnızca sahibinin dosyasındadır. */
const ownMoves = (model: CharacterId): AttackId[] => {
  const { powers, combo } = CHARACTERS[model];
  return [...Object.values(powers ?? {}), ...Object.values(combo ?? {}).map(({ attack }) => attack)];
};
const everyonesOwn = new Set<string>(CHARACTER_IDS.flatMap(ownMoves));
const namesOf = (model: CharacterId) => [...Object.keys(BLEND_FRAMES).filter((name) => !everyonesOwn.has(name)), ...ownMoves(model)].sort();
const file = (name: string) => readFileSync(new URL(`../public/models/${name}`, import.meta.url));
const table = (model: string) => JSON.parse(file(`${model}.json`).toString()) as ClipTable;

describe.each(models)('%s modeli', (model) => {
  it('bütün hareketleri içerir', () => {
    const glb = file(`${model}.glb`);
    const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString());
    const inside = json.animations.map((a: { name: string }) => a.name);
    expect(inside.sort()).toEqual(namesOf(model));
    expect(Object.keys(table(model)).sort()).toEqual(namesOf(model));
  });

  it('bitirişin anları ayarlardaki karelerle aynıdır', () => {
    const finale = FINALES[model];
    const frames = finale as unknown as Record<string, number>;
    expect(table(model).finale.moments).toEqual(Object.fromEntries(MOMENTS[finale.kind].map((name) => [name, frames[name]])));
    expect(table(model).finale.frames).toBeGreaterThanOrEqual(finale.cheer);
  });

  it('fırlatmanın kareleri ayarlardakiyle aynıdır; atan ile tutulan birlikte biter', () => {
    const clips = table(model);
    const { lift, turn } = THROWS[model];
    expect(clips.throw).toMatchObject({ frames: THROW.end, moments: { lift, land: THROW.land } });
    expect(clips.throw.mirror).toBe(turn);
    // Herkes herkese atılabilir: her dövüşçüde altı atışın da karşılığı vardır.
    for (const { kind } of Object.values(THROWS)) expect(clips[kind].frames, kind).toBe(THROW.land);
  });

  it('bitirişlerde kaybedenin hareketi, durumu bitmeden tükenmez', () => {
    const clips = table(model);
    const { poyraz, derya, toprak, simsek, ayaz } = FINALES;
    if (derya.kind !== 'ebb' || ayaz.kind !== 'rink' || poyraz.kind !== 'whirl' || simsek.kind !== 'thunder' || toprak.kind !== 'garden') throw new Error('tür');
    expect(clips.reel.frames).toBeGreaterThanOrEqual(poyraz.drop - poyraz.still);
    expect(clips.adrift.frames).toBeGreaterThanOrEqual(derya.drop - derya.hit);
    expect(clips.slip.frames).toBeGreaterThanOrEqual(ayaz.drop - ayaz.slip);
    // Dönen, çarpılan ve gömülen, gerektiği kadar yinelenen bir harekettedir.
    for (const name of ['spin', 'jolt', 'buried'] as const) expect(clips[name].loop).not.toBeUndefined();
  });

  it('telefon için küçük kalır', () => {
    expect(file(`${model}.glb`).length).toBeLessThan(2_500_000);
  });

  it.each(['punch', 'kick', 'lowKick'] as const)('%s tam ilk active karede uzanır, son karede biter', (id) => {
    const info = table(model)[id];
    const fight = fightAt(4);
    const player = new ClipPlayer(table(model));
    const { startup, active, recovery } = ATTACKS[id];
    const times: number[] = [];
    for (let i = 0; i < startup + active + recovery; i++) {
      run(fight, 1, i > 0 ? [] : id === 'lowKick' ? ['down', 'kick'] : [id]);
      player.step(fight.fighters[0]);
      expect(player.clip).toBe(id);
      times.push(player.time);
    }
    expect(times[startup]).toBe(info.strike![0]);
    expect(times[startup + active]).toBe(info.strike![1]);
    expect(info.frames - times.at(-1)!).toBeLessThan(2);
    run(fight, 1);
    player.step(fight.fighters[0]);
    expect(player.clip).toBe('idle');
  });

  it.each(['airKick', 'hook', 'finisher', 'grab', CHARACTERS[model].special, ...ownMoves(model)] as const)('%s vururken uzanmış olur', (id) => {
    const f = { ...createFighter(model, 0, 1), state: 'attack' as const, attack: id };
    const info = table(model)[clipFor(f)];
    const at = (stateFrame: number) => attackClipTime({ ...f, stateFrame }, info);
    const { startup, active, recovery } = ATTACKS[id];
    expect(at(0)).toBe(0);
    expect(at(startup)).toBe(info.strike![0]);
    expect(at(startup + active)).toBe(info.strike![1]);
    expect(at(startup + active + recovery)).toBe(info.frames);
  });

  it('düşme sesi ve tozu sırt yere değince çıkar', () => {
    const info = table(model).knockdown;
    const player = new ClipPlayer(table(model));
    const fight = fightAt(1);
    const victim = fight.fighters[1];
    victim.health = 1;
    let landed = -1;
    for (let i = 0; i < 80 && landed < 0; i++) {
      run(fight, 1, i === 0 ? ['punch'] : []);
      player.step(victim);
      if (fight.events.some((event) => event.type === 'fall')) landed = player.time;
    }
    expect(landed).toBe(info.impact);
    expect(FIGHTER.fallFrames).toBeLessThan(info.frames);
  });
});

describe('darbe hareketi', () => {
  /** Vuruşun rakibin gövdesinde değdiği yere göre seçilen hareket. */
  function reaction(attacker: Button[][], defender: Button[] = []) {
    const fight = fightAt(0.9);
    run(fight, 8, [], defender);
    for (const buttons of attacker) run(fight, 1, buttons, defender);
    for (let i = 0; i < 40; i++) {
      run(fight, 1, [], defender);
      const hit = fight.events.find((event) => event.type === 'hit');
      if (hit?.type === 'hit') return hitClip(hit.height);
    }
    return null;
  }

  it('yumruk başa, tekme karna, alçak tekme bacağa değer', () => {
    expect(reaction([['punch']])).toBe('hitHead');
    expect(reaction([['kick']])).toBe('hitBody');
    expect(reaction([['down', 'kick']])).toBe('hitLeg');
  });

  it('eğilenin karnına değil başına değer', () => {
    expect(reaction([['kick']], ['down'])).toBe('hitHead');
  });

  it('her saldırının yüksekliği gövdenin bir yerine düşer', () => {
    const at = (id: AttackId) => hitClip((Math.max(0, ATTACKS[id].box.bottom) + Math.min(1.8, ATTACKS[id].box.top)) / 2 / 1.8);
    expect([at('ember'), at('gale'), at('bolt')]).toEqual(['hitBody', 'hitBody', 'hitBody']);
    expect([at('tide'), at('quake')]).toEqual(['hitLeg', 'hitLeg']);
    expect(at('frost')).toBe('hitHead');
  });
});

describe('hareket seçimi', () => {
  it('kalkma hareketi, dövüşçü serbest kalırken biter', () => {
    const clips = table('kor');
    const player = new ClipPlayer(clips);
    const fight = fightAt(4);
    const f = fight.fighters[0];
    f.state = 'rise';
    f.stateFrame = 0;
    const times: number[] = [];
    while (f.state === 'rise') {
      player.step(f);
      expect(player.clip).toBe('rise');
      times.push(player.time);
      run(fight, 1);
    }
    expect(times[0]).toBe(0);
    expect(clips.rise.frames - times.at(-1)!).toBeLessThan(2);
  });

  it('yerde kalma süresi düşme hareketinden kısa değildir', () => {
    for (const model of models) expect(FIGHTER.downFrames).toBeGreaterThanOrEqual(table(model).knockdown.impact! + 10);
  });

  it('tanıtım duruşu, dövüşçünün sırası geçmeden biter', () => {
    for (const model of models) expect(table(model).entrance.frames).toBeLessThanOrEqual(MATCH.entranceFrames);
  });

  it('canı dörtte birin altına inen dövüşçü yalnızca beklerken yorgun durur', () => {
    const f = createFighter('kor', 0, 1);
    f.health = FIGHTER.maxHealth * FIGHTER.tiredShare;
    expect(clipFor(f)).toBe('idle');
    f.health--;
    expect(clipFor(f)).toBe('tired');
    f.state = 'block';
    expect(clipFor(f)).toBe('block');
  });

  it('yorgunken gövde ve ağız birlikte solur', () => {
    for (const model of models) expect(table(model).tired.frames).toBe(BREATH);
  });

  it('her dövüşçünün bekleyişi kendine aittir; yumruk ve tekme süresi hepsinde aynıdır', () => {
    const tables = models.map(table);
    expect(new Set(tables.map((clips) => clips.idle.frames)).size).toBe(models.length);
    for (const id of ['punch', 'kick'] as const) {
      for (const clips of tables) expect([clips[id].frames, clips[id].strike]).toEqual([tables[0][id].frames, tables[0][id].strike]);
    }
  });

  it('gösterilmesi istenen hareket dövüştekinin önüne geçer', () => {
    const player = new ClipPlayer(table('kor'));
    const f = createFighter('kor', 0, 1);
    expect(player.step(f, 'entrance')).toBe(true);
    expect(player.clip).toBe('entrance');
    expect(player.step(f)).toBe(true);
    expect(player.clip).toBe('idle');
  });

  it('sallanırken düşen, vurulmuş gibi sarsılmadan yumuşak geçer', () => {
    const player = new ClipPlayer(table('derya'));
    const f = createFighter('derya', 0, -1);
    Object.assign(f, { state: 'hit', stun: 10 });
    player.step(f);
    Object.assign(f, { state: 'knockdown', stun: 0 });
    player.step(f);
    const struck = player.blend;
    f.state = 'dizzy';
    player.step(f);
    f.state = 'knockdown';
    player.step(f);
    expect(struck).toBe(BLEND_FRAMES.knockdown);
    expect(player.blend).toBeGreaterThan(struck * 2);
  });

  it('yürürken ayaklar gidilen yolla aynı hızda ilerler', () => {
    const clips = table('kor');
    const player = new ClipPlayer(clips);
    const fight = fightAt(6);
    const start = fight.fighters[0].x;
    for (let i = 0; i < 20; i++) {
      run(fight, 1, ['right']);
      player.step(fight.fighters[0]);
    }
    const walked = fight.fighters[0].x - start;
    expect(player.clip).toBe('walk');
    expect((player.time / clips.walk.frames) * clips.walk.stride!).toBeCloseTo(walked);
  });

  it('art arda gelen iki darbe hareketi baştan başlatır', () => {
    const player = new ClipPlayer(table('kor'));
    const fight = fightAt(0.7);
    let restarts = 0;
    for (let i = 0; i < 60; i++) {
      run(fight, 1, i % 19 === 0 ? ['punch'] : []);
      if (player.step(fight.fighters[1]) && player.clip === 'hitHead') restarts++;
    }
    expect(restarts).toBeGreaterThanOrEqual(2);
  });

  it('uçan tekmede bacak yere inene kadar uzanmış kalır', () => {
    const clips = table('kor');
    const player = new ClipPlayer(clips);
    const fight = fightAt(6);
    const kicker = fight.fighters[0];
    run(fight, 1, ['up']);
    run(fight, 4);
    run(fight, 1, ['kick']);
    const times: number[] = [];
    while (kicker.y > 0) {
      player.step(kicker);
      times.push(player.time);
      run(fight, 1);
    }
    expect(player.clip).toBe('airKick');
    expect(times.at(-1)).toBe(clips.airKick.strike![1]);
    run(fight, 5);
    player.step(kicker);
    expect(player.time).toBeGreaterThan(clips.airKick.strike![1]);
  });

  it('döngü başa sarar, tek seferlik hareket sonda kalır', () => {
    expect(wrapClipTime(13, { frames: 10, loop: 4 })).toBe(7);
    expect(wrapClipTime(13, { frames: 10 })).toBe(10);
  });
});
