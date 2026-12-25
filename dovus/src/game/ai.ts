import { AI, ATTACKS, BODY, CHARACTERS, FIGHTER, type AiConfig, type AttackId, type Difficulty } from './config';
import type { Fight } from './fight';
import type { Fighter } from './fighter';
import { NO_INPUT, type Button, type InputFrame, type InputSource } from './input';

/** Rakibin dışarıdan görünen hali. */
type View = Pick<Fighter, 'x' | 'vx' | 'state' | 'attack' | 'stateFrame'>;

/** Saldırının rahatça değdiği mesafe. Tam sınırdan vurmaya kalkan ıskalar. */
function reach(id: AttackId): number {
  const { box, lunge, projectile } = ATTACKS[id];
  return box.to + lunge + (projectile ? projectile.speed * projectile.frames : 0) + BODY.halfWidth - 0.08;
}
/** Yumruk eğilenin üstünden geçer; ona alçak tekme atılır. */
const crouched = ({ state, attack }: View) => state === 'crouch' || (attack !== null && ATTACKS[attack].low === true);
/** Yere düşmüş veya kalkmakta. */
const grounded = ({ state }: View) => state === 'knockdown' || state === 'rise';
const PRESS: Record<'punch' | 'kick' | 'lowKick', Button[]> = { punch: ['punch'], kick: ['kick'], lowKick: ['down', 'kick'] };
/** Vuruş menzilinin bu kadar dışındaki rakip bir iki adımda menzile girer. */
const LUNGE = 0.45;
const MEET = 0.7;
/** Saldırısı biten rakibin yeni vuruşu en erken bu kadar kare sonra değer. */
const NEXT_ATTACK = 8;
/** Vuruş menziline girmemek için bırakılan pay. */
const MARGIN = 0.35;
/** `pressure` değerinin her karede yenilenen payı; yaklaşık son iki saniyeyi yansıtır. */
const PRESSURE_RATE = 1 / 120;
/** Uçan tekme bu mesafeden zıplayınca inişte değer. */
const DIVE = { from: 2.3, to: 3.4 };
/** Zıplayan, bu hızla düşerken tekmeye basar. */
const DIVE_KICK = -0.05;
/** Üstüne zıplayan birinden bu mesafede korunur. */
const OVERHEAD = 2;
/** Aynı hareketi kaç kez görünce alışmaya başlar, kaçıncıda iyice alışır? */
const HABIT = { from: 2, to: 5 };
/** Bu kadar kare saldırmayan rakibin alışkanlığını unutur. */
const FORGET = 240;
/** Beklediği hareket bu sürede gelmezse beklemeyi bırakır. */
const PATIENCE = 90;
/** Hazırladığı karşılığı komboya çevirme olasılığı. */
const READY_COMBO = 0.5;
/** Yerde yatana bundan fazla sokulmaz (metre). */
const BESIDE = 1.5;
/** Kombonun devamı ayrı bir hareket sayılmaz. */
const FOLLOW_UPS = new Set(Object.values(ATTACKS).map(({ next }) => next?.attack));

const length = (id: AttackId) => ATTACKS[id].startup + ATTACKS[id].active + ATTACKS[id].recovery;

/**
 * Bilgisayar rakip. Klavye gibi yalnızca tuşlara basar.
 *
 * İnsan gibi geç tepki verir: karşısındakinin şimdiki halini değil, `reaction`
 * kare önceki halini görür. Kararlarını da her karede değil, aralıklarla verir.
 */
export class AiInput implements InputSource {
  private readonly config: AiConfig;
  private readonly memory: View[] = [];
  private held: Button[] = [];
  /** Yeni karara kalan kare. */
  private wait = 0;
  private lastSeen: View | null = null;
  private lastStun = 0;
  private approaching = false;
  /** Yaklaşınca hemen vuracak mı? */
  private lunging = false;
  /** Başladığı yumruğu, değerse komboya çevirecek mi? */
  private combo = false;
  /** Rakibin son saniyelerde ne kadar çok saldırdığı, 0 ile 1 arası. */
  private pressure = 0;
  /** Rakibin son başlattığı hareket, art arda kaç kez yaptığı ve üstünden geçen kare. */
  private habit: { move: AttackId; times: number; age: number } | null = null;
  /** Rakibin sıradaki hareketini bildi mi? Her saldırıda yeniden belirlenir. */
  private expected: AttackId | null = null;
  /** Bloğuna bir vuruş değince karşılık vermek için kalan kare. */
  private opening = 0;
  /** Uçan tekme için mi zıpladı? */
  private diving = false;

