import * as THREE from 'three';
import { ATTACKS, CHARACTERS, type AttackId, type SpecialId } from '../game/config';
import type { Fight, FightEvent, Projectile } from '../game/fight';
import type { Fighter } from '../game/fighter';
import { BOLT, FIRE, ICE, ROCK, STONE, WATER, WIND } from './acts/act';
import { Arcs } from './arcs';
import { Blaze } from './blaze';
import { Debris } from './debris';
import { elementOf, limbOf } from './element';
import { FinaleView } from './finales';
import { Litter } from './litter';
import { Particles, type Burst } from './particles';
import { PowerView } from './powers';
import { iceMaterial, ProjectileView } from './projectiles';

const SPARK = [0xffffff, 0xffe9a8, 0xffb347];
const GUARD = [0xffffff, 0x9cc8ff, 0x4f8dff];

/** Özel hareketlerin vuruş rengi. */
const ELEMENT: Record<SpecialId, readonly number[]> = {
  ember: FIRE, gale: WIND, tide: WATER, quake: ROCK, bolt: BOLT, frost: ICE,
};
const colorsOf = (attack: AttackId): readonly number[] => {
  const element = elementOf(attack);
  return element ? ELEMENT[element] : SPARK;
};
/** Kendi vuruşlarında elinin veya ayağının ardında kalan iz; Kor'unki alevdir. */
const STREAKS: Partial<Record<AttackId, Omit<Burst, 'x' | 'y' | 'count'>>> = {
  icepalm: { colors: ICE, speed: 0.5, life: 0.4, size: 0.03, alpha: 0.85, solid: 0.5, scatter: 0.12 },
  flurry: { colors: BOLT, speed: 0.8, life: 0.2, size: 0.02, stretch: 0.03, alpha: 0.9, scatter: 0.08 },
  spark: { colors: BOLT, speed: 1.4, life: 0.25, size: 0.022, stretch: 0.04, alpha: 0.9, scatter: 0.1 },
  blink: { colors: BOLT, speed: 0.8, life: 0.22, size: 0.022, stretch: 0.04, alpha: 0.9, scatter: 0.08 },
  anvil: { colors: ROCK, speed: 0.5, life: 0.4, size: 0.07, drag: 2, alpha: 0.4, solid: 1, scatter: 0.14 },
  swell: { colors: WATER, speed: 1.4, life: 0.5, size: 0.034, gravity: 7, alpha: 0.9, solid: 0.75, scatter: 0.14 },
  whirlkick: { colors: WIND, speed: 1.2, life: 0.32, size: 0.035, stretch: 0.05, alpha: 0.75, scatter: 0.16 },
};

type Hit = Extract<FightEvent, { type: 'hit' }>;
/** Tutuşan ellerin yüksekliği (metre). */
const HANDS = 1.3;

/** Dövüşçünün çizilen sağ yumruğu, sağ ayağı, sağ dizi ve başının tepesi. */
export interface Limbs {
  fist: THREE.Vector3;
  foot: THREE.Vector3;
  knee: THREE.Vector3;
  crown: THREE.Vector3;
  /** Başın yukarısının baktığı yön. */
  crownUp: THREE.Vector3;
}

