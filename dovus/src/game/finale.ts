import { CHANCE, FIGHTER, FINALES, type FinaleConfig, type FinaleKind } from './config';
import type { Fight } from './fight';
import { enter, type Fighter, type FighterState } from './fighter';
import { NO_INPUT, type InputFrame } from './input';

/** Sesin ve efektin beklediği anlar. Adları ayarlardaki karelerle aynıdır. */
export const MOMENTS = {
  hotAir: ['slam', 'clap'],
  whirl: ['gust', 'halt'],
  ebb: ['rise', 'hit', 'turn'],
  garden: ['stomp', 'bloom'],
  thunder: ['dash', 'one', 'two', 'three', 'strike'],
  rink: ['snap', 'slip', 'glide'],
} as const satisfies { [K in FinaleKind]: readonly (keyof FinaleConfig<K>)[] };
export type FinaleMoment = (typeof MOMENTS)[FinaleKind][number];

export interface Finale {
  /** Bitirişi yapan ve kareleri. */
  by: 0 | 1;
  config: FinaleConfig;
  /** Bitirişin kaçıncı karesi. Kazanan Özel'e basana kadar -1'dir. */
  frame: number;
  /** Bitiriş başlarken iki dövüşçünün yeri ve kazanandan rakibe giden yön. */
  winnerX: number;
  loserX: number;
  away: 1 | -1;
  /** Geçildiği kare: rakip olduğu yerden düştü, kimse artık yer değiştirmez. Geçilmediyse null. */
  cut: number | null;
}

/** Kazanan daha sevinmez: Özel'e basması bekleniyor veya bitirişini yapıyor. */
export const isPerforming = ({ finale }: Fight): boolean => finale !== null && finale.frame < finale.config.cheer;

const sides = ({ fighters }: Fight, by: 0 | 1) => ({ winner: fighters[by], loser: fighters[1 - by] });

/** Dövüş yeni bitti: kaybeden düşmez, sallanarak bekler. Çok yakınsa vuruşun hızıyla biraz geri kayar. */
export function stagger(fight: Fight): void {
  const by = fight.winner!;
  const { winner, loser } = sides(fight, by);
  const away = loser.x === winner.x ? winner.facing : loser.x > winner.x ? 1 : -1;
  if (loser.state === 'knockdown' && loser.stateFrame > 0) {
    // Fırlatılan zaten yerdedir: kalkar, sonra sallanır.
    enter(loser, 'rise');
  } else {
    const slide = Math.max(CHANCE.near - Math.abs(loser.x - winner.x), (loser.pushVelocity * away) / (1 - FIGHTER.pushFriction));
    enter(loser, 'dizzy');
    loser.facing = away === 1 ? -1 : 1;
    loser.pushVelocity = away * slide * (1 - FIGHTER.pushFriction);
  }
  winner.queued = [];
  fight.finale = { by, config: FINALES[winner.character], frame: -1, winnerX: winner.x, loserX: loser.x, away, cut: null };
}

/** Vuruşun hızıyla kaymayı bitirdi mi? */
const settled = (loser: Fighter) => loser.y === 0 && Math.abs(loser.pushVelocity) <= 0.002;
const isNear = (gap: number) => gap < CHANCE.near - 0.02;

/** Dövüş bittikten sonra basılan tuşlar: beklerken kazanan bitirişe uygun uzaklığa kendiliğinden yürür. */
export function guide(fight: Fight, side: 0 | 1): InputFrame {
  const { finale } = fight;
  if (!finale || finale.frame >= 0 || finale.by !== side) return NO_INPUT;
  const { winner, loser } = sides(fight, side);
  const gap = Math.abs(loser.x - winner.x);
  if (!settled(loser) || (!isNear(gap) && gap <= CHANCE.far)) return NO_INPUT;
  const right = loser.x > winner.x === gap > CHANCE.far;
  return { ...NO_INPUT, left: !right, right };
}

/** Kazanan serbest, rakip yerde ve aradaki uzaklık uygun mu? */
export function isReady(fight: Fight): boolean {
  if (!fight.finale || fight.frozen) return false;
  const { winner, loser } = sides(fight, fight.finale.by);
  const gap = Math.abs(loser.x - winner.x);
  return winner.state === 'idle' && loser.state === 'dizzy' && settled(loser) && !isNear(gap) && gap <= CHANCE.far;
}

