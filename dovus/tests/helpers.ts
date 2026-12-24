import { createFight, stepFight, type Fight } from '../src/game/fight';
import { NO_INPUT, type Button, type InputFrame } from '../src/game/input';

export function press(...buttons: Button[]): InputFrame {
  const frame = { ...NO_INPUT };
  for (const button of buttons) frame[button] = true;
  return frame;
}

/** Karakterleri ortada, aralarında `distance` kadar mesafeyle başlatır. */
export function fightAt(distance: number): Fight {
  const fight = createFight();
  fight.fighters[0].x = -distance / 2;
  fight.fighters[1].x = distance / 2;
  return fight;
}

/** `frames` kare oynatır. Vuruşta donulan kareler sayılmaz; saldırı süreleri onlardan etkilenmez. */
export function run(fight: Fight, frames: number, a: Button[] = [], b: Button[] = []): void {
  for (let i = 0; i < frames; i++) {
    do stepFight(fight, [press(...a), press(...b)]);
    while (fight.frozen);
  }
}
