import { ATTACKS, FIGHTER, type AttackId, type CharacterId } from '../src/game/config';
import { createFight, type Fight, type FightEvent } from '../src/game/fight';
import type { Button } from '../src/game/input';
import { run } from './helpers';

export const FULL = FIGHTER.maxHealth;
export const total = (id: AttackId) => ATTACKS[id].startup + ATTACKS[id].active + ATTACKS[id].recovery;

/** Özeli dolu iki dövüşçü; `side` 1 ise `who` sağdadır. */
export function duel(who: CharacterId, distance: number, rival: CharacterId = 'derya', side: 0 | 1 = 0): Fight {
  const fight = createFight(side === 0 ? [who, rival] : [rival, who]);
  fight.fighters.forEach((f, i) => Object.assign(f, { specialWait: 0, x: (i - 0.5) * distance }));
  return fight;
}

/** Soldaki `buttons` ile gücünü yapar, rakip her karede `answer(kare)` tuşlarına basar. Olanları verir. */
export function play(fight: Fight, buttons: Button[], frames: number, answer: (frame: number) => Button[] = () => []): FightEvent[] {
  const seen: FightEvent[] = [];
  for (let i = 0; i < frames; i++) {
    run(fight, 1, i === 0 ? buttons : [], answer(i));
    seen.push(...fight.events);
  }
  return seen;
}

/** Sağdaki rakibin kaybettiği can. */
export const lost = (fight: Fight) => FULL - fight.fighters[1].health;
