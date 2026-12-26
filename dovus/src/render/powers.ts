import * as THREE from 'three';
import { ATTACKS } from '../game/config';
import type { Fight, Projectile } from '../game/fight';
import type { Fighter } from '../game/fighter';
import { approach, between, BOLT, flash, ICE, ROCK, STONE, WATER, WIND, type Kit } from './acts/act';
import type { Limbs } from './effects';
import { createFunnel, type Funnel } from './funnel';
import { createDrift, createGlass, Spikes } from './ices';
import { wind, type Shape } from './projectiles';
import { createRampart, WALL } from './rampart';
import { Ribbon } from './ribbon';
import { createSwirl } from './swirl';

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

/** Derya, Su Kamçısı: elinden çıkan su bir anda uzar, ucu şaklar ve geri çekilir. */
class Whip implements Prop {
  readonly root = new THREE.Group();
  private readonly ropes = SIDES.map(() => new Ribbon(0x1462c0, 0x86d2ff));

  constructor(private readonly kit: Kit) {
    this.root.add(...this.ropes.map(({ mesh }) => mesh));
  }

  draw({ fighters }: Fight, limbs: Sight, steps: number, alpha: number): void {
    fighters.forEach((f, i) => {
      const { mesh } = this.ropes[i];
      const { startup, active, box } = ATTACKS.whip;
      const hand = limbs[i]?.fist;
      const at = f.stateFrame + alpha;
      const end = startup + active;
      mesh.visible = f.attack === 'whip' && hand !== undefined && at > 4 && at < end + 9;
      if (!mesh.visible || !hand) return;
      // Hazırlanırken başının arkasında sarkar, sonra tam menziline uzar.
      const out = between(startup - 3, startup + 1, at) * (1 - between(end, end + 9, at));
      const coil = 0.75 * between(4, 9, at) * (1 - out);
      const reach = Math.abs(f.x + f.facing * box.to - hand.x);
      const high = (box.bottom + box.top) / 2;
      const path = (t: number) => {
        const wave = Math.sin(t * 8 - at * 0.8) * (0.05 + 0.13 * (1 - out)) * Math.min(1, t * 3);
        return {
          x: hand.x + f.facing * (reach * out * t - coil * t * (1.2 - t)),
          y: hand.y + (high - hand.y) * out * t - coil * 1.1 * t * t + wave + 0.16 * Math.sin(Math.PI * t) * out,
        };
      };
      this.ropes[i].trace(path, 0.075, Math.max(out, coil));
      for (let n = 0; n < steps * 3; n++) {
        const { x, y } = path(0.3 + 0.7 * Math.random());
        this.kit.particles.emit({ x, y, angle: f.facing === 1 ? 0.5 : Math.PI - 0.5, spread: 0.8, colors: WATER, count: 1, speed: 1.6, life: 0.4, size: 0.024, gravity: 8, alpha: 0.9, solid: 0.7 });
      }
    });
  }
}

/** Aynanın ve girdabın yarıçapı (metre). */
const DISC = 0.72;
const POOL = 0.95;

/** Derya, Su Aynası: önünde dönen su dairesi. */
class Backwash implements Prop {
  readonly root = new THREE.Group();
  private readonly discs = SIDES.map(() => createSwirl());

  constructor(private readonly kit: Kit) {
    this.root.add(...this.discs.map(({ mesh }) => mesh));
  }