/** Vuruş kıvılcımları ve özel hareketlerin görüntüsü. Dövüşü yalnızca izler. */
export class Effects {
  readonly root = new THREE.Group();
  readonly particles = new Particles();
  /** Yere göre değişen toz, yaprak, kar. */
  readonly litter = new Litter(this.particles);
  private readonly projectiles = new ProjectileView();
  private readonly blaze = new Blaze();
  readonly rocks = new Debris(new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), STONE);
  readonly shards = new Debris(iceMaterial(), ICE, 1.7);
  readonly arcs = new Arcs();
  private readonly finale = new FinaleView(this);
  private readonly powers = new PowerView(this);
  /** Yumrukların, dizlerin ve ayakların bir önceki çizimdeki yeri; alev aradaki yola yayılır. */
  private readonly last = [0, 1].map(() => ({ fist: new THREE.Vector3(), knee: new THREE.Vector3(), foot: new THREE.Vector3() }));
  /** Son çizimden beri geçen, donmamış adımlar. */
  private steps = 0;

  constructor() {
    this.root.add(this.finale.root, this.powers.root, this.projectiles.root, this.blaze.root, this.rocks.mesh, this.shards.mesh, this.litter.mesh, this.particles.mesh, this.arcs.mesh);
  }

  /** Dövüşün her adımından sonra çağrılır. */
  step(fight: Fight): void {
    for (const event of fight.events) {
      if (event.type === 'hit') this.hit(event);
      if (event.type === 'land' || event.type === 'dash') this.litter.puff(fight.fighters[event.fighter].x);
      if (event.type === 'part') this.flash(event.x, HANDS, GUARD, 0.5);
      if (event.type === 'erupt') {
        this.blaze.erupt(event.attack, event.fighter);
        if (event.attack === 'pillar') this.erupt(event.x);
      }
      if (event.type === 'stopped') {
        this.flash(event.x, event.y, ELEMENT[CHARACTERS[fight.fighters[event.fighter].character].special], 0.7);
        this.particles.emit({ x: event.x, y: event.y, colors: colorsOf(event.attack), count: 16, speed: 2.4, life: 0.5, size: 0.1, gravity: -2, drag: 3, alpha: 0.35, solid: 0.7, scatter: 0.4 });
      }
      if (event.type === 'reflected') {
        this.flash(event.x, event.y, WATER, 0.8);
        this.splash(event.x, event.y, 26);
      }
      if (event.type === 'absorbed') this.flash(event.x, event.y, ROCK, 0.7);
      if (event.type === 'fall') {
        const { x, facing } = fight.fighters[event.fighter];
        // Sırtüstü düşer: gövdesinin ortası ayaklarının gerisindedir.
        this.litter.slam(x - facing * 0.35);
      }
    }
    this.finale.step(fight);
    this.powers.step(fight);
    if (fight.frozen) return;
    this.steps++;
    for (const projectile of fight.projectiles) this.trail(projectile);
  }

  /** Her çizimde çağrılır. */
  draw(fight: Fight, limbs: readonly (Limbs | null)[], alpha: number, seconds: number): void {
    fight.fighters.forEach((f, i) => {
      const limb = limbs[i];
      if (!limb) return;
      const element = elementOf(f.attack);
      if (element && f.attack) {
        const part = limbOf(f.attack);
        const streak = STREAKS[f.attack];
        if (element === 'ember') this.flame(f, this.last[i][part], limb[part]);
        if (streak) this.streak(f, this.last[i][part], limb[part], streak);
      }
      if (f.attack === 'bolt') this.charge(f, limb);
      if (f.attack === 'frost') this.frostHand(f, limb.fist);
      this.last[i].fist.copy(limb.fist);
      this.last[i].knee.copy(limb.knee);
      this.last[i].foot.copy(limb.foot);
    });
    this.powers.draw(fight, limbs, this.steps, alpha, seconds);
    this.steps = 0;
    this.finale.draw(fight, limbs, seconds);
    this.projectiles.draw(fight.projectiles, fight.frozen ? 1 : alpha);
    // Vuruşta dövüş donarken taşlar da havada asılı kalır.
    const flow = fight.frozen ? seconds * 0.15 : seconds;
    this.blaze.draw(fight.projectiles, fight.frozen ? 1 : alpha, flow);
    this.rocks.draw(flow);
    this.shards.draw(flow);
    this.litter.draw(flow);
    this.arcs.draw(seconds);
    this.particles.draw(seconds);
  }

  private hit({ x, y, attack, blocked, ko, direction }: Hit): void {
    // Fırlatılan yere çarpar; oradan kıvılcım değil toz kalkar.
    if (ATTACKS[attack].grabs) return;
    const power = ko ? 1 : ATTACKS[attack].shake;
    const angle = direction === 1 ? 0.25 : Math.PI - 0.25;
    if (blocked) {
      this.flash(x, y, GUARD, 0.45);
      this.particles.emit({
        x, y, angle: angle + Math.PI, count: 10, colors: GUARD, speed: 4, spread: 1.1, life: 0.25, size: 0.02, stretch: 0.03, drag: 5,
      });
    } else {
      const colors = colorsOf(attack);
      this.flash(x, y, colors, 0.55 + power * 0.65);
      this.particles.emit({
        x, y, angle, colors, count: Math.round(12 + power * 30), speed: 5 + power * 5, spread: 0.9 + power * 0.5,
        life: 0.3 + power * 0.25, size: 0.022 + power * 0.012, stretch: 0.03, gravity: 9, drag: 3,
      });
    }
    const much = blocked ? 0.4 : 1;
    switch (attack) {
      case 'ember':
      case 'knee':
      case 'uppercut':
      case 'firewall':
      case 'pillar':
        if (blocked) return;
        this.particles.emit({
          x, y, colors: FIRE, count: 26, speed: 2.6, life: 0.6, size: 0.12, gravity: -3, drag: 3, alpha: 0.7, solid: 0.45, scatter: 0.3,
        });
        return;
      case 'tide':
      case 'whirlpool':
        return this.splash(x, 0.7, 46 * much);
      case 'whip':
      case 'backwash':
      case 'swell':
        return this.splash(x, y, 30 * much);
      case 'quake':
      case 'rampart':
      case 'anvil':
        this.rocks.throw({ x, y: 0.2, count: 9 * much, up: 4.4, forward: direction * 1.6, size: 0.09, life: 1.1 });
        this.dust(x, 24 * much, 1.8);
        return;
      case 'bolt':
      case 'blink':
      case 'snare':
      case 'skybolt':
      case 'spark':
        for (let i = 0; i < 6 * much; i++) {
          const way = Math.random() * Math.PI * 2;
          const reach = 0.45 + Math.random() * 0.6;
          this.arcs.add({ x, y }, { x: x + Math.cos(way) * reach, y: Math.max(0.05, y + Math.sin(way) * reach) }, 0.013, 0.2 + Math.random() * 0.2);
        }
        return;
      case 'frost':
      case 'spikes':
      case 'icepalm':
        this.shards.throw({ x, y, count: 12 * much, up: 2.4, forward: direction * 1.4, size: 0.055, life: 0.9 });
        this.mist(x, y, 14 * much);
        return;
    }
  }

  /** Vuruşun değdiği anda parlayan yıldız. */
  private flash(x: number, y: number, colors: readonly number[], size: number): void {
    const glow = { x, y, colors: colors.slice(0, 2), speed: 0.01, solid: 0.15 };
    this.particles.emit({ ...glow, count: 1, life: 0.12, size: size * 0.5, alpha: 0.6 });
    this.particles.emit({ ...glow, count: 9, speed: size * 9, life: 0.13, size: size * 0.05, stretch: 0.035, drag: 12 });
  }

  private splash(x: number, y: number, count: number): void {
    this.particles.emit({
      x, y, angle: Math.PI / 2, colors: WATER, count, speed: 5, spread: 1.1, life: 0.7, size: 0.035, stretch: 0.02, gravity: 10, alpha: 0.9, solid: 0.7, scatter: 0.5,
    });
  }

  private dust(x: number, count: number, speed: number): void {
    for (const angle of [0.2, Math.PI - 0.2]) {
      this.particles.emit({
        x, y: 0.06, angle, count: count / 2, colors: ROCK, speed, spread: 0.3, life: 0.6, size: 0.2, drag: 3, alpha: 0.16, solid: 1, scatter: 0.3,
      });
    }
  }

  private mist(x: number, y: number, count: number): void {
    this.particles.emit({ x, y, colors: ICE, count, speed: 0.9, life: 0.7, size: 0.16, drag: 2, alpha: 0.2, solid: 0.7, scatter: 0.4 });
  }

  /** Fırlatılan şeyin arkasında bıraktığı iz. */
  private trail({ x, direction, attack, frame }: Projectile): void {
    const { bottom, top } = ATTACKS[attack].box;
    const y = bottom + Math.random() * (top - bottom);
    const angle = direction === 1 ? Math.PI : 0;
    switch (attack) {
      case 'gale':
        this.particles.emit({
          x, y, angle, count: 2, colors: WIND, speed: 2.4, spread: 0.25, life: 0.35, size: 0.03, stretch: 0.05, alpha: 0.7,
        });
        return;
      case 'tide':
        this.particles.emit({
          x: x + direction * 0.3, y: 0.86, angle: direction === 1 ? 0.7 : Math.PI - 0.7, count: 2, colors: WATER, speed: 1.8, spread: 0.8,
          life: 0.45, size: 0.028, gravity: 9, alpha: 0.9, solid: 0.8, scatter: 0.25,
        });
        this.particles.emit({
          x: x - direction * 0.3, y: 0.05, angle, count: 1, colors: WATER, speed: 0.8, spread: 0.3, life: 0.5, size: 0.09, alpha: 0.35, solid: 0.8, scatter: 0.3,
        });
        return;
      case 'drift':
        this.particles.emit({
          x, y: 0.1 + Math.random() * 1.2, angle: direction === 1 ? 0.5 : Math.PI - 0.5, count: 3, colors: WIND, speed: 3.4, spread: 0.7, life: 0.35, size: 0.026, stretch: 0.05, alpha: 0.75,
          scatter: 0.7,
        });
        if (frame % 4 === 0) this.litter.puff(x);
        return;
      case 'firewall':
      case 'pillar':
        // Isınan yerden de tek tük kor yükselir; tehlike oradan belli olur.
        if (frame % 2 === 0) {
          this.particles.emit({
            x, y: 0.1, angle: Math.PI / 2, colors: FIRE, count: 1, speed: 2.6, spread: 0.35, life: 0.9, size: 0.018, gravity: -0.6, drag: 0.8, scatter: 0.6,
          });
        }
        return;
      case 'quake':
        this.rocks.throw({ x, y: 0.02, count: 2, up: 3, forward: direction * 0.4, size: frame % 3 === 0 ? 0.17 : 0.07, life: 0.75 });
        this.dust(x, 4, 0.8);
        return;
      case 'frost':
        this.particles.emit({
          x: x - direction * 0.2, y, angle, count: 2, colors: ICE, speed: 1, spread: 0.5, life: 0.5, size: 0.016, gravity: 1.5, alpha: 0.9, solid: 0.5, scatter: 0.12,
        });
        if (frame % 3 === 0) this.mist(x - direction * 0.3, (bottom + top) / 2, 1);
        return;
    }
  }

  /** Alev yerden fışkırır; taş ve kor saçar. */
  private erupt(x: number): void {
    this.rocks.throw({ x, y: 0.05, count: 6, up: 4.6, forward: 0, size: 0.06, life: 0.9 });
    this.particles.emit({
      x, y: 0.15, angle: Math.PI / 2, colors: FIRE, count: 26, speed: 7, spread: 0.45, life: 0.6, size: 0.02, stretch: 0.03, gravity: 5, drag: 1.5,
    });
    this.dust(x, 10, 2.2);
  }

  /** Kor'un yumruğu veya dizi yanar. */
  private flame(f: Fighter, from: THREE.Vector3, to: THREE.Vector3): void {
    const { startup, active } = ATTACKS[f.attack!];
    if (f.stateFrame < 3 || f.stateFrame > startup + active + 4) return;
    const burning = f.stateFrame >= startup / 2;
    const count = (burning ? 6 : 2) * Math.min(this.steps, 4);
    for (let i = 1; i <= count; i++) {
      this.particles.emit({
        x: from.x + ((to.x - from.x) * i) / count, y: from.y + ((to.y - from.y) * i) / count,
        colors: FIRE, count: 1, speed: 0.8, angle: Math.PI / 2, spread: 1,
        life: burning ? 0.4 : 0.25, size: burning ? 0.15 : 0.08, gravity: -3, alpha: 0.65, solid: 0.45, scatter: 0.1,
      });
    }
  }

  /** Kendi vuruşunun ardında kalan iz. */
  private streak(f: Fighter, from: THREE.Vector3, to: THREE.Vector3, look: Omit<Burst, 'x' | 'y' | 'count'>): void {
    const { startup, active } = ATTACKS[f.attack!];
    if (f.stateFrame < startup / 2 || f.stateFrame > startup + active + 2) return;
    const count = 5 * Math.min(this.steps, 4);
    for (let i = 1; i <= count; i++) this.particles.emit({ ...look, x: from.x + ((to.x - from.x) * i) / count, y: from.y + ((to.y - from.y) * i) / count, count: 1 });
  }

  /** Şimşek'in gövdesinde kıvılcımlar çakar, uçarken arkasında elektrik kalır. */
  private charge(f: Fighter, { fist, foot }: Limbs): void {
    const { startup, active } = ATTACKS.bolt;
    if (this.steps === 0 || f.stateFrame < 2 || f.stateFrame > startup + active) return;
    const near = () => ({ x: f.x + (Math.random() - 0.5) * 0.6, y: 0.2 + Math.random() * 1.5 });
    if (f.stateFrame < startup) {
      this.arcs.add(fist, near(), 0.008, 0.07);
      if (Math.random() < 0.6) this.arcs.add(near(), near(), 0.006, 0.07);
      return;
    }
    const behind = { x: foot.x - f.facing * (0.9 + Math.random() * 0.7), y: foot.y + (Math.random() - 0.5) * 0.7 };
    this.arcs.add(foot, behind, 0.014, 0.16);
    this.arcs.add(foot, near(), 0.008, 0.1);
    this.particles.emit({
      x: foot.x, y: foot.y, angle: f.facing === 1 ? Math.PI : 0, count: 3, colors: BOLT, speed: 5, spread: 0.6, life: 0.2, size: 0.016, stretch: 0.03,
    });
  }

  /** Ayaz'ın avcunda buz toplanır. */
  private frostHand(f: Fighter, { x, y }: THREE.Vector3): void {
    if (this.steps === 0 || f.stateFrame < 3 || f.stateFrame > ATTACKS.frost.startup) return;
    this.particles.emit({ x, y, colors: ICE, count: 2, speed: 0.5, life: 0.25, size: 0.03, alpha: 0.8, solid: 0.5, scatter: 0.2 });
    if (f.stateFrame % 3 === 0) this.mist(x, y, 1);
  }
}
