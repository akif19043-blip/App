import { ATTACKS, CHARACTERS, IMPACT } from '../game/config';
import type { Fighter } from '../game/fighter';
import { landing } from '../game/finale';
import type { Match } from '../game/match';

/**
 * Maçın film gibi görünen anları. Hepsi maçın o anki karesinden hesaplanır; dövüşü değiştirmez.
 * Ağır çekim dövüş bittikten sonra olur: adımlar aynıdır, yalnızca daha seyrek işletilir.
 */

/** Raundu bitiren vuruşun donması geçince düşüş bu kadar adım ağır çekimde görünür. */
const SLOW_STEPS = 21;
/** Ağır çekimde oyunun hızı. 21 adım bu hızda 1 saniye sürer. */
const SLOW_PACE = 0.35;
/** Ağır çekimin bittiği kare. "K.O." yazısı bunu bekler. */
export const SLOW_END = IMPACT.koFreeze + SLOW_STEPS;
/** K.O. yakın planına girme ve ondan çıkma süresi. */
const KO_IN = 30;
const KO_OUT = 34;
/** Özel harekette yaklaşmanın ve uzaklaşmanın hazırlık süresindeki payı. Vuruş çıkarken görüntü normaldir. */
const SPECIAL_IN = 0.35;
const SPECIAL_OUT = 0.6;

/** Kazananın Özel'e basması beklenirken yaklaşma ve kararmanın gücü, buna ulaşma süresi. */
const CHANCE_WEIGHT = 0.5;
const CHANCE_IN = 40;
/** Bitirişte arka planın bütünüyle kararma süresi. */
const DARK_IN = 30;
/** Bitirişte düşenin yere değişi, bundan önce ve sonra bu kadar kare ağır çekimde görünür. */
const FINALE_SLOW = { before: 7, after: 8, pace: 0.4 };

export interface Shot {
  /** Yakın planın gücü, 0 ile 1 arası. */
  weight: number;
  /** Yaklaşılan dövüşçüler. */
  on: readonly (0 | 1)[];
  /** `special` iken rakip de ekranda kalır, `finale` ikisini ortalar ve havadakinin üstünde boşluk bırakmaz. */
  kind: 'ko' | 'special' | 'finale';
}

const smooth = (t: number) => {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
};

const byKo = ({ phase, result }: Match) => phase === 'roundEnd' && result?.reason === 'ko';

/** Bitirişin o anki karesi; bitiriş yoksa null. */
const performing = ({ fight }: Match) => (fight.finale && fight.finale.frame >= 0 ? fight.finale : null);

/** Oyunun akış hızı. 1 olağan hızdır. */
export function pace(match: Match): number {
  const { phaseFrame } = match;
  const finale = performing(match);
  if (finale) {
    const landed = landing(finale.config);
    // Su, rakibi usulca bırakır.
    if (landed === null || finale.config.kind === 'ebb') return 1;
    const since = finale.frame - landed;
    return since >= -FINALE_SLOW.before && since < FINALE_SLOW.after ? FINALE_SLOW.pace : 1;
  }
  return byKo(match) && phaseFrame >= IMPACT.koFreeze && phaseFrame < SLOW_END ? SLOW_PACE : 1;
}

const isGathering = (f: Fighter) => f.attack === CHARACTERS[f.character].special && f.stateFrame <= ATTACKS[f.attack].startup;

/** Özel hareketin hazırlığında 0'dan 1'e çıkıp vuruştan önce 0'a iner. */
function gathering(f: Fighter, alpha: number): number {
  if (!isGathering(f)) return 0;
  const done = (f.stateFrame + alpha) / ATTACKS[f.attack!].startup;
  return Math.min(smooth(done / SPECIAL_IN), smooth((1 - done) / (1 - SPECIAL_OUT)));
}

/** Son söz beklenirken 0'dan yarıya çıkar. */
const waiting = ({ phase, phaseFrame }: Match, alpha: number) =>
  phase === 'chance' ? CHANCE_WEIGHT * smooth((phaseFrame + alpha - IMPACT.koFreeze) / CHANCE_IN) : 0;

/** Özel hareket başlarken ve bitirişte arka planın kararması, 0 ile 1 arası. */
export function dusk(match: Match, alpha: number): number {
  const { fight, phase } = match;
  if (phase === 'chance') return waiting(match, alpha);
  const finale = performing(match);
  if (finale) {
    const [first, second] = finale.config.dawn;
    const at = finale.frame + alpha;
    const dark = CHANCE_WEIGHT + (1 - CHANCE_WEIGHT) * smooth(at / DARK_IN);
    return Math.max(0, dark - 0.5 * smooth((at - first) / 8) - 0.5 * smooth((at - second) / 40));
  }
  // Donmuş karede hiçbir şey ilerlemez.
  const at = fight.frozen ? 1 : alpha;
  return Math.max(...fight.fighters.map((f) => gathering(f, at)));
}

/** Kameranın o an yaklaşacağı yer. Yakın plan yoksa null. */
export function closeUp(match: Match, alpha: number): Shot | null {
  const { fight, phaseFrame } = match;
  const both = [0, 1] as const;
  if (match.phase === 'chance') {
    const weight = waiting(match, alpha);
    return weight > 0 ? { weight, on: both, kind: 'finale' } : null;
  }
  const finale = performing(match);
  if (finale) {
    const at = finale.frame + alpha;
    const weight = Math.min(CHANCE_WEIGHT + (1 - CHANCE_WEIGHT) * smooth(at / 20), smooth((finale.config.end + KO_OUT - at) / KO_OUT));
    return weight > 0 ? { weight, on: both, kind: 'finale' } : null;
  }
  if (byKo(match)) {
    const at = phaseFrame + alpha;
    const weight = Math.min(smooth(at / KO_IN), smooth((SLOW_END + KO_OUT - at) / KO_OUT));
    return weight > 0 ? { weight, on: both.filter((i) => fight.fighters[i].health === 0), kind: 'ko' } : null;
  }
  const weight = dusk(match, alpha);
  return weight > 0 ? { weight, on: both.filter((i) => isGathering(fight.fighters[i])), kind: 'special' } : null;
}
