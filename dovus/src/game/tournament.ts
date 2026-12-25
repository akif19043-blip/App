import { CHARACTER_IDS, TOURNAMENT, type CharacterId, type Level } from './config';

/** Bir dövüşçüyle öbür 5'inin sırayla yenildiği turnuva. Kaybeden aynı rakiple yeniden dövüşür. */
export interface Tournament {
  fighter: CharacterId;
  /** Rakipler, geliş sırasıyla. */
  rivals: readonly CharacterId[];
  /** Kaçı yenildi? Hepsi yenilince turnuva biter. */
  beaten: number;
}

/** Rakiplerin sırası her turnuvada karışır; zorlukları karışmaz. */
export function createTournament(fighter: CharacterId, random: () => number = Math.random): Tournament {
  const rivals = CHARACTER_IDS.filter((id) => id !== fighter);
  for (let i = rivals.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [rivals[i], rivals[j]] = [rivals[j], rivals[i]];
  }
  return { fighter, rivals, beaten: 0 };
}

export const isWon = ({ rivals, beaten }: Tournament): boolean => beaten >= rivals.length;

/** Sıradaki rakip ve zorluğu. Turnuva bittiyse son rakiptir. */
export function nextRival({ rivals, beaten }: Tournament): { id: CharacterId; level: Level } {
  const at = Math.min(beaten, rivals.length - 1);
  return { id: rivals[at], level: TOURNAMENT[at] };
}

/** Maç bitti. Kazanan sıradaki rakibe geçer, kaybeden olduğu yerde kalır. */
export function record(tournament: Tournament, won: boolean): Tournament {
  return won && !isWon(tournament) ? { ...tournament, beaten: tournament.beaten + 1 } : tournament;
}

/** Kayıttan okur; bozuksa turnuva yok sayılır. */
export function readTournament(value: unknown): Tournament | null {
  const { fighter, rivals, beaten } = (value ?? {}) as Partial<Record<keyof Tournament, unknown>>;
  if (!CHARACTER_IDS.includes(fighter as CharacterId) || !Array.isArray(rivals)) return null;
  const all = new Set([fighter, ...rivals]);
  const complete = rivals.length === TOURNAMENT.length && all.size === CHARACTER_IDS.length && CHARACTER_IDS.every((id) => all.has(id));
  if (!complete || !Number.isInteger(beaten) || (beaten as number) < 0 || (beaten as number) > rivals.length) return null;
  return { fighter: fighter as CharacterId, rivals: rivals as CharacterId[], beaten: beaten as number };
}