  constructor(
    private readonly fight: Fight,
    private readonly index: 0 | 1,
    difficulty: Difficulty,
    private readonly random: () => number = Math.random,
  ) {
    this.config = AI[difficulty];
  }

  read(): InputFrame {
    const me = this.fight.fighters[this.index];
    const { x, vx, state, attack, stateFrame } = this.fight.fighters[1 - this.index];
    this.memory.push({ x, vx, state, attack, stateFrame });
    if (this.memory.length > this.config.reaction + 1) this.memory.shift();
    const seen = this.memory[0];

    this.wait--;
    // Karşısındakinin yeni bir saldırıya başladığını fark edince kararını erkene alır.
    const attackStarted =
      seen.state === 'attack' && (this.lastSeen?.state !== 'attack' || seen.stateFrame === 0);
    if (attackStarted) this.wait = Math.min(this.wait, this.between(0, this.config.hesitation));
    // Yerde geçen süre sayılmaz; kalkınca aynı harekete devam edeni unutmaz.
    if (!grounded(seen)) this.remember(attackStarted ? seen.attack : null);
    this.lastSeen = seen;
    // Kendisine değen vuruşu görmesi gerekmez, hemen hisseder.
    if (me.stun > this.lastStun) this.wait = 0;
    this.lastStun = me.stun;
    this.pressure += (Number(seen.state === 'attack') - this.pressure) * PRESSURE_RATE;

    const distance = this.distance(me, seen);
    // Yürürken yeterince yaklaştığını görünce durup düşünür.
    if (this.approaching && distance < reach('punch')) this.wait = 0;

    if (this.wait <= 0) {
      this.approaching = false;
      this.decide(me, seen, distance);
    }
    const frame = { ...NO_INPUT };
    for (const button of this.held) frame[button] = true;
    return frame;
  }

  /** Rakibin aynı hareketi art arda kaç kez yaptığını sayar; tekrarladıkça sıradakini daha çok bilir. */
  private remember(move: AttackId | null): void {
    if (this.habit && ++this.habit.age > PATIENCE) this.expected = null;
    if (this.habit && this.habit.age > FORGET) this.habit = null;
    if (move === null || FOLLOW_UPS.has(move)) return;
    const times = this.habit?.move === move ? this.habit.times + 1 : 1;
    this.habit = { move, times, age: 0 };
    const known = Math.max(0, Math.min(1, (times - HABIT.from) / (HABIT.to - HABIT.from)));
    this.expected = this.chance(this.config.habit * known) ? move : null;
  }

  /** Yürüyen veya zıplayan birinin görmediği sürede nereye vardığını insan gibi kestirir. */
  private distance(me: Fighter, seen: View): number {
    const side = Math.sign(seen.x - me.x) || 1;
    const moving = seen.state === 'walk' || seen.state === 'jump';
    const now = seen.x + (moving ? seen.vx * this.config.reaction : 0);
    return Math.max(BODY.halfWidth * 2, (now - me.x) * side);
  }

