import type { InputFrame } from '../game/input';
import { skipEntrance, stepMatch, type Match } from '../game/match';
import { MAX_KEYS, SKIP, toInput, toKeys, type Keys, type Packet } from './packet';

/**
 * İki telefonda aynı maç. Dövüş aynı tuşlarla hep aynı sonucu verdiği için yalnızca tuşlar yollanır.
 * Karşının tuşu henüz gelmediyse son bastığı sürüyor sayılır; tahmin tutmazsa maç o kareye dönüp
 * yeniden işletilir. Bu yüzden kendi tuşun beklemez.
 */

/** Kendi tuşun bu kadar kare sonra işler. Göze batmaz, ama tahminlerin çoğunu gereksiz kılar. */
export const DELAY = 2;
/** Karşıdan haber yokken en çok bu kadar kare tahminle ilerlenir, sonra beklenir. */
export const GUESS = 12;
/** Özetin kaç karede bir alındığı. */
const CHECK_EVERY = 30;
/** Öndeki telefonun her fazla kare için yavaşlaması ve en çok yavaşlaması. Göze batmaz. */
const EASE = 0.03;
const EASE_MOST = 0.1;
/** Tek bir geç paket hızı oynatmasın. */
const SMOOTH = 0.1;

interface Moment {
  /** Karenin başındaki maç. */
  match: Match;
  /** İşletilirken karşının bastığı sanılan tuşlar. */
  guess: Keys;
}

/** Maçı kayıttaki hâline döndürür. Çizim aynı `fight` nesnesini izlediği için nesne değişmez. */
function restore(match: Match, saved: Match): void {
  const { fight, ...rest } = structuredClone(saved);
  Object.assign(match.fight, fight);
  Object.assign(match, rest);
}

/** İki telefonda aynı olması gereken her şeyin özeti (FNV-1a). Olaylar yalnızca görüntü içindir, sayılmaz. */
export function summary(match: Match): number {
  const text = JSON.stringify(match, (key, value: unknown) =>
    key === 'events' || key === 'config' ? undefined : typeof value === 'number' ? Math.round(value * 1e6) / 1e6 : value,
  );
  let sum = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) sum = Math.imul(sum ^ text.charCodeAt(i), 0x01000193);
  return sum >>> 0;
}

export class Rollback {
  /** Sıradaki kare. */
  frame = 0;
  /** Karşının tuşları bu kareye kadar biliniyor. */
  known = DELAY - 1;
  /** İki telefon ayrı maçlar görmeye başladı. Olmaması gerekir; olursa maç durdurulur. */
  broken = false;

  private readonly mine = new Map<number, Keys>();
  private readonly theirs = new Map<number, Keys>();
  private readonly past = new Map<number, Moment>();
  private readonly checks = new Map<number, number>();
  private check = { frame: -1, sum: 0 };
  /** Karşının bildiği son tuşum. */
  private heard = DELAY - 1;
  /** Yanlış tahmin edilen ilk kare. */
  private wrong = Infinity;
  /** Karşıdan kaç kare önde olduğum. */
  private ahead = 0;
  /** Tuşların yolda geçirdiği süre, kare. */
  private travel = 0;

  /** `onStep`, işletilen her kareden sonra çağrılır; `again` ise o kare daha önce gösterilmişti. */
  constructor(
    private readonly match: Match,
    private readonly side: 0 | 1,
    private readonly id: number,
    private readonly onStep: (frame: number, again: boolean) => void = () => {},
  ) {
    // İlk karelerin tuşu iki tarafta da boştur.
    for (let i = 0; i < DELAY; i++) {
      this.mine.set(i, 0);
      this.theirs.set(i, 0);
    }
  }

  /** Karşıdan haber gelmediği için bekleniyor. */
  get waiting(): boolean {
    return this.frame - this.known > GUESS;
  }

  /** İki tarafın da tuşları bilinen, artık değişmeyecek maç; henüz yoksa veya yanlış tahmin daha düzeltilmediyse null. */
  get settled(): Match | null {
    const at = Math.min(this.known + 1, this.frame);
    if (this.wrong < at) return null;
    return at === this.frame ? this.match : (this.past.get(at)?.match ?? null);
  }

