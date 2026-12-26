import * as THREE from 'three';
import { ATTACKS, type SpecialId } from '../game/config';
import type { Fight } from '../game/fight';
import type { Limbs } from './effects';
import { elementOf, limbOf } from './element';
import { shine } from './finales';

/** Özel hareketlerin çevreye verdiği ışığın rengi. */
export const LIGHT: Record<SpecialId, number> = {
  ember: 0xff6a18, gale: 0x35f0c4, tide: 0x3a9cff, quake: 0xffa43c, bolt: 0xfff06a, frost: 0x6cc0ff,
};

/** Işığın gücü: hazırlanırken elde veya ayakta, vururken, fırlatılanın üstünde ve değdiği anda. */
const GATHER = 0.55;
const STRIKE = 1;
const FLYING = 0.85;
/** Isınan yer ve kurulu tuzak sönük, fışkıran alev güçlü ışır. */
const WARMING = 0.4;
const BURNING = 1.1;
/** Bundan uzun süre duran şey sönük ışır (kare). */
const LASTING = 60;
const IMPACT = 1.7;
const BLOCKED = 0.8;
/** Parlamanın ve ışığın saniyede sönme hızı. */
const FLASH_FADE = 7;
const FADE = 12;
/** Işık dövüşçülerin önünde durur ki kameraya bakan yüzleri aydınlansın (metre). */
const FRONT = 0.9;
/** Gücü 1 olan ışığın dövüşçülere ve yere etkisi. */
const POWER = 8;
const GROUND = 2.4;

export interface Source {
  x: number;
  y: number;
  strength: number;
  special: SpecialId;
  /** Yerin aydınlandığı derinlik. Yazılmazsa ışığın kendi derinliğidir. */
  z?: number;
}

/** O an ışık saçanlar. Dövüşü yalnızca okur. */
export function sources({ fighters, projectiles, finale }: Pick<Fight, 'fighters' | 'projectiles' | 'finale'>, limbs: readonly (Limbs | null)[]): Source[] {
  const found: Source[] = [];
  fighters.forEach((f, i) => {
    const limb = limbs[i];
    const special = elementOf(f.attack);
    if (!limb || !f.attack || !special) return;
    const { startup, active } = ATTACKS[f.attack];
    const flown = ATTACKS[f.attack].projectile !== undefined;
    const end = startup + (flown ? 0 : active);
    if (f.stateFrame > end) return;
    const { x, y } = limb[limbOf(f.attack)];
    const strength = f.stateFrame < startup ? GATHER * (f.stateFrame / startup) : STRIKE;
    found.push({ x, y, strength, special });
  });
  for (const { x, attack, frame } of projectiles) {
    const special = elementOf(attack);
    if (!special) continue;
    const { box, projectile } = ATTACKS[attack];
    const { delay = 0, speed, solid, frames } = projectile!;
    // Taş parlamaz.
    if (solid) continue;
    const warming = frame < delay;
    const trap = delay > 0 && frames - delay > LASTING;
    const strength = warming ? WARMING * (frame / delay) : trap ? WARMING : speed === 0 ? BURNING : FLYING;
    found.push({ x, y: warming ? 0.1 : (box.bottom + box.top) / 2, strength, special });
  }
  const lit = finale && shine(finale.config, finale.frame);
  if (lit) found.push({ x: fighters[lit.on === 'winner' ? finale.by : 1 - finale.by].x, y: lit.y, z: 0.1, strength: STRIKE * lit.strength, special: lit.special });
  return found;
}

/**
 * Özel hareketin rengi dövüşçülere ve yere vurur. Tek ışık vardır, o anki en güçlü kaynağı izler;
 * sayısı hiç değişmediği için ekran kartı oyun ortasında yeniden hazırlık yapıp takılmaz.
 */
export class Glow {
  readonly light = new THREE.PointLight(0xffffff, 0, 8, 2);
  /** Yerin fotoğrafı bu ışıkla aydınlanır (`arena.ts`). */
  readonly ground = { at: { value: new THREE.Vector3(0, 1, 0) }, color: { value: new THREE.Color(0) } };
  private readonly color = new THREE.Color();
  private strength = 0;
  /** Vuruşun değdiği andaki parlama. */
  private flash: Source | null = null;
  private time = 0;

  set enabled(on: boolean) {
    this.light.visible = on;
    if (!on) this.ground.color.value.setScalar(0);
  }

  /** Dövüşün her adımından sonra çağrılır. */
  step({ events }: Fight): void {
    for (const event of events) {
      const special = event.type === 'hit' ? elementOf(event.attack) : null;
      if (event.type !== 'hit' || !special) continue;
      this.flash = { x: event.x, y: event.y, strength: event.blocked ? BLOCKED : IMPACT, special };
    }
  }

  draw(fight: Fight, limbs: readonly (Limbs | null)[], seconds: number): void {
    const { light, ground, color, flash } = this;
    this.time += seconds;
    if (flash) {
      // Vuruşta dövüş donarken parlama da asılı kalır.
      if (!fight.frozen) flash.strength *= Math.exp(-FLASH_FADE * seconds);
      if (flash.strength < 0.02) this.flash = null;
    }
    if (!light.visible) return;
    const all = sources(fight, limbs);
    if (this.flash) all.push(this.flash);
    const best = all.reduce<Source | null>((a, b) => (a && a.strength >= b.strength ? a : b), null);
    const goal = best?.strength ?? 0;
    this.strength = goal > this.strength ? goal : goal + (this.strength - goal) * Math.exp(-FADE * seconds);
    if (best) {
      light.position.set(best.x, Math.max(best.y, 0.35), FRONT);
      color.set(LIGHT[best.special]);
      ground.at.value.copy(light.position).setZ(best.z ?? FRONT);
    }
    const flicker = best?.special === 'bolt' ? 0.65 + 0.35 * Math.sin(this.time * 90) : 0.93 + 0.07 * Math.sin(this.time * 31);
    const now = this.strength < 0.004 ? 0 : this.strength * flicker;
    light.color.copy(color);
    light.intensity = now * POWER;
    ground.color.value.copy(color).multiplyScalar(now * GROUND);
  }
}
