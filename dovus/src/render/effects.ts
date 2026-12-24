import * as THREE from 'three';
import { ATTACKS } from '../game/config';
import type { Fight, FightEvent, Projectile } from '../game/fight';
import type { Fighter } from '../game/fighter';
import { Particles } from './particles';

const SPARK = [0xffffff, 0xffe9a8, 0xffb347];
const FIRE = [0xffa030, 0xff6a14, 0xe83408];
const WIND = [0xd9fff5, 0x7ff0d8, 0x35c8b0];
const GUARD = [0xffffff, 0x9cc8ff, 0x4f8dff];
const DUST = [0x9c94b4, 0x7d7694];

type Hit = Extract<FightEvent, { type: 'hit' }>;

/** Rüzgâr dalgasının biçimi: ön kenarı parlak, arkaya doğru solan, uçları sivri bir hilal. */
function crescent(): THREE.BufferGeometry {
  const steps = 18;
  const spread = 1.3;
  /** Hilalin kalınlığı boyunca: [ön kenardan uzaklık, parlaklık]. Siyah görünmez olur. */
  const rings = [[0, 1], [0.12, 0.5], [0.45, 0.09], [1, 0]];
  const bright = new THREE.Color(0xc8fff0);
  const points: number[] = [];
  const colors: number[] = [];
  const triangles: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const angle = -spread + (2 * spread * i) / steps;
    const width = 0.42 * Math.cos(((angle / spread) * Math.PI) / 2);
    const [x, y] = [0.6 * Math.cos(angle), 0.6 * Math.sin(angle)];
    rings.forEach(([away, light], ring) => {
      points.push(x - 0.45 - width * away, y, 0);
      colors.push(bright.r * light, bright.g * light, bright.b * light);
      if (i === steps || ring === rings.length - 1) return;
      const corner = i * rings.length + ring;
      const next = corner + rings.length;
      triangles.push(corner, next, corner + 1, corner + 1, next, next + 1);
    });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geometry.setIndex(triangles);
}

/** Uçan rüzgâr dalgası: art arda gelen, gittikçe solan üç hilal. */
class Wave {
  readonly root = new THREE.Group();