  /** Oyunun akış hızı. Telefonların saatleri ayrı işler; öndeki usulca yavaşlar, arkadaki yetişir. */
  get pace(): number {
    return 1 - Math.max(0, Math.min(EASE_MOST, (this.ahead - 0.5) * EASE));
  }

  /** Karşının tuşu bana kaç milisaniyede geliyor? */
  get latency(): number {
    return (this.travel * 1000) / 60;
  }

  /** Bir kare ilerler. Beklemek gerekiyorsa yalnızca geçmişi düzeltir ve false döner. `skip`: tanıtımı geç. */
  advance(input: InputFrame, skip = false): boolean {
    this.correct();
    if (this.waiting || this.broken) return false;
    this.mine.set(this.frame + DELAY, toKeys(input) | (skip ? SKIP : 0));
    this.step(this.frame, false);
    this.frame++;
    this.settle();
    return true;
  }

  receive({ match, from, keys, known, lead, check }: Packet): void {
    if (match !== (this.id & 255)) return;
    keys.forEach((key, i) => {
      const frame = from + i;
      // Arada eksik varsa sonraki paketlerle dolar; sırası gelmeyen saklanmaz.
      if (frame !== this.known + 1 || frame > this.frame + MAX_KEYS) return;
      this.theirs.set(frame, key);
      this.known = frame;
      const guess = this.past.get(frame)?.guess;
      if (frame < this.frame && guess !== key) this.wrong = Math.min(this.wrong, frame);
    });
    if (known > this.heard) {
      this.heard = Math.min(known, this.frame + DELAY - 1);
      for (const frame of this.mine.keys()) if (frame < Math.min(this.heard, this.frame) - GUESS * 2) this.mine.delete(frame);
    }
    this.ahead += ((this.lead - lead) / 2 - this.ahead) * SMOOTH;
    this.travel += (Math.max(0, (this.lead + lead) / 2) - this.travel) * SMOOTH;
    const own = this.checks.get(check.frame);
    if (own !== undefined && own !== check.sum) this.broken = true;
  }

  /** Karşıya yollanacak paket: onun henüz duymadığı bütün tuşlarım. */
  packet(): Packet {
    const from = this.heard + 1;
    const keys: Keys[] = [];
    for (let frame = from; keys.length < MAX_KEYS && this.mine.has(frame); frame++) keys.push(this.mine.get(frame)!);
    return { match: this.id, from, keys, known: this.known, lead: this.lead, check: this.check };
  }

  /** Karşıdan son duyduğumdan kaç kare önde olduğum. */
  private get lead(): number {
    return this.frame - (this.known - DELAY + 1);
  }

  /** Yanlış tahminle işletilen kareleri baştan işletir. */
  private correct(): void {
    if (this.wrong >= this.frame) return void (this.wrong = Infinity);
    restore(this.match, this.past.get(this.wrong)!.match);
    const from = this.wrong;
    this.wrong = Infinity;
    for (let frame = from; frame < this.frame; frame++) this.step(frame, true);
    this.settle();
  }

  private step(frame: number, again: boolean): void {
    const guess = this.theirs.get(frame) ?? this.theirs.get(this.known) ?? 0;
    this.past.set(frame, { match: structuredClone(this.match), guess });
    const mine = this.mine.get(frame) ?? 0;
    if ((mine | guess) & SKIP) skipEntrance(this.match);
    const [me, other] = [toInput(mine), toInput(guess)];
    stepMatch(this.match, this.side === 0 ? [me, other] : [other, me]);
    this.onStep(frame, again);
  }

  /** Artık değişmeyecek kareleri özetler, eskileri atar. */
  private settle(): void {
    const sure = Math.min(this.known, this.frame - 1);
    for (const [frame, { match }] of this.past) {
      if (frame % CHECK_EVERY === 0 && frame <= sure + 1 && !this.checks.has(frame)) {
        const sum = summary(match);
        this.checks.set(frame, sum);
        this.check = { frame, sum };
      }
      if (frame < sure) this.past.delete(frame);
    }
    for (const frame of this.checks.keys()) if (frame < this.frame - CHECK_EVERY * 20) this.checks.delete(frame);
    for (const frame of this.theirs.keys()) if (frame < sure - 1) this.theirs.delete(frame);
  }
}