  draw({ fighters }: Fight, _: Sight, steps: number, alpha: number, seconds: number): void {
    fighters.forEach((f, i) => {
      const { mesh, uniforms } = this.discs[i];
      const { startup, active } = ATTACKS.backwash;
      const at = f.stateFrame + alpha;
      const goal = f.attack === 'backwash' ? between(0, startup + 1, at) * (1 - between(startup + active - 2, startup + active + 5, at)) : 0;
      uniforms.power.value = approach(uniforms.power.value, goal, seconds, 30);
      mesh.visible = uniforms.power.value > 0.02;
      if (!mesh.visible) return;
      uniforms.time.value += seconds;
      if (goal > 0) mesh.position.set(f.x + f.facing * 0.72, 1.12, 0.1);
      // Kameraya yarı dönük durur; tam karşıdan bakınca çizgi gibi kalırdı.
      mesh.rotation.y = f.facing * 0.95;
      mesh.scale.setScalar(DISC * (0.7 + 0.3 * uniforms.power.value));
      for (let n = 0; n < steps && goal > 0.5; n++) {
        const angle = Math.random() * 2 * Math.PI;
        this.kit.particles.emit({
          x: mesh.position.x + Math.cos(angle) * DISC * 0.5, y: mesh.position.y + Math.sin(angle) * DISC * 0.9, angle: angle + Math.PI / 2, spread: 0.3, colors: WATER, count: 1, speed: 2.2, life: 0.35,
          size: 0.024, gravity: 4, alpha: 0.9, solid: 0.7,
        });
      }
    });
  }
}

/** Derya, Girdap: rakibin ayağının dibinde açılır, yakaladıysa bırakana kadar döner. */
class Whirlpool implements Prop {
  readonly root = new THREE.Group();
  private readonly pools = SIDES.map(() => createSwirl());

  constructor(private readonly kit: Kit) {
    for (const { mesh } of this.pools) {
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = 0.02;
      this.root.add(mesh);
    }
  }

  draw({ projectiles, fighters }: Fight, _: Sight, steps: number, _alpha: number, seconds: number): void {
    this.pools.forEach(({ mesh, uniforms }, i) => {
      const pool = projectiles.find(({ attack, owner }) => attack === 'whirlpool' && owner === i);
      const caught = fighters[1 - i];
      const { delay = 0 } = ATTACKS.whirlpool.projectile!;
      const goal = pool ? (pool.frame < delay ? 0.45 : 1) : caught.rooted > 0 ? Math.min(1, caught.rooted / 14) : 0;
      if (pool || caught.rooted > 0) mesh.position.x = pool ? pool.x : caught.x;
      uniforms.power.value = approach(uniforms.power.value, goal, seconds, 14);
      const { value: power } = uniforms.power;
      mesh.visible = power > 0.02;
      if (!mesh.visible) return;
      uniforms.time.value += seconds;
      mesh.scale.set(POOL * (0.45 + 0.55 * power), POOL * 0.62 * (0.45 + 0.55 * power), 1);
      for (let n = 0; n < steps && Math.random() < power; n++) {
        const angle = Math.random() * 2 * Math.PI;
        this.kit.particles.emit({
          x: mesh.position.x + Math.cos(angle) * 0.5 * power, y: 0.06, z: Math.sin(angle) * 0.3, angle: Math.PI / 2, spread: 0.7, colors: WATER, count: 2, speed: 2 * power, life: 0.4, size: 0.024,
          gravity: 8, alpha: 0.9, solid: 0.75,
        });
      }
    });
  }
}

/** Toprak, Taş Duvar: yerden fırlar, süresi dolunca toprağa çöker, kırılınca dağılır. */
class Rampart implements Prop {
  readonly root = new THREE.Group();
  private readonly walls = SIDES.map(createRampart);

  constructor(private readonly kit: Kit) {
    this.root.add(...this.walls);
  }

  step({ events, projectiles }: Fight): void {
    const { rocks } = this.kit;
    for (const event of events) {
      if (event.type !== 'crumbled') continue;
      rocks.throw({ x: event.x, y: 0.75, count: 9, up: 2.4, size: 0.15, life: 1.1 });
      rocks.throw({ x: event.x, y: 0.35, count: 9, up: 1.6, size: 0.1, life: 0.9 });
      this.dust(event.x, 20);
    }
    for (const { attack, frame, x } of projectiles) {
      if (attack !== 'rampart' || frame !== 1) continue;
      rocks.throw({ x, y: 0.05, count: 8, up: 3.8, size: 0.08, life: 0.9 });
      this.dust(x, 22);
    }
  }

