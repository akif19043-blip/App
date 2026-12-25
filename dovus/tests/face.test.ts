import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CHARACTER_IDS, FIGHTER } from '../src/game/config';
import type { ClipTable } from '../src/render/clips';
import { EXPRESSIONS, Face, lookFor } from '../src/render/face';
import { fightAt, run } from './helpers';

describe('yüz', () => {
  it('vurulunca acı, saldırırken sertlik, kazanınca gülümseme gösterir', () => {
    const fight = fightAt(1);
    run(fight, 1, ['punch']);
    expect(lookFor(fight.fighters[0], 'punch').fierce).toBe(1);
    expect(lookFor(fight.fighters[1], 'hitHead').pain).toBe(1);
    expect(lookFor(fight.fighters[0], 'win').smile).toBe(1);
    expect(lookFor(fight.fighters[0], 'idle')).toEqual({});
  });

  it('can dörtte birin altına inince nefes nefese kalır', () => {
    const [f] = fightAt(1).fighters;
    f.health = FIGHTER.maxHealth * FIGHTER.tiredShare;
    expect(lookFor(f, 'idle')).toEqual({});
    f.health--;
    expect(lookFor(f, 'idle').gasp).toBeGreaterThan(0.2);
  });

  it('raundu kaybeden yere düşünce gözlerini kapatır, yalnızca düşen kapatmaz', () => {
    const [f] = fightAt(1).fighters;
    f.stateFrame = FIGHTER.fallFrames;
    expect(lookFor(f, 'knockdown').blink).toBeUndefined();
    f.health = 0;
    expect(lookFor(f, 'knockdown')).toEqual({ blink: 1 });
  });

  it('ifade hemen belirir, yavaş geçer', () => {
    const face = new Face(() => 1);
    for (let i = 0; i < 6; i++) face.step({ pain: 1 });
    expect(face.weights.pain).toBeGreaterThan(0.9);
    for (let i = 0; i < 6; i++) face.step({});
    expect(face.weights.pain).toBeGreaterThan(0.4);
    for (let i = 0; i < 60; i++) face.step({});
    expect(face.weights.pain).toBeLessThan(0.01);
  });

  it('arada göz kırpar; gözler uzun süre kapalı kalmaz', () => {
    const face = new Face(() => 0.5);
    let blinks = 0;
    let shut = 0;
    for (let i = 0; i < 60 * 20; i++) {
      const before = face.weights.blink;
      face.step({});
      if (face.weights.blink > 0.95) shut++;
      if (face.weights.blink > 0.95 && before <= 0.95) blinks++;
    }
    expect(blinks).toBeGreaterThan(4);
    expect(blinks).toBeLessThan(14);
    expect(shut / blinks).toBeLessThan(5);
  });

  it('kapak ve kısılan göz birlikte tam kapanmayı aşmaz', () => {
    const face = new Face(() => 0);
    for (let i = 0; i < 400; i++) {
      face.step({ pain: 1 });
      expect(face.weights.blink + 0.62 * face.weights.pain).toBeLessThanOrEqual(1.001);
    }
  });
});

describe.each(CHARACTER_IDS)('%s modeli', (id) => {
  it('bütün yüz ifadelerini, açık elleri ve bitirişinde kaldırdığı parmakları taşır', () => {
    const glb = readFileSync(new URL(`../public/models/${id}.glb`, import.meta.url));
    const { meshes } = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString());
    const names = new Map<string, string[]>(meshes.map((mesh: { name: string; extras?: { targetNames: string[] } }) => [mesh.name, mesh.extras?.targetNames ?? []]));
    const { finale } = JSON.parse(readFileSync(new URL(`../public/models/${id}.json`, import.meta.url)).toString()) as ClipTable;
    const raised = Math.max(0, ...(finale.fingers ?? []));
    expect(raised).toBe({ poyraz: 1, simsek: 3 }[id as string] ?? 0);
    const fingers = Array.from({ length: raised }, (_, i) => `finger_${i + 1}`);
    expect([...names.get('Body')!].sort()).toEqual([...EXPRESSIONS, 'open_left', 'open_right', ...fingers].sort());
    // Kaş ve kirpik saç parçasındadır; yüzle birlikte oynar.
    expect([...names.get('Hair')!].sort()).toEqual([...EXPRESSIONS].sort());
  });
});
