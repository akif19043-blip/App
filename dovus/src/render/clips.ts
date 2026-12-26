import { ATTACKS, CHARACTERS, DASH, FIGHTER, type AttackId, type ComboId, type PowerId, type SpecialId, type ThrowKind } from '../game/config';
import { attackPhase, type Fighter } from '../game/fighter';

export type ClipName =
  | 'idle'
  | 'tired'
  | 'walk'
  | 'back'
  | 'dash'
  | 'backdash'
  | 'crouch'
  | 'block'
  | 'blockHit'
  | 'jump'
  | 'punch'
  | 'kick'
  | 'lowKick'
  | 'airKick'
  | 'hook'
  | 'finisher'
  | 'grab'
  /** Kendi atışı ve başkasının atışında başına gelen. */
  | 'throw'
  | ThrowKind
  | 'special'
  /** Kendi güçleri ve kombosu; yalnızca sahibinin tablosunda vardır. */
  | PowerId
  | ComboId
  | 'hitHead'
  | 'hitBody'
  | 'hitLeg'
  | 'knockdown'
  | 'rise'
  | 'entrance'
  | 'win'
  | 'dizzy'
  | 'float'
  | 'spin'
  | 'reel'
  | 'adrift'
  | 'buried'
  | 'jolt'
  | 'slip'
  | 'finale';

/** Vurulunca gövdenin değilen yerine göre oynayan hareket. */
export type HitClip = Extract<ClipName, `hit${string}`>;
/** Bundan alçağı bacak, bundan yükseği baştır; arası karındır. */
const LEG = 0.33;
const HEAD = 0.66;

/** `height` vuruşun gövdedeki yüksekliğidir: 0 ayak, 1 baş. */
export function hitClip(height: number): HitClip {
  if (height < LEG) return 'hitLeg';
  return height < HEAD ? 'hitBody' : 'hitHead';
}

/** Hareketin bilgisi; `blender/motion.py` yazar, `public/models/*.json` taşır. */
export interface ClipInfo {
  /** Hareketin son karesi. */
  frames: number;
  /** Döngüye girilen kare. Yoksa hareket sonunda durur. */
  loop?: number;
  /** Bir döngüde yürünen mesafe (metre). */
  stride?: number;
  /** Vuruşun uzandığı ilk kare ve geri çekilmeye başladığı kare. */
  strike?: [number, number];
  /** Darbenin en sert anı. Hareket buradan başlar ki donarken görünsün. */
  snap?: number;
  /** Sırtın yere değdiği kare. */
  impact?: number;
  /** Sol ve sağ elin kare kare açıklığı: 0 yumruk, 1 açık el. Yoksa iki el de yumruktur. */
  open?: [number[], number[]];
  /** Sağ yumrukta kare kare kaç parmağın kalkık olduğu. Yoksa hiç kalkmaz. */
  fingers?: number[];
  /** Bitirişin ve fırlatmanın anları; `config.ts` içindeki FINALES ve THROWS ile aynıdır. */
  moments?: Record<string, number>;
  /** Atanın öbür yana döndüğü kare: hareket bu kareden sonra aynanın tersine yazılmıştır. */
  mirror?: number;
}

export type ClipTable = Record<ClipName, ClipInfo>;