  draw({ projectiles }: Fight, _: Sight, _steps: number, alpha: number): void {
    const { frames } = ATTACKS.rampart.projectile!;
    this.walls.forEach((mesh, i) => {
      const wall = projectiles.find(({ attack, owner }) => attack === 'rampart' && owner === i);
      mesh.visible = wall !== undefined;
      if (!wall) return;
      const at = wall.frame + alpha;
      const up = between(-1, 6, at) * (1 - between(frames - 14, frames, at));
      const shake = at < 9 || at > frames - 16 ? Math.sin(at * 2.6) * 0.012 : 0;
      mesh.position.set(wall.x + shake, -WALL.height * 1.1 * (1 - up), 0);
    });
  }

  private dust(x: number, count: number): void {
    for (const angle of [0.3, Math.PI - 0.3]) {
      this.kit.particles.emit({ x, y: 0.1, angle, count: count / 2, colors: ROCK, speed: 1.9, spread: 0.6, life: 0.7, size: 0.2, drag: 3, alpha: 0.2, solid: 1, scatter: 0.35 });
    }
  }
}

/** Toprak'ın koşarken kaldırdığı toz ve taş kesilirken dökülen kırıntılar. */
class Earth implements Prop {
  readonly root = new THREE.Group();

  constructor(private readonly kit: Kit) {}

  step({ events, fighters }: Fight): void {
    for (const event of events) {
      if (event.type !== 'absorbed') continue;
      const { x } = fighters[event.fighter];
      this.kit.rocks.throw({ x, y: 1.2, count: 8, up: 2.2, size: 0.075, life: 0.9 });
      this.kit.rocks.throw({ x, y: 0.7, count: 8, up: 1.6, size: 0.06, life: 0.8 });
      this.kit.particles.emit({ x: event.x, y: event.y, colors: ROCK, count: 16, speed: 1.8, life: 0.5, size: 0.14, drag: 3, alpha: 0.3, solid: 1, scatter: 0.4 });
    }
  }

  draw({ fighters }: Fight, limbs: Sight, steps: number): void {
    if (steps === 0) return;
    fighters.forEach((f, i) => {
      const limb = limbs[i];
      const { startup, active } = ATTACKS.charge;
      if (f.attack === 'charge' && f.stateFrame > startup / 2 && f.stateFrame < startup + active) {
        this.kit.particles.emit({
          x: f.x - f.facing * 0.35, y: 0.08, angle: f.facing === 1 ? 2.7 : 0.4, colors: ROCK, count: 2, speed: 1.4, spread: 0.6, life: 0.6, size: 0.17, drag: 2.5, alpha: 0.22, solid: 1, scatter: 0.3,
        });
        if (f.stateFrame % 5 === 0) this.kit.rocks.throw({ x: f.x - f.facing * 0.2, y: 0.05, count: 2, up: 2.4, forward: -f.facing, size: 0.045, life: 0.6 });
      }
      if (f.attack === 'stoneskin' && limb && f.stateFrame > 6 && f.stateFrame < 22) {
        this.kit.particles.emit({ x: f.x, y: 0.3 + Math.random() * 1.3, colors: STONE, count: 2, speed: 0.8, life: 0.5, size: 0.028, gravity: 6, alpha: 0.95, solid: 1, scatter: 0.55 });
      }
    });
  }
}

/** Şimşek: kaybolduğu ve belirdiği yer, kurduğu tuzak ve gökten indirdiği yıldırım. */
class Voltage implements Prop {
  readonly root = new THREE.Group();
  private readonly rings = SIDES.map(() => {
    const material = new THREE.MeshBasicMaterial({ color: 0xffd23c, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 36).rotateX(-Math.PI / 2), material);
    ring.position.y = 0.015;
    ring.renderOrder = 2;
    return ring;
  });

