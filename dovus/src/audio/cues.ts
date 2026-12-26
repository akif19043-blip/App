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
  | 'wind'
  | 'thunder'
  | 'snap'
  | 'skid'
  | 'bloom'
  | 'flare'
  | 'curtain'
  | 'stoke'
  | 'erupt'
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
  grab: ['swing', 0.35],
  ember: ['ember', 0.8],
  knee: ['flare', 0.75],
  uppercut: ['flare', 0.7],
  firewall: ['curtain', 0.8],
  pillar: ['stoke', 0.8],
  gale: ['gale', 0.8],
  pull: ['wind', 0.9],
  drift: ['gale', 0.55],
  twister: ['wind', 0.7],
  whirlkick: ['swingHeavy', 0.6],
  tide: ['tide', 0.8],
  whip: ['tide', 0.55],
  backwash: ['tide', 0.45],
  whirlpool: ['tide', 0.5],
  swell: ['swingHeavy', 0.6],
  quake: ['quake', 0.9],
  charge: ['swingHeavy', 0.6],
  stoneskin: ['erupt', 0.4],
  rampart: ['quake', 0.75],
  anvil: ['swingHeavy', 0.7],
  bolt: ['bolt', 0.7],
  blink: ['bolt', 0.45],
  snare: ['bolt', 0.4],
  skybolt: ['bolt', 0.5],
  flurry: ['swing', 0.45],
  spark: ['bolt', 0.5],
  frost: ['frost', 0.75],
  spikes: ['frost', 0.7],
  glass: ['frost', 0.45],
  snow: ['wind', 0.6],
  icepalm: ['swingHeavy', 0.5],
};

const HIT: Record<AttackId, [SoundName, number]> = {
  punch: ['hit', 0.75],
  hook: ['hit', 0.9],
  kick: ['heavy', 0.85],
  lowKick: ['hit', 0.85],
  airKick: ['heavy', 0.8],
  finisher: ['heavy', 1],
  grab: ['heavy', 0.9],
  ember: ['blast', 1],
  knee: ['heavy', 1],
  uppercut: ['blast', 0.8],
  firewall: ['blast', 0.6],
  pillar: ['blast', 0.9],
  gale: ['blast', 0.9],
  pull: ['hit', 0.8],
  drift: ['hit', 0.7],
  twister: ['heavy', 0.7],
  whirlkick: ['heavy', 0.95],
  tide: ['splash', 0.9],
  whip: ['splash', 0.8],
  backwash: ['splash', 0.6],
  whirlpool: ['splash', 0.8],
  swell: ['splash', 0.9],
  quake: ['blast', 1],
  charge: ['heavy', 1],
  stoneskin: ['heavy', 0.8],
  rampart: ['blast', 0.7],
  anvil: ['blast', 0.8],
  bolt: ['zap', 0.9],
  blink: ['zap', 0.6],
  snare: ['zap', 1],
  skybolt: ['zap', 0.7],
  flurry: ['hit', 0.85],
  spark: ['zap', 0.9],
  frost: ['shatter', 0.9],
  spikes: ['shatter', 0.8],
  glass: ['heavy', 0.9],
  snow: ['frost', 0.6],
  icepalm: ['shatter', 0.75],
};

const MOMENT: Record<FinaleMoment, [SoundName, number][]> = {
  slam: [['blast', 1]],
  clap: [['clap', 1]],
  gust: [['gale', 0.9]],
  halt: [['swing', 0.6]],
  rise: [['tide', 1]],
  hit: [['splash', 1]],
  turn: [['tide', 0.6]],
  stomp: [['quake', 1]],
  bloom: [['bloom', 0.8]],
  dash: [['bolt', 1]],
  one: [['click', 0.7]],
  two: [['click', 0.7]],
  three: [['click', 0.7]],
  strike: [['thunder', 1], ['zap', 0.8]],
  snap: [['snap', 1], ['frost', 0.7]],
  slip: [['skid', 0.8]],
  glide: [['swing', 0.5]],
};

/** Bitiriş boyunca süren ses: `every` karede bir yeniden başlar; parçalar birbirine karışır. */
function humming({ frame, config }: Finale): [SoundName, number] | null {
  const every = (from: number, to: number, step: number) => frame >= from && frame < to && (frame - from) % step === 0;
  if (config.kind === 'hotAir' && every(config.slam + 4, config.clap - 20, 54)) return ['flames', 0.75];
  if (config.kind === 'whirl' && every(config.gust + 8, config.halt - 22, 42)) return ['wind', 0.75];
  if (config.kind === 'rink' && every(config.slip + 36, config.drop - 10, 36)) return ['skid', 0.6];
  return null;
}

const MOVE: Record<'jump' | 'land' | 'fall' | 'dash' | 'seize' | 'throw' | 'part' | 'stopped' | 'reflected' | 'absorbed' | 'crumbled' | 'blink' | 'countered', [SoundName, number]> = {
  jump: ['jump', 0.3],
  land: ['land', 0.5],
  fall: ['fall', 0.8],
  dash: ['jump', 0.4],
  seize: ['hit', 0.45],
  throw: ['swingHeavy', 0.6],
  part: ['block', 0.8],
  stopped: ['clap', 0.6],
  reflected: ['splash', 0.9],
  absorbed: ['clap', 0.9],
  crumbled: ['erupt', 0.7],
  blink: ['zap', 0.45],
  countered: ['shatter', 1],
};
/** Yerden fışkıranın sesi. */
const ERUPT: Partial<Record<AttackId, [SoundName, number]>> = {
  pillar: ['erupt', 0.9],
  twister: ['gale', 0.9],
  whirlpool: ['tide', 0.7],
  snare: ['click', 0.8],
  skybolt: ['thunder', 0.75],
  snow: ['gale', 0.45],
};

function eventSounds(event: FightEvent): [SoundName, number][] {
  switch (event.type) {
    case 'attack':
      return [ATTACK[event.attack]];
    case 'hit': {
      const contact: [SoundName, number] = event.blocked ? ['block', 0.7] : HIT[event.attack];
      return event.ko ? [contact, ['ko', 1]] : [contact];
    }
    case 'finale':
      return MOMENT[event.moment];
    case 'erupt':
      return [ERUPT[event.attack]!];
    default:
      return [MOVE[event.type]];
  }
}

/** Maçın son adımında çalınacak sesler. */
export function cuesFor(match: Match): Cue[] {
  const { fight, phase, phaseFrame, result } = match;
  const cues = fight.events.flatMap((event) => {
    const x = 'x' in event ? event.x : fight.fighters[event.fighter].x;
    return eventSounds(event).map(([sound, volume]): Cue => ({ sound, volume, pan: (x / ARENA.halfWidth) * 0.6 }));
  });
  const { finale } = fight;
  const hum = finale && humming(finale);
  if (hum) cues.push({ sound: hum[0], volume: hum[1], pan: (fight.fighters[1 - finale.by].x / ARENA.halfWidth) * 0.6 });
  const started = phase === 'fight' && phaseFrame === 0;
  const timeUp = phase === 'roundEnd' && phaseFrame === 0 && result?.reason === 'time';
  if (started || timeUp) cues.push({ sound: 'bell', volume: 0.5, pan: 0 });
  return cues;
}
