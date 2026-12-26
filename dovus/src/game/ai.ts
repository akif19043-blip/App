import { AI, ATTACKS, BODY, CHARACTERS, DASH, FIGHTER, followUps, THROW, type AiConfig, type AttackId, type Level, type PowerDirection, type PowerId } from './config';
import type { Fight } from './fight';
import type { Fighter } from './fighter';
import { NO_INPUT, type Button, type InputFrame, type InputSource } from './input';

/** Rakibin dışarıdan görünen hali. */
type View = Pick<Fighter, 'x' | 'vx' | 'state' | 'attack' | 'stateFrame'>;

/** Saldırının rahatça değdiği mesafe. Tam sınırdan vurmaya kalkan ıskalar. */
function reach(id: AttackId): number {
  const { box, lunge, projectile, behind } = ATTACKS[id];
  return (projectile?.seek ?? behind?.reach ?? box.to) + lunge + (projectile ? projectile.speed * projectile.frames : 0) + BODY.halfWidth - 0.08;
}
/** Yumruk eğilenin üstünden geçer; ona alçak tekme atılır. */
const crouched = ({ state, attack }: View) => state === 'crouch' || (attack !== null && ATTACKS[attack].low === true);
/** Tutulabilir mi? Havadaki, yerdeki ve sersemlemiş olan tutulamaz. */
const holdable = ({ state }: View) => ['idle', 'walk', 'crouch', 'block', 'attack', 'dash', 'backdash'].includes(state);
/** Yere düşmüş veya kalkmakta. */
const grounded = ({ state }: View) => state === 'knockdown' || state === 'rise' || state === 'aloft';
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
/** Zıplayan, yerden kesildikten bu kadar kare sonra iner. */
const FLIGHT = Math.floor((2 * FIGHTER.jumpVelocity) / FIGHTER.gravity);
/** Hep uçan tekme atan, daha yükselirken bile bu mesafeden yetişir (metre). */
const SWOOP = 2.6;
/** Üstüne zıplayan birinden bu mesafede korunur. */
const OVERHEAD = 2;
/** Aynı hareketi kaç kez görünce alışmaya başlar, kaçıncıda iyice alışır? */
const HABIT = { from: 2, to: 5 };
/** Aynı komboyu kaç kez görünce ezberler? */
const COMBO_HABIT = 2;
const GRAB_HABIT = 2;
/** Bu kadar kare saldırmayan rakibin alışkanlığını unutur. */
const FORGET = 240;
/** Beklediği hareket bu sürede gelmezse beklemeyi bırakır. */
const PATIENCE = 90;
/** Bloğuna bu kadar kare hiçbir şey değmezse, vuruşların ona yetişmediğini anlar. */
const DRY = { near: 24, far: 36 };
/** Tekmesi, rahatça değdiği mesafeden bu kadar uzaktakine de yetişir (metre). */
const CLOSER = 0.05;
/** Hazırladığı karşılığı komboya çevirme olasılığı. */
const READY_COMBO = 0.5;
const LEARNED_COMBO = 0.9;
/** Bir gücün ne zaman işe yaradığı. Mesafe `from` ile `to` arasındayken yapılır; `to` yazılmazsa değebildiği en uzak yerdir. */
interface Use {
  from?: number;
  to?: number;
  /** Üstüne bir şey atılınca veya yürününce yapılır. */
  wards?: boolean;
  /** Dibindeki rakipten de bununla kurtulur veya ona bununla vurur. */
  close?: boolean;
}
const USES: Record<PowerId, Use> = {
  knee: { close: true },
  firewall: { wards: true },
  pillar: { from: reach('knee') },
  pull: { from: 1.7 },
  drift: { to: 0, close: true },
  twister: { from: 1.5 },
  whip: { from: 1.2 },
  backwash: { wards: true, close: true },
  whirlpool: { from: 1.5 },
  charge: { from: 1.4 },
  stoneskin: { from: 1.6, to: 4.5 },
  rampart: { wards: true },
  blink: { from: 1.5 },
  snare: { from: 1.8, to: 4 },
  skybolt: { from: 2 },
  spikes: { from: 1.2 },
  glass: { to: 0, close: true },
  snow: { from: 1.4 },
};
const DIRECTIONS: readonly PowerDirection[] = ['back', 'forward', 'down'];