/** Yeni harekete kaç karede geçileceği. Saldırı ve darbe ani olmalı. */
export const BLEND_FRAMES: Record<ClipName, number> = {
  idle: 8,
  tired: 14,
  walk: 6,
  back: 6,
  dash: 3,
  backdash: 3,
  crouch: 7,
  block: 4,
  blockHit: 2,
  jump: 4,
  punch: 2,
  kick: 3,
  lowKick: 3,
  airKick: 4,
  hook: 2,
  finisher: 3,
  grab: 2,
  throw: 3,
  shoulder: 3,
  pinwheel: 3,
  breaker: 3,
  boulder: 3,
  flash: 3,
  glide: 3,
  special: 4,
  knee: 2,
  firewall: 3,
  pillar: 3,
  uppercut: 2,
  pull: 3,
  drift: 2,
  twister: 3,
  whirlkick: 2,
  whip: 3,
  backwash: 2,
  whirlpool: 3,
  swell: 2,
  charge: 3,
  stoneskin: 3,
  rampart: 3,
  anvil: 2,
  blink: 2,
  snare: 3,
  skybolt: 3,
  flurry: 2,
  spark: 2,
  spikes: 3,
  glass: 2,
  snow: 3,
  icepalm: 2,
  hitHead: 2,
  hitBody: 2,
  hitLeg: 2,
  knockdown: 3,
  rise: 4,
  entrance: 10,
  win: 10,
  dizzy: 2,
  float: 12,
  spin: 10,
  reel: 8,
  adrift: 5,
  buried: 6,
  jolt: 2,
  slip: 6,
  finale: 8,
};
/** Bitirişte zaten sallanan veya devrilmiş olan, vurulmuş gibi sarsılmaz; düşüşe yumuşak geçer. */
const TOPPLE = 11;
/** Yerden kalkıp sallanan, başına darbe yemiş gibi savrulmaz: hareketin bu karesinden yumuşak girer. */
const WOBBLE = { from: 9, blend: 12 };
const UNSTEADY: readonly ClipName[] = ['dizzy', 'float', 'reel', 'adrift', 'slip'];

/** Özel hareketin adı karaktere göre değişir, animasyonunun adı hep `special`. */
function attackClip(f: Fighter): ClipName {
  if (f.attack === null) return 'idle';
  return f.attack === CHARACTERS[f.character].special ? 'special' : (f.attack as Exclude<AttackId, SpecialId>);
}

/** Canı azalan dövüşçü yorgun durur. Yalnızca görünüştür; gücü ve hızı değişmez. */
export function isTired(f: Fighter): boolean {
  return f.health > 0 && f.health < FIGHTER.maxHealth * FIGHTER.tiredShare;
}

export function clipFor(f: Fighter, hit: HitClip = 'hitHead'): ClipName {
  switch (f.state) {
    case 'hit':
      return hit;
    case 'attack':
      return attackClip(f);
    case 'walk':
      return f.vx * f.facing >= 0 ? 'walk' : 'back';
    case 'block':
      return f.stun > 0 ? 'blockHit' : 'block';
    case 'idle':
      return isTired(f) ? 'tired' : 'idle';
    case 'held':
      return f.thrown ?? 'idle';
    case 'aloft':
      return 'spin';
    default:
      return f.state;
  }
}

/**
 * Saldırının karesini animasyonun karesine çevirir. Ayar dosyasındaki süreler
 * değişse de kol veya bacak tam ilk active karede uzanmış olur.
 */
export function attackClipTime(f: Fighter, info: ClipInfo): number {
  if (f.attack === null || !info.strike) return 0;
  const { startup, active, recovery } = ATTACKS[f.attack];
  const [reach, retract] = info.strike;
  switch (attackPhase(f.attack, f.stateFrame)) {
    case 'startup':
      return (f.stateFrame / startup) * reach;
    case 'active':
      return reach + ((f.stateFrame - startup) / active) * (retract - reach);
    default: {
      const done = Math.min(1, (f.stateFrame - startup - active) / recovery);
      return retract + done * (info.frames - retract);
    }
  }
}

/** Zıplama animasyonu yerden yüksekliğe değil, yükselme hızına bağlıdır. */
export function jumpClipTime(f: Fighter, info: ClipInfo): number {
  const done = (FIGHTER.jumpVelocity - f.vy) / (2 * FIGHTER.jumpVelocity);
  return Math.max(0, Math.min(1, f.y > 0 ? done : 1)) * info.frames;
}

/** Kare kare yazılmış bir değerin bu andaki hali. Yazılmamışsa 0. */
function trackAt(track: number[] | undefined, frame: number): number {
  if (!track) return 0;
  const at = Math.floor(frame);
  const now = track[at] ?? track[track.length - 1];
  return now + ((track[at + 1] ?? now) - now) * (frame - at);
}

