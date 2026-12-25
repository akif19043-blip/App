import { ARENA } from '../game/config';

/** Dövüşçünün, ortasından yana doğru göründüğü genişlik (metre). */
export const REACH = 0.42;
/** Uzaklaşan dövüşçülerin dışında bırakılan boşluk (metre). */
const MARGIN = 1.2;

/**
 * İki dövüşçünün de sığması için kameranın uzaklığı.
 * `half`: aralarındaki uzaklığın yarısı. `wide`: 1 metre uzakta görünen genişliğin yarısı.
 * `covered`: düğmelerin her bir yandan örttüğü pay. Maç başındaki uzaklığa kadar düğmelerin arasında
 * kalırlar; daha çok açılırlarsa kamera onlar için daha geri gitmez, yoksa dövüşçüler çok küçülür.
 */
export function fightDistance(half: number, wide: number, covered: number): number {
  const between = (Math.min(half, ARENA.startX) + REACH) / (wide * (1 - 2 * covered));
  return Math.max(between, (half + MARGIN) / wide);
}
