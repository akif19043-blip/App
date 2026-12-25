import { ATTACKS, BODY } from './config';
import { attackPhase, type Fighter } from './fighter';

export interface Box {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export function overlaps(a: Box, b: Box): boolean {
  return a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY;
}

/** İki kutunun üst üste gelen yerinin ortası; vuruşun değdiği nokta. */
export function contact(a: Box, b: Box): { x: number; y: number } {
  return {
    x: (Math.max(a.minX, b.minX) + Math.min(a.maxX, b.maxX)) / 2,
    y: (Math.max(a.minY, b.minY) + Math.min(a.maxY, b.maxY)) / 2,
  };
}

/** Karakterin vurulabildiği kutu. Yere düşen karaktere vurulamaz. */
export function hurtbox(f: Fighter): Box | null {
  if (f.state === 'knockdown') return null;
  const airborne = f.y > 0;
  const low = f.state === 'crouch' || (f.attack !== null && ATTACKS[f.attack].low);
  const height = low ? BODY.crouchHeight : BODY.standHeight;
  return {
    minX: f.x - BODY.halfWidth,
    maxX: f.x + BODY.halfWidth,
    minY: f.y + (airborne ? BODY.airBottom : 0),
    maxY: f.y + (airborne ? BODY.airTop : height),
  };
}

/** Saldırının vurduğu kutu. Yalnızca active karelerde vardır. */
export function hitbox(f: Fighter): Box | null {
  if (f.attack === null || attackPhase(f.attack, f.stateFrame) !== 'active') return null;
  if (ATTACKS[f.attack].projectile) return null;
  const { from, to, bottom, top } = ATTACKS[f.attack].box;
  const near = f.x + from * f.facing;
  const far = f.x + to * f.facing;
  return {
    minX: Math.min(near, far),
    maxX: Math.max(near, far),
    minY: f.y + bottom,
    maxY: f.y + top,
  };
}