  /** Tuzağa basıp çarpılmakta olanlar. */
  private readonly shocked = [false, false];

  constructor(private readonly kit: Kit) {
    this.root.add(...this.rings);
  }

  step({ events, projectiles, frozen }: Fight): void {
    const { arcs, litter, particles } = this.kit;
    for (const event of events) {
      if (event.type === 'blink') {
        for (const x of [event.from, event.x]) {
          particles.emit(flash(x, 1, BOLT, 0.9));
          particles.emit({ x, y: 1, colors: BOLT, count: 18, speed: 3.5, life: 0.3, size: 0.018, stretch: 0.04, drag: 3, scatter: 0.9 });
          for (let i = 0; i < 2; i++) arcs.add(near(x), near(x), 0.013, 0.16);
        }
        // Geçtiği yolda ince bir çizgi kalır.
        arcs.add({ x: event.from, y: 1.1 }, { x: event.x, y: 1.1 }, 0.009, 0.14);
      }
      if (event.type === 'hit') this.shocked[event.fighter] = event.attack === 'snare' && !event.blocked;
      if (event.type === 'erupt' && event.attack === 'skybolt') {
        this.strike(event.x);
        litter.puff(event.x);
        particles.emit(flash(event.x, 0.8, BOLT, 0.8));
        particles.emit({ x: event.x, y: 0.1, colors: BOLT, count: 22, angle: Math.PI / 2, spread: 1.3, speed: 5, life: 0.4, size: 0.02, stretch: 0.03, gravity: 9, drag: 1.5 });
      }
      if (event.type === 'erupt' && event.attack === 'snare') particles.emit(flash(event.x, 0.1, BOLT, 0.5));
    }
    if (frozen) return;
    for (const { attack, x, frame } of projectiles) {
      const { delay = 0 } = ATTACKS[attack].projectile!;
      if (attack === 'skybolt') {
        // Düşeceği yerin çevresinde yer çatırdar.
        if (frame < delay && frame % 4 === 0) arcs.add({ x: x - 0.45, y: 0.04 }, { x: x + 0.45, y: 0.04 }, 0.009, 0.1);
        if (frame < delay) particles.emit({ x, y: 0.05, colors: BOLT, count: 1, angle: Math.PI / 2, spread: 0.6, speed: 2, life: 0.35, size: 0.016, stretch: 0.03, scatter: 0.8 });
        if (frame === delay + 2) this.strike(x);
      }
      if (attack === 'snare' && frame % (frame < delay ? 9 : 5) === 0) {
        const wide = frame < delay ? 0.16 : 0.3;
        arcs.add({ x: x - wide, y: 0.03 }, { x: x + wide, y: frame < delay ? 0.04 : 0.05 + 0.22 * Math.random() }, frame < delay ? 0.005 : 0.008, 0.11);
      }
    }
  }

  draw({ projectiles, fighters }: Fight, _: Sight, steps: number, alpha: number): void {
    this.rings.forEach((ring, i) => {
      const trap = projectiles.find(({ attack, owner }) => attack === 'snare' && owner === i);
      ring.visible = trap !== undefined;
      if (!trap) return;
      const { delay = 0, frames } = ATTACKS.snare.projectile!;
      const at = trap.frame + alpha;
      const armed = at > delay;
      // Kurulunca daralıp oturur; son yarım saniyesinde yanıp söner.
      const size = armed ? 0.36 : 0.36 + 0.3 * (1 - at / delay);
      ring.position.x = trap.x;
      ring.scale.set(size, 1, size * 0.62);
      const dying = frames - at < 40 && Math.floor(at / 5) % 2 === 0;
      ring.material.opacity = dying ? 0.15 : armed ? 0.7 + 0.25 * Math.sin(at * 0.35) : 0.35;
    });
    // Tuzağa basan, sersemliği geçene kadar çarpılır.
    fighters.forEach((f, i) => {
      if (f.state !== 'hit' || f.stun < 6) this.shocked[i] = false;
      if (steps > 0 && this.shocked[i] && Math.random() < 0.5) this.kit.arcs.add(near(f.x), near(f.x), 0.009, 0.08);
    });
  }

