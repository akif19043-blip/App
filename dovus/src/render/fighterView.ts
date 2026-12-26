import * as THREE from 'three';
import { ATTACKS, FIGHTER } from '../game/config';
import type { Fighter } from '../game/fighter';
import { clipFor, ClipPlayer, hitClip, openHand, raisedFingers, wrapClipTime, type ClipName } from './clips';
import { ContactShadow } from './contactShadow';
import { EXPRESSIONS, Face, lookFor } from './face';
import type { FighterModel } from './models';
import { CRUST } from './outfits';
import { Morphs } from './morphs';
import { SkeletonPose } from './skeletonPose';
import { Sway } from './sway';

const HIT_FLASH = new THREE.Color(0xffd9c0);
const FROST = new THREE.Color(0x4aa8e8);
const BLOCK_FLASH = new THREE.Color(0x3f8fff);
/** Donma sırasında vurulanın titremesi (metre). */
const SHIVER = 0.03;
/** Rakibe dönmenin kare başına payı. */
const TURN_SPEED = 1 / 9;
const WHOLE_TURN = 2 * Math.PI;
/** Hortumun kaldırdığı kişinin karede döndüğü açı. */
const TWIRL = WHOLE_TURN / 22;
/** Hareketlerin yazıldığı boy; `blender/motion.py` ile aynıdır (metre). */
const DRAWN_HEIGHT = 1.8;

/** Bir dövüşçünün 3D modeli. Dövüş mantığını yalnızca okur, değiştirmez. */
export class FighterView {
  readonly root = new THREE.Group();
  /** Çizilen, yumuşatılmış konum. */
  readonly drawn = new THREE.Vector2();
  /** Sağ yumruğun son çizimdeki yeri. */
  readonly fist = new THREE.Vector3();
  /** Sağ ayağın son çizimdeki yeri. */
  readonly foot = new THREE.Vector3();
  /** Sağ dizin son çizimdeki yeri. */
  readonly knee = new THREE.Vector3();
  /** Başın son çizimdeki tepesi ve başın yukarısının baktığı yön. */
  readonly crown = new THREE.Vector3();
  readonly crownUp = new THREE.Vector3(0, 1, 0);
  readonly shadow: ContactShadow;
  /** Dövüşte olandan bağımsız gösterilen hareket: seçim ekranında zafer, maç başında tanıtım duruşu. */
  show: ClipName | null = null;
  /** Üstündeki is, 0 ile 1 arası. Yeni rauntta temizlenir. */
  soot = 0;
  /** Ayaz'ın buzu değince titreyip mavileşir; kendine gelince geçer. */
  private chill = 0;
  /** Gövdesini kaplayan taş veya kırağı, 0 ile 1 arası. */
  private crust = 0;
  private readonly hand: THREE.Object3D;
  private readonly toe: THREE.Object3D;
  private readonly shin: THREE.Object3D;
  private readonly head: THREE.Object3D;
  /** Dövüşçünün boyu ve başının boynundan tepesine uzunluğu. */
  private readonly height: number;
  private readonly headLength: number;
  private readonly body = new THREE.Group();
  private readonly materials: THREE.MeshStandardMaterial[] = [];
  private readonly player: ClipPlayer;
  private readonly pose: SkeletonPose;
  private readonly morphs: Morphs;
  private readonly face = new Face();
  private readonly sway: Sway;
  /** Sol ve sağ elin açıklığı: son çizimde ve başlamış geçişten önce. */
  private readonly hands: [number, number] = [0, 0];
  private handsFrom: [number, number] = [0, 0];
  private expressive = true;
  /** Son çizimde biçimler kullanıldı mı? */
  private morphed = true;
  private swaying = true;

