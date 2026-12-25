import { ARENA, type AttackId } from '../game/config';
import type { FightEvent } from '../game/fight';
import type { Finale, FinaleMoment } from '../game/finale';
import type { Match } from '../game/match';

export type SoundName =
  | 'swing'
  | 'swingHeavy'
  | 'ember'
  | 'gale'
  | 'tide'
  | 'quake'
  | 'bolt'
  | 'frost'
  | 'hit'
  | 'heavy'
  | 'blast'
  | 'splash'
  | 'zap'
  | 'shatter'
  | 'click'
  | 'block'
  | 'jump'
  | 'land'
  | 'fall'
  | 'flames'
  | 'clap'
  | 'bell'
  | 'ko';

export interface Cue {
  sound: SoundName;
  /** 0 ile 1 arası. */
  volume: number;
  /** -1 sol, 1 sağ. */
  pan: number;
}

const ATTACK: Record<AttackId, [SoundName, number]> = {
  punch: ['swing', 0.35],
  hook: ['swing', 0.4],
  kick: ['swingHeavy', 0.45],
  lowKick: ['swing', 0.4],
  airKick: ['swingHeavy', 0.45],
  finisher: ['swingHeavy', 0.6],
  ember: ['ember', 0.8],
  gale: ['gale', 0.8],
  tide: ['tide', 0.8],
  quake: ['quake', 0.9],
  bolt: ['bolt', 0.7],
  frost: ['frost', 0.75],
};

const HIT: Record<AttackId, [SoundName, number]> = {
  punch: ['hit', 0.75],
  hook: ['hit', 0.9],
  kick: ['heavy', 0.85],
  lowKick: ['hit', 0.85],
  airKick: ['heavy', 0.8],
  finisher: ['heavy', 1],
  ember: ['blast', 1],
  gale: ['blast', 0.9],
  tide: ['splash', 0.9],
  quake: ['blast', 1],
  bolt: ['zap', 0.9],
  frost: ['shatter', 0.9],
};

const MOMENT: Record<FinaleMoment, [SoundName, number]> = { slam: ['blast', 1], clap: ['clap', 1] };
/** Yanan halkanın sesi bu kadar karede bir yeniden başlar; parçalar birbirine karışır. */
const FLAMES_EVERY = 54;

const burns = ({ frame, config }: Finale) =>
  frame >= config.slam && frame < config.clap - 20 && (frame - config.slam - 4) % FLAMES_EVERY === 0;

const MOVE = { jump: 0.3, land: 0.5, fall: 0.8 } as const;

function eventSounds(event: FightEvent): [SoundName, number][] {
  switch (event.type) {
    case 'attack':
      return [ATTACK[event.attack]];
    case 'hit': {
      const contact: [SoundName, number] = event.blocked ? ['block', 0.7] : HIT[event.attack];
      return event.ko ? [contact, ['ko', 1]] : [contact];
    }
    case 'finale':
      return [MOMENT[event.moment]];
    default:
      return [[event.type, MOVE[event.type]]];
  }
}

/** Maçın son adımında çalınacak sesler. */
export function cuesFor(match: Match): Cue[] {
  const { fight, phase, phaseFrame, result } = match;
  const cues = fight.events.flatMap((event) => {
    const x = event.type === 'hit' ? event.x : fight.fighters[event.fighter].x;
    return eventSounds(event).map(([sound, volume]): Cue => ({ sound, volume, pan: (x / ARENA.halfWidth) * 0.6 }));
  });
  const { finale } = fight;
  if (finale && burns(finale)) cues.push({ sound: 'flames', volume: 0.75, pan: (fight.fighters[1 - finale.by].x / ARENA.halfWidth) * 0.6 });
  const started = phase === 'fight' && phaseFrame === 0;
  const timeUp = phase === 'roundEnd' && phaseFrame === 0 && result?.reason === 'time';
  if (started || timeUp) cues.push({ sound: 'bell', volume: 0.5, pan: 0 });
  return cues;
}
