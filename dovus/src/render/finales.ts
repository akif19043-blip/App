import * as THREE from 'three';
import type { FinaleConfig, FinaleKind, SpecialId } from '../game/config';
import type { Fight } from '../game/fight';
import type { Finale } from '../game/finale';
import { between, type Act, type Kit, type Scene } from './acts/act';
import { Ebb, level } from './acts/ebb';
import { Garden } from './acts/garden';
import { heat, HotAir } from './acts/hotAir';
import { frozen, Rink } from './acts/rink';
import { Thunder, voltage } from './acts/thunder';
import { gust, Whirl } from './acts/whirl';
import type { Limbs } from './effects';

/** Rakibin ne kadar islendiği. Yalnızca ateşte ve yıldırımda olur; bitiriş geçilince artmaz. */
export function sooty({ config, frame: now, cut }: Pick<Finale, 'config' | 'frame' | 'cut'>): number {
  const frame = cut ?? now;
  if (config.kind === 'hotAir') return between(config.lift, config.clap, frame);
  if (config.kind === 'thunder') return 0.75 * between(config.strike, config.drop, frame);
  return 0;
}

interface Shine {
  special: SpecialId;
  /** Işığın gücü ve yüksekliği. */
  strength: number;
  y: number;
  /** Işık kazananda mı, rakipte mi? */
  on: 'winner' | 'loser';
}

/** Bitirişin çevreye verdiği ışık. */
export function shine(config: FinaleConfig, frame: number): Shine | null {
  const give = (special: SpecialId, strength: number, y: number, on: Shine['on'] = 'loser') => (strength > 0.01 ? { special, strength, y, on } : null);
  switch (config.kind) {
    case 'hotAir':
      return give('ember', heat(config, frame), 0.5);
    case 'whirl':
      return give('gale', 0.6 * gust(config, frame), 1.1);
    case 'ebb':
      return give('tide', Math.min(0.5, level(config, frame)), 0.7);
    case 'garden':
      return frame < config.bloom
        ? give('quake', 0.7 * between(config.stomp - 2, config.stomp, frame) * (1 - between(config.stomp + 6, config.deep, frame)), 0.4)
        : null;
    case 'thunder':
      return give('bolt', voltage(config, frame), 1.2, frame < config.strike ? 'winner' : 'loser');
    case 'rink':
      return give('frost', 0.75 * frozen(config, frame) * (1 - between(config.frozen + 10, config.drop, frame)), 0.4);
  }
}

type Acts = { [K in FinaleKind]: Act<K> };

/** Bitirişlerin görüntüsü. Dövüşü yalnızca okur. */
export class FinaleView {
  readonly root = new THREE.Group();
  private readonly acts: Acts;
  private playing: FinaleKind | null = null;
  /** Son çizimden beri geçen adımlar. */
  private steps = 0;
  private limbs: readonly (Limbs | null)[] = [null, null];

  constructor(kit: Kit) {
    this.acts = { hotAir: new HotAir(kit), whirl: new Whirl(kit), ebb: new Ebb(kit), garden: new Garden(kit), thunder: new Thunder(kit), rink: new Rink(kit) };
    for (const { root } of Object.values(this.acts)) this.root.add(root);
    this.play(null);
  }

  /** Dövüşün her adımından sonra çağrılır. */
  step(fight: Fight): void {
    const scene = this.scene(fight);
    if (!scene) return;
    this.steps++;
    for (const event of fight.events) if (event.type === 'finale') this.act(scene).moment(event.moment, scene);
  }

  /** Her çizimde çağrılır. */
  draw(fight: Fight, limbs: readonly (Limbs | null)[], seconds: number): void {
    const steps = Math.min(4, this.steps);
    this.steps = 0;
    this.limbs = limbs;
    const scene = this.scene(fight);
    this.play(scene?.config.kind ?? null);
    if (scene) this.act(scene).draw(scene, steps, seconds);
  }

  private act(scene: Scene): Act<FinaleKind> {
    return this.acts[scene.config.kind] as Act<FinaleKind>;
  }

  /** Yalnızca oynayan bitirişin görüntüsü çizilir. */
  private play(kind: FinaleKind | null): void {
    if (this.playing) {
      if (this.playing === kind) return;
      this.acts[this.playing].reset?.();
    }
    this.playing = kind;
    for (const [name, { root }] of Object.entries(this.acts)) root.visible = name === kind;
  }

  private scene({ finale, fighters }: Fight): Scene | null {
    if (!finale || finale.frame < 0) return null;
    const { by, config, frame, cut, away, winnerX, loserX } = finale;
    const other = by === 0 ? 1 : 0;
    return {
      config, frame, cut, away, winnerX, loserX, winner: fighters[by], loser: fighters[other],
      limbs: { winner: this.limbs[by] ?? null, loser: this.limbs[other] ?? null },
    };
  }
}
