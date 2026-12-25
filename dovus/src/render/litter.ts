import * as THREE from 'three';
import type { ArenaId } from './arena';
import type { Burst, Particles } from './particles';
import { leaf } from './weather';

/** Yerde ne olduğu: ağır düşüşte havalanır. */
interface Ground {
  /** Yayılan toz veya kar bulutu. */
  dust: readonly number[];
  thick: number;
  /** Sıçrayan kum, kar tanesi veya çakıl. */
  grains: readonly number[];
  /** Havalanıp süzülen yaprak veya saman. */
  leaves?: { count: number; size: number; colors: readonly number[] };
  /** Yükselen kor. */
  embers?: readonly number[];
}

/** Renkler yerin fotoğrafından alındı. */
export const GROUNDS: Record<ArenaId, Ground> = {
  orman: {
    dust: [0x8a7462, 0x6f5a48], thick: 0.12, grains: [0x4a3324, 0x6b4a30],
    leaves: { count: 34, size: 0.11, colors: [0xb0481a, 0xd9a41e, 0x8a3a14, 0xc4681e, 0x6e2f12] },
  },
  sahil: { dust: [0xa88e86, 0x8a7478], thick: 0.3, grains: [0xc9a48c, 0xa88878, 0xe0bfa2] },
  gol: { dust: [0xe6eef8, 0xc6d4e6], thick: 0.34, grains: [0xffffff, 0xdbe8f6] },
  avlu: {
    dust: [0xb3a48e, 0x948672], thick: 0.42, grains: [0x6d6152, 0x4f463b],
    leaves: { count: 9, size: 0.06, colors: [0xb59a5e, 0x8f7a4a] },
  },
  gece: { dust: [0xb8632f, 0x8a4520], thick: 0.4, grains: [0xd9793a, 0x9c4c20] },
  yanardag: { dust: [0x3a2b27, 0x554640], thick: 0.42, grains: [0x2a1f1c, 0x6a5148], embers: [0xff5a1e, 0xff9a3a, 0xffd080] },
};

const MAX = 48;

interface Leaf {
  place: THREE.Vector3;
  speed: THREE.Vector3;
  turn: THREE.Euler;
  spin: number;
  phase: number;
  age: number;
  life: number;
}

/** Ağır düşüşte yerden kalkanlar: yere göre yaprak, kar, kum, toz veya kül. */
export class Litter {
  readonly mesh: THREE.InstancedMesh;
  /** 0 ile 1 arası; yavaş telefonda azalır. */
  amount = 1;
  private ground = GROUNDS.orman;
  private readonly leaves: Leaf[] = [];
  private readonly pose = new THREE.Object3D();
  /** Yaprakları çevresinde döndüren rüzgâr (Poyraz'ın bitirişi). */
  private readonly eddy = { x: 0, power: 0 };

