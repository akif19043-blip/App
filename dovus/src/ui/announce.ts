import { CHANCE, IMPACT, MATCH, SPECIAL } from '../game/config';
import { matchWinner, type Match } from '../game/match';
import { SLOW_END } from '../render/cinema';
import { ROSTER } from './roster';

export const nameOf = (match: Match, side: 0 | 1): string => ROSTER[match.characters[side]].name;

/** "1. Raunt" yazısından "Dövüş!" yazısına geçilen kare. */
const FIGHT_CALL = 70;
/** "K.O." veya "Süre bitti" yazısından kazananın adına geçilen kare. */
const WINNER_CALL = 90;
/** "K.O." yazısı düşüşü kapatmasın diye ağır çekimin bitmesini bekler ve bu kadar durur. */
const KO_LINGER = 65;
/** "Dövüş!" yazısı raunt başladıktan sonra bu kadar kare daha durur. */
const FIGHT_LINGER = 20;
/** Bitirişin adı bu kadar kare görünür. */
const FINALE_CALL = 80;

/** Ekranın ortasında yazacak söz. Yazı yoksa null. `mine`: internetten maçta bu telefonun tarafı. */
export function announcement(match: Match, mine: 0 | 1 | null = null): string | null {
  const { phase, phaseFrame, round, wins, result } = match;
  switch (phase) {
    case 'entrance':
      return null;
    case 'intro': {
      if (phaseFrame >= FIGHT_CALL) return 'Dövüş!';
      const last = wins.every((count) => count === MATCH.winsNeeded - 1);
      return last ? 'Son raunt' : `${round}. raunt`;
    }
    case 'fight':
      return phaseFrame < FIGHT_LINGER ? 'Dövüş!' : null;
    case 'chance': {
      // Hemen basılsa da yazı okunacak kadar durur.
      if (phaseFrame < IMPACT.koFreeze || (match.called && phaseFrame >= IMPACT.koFreeze + CHANCE.notice)) return null;
      if (mine !== null) return result!.winner === mine ? 'Son söz senin!' : `Son söz onun: ${nameOf(match, result!.winner!)}`;
      // İki kişilik oyunda "senin" kime dendiği belli olsun.
      const both = match.finishers.every(Boolean);
      return both ? `Son söz senin, ${nameOf(match, result!.winner!)}!` : 'Son söz senin!';
    }
    case 'finale':
      return phaseFrame < FINALE_CALL ? ROSTER[match.characters[result!.winner!]].finale : null;
    case 'roundEnd':
      if (!result) return null;
      if (result.reason === 'finale') return `${nameOf(match, result.winner!)} kazandı`;
      if (result.reason === 'ko') {
        if (phaseFrame < SLOW_END) return null;
        if (phaseFrame < SLOW_END + KO_LINGER) return 'K.O.';
      } else if (phaseFrame < WINNER_CALL) return 'Süre bitti';
      return result.winner === null ? 'Berabere' : `${nameOf(match, result.winner)} kazandı`;
    case 'matchEnd':
      return null;
  }
}

/** Son söz için kalan sürenin payı, 1'den 0'a. Beklenmiyorsa null. */
export function chanceLeft({ phase, phaseFrame, called }: Match): number | null {
  if (phase !== 'chance' || called) return null;
  return Math.min(1, 1 - (phaseFrame - IMPACT.koFreeze) / CHANCE.frames);
}

/** Özel tuşunun dolduğu kısım, 0 ile 1 arası. Son söz beklenirken kazananınki doludur. */
export function charge(match: Match, side: 0 | 1): number {
  if (match.phase === 'chance' && match.result?.winner === side) return 1;
  return 1 - match.fight.fighters[side].specialWait / SPECIAL.cooldown;
}

/** Raunt değişirken ekranın kararması, 0 ile 1 arası. Karakterlerin yer değiştirmesini gizler. */
export function curtain(match: Match): number {
  const { phase, phaseFrame, presented } = match;
  const fade = 16;
  // Tanıtımdan sonra kamera açılarak dövüşe geçer; kararmaya gerek yok.
  if (phase === 'intro' && !presented) return Math.max(0, 1 - phaseFrame / fade);
  if (phase !== 'roundEnd' || matchWinner(match) !== null) return 0;
  return Math.max(0, 1 - (MATCH.roundEndFrames - phaseFrame) / fade);
}

/** Kalan saniye. Son kareye kadar 0 göstermez. */
export function secondsLeft(match: Match): number {
  return Math.ceil(match.timeLeft / 60);
}
