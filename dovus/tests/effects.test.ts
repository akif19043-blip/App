import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { AiInput } from '../src/game/ai';
import { CHANCE, CHARACTER_IDS, FINALES, IMPACT, MATCH } from '../src/game/config';
import { createMatch, resetMatch, stepMatch } from '../src/game/match';
import { Effects } from '../src/render/effects';
import { FinaleView } from '../src/render/finales';
import { Glow } from '../src/render/glow';
import { Shake } from '../src/render/shake';
import { press } from './helpers';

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

/** Kolların, bacakların ve başın yerleri. */
const limbs = [0, 1].map((x) => ({
  fist: new THREE.Vector3(x, 1, 0), foot: new THREE.Vector3(x, 0, 0), knee: new THREE.Vector3(x, 0.5, 0), crown: new THREE.Vector3(x, 1.8, 0), crownUp: new THREE.Vector3(0, 1, 0),
}));

/** Sayıların hepsi bozulmamış mı? */
function check(object: THREE.Object3D): void {
  object.updateMatrixWorld(true);
  for (const value of object.matrixWorld.elements) if (!Number.isFinite(value)) throw new Error(`yer: ${object.type}`);
  if (object instanceof THREE.InstancedMesh) for (const value of object.instanceMatrix.array) if (!Number.isFinite(value)) throw new Error('taş');
  const points = object instanceof THREE.Mesh && (object.geometry as THREE.BufferGeometry).getAttribute('position');
  if (points && points.array.some((value) => !Number.isFinite(value))) throw new Error('biçim');
}

describe.each(CHARACTER_IDS)('%s bitirişinin görüntüsü', (id) => {
  function start() {
    const match = createMatch([id, id === 'kor' ? 'ayaz' : 'kor']);
    match.finishers = [true, false];
    match.wins[0] = MATCH.winsNeeded - 1;
    const step = (...buttons: Parameters<typeof press>) => stepMatch(match, [press(...buttons), press()]);
    for (let i = 0; i < MATCH.introFrames; i++) step();
    const [a, b] = match.fight.fighters;
    [a.x, b.x, b.health] = [-0.45, 0.45, 1];
    step('punch');
    for (let i = 0; i < IMPACT.koFreeze + CHANCE.notice + 30; i++) step();
    step('special');
    return { match, step };
  }

  it.each([1, 0])('yalnızca kendi görüntüsü çizilir, maç yenilenince kalkar (yer süsü %s)', (amount) => {
    const { match, step } = start();
    const effects = new Effects();
    effects.litter.amount = amount;
    const view = new FinaleView(effects);
    const glow = new Glow();
    const shown = () => view.root.children.filter(({ visible }) => visible).length;
    const draw = () => {
      view.step(match.fight);
      view.draw(match.fight, limbs, 1 / 60);
      effects.particles.draw(1 / 60);
      glow.step(match.fight);
      glow.draw(match.fight, limbs, 1 / 60);
    };
    draw();
    let light = 0;
    let bits = 0;
    const geometry = effects.particles.mesh.geometry as THREE.InstancedBufferGeometry;
    for (let i = 0; i < FINALES[id].end + 200; i++) {
      step();
      draw();
      expect(shown()).toBe(match.fight.finale!.frame >= 0 ? 1 : 0);
      view.root.traverse(check);
      light = Math.max(light, glow.light.intensity);
      bits = Math.max(bits, geometry.instanceCount);
    }
    expect(match.phase).toBe('matchEnd');
    expect(light).toBeGreaterThan(1);
    expect(glow.light.intensity).toBe(0);
    expect(bits).toBeGreaterThan(8);
    expect(bits).toBeLessThan(340);
    resetMatch(match);
    draw();
    expect(shown()).toBe(0);
  });
});

describe('parçacıklar', () => {
  it('zorlu bir maç boyunca sınırı aşmaz ve bozuk sayı üretmez', () => {
    const match = createMatch();
    const { fight } = match;
    const players = [new AiInput(fight, 0, 'hard'), new AiInput(fight, 1, 'hard')] as const;
    const effects = new Effects();
    const geometry = effects.particles.mesh.geometry as THREE.InstancedBufferGeometry;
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