  constructor(private readonly particles: Particles) {
    this.mesh = new THREE.InstancedMesh(leaf(1), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 }), MAX);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.count = 0;
    this.arena = 'orman';
  }

  set arena(id: ArenaId) {
    this.ground = GROUNDS[id];
    this.leaves.length = 0;
    const colors = this.ground.leaves?.colors ?? [0xffffff];
    const color = new THREE.Color();
    for (let i = 0; i < MAX; i++) this.mesh.setColorAt(i, color.set(colors[i % colors.length]));
    this.mesh.instanceColor!.needsUpdate = true;
  }

  /** Yere inen ayağın kaldırdığı azıcık toz. */
  puff(x: number): void {
    this.cloud(x, 6, 0.9, 0.3);
  }

  /** Yere serilen gövde. */
  slam(x: number): void {
    const { amount, ground } = this;
    this.cloud(x, 10 + 20 * amount, 2.5, 1);
    if (amount === 0) return;
    const { grains, leaves, embers } = ground;
    for (const angle of [1.05, Math.PI - 1.05]) {
      this.emit({ x, y: 0.1, angle, spread: 0.6, count: 20 * amount, colors: grains, speed: 4, life: 0.75, size: 0.018, stretch: 0.012, gravity: 10, solid: 1, scatter: 0.9 });
    }
    if (embers) this.emit({ x, y: 0.15, angle: Math.PI / 2, spread: 1.1, count: 34 * amount, colors: embers, speed: 2.2, life: 1.6, size: 0.016, gravity: -0.5, drag: 1.2, solid: 0.1, scatter: 1.3 });
    if (leaves) for (let i = 0; i < leaves.count * amount && this.leaves.length < MAX; i++) this.lift(x);
  }

  /** Yerdeki kum, kar veya külün renkleri. */
  get grains(): readonly number[] {
    return this.ground.embers ?? this.ground.grains;
  }

  /** Havadaki yapraklar `x` çevresinde döner. `power` 0 olunca süzülüp düşerler. */
  whirl(x: number, power: number): void {
    this.eddy.x = x;
    this.eddy.power = power;
  }

  draw(seconds: number): void {
    const { mesh, pose, leaves } = this;
    const size = this.ground.leaves?.size ?? 0;
    let kept = 0;
    for (const one of leaves) {
      one.age += seconds;
      if (one.age >= one.life) continue;
      const { place, speed, turn } = one;
      if (this.eddy.power > 0.05) this.carry(one, seconds);
      const slow = Math.exp(-2.4 * seconds);
      speed.set(speed.x * slow, speed.y * slow - 3.4 * seconds, speed.z * slow);
      const flying = place.y > 0.02 || speed.y > 0;
      if (flying) {
        place.addScaledVector(speed, seconds);
        // Süzülürken bir o yana bir bu yana kayar.
        place.x += Math.sin(one.age * 6 + one.phase) * 0.5 * seconds;
        turn.x += one.spin * seconds;
        turn.y += one.spin * 0.6 * seconds;
      } else {
        place.y = 0.015;
        turn.x = -Math.PI / 2;
      }
      pose.position.copy(place);
      pose.rotation.copy(turn);
      pose.scale.setScalar(size * (0.7 + 0.5 * Math.abs(Math.sin(one.phase))) * Math.min(1, (one.life - one.age) * 3));
      pose.updateMatrix();
      mesh.setMatrixAt(kept, pose.matrix);
      leaves[kept++] = one;
    }
    leaves.length = kept;
    mesh.count = kept;
    mesh.visible = kept > 0;
    if (kept) mesh.instanceMatrix.needsUpdate = true;
  }

  /** Yaprağı rüzgârın çevresinde bir halkaya oturtur. Kendi `phase` değeri boyunu ve genişliğini belirler. */
  private carry(one: Leaf, seconds: number): void {
    const { place, speed, phase } = one;
    const { x, power } = this.eddy;
    one.age = Math.min(one.age, 0.4);
    const [dx, dz] = [place.x - x, place.z];
    const away = Math.hypot(dx, dz) || 1;
    const inward = (0.8 + 0.4 * Math.abs(Math.sin(phase * 3)) - away) * 5;
    const fast = 7 * power;
    const follow = 1 - Math.exp(-8 * seconds);
    speed.x += ((dz / away) * fast + (dx / away) * inward - speed.x) * follow;
    speed.z += ((-dx / away) * fast + (dz / away) * inward - speed.z) * follow;
    speed.y += ((0.3 + 1.7 * Math.abs(Math.sin(phase)) - place.y) * 4 + 3.4 * seconds - speed.y) * follow;
  }

  private lift(x: number): void {
    const spread = () => (Math.random() - 0.5) * 2;
    const side = spread();
    this.leaves.push({
      place: new THREE.Vector3(x + side * 0.8, 0.05, spread() * 0.7),
      speed: new THREE.Vector3(side * 2.6 + spread() * 0.6, 2.2 + Math.random() * 3, spread() * 1.2),
      turn: new THREE.Euler(spread() * 3, spread() * 3, spread() * 3),
      spin: spread() * 11,
      phase: Math.random() * Math.PI * 2,
      age: 0,
      life: 1.8 + Math.random() * 1.2,
    });
  }

  /** İki yana yayılan alçak bulut. */
  private cloud(x: number, count: number, speed: number, scatter: number): void {
    const { dust, thick } = this.ground;
    for (const angle of [0.25, Math.PI - 0.25]) {
      this.emit({ x, y: 0.08, angle, spread: 0.35, count: count / 2, colors: dust, speed, life: 0.9, size: 0.27, drag: 2.6, alpha: thick, solid: 1, scatter });
    }
  }

  private emit(burst: Burst): void {
    this.particles.emit({ ...burst, count: Math.round(burst.count) });
  }
}
