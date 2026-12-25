import type { InputFrame } from '../game/input';
import { matchWinner, stepMatch, type Match } from '../game/match';
import { NO_INPUT } from '../game/input';
import type { Pair } from '../game/config';
import type { ArenaId } from '../render/arena';
import { Echo } from './echo';
import { Link } from './link';
import { Lobby, type Start } from './lobby';
import { pack, unpack } from './packet';
import { Rollback } from './rollback';

declare const __RULES__: string;

/** Karşıdan bu kadar süre haber gelmezse maç biter (ms). */
export const PATIENCE = 10_000;
/** Kısa takılmalarda yazı yanıp sönmesin (ms). */
const NOTICE = 500;

/** Odanın bitme sebebi. */
export type End = 'missing' | 'full' | 'offline' | 'left' | 'lost' | 'broken';

export interface OnlineEvents {
  /** Odada bir şey değişti; açık ekran yenilensin. */
  onChange(): void;
  onStart(start: Start): void;
  /** Oda bitti. */
  onEnd(end: End): void;
}

/** Seçim ekranının başlangıçta gösterecekleri. */
export interface Likes {
  pair: Pair;
  outfits: Record<Pair[number], number>;
  arena: ArenaId;
}

/** Bir arkadaşla açılan oda: kurulması, dövüşçü seçimi ve maçlar. */
export class Online {
  code: string | null = null;
  lobby: Lobby | null = null;
  /** Öbür telefon şu an bağlı mı? */
  here = false;
  /** Öbür telefon hiç geldi mi? */
  met = false;
  end: End | null = null;
  /** İki tarafın da kesin bildiği sonuç. */
  wins: readonly [number, number] | null = null;
  private readonly link: Link;
  private session: Rollback | null = null;
  private match: Match | null = null;
  private echo = new Echo();
  private id = 0;
  private waitingSince: number | null = null;
  private skip = false;

  constructor(
    server: string,
    code: string | null,
    private readonly likes: Likes,
    private readonly events: OnlineEvents,
  ) {
    this.link = new Link(server, code, {
      onRoom: (room, seat) => {
        this.code = room;
        const { pair, outfits, arena } = this.likes;
        this.lobby = new Lobby(seat, __RULES__, pair, (id) => outfits[id], arena, {
          onSay: (mine) => this.link.say(mine),
          onStart: (start) => this.events.onStart(start),
        });
        this.events.onChange();
      },
      // Odadayken "oda yok" denmesi, kuranın çıktığını gösterir.
      onRefused: (reason) => this.finish(this.lobby && reason !== 'offline' ? 'left' : reason),
      onHere: (here) => {
        this.here = here;
        this.met ||= here;
        this.events.onChange();
      },
      onLeft: () => {
        const done = this.lobby?.theirs?.done;
        if (this.session && !this.wins && done?.match === this.id) this.wins = done.wins;
        this.finish('left');
      },
      onState: (state) => {
        this.lobby?.hear(state);
        this.events.onChange();
      },
      onPacket: (data) => {
        const packet = unpack(data);
        if (packet) this.session?.receive(packet);
      },
    });
  }

  get seat(): 0 | 1 {
    return this.lobby?.seat ?? 0;
  }

  /** Oyunun akış hızı; öndeki telefon biraz yavaşlar. */
  get pace(): number {
    return this.session?.pace ?? 1;
  }

  /** Karşıdan haber beklendiği için maç duruyor. */
  get waiting(): boolean {
    return this.session?.waiting ?? false;
  }

  /** Bağlantı koptuysa maçın bitmesine kalan saniye, yoksa null. */
  get secondsLeft(): number | null {
    const silent = this.waitingSince === null || this.wins ? 0 : performance.now() - this.waitingSince;
    return silent < NOTICE ? null : Math.ceil((PATIENCE - silent) / 1000);
  }

  /** Tuşların yolda geçirdiği süre ve yolu; FPS sayacının yanında yazar. */
  get road(): string {
    return this.session ? `${Math.round(this.session.latency)} ms ${this.link.direct ? 'doğrudan' : 'sunucudan'}` : '';
  }

  /** Dövüşçüler yüklendi, maç başlıyor. */
  play(match: Match, start: Start): void {
    this.id = start.match;
    this.wins = null;
    this.waitingSince = null;
    this.skip = false;
    this.match = match;
    const echo = (this.echo = new Echo());
    this.session = new Rollback(match, this.seat, start.match, (frame) => echo.step(frame, match.fight.events));
  }

  /** Ekrana dokunuldu: tanıtım iki telefonda da geçilir. */
  skipEntrance(): void {
    this.skip = true;
  }

  /** Maçı bir kare ilerletir. Karşıdan haber beklenirken false döner. */
  step(input: InputFrame): boolean {
    const { match, session } = this;
    if (!match) return false;
    // Oda bittiyse sonuç ekranının arkası canlı kalır.
    if (!session) {
      stepMatch(match, [NO_INPUT, NO_INPUT]);
      return true;
    }
    if (!session.advance(input, this.skip)) return false;
    this.skip = false;
    match.fight.events = this.echo.take();
    return true;
  }

  /** Her çizimde çağrılır: tuşlar yollanır, sonuç ve kopma denetlenir. */
  update(): void {
    const { session } = this;
    if (!session) return;
    this.link.send(pack(session.packet()));
    if (session.broken) return this.finish('broken');
    const { settled } = session;
    if (!this.wins && settled?.phase === 'matchEnd' && matchWinner(settled) !== null) {
      this.wins = [...settled.wins];
      this.lobby!.finish(this.wins);
    }
    // Karşısı sonucu görüp maçı bıraktıysa son tuşları artık gelmez.
    const done = this.lobby!.theirs?.done;
    if (!this.wins && session.waiting && done?.match === this.id) this.wins = done.wins;
    if (!session.waiting) this.waitingSince = null;
    else this.waitingSince ??= performance.now();
    if (!this.wins && this.waitingSince !== null && performance.now() - this.waitingSince > PATIENCE) this.finish('lost');
  }

  /** Biten maçı bırakır, oda sürer. */
  rest(): void {
    this.session = null;
    this.match = null;
  }

  /** Odadan çıkar. */
  close(): void {
    this.end ??= 'left';
    this.session = null;
    this.link.close();
  }

  private finish(end: End): void {
    if (this.end) return;
    this.end = end;
    this.session = null;
    this.link.close();
    this.events.onEnd(end);
  }
}
