import * as THREE from 'three';
import { FIGHTER, type FinaleConfig } from '../game/config';
import type { Fight } from '../game/fight';
import type { Limbs } from './effects';
import { FireRing, RING_RADIUS } from './fireRing';
import type { Litter } from './litter';
import type { Particles } from './particles';

const FIRE = [0xffa030, 0xff6a14, 0xe83408];
const SMOKE = [0x5d5855, 0x716b67, 0x88817c];
const ASH = [0xb0a7a0, 0x8f8680];
/** Ateşin yerden halkaya ulaştığı kare, yumruktan sonra. */
const REACH = 11;
/** Yere düşenden bu kadar kare duman tüter. */
const SMOULDER = 600;

const between = (from: number, to: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Ateş halkasının gücü: yumruktan sonra tutuşur, rakibi kaldırırken harlar, eller çırpılınca söner. */
export function heat({ slam, ring, lift, clap }: FinaleConfig, frame: number): number {
  const lit = 0.55 * between(slam + REACH - 4, ring, frame) + 0.45 * between(ring, lift + 24, frame);
  return lit * (1 - between(clap - 1, clap + 7, frame));
}

/** Rakibin ne kadar islendiği. */
export const sooty = ({ lift, clap }: FinaleConfig, frame: number): number => between(lift, clap, frame);

/** Bitirişlerin görüntüsü. Dövüşü yalnızca okur. Şimdilik yalnızca Kor'un Sıcak Hava'sı var. */
export class FinaleView {
  readonly root = new THREE.Group();
  private readonly ring = new FireRing();
  /** Son çizimden beri geçen adımlar. */
  private steps = 0;

  constructor(
    private readonly particles: Particles,
    private readonly litter: Litter,
  ) {
    this.root.add(this.ring.mesh);
  }

  /** Dövüşün her adımından sonra çağrılır. */
  step({ finale, fighters, events }: Fight): void {
    if (!finale || finale.frame < 0) return;
    this.steps++;
    const [winner, loser] = [fighters[finale.by], fighters[1 - finale.by]];
    for (const event of events) {
      if (event.type !== 'finale') continue;
      if (event.moment === 'slam') this.slam(winner.x + winner.facing * 0.56);
      else this.snuff(loser.x);
    }
  }

  /** Her çizimde çağrılır. */
  draw({ finale, fighters }: Fight, limbs: readonly (Limbs | null)[], seconds: number): void {
    const steps = Math.min(4, this.steps);
    this.steps = 0;
    if (!finale || finale.frame < 0) {
      this.ring.mesh.visible = false;
      return;
    }
    const { config, frame, by } = finale;
    const [winner, loser] = [fighters[by], fighters[1 - by]];
    const side = winner.x < loser.x ? -1 : 1;
    const closed = between(config.slam + REACH - 2, config.ring, frame);
    this.ring.draw(loser.x, side, heat(config, frame), closed, seconds);
    const fist = limbs[by]?.fist;
    for (let i = 0; i < steps; i++) {
      if (fist && frame > 6 && frame < config.slam + 4) this.flame(fist.x, fist.y, 0.11);
      if (frame >= config.slam && frame < config.clap) this.run(winner.x + winner.facing * 0.6, loser.x + side * RING_RADIUS, frame - config.slam);
      if (frame >= config.ring && frame < config.clap) this.sparks(loser.x);
      if (frame > config.lift + 40) this.smoulder(loser.x, loser.y, loser.facing, frame, config);
    }
  }

  /** Yumruk yere değer. */
  private slam(x: number): void {
    this.litter.slam(x);
    this.particles.emit({
      x, y: 0.12, colors: FIRE, count: 26, angle: Math.PI / 2, spread: 1.25, speed: 5, life: 0.4, size: 0.03, stretch: 0.03, gravity: 7, drag: 2,
    });
    this.particles.emit({ x, y: 0.1, colors: FIRE, count: 1, speed: 0.01, life: 0.14, size: 0.7, alpha: 0.6, solid: 0.15 });
  }

  /** Ateş yerden rakibe doğru koşar, geçtiği yerde kısa süre yanar. */
  private run(from: number, to: number, since: number): void {
    const front = Math.min(1, since / REACH);
    if (since > 26 && Math.random() > 0.3) return;
    for (let i = 0; i < (since <= 26 ? 3 : 1); i++) {
      const at = from + (to - from) * front * (since <= REACH && i === 0 ? 1 : Math.random());
      const size = since <= 26 ? 0.13 : 0.06;
      this.particles.emit({
        x: at, y: 0.05, z: (Math.random() - 0.5) * 0.16, colors: FIRE, count: 1, speed: 0.7, angle: Math.PI / 2, spread: 0.5, life: 0.38, size,
        gravity: -2.6, alpha: 0.7, solid: 0.45, scatter: 0.06,
      });
    }
  }

  private flame(x: number, y: number, size: number): void {
    this.particles.emit({
      x, y, colors: FIRE, count: 3, speed: 0.8, angle: Math.PI / 2, spread: 1, life: 0.32, size, gravity: -3, alpha: 0.65, solid: 0.45, scatter: 0.1,
    });
  }

  /** Halkanın içinden yükselen korlar; sıcak havanın yönünü gösterir. */
  private sparks(x: number): void {
    if (Math.random() > 0.35 + 0.65 * this.litter.amount) return;
    const turn = Math.random() * Math.PI * 2;
    this.particles.emit({
      x: x + Math.cos(turn) * RING_RADIUS * 0.8, y: 0.2, z: Math.sin(turn) * RING_RADIUS * 0.8, colors: [0xffd080, 0xff9a3a, 0xff5a1e], count: 1,
      speed: 2.4, angle: Math.PI / 2, spread: 0.12, life: 1.1, size: 0.013, stretch: 0.02, gravity: -1.2, solid: 0.1, scatter: 0.2,
    });
  }

  /** Eller çırpılınca ateş dumana döner. */
  private snuff(x: number): void {
    const count = Math.round(12 + 16 * this.litter.amount);
    for (let i = 0; i < count; i++) {
      const turn = (i / count) * Math.PI * 2;
      this.particles.emit({
        x: x + Math.cos(turn) * RING_RADIUS, y: 0.25 + Math.random() * 0.4, z: Math.sin(turn) * RING_RADIUS, colors: ASH, count: 1,
        speed: 0.9, angle: Math.PI / 2, spread: 0.7, life: 1, size: 0.2, gravity: -0.8, drag: 1.4, alpha: 0.42, solid: 1, scatter: 0.15,
      });
    }
  }

  /** İslenen rakipten tüten ince duman. */
  private smoulder(x: number, y: number, facing: 1 | -1, frame: number, { drop }: FinaleConfig): void {
    const landed = drop + FIGHTER.fallFrames;
    const down = frame >= landed;
    if (frame > landed + SMOULDER || frame % (down ? 4 : 7) !== 0) return;
    // Sırtüstü yatanın gövdesi ayaklarının gerisindedir.
    const along = down ? 0.15 - Math.random() * 1.1 : (Math.random() - 0.5) * 1.1;
    const fade = 1 - Math.max(0, frame - landed - SMOULDER / 2) / (SMOULDER / 2);
    this.particles.emit({
      x: x + facing * along, y: y + (down ? 0.28 : 0.75), z: 0, colors: SMOKE, count: 1, speed: 0.5, angle: Math.PI / 2, spread: 0.35, life: 2, size: 0.16,
      gravity: -0.35, drag: 0.5, alpha: 0.6 * fade, solid: 1, scatter: 0.12,
    });
  }
}