  private readonly previousPosition = new THREE.Vector2();
  private readonly position = new THREE.Vector2();
  /** 0: sağa bakıyor, 1: sola bakıyor. */
  private turn: number;
  private previousTurn: number;
  /** Bitirişte kendi çevresinde döndüğü açı. */
  private spin = 0;
  private previousSpin = 0;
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
    let standing = 0;
    let neck = 0;
    model.scene.traverse((object) => {
      if (!(object instanceof THREE.SkinnedMesh)) return;
      const points = (object.geometry as THREE.BufferGeometry).getAttribute('position');
      for (let i = 0; i < points.count; i++) standing = Math.max(standing, points.getY(i));
      const head = object.skeleton.bones.findIndex(({ name }) => name.endsWith('Head'));
      neck = this.crown.setFromMatrixPosition(object.skeleton.boneInverses[head].clone().invert()).y;
      object.castShadow = true;
      // Saç tutamları birbirine gölge düşürünce kara benekler olur.
      object.receiveShadow = !(object.material as THREE.Material).name.endsWith('_hair');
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
    this.shin = bone('RightLeg');
    this.head = bone('Head');
    this.height = standing;
    this.headLength = standing - neck;
    this.shadow = new ContactShadow([
      { bone: bone('LeftFoot'), width: 0.5, dark: 0.55, rest: 0.1 },
      { bone: bone('RightFoot'), width: 0.5, dark: 0.55, rest: 0.1 },
      { bone: bone('Hips'), width: 1.7, dark: 0.75, rest: 0.1 },
    ]);
    this.body.add(model.scene);
    this.root.add(this.body);

    this.player = new ClipPlayer(model.table);
    this.pose = new SkeletonPose(model.scene, model.clips);
    this.morphs = new Morphs(model.scene);
    this.sway = new Sway(model.scene);
    this.turn = this.previousTurn = fighter.facing === 1 ? 0 : 1;
    this.lastHealth = fighter.health;
    this.position.set(fighter.x, fighter.y);
    this.previousPosition.copy(this.position);
  }

  private cover(kind: keyof typeof CRUST, goal: number, speed: number): void {
    const { crustDark, crustLight, crustEdge } = this.model.dye;
    const { dark, light, edge } = CRUST[kind];
    crustDark.value.copy(dark);
    crustLight.value.copy(light);
    crustEdge.value = edge;
    this.crust = Math.min(goal, this.crust + speed);
  }

  /** Vuruş değdi. `height` gövdedeki yüksekliktir: 0 ayak, 1 baş. `step` çağrılmadan önce bildirilir. */
  struck(height: number): void {
    this.player.hit = hitClip(height);
  }

  /** Buz değdi. */
  freeze(): void {
    this.chill = 1;
  }

  /** Yüz ifadeleri ve açılan eller. Yavaş telefonda bitiriş dışında kapanır. */
  set expressions(on: boolean) {
    this.expressive = on;
  }

  /** Sallanan kuşak, saç ve kol uçları. Yavaş telefonda kapanır. */
  set cloth(on: boolean) {
    this.swaying = on;
    if (!on) this.sway.reset();
  }

  /** Dövüşün her sabit adımından sonra çağrılır. `frozen`: bu adımda kimse kımıldamadı. `spin`: kendi çevresinde dönüyorsa açısı. */
  step(f: Fighter, frozen: boolean, spin: number | null = null): void {
    this.previousPosition.copy(this.position);
    this.position.set(f.x, f.y);
    this.previousTurn = this.turn;
    if (f.health === FIGHTER.maxHealth) this.soot = 0;
    this.flash = Math.max(0, this.flash - 0.12);
    this.model.dye.surface.charged = f.specialWait === 0;
    this.model.dye.surface.step();
    // Vuruş anında dövüş donsa da yüz tepki verir.
    this.face.step(lookFor(f, this.show ?? clipFor(f, this.player.hit)));
    if (frozen) {
      const struck = f.stun > 0 || f.state === 'knockdown' || f.state === 'dizzy';
      this.shiver = struck ? (this.shiver > 0 ? -SHIVER : SHIVER) : 0;
      return this.player.hold();
    }
    this.shiver = 0;
    // Yavaşça taş kesilir, bir anda dökülür.
    if (f.armour > 0) this.cover('stone', 1, 0.09);
    // Karda yavaşlayanın üstü yer yer kırağı tutar.
    else if (f.slowed > 0) this.cover('frost', Math.min(0.46, f.slowed / 40), 0.03);
    else this.crust = Math.max(0, this.crust - 0.25);
    if (f.state !== 'hit') this.chill = Math.max(0, this.chill - 0.08);

    const goal = f.facing === 1 ? 0 : 1;
    // Kaybolan bir an görünmez; öbür yanda dönmüş olarak belirir, aradan kaymaz.
    const { evades: gone, behind } = (f.attack && ATTACKS[f.attack]) || {};
    this.body.visible = this.shadow.root.visible = !behind || !gone || f.stateFrame < gone[0] || f.stateFrame >= gone[1];
    if (behind && f.stateFrame === behind.at) {
      this.previousPosition.copy(this.position);
      this.turn = this.previousTurn = goal;
    }
    // Atan, dönüşünün ortasında aynalanır. Animasyon o karede aynanın tersine yazılmıştır; geçiş görünmez.
    const mirrored = f.state === 'throw' && goal !== this.turn;
    if (mirrored) this.turn = this.previousTurn = goal;
    this.turn += THREE.MathUtils.clamp(goal - this.turn, -TURN_SPEED, TURN_SPEED);

    this.previousSpin = this.spin;
    if (spin !== null) this.spin = spin;
    else if (f.state === 'aloft') this.spin += TWIRL;
    else if (this.spin !== 0) {
      // Dönmesi yarıda kesilen, en yakın tam dönüşe usulca varır.
      const whole = Math.round(this.spin / WHOLE_TURN) * WHOLE_TURN;
      this.spin += (whole - this.spin) * 0.2;
      if (Math.abs(whole - this.spin) < 0.01) this.spin = this.previousSpin = 0;
    }

    if (this.player.step(f, this.show)) {
      this.pose.remember();
      this.handsFrom = [...this.hands];
    }
    if (mirrored) this.player.cut();

    if (f.health < this.lastHealth) {
      this.flash = 1;
      this.flashColor = f.state === 'block' ? BLOCK_FLASH : HIT_FLASH;
    }
    this.lastHealth = f.health;
  }

  /** Her çizimde çağrılır; son iki adımın arasını yumuşatır. `flow`: oyunda geçen süre (saniye). */
  draw(alpha: number, flow: number): void {
    const { x, y } = this.drawn.lerpVectors(this.previousPosition, this.position, alpha);
    // Uzun boylu olan da kısa boylu olan da beline kadar gömülür.
    this.root.position.set(x + this.shiver, y < 0 ? (y * this.height) / DRAWN_HEIGHT : y, 0);

    // Sola bakan dövüşçü aynalanır: göğsü hep kameraya dönük kalır. Dönerken
    // kameraya baktığı anda aynalandığı için geçiş görünmez.
    const turn = THREE.MathUtils.lerp(this.previousTurn, this.turn, alpha);
    this.body.rotation.y = -Math.PI * turn + THREE.MathUtils.lerp(this.previousSpin, this.spin, alpha);
    this.body.scale.z = turn < 0.5 ? 1 : -1;

    const { clip, previousTime, time, age, blend: frames } = this.player;
    const info = this.model.table[clip];
    const frame = wrapClipTime(THREE.MathUtils.lerp(previousTime, time, alpha), info);
    const blend = THREE.MathUtils.smoothstep(age + alpha, 0, frames);
    this.pose.apply(clip, frame, blend);
    for (const side of [0, 1] as const) this.hands[side] = THREE.MathUtils.lerp(this.handsFrom[side], openHand(info, side, frame), blend);
    // Bitirişte hız yetişmese de parmaklar görünür; yoksa sayma anlaşılmaz.
    const expressive = this.expressive || clip === 'finale';
    if (this.morphed && !expressive) this.morphs.reset();
    this.morphed = expressive;
    if (expressive) {
      const raised = raisedFingers(info, frame) * blend;
      for (const finger of [1, 2, 3]) this.morphs.set(`finger_${finger}`, THREE.MathUtils.clamp(raised - finger + 1, 0, 1));
      this.morphs.set('open_left', this.hands[0]);
      this.morphs.set('open_right', this.hands[1]);
      for (const name of EXPRESSIONS) this.morphs.set(name, this.face.weights[name]);
    }
    if (this.swaying) {
      this.root.updateMatrixWorld(true);
      this.sway.draw(flow);
    }
    this.hand.getWorldPosition(this.fist);
    this.toe.getWorldPosition(this.foot);
    this.shin.getWorldPosition(this.knee);
    this.head.getWorldPosition(this.crown);
    this.crownUp.setFromMatrixColumn(this.head.matrixWorld, 1).normalize();
    this.crown.addScaledVector(this.crownUp, this.headLength);

    this.shadow.draw();
    this.model.dye.soot.value = this.soot;
    this.model.dye.crust.value = this.crust;

    for (const { emissive } of this.materials) {
      emissive.copy(this.flashColor).multiplyScalar(this.flash * 0.12);
      emissive.r += FROST.r * this.chill * 0.2;
      emissive.g += FROST.g * this.chill * 0.2;
      emissive.b += FROST.b * this.chill * 0.2;
    }
  }
}
