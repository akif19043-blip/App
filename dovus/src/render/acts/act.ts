import type * as THREE from 'three';
import type { FinaleConfig, FinaleKind } from '../../game/config';
import type { Fighter } from '../../game/fighter';
import type { FinaleMoment } from '../../game/finale';
import type { Arcs } from '../arcs';
import type { Debris } from '../debris';
import type { Limbs } from '../effects';
import type { Litter } from '../litter';
import type { Burst, Particles } from '../particles';

export const FIRE = [0xffa030, 0xff6a14, 0xe83408];
export const WIND = [0xd9fff5, 0x7ff0d8, 0x35c8b0];
export const WATER = [0xf2fdff, 0xa9e6f7, 0x4fb4d8];
export const ROCK = [0xb39a78, 0x8c7557, 0x6b573f];
export const STONE = [0x7a6b5b, 0x5c5044, 0x8a7b69, 0x4c433a];
export const BOLT = [0xffffff, 0xfff0a0, 0xffd23c];
export const ICE = [0xffffff, 0xcdeeff, 0x86cdf5];

/** Bütün bitirişlerin ortak kullandığı parçacık, taş, buz ve kıvılcımlar. */
export interface Kit {
  particles: Particles;
  litter: Litter;
  rocks: Debris;
  shards: Debris;
  arcs: Arcs;
}

/** Bitirişin o anki hali. */
export interface Scene<K extends FinaleKind = FinaleKind> {
  config: FinaleConfig<K>;
  frame: number;
  /** Bitirişin geçildiği kare. Geçilmediyse null. */
  cut: number | null;
  /** Kazanandan rakibe giden yön; bitiriş boyunca değişmez. */
  away: 1 | -1;
  winner: Fighter;
  loser: Fighter;
  /** Bitiriş başlarken nerede durdukları. */
  winnerX: number;
  loserX: number;
  limbs: { winner: Limbs | null; loser: Limbs | null };
}

/** Bir bitirişin görüntüsü. Dövüşü yalnızca okur. */
export interface Act<K extends FinaleKind> {
  readonly root: THREE.Object3D;
  /** Bitirişin bir anı geldi. */
  moment(moment: FinaleMoment, scene: Scene<K>): void;
  /** Her çizimde çağrılır. `steps`: son çizimden beri geçen kareler. */
  draw(scene: Scene<K>, steps: number, seconds: number): void;
  /** Bitiriş kalktı; bir sonrakine baştan başlar. */
  reset?(): void;
}

/** `from` ile `to` arasında 0'dan 1'e yumuşak geçiş. */
export const between = (from: number, to: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Gösterilen değer hedefe usulca yaklaşır; bitiriş geçilince görüntü birden yok olmaz. */
export const approach = (now: number, goal: number, seconds: number, speed = 14): number => now + (goal - now) * (1 - Math.exp(-speed * seconds));

/** Değen vuruştaki parlama. */
export const flash = (x: number, y: number, colors: readonly number[], size: number): Burst => ({
  x, y, colors, count: 1, speed: 0.01, life: 0.16, size, alpha: 0.6, solid: 0.15,
});
