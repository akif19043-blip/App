import * as THREE from 'three';
import type { Fighter } from '../game/fighter';
import { idlePose, mix, PoseAnimator } from './pose';

export interface FighterColors {
  outfit: number;
  accent: number;
  skin: number;
}

const THIGH = 0.42;
const SHIN = 0.4;
const FOOT = 0.06;
const UPPER_ARM = 0.34;
const FOREARM = 0.32;

const HIT_FLASH = new THREE.Color(0xffffff);
const BLOCK_FLASH = new THREE.Color(0x4aa8ff);

/** Kutulardan yapılmış dövüşçü. Dövüş mantığını yalnızca okur, değiştirmez. */
export class FighterView {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly hips = new THREE.Group();
  private readonly torso = new THREE.Group();
  private readonly shadow: THREE.Mesh;
  private readonly materials: THREE.MeshLambertMaterial[] = [];

  private readonly frontArm: Limb;
  private readonly backArm: Limb;
  private readonly frontLeg: Limb;
  private readonly backLeg: Limb;

  private readonly animator = new PoseAnimator();
  private readonly pose = idlePose();
  private readonly previousPosition = new THREE.Vector2();
  /** Çizilen, yumuşatılmış konum. */
  readonly drawn = new THREE.Vector2();
  private readonly position = new THREE.Vector2();
  private turn: number;
  private previousTurn: number;
  private flash = 0;
  private lastHealth: number;

  constructor(fighter: Fighter, colors: FighterColors) {
    const outfit = this.material(colors.outfit);
    const accent = this.material(colors.accent);
    const skin = this.material(colors.skin);

    this.torso.add(
      box(0.26, 0.5, 0.4, outfit, 0, 0.29),
      box(0.28, 0.09, 0.42, accent, 0, 0.03),
      box(0.24, 0.26, 0.22, skin, 0.02, 0.72),
      box(0.26, 0.06, 0.24, accent, 0.02, 0.77),
    );
    this.frontArm = limb(UPPER_ARM, FOREARM, 0.12, outfit, skin, box(0.14, 0.14, 0.14, accent));
    this.backArm = limb(UPPER_ARM, FOREARM, 0.12, outfit, skin, box(0.14, 0.14, 0.14, accent));
    this.frontArm.upper.position.set(0, 0.48, 0.26);
    this.backArm.upper.position.set(0, 0.48, -0.26);
    this.torso.add(this.frontArm.upper, this.backArm.upper);

    this.frontLeg = limb(THIGH, SHIN, 0.16, outfit, outfit, box(0.26, 0.1, 0.15, accent, 0.05));
    this.backLeg = limb(THIGH, SHIN, 0.16, outfit, outfit, box(0.26, 0.1, 0.15, accent, 0.05));
    this.frontLeg.upper.position.z = 0.12;
    this.backLeg.upper.position.z = -0.12;

    this.hips.add(this.torso, this.frontLeg.upper, this.backLeg.upper);
    this.body.add(this.hips);

    this.shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.42, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.4, depthWrite: false }),
    );
    this.shadow.position.y = 0.01;
    this.root.add(this.body, this.shadow);

    this.turn = this.previousTurn = facingAngle(fighter);
    this.lastHealth = fighter.health;
    this.position.set(fighter.x, fighter.y);
    this.previousPosition.copy(this.position);
  }

  /** Dövüşün her sabit adımından sonra çağrılır. */
  step(f: Fighter): void {
    this.previousPosition.copy(this.position);
    this.position.set(f.x, f.y);
    this.previousTurn = this.turn;
    this.turn += (facingAngle(f) - this.turn) * 0.35;
    this.animator.step(f);

    this.flash = Math.max(0, this.flash - 0.12);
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
    this.root.position.x = x;
    this.shadow.scale.setScalar(1 - Math.min(y, 2) * 0.25);
    this.body.rotation.y = THREE.MathUtils.lerp(this.previousTurn, this.turn, alpha);

    const pose = mix(this.pose, this.animator.previous, this.animator.current, alpha);
    this.torso.rotation.z = pose.lean;
    this.frontArm.bend(pose.frontShoulder, pose.frontElbow);
    this.backArm.bend(pose.backShoulder, pose.backElbow);
    this.frontLeg.bend(pose.frontHip, pose.frontKnee);
    this.backLeg.bend(pose.backHip, pose.backKnee);

    // Yerdeyken kalça, en alttaki ayak yere değecek yüksekliktedir. Havada bacaklar
    // toplanınca vücut alçalmaz. Devrilince yere yatar.
    const legs = Math.max(
      legDrop(pose.frontHip, pose.frontKnee),
      legDrop(pose.backHip, pose.backKnee),
    );
    const standing = THREE.MathUtils.lerp(legs, THIGH + SHIN, Math.min(1, y / 0.6)) + FOOT;
    this.hips.position.set(pose.shift, THREE.MathUtils.lerp(standing, 0.16, Math.sin(pose.fall)), 0);
    this.hips.rotation.z = pose.fall;
    this.body.position.y = y;

    for (const material of this.materials) material.emissiveIntensity = this.flash * 0.8;
  }

  private material(color: number): THREE.MeshLambertMaterial {
    const material = new THREE.MeshLambertMaterial({ color, emissiveIntensity: 0 });
    this.materials.push(material);
    return material;
  }
}

function facingAngle(f: Fighter): number {
  return f.facing === 1 ? 0 : Math.PI;
}

function legDrop(hip: number, knee: number): number {
  return THIGH * Math.cos(hip) + SHIN * Math.cos(hip + knee);
}

function box(
  width: number,
  height: number,
  depth: number,
  material: THREE.Material,
  x = 0,
  y = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  mesh.position.set(x, y, 0);
  return mesh;
}

interface Limb {
  upper: THREE.Group;
  bend(root: number, middle: number): void;
}

/** İki parçalı kol veya bacak; ucunda yumruk veya ayak vardır. */
function limb(
  upperLength: number,
  lowerLength: number,
  thickness: number,
  upperMaterial: THREE.Material,
  lowerMaterial: THREE.Material,
  end: THREE.Mesh,
): Limb {
  const upper = new THREE.Group();
  const lower = new THREE.Group();
  const slim = thickness * 0.85;
  upper.add(box(thickness, upperLength, thickness, upperMaterial, 0, -upperLength / 2), lower);
  lower.position.y = -upperLength;
  lower.add(box(slim, lowerLength, slim, lowerMaterial, 0, -lowerLength / 2), end);
  end.position.y = -lowerLength;
  return {
    upper,
    bend(root, middle) {
      upper.rotation.z = root;
      lower.rotation.z = middle;
    },
  };
}