export function startFinale(fight: Fight): void {
  const finale = fight.finale!;
  const { winner, loser } = sides(fight, finale.by);
  winner.vx = 0;
  loser.pushVelocity = 0;
  enter(winner, 'finale');
  Object.assign(finale, { frame: 0, winnerX: winner.x, loserX: loser.x });
}

/** Zaten devrilmiş olanın düşüşü baştan değil, bu kareden başlar. */
const LEANING: Partial<Record<FighterState, number>> = { adrift: 13, slip: 9 };
/** Rakip düşerken hangi durumdadır? */
const FALLS_FROM: Partial<Record<FinaleKind, FighterState>> = { ebb: 'adrift', rink: 'slip' };
const leaning = (state: FighterState | undefined) => (state && LEANING[state]) ?? 0;

/** Rakibin sırtının yere değdiği kare. Düşmediyse null. */
export const landing = ({ kind, drop }: FinaleConfig): number | null =>
  drop === undefined ? null : drop + FIGHTER.fallFrames - leaning(FALLS_FROM[kind]);

/** Kaybedeni olduğu yerden düşürür. */
function drop(loser: Fighter): void {
  const done = leaning(loser.state);
  enter(loser, 'knockdown');
  loser.stateFrame = done;
  loser.vy = 0;
}

/** Bitiriş yapılmadı veya geçildi: rakip olağan biçimde düşer, kazanan sevinir. */
export function dropNow(fight: Fight): void {
  const { finale } = fight;
  if (!finale) return;
  const { loser } = sides(fight, finale.by);
  // Gömülen düşemez, olduğu yerde kalır.
  if (loser.state !== 'knockdown' && loser.state !== 'buried') drop(loser);
  if (finale.frame < 0) fight.finale = null;
  else Object.assign(finale, { frame: Math.max(finale.frame, finale.config.cheer), cut: finale.frame });
}

