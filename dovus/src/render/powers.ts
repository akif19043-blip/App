import * as THREE from 'three';
import { ATTACKS } from '../game/config';
import type { Fight } from '../game/fight';
import { WIND, type Kit } from './acts/act';
import type { Limbs } from './effects';
import { createFunnel, type Funnel } from './funnel';
import { wind, type Shape } from './projectiles';

type Sight = readonly (Limbs | null)[];

/** Bir gücün görüntüsü. İki dövüşçüde aynı anda olabilir. */
interface Prop {
  readonly root: THREE.Object3D;
  /** Dövüşün her adımından sonra çağrılır. */
  step?(fight: Fight): void;
  /** Her çizimde çağrılır. `steps`: son çizimden beri geçen, donmamış adımlar. */
  draw(fight: Fight, limbs: Sight, steps: number, alpha: number, seconds: number): void;
}

const SIDES = [0, 1] as const;

/** Poyraz, Çeken Rüzgâr: hilaller rakipten ona doğru uçar. */
class Pull implements Prop {
  readonly root = new THREE.Group();
  private readonly shapes: Shape[] = SIDES.map(wind);

  constructor(private readonly kit: Kit) {
    this.root.add(...this.shapes.map(({ root }) => root));
  }

  draw({ fighters }: Fight, _: Sight, steps: number, alpha: number): void {
    fighters.forEach((f, i) => {
      const { root, animate } = this.shapes[i];
      const { startup, active, box } = ATTACKS.pull;
      const t = (f.stateFrame + alpha - startup + 4) / (active + 8);
      root.visible = f.attack === 'pull' && t > 0 && t < 1;
      if (!root.visible) return;
      animate(f.stateFrame + alpha);
      const away = box.to - (box.to - 0.7) * t * t;
      root.position.set(f.x + f.facing * away, 1, 0);
      root.scale.set(-f.facing * 1.2, root.scale.y * 1.2, 1);
      for (let n = 0; n < steps * 4; n++) {
        this.kit.particles.emit({
          x: f.x + f.facing * (0.8 + Math.random() * (box.to - 0.8)), y: box.bottom + Math.random() * (box.top - box.bottom), angle: f.facing === 1 ? Math.PI : 0, spread: 0.08,
          colors: WIND, count: 1, speed: 9, life: 0.28, size: 0.02, stretch: 0.07, alpha: 0.7,
        });
      }
    });
  }
}

/** Yerden kalkan hortumun saniyeleri: yükselir, döner, dağılır. */
const TWIST = { up: 0.09, hold: 0.42, out: 0.8 };

/** Poyraz, Hortum: yer önce tozur, sonra rakibi kaldıran hortum çıkar. */
class Twister implements Prop {
  readonly root = new THREE.Group();
  private readonly funnels = SIDES.map(() => ({ ...createFunnel(), age: Infinity }) satisfies Funnel & { age: number });

  constructor(private readonly kit: Kit) {
    this.root.add(...this.funnels.map(({ mesh }) => mesh));
  }

  step({ events }: Fight): void {
    for (const event of events) {
      if (event.type !== 'erupt' || event.attack !== 'twister') continue;
      const funnel = this.funnels[event.fighter];
      funnel.age = 0;
      funnel.mesh.position.x = event.x;
      this.kit.litter.slam(event.x);
    }
  }

  draw({ projectiles }: Fight, _: Sight, steps: number, _alpha: number, seconds: number): void {
    for (const { x, attack, frame } of projectiles) {
      if (attack !== 'twister' || frame > ATTACKS.twister.projectile!.delay!) continue;
      for (let n = 0; n < steps; n++) this.stir(x, frame);
    }
    for (const funnel of this.funnels) {
      const { mesh, uniforms, age } = funnel;
      const power = Math.min(1, (age + 0.02) / TWIST.up, (TWIST.out - age) / (TWIST.out - TWIST.hold));
      funnel.age += seconds;
      mesh.visible = power > 0;
      if (!mesh.visible) continue;
      uniforms.power.value = power;
      uniforms.time.value += seconds * 1.6;
      mesh.scale.set(1, Math.min(1, 0.3 + age / TWIST.up), 1);
      for (let n = 0; n < steps * 2; n++) this.stir(mesh.position.x, uniforms.time.value * 40, 1.9);
    }
  }

  /** Halka halka dönen toz. */
  private stir(x: number, time: number, tall = 0.12): void {
    const angle = time * 0.55 + Math.random() * 6.3;
    const [side, depth] = [Math.sin(angle), Math.cos(angle)];
    const away = 0.34 + 0.2 * Math.random();
    this.kit.particles.emit({
      x: x + side * away, y: 0.05 + Math.random() * tall, z: depth * away, angle: depth > 0 ? 0 : Math.PI, spread: 0.1, colors: WIND, count: 1, speed: 2.4, life: 0.24, size: 0.03, stretch: 0.03,
      alpha: 0.8, solid: 0.5,
    });
  }
}

/** Güçlerin duran, çeken ve saran görüntüleri. Kullanılmayanlar çizilmez. */
export class PowerView {
  readonly root = new THREE.Group();
  private readonly props: Prop[];

  constructor(kit: Kit) {
    this.props = [new Pull(kit), new Twister(kit)];
    this.root.add(...this.props.map(({ root }) => root));
  }

  step(fight: Fight): void {
    for (const prop of this.props) prop.step?.(fight);
  }

  draw(fight: Fight, limbs: Sight, steps: number, alpha: number, seconds: number): void {
    for (const prop of this.props) prop.draw(fight, limbs, steps, alpha, seconds);
  }
}
