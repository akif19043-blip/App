import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ATTACKS, CHARACTER_IDS, CHARACTERS, FIRST_PAIR, type Pair } from '../src/game/config';
import { createFight } from '../src/game/fight';
import { Glow, LIGHT, sources } from '../src/render/glow';
import { run } from './helpers';

/** Özeli hazır iki dövüşçü. */
function facing(pair: Pair, distance: number) {
  const fight = createFight(pair);
  fight.fighters.forEach((f, i) => Object.assign(f, { specialWait: 0, x: (i - 0.5) * distance }));
  return fight;
}
const limbs = [0, 1].map((x) => ({ fist: new THREE.Vector3(x, 1.4, 0), foot: new THREE.Vector3(x, 0.4, 0), knee: new THREE.Vector3(x, 0.9, 0), crown: new THREE.Vector3(), crownUp: new THREE.Vector3(0, 1, 0) }));

describe('özel hareketin ışığı', () => {
  it.each(CHARACTER_IDS)('%s kendi rengiyle yanar, bitince söner', (id) => {
    const { special } = CHARACTERS[id];
    const fight = facing([id, FIRST_PAIR.find((other) => other !== id)!], 2.4);
    const glow = new Glow();
    let peak = 0;
    let after = 0;
    for (let frame = 0; frame < 200; frame++) {
      run(fight, 1, frame === 0 ? ['special'] : []);
      glow.step(fight);
      glow.draw(fight, limbs, 1 / 60);
      const { light } = glow;
      expect(Number.isFinite(light.intensity)).toBe(true);
      if (light.intensity > peak) {
        peak = light.intensity;
        const lit = new THREE.Color(LIGHT[special]);
        expect(light.color.r).toBeCloseTo(lit.r);
        expect(light.color.b).toBeCloseTo(lit.b);
      }
      after = light.intensity;
    }
    expect(peak).toBeGreaterThan(3);
    expect(after).toBe(0);
    expect(glow.ground.color.value.r).toBe(0);
  });

  it('yumruk ve tekme ışık saçmaz', () => {
    const fight = createFight();
    run(fight, 3, ['punch'], ['kick']);
    expect(sources(fight, limbs)).toEqual([]);
  });

  it('Kor\'un bütün güçleri ateş renginde parlar; sütunun yeri önce sönük, fışkırınca güçlüdür', () => {
    const strongest = (fight: ReturnType<typeof facing>) => Math.max(0, ...sources(fight, limbs).filter(({ x }) => x > 0).map(({ strength }) => strength));
    for (const [way, id] of [['right', 'knee'], ['left', 'firewall'], ['down', 'pillar']] as const) {
      const fight = facing(['kor', 'ayaz'], 3);
      run(fight, 1, [way, 'special']);
      expect(fight.fighters[0].attack).toBe(id);
      run(fight, ATTACKS[id].startup + 2);
      expect(sources(fight, limbs).map(({ special }) => special)).toContain('ember');
    }
    const fight = facing(['kor', 'ayaz'], 3);
    run(fight, 1, ['down', 'special']);
    const { startup, projectile } = ATTACKS.pillar;
    run(fight, startup + 8, [], ['right']);
    const warming = strongest(fight);
    run(fight, projectile!.delay! - 4, [], ['right']);
    expect(warming).toBeGreaterThan(0);
    expect(strongest(fight)).toBeGreaterThan(warming * 2);
  });

  it('fırlatılan, ışığını yanında götürür', () => {
    const fight = facing(['ayaz', 'kor'], 6);
    run(fight, 1, ['special']);
    run(fight, ATTACKS.frost.startup + 4);
    const [first] = sources(fight, limbs);
    run(fight, 5);
    const [second] = sources(fight, limbs);
    expect(first.special).toBe('frost');
    expect(second.x).toBeGreaterThan(first.x);
  });

  it('yavaş telefonda bütünüyle kapanır', () => {
    const glow = new Glow();
    const fight = facing(['kor', 'ayaz'], 2.4);
    glow.enabled = false;
    run(fight, 12, ['special']);
    glow.draw(fight, limbs, 1 / 60);
    expect(glow.light.visible).toBe(false);
    expect(glow.light.intensity).toBe(0);
    expect(glow.ground.color.value.r).toBe(0);
  });
});
