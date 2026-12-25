import * as THREE from 'three';
import type { FinaleConfig } from '../../game/config';
import type { FinaleMoment } from '../../game/finale';
import { approach, between, WATER, type Act, type Kit, type Scene } from './act';
import { Sea } from './sea';

/** Dalganın ve çekilen suyun yüksekliği (metre). */
const HIGH = 1.35;
const SHALLOW = 0.34;

/** Suyun yüksekliği: kabarır, rakibi götürürken alçalır, ayağının önünde yere yayılıp biter. */
export function level({ rise, hit, far, turn, back }: FinaleConfig<'ebb'>, frame: number): number {
  const up = between(rise - 8, hit, frame) * HIGH;
  const sunk = up + (SHALLOW * 0.7 - up) * between(hit + 16, far + 4, frame);
  const again = sunk + (SHALLOW - sunk) * between(turn, turn + 14, frame);
  return again * (1 - between(back - 4, back + 16, frame));
}

/** Dalganın tepesinin yeri. */
export function crest({ config, frame, away, winnerX, loserX, loser }: Pick<Scene<'ebb'>, 'config' | 'frame' | 'away' | 'winnerX' | 'loserX' | 'loser'>): number {
  const { rise, hit, turn } = config;
  if (frame >= hit) return loser.x - away * (frame < turn ? 0.25 : 0);
  const from = winnerX + away * 0.75;
  const t = Math.max(0, (frame - rise) / (hit - rise));
  return from + (loserX - away * 0.25 - from) * t * t;
}

/** Derya, Gelgit: dalga rakibi götürür, su çekilirken geri getirir. */
export class Ebb implements Act<'ebb'> {
  readonly root = new THREE.Group();
  private readonly sea = new Sea();
  private height = 0;

  constructor(private readonly kit: Kit) {
    this.root.add(this.sea.mesh);
  }

  moment(moment: FinaleMoment, scene: Scene<'ebb'>): void {
    const x = crest(scene);
    const { particles } = this.kit;
    if (moment === 'hit') {
      particles.emit({
        x, y: 0.7, angle: Math.PI / 2 - scene.away * 0.5, colors: WATER, count: 60, speed: 6, spread: 1, life: 0.8, size: 0.036, stretch: 0.02, gravity: 10, alpha: 0.9,
        solid: 0.7, scatter: 0.7,
      });
    }
    if (moment === 'rise') {
      particles.emit({ x, y: 0.1, angle: Math.PI / 2, colors: WATER, count: 26, speed: 4.5, spread: 0.6, life: 0.6, size: 0.03, stretch: 0.02, gravity: 9, alpha: 0.9, solid: 0.7, scatter: 0.6 });
    }
  }

  draw(scene: Scene<'ebb'>, steps: number, seconds: number): void {
    const { config, frame, away } = scene;
    this.height = approach(this.height, level(config, frame), seconds, 24);
    const x = crest(scene);
    // Çekilirken kıvrımı Derya'ya döner ve yere yayılır.
    const forward = frame < config.turn ? away : away === 1 ? -1 : 1;
    this.sea.draw(x, forward, this.height, between(config.hit + 16, config.far, frame), seconds);
    if (this.sea.mesh.visible) for (let i = 0; i < steps; i++) this.spray(scene, x, forward);
  }

  reset(): void {
    this.height = 0;
  }

  /** Dalganın tepesinden savrulan damlalar ve yerde bıraktığı köpük. */
  private spray({ config, frame }: Scene<'ebb'>, x: number, forward: 1 | -1): void {
    const { particles, litter } = this.kit;
    const strong = frame < config.far;
    if (Math.random() < 0.4 + 0.6 * litter.amount) {
      particles.emit({
        x: x + forward * 0.45, y: this.height * 0.85, angle: forward === 1 ? 0.7 : Math.PI - 0.7, count: strong ? 3 : 1, colors: WATER, speed: strong ? 3 : 1.4, spread: 0.8,
        life: 0.5, size: 0.03, gravity: 9, alpha: 0.9, solid: 0.8, scatter: 0.4,
      });
    }
    particles.emit({
      x: x - forward * (0.4 + Math.random() * 0.8), y: 0.1, z: (Math.random() - 0.3) * 1.6, angle: forward === 1 ? Math.PI : 0, count: 1, colors: WATER, speed: 0.6, spread: 0.3,
      life: 0.9, size: 0.1, alpha: 0.4, solid: 0.8, scatter: 0.3,
    });
  }
}
