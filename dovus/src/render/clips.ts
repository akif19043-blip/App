import { ATTACKS, FIGHTER } from '../game/config';
import { attackPhase, type Fighter } from '../game/fighter';

export type ClipName =
  | 'idle'
  | 'walk'
  | 'back'
  | 'crouch'
  | 'block'
  | 'blockHit'
  | 'jump'
  | 'punch'
  | 'kick'
  | 'hit'
  | 'knockdown'
  | 'win';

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
}

export type ClipTable = Record<ClipName, ClipInfo>;

/** Yeni harekete kaç karede geçileceği. Saldırı ve darbe ani olmalı. */
export const BLEND_FRAMES: Record<ClipName, number> = {
  idle: 8,
  walk: 6,
  back: 6,
  crouch: 7,
  block: 4,
  blockHit: 2,
  jump: 4,
  punch: 2,
  kick: 3,
  hit: 2,
  knockdown: 3,
  win: 10,
};

export function clipFor(f: Fighter): ClipName {
  switch (f.state) {
    case 'attack':
      return f.attack ?? 'idle';
    case 'walk':
      return f.vx * f.facing >= 0 ? 'walk' : 'back';
    case 'block':
      return f.stun > 0 ? 'blockHit' : 'block';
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
  private stunTotal = 0;
  private lastStun = 0;

  constructor(private readonly table: ClipTable) {}

  /** Bir adım ilerler. Hareket değiştiyse veya baştan başladıysa true döner. */
  step(f: Fighter): boolean {
    const next = clipFor(f);
    const struckAgain = f.stun > this.lastStun;
    if (struckAgain) this.stunTotal = f.stun;
    this.lastStun = f.stun;

    const restarted = f.state === 'attack' && f.stateFrame === 0;
    const changed = next !== this.clip || restarted || struckAgain;
    this.age = changed ? 0 : this.age + 1;
    this.clip = next;
    const time = this.advance(f, changed ? 0 : this.time);
    this.previousTime = changed ? time : this.time;
    this.time = time;
    return changed;
  }

  private advance(f: Fighter, time: number): number {
    const info = this.table[this.clip];
    switch (this.clip) {
      case 'punch':
      case 'kick':
        return attackClipTime(f, info);
      case 'jump':
        return jumpClipTime(f, info);
      case 'hit':
      case 'blockHit':
        return (1 - f.stun / Math.max(1, this.stunTotal)) * info.frames;
      case 'walk':
      case 'back':
        return time + (Math.abs(f.vx) / (info.stride ?? 1)) * info.frames;
      default:
        return time + 1;
    }
  }
}