  /** Gökten inen çatallı kol. */
  private strike(x: number): void {
    const { arcs } = this.kit;
    const fork = { x: x + (Math.random() - 0.5) * 0.8, y: 2.8 };
    arcs.add({ x: fork.x + (Math.random() - 0.5) * 1.1, y: 6.5 }, fork, 0.02, 0.18);
    arcs.add(fork, { x, y: 0.02 }, 0.018, 0.2);
    arcs.add(fork, { x: x + (Math.random() - 0.5) * 2, y: 1 + Math.random() }, 0.009, 0.14);
  }
}

/** Gövdenin çevresinde rastgele bir yer. */
const near = (x: number) => ({ x: x + (Math.random() - 0.5) * 0.7, y: 0.15 + Math.random() * 1.6 });

/** Ayaz: yerden çıkan dikenler, vuruşu geri çeviren ayna ve yağan kar. */
class Winter implements Prop {
  readonly root = new THREE.Group();
  private readonly spikes = SIDES.map(() => new Spikes(ATTACKS.spikes.box.from, ATTACKS.spikes.box.to));
  private readonly glasses = SIDES.map(createGlass);
  private readonly drifts = SIDES.map(createDrift);
  private readonly depths = SIDES.map(() => 0);

  constructor(private readonly kit: Kit) {
    this.root.add(...this.spikes.map(({ mesh }) => mesh), ...this.glasses, ...this.drifts);
  }

  step({ events, fighters }: Fight): void {
    const { shards, particles } = this.kit;
    for (const event of events) {
      if (event.type !== 'countered') continue;
      const { x, facing } = fighters[event.fighter];
      particles.emit(flash(event.x, event.y, ICE, 0.9));
      shards.throw({ x: x + facing * 0.6, y: 1.3, count: 12, up: 2.6, forward: facing * 1.6, size: 0.07, life: 1 });
      shards.throw({ x: x + facing * 0.6, y: 0.7, count: 9, up: 2, forward: facing * 1.2, size: 0.055, life: 0.9 });
    }
  }

  draw({ fighters, projectiles }: Fight, _: Sight, steps: number, alpha: number, seconds: number): void {
    fighters.forEach((f, i) => {
      this.raise(f, this.spikes[i], steps, f.stateFrame + alpha);
      this.hang(f, this.glasses[i], f.stateFrame + alpha);
      this.fall(projectiles.find(({ attack, owner }) => attack === 'snow' && owner === i), i, steps, alpha, seconds);
      // Yavaşlayanın ayaklarından soğuk tüter.
      if (f.slowed > 0 && steps > 0 && Math.random() < 0.3) {
        this.kit.particles.emit({ x: f.x, y: 0.1, colors: ICE, count: 1, speed: 0.4, life: 0.6, size: 0.13, alpha: 0.16, solid: 0.7, scatter: 0.4 });
      }
    });
  }

  private raise(f: Fighter, spikes: Spikes, steps: number, at: number): void {
    const { startup, active } = ATTACKS.spikes;
    const end = startup + active;
    const { mesh } = spikes;
    const shown = f.attack === 'spikes' && at > startup - 5 && at < end + 12;
    if (mesh.visible && !shown && f.attack !== 'spikes') this.kit.shards.throw({ x: f.x + f.facing * 1.3, y: 0.3, count: 8, up: 1.6, size: 0.06, life: 0.7 });
    mesh.visible = shown;
    if (!shown) return;
    spikes.place(f.x, f.facing, between(startup - 5, startup + 2, at), between(end + 2, end + 12, at));
    for (let n = 0; n < steps && at < end + 4; n++) {
      const { x, y } = spikes.tip(f.x, f.facing);
      this.kit.particles.emit({ x, y, angle: Math.PI / 2, colors: ICE, count: 1, speed: 1.6, spread: 0.7, life: 0.45, size: 0.018, gravity: 4, alpha: 0.9, solid: 0.5 });
      if (n === 0) this.kit.particles.emit({ x, y: 0.1, colors: ICE, count: 1, speed: 0.6, life: 0.6, size: 0.18, alpha: 0.18, solid: 0.7 });
    }
  }

