import { CHANCE, FIGHTER, FINALES, type CharacterId, type FinaleConfig } from './config';
import type { Fight } from './fight';
import { enter, type Fighter } from './fighter';
import { NO_INPUT, type InputFrame } from './input';

/** Sesin ve efektin beklediği anlar. */
export type FinaleMoment = 'slam' | 'clap';

export interface Finale {
  /** Bitirişi yapan ve kareleri. */
  by: 0 | 1;
  config: FinaleConfig;
  /** Bitirişin kaçıncı karesi. Kazanan Özel'e basana kadar -1'dir. */
  frame: number;
}

export const hasFinale = (character: CharacterId): boolean => FINALES[character] !== undefined;

/** Kazanan daha sevinmez: Özel'e basması bekleniyor veya bitirişini yapıyor. */
export const isPerforming = ({ finale }: Fight): boolean => finale !== null && finale.frame < finale.config.cheer;

const sides = ({ fighters }: Fight, by: 0 | 1) => ({ winner: fighters[by], loser: fighters[1 - by] });

/** Dövüş yeni bitti: kaybeden düşmez, sallanarak bekler. Çok yakınsa vuruşun hızıyla biraz geri kayar. */
export function stagger(fight: Fight): void {
  const by = fight.winner!;
  const { winner, loser } = sides(fight, by);
  const away = loser.x === winner.x ? winner.facing : loser.x > winner.x ? 1 : -1;
  const slide = Math.max(CHANCE.near - Math.abs(loser.x - winner.x), (loser.pushVelocity * away) / (1 - FIGHTER.pushFriction));
  enter(loser, 'dizzy');
  loser.facing = away === 1 ? -1 : 1;
  loser.pushVelocity = away * slide * (1 - FIGHTER.pushFriction);
  winner.queued = [];
  fight.finale = { by, config: FINALES[winner.character]!, frame: -1 };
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
  return winner.state === 'idle' && settled(loser) && !isNear(gap) && gap <= CHANCE.far;
}

export function startFinale(fight: Fight): void {
  const { winner } = sides(fight, fight.finale!.by);
  winner.vx = 0;
  enter(winner, 'finale');
  fight.finale!.frame = 0;
}

/** Kaybedeni olduğu yerden düşürür. */
function drop(fight: Fight): void {
  const { loser } = sides(fight, fight.finale!.by);
  if (loser.state === 'knockdown') return;
  enter(loser, 'knockdown');
  loser.vy = 0;
}

/** Bitiriş yapılmadı veya geçildi: rakip olağan biçimde düşer, kazanan sevinir. */
export function dropNow(fight: Fight): void {
  const { finale } = fight;
  if (!finale) return;
  drop(fight);
  if (finale.frame < 0) fight.finale = null;
  else finale.frame = Math.max(finale.frame, finale.config.cheer);
}

/** Rakibin bitirişin bu karesindeki yüksekliği: yavaşça yükselir, sonra havada hafifçe salınır. */
export function floatHeight({ lift, top, drop, height }: FinaleConfig, frame: number): number {
  const t = Math.max(0, Math.min(1, (frame - lift) / (top - lift)));
  const settle = Math.min(1, Math.max(0, drop - frame) / 20);
  return height * t * t * (3 - 2 * t) + 0.04 * t * settle * Math.sin((frame - lift) / 11);
}

/** Bitirişi bir kare ilerletir. */
export function stepFinale(fight: Fight): void {
  const { finale, events } = fight;
  if (!finale || finale.frame < 0) return;
  const { config, by } = finale;
  const { loser } = sides(fight, by);
  const frame = ++finale.frame;
  for (const moment of ['slam', 'clap'] as const) if (frame === config[moment]) events.push({ type: 'finale', fighter: by, moment });
  if (frame === config.lift) enter(loser, 'float');
  if (loser.state === 'float') {
    loser.y = floatHeight(config, frame);
    loser.vy = 0;
  }
  if (frame === config.drop) drop(fight);
}
