import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { AiInput } from '../src/game/ai';
import { createMatch, stepMatch } from '../src/game/match';
import { Effects } from '../src/render/effects';
import { Shake } from '../src/render/shake';

const size = (shake: Shake) => {
  const { x, y } = shake.next(1 / 60);
  return Math.hypot(x, y);
};

describe('ekran titremesi', () => {
  it('kısa sürer ve sınırlı kalır', () => {
    const shake = new Shake(true);
    shake.add(1);
    let widest = 0;
    for (let i = 0; i < 24; i++) {
      const { x, y } = shake.next(1 / 60);
      widest = Math.max(widest, Math.abs(x), Math.abs(y));
    }
    expect(widest).toBeGreaterThan(0.05);
    expect(widest).toBeLessThan(0.2);
    expect(size(shake)).toBe(0);
  });

  it('hareketi azaltmak isteyen kişide hiç olmaz', () => {
    const shake = new Shake(false);
    shake.add(1);
    expect(size(shake)).toBe(0);
  });
});

describe('parçacıklar', () => {
  it('zorlu bir maç boyunca sınırı aşmaz ve bozuk sayı üretmez', () => {
    const match = createMatch();
    const { fight } = match;
    const players = [new AiInput(fight, 0, 'hard'), new AiInput(fight, 1, 'hard')] as const;
    const effects = new Effects();
    const geometry = effects.particles.mesh.geometry as THREE.InstancedBufferGeometry;
    const limbs = [0, 1].map((x) => ({ fist: new THREE.Vector3(x, 1, 0), foot: new THREE.Vector3(x, 0, 0) }));
    let most = 0;
    for (let i = 0; i < 60 * 90 && match.phase !== 'matchEnd'; i++) {
      stepMatch(match, [players[0].read(), players[1].read()]);
      effects.step(fight);
      effects.draw(fight, limbs, 0.5, 1 / 60);
      const count = geometry.instanceCount;
      most = Math.max(most, count);
      for (const name of ['center', 'axis', 'tint']) {
        const { array, itemSize } = geometry.getAttribute(name);
        for (let k = 0; k < count * itemSize; k++) if (!Number.isFinite(array[k])) throw new Error(`${name} ${i}`);
      }
    }
    expect(most).toBeGreaterThan(30);
    expect(most).toBeLessThanOrEqual(360);
    for (let i = 0; i < 120; i++) effects.draw(fight, limbs, 0, 1 / 60);
    expect(geometry.instanceCount).toBe(0);
  });
});