  private hang(f: Fighter, glass: THREE.Mesh, at: number): void {
    const { startup, active } = ATTACKS.glass;
    // Kırılınca bir anda yok olur; kırılmadıysa süresi dolunca küçülür.
    const size = f.attack === 'glass' && !f.attackHasHit ? between(1, startup, at) * (1 - between(startup + active - 1, startup + active + 5, at)) : 0;
    glass.visible = size > 0.02;
    if (!glass.visible) return;
    glass.position.set(f.x + f.facing * 0.68, 1.12, 0.12);
    glass.rotation.set(0, f.facing * (1.02 + 0.03 * Math.sin(at * 0.4)), 0);
    glass.scale.setScalar(size);
  }

  private fall(snow: Projectile | undefined, i: number, steps: number, alpha: number, seconds: number): void {
    const { delay = 0, halfWidth } = ATTACKS.snow.projectile!;
    const drift = this.drifts[i];
    if (snow) drift.position.x = snow.x;
    this.depths[i] = approach(this.depths[i], snow ? Math.min(1, (snow.frame + alpha) / delay) : 0, seconds, snow ? 14 : 2.2);
    drift.visible = this.depths[i] > 0.02;
    drift.material.opacity = 0.85 * this.depths[i];
    drift.scale.set(halfWidth * 1.9, 1, halfWidth * 1.15);
    // Önce tek tük, sonra lapa lapa yağar; altındakini yakalayınca da birden kesilmez.
    const thick = snow && snow.frame < delay ? 1 + (2 * snow.frame) / delay : (snow ? 5 : 4) * this.depths[i];
    if (thick < 0.4) return;
    const { x } = drift.position;
    for (let n = 0; n < steps * thick; n++) {
      this.kit.particles.emit({
        x: x + (Math.random() - 0.5) * halfWidth * 2.2, y: 0.6 + Math.random() * 2, z: (Math.random() - 0.5) * 0.8, angle: -Math.PI / 2, spread: 0.16, colors: ICE, count: 1, speed: 3.2, life: 0.4, size: 0.042,
        alpha: 1, solid: 0.85,
      });
    }
    if (steps > 0 && Math.random() < 0.5) {
      this.kit.particles.emit({ x, y: 0.3 + Math.random() * 1.8, colors: ICE, count: 1, speed: 0.4, life: 0.7, size: 0.55, alpha: 0.13, solid: 0.85, scatter: 0.4 });
    }
  }
}

/** Güçlerin duran, çeken ve saran görüntüleri. Kullanılmayanlar çizilmez. */
export class PowerView {
  readonly root = new THREE.Group();
  private readonly props: Prop[];

  constructor(kit: Kit) {
    this.props = [new Pull(kit), new Twister(kit), new Whip(kit), new Backwash(kit), new Whirlpool(kit), new Rampart(kit), new Earth(kit), new Voltage(kit), new Winter(kit)];
    this.root.add(...this.props.map(({ root }) => root));
  }

  step(fight: Fight): void {
    for (const prop of this.props) prop.step?.(fight);
  }

  draw(fight: Fight, limbs: Sight, steps: number, alpha: number, seconds: number): void {
    for (const prop of this.props) prop.draw(fight, limbs, steps, alpha, seconds);
  }
}
