import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Sway } from '../src/render/sway';

/** Kalçadan sarkan iki parçalı kuşak (ya da önlük) ve sağ uyluk. */
function model(kind = 'Tail1') {
  const bone = (name: string, x: number, y: number, z: number, turn = 0) => {
    const made = new THREE.Bone();
    made.name = name;
    made.position.set(x, y, z);
    made.rotation.x = turn;
    return made;
  };
  const root = new THREE.Group();
  const hips = bone('mixamorigHips', 0, 1, 0);
  const leg = bone('mixamorigRightUpLeg', 0, 0, 0);
  const knee = bone('mixamorigRightLeg', 0, -0.5, 0);
  // Kemiğin kendi yukarısı aşağı bakar; kuşak uyluğun 15 cm önünden sarkar.
  const upper = bone(`mixamorigSway${kind}Up`, 0, 0, 0.15, Math.PI);
  const lower = bone(`mixamorigSway${kind}Low`, 0, 0.15, 0);
  hips.add(leg, upper);
  leg.add(knee);
  upper.add(lower);
  root.add(hips);
  root.updateMatrixWorld(true);
  const mesh = new THREE.SkinnedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
  mesh.bind(new THREE.Skeleton([hips, leg, knee, upper, lower]));
  root.add(mesh);
  const sway = new Sway(root);
  const tip = () => lower.localToWorld(new THREE.Vector3(0, 0.15, 0));
  const step = (frames: number, seconds = 1 / 60, move?: (frame: number) => void) => {
    for (let i = 0; i < frames; i++) {
      move?.(i);
      root.updateMatrixWorld(true);
      sway.draw(seconds);
    }
    root.updateMatrixWorld(true);
  };
  return { root, sway, tip, step, leg };
}

describe('sallanma', () => {
  it('duran dövüşçünün kuşağı düz sarkar', () => {
    const { step, tip } = model();
    step(120);
    expect(tip().x).toBeCloseTo(0, 3);
    expect(tip().y).toBeCloseTo(0.7, 2);
    expect(tip().z).toBeCloseTo(0.15, 2);
  });

  it('yürürken geriden gelir, durunca öne savrulup durulur', () => {
    const { root, step, tip } = model();
    step(30);
    step(30, 1 / 60, () => (root.position.x += 0.05));
    expect(tip().x - root.position.x).toBeLessThan(-0.03);
    let ahead = 0;
    step(40, 1 / 60, () => (ahead = Math.max(ahead, tip().x - root.position.x)));
    expect(ahead).toBeGreaterThan(0.005);
    step(240);
    expect(tip().x - root.position.x).toBeCloseTo(0, 2);
  });

  it('uyluğun içine girmez: öne giderken bacağın önünde kalır', () => {
    const { root, step, tip } = model();
    step(30);
    step(40, 1 / 60, () => {
      root.position.z += 0.06;
      expect(tip().z - root.position.z + 0.06).toBeGreaterThan(0.1);
    });
  });

  it('diz kalkınca önlük bacağın üstüne serilir, içinden geçmez', () => {
    const { step, tip, leg } = model('Panel1');
    step(60);
    const hanging = tip().y;
    step(60, 1 / 60, (frame) => (leg.rotation.x = -Math.min(1.2, frame * 0.06)));
    const thigh = new THREE.Vector3(0, -0.3, 0).applyQuaternion(leg.quaternion);
    expect(tip().y).toBeGreaterThan(hanging + 0.05);
    expect(tip().z).toBeGreaterThan(thigh.z * 0.6);
  });

  it('kumaş uzamaz ve yer değiştiren dövüşçünün peşinden sürüklenmez', () => {
    const { root, step, tip } = model();
    step(30);
    root.position.x = 4;
    step(1);
    expect(tip().x).toBeCloseTo(4, 1);
    expect(tip().distanceTo(root.localToWorld(new THREE.Vector3(0, 1, 0.15)))).toBeLessThan(0.301);
  });

  it('aynalanan dövüşçüde de aynı sallanır', () => {
    const [plain, mirrored] = [model(), model()];
    mirrored.root.scale.x = -1;
    for (const { root, step } of [plain, mirrored]) {
      const way = root.scale.x;
      step(30);
      step(20, 1 / 60, () => (root.position.x += 0.05 * way));
    }
    expect(mirrored.tip().x).toBeCloseTo(-plain.tip().x, 4);
    expect(mirrored.tip().y).toBeCloseTo(plain.tip().y, 4);
  });

  it('30 FPS ile 60 FPS aynı yerde buluşur; duraklatınca kımıldamaz', () => {
    const [fast, slow] = [model(), model()];
    fast.step(60, 1 / 60, () => (fast.root.position.x += 0.03));
    slow.step(30, 1 / 30, () => (slow.root.position.x += 0.06));
    expect(slow.tip().distanceTo(fast.tip())).toBeLessThan(0.03);
    const before = fast.tip();
    fast.step(20, 0);
    expect(fast.tip().distanceTo(before)).toBeLessThan(1e-4);
  });

  it('kapatılınca duruşuna döner', () => {
    const { root, sway, step, tip } = model();
    step(20, 1 / 60, () => (root.position.x += 0.05));
    sway.reset();
    root.updateMatrixWorld(true);
    expect(tip().x).toBeCloseTo(root.position.x, 5);
  });
});
