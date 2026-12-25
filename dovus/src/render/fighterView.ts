import * as THREE from 'three';
import type { Fighter } from '../game/fighter';
import { BLEND_FRAMES, ClipPlayer, hitClip, wrapClipTime, type ClipName } from './clips';
import { ContactShadow } from './contactShadow';
import type { FighterModel } from './models';
import { SkeletonPose } from './skeletonPose';

const HIT_FLASH = new THREE.Color(0xffd9c0);
const FROST = new THREE.Color(0x4aa8e8);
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
  /** Sağ ayağın son çizimdeki yeri. */
  readonly foot = new THREE.Vector3();
  readonly shadow: ContactShadow;
  /** Dövüşte olandan bağımsız gösterilen hareket: seçim ekranında zafer, maç başında tanıtım duruşu. */
  show: ClipName | null = null;
  /** Ayaz'ın buzu değince titreyip mavileşir; kendine gelince geçer. */
  private chill = 0;
  private readonly hand: THREE.Object3D;
  private readonly toe: THREE.Object3D;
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
  private flashColor = HIT_FLASH;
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
      const material = object.material as THREE.MeshStandardMaterial;
      material.emissiveIntensity = 1;
      this.materials.push(material);
    });
    const bone = (name: string): THREE.Object3D => {
      let found: THREE.Object3D = model.scene;
      model.scene.traverse((object) => {
        if (object.name.endsWith(name)) found = object;
      });
      return found;
    };
    this.hand = bone('RightHand');
    this.toe = bone('RightToeBase');
    this.shadow = new ContactShadow([
      { bone: bone('LeftFoot'), width: 0.5, dark: 0.55, rest: 0.1 },
      { bone: bone('RightFoot'), width: 0.5, dark: 0.55, rest: 0.1 },
      { bone: bone('Hips'), width: 1.7, dark: 0.75, rest: 0.1 },
    ]);
    this.body.add(model.scene);
    this.root.add(this.body);

    this.player = new ClipPlayer(model.table);
    this.pose = new SkeletonPose(model.scene, model.clips);
    this.turn = this.previousTurn = fighter.facing === 1 ? 0 : 1;
    this.lastHealth = fighter.health;
    this.position.set(fighter.x, fighter.y);
    this.previousPosition.copy(this.position);
  }

  /** Vuruş değdi. `height` gövdedeki yüksekliktir: 0 ayak, 1 baş. `step` çağrılmadan önce bildirilir. */
  struck(height: number): void {
    this.player.hit = hitClip(height);
  }

  /** Buz değdi. */
  freeze(): void {
    this.chill = 1;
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
    if (f.state !== 'hit') this.chill = Math.max(0, this.chill - 0.08);

    const goal = f.facing === 1 ? 0 : 1;
    this.turn += THREE.MathUtils.clamp(goal - this.turn, -TURN_SPEED, TURN_SPEED);

    if (this.player.step(f, this.show)) this.pose.remember();

    if (f.health < this.lastHealth) {
      this.flash = 1;
      this.flashColor = f.state === 'block' ? BLOCK_FLASH : HIT_FLASH;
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
    this.toe.getWorldPosition(this.foot);

    this.shadow.draw();

    for (const { emissive } of this.materials) {
      emissive.copy(this.flashColor).multiplyScalar(this.flash * 0.12);
      emissive.r += FROST.r * this.chill * 0.2;
      emissive.g += FROST.g * this.chill * 0.2;
      emissive.b += FROST.b * this.chill * 0.2;
    }
  }
}
