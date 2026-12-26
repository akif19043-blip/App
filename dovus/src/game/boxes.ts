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

/** Geri yollayan gücün önünde kapladığı yer. */
export function guardbox(f: Fighter): Box | null {
  return f.attack !== null && ATTACKS[f.attack].reflects ? hitbox(f) : null;
}

/** Önünden gelen vuruşu geri çevirecek halde mi? */
export function mirrors(f: Fighter, from: number): boolean {
  return f.attack !== null && ATTACKS[f.attack].counters === true && attackPhase(f.attack, f.stateFrame) === 'active' && (from - f.x) * f.facing > 0;
}

/** Vuruşların içinden geçtiği bir güç mü yapıyor? */
function evades(f: Fighter): boolean {
  const [from, to] = (f.attack && ATTACKS[f.attack].evades) || [0, 0];
  return f.stateFrame >= from && f.stateFrame < to;
}

/** Karakterin vurulabildiği kutu. Yere düşen ve kalkmakta olan karaktere vurulamaz. */
export function hurtbox(f: Fighter): Box | null {
  return f.state === 'knockdown' || f.state === 'rise' || evades(f) ? null : bodybox(f);
}

/** Karakterin yer kapladığı kutu; başkası içinden geçemez. Canı biten ve fırlatma sırasında iç içe duran iki kişi yer kaplamaz. */
export function bodybox(f: Fighter): Box | null {
  if (f.health === 0 || f.state === 'throw' || f.state === 'held') return null;
  const airborne = f.y > 0;
  const low = f.state === 'crouch' || (f.attack !== null && ATTACKS[f.attack].low);
  const lying = f.state === 'knockdown' || f.state === 'rise';
  const height = lying ? BODY.lyingHeight : low ? BODY.crouchHeight : BODY.standHeight;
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
  const { projectile, armours, counters } = ATTACKS[f.attack];
  if (projectile || armours || counters) return null;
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