  constructor(geometry: THREE.BufferGeometry) {
    [0xffffff, 0x3fc9b2, 0x1f8f84].forEach((color, i) => {
      const material = new THREE.MeshBasicMaterial({
        color,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(-0.24 * i, 0, 0.1);
      mesh.scale.setScalar(1 - 0.16 * i);
      this.root.add(mesh);
    });
  }

  draw(p: Projectile | undefined, alpha: number): void {
    this.root.visible = p !== undefined;
    if (!p) return;
    const { box, projectile } = ATTACKS[p.attack];
    // `p.x` son adımın yeri; bir önceki adımla arası yumuşatılır.
    const x = p.x - p.direction * projectile!.speed * (1 - alpha);
    const grow = Math.min(1, (p.frame + 1) / 6);
    const pulse = 1 + 0.06 * Math.sin((p.frame + alpha) * 0.9);
    this.root.position.set(x, (box.bottom + box.top) / 2, 0);
    this.root.scale.set(p.direction * grow, grow * pulse, 1);
  }
}

/** Vuruş kıvılcımları, ateş, rüzgâr ve toz. Dövüşü yalnızca izler. */
export class Effects {
  readonly root = new THREE.Group();
  private readonly particles = new Particles();
  private readonly waves: Wave[];
  /** Yumrukların bir önceki çizimdeki yeri; alev aradaki yola yayılır. */
  private readonly lastFists = [new THREE.Vector3(), new THREE.Vector3()];
  /** Son çizimden beri geçen, donmamış adımlar. */
  private steps = 0;

  constructor() {
    const shape = crescent();
    this.waves = [new Wave(shape), new Wave(shape)];
    this.root.add(this.particles.mesh, ...this.waves.map((wave) => wave.root));
  }

  /** Dövüşün her adımından sonra çağrılır. */
  step(fight: Fight): void {
    for (const event of fight.events) {
      if (event.type === 'hit') this.hit(event);
      if (event.type === 'land') this.dust(fight.fighters[event.fighter].x, 6, 0.9);
      if (event.type === 'fall') this.dust(fight.fighters[event.fighter].x, 22, 2);
    }
    if (fight.frozen) return;
    this.steps++;
    for (const { x, direction, attack } of fight.projectiles) {
      const { bottom, top } = ATTACKS[attack].box;
      const y = bottom + Math.random() * (top - bottom);
      const angle = direction === 1 ? Math.PI : 0;
      this.particles.emit({
        x, y, angle, count: 2, colors: WIND, speed: 2.4, spread: 0.25, life: 0.35, size: 0.03, stretch: 0.05, alpha: 0.7,
      });
    }
  }

  /** Her çizimde çağrılır. `fists` dövüşçülerin çizilen sağ yumruklarının yeridir. */
  draw(fight: Fight, fists: readonly THREE.Vector3[], alpha: number, seconds: number): void {
    fight.fighters.forEach((f, i) => {
      this.flame(f, this.lastFists[i], fists[i]);
      this.lastFists[i].copy(fists[i]);
    });
    this.steps = 0;
    const between = fight.frozen ? 1 : alpha;
    this.waves.forEach((wave, i) => wave.draw(fight.projectiles[i], between));
    this.particles.draw(seconds);
  }

  private hit({ x, y, attack, blocked, ko, direction }: Hit): void {
    const power = ko ? 1 : ATTACKS[attack].shake;
    const angle = direction === 1 ? 0.25 : Math.PI - 0.25;
    if (blocked) {
      this.flash(x, y, GUARD, 0.45);
      this.particles.emit({
        x, y, angle: angle + Math.PI, count: 10, colors: GUARD, speed: 4, spread: 1.1, life: 0.25, size: 0.02, stretch: 0.03, drag: 5,
      });
      return;
    }
    const colors = attack === 'ember' ? FIRE : attack === 'gale' ? WIND : SPARK;
    this.flash(x, y, colors, 0.55 + power * 0.65);
    this.particles.emit({
      x, y, angle, colors, count: Math.round(12 + power * 30), speed: 5 + power * 5, spread: 0.9 + power * 0.5,
      life: 0.3 + power * 0.25, size: 0.022 + power * 0.012, stretch: 0.03, gravity: 9, drag: 3,
    });
    if (attack === 'ember') {
      this.particles.emit({
        x, y, colors: FIRE, count: 26, speed: 2.6, life: 0.6, size: 0.12, gravity: -3, drag: 3, alpha: 0.6, scatter: 0.3,
      });
    }
  }

  /** Vuruşun değdiği anda parlayan yıldız. */
  private flash(x: number, y: number, colors: readonly number[], size: number): void {
    const glow = { x, y, colors: colors.slice(0, 2), speed: 0.01 };
    this.particles.emit({ ...glow, count: 1, life: 0.12, size: size * 0.5, alpha: 0.6 });
    this.particles.emit({ ...glow, count: 9, speed: size * 9, life: 0.13, size: size * 0.05, stretch: 0.035, drag: 12 });
  }

  private dust(x: number, count: number, speed: number): void {
    for (const angle of [0.2, Math.PI - 0.2]) {
      this.particles.emit({
        x, y: 0.06, angle, count: count / 2, colors: DUST, speed, spread: 0.3, life: 0.5, size: 0.2, drag: 3, alpha: 0.1, scatter: 0.3,
      });
    }
  }

  /** Kor'un özel hareketinde yumruğu yanar. */
  private flame(f: Fighter, from: THREE.Vector3, to: THREE.Vector3): void {
    if (f.attack !== 'ember') return;
    const { startup, active } = ATTACKS.ember;
    if (f.stateFrame < 3 || f.stateFrame > startup + active + 4) return;
    const burning = f.stateFrame >= startup / 2;
    const count = (burning ? 6 : 2) * Math.min(this.steps, 4);
    for (let i = 1; i <= count; i++) {
      this.particles.emit({
        x: from.x + ((to.x - from.x) * i) / count, y: from.y + ((to.y - from.y) * i) / count,
        colors: FIRE, count: 1, speed: 0.8, angle: Math.PI / 2, spread: 1,
        life: burning ? 0.4 : 0.25, size: burning ? 0.15 : 0.08, gravity: -3, alpha: 0.6, scatter: 0.1,
      });
    }
  }
}