/** `from` karesinden `to` karesine kadar 0'dan 1'e yumuşak geçiş. */
export function ease(from: number, to: number, frame: number): number {
  const t = Math.max(0, Math.min(1, (frame - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/** Rakibin Sıcak Hava'nın bu karesindeki yüksekliği: yavaşça yükselir, sonra havada hafifçe salınır. */
export function floatHeight({ lift, top, drop, height }: FinaleConfig<'hotAir'>, frame: number): number {
  const t = Math.max(0, Math.min(1, (frame - lift) / (top - lift)));
  const settle = Math.min(1, Math.max(0, drop - frame) / 20);
  return height * t * t * (3 - 2 * t) + 0.04 * t * settle * Math.sin((frame - lift) / 11);
}

/** Topaç'ta rakibin o ana kadar döndüğü açı (radyan). Hızlanır, döner, yavaşlar; sonunda yüzü yine Poyraz'dadır. */
export function whirlAngle({ gust, full, halt, still, turns }: FinaleConfig<'whirl'>, frame: number): number {
  const [up, down] = [full - gust, still - halt];
  const at = Math.max(gust, Math.min(still, frame));
  const rising = Math.min(at, full) - gust;
  const falling = Math.max(0, at - halt);
  const steady = Math.max(0, Math.min(at, halt) - full);
  const gone = rising ** 2 / (2 * up) + steady + falling - falling ** 2 / (2 * down);
  return (gone / (up / 2 + halt - full + down / 2)) * turns * 2 * Math.PI;
}

/** Sendeleyen rakibin adımları: [dönmesi bittikten kaç kare sonra, ne kadar uzaklaştığı (metre)]. */
const REEL = [[0, 0], [16, -0.26], [32, 0.16], [48, 0.02]] as const;

function reelStep(since: number): number {
  for (let i = 1; i < REEL.length; i++) {
    const [[from, a], [to, b]] = [REEL[i - 1], REEL[i]];
    if (since < to) return a + (b - a) * ease(from, to, since);
  }
  return REEL[REEL.length - 1][1];
}

/** O an kendi çevresinde dönen dövüşçü ve açısı. Yalnızca görünüştür. */
export function turning({ finale }: Pick<Fight, 'finale'>): { side: 0 | 1; angle: number } | null {
  if (!finale || finale.frame < 0 || finale.cut !== null) return null;
  const { config, frame, by } = finale;
  if (config.kind === 'whirl') return { side: by === 0 ? 1 : 0, angle: whirlAngle(config, frame) };
  // Ayaz süzülürken bir kez döner.
  if (config.kind === 'rink') return { side: by, angle: 2 * Math.PI * ease(config.glide + 8, config.stop - 6, frame) };
  return null;
}

interface Scene<K extends FinaleKind> {
  config: FinaleConfig<K>;
  frame: number;
  finale: Finale;
  winner: Fighter;
  loser: Fighter;
  /** O kareye gelindiyse rakip bu duruma geçer. */
  become(at: number, state: FighterState): void;
}

/** Her bitirişte kaybedenin ve kazananın kare kare ne yaptığı. Yerler karelerden hesaplanır. */
const SCRIPTS: { [K in FinaleKind]: (scene: Scene<K>) => void } = {
  hotAir({ config, frame, loser, become }) {
    become(config.lift, 'float');
    if (loser.state !== 'float') return;
    loser.y = floatHeight(config, frame);
    loser.vy = 0;
  },
  whirl({ config, frame, finale, loser, become }) {
    become(config.gust, 'spin');
    become(config.still, 'reel');
    loser.x = finale.loserX + finale.away * reelStep(frame - config.still);
  },
  ebb({ config, frame, finale, loser, become }) {
    become(config.hit, 'adrift');
    const { away, winnerX, loserX } = finale;
    const out = loserX + away * config.reach;
    const home = winnerX + away * config.gap;
    // Dalga vurunca hemen hızlanır, uzakta yavaşlar.
    const gone = Math.max(0, Math.min(1, (frame - config.hit) / (config.far - config.hit)));
    loser.x = loserX + (out - loserX) * (1 - (1 - gone) ** 2) + (home - out) * ease(config.turn, config.back, frame);
  },
  garden({ config, frame, loser, become }) {
    become(config.sink, 'buried');
    if (loser.state === 'buried') loser.y = -config.depth * ease(config.sink, config.deep, frame);
  },
  thunder({ config, frame, finale, winner, become }) {
    become(config.strike, 'jolt');
    const { away, winnerX, loserX } = finale;
    const gone = Math.max(0, Math.min(1, (frame - config.dash) / (config.past - config.dash)));
    winner.x = winnerX + (loserX + away * config.beyond - winnerX) * (1 - (1 - gone) ** 2);
  },
  rink({ config, frame, finale, winner, loser, become }) {
    become(config.slip, 'slip');
    const { away, winnerX, loserX } = finale;
    const since = Math.max(0, Math.min(config.drop, frame) - config.slip);
    const wobble = 0.13 * Math.sin(since / 7) * ease(0, 20, since) * (1 - ease(config.drop, config.drop + 12, frame));
    const slid = Math.max(0, Math.min(1, (frame - landing(config)!) / 44));
    const pushed = 0.25 * ease(config.slip, config.drop, frame) + config.slide * (1 - (1 - slid) ** 3);
    loser.x = loserX + away * (pushed + wobble);
    const goal = loserX + away * (0.25 + config.slide - config.gap);
    winner.x = winnerX + (goal - winnerX) * ease(config.glide, config.stop, frame);
  },
};

/** Bitirişi bir kare ilerletir. */
export function stepFinale(fight: Fight): void {
  const { finale, events } = fight;
  if (!finale || finale.frame < 0) return;
  const { config, by } = finale;
  const frame = ++finale.frame;
  if (finale.cut !== null) return;
  for (const moment of MOMENTS[config.kind]) {
    if (frame === (config as unknown as Record<FinaleMoment, number>)[moment]) events.push({ type: 'finale', fighter: by, moment });
  }
  const { winner, loser } = sides(fight, by);
  const become = (at: number, state: FighterState) => {
    if (frame === at) enter(loser, state);
  };
  const script = SCRIPTS[config.kind] as (scene: Scene<FinaleKind>) => void;
  script({ config, frame, finale, winner, loser, become });
  if (frame === config.drop) drop(loser);
}
