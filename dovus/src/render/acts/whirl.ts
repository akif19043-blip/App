import * as THREE from 'three';
import type { FinaleConfig } from '../../game/config';
import type { FinaleMoment } from '../../game/finale';
import { createFunnel, type Funnel } from '../funnel';
import { approach, between, WIND, type Act, type Kit, type Scene } from './act';

/** Rakibin çevresinde dönen kum, kar veya külün en çok kaç parça olduğu. */
const SPECKS = 16;

/** Rüzgârın gücü: hızlanır, parmak kalkınca kesilir. */
export const gust = ({ gust: start, full, halt, still }: FinaleConfig<'whirl'>, frame: number): number =>
  between(start, full, frame) * (1 - between(halt, still - 6, frame));

/** Poyraz, Topaç: rakibin çevresinde dönen hortum. */
export class Whirl implements Act<'whirl'> {
  readonly root = new THREE.Group();
  private readonly uniforms: Funnel['uniforms'];
  private readonly funnel: THREE.Mesh;
  private power = 0;
  private turned = 0;

  constructor(private readonly kit: Kit) {
    const { mesh, uniforms } = createFunnel();
    [this.funnel, this.uniforms] = [mesh, uniforms];
    this.root.add(this.funnel);
  }

  moment(moment: FinaleMoment, { loser }: Scene<'whirl'>): void {
    const { litter, particles } = this.kit;
    if (moment === 'gust') return litter.slam(loser.x);
    // Rüzgâr kesilince tuttuğu ne varsa çevreye savrulur.
    litter.puff(loser.x);
    for (const angle of [0.35, Math.PI - 0.35]) {
      particles.emit({ x: loser.x, y: 1, angle, spread: 0.7, count: 9, colors: WIND, speed: 4, life: 0.4, size: 0.02, stretch: 0.05, drag: 3, alpha: 0.7, scatter: 0.8 });
    }
  }

  draw({ config, frame, winner, loser, limbs }: Scene<'whirl'>, steps: number, seconds: number): void {
    this.power = approach(this.power, gust(config, frame), seconds, 18);
    const { power, uniforms, kit } = this;
    this.funnel.visible = power > 0.01;
    this.funnel.position.x = loser.x;
    this.turned += seconds * 1.5 * power;
    uniforms.time.value = this.turned;
    uniforms.power.value = power;
    kit.litter.whirl(loser.x, power);
    for (let i = 0; i < steps; i++) {
      if (power > 0.1) this.carry(loser.x, power);
      const from = limbs.winner?.fist;
      if (from && frame > config.gust - 10 && frame < config.gust + 14) this.send(from, winner.facing);
    }
  }

  reset(): void {
    this.power = 0;
    this.kit.litter.whirl(0, 0);
  }

  /** Yerden kalkan taneler halka halka döner; her karede kısa ömürlü bir iz bırakırlar. */
  private carry(x: number, power: number): void {
    const { particles, litter } = this.kit;
    const count = Math.round(5 + (SPECKS - 5) * litter.amount);
    for (let i = 0; i < count; i++) {
      const own = Math.abs(Math.sin(i * 12.9898) * 43.7585) % 1;
      const angle = this.turned * 2 * Math.PI * (0.8 + 0.4 * own) + i * 2.4;
      const y = 0.08 + 1.9 * ((own * 7 + this.turned * (0.12 + 0.1 * own)) % 1);
      const away = 0.55 + 0.26 * y + 0.1 * own;
      const [side, depth] = [Math.sin(angle), Math.cos(angle)];
      const across = depth * away * 9 * power;
      particles.emit({
        x: x + side * away, y, z: depth * away, colors: litter.grains, count: 1, angle: across > 0 ? 0 : Math.PI, spread: 0.05, speed: Math.abs(across) * 0.5,
        life: 0.12, size: 0.02 + 0.014 * own, stretch: 0.02, solid: 1, alpha: 0.9 * power,
      });
    }
  }

  /** Avuçlarından çıkan rüzgâr. */
  private send({ x, y }: { x: number; y: number }, facing: 1 | -1): void {
    this.kit.particles.emit({
      x, y, angle: facing === 1 ? 0 : Math.PI, spread: 0.35, count: 3, colors: WIND, speed: 7, life: 0.35, size: 0.022, stretch: 0.05, alpha: 0.7, scatter: 0.4,
    });
  }
}
