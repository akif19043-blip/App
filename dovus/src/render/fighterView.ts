import * as THREE from 'three';
import type { Fighter } from '../game/fighter';
import { BLEND_FRAMES, ClipPlayer, wrapClipTime } from './clips';
import type { FighterModel } from './models';
import { SkeletonPose } from './skeletonPose';

const HIT_FLASH = new THREE.Color(0xffd9c0);
const BLOCK_FLASH = new THREE.Color(0x3f8fff);
/** Donma sırasında vurulanın titremesi (metre). */
const SHIVER = 0.03;
/** Rakibe dönmenin kare başına payı. */
const TURN_SPEED = 1 / 9;

/** Bir dövüşçünün 3D modeli. Dövüş mantığını yalnızca okur, değiştirmez. */
export class FighterView {
  readonly root = new THREE.Group();
  /** Çizilen, yumuşatılmış konum. */
  readonly drawn = new THREE.Vector2();
  /** Sağ yumruğun son çizimdeki yeri. */
  readonly fist = new THREE.Vector3();
  private readonly hand: THREE.Object3D;
  private readonly body = new THREE.Group();
  private readonly materials: THREE.MeshStandardMaterial[] = [];
  private readonly player: ClipPlayer;
  private readonly pose: SkeletonPose;

  private readonly previousPosition = new THREE.Vector2();
  private readonly position = new THREE.Vector2();
  /** 0: sağa bakıyor, 1: sola bakıyor. */
  private turn: number;
  private previousTurn: number;
  private flash = 0;
  private shiver = 0;
  private lastHealth: number;

  constructor(
    fighter: Fighter,
    private readonly model: FighterModel,
  ) {
    // Model +Z yönüne bakar; oyunda ileri yön +X.
    model.scene.rotation.y = Math.PI / 2;
    model.scene.traverse((object) => {
      if (!(object instanceof THREE.SkinnedMesh)) return;
      object.castShadow = true;
      object.receiveShadow = true;
      // Kutusu dinlenme pozuna göre hesaplanır; tekme atarken yanlışlıkla gizlenmesin.
      object.frustumCulled = false;
      this.materials.push(object.material as THREE.MeshStandardMaterial);
    });
    let hand: THREE.Object3D = model.scene;
    model.scene.traverse((object) => {
      if (object.name.endsWith('RightHand')) hand = object;
    });
    this.hand = hand;
    this.body.add(model.scene);
    this.root.add(this.body);

    this.player = new ClipPlayer(model.table);
    this.pose = new SkeletonPose(model.scene, model.clips);
    this.turn = this.previousTurn = fighter.facing === 1 ? 0 : 1;
    this.lastHealth = fighter.health;
    this.position.set(fighter.x, fighter.y);
    this.previousPosition.copy(this.position);
  }

  /** Dövüşün her sabit adımından sonra çağrılır. `frozen`: bu adımda kimse kımıldamadı. */
  step(f: Fighter, frozen: boolean): void {
    this.previousPosition.copy(this.position);
    this.position.set(f.x, f.y);
    this.previousTurn = this.turn;
    this.flash = Math.max(0, this.flash - 0.12);
    if (frozen) {
      const struck = f.stun > 0 || f.state === 'knockdown';
      this.shiver = struck ? (this.shiver > 0 ? -SHIVER : SHIVER) : 0;
      return this.player.hold();
    }
    this.shiver = 0;

    const goal = f.facing === 1 ? 0 : 1;
    this.turn += THREE.MathUtils.clamp(goal - this.turn, -TURN_SPEED, TURN_SPEED);

    if (this.player.step(f)) this.pose.remember();

    if (f.health < this.lastHealth) {
      this.flash = 1;
      const color = f.state === 'block' ? BLOCK_FLASH : HIT_FLASH;
      for (const material of this.materials) material.emissive.copy(color);
    }
    this.lastHealth = f.health;
  }

  /** Her çizimde çağrılır; son iki adımın arasını yumuşatır. */
  draw(alpha: number): void {
    const { x, y } = this.drawn.lerpVectors(this.previousPosition, this.position, alpha);
    this.root.position.set(x + this.shiver, y, 0);

    // Sola bakan dövüşçü aynalanır: göğsü hep kameraya dönük kalır. Dönerken
    // kameraya baktığı anda aynalandığı için geçiş görünmez.
    const turn = THREE.MathUtils.lerp(this.previousTurn, this.turn, alpha);
    this.body.rotation.y = -Math.PI * turn;
    this.body.scale.z = turn < 0.5 ? 1 : -1;

    const { clip, previousTime, time, age } = this.player;
    const frame = wrapClipTime(THREE.MathUtils.lerp(previousTime, time, alpha), this.model.table[clip]);
    const blend = THREE.MathUtils.smoothstep(age + alpha, 0, BLEND_FRAMES[clip]);
    this.pose.apply(clip, frame, blend);
    this.hand.getWorldPosition(this.fist);

    for (const material of this.materials) material.emissiveIntensity = this.flash * 0.22;
  }
}