/** Yerde yatana bundan fazla sokulmaz (metre). */
const BESIDE = 1.5;
/** Bloklayanı, duranı tuttuğundan bu kadar kat sık tutar. */
const PRY = 2;
/** Tutulduktan sonra Tut'a basana kadar geçen kare. */
const BREAK_FREE: [number, number] = [5, 11];
/** Bloğundan geri itilen rakip, tekmesi varana kadar bu kadar yaklaşır (metre). */
const COMES_BACK = 0.35;
/** Komboya basan, itilince bu kadar uzaktan (metre) hemen geri gelir; üstüne yürünmez, beklenir. */
const RETURN = 1.1;
/** Kombonun sıradaki vuruşu en geç bu kadar kare sonra değer. */
const NEXT_BLOW = 24;
/** Yanan bir yere bundan fazla sokulmaz (metre). */
const HEAT = 0.75;
/** Bundan uzun süren şey tuzaktır; üstünden bu olasılıkla atlar. */
const LASTING = 120;
const LEAP = 0.5;
/** Üstüne yürüyenin önüne duvarı bu mesafelerde çeker. */
const FENCE = { from: 1.5, to: 2.5 };
/** Dibindeyken güç kullanma isteği, uzaktakine göre. */
const CLOSE_POWER = 0.25;
/** Kombonun devamı ayrı bir hareket sayılmaz. */
const FOLLOW_UPS = new Set([
  ...Object.values(ATTACKS).map(({ next }) => next?.attack),
  ...Object.values(CHARACTERS).flatMap(({ combo }) => Object.values(combo).map(({ attack }) => attack)),
]);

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
  /** Karar vermeden sırayla basacağı tuşlar ve süreleri. */
  private plan: [Button[], number][] = [];
  /** Yeni karara kalan kare. */
  private wait = 0;
  private lastSeen: View | null = null;
  private lastStun = 0;
  /** Kendisine son değen veya bloğuna çarpan vuruş. */
  private blow: AttackId | null = null;
  private wasHeld = false;
  private approaching = false;
  /** Yaklaşınca hemen vuracak mı? */
  private lunging = false;
  /** Başladığı yumruğu, değerse komboya çevirecek mi? */
  private combo = false;
  /** Rakibin son saniyelerde ne kadar çok saldırdığı, 0 ile 1 arası. */
  private pressure = 0;
  /** Rakibin son başlattığı hareket, art arda kaç kez yaptığı ve üstünden geçen kare. */
  private habit: { move: AttackId; times: number; age: number } | null = null;
  /** Rakibin, araya başka hareket katmadan tamamladığı kombo sayısı. */
  private combos = 0;
  /** Rakibin tutma merakı: her tutmada artar, başka hareketlerde yavaşça azalır. */
  private grabs = 0;
  /** Rakibin sıradaki hareketini bildi mi? Her saldırıda yeniden belirlenir. */
  private expected: AttackId | null = null;
  /** Bloğuna bir vuruş değince karşılık vermek için kalan kare. */
  private opening = 0;
  /** Rakip vururken kaç karedir boşuna blokta bekliyor? */
  private dry = 0;
  /** Oyunun donmadan geçen kareleri. */
  private clock = 0;
  /** Rakibin zıpladığını gördüyse: ne zaman (`clock`) ve nereye ineceği. */
  private leap: { lands: number; x: number } | null = null;
  /** Uçan tekme için mi zıpladı? */
  private diving = false;

  constructor(
    private readonly fight: Fight,
    private readonly index: 0 | 1,
    level: Level,
    private readonly random: () => number = Math.random,
  ) {
    this.config = AI[level];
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
    // Tutulmuşken tek düşündüğü kurtulmaktır.
    if (attackStarted && me.state !== 'held') this.interrupt(this.between(0, this.config.hesitation));
    // Yerde geçen süre sayılmaz; kalkınca aynı harekete devam edeni unutmaz.
    if (!grounded(seen)) this.remember(attackStarted ? seen.attack : null);
    this.watchLeap(seen);
    this.lastSeen = seen;
    // Kendisine değen vuruşu görmesi gerekmez, hemen hisseder.
    const isHeld = me.state === 'held';
    if (me.stun > this.lastStun) this.blow = attack;
    if (me.stun > this.lastStun || (isHeld && !this.wasHeld)) this.interrupt(0);
    this.lastStun = me.stun;
    if (me.stun > 0 || grounded(seen) || (me.state !== 'block' && me.state !== 'walk')) this.dry = 0;
    else if (me.state === 'block' && seen.state === 'attack') this.dry++;
    this.pressure += (Number(seen.state === 'attack') - this.pressure) * PRESSURE_RATE;

    const distance = this.distance(me, seen);
    // Yürürken yeterince yaklaştığını görünce durup düşünür.
    if (this.approaching && distance < reach('punch')) this.wait = 0;

    if (isHeld && !this.wasHeld) this.struggle();
    this.wasHeld = isHeld;
    const step = this.wait <= 0 && this.plan.shift();
    if (step) this.hold(...step);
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
    if (this.habit && this.habit.age > FORGET) {
      this.habit = null;
      this.combos = this.grabs = 0;
    }
    if (move === null) return;
    if (FOLLOW_UPS.has(move)) {
      if (!ATTACKS[move].next) this.combos++;
      return;
    }
    // Kombonun tuşları yumruk ve tekmedir; ikisinden biri dışında bir şey yapan, komboyu ezbere basmıyordur.
    if (move !== 'punch' && move !== 'kick') this.combos = 0;
    this.grabs = move === 'grab' ? this.grabs + 1 : Math.max(0, this.grabs - 0.5);
    // Araya giren tek bir yumruk veya tekme, yerleşmiş alışkanlığı unutturmaz.
    const usual = this.habit && this.habit.times > HABIT.from && this.combos > 0 ? this.habit : null;
    const same = this.habit?.move === move;
    const times = same ? this.habit!.times + 1 : usual ? usual.times - 1 : 1;
    this.habit = { move: usual?.move ?? move, times, age: 0 };
    const known = Math.min(1, Math.max(this.combos / COMBO_HABIT, (times - HABIT.from) / (HABIT.to - HABIT.from)));
    const sure = this.chance(this.config.habit * known) || (this.combos >= COMBO_HABIT && this.chance(this.config.habit));
    const grabs = this.chance(this.config.habit * Math.min(1, (this.grabs - 1) / GRAB_HABIT));
    this.expected = grabs ? 'grab' : sure ? move : null;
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
    if (grounded(me)) return this.recover(me, distance);
    if (me.state === 'throw') return this.hold([], THROW.end - me.stateFrame);
    if (me.state === 'held') return this.hold([], 2);
    // Atılmanın ilk yarısı kesilemez.
    if ((me.state === 'dash' || me.state === 'backdash') && me.stateFrame < DASH.commit) return this.hold([], DASH.commit - me.stateFrame);
    if (me.stun > 0) {
      // Vuruş değerken yapabileceği tek şey, sonrası için blokta kalmak.
      const blocked = me.state === 'block';
      const block = blocked || this.chance(guard);
      // Bildiği hareketi blokladıysa karşılığı hazırdır, duraksamaz.
      const ready = blocked && this.expected && (this.blow ?? this.expected);
      // Ezberlediği kombonun devamı geliyor: sonuncuya kadar bloğunu bırakmaz.
      if (ready && followUps(this.fight.fighters[1 - this.index].character, ready).length > 0 && this.combos > 0) return this.hold(['block'], me.stun + NEXT_BLOW);
      // Aynı vuruşu bekler; komboyu ezberlediyse kombonun ilk yumruğunu.
      const next = ready && (this.combos > 0 ? 'punch' : ready);
      this.opening = ready && next ? length(ready) - ATTACKS[ready].startup + ATTACKS[next].startup - ATTACKS[ready].blockStun : 0;
      return this.hold(block ? ['block'] : [], me.stun + (ready ? 0 : this.between(0, hesitation)));
    }

    const gap = distance + (this.random() * 2 - 1) * misjudge;
    const forward: Button = seen.x > me.x ? 'right' : 'left';
    const back: Button = forward === 'right' ? 'left' : 'right';

    const airborne = this.expected !== null && ATTACKS[this.expected].air;
    if (this.expected && !airborne && this.counter(me, seen, gap, this.expected, forward)) return;
    this.opening = 0;
    if (this.avoidFire(me, forward)) return;
    if (grounded(seen)) return this.stalk(gap, forward);
    if (airborne && this.awaitLanding(me, gap)) return;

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

    if (seen.attack && this.awaitGlass(seen, seen.attack, gap)) return;
    if (seen.state === 'attack' && seen.attack) {
      // Saldırıyı geç gördü; aradan geçen süreyi hesaba katıp ne kadar açık kaldığını kestirir.
      const open = length(seen.attack) - seen.stateFrame - reaction + NEXT_ATTACK;
      const steps = Math.ceil(Math.max(0, gap - reach('punch')) / FIGHTER.walkForward);
      const rush = CHARACTERS[me.character].powers.forward;
      // Yumruğun yetişmediği açığa, dolu Özel'iyle dalar.
      if (steps > 0 && me.specialWait === 0 && gap < reach(rush) && ATTACKS[rush].startup < open && this.chance(punish)) {
        return this.hold([forward, 'special'], 2);
      }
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
      const power = me.specialWait === 0 ? this.power(me, seen, gap, forward, back) : null;
      if (power && this.chance(this.config.special)) return this.hold(power, 2);
      // Az sonra menzile girecek biri varsa üstüne yürümez, onu karşılar.
      if (gap < reach('kick') + LUNGE) {
        if (seen.state === 'walk' && this.chance(punish * 0.6)) return this.hold(['kick'], 2);
        if (this.chance(wary)) return this.hold(['block'], this.between(12, 24));
      }
      if (gap > DIVE.from && gap < DIVE.to && this.chance(this.config.dive)) return this.dive(forward);
      // Hep aynı komboyla gelen birinin üstüne yürümez.
      if (this.combos >= COMBO_HABIT && this.chance(this.config.habit)) return this.hold(['block'], this.between(6, 12));
      if (this.chance(advance)) {
        if (gap > reach('kick') + LUNGE && this.chance(this.config.dash)) return this.dash(forward);
        this.approaching = true;
        return this.hold([forward], this.between(8, 20));
      }
      if (this.chance(0.15)) return this.hold([forward, 'up'], 3);
      return this.hold(this.chance(0.35) ? [back] : [], this.pause());
    }

    if (this.grab(seen, gap, forward)) return;
    const { powers } = CHARACTERS[me.character];
    const close = DIRECTIONS.find((way) => USES[powers[way]].close);
    if (close && me.specialWait === 0 && this.chance(this.config.special * CLOSE_POWER)) return this.hold([{ forward, back, down: 'down' as const }[close], 'special'], 2);
    if (seen.state === 'attack' && this.chance(guard)) return this.hold(['block'], this.between(12, 26));
    if (this.chance(wary)) return this.hold(['block'], this.between(16, 30));
    if (seen.state === 'hit' && this.chance(punish) && this.strike(seen, gap, 'fast')) return;
    if (this.chance(attack) && this.strike(seen, gap, 'any')) return;
    if (this.chance(guard)) return this.hold(['block'], this.pause());
    if (this.chance(0.5)) return this.chance(this.config.dash) ? this.dash(back) : this.hold([back], this.between(8, 18));
    this.hold(this.chance(0.25) ? ['down'] : [], this.pause());
  }

  /** Dolu Özel'i mesafeye ve rakibin yaptığına göre seçer (`USES`). */
  private power(me: Fighter, seen: View, gap: number, forward: Button, back: Button): Button[] | null {
    const { special, powers } = CHARACTERS[me.character];
    const options: Button[][] = gap < reach(special) ? [['special']] : [];
    // Asıl atılışını öbürlerinden sık yapar.
    if (options.length > 0) options.push(...options);
    const shot = this.fight.projectiles.some(({ owner, frame }) => owner !== this.index && frame >= this.config.reaction);
    const pressed = shot || (seen.state === 'walk' && gap > FENCE.from && gap < FENCE.to);
    for (const way of DIRECTIONS) {
      const { from = 0, to = reach(powers[way]), wards } = USES[powers[way]];
      if (wards ? pressed : gap > from && gap < to) options.push([{ forward, back, down: 'down' as const }[way], 'special']);
    }
    return options.length > 0 ? options[this.between(0, options.length - 1)] : null;
  }

  /** Yanan yeri görürse içine yürümez: önündeki duvarın sönmesini bekler, altı ısınınca korunur. */
  private avoidFire(me: Fighter, forward: Button): boolean {
    const side = forward === 'right' ? 1 : -1;
    const fire = this.fight.projectiles.find(({ owner, attack, frame, x }) => {
      if (owner === this.index || ATTACKS[attack].projectile!.speed !== 0 || frame < this.config.reaction) return false;
      const ahead = (x - me.x) * side;
      return ahead > -BODY.halfWidth && ahead < HEAT + BODY.halfWidth;
    });
    if (!fire || !this.chance(this.config.guard)) return false;
    this.lunging = false;
    const { delay, solid, frames } = ATTACKS[fire.attack].projectile!;
    // Taş duvarı vurup kırar.
    if (solid) {
      this.hold(['kick'], 2);
      return true;
    }
    // Uzun süre duran tuzağın sönmesini beklemez, üstünden atlar.
    if (delay !== undefined && frames > LASTING) {
      this.hold(this.chance(LEAP) ? [forward, 'up'] : [], this.between(3, 8));
      return true;
    }
    this.hold(delay === undefined ? [] : ['block'], this.between(6, 14));
    return true;
  }

  /** Yerdeyken: kalkana kadar bekler, bir an duraksayıp yeniden karar verir. */
  private recover(me: Fighter, distance: number): void {
    const left = me.state === 'rise' ? FIGHTER.riseFrames : FIGHTER.downFrames + FIGHTER.riseFrames;
    // Komboyu ezberlediyse veya rakip başında bekliyorsa kalkar kalkmaz korunur.
    const careful = (this.expected !== null && this.combos > 0) || (distance < BESIDE && this.chance(this.config.guard));
    this.hold(careful ? ['block'] : [], Math.max(1, left - me.stateFrame) + this.between(0, this.config.hesitation));
  }

  /** Yerdekine vurulamaz: yanına kadar yürür, kalkmasını bekler. */
  private stalk(gap: number, forward: Button): void {
    this.lunging = false;
    if (gap > BESIDE) return this.hold([forward], Math.min(12, Math.ceil((gap - BESIDE) / FIGHTER.walkForward)));
    this.hold(this.chance(this.config.guard * 0.9) ? ['block'] : [], this.between(4, 10));
  }

  /** Dibindekini tutar. Bloklayanı daha sık dener; biraz uzaksa önce bir adım atar. */
  private grab(seen: View, gap: number, forward: Button): boolean {
    const blocking = seen.state === 'block';
    if (!holdable(seen) || !this.chance(this.config.grab * (blocking ? PRY : 1))) return false;
    const steps = Math.ceil(Math.max(0, gap - reach('grab')) / FIGHTER.walkForward);
    if (steps > 0 && !blocking) return false;
    this.hold(steps > 0 ? [forward] : ['grab'], Math.max(2, steps));
    this.plan = steps > 0 ? [[['grab'], 2]] : [];
    return true;
  }

  /** Tutuldu: ya zamanında Tut'a basıp kurtulur ya da çarpana kadar bekler. */
  private struggle(): void {
    const escapes = this.chance(this.expected === 'grab' ? Math.max(this.config.escape, this.config.habit) : this.config.escape);
    this.hold([], escapes ? this.between(...BREAK_FREE) : THROW.land);
    this.plan = escapes ? [[['grab'], 2]] : [];
  }

  /** Oyuncu gibi, aynı yöne iki kez hızlı basar. */
  private dash(direction: Button): void {
    this.hold([direction], 2);
    this.plan = [[[], 3], [[direction], 3]];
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
  private counter(me: Fighter, seen: View, gap: number, move: AttackId, forward: Button): boolean {
    if (this.opening > 0) {
      const answer = ATTACKS[move].low ? 'lowKick' : 'punch';
      const steps = Math.ceil(Math.max(0, gap - reach(answer)) / FIGHTER.walkForward);
      if (steps + ATTACKS[answer].startup < this.opening) {
        const pause = Math.min(steps, 3);
        this.opening = steps > 0 ? this.opening - pause : 0;
        if (steps > 0) this.hold([forward], pause);
        else this.hold(PRESS[answer], 2);
        this.combo = this.chance(this.combos > 0 ? LEARNED_COMBO : READY_COMBO);
        return true;
      }
      // Yürüyüp yetişemeyecekse, geri gelen rakibi uzun tekmeyle karşılar: tam menzile girerken değer.
      const free = this.opening - ATTACKS.punch.startup;
      this.opening = 0;
      if (this.combos > 0 && gap < reach('kick') + COMES_BACK) {
        const early = Math.ceil(free + (gap - reach('kick')) / FIGHTER.walkForward) - ATTACKS.kick.startup;
        this.hold(['block'], Math.max(1, early));
        this.plan = [[['kick'], 2]];
        return true;
      }
    }
    // Komboya basan araya tekme de katar; onun boyu daha uzundur.
    const range = Math.max(reach(move), this.combos > 0 ? reach('kick') : 0);
    if (gap > range + (this.combos > 0 ? RETURN : LUNGE)) return false;
    if (ATTACKS[move].grabs) {
      // Tutmayı blok durdurmaz; elleri uzanmadan vurur.
      if (gap > reach('kick') + COMES_BACK) return false;
      this.combo = this.chance(READY_COMBO);
      this.hold([gap < reach('punch') ? 'punch' : 'kick'], 2);
      return true;
    }
    // Vuruşları yetişmiyor: yumruktan uzun olan tekmeyi basar. Uzaktaysa özel hareket atar veya sokulur.
    const far = gap > reach('kick') + CLOSER;
    if (this.dry > (far ? DRY.far : DRY.near) && gap > reach('punch')) {
      const { special } = CHARACTERS[me.character];
      if (far && me.specialWait === 0 && gap < reach(special)) this.hold(['special'], 2);
      else this.hold(far ? [forward] : ['kick'], far ? this.between(2, 4) : 2);
      return true;
    }
    // Menziline girince veya o yaklaşırken korunur; uzakta duranın üstüne blokla yürür.
    const safe = this.combos === 0 && gap > range + MARGIN && seen.state !== 'walk';
    this.hold([safe ? forward : 'block'], this.between(3, 6));
    return true;
  }

  /** Rakibin zıpladığını fark edince ineceği zamanı ve yeri kestirir. */
  private watchLeap(seen: View): void {
    if (!this.fight.frozen) this.clock++;
    const aloft = seen.state === 'jump' || (seen.attack !== null && ATTACKS[seen.attack].air === true);
    if (!aloft) this.leap = null;
    else if (seen.state === 'jump' && this.lastSeen?.state !== 'jump') {
      const seenAt = this.clock - this.config.reaction;
      this.leap = { lands: seenAt + FLIGHT - seen.stateFrame, x: seen.x + seen.vx * (FLIGHT - seen.stateFrame) };
    }
  }

  /** Hep uçan tekme atanı bilir: önce korunur, sonra ineceği yere gidip yere değerken vurur. */
  private awaitLanding(me: Fighter, gap: number): boolean {
    if (this.leap) {
      const left = this.leap.lands - this.clock;
      const away = Math.max(BODY.halfWidth * 2, Math.abs(this.leap.x - me.x));
      const steps = Math.ceil(Math.max(0, away - reach('punch')) / FIGHTER.walkForward);
      const { startup } = ATTACKS.punch;
      if (left > startup + steps) return this.hold(['block'], Math.min(6, left - startup - steps)), true;
      if (left > -ATTACKS.airKick.recovery + startup) {
        if (steps > 0) return this.hold([this.leap.x > me.x ? 'right' : 'left'], Math.min(steps, 3)), true;
        this.combo = this.chance(LEARNED_COMBO);
        return this.hold(['punch'], 2), true;
      }
    }
    if (gap > SWOOP) return false;
    this.hold(['block'], this.between(3, 6));
    return true;
  }

  /** Buz aynasına vurmaz: yakınsa tutar, değilse kırılmasını bekler. */
  private awaitGlass({ stateFrame }: View, attack: AttackId, gap: number): boolean {
    const { counters, startup, active } = ATTACKS[attack];
    if (!counters || stateFrame >= startup + active || !this.chance(this.config.guard)) return false;
    this.hold(gap < reach('grab') ? ['grab'] : [], 3);
    return true;
  }

  /** Uzaktan gelen özel harekete karşı, varana kadar blokta bekler. */
  private brace(seen: View, gap: number): boolean {
    if (seen.state !== 'attack' || !seen.attack || gap < reach('kick') || gap > reach(seen.attack)) return false;
    if (!this.chance(this.config.guard)) return false;
    const { startup, active, projectile, grabs } = ATTACKS[seen.attack];
    if (grabs) return this.meet(seen, gap);
    // Duvar gelmez; yürüyüp içine giren yanar.
    if (projectile?.stops) return false;
    const travel = projectile?.delay ?? (projectile ? gap / projectile.speed : active);
    const arrival = startup + travel - seen.stateFrame - this.config.reaction;
    this.hold(['block'], Math.max(12, Math.ceil(arrival) + 6));
    return true;
  }

  /** Koşup tutana blok yetmez: tekmesi tam o yaklaşırken değsin diye bekler, geç kaldıysa üstünden zıplar. */
  private meet({ attack, stateFrame }: View, gap: number): boolean {
    const { startup, active, lunge } = ATTACKS[attack!];
    const start = Math.floor(startup / 2);
    const speed = lunge / (startup + active - start);
    const ran = (frame: number) => Math.max(0, frame - start) * speed;
    const now = gap - ran(stateFrame + this.config.reaction) + ran(stateFrame);
    const wait = Math.floor((now - reach('kick')) / speed) - ATTACKS.kick.startup;
    if (wait < 0) this.hold(['up'], 2);
    else {
      this.hold([], Math.max(1, wait));
      this.plan = [[['kick'], 2]];
    }
    return true;
  }

  /** Kendi saldırısı sürerken: yumruk değdiyse kombonun sıradaki tuşuna basar. */
  private followUp(me: Fighter): void {
    const options = me.attack ? followUps(me.character, me.attack) : [];
    const press = this.combo && options.length > 0 && me.attackHasHit && me.queued.length === 0;
    this.hold(press ? [options[this.between(0, options.length - 1)].button] : [], 2);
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

  /** Beklenmedik bir şey oldu: planını bırakır, en geç `frames` kare sonra yeniden düşünür. */
  private interrupt(frames: number): void {
    this.plan = [];
    this.wait = Math.min(this.wait, frames);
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
