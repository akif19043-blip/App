import { ARENA, BODY } from './config';
import { hitbox, hurtbox, overlaps } from './boxes';
import { createFighter, stepFighter, takeHit, type Fighter } from './fighter';
import { NO_INPUT, type InputFrame } from './input';

export interface Fight {
  fighters: [Fighter, Fighter];
  /** Birinin canı bitti; artık girdi alınmaz. */
  over: boolean;
}

export function createFight(): Fight {
  return {
    fighters: [createFighter(-ARENA.startX, 1), createFighter(ARENA.startX, -1)],
    over: false,
  };
}

/** İç içe geçen karakterleri ayırır. Duvardaki karakterin payını diğeri üstlenir. */
function separate(a: Fighter, b: Fighter): void {
  const boxA = hurtbox(a);
  const boxB = hurtbox(b);
  if (!boxA || !boxB || !overlaps(boxA, boxB)) return;

  const aIsLeft = a.x < b.x || (a.x === b.x && a.facing === 1);
  const [left, right] = aIsLeft ? [a, b] : [b, a];
  const overlap = BODY.halfWidth * 2 - (right.x - left.x);
  const shift = Math.min(overlap, ARENA.maxSeparation) / 2;
  left.x -= shift;
  right.x += shift;

  const wall = ARENA.halfWidth;
  if (left.x < -wall) {
    right.x += -wall - left.x;
    left.x = -wall;
  }
  if (right.x > wall) {
    left.x -= right.x - wall;
    right.x = wall;
  }
}

function lands(attacker: Fighter, defender: Fighter): boolean {
  if (attacker.attackHasHit) return false;
  const attackBox = hitbox(attacker);
  const targetBox = hurtbox(defender);
  return attackBox !== null && targetBox !== null && overlaps(attackBox, targetBox);
}

/** Dövüşü bir kare (1/60 sn) ilerletir. */
export function stepFight(fight: Fight, inputs: readonly [InputFrame, InputFrame]): void {
  const [a, b] = fight.fighters;

  stepFighter(a, { input: fight.over ? NO_INPUT : inputs[0], opponent: b, hasWon: fight.over });
  stepFighter(b, { input: fight.over ? NO_INPUT : inputs[1], opponent: a, hasWon: fight.over });
  separate(a, b);

  // İki vuruş da uygulanmadan önce hesaplanır; aynı karede ikisi de değebilir.
  const attackA = lands(a, b) ? a.attack : null;
  const attackB = lands(b, a) ? b.attack : null;
  if (attackA) a.attackHasHit = true;
  if (attackB) b.attackHasHit = true;
  const directionA = a.facing;
  const directionB = b.facing;
  if (attackA) takeHit(b, attackA, directionA);
  if (attackB) takeHit(a, attackB, directionB);

  if (a.health === 0 || b.health === 0) fight.over = true;
}
