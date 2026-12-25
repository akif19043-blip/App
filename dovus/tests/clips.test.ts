import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ATTACKS, CHARACTER_IDS, CHARACTERS, FIGHTER } from '../src/game/config';
import { createFighter } from '../src/game/fighter';
import { attackClipTime, BLEND_FRAMES, clipFor, ClipPlayer, wrapClipTime, type ClipName, type ClipTable } from '../src/render/clips';
import { fightAt, run } from './helpers';

const models = CHARACTER_IDS;
const names = Object.keys(BLEND_FRAMES) as ClipName[];
const file = (name: string) => readFileSync(new URL(`../public/models/${name}`, import.meta.url));
const table = (model: string) => JSON.parse(file(`${model}.json`).toString()) as ClipTable;

describe.each(models)('%s modeli', (model) => {
  it('bütün hareketleri içerir', () => {
    const glb = file(`${model}.glb`);
    const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString());
    const inside = json.animations.map((a: { name: string }) => a.name);
    expect(inside.sort()).toEqual([...names].sort());
    expect(Object.keys(table(model)).sort()).toEqual([...names].sort());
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

  it.each(['airKick', 'hook', 'finisher', CHARACTERS[model].special] as const)('%s vururken uzanmış olur', (id) => {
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

describe('hareket seçimi', () => {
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
      if (player.step(fight.fighters[1]) && player.clip === 'hit') restarts++;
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
