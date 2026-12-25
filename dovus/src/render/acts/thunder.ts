import * as THREE from 'three';
import type { FinaleConfig } from '../../game/config';
import { landing, type FinaleMoment } from '../../game/finale';
import { between, BOLT, flash, type Act, type Kit, type Scene } from './act';
import { smoulder } from './hotAir';

/** Yıldırımın indiği yükseklik (metre). */
const SKY = 7;

/** Elektriğin gücü: fırlarken yanar, sayarken yalnızca hafifçe çatırdar, yıldırımla birden parlar. */
export function voltage({ dash, past, strike, drop }: FinaleConfig<'thunder'>, frame: number): number {
  const run = between(dash - 12, dash, frame) * (1 - between(past, past + 16, frame));
  const struck = frame < strike ? 0 : 2.4 * Math.exp(-(frame - strike) / 5) + 0.7 * (1 - between(drop - 2, drop + 10, frame));
  return Math.max(run, struck);
}

/** Şimşek, Geç Gelen Gök Gürültüsü: ışık gibi geçer, yıldırım çok sonra düşer. */
export class Thunder implements Act<'thunder'> {
  readonly root = new THREE.Group();

  constructor(private readonly kit: Kit) {}

  moment(moment: FinaleMoment, { winner, loser, limbs }: Scene<'thunder'>): void {
    const { litter, particles } = this.kit;
    if (moment === 'dash') return litter.puff(winner.x);
    if (moment !== 'strike') {
      // Kalkan her parmağın ucunda küçük bir kıvılcım.
      const fist = limbs.winner?.fist;
      if (fist) particles.emit({ x: fist.x, y: fist.y + 0.1, colors: BOLT, count: 5, speed: 0.9, life: 0.25, size: 0.014, stretch: 0.02 });
      return;
    }
    this.bolt(loser.x);
    litter.slam(loser.x);
    particles.emit(flash(loser.x, 1.2, BOLT, 1.15));
    particles.emit(flash(loser.x, 2.6, BOLT, 1.7));
    particles.emit({ x: loser.x, y: 0.2, colors: BOLT, count: 34, angle: Math.PI / 2, spread: 1.4, speed: 6.5, life: 0.5, size: 0.022, stretch: 0.03, gravity: 9, drag: 1.5 });
  }

  draw({ config, frame, cut, winner, loser, limbs }: Scene<'thunder'>, steps: number): void {
    const { arcs, particles } = this.kit;
    const { dash, past, strike, drop } = config;
    const own = limbs.winner;
    const landed = landing(config)!;
    for (let i = 0; i < steps; i++) {
      if (own && frame > 8 && frame < dash && frame % 2 === 0) arcs.add(own.fist, this.near(winner.x), 0.008, 0.08);
      if (own && frame >= dash && frame < past + 3) this.streak(winner.x, winner.facing, own.fist);
      if (frame === strike + 3 || frame === strike + 7) this.bolt(loser.x);
      if (frame >= strike && frame < drop + 4) {
        arcs.add(this.near(loser.x), this.near(loser.x), 0.011, 0.09);
        if (frame % 3 === 0) arcs.add({ x: loser.x, y: 0.9 }, { x: loser.x + (Math.random() - 0.5) * 2.2, y: 0.03 }, 0.012, 0.12);
        particles.emit({ x: loser.x, y: 0.9, colors: BOLT, count: 2, speed: 3, life: 0.25, size: 0.014, stretch: 0.03, scatter: 0.9 });
      }
      if ((cut ?? frame) > strike + 8) smoulder(this.kit, loser.x, loser.y, loser.facing, frame, frame - landed);
    }
  }

  private near(x: number): { x: number; y: number } {
    return { x: x + (Math.random() - 0.5) * 0.7, y: 0.15 + Math.random() * 1.6 };
  }

  /** Gökten rakibin başına inen iki kol. */
  private bolt(x: number): void {
    const { arcs } = this.kit;
    const fork = { x: x + (Math.random() - 0.5) * 0.9, y: 3.2 };
    arcs.add({ x: fork.x + (Math.random() - 0.5) * 1.2, y: SKY }, fork, 0.021, 0.2);
    arcs.add(fork, { x, y: 1.45 }, 0.019, 0.2);
    arcs.add(fork, { x: x + (Math.random() - 0.5) * 2.4, y: 0.9 + Math.random() }, 0.011, 0.16);
  }

  /** Koşarken arkasında kalan ışık. */
  private streak(x: number, facing: 1 | -1, fist: { x: number; y: number }): void {
    const { arcs, particles } = this.kit;
    const behind = facing === 1 ? Math.PI : 0;
    particles.emit({ x: x - facing * 0.2, y: 0.95, angle: behind, spread: 0.04, count: 9, colors: BOLT, speed: 5, life: 0.4, size: 0.035, stretch: 0.13, drag: 4, alpha: 0.75, scatter: 1.3 });
    particles.emit({ x, y: 0.9, colors: BOLT, count: 1, speed: 0.01, life: 0.22, size: 0.95, alpha: 0.3, solid: 0.1 });
    arcs.add(fist, { x: fist.x - facing * (0.8 + Math.random() * 0.8), y: 0.3 + Math.random() * 1.3 }, 0.014, 0.2);
  }
}
