import { FIRST_PAIR, MATCH, type Pair } from './config';
import { createFight, endFight, stepFight, type Fight } from './fight';
import { NO_INPUT, type InputFrame } from './input';

/** `entrance` dövüşçülerin sırayla tanıtıldığı bölümdür; yalnızca `introduce` ile başlar. */
export type MatchPhase = 'entrance' | 'intro' | 'fight' | 'roundEnd' | 'matchEnd';

export interface RoundResult {
  /** Berabere biten rauntta boştur. */
  winner: 0 | 1 | null;
  reason: 'ko' | 'time';
}

export interface Match {
  /** Raunt değişse de aynı nesnedir; çizim onu izler. */
  readonly fight: Fight;
  characters: Pair;
  phase: MatchPhase;
  /** Bu bölümde geçen kare sayısı. */
  phaseFrame: number;
  round: number;
  wins: [number, number];
  /** Rauntta kalan kare. */
  timeLeft: number;
  /** Son biten rauntun sonucu. */
  result: RoundResult | null;
  /** Bu rauntta önce dövüşçüler tanıtıldı mı? */
  presented: boolean;
}

export function createMatch(characters: Pair = FIRST_PAIR): Match {
  return {
    fight: createFight(characters),
    characters,
    phase: 'intro',
    phaseFrame: 0,
    round: 1,
    wins: [0, 0],
    timeLeft: MATCH.roundFrames,
    result: null,
    presented: false,
  };
}

function enter(match: Match, phase: MatchPhase): void {
  match.phase = phase;
  match.phaseFrame = 0;
}

function startRound(match: Match): void {
  Object.assign(match.fight, createFight(match.characters));
  match.timeLeft = MATCH.roundFrames;
  match.result = null;
  match.presented = false;
  enter(match, 'intro');
}

/** Maçı ilk rauntun başına döndürür; istenirse dövüşçüler de değişir. */
export function resetMatch(match: Match, characters: Pair = match.characters): void {
  match.characters = characters;
  match.round = 1;
  match.wins = [0, 0];
  startRound(match);
}

/** Maç başlamadan dövüşçüleri tanıtır. */
export function introduce(match: Match): void {
  match.presented = true;
  enter(match, 'entrance');
}

/** Tanıtımı keser. */
export function skipEntrance(match: Match): void {
  if (match.phase === 'entrance') enter(match, 'intro');
}

/** Sırası gelip tanıtılan dövüşçü. */
export function introduced(match: Match): 0 | 1 | null {
  if (match.phase !== 'entrance') return null;
  return match.phaseFrame < MATCH.entranceFrames ? 0 : 1;
}

export function matchWinner(match: Match): 0 | 1 | null {
  if (match.wins[0] >= MATCH.winsNeeded) return 0;
  return match.wins[1] >= MATCH.winsNeeded ? 1 : null;
}

function finishRound(match: Match, reason: RoundResult['reason']): void {
  const { winner } = match.fight;
  match.result = { winner, reason };
  if (winner !== null) match.wins[winner]++;
  enter(match, 'roundEnd');
}

const IDLE = [NO_INPUT, NO_INPUT] as const;

/** Maçı bir kare (1/60 sn) ilerletir. */
export function stepMatch(match: Match, inputs: readonly [InputFrame, InputFrame]): void {
  const { fight } = match;
  match.phaseFrame++;
  stepFight(fight, match.phase === 'fight' ? inputs : IDLE);

  switch (match.phase) {
    case 'entrance':
      if (match.phaseFrame >= 2 * MATCH.entranceFrames) enter(match, 'intro');
      break;
    case 'intro':
      if (match.phaseFrame >= MATCH.introFrames) enter(match, 'fight');
      break;
    case 'fight':
      match.timeLeft--;
      if (fight.over) return finishRound(match, 'ko');
      if (match.timeLeft > 0) return;
      endFight(fight);
      finishRound(match, 'time');
      break;
    case 'roundEnd':
      if (match.phaseFrame < MATCH.roundEndFrames) return;
      if (matchWinner(match) !== null) return enter(match, 'matchEnd');
      // Berabere biten raunt kimseye yazılmaz ve tekrar oynanır.
      if (match.result?.winner !== null) match.round++;
      startRound(match);
      break;
    case 'matchEnd':
      break;
  }
}