  private decide(me: Fighter, seen: View, distance: number): void {
    const { guard, attack, advance, misjudge, reaction, hesitation } = this.config;
    if (me.state === 'attack') return this.followUp(me);
    if (me.state === 'jump') return this.fall(me, distance);
    if (grounded(me)) return this.recover(me);
    if (me.stun > 0) {
      // Vuruş değerken yapabileceği tek şey, sonrası için blokta kalmak.
      const blocked = me.state === 'block';
      const block = blocked || this.chance(guard);
      // Bildiği hareketi blokladıysa karşılığı hazırdır, duraksamaz.
      const ready = blocked && this.expected;
      this.opening = ready ? length(ready) - ATTACKS[ready].blockStun : 0;
      return this.hold(block ? ['block'] : [], me.stun + (ready ? 0 : this.between(0, hesitation)));
    }

    const gap = distance + (this.random() * 2 - 1) * misjudge;
    const forward: Button = seen.x > me.x ? 'right' : 'left';
    const back: Button = forward === 'right' ? 'left' : 'right';

    const airborne = this.expected !== null && ATTACKS[this.expected].air;
    if (this.expected && !airborne && this.counter(seen, gap, this.expected, forward)) return;
    this.opening = 0;
    if (grounded(seen)) return this.stalk(gap, forward);

    // Aynı tuşa basıp duran birine alışır: önce blok yapar, sonra boşluğa vurur.
    const alert = Math.max(0, Math.min(1, (this.pressure - 0.25) * 2.5));
    const wary = guard * alert;
    const punish = this.config.punish * (0.2 + 0.8 * alert);

    // Bloktan çıkarken karşılık verir; yoksa sonsuza kadar blokta bekler.
    if (this.lunging || (me.state === 'block' && this.chance(punish))) {
      // Dalarken yavaş tekme yetişmez; yumruk mesafesine kadar yürür.
      if (gap < reach('punch') || !this.lunging) {
        this.lunging = false;
        if (this.strike(seen, gap, 'fast')) return;
      }
      if (gap < reach('kick') + LUNGE) {
        // Geri itilen rakip çoğunlukla hemen döner: ya tekmeyle karşılar ya da önce kendi dalar.
        if (!this.lunging && this.chance(MEET)) return this.hold(['kick'], 2);
        this.lunging = this.approaching = true;
        return this.hold([forward], 12);
      }
    }

    if (seen.state === 'attack' && seen.attack) {
      // Saldırıyı geç gördü; aradan geçen süreyi hesaba katıp ne kadar açık kaldığını kestirir.
      const open = length(seen.attack) - seen.stateFrame - reaction + NEXT_ATTACK;
      const steps = Math.ceil(Math.max(0, gap - reach('punch')) / FIGHTER.walkForward);
      if (steps + ATTACKS.punch.startup < open && this.chance(punish)) {
        if (this.strike(seen, gap, 'fast')) return;
        this.lunging = this.approaching = true;
        return this.hold([forward], steps + 2);
      }
    }

    if (this.brace(seen, gap)) return;

    // Üstüne zıplayanı blokla karşılar.
    const overhead = seen.state === 'jump' || (seen.attack !== null && ATTACKS[seen.attack].air);
    if (overhead && gap < OVERHEAD && (airborne || this.chance(guard))) return this.hold(['block'], this.between(14, 24));

    if (gap > reach('kick')) {
      const { special } = CHARACTERS[me.character];
      if (me.specialWait === 0 && gap < reach(special) && this.chance(this.config.special)) {
        return this.hold(['special'], 2);
      }
      // Az sonra menzile girecek biri varsa üstüne yürümez, onu karşılar.
      if (gap < reach('kick') + LUNGE) {
        if (seen.state === 'walk' && this.chance(punish * 0.6)) return this.hold(['kick'], 2);
        if (this.chance(wary)) return this.hold(['block'], this.between(12, 24));
      }
      if (gap > DIVE.from && gap < DIVE.to && this.chance(this.config.dive)) return this.dive(forward);
      if (this.chance(advance)) {
        this.approaching = true;
        return this.hold([forward], this.between(8, 20));
      }
      if (this.chance(0.15)) return this.hold([forward, 'up'], 3);
      return this.hold(this.chance(0.35) ? [back] : [], this.pause());
    }

    if (seen.state === 'attack' && this.chance(guard)) return this.hold(['block'], this.between(12, 26));
    if (this.chance(wary)) return this.hold(['block'], this.between(16, 30));
    if (seen.state === 'hit' && this.chance(punish) && this.strike(seen, gap, 'fast')) return;
    if (this.chance(attack) && this.strike(seen, gap, 'any')) return;
    if (this.chance(guard)) return this.hold(['block'], this.pause());
    if (this.chance(0.5)) return this.hold([back], this.between(8, 18));
    this.hold(this.chance(0.25) ? ['down'] : [], this.pause());
  }

  /** Yerdeyken: kalkana kadar bekler, bir an duraksayıp yeniden karar verir. */
  private recover(me: Fighter): void {
    const left = me.state === 'rise' ? FIGHTER.riseFrames : FIGHTER.downFrames + FIGHTER.riseFrames;
    this.hold([], Math.max(1, left - me.stateFrame) + this.between(0, this.config.hesitation));
  }

