import { MATCH } from '../game/config';
import { matchWinner, type Match } from '../game/match';
import { ROSTER } from './roster';

export const nameOf = (match: Match, side: 0 | 1): string => ROSTER[match.characters[side]].name;

/** "1. Raunt" yazısından "Dövüş!" yazısına geçilen kare. */
const FIGHT_CALL = 70;
/** "K.O." yazısından kazananın adına geçilen kare. */
const WINNER_CALL = 90;
/** "Dövüş!" yazısı raunt başladıktan sonra bu kadar kare daha durur. */
const FIGHT_LINGER = 20;

/** Ekranın ortasında yazacak söz. Yazı yoksa null. */
export function announcement(match: Match): string | null {
  const { phase, phaseFrame, round, wins, result } = match;
  switch (phase) {
    case 'intro': {
      if (phaseFrame >= FIGHT_CALL) return 'Dövüş!';
      const last = wins.every((count) => count === MATCH.winsNeeded - 1);
      return last ? 'Son raunt' : `${round}. raunt`;
    }
    case 'fight':
      return phaseFrame < FIGHT_LINGER ? 'Dövüş!' : null;
    case 'roundEnd':
      if (!result) return null;
      if (phaseFrame < WINNER_CALL) return result.reason === 'ko' ? 'K.O.' : 'Süre bitti';
      return result.winner === null ? 'Berabere' : `${nameOf(match, result.winner)} kazandı`;
    case 'matchEnd':
      return null;
  }
}

/** Raunt değişirken ekranın kararması, 0 ile 1 arası. Karakterlerin yer değiştirmesini gizler. */
export function curtain(match: Match): number {
  const { phase, phaseFrame } = match;
  const fade = 16;
  if (phase === 'intro') return Math.max(0, 1 - phaseFrame / fade);
  if (phase !== 'roundEnd' || matchWinner(match) !== null) return 0;
  return Math.max(0, 1 - (MATCH.roundEndFrames - phaseFrame) / fade);
}

/** Kalan saniye. Son kareye kadar 0 göstermez. */
export function secondsLeft(match: Match): number {
  return Math.ceil(match.timeLeft / 60);
}
