import { FIGHTER, type CharacterId } from '../game/config';
import type { Fighter } from '../game/fighter';
import { isTired, type ClipName } from './clips';

/** Modeldeki yüz biçimleri; adları `blender/fighters.py` içindeki FACES ile aynıdır. */
export const EXPRESSIONS = ['blink', 'pain', 'fierce', 'smile', 'gasp'] as const;
export type Expression = (typeof EXPRESSIONS)[number];
export type Look = Partial<Record<Expression, number>>;

/** Bir nefesin süresi (kare). Yorgun duruşun döngüsüyle birlikte gider. */
export const BREATH = 54;
const FIERCE: Look = { fierce: 1 };
const PAIN: Look = { pain: 1 };
const LOOKS: Partial<Record<ClipName, Look>> = {
  hitHead: PAIN,
  hitBody: PAIN,
  hitLeg: PAIN,
  knockdown: PAIN,
  rise: { pain: 0.4 },
  blockHit: { pain: 0.35, fierce: 0.5 },
  block: { fierce: 0.7 },
  punch: FIERCE,
  kick: FIERCE,
  lowKick: FIERCE,
  airKick: FIERCE,
  hook: FIERCE,
  finisher: FIERCE,
  grab: FIERCE,
  throw: FIERCE,
  shoulder: { gasp: 1 },
  pinwheel: { gasp: 1 },
  breaker: { gasp: 1 },
  boulder: { gasp: 1 },
  flash: { gasp: 1 },
  glide: { gasp: 1 },
  // Özel harekette bağırır.
  special: { fierce: 0.8, gasp: 0.7 },
  knee: { fierce: 0.8, gasp: 0.5 },
  firewall: { fierce: 0.8, gasp: 0.5 },
  pillar: { fierce: 0.8, gasp: 0.7 },
  uppercut: { fierce: 0.8, gasp: 0.5 },
  pull: { fierce: 0.8 },
  drift: { smile: 0.5 },
  twister: { fierce: 0.8, gasp: 0.7 },
  whirlkick: { fierce: 0.8, gasp: 0.5 },
  whip: { fierce: 0.8, gasp: 0.5 },
  backwash: { fierce: 0.6 },
  whirlpool: { fierce: 0.8, gasp: 0.4 },
  swell: { fierce: 0.8, gasp: 0.5 },
  charge: { fierce: 1, gasp: 0.6 },
  stoneskin: { fierce: 1 },
  rampart: { fierce: 1, gasp: 0.4 },
  anvil: { fierce: 1, gasp: 0.6 },
  blink: { fierce: 0.8, gasp: 0.4 },
  snare: { fierce: 0.8 },
  skybolt: { fierce: 0.9, gasp: 0.6 },
  flurry: { fierce: 0.8, gasp: 0.3 },
  spark: { fierce: 1, gasp: 0.7 },
  spikes: { fierce: 0.7 },
  glass: { fierce: 0.4 },
  snow: { fierce: 0.6 },
  icepalm: { fierce: 0.8, gasp: 0.3 },
  entrance: { fierce: 0.5 },
  win: { smile: 1 },
  finale: { fierce: 0.6 },
  dizzy: { gasp: 0.55, blink: 0.45 },
  float: { gasp: 1 },
  spin: { gasp: 1 },
  reel: { gasp: 0.5, blink: 0.5 },
  adrift: { gasp: 1 },
  buried: { gasp: 0.25 },
  jolt: { gasp: 1 },
  slip: { gasp: 1 },
};
/** Bitirişin kaçıncı karesinde gülümsemeye başladığı. */
const SMILES: Record<CharacterId, number> = { kor: 210, poyraz: 150, derya: 170, toprak: 146, simsek: 62, ayaz: 196 };
/** Gömülenin şaşkınlığı bu kadar kare sürer. */
const STUNNED = 44;

/** Dövüşçünün o andaki yüzü. */
export function lookFor(f: Fighter, clip: ClipName): Look {
  // Raundu kaybeden yere düşünce gözlerini kapatır.
  if (clip === 'knockdown' && f.health <= 0 && f.stateFrame >= FIGHTER.fallFrames) return { blink: 1 };
  if (clip === 'finale' && f.stateFrame >= SMILES[f.character]) return { smile: 0.8 };
  if (clip === 'buried' && f.stateFrame < STUNNED) return { gasp: 1 };
  const look = LOOKS[clip];
  if (look) return look;
  if (!isTired(f)) return {};
  return { gasp: 0.6 + 0.3 * Math.sin((f.stateFrame / BREATH) * 2 * Math.PI) };
}

/** Göz kırpmada kapağın kare kare ne kadar kapandığı. */
const BLINK = [0.45, 0.9, 1, 1, 0.8, 0.55, 0.3, 0.12];
/** İki göz kırpma arası en az ve en çok kaç kare. */
const BLINK_EVERY = [100, 280];
/** İfadenin kare başına yaklaşma payı: ani belirir, yavaş geçer. */
const APPEAR = 0.4;
const FADE = 0.1;

/** Yüzü ifadeden ifadeye yumuşak geçirir ve arada göz kırptırır. */
export class Face {
  readonly weights: Record<Expression, number> = { blink: 0, pain: 0, fierce: 0, smile: 0, gasp: 0 };
  private closed = 0;
  private untilBlink: number;

  constructor(private readonly random: () => number = Math.random) {
    this.untilBlink = this.nextBlink();
  }

  /** Her sabit adımda çağrılır. */
  step(look: Look): void {
    const { weights } = this;
    const toward = (now: number, goal: number) => now + (goal - now) * (goal > now ? APPEAR : FADE);
    for (const name of EXPRESSIONS) if (name !== 'blink') weights[name] = toward(weights[name], look[name] ?? 0);
    this.closed = toward(this.closed, look.blink ?? 0);
    if (--this.untilBlink < -BLINK.length) this.untilBlink = this.nextBlink();
    const lid = this.untilBlink < 0 ? (BLINK[-this.untilBlink - 1] ?? 0) : 0;
    // Öbür ifadeler gözü biraz kısar; kapak gözün altına taşmasın.
    const squint = 0.62 * weights.pain + 0.2 * Math.max(weights.fierce, weights.smile, weights.gasp);
    weights.blink = Math.max(this.closed, lid) * (1 - squint);
  }

  private nextBlink(): number {
    const [least, most] = BLINK_EVERY;
    return Math.round(least + this.random() * (most - least));
  }
}
