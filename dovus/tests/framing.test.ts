import { describe, expect, it } from 'vitest';
import { ARENA } from '../src/game/config';
import { fightDistance, REACH } from '../src/render/framing';

/** Kameranın görüş açısının yarısı (35 derece). */
const VIEW = Math.tan((17.5 * Math.PI) / 180);
/** Yatay telefonlar: genişlik, yükseklik ve düğmelerin bir yandan örttüğü piksel. */
const PHONES = [[568, 320, 163], [640, 360, 163], [667, 375, 163], [740, 290, 163], [740, 360, 200], [812, 375, 200], [852, 393, 200], [932, 430, 200]];

/** Dövüşçünün dış kenarının, ekranın ortasından uzaklığı (piksel). */
function edge(half: number, [width, height, buttons]: number[]): number {
  const wide = VIEW * (width / height);
  const z = Math.max(5, fightDistance(half, wide, buttons / width));
  return ((half + REACH) / (wide * z)) * (width / 2);
}

describe('maç başındaki görüntü', () => {
  it.each(PHONES)('%d×%d: iki dövüşçü de düğmelerin arasında kalır', (...phone) => {
    const free = phone[0] / 2 - phone[2];
    for (let half = 0.3; half <= ARENA.startX; half += 0.1) expect(edge(half, phone)).toBeLessThanOrEqual(free + 0.5);
  });

  it('düğme yoksa eskisi gibidir', () => {
    expect(fightDistance(ARENA.startX, 0.7, 0)).toBeCloseTo((ARENA.startX + 1.2) / 0.7);
  });

  it('dövüşçüler yaklaşınca görüntü de yakınlaşır', () => {
    const at = (half: number) => fightDistance(half, 0.65, 200 / 740);
    expect(at(0.5)).toBeLessThan(5);
    expect(at(ARENA.startX)).toBeGreaterThan(5);
  });

  it('köşelere kadar açılsalar da ikisi de ekranda kalır, görüntü düğmeler için daha fazla küçülmez', () => {
    const half = ARENA.halfWidth;
    expect(fightDistance(half, 0.65, 0.27)).toBeCloseTo((half + 1.2) / 0.65);
  });
});
