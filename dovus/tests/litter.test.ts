import { describe, expect, it } from 'vitest';
import { ARENA_IDS } from '../src/render/arena';
import { GROUNDS, Litter } from '../src/render/litter';
import { Particles, type Burst } from '../src/render/particles';

/** Bir düşüşte kaç parçacık ve yaprak kalktığı. */
function slam(arena: (typeof ARENA_IDS)[number], amount: number): { bits: number; leaves: number } {
  const particles = new Particles();
  let bits = 0;
  const emit = particles.emit.bind(particles);
  particles.emit = (burst: Burst) => {
    bits += burst.count;
    emit(burst);
  };
  const litter = new Litter(particles);
  litter.arena = arena;
  litter.amount = amount;
  litter.slam(0);
  litter.draw(1 / 60);
  return { bits, leaves: litter.mesh.count };
}

describe('ağır düşüşte yerden kalkanlar', () => {
  it.each(ARENA_IDS)('%s: yavaş telefonda kademe kademe azalır', (arena) => {
    const [full, some, none] = [1, 0.4, 0].map((amount) => slam(arena, amount));
    expect(full.bits).toBeGreaterThan(some.bits);
    expect(some.bits).toBeGreaterThan(none.bits);
    expect(none.bits).toBeGreaterThan(0); // Biraz toz hep kalkar.
    expect(none.leaves).toBe(0);
    if (GROUNDS[arena].leaves) expect(full.leaves).toBeGreaterThan(some.leaves);
    else expect(full.leaves).toBe(0);
  });

  it('ormanda yaprak kalkar, sonra yere iner ve kaybolur', () => {
    const litter = new Litter(new Particles());
    litter.arena = 'orman';
    litter.slam(1);
    let highest = 0;
    for (let frame = 0; frame < 240; frame++) {
      litter.draw(1 / 60);
      for (let i = 0; i < litter.mesh.count; i++) {
        const y = litter.mesh.instanceMatrix.array[i * 16 + 13];
        expect(y).toBeGreaterThanOrEqual(-0.05);
        highest = Math.max(highest, y);
      }
    }
    expect(highest).toBeGreaterThan(0.5);
    expect(highest).toBeLessThan(2.5);
    expect(litter.mesh.count).toBe(0);
    expect(litter.mesh.visible).toBe(false);
  });

  it('hortum yaprakları çevresinde döndürür; dinince yere inerler', () => {
    const litter = new Litter(new Particles());
    litter.arena = 'orman';
    litter.slam(1);
    const places = () => Array.from({ length: litter.mesh.count }, (_, i) => [...litter.mesh.instanceMatrix.array.slice(i * 16 + 12, i * 16 + 15)]);
    for (let frame = 0; frame < 120; frame++) {
      litter.whirl(1, 1);
      litter.draw(1 / 60);
    }
    const before = places();
    litter.draw(1 / 60);
    const after = places();
    expect(before.length).toBeGreaterThan(5);
    before.forEach(([x, , z], i) => {
      expect(Math.hypot(x - 1, z)).toBeGreaterThan(0.4);
      expect(Math.hypot(x - 1, z)).toBeLessThan(2);
      // Hepsi aynı yöne döner.
      const [now, , depth] = after[i];
      expect(z * (now - 1) - (x - 1) * depth).toBeGreaterThan(0);
    });
    for (let frame = 0; frame < 300; frame++) {
      litter.whirl(1, 0);
      litter.draw(1 / 60);
    }
    expect(litter.mesh.count).toBe(0);
  });

  it('art arda düşüşlerde sınırı aşmaz, yer değişince eskisi kalmaz', () => {
    const litter = new Litter(new Particles());
    litter.arena = 'orman';
    for (let i = 0; i < 10; i++) litter.slam(0);
    litter.draw(1 / 60);
    expect(litter.mesh.count).toBeLessThanOrEqual(litter.mesh.instanceMatrix.count);
    litter.arena = 'gol';
    litter.draw(1 / 60);
    expect(litter.mesh.count).toBe(0);
  });
});
