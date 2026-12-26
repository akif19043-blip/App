import { ARENA, ATTACKS, FIGHTER, IMPACT, THROW, THROWS, type AttackId, type ThrowConfig } from './config';
import type { Fight } from './fight';
import { attackPhase, enter, type Fighter } from './fighter';
import { ease } from './finale';

/** Süren bir fırlatma: kim kimi, nereden tuttu? */
export interface Hold {
  by: 0 | 1;
  /** Hangi hareketle yakaladı? */
  attack: AttackId;
  config: ThrowConfig;
  /** Tutuş başlarken atanın yeri, baktığı yön ve rakibe uzaklığı. */
  x: number;
  away: 1 | -1;
  gap: number;
  /** Rakip duvarın dışına düşmesin diye atanın kayacağı mesafe. */
  shift: number;
}

const sides = ({ fighters }: Fight, by: 0 | 1) => ({ holder: fighters[by], held: fighters[1 - by] });

/** Yerde ve serbest olan tutulabilir; bloklayan da. Vuruşla sersemlemiş veya blokla sarsılmış olan tutulamaz. */
export const canBeHeld = (f: Fighter): boolean => f.y === 0 && f.vy <= 0 && f.stun === 0;

/** O da tam o anda tutmaya çalışıyor mu? */
const alsoGrabs = ({ attack, stateFrame }: Fighter) => attack !== null && ATTACKS[attack].grabs === true && attackPhase(attack, stateFrame) !== 'recovery';

/** Tutuş değdi. Rakip de aynı anda tutmaya çalıştıysa ikisi ayrılır. */
export function seize(fight: Fight, by: 0 | 1): void {
  const { holder, held } = sides(fight, by);
  const config = THROWS[holder.character];
  const { x, facing: away } = holder;
  const attack = holder.attack!;
  const escaped = alsoGrabs(held);
  const goal = x + away * config.to;
  const shift = Math.max(-ARENA.halfWidth, Math.min(ARENA.halfWidth, goal)) - goal;
  enter(holder, 'throw');
  enter(held, 'held');
  for (const f of [holder, held]) f.vx = f.pushVelocity = 0;
  held.thrown = config.kind;
  held.escapes = escaped;
  held.facing = away === 1 ? -1 : 1;
  fight.hold = { by, attack, config, x, away, gap: Math.abs(held.x - x), shift };
  fight.events.push({ type: 'seize', fighter: by });
}

/** Tutulan kurtuldu: ikisi de geri itilir, kimsenin canı azalmaz. */
function part(fight: Fight): void {
  const { by, away } = fight.hold!;
  const { holder, held } = sides(fight, by);
  const { push, stun } = THROW.apart;
  for (const [f, direction] of [[holder, -away], [held, away]] as const) {
    enter(f, 'block');
    f.stun = stun;
    f.pushVelocity = direction * push * (1 - FIGHTER.pushFriction);
  }
  fight.hold = null;
  fight.events.push({ type: 'part', fighter: by, x: (holder.x + held.x) / 2 });
}

/** Rakip sırtüstü yere çarpar. Süre dolup dövüş bittiyse canı azalmaz. */
function land(fight: Fight): void {
  const { by, attack, away } = fight.hold!;
  const { held } = sides(fight, by);
  const { damage, freeze } = ATTACKS[attack];
  enter(held, 'knockdown');
  held.stateFrame = FIGHTER.fallFrames;
  held.hitsTaken = 1;
  fight.hold = null;
  const fighter = by === 0 ? 1 : 0;
  fight.events.push({ type: 'fall', fighter });
  if (fight.over) return;
  held.health = Math.max(0, held.health - damage);
  const ko = held.health === 0;
  fight.freeze = Math.max(fight.freeze, ko ? IMPACT.koFreeze : freeze);
  fight.events.push({ type: 'hit', fighter, attack, blocked: false, ko, combo: 1, direction: away, x: held.x, y: 0.15, height: 0.5 });
}

/** Fırlatmayı bir kare ilerletir. Yerler karelerden hesaplanır; yükseklik ve dönüş animasyonun içindedir. */
export function stepThrow(fight: Fight): void {
  const { hold } = fight;
  if (!hold) return;
  const { holder, held } = sides(fight, hold.by);
  const { config, away } = hold;
  const frame = holder.stateFrame;
  if (held.escapes && frame <= THROW.escape) return part(fight);
  const near = hold.gap + (THROW.hold - hold.gap) * ease(0, THROW.pull, frame);
  holder.x = hold.x + hold.shift * ease(THROW.escape, THROW.land, frame);
  held.x = holder.x + away * (near + (config.to - near) * ease(config.lift, THROW.land, frame));
  if (frame === config.turn) holder.facing = away === 1 ? -1 : 1;
  if (frame === config.lift) fight.events.push({ type: 'throw', fighter: hold.by });
  if (frame >= THROW.land) land(fight);
}
