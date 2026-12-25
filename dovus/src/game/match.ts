import { CHANCE, FINALE_LOCK, FIRST_PAIR, IMPACT, MATCH, type Pair } from './config';
import { createFight, endFight, stepFight, type Fight } from './fight';
import { dropNow, isReady, stagger, startFinale } from './finale';
import { NO_INPUT, type InputFrame } from './input';

/**
 * `entrance` dövüşçülerin sırayla tanıtıldığı bölümdür; yalnızca `introduce` ile başlar.
 * `chance` maçı kazananın Özel'e basması için verilen süre, `finale` yaptığı bitiriştir.
 */
export type MatchPhase = 'entrance' | 'intro' | 'fight' | 'chance' | 'finale' | 'roundEnd' | 'matchEnd';

export interface RoundResult {
  /** Berabere biten rauntta boştur. */
  winner: 0 | 1 | null;
  reason: 'ko' | 'time' | 'finale';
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
  /** Maçı kazanırsa bitiriş yapabilecek taraflar. Bilgisayar yapmaz. */
  finishers: readonly [boolean, boolean];
  /** Kazanan süresi içinde Özel'e bastı; ikisi de hazır olunca bitiriş başlar. */
  called: boolean;
  /** Özel'in önceki karede basılı olup olmadığı. Son vuruştan beri basılı tutulan tuş sayılmaz. */
  holding: boolean;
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
    finishers: [false, false],
    called: false,
    holding: false,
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
  match.called = match.holding = false;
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

/** Maçı kazanan bitiriş yapabilir mi? */
function mayFinish(match: Match): boolean {
  const winner = matchWinner(match);
  return winner !== null && match.finishers[winner];
}

function finishRound(match: Match, reason: 'ko' | 'time', inputs: readonly [InputFrame, InputFrame]): void {
  const { winner } = match.fight;
  match.result = { winner, reason };
  if (winner !== null) match.wins[winner]++;
  if (reason !== 'ko' || !mayFinish(match)) return enter(match, 'roundEnd');
  stagger(match.fight);
  match.holding = inputs[winner!].special;
  enter(match, 'chance');
}

/** Kazananın son sözü beklenir. */
function stepChance(match: Match, { special }: InputFrame): void {
  const { fight } = match;
  // Vuruş donarken basılan sayılmaz; yazı çıkınca basılan hemen hatırlanır.
  if (special && !match.holding && match.phaseFrame >= IMPACT.koFreeze) match.called = true;
  match.holding = special;
  if (match.called) {
    if (match.phaseFrame < IMPACT.koFreeze + CHANCE.notice || !isReady(fight)) return;
    startFinale(fight);
    return enter(match, 'finale');
  }
  if (match.phaseFrame < IMPACT.koFreeze + CHANCE.frames) return;
  dropNow(fight);
  enter(match, 'roundEnd');
  // Vuruşun donması çoktan geçti; düşüş doğrudan ağır çekimle başlar.
  match.phaseFrame = IMPACT.koFreeze;
}

function endFinale(match: Match): void {
  match.result = { winner: match.fight.winner, reason: 'finale' };
  enter(match, 'roundEnd');
  match.phaseFrame = MATCH.roundEndFrames - MATCH.finaleEndFrames;
}

/** Bitirişin geçilebildiği an. */
export const canSkipFinale = ({ phase, phaseFrame }: Match): boolean => phase === 'finale' && phaseFrame >= FINALE_LOCK;

/** Bitirişi keser: rakip olduğu yerden düşer. */
export function skipFinale(match: Match): void {
  if (!canSkipFinale(match)) return;
  dropNow(match.fight);
  endFinale(match);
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
      if (fight.over) return finishRound(match, 'ko', inputs);
      if (match.timeLeft > 0) return;
      endFight(fight);
      finishRound(match, 'time', inputs);
      break;
    case 'chance':
      stepChance(match, inputs[fight.winner!]);
      break;
    case 'finale':
      if (fight.finale!.frame >= fight.finale!.config.end) endFinale(match);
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