/** Elin hareketin bu karesindeki açıklığı. */
export const openHand = (info: ClipInfo, side: 0 | 1, frame: number): number => trackAt(info.open?.[side], frame);
/** Hareketin bu karesinde kaç parmağın kalkık olduğu. */
export const raisedFingers = (info: ClipInfo, frame: number): number => trackAt(info.fingers, frame);

/** Döngülü hareketleri başa sarar, diğerlerini son karede tutar. */
export function wrapClipTime(time: number, info: ClipInfo): number {
  if (time <= info.frames) return Math.max(0, time);
  if (info.loop === undefined) return info.frames;
  return info.loop + ((time - info.loop) % (info.frames - info.loop));
}

/** Bir karakterin hangi hareketin kaçıncı karesinde olduğunu izler. */
export class ClipPlayer {
  clip: ClipName = 'idle';
  time = 0;
  previousTime = 0;
  /** Bu harekete geçeli kaç kare oldu. */
  age = Infinity;
  /** Bu harekete kaç karede geçildiği. */
  blend = BLEND_FRAMES.idle;
  /** Son yenen darbenin hareketi. */
  hit: HitClip = 'hitHead';
  private stunTotal = 0;
  private lastStun = 0;

  constructor(private readonly table: ClipTable) {}

  /** Bir adım ilerler. Hareket değiştiyse veya baştan başladıysa true döner. `show` verilirse dövüşe bakmadan o oynar. */
  step(f: Fighter, show: ClipName | null = null): boolean {
    const next = show ?? clipFor(f, this.hit);
    const struckAgain = f.stun > this.lastStun;
    if (struckAgain) this.stunTotal = f.stun;
    this.lastStun = f.stun;

    const restarted = f.state === 'attack' && f.stateFrame === 0;
    const changed = next !== this.clip || restarted || struckAgain;
    this.age = changed ? 0 : this.age + 1;
    const risen = next === 'dizzy' && this.clip === 'rise';
    if (changed) this.blend = risen ? WOBBLE.blend : next === 'knockdown' && UNSTEADY.includes(this.clip) ? TOPPLE : BLEND_FRAMES[next];
    this.clip = next;
    // Yarısından başlayan düşüşün hareketi de yarısından başlar.
    const start = risen ? WOBBLE.from : (this.table[next].snap ?? 0) + (next === 'knockdown' ? f.stateFrame : 0);
    const time = this.advance(f, changed ? start : this.time);
    this.previousTime = changed ? time : this.time;
    this.time = time;
    return changed;
  }

  /** Dövüşçü bu adımda aynalandı: önceki kareyle arası yumuşatılmaz. */
  cut(): void {
    this.previousTime = this.time;
  }

  /** Dövüş donmuşken çağrılır: hareket ilerlemez, yalnızca başlamış geçiş tamamlanır. */
  hold(): void {
    this.previousTime = this.time;
    this.age++;
  }

  private advance(f: Fighter, time: number): number {
    const info = this.table[this.clip];
    // Herkesin vuruşları, güçler ve kendi komboları saldırının karesini izler.
    if (this.clip === 'special' || this.clip in ATTACKS) return attackClipTime(f, info);
    switch (this.clip) {
      case 'jump':
        return jumpClipTime(f, info);
      // Atan ile tutulan aynı kareyi oynar.
      case 'throw':
      case 'shoulder':
      case 'pinwheel':
      case 'breaker':
      case 'boulder':
      case 'flash':
      case 'glide':
        return f.stateFrame;
      case 'dash':
        return (f.stateFrame / DASH.forward.frames) * info.frames;
      case 'backdash':
        return (f.stateFrame / DASH.back.frames) * info.frames;
      case 'rise':
        return (f.stateFrame / FIGHTER.riseFrames) * info.frames;
      case 'hitHead':
      case 'hitBody':
      case 'hitLeg':
      case 'blockHit': {
        const done = 1 - f.stun / Math.max(1, this.stunTotal);
        const snap = info.snap ?? 0;
        return snap + done * (info.frames - snap);
      }
      case 'walk':
      case 'back':
        return time + (Math.abs(f.vx) / (info.stride ?? 1)) * info.frames;
      default:
        return time + 1;
    }
  }
}
