import { CHARACTER_IDS, type CharacterId, type Pair } from '../game/config';
import { ARENA_IDS, type ArenaId } from '../render/arena';

/** Başlayan maç. İki telefonda da aynıdır; odayı kuran belirler. */
export interface Start {
  /** Odadaki kaçıncı maç, 1'den başlar. */
  match: number;
  pair: Pair;
  outfits: readonly [number, number];
  arena: ArenaId;
}

/** Bir telefonun öbürüne söylediği her şey. Her değişiklikte baştan sona yeniden söylenir. */
export interface Side {
  /** Dövüş kurallarının özeti. Farklıysa iki telefon aynı maçı göremez. */
  rules: string;
  pick: CharacterId;
  outfit: number;
  /** Hazır olduğu maç. Hazır değilse 0. */
  ready: number;
  /** Bitirdiği son maç ve sonucu. Karşısı daha görmeden çıkarsa sonuç kaybolmaz. */
  done: { match: number; wins: readonly [number, number] } | null;
  arena: ArenaId;
  start: Start | null;
}

const isCount = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) < 1e6;
const isFighter = (value: unknown): value is CharacterId => CHARACTER_IDS.includes(value as CharacterId);
const isArena = (value: unknown): value is ArenaId => ARENA_IDS.includes(value as ArenaId);
const isTwo = <T>(value: unknown, test: (one: unknown) => one is T): value is [T, T] => Array.isArray(value) && value.length === 2 && value.every(test);

/** Karşıdan geleni denetler; anlaşılmayan söz için null döner. */
export function readSide(value: unknown): Side | null {
  if (typeof value !== 'object' || value === null) return null;
  const { rules, pick, outfit, ready, done, arena, start } = value as Record<keyof Side, unknown>;
  if (typeof rules !== 'string' || !isFighter(pick) || !isCount(outfit) || !isCount(ready) || !isArena(arena)) return null;
  const end = done as Side['done'];
  if (end !== null && !(typeof end === 'object' && isCount(end.match) && isTwo(end.wins, isCount))) return null;
  const go = start as Start | null;
  if (go !== null) {
    if (typeof go !== 'object' || !isCount(go.match) || !isArena(go.arena) || !isTwo(go.outfits, isCount)) return null;
    if (!isTwo(go.pair, isFighter) || go.pair[0] === go.pair[1]) return null;
  }
  return { rules, pick, outfit, ready, done: end, arena, start: go };
}

export interface LobbyEvents {
  /** Durumum değişti; öbür telefona söylenecek. */
  onSay(mine: Side): void;
  onStart(start: Start): void;
}

/** Dövüşçü seçilen oda. Aynı dövüşçüyü ikisi birden seçerse odayı kuranınki geçerlidir. */
export class Lobby {
  mine: Side;
  theirs: Side | null = null;
  /** Öbür telefonda oyunun başka bir sürümü var. */
  different = false;
  /** Bu odada başlayan son maç. */
  private played = 0;

  constructor(
    readonly seat: 0 | 1,
    rules: string,
    private readonly likes: Pair,
    /** Bu telefonda bir dövüşçü için seçilmiş kıyafet. */
    private readonly outfitOf: (id: CharacterId) => number,
    arena: ArenaId,
    private readonly events: LobbyEvents,
  ) {
    this.mine = { rules, pick: likes[0], outfit: outfitOf(likes[0]), ready: 0, done: null, arena, start: null };
    events.onSay(this.mine);
  }

  get ready(): boolean {
    return this.mine.ready > this.played;
  }

  get theirsReady(): boolean {
    return (this.theirs?.ready ?? 0) > this.played;
  }

  /** Sahnede görünecek iki dövüşçü. Karşınınki bilinmiyorsa boş duran bir başkası görünür. */
  get pair(): Pair {
    const { mine, theirs, seat } = this;
    const other = theirs && theirs.pick !== mine.pick ? theirs.pick : CHARACTER_IDS.find((id) => id !== mine.pick)!;
    return seat === 0 ? [mine.pick, other] : [other, mine.pick];
  }

  get outfits(): readonly [number, number] {
    const other = this.theirs && this.theirs.pick !== this.mine.pick ? this.theirs.outfit : 0;
    return this.seat === 0 ? [this.mine.outfit, other] : [other, this.mine.outfit];
  }

  get arena(): ArenaId {
    return this.seat === 0 ? this.mine.arena : (this.theirs?.arena ?? this.mine.arena);
  }

  pick(id: CharacterId): void {
    if (id === this.theirs?.pick) return;
    this.change({ pick: id, outfit: this.outfitOf(id), ready: 0 });
  }

  dress(outfit: number): void {
    this.change({ outfit });
  }

  place(arena: ArenaId): void {
    if (this.seat === 0) this.change({ arena });
  }

  setReady(ready: boolean): void {
    if (ready && this.different) return;
    this.change({ ready: ready ? this.played + 1 : 0 });
    this.begin();
  }

  finish(wins: readonly [number, number]): void {
    this.change({ done: { match: this.played, wins } });
  }

  /** Öbür telefonun durumu geldi. */
  hear(value: unknown): void {
    const theirs = readSide(value);
    this.different = theirs?.rules !== this.mine.rules;
    // Başka sürümün sözleri anlaşılmayabilir.
    if (!theirs) return;
    const entered = this.theirs === null;
    this.theirs = theirs;
    if (this.seat === 0) return this.begin();
    const { start } = theirs;
    if (start && start.match > this.played) {
      this.played = start.match;
      // Odaya yeni girildiyse önceki maçlar yalnızca sayılır.
      if (!entered) {
        this.change({ pick: start.pair[1], outfit: start.outfits[1] });
        return this.events.onStart(start);
      }
    }
    if (theirs.pick === this.mine.pick) {
      const free = [...this.likes, ...CHARACTER_IDS].find((id) => id !== theirs.pick)!;
      this.change({ pick: free, outfit: this.outfitOf(free), ready: 0 });
    }
  }

  /** İkisi de hazırsa odayı kuran maçı başlatır. */
  private begin(): void {
    const { mine, theirs, seat } = this;
    if (seat === 1 || !theirs || this.different || !this.ready || !this.theirsReady || mine.pick === theirs.pick) return;
    const start: Start = { match: ++this.played, pair: this.pair, outfits: this.outfits, arena: mine.arena };
    this.change({ start });
    this.events.onStart(start);
  }

  private change(part: Partial<Side>): void {
    this.mine = { ...this.mine, ...part };
    this.events.onSay(this.mine);
  }

  /** Çıkanın yerine başkası gelebilir. */
  forget(): void {
    this.theirs = null;
    this.different = false;
  }
}