  /** Yerdekine vurulamaz: yanına kadar yürür, kalkmasını bekler. */
  private stalk(gap: number, forward: Button): void {
    this.lunging = false;
    if (gap > BESIDE) return this.hold([forward], Math.min(12, Math.ceil((gap - BESIDE) / FIGHTER.walkForward)));
    this.hold(this.chance(this.config.guard * 0.9) ? ['block'] : [], this.between(4, 10));
  }

  private dive(forward: Button): void {
    this.diving = true;
    this.hold([forward, 'up'], 2);
  }

  /** Havadayken: tekme için zıpladıysa inişe geçince basar. */
  private fall(me: Fighter, distance: number): void {
    const kick = this.diving && me.vy < DIVE_KICK && distance < reach('airKick') + LUNGE;
    if (kick) this.diving = false;
    this.hold(kick ? ['kick'] : [], 2);
  }

  /** Sıradaki hareketini bildiği rakibi menzilinde blokla bekler, vuruşu boşa çıkınca karşılık verir. */
  private counter(seen: View, gap: number, move: AttackId, forward: Button): boolean {
    if (this.opening > 0) {
      const answer = ATTACKS[move].low ? 'lowKick' : 'punch';
      const steps = Math.ceil(Math.max(0, gap - reach(answer)) / FIGHTER.walkForward);
      if (steps + ATTACKS[answer].startup < this.opening) {
        const pause = Math.min(steps, 3);
        this.opening = steps > 0 ? this.opening - pause : 0;
        if (steps > 0) this.hold([forward], pause);
        else this.hold(PRESS[answer], 2);
        this.combo = this.chance(READY_COMBO);
        return true;
      }
      this.opening = 0;
    }
    if (gap > reach(move) + LUNGE) return false;
    // Menziline girince veya o yaklaşırken korunur; uzakta duranın üstüne blokla yürür.
    const safe = gap > reach(move) + MARGIN && seen.state !== 'walk';
    this.hold([safe ? forward : 'block'], this.between(3, 6));
    return true;
  }

  /** Uzaktan gelen özel harekete karşı, varana kadar blokta bekler. */
  private brace(seen: View, gap: number): boolean {
    if (seen.state !== 'attack' || !seen.attack || gap < reach('kick') || gap > reach(seen.attack)) return false;
    if (!this.chance(this.config.guard)) return false;
    const { startup, active, projectile } = ATTACKS[seen.attack];
    const travel = projectile ? gap / projectile.speed : active;
    const arrival = startup + travel - seen.stateFrame - this.config.reaction;
    this.hold(['block'], Math.max(12, Math.ceil(arrival) + 6));
    return true;
  }

  /** Kendi saldırısı sürerken: yumruk değdiyse kombonun sıradaki tuşuna basar. */
  private followUp(me: Fighter): void {
    const next = me.attack && ATTACKS[me.attack].next;
    const press = this.combo && next && me.attackHasHit && me.queued.length === 0;
    this.hold(press ? [next.button] : [], 2);
  }

  /** Menzildeki saldırılardan birini yapar. Hızlı istenirse değecek olanların en çabuğunu seçer. */
  private strike(seen: View, gap: number, choice: 'any' | 'fast'): boolean {
    const quick = crouched(seen) ? 'lowKick' : 'punch';
    const options = ([quick, 'kick'] as const).filter((id) => gap < reach(id));
    if (options.length === 0) return false;
    this.combo = this.chance(this.config.combo);
    const low = choice === 'any' && gap < reach('lowKick') && this.chance(this.config.low);
    this.hold(PRESS[low ? 'lowKick' : options[choice === 'fast' ? 0 : this.between(0, options.length - 1)]], 2);
    return true;
  }

  private hold(buttons: Button[], frames: number): void {
    this.held = buttons;
    this.wait = frames;
  }

  private pause(): number {
    return this.between(...this.config.think);
  }

  private chance(probability: number): boolean {
    return this.random() < probability;
  }

  /** İki sınır da dahil, rastgele tam sayı. */
  private between(min: number, max: number): number {
    return min + Math.floor(this.random() * (max - min + 1));
  }
}
