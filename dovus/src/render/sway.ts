import * as THREE from 'three';

interface Cloth {
  /** Kemikten ucuna uzaklık (metre). */
  length: number;
  /** Duruşuna dönme isteği ve yavaşlama. Büyük olan daha diri durur. */
  spring: number;
  drag: number;
  /** Yerçekimi (m/s²). Kuşak aşağı sarkar, saç dik kalır. */
  gravity: number;
  /** Duruşundan en çok ne kadar ayrılabileceği (radyan). */
  limit: number;
  /** Uyluğun içine girmesin. */
  hitsLegs?: boolean;
  /** Geniş kumaş hep bacağın kendi yanında (önünde ya da arkasında) kalır: uyluğa uzaklığı ve yarı genişliği (metre). */
  apron?: { room: number; half: number };
  /** Rüzgârın dışarı doğru ittiği güç (m/s²); kumaş dalgalanır. */
  wind?: number;
}

/** `blender/fighters.py` içindeki sallanan kemikler; adları `Sway` ile başlar. */
const CLOTHS: Record<string, Cloth> = {
  Tail: { length: 0.15, spring: 26, drag: 4.5, gravity: 9.8, limit: 1.5, hitsLegs: true },
  /** Dize inen önlük ve arkadaki etek: kuşaktan uzun ve ağır. */
  Panel: { length: 0.22, spring: 24, drag: 4.2, gravity: 9.8, limit: 1.3, apron: { room: 0.14, half: 0.09 } },
  Train: { length: 0.18, spring: 24, drag: 4.2, gravity: 9.8, limit: 0.5, apron: { room: 0.098, half: 0.03 } },
  /** Poyraz'ın atkısı ve ceketinin kuyrukları: rüzgâr hiç dinmez. */
  Scarf: { length: 0.2, spring: 26, drag: 4.4, gravity: 7, limit: 1.1, wind: 5 },
  Gale: { length: 0.2, spring: 26, drag: 4.2, gravity: 9.8, limit: 0.7, apron: { room: 0.098, half: 0.03 }, wind: 6 },
  Hair: { length: 0.16, spring: 520, drag: 15, gravity: 0, limit: 0.2 },
  /** At kuyruğu: enseden sarkar, boyna dolanmaz. */
  Pony: { length: 0.15, spring: 34, drag: 4.6, gravity: 9.8, limit: 0.6 },
  Sleeve: { length: 0.2, spring: 70, drag: 7, gravity: 9.8, limit: 1.1 },
  Hem: { length: 0.3, spring: 300, drag: 13, gravity: 0, limit: 0.13 },
};
const PREFIX = 'Sway';
/** Bundan uzun adım parçalara bölünür; yavaş telefonda da aynı sallanır. */
const STEP = 1 / 60;
/** Bu kadar uzağa giden yer değiştirmiştir (yeni raunt); sallanma baştan başlar. */
const JUMP = 1;

const inverse = new THREE.Matrix4();
const newHead = new THREE.Vector3();
const newGoal = new THREE.Vector3();
const goal = new THREE.Vector3();
const head = new THREE.Vector3();
const arm = new THREE.Vector3();
const local = new THREE.Vector3();
const near = new THREE.Vector3();
const way = new THREE.Vector3();
const turn = new THREE.Quaternion();

/** Uyluk: kalçadan dize uzanan, kumaşın giremediği silindir. */
interface Leg {
  hip: THREE.Object3D;
  knee: THREE.Object3D;
  from: THREE.Vector3;
  to: THREE.Vector3;
}

class Strand {
  /** Ucun dünyadaki yeri ve hızı. */
  readonly tip = new THREE.Vector3();
  readonly velocity = new THREE.Vector3();
  /** Son çizimde kemiğin ve ucun duruşunun yeri. */
  readonly lastHead = new THREE.Vector3();
  readonly lastGoal = new THREE.Vector3();
  settled = false;
  /** Rüzgârın saati (saniye); her kumaş başka yerden başlar. */
  blown = 0;

  constructor(
    readonly bone: THREE.Bone,
    readonly cloth: Cloth,
    /** Kemiğin duruşu, üst kemiğe göre. */
    readonly rest: THREE.Quaternion,
    /** Ucun baktığı yön, üst kemiğe göre. */
    readonly along: THREE.Vector3,
    /** Dinlenirken ucun uyluğun ortasına uzaklığı. */
    readonly clearance: number,
    /** Sallanmayan ilk üst kemik ve kumaşın ona göre baktığı yön. */
    readonly body: THREE.Object3D,
    readonly outward: THREE.Vector3,
  ) {}
}

/**
 * Kuşak, saç ve kol uçlarını geriden getirir: her uç bir yayla duruşuna bağlı bir
 * noktadır. Fizik motoru değildir, dövüşü etkilemez.
 */
export class Sway {
  private readonly strands: Strand[] = [];
  private readonly legs: Leg[] = [];

  constructor(root: THREE.Object3D) {
    let skeleton: THREE.Skeleton | null = null;
    root.traverse((object) => {
      if (object instanceof THREE.SkinnedMesh) skeleton ??= object.skeleton;
    });
    if (!skeleton) return;
    const { bones, boneInverses } = skeleton as THREE.Skeleton;
    const bound = new Map(bones.map((bone, i) => [bone as THREE.Object3D, boneInverses[i].clone().invert()]));
    const place = (bone: THREE.Object3D) => new THREE.Vector3().setFromMatrixPosition(bound.get(bone)!);
    const named = (name: string) => bones.find((bone) => bone.name.endsWith(name));
    for (const side of ['Left', 'Right']) {
      const [hip, knee] = [named(`${side}UpLeg`), named(`${side}Leg`)];
      if (hip && knee) this.legs.push({ hip, knee, from: new THREE.Vector3(), to: new THREE.Vector3() });
    }
    for (const bone of bones) {
      const [, kind] = bone.name.match(/Sway([A-Z][a-z]+)/) ?? [];
      const cloth = CLOTHS[kind];
      if (!cloth || !bone.parent || !bound.has(bone.parent)) continue;
      const relative = bound.get(bone.parent)!.clone().invert().multiply(bound.get(bone)!);
      const rest = new THREE.Quaternion().setFromRotationMatrix(relative);
      const along = new THREE.Vector3(0, 1, 0).applyQuaternion(rest);
      const tip = new THREE.Vector3(0, cloth.length, 0).applyMatrix4(bound.get(bone)!);
      // Kalçadan bakınca kumaşın önde mi arkada mı durduğu; kendi üst kemiği de sallandığı için kalçaya göre tutulur.
      let body = bone.parent;
      while (Sway.owns(body.name) && body.parent && bound.has(body.parent)) body = body.parent;
      const outward = tip.clone().sub(place(body)).setX(0).setY(0).normalize().transformDirection(bound.get(body)!.clone().invert());
      const distances = this.legs.map(({ hip, knee }) => nearest(tip, place(hip), place(knee), near).distanceTo(tip));
      this.strands.push(new Strand(bone, cloth, rest, along, cloth.hitsLegs ? Math.min(...distances) * 0.96 : 0, body, outward));
    }
  }

  /** Bu kemiği sallanma çevirir; hareketler ona dokunmaz. */
  static owns(name: string): boolean {
    return name.includes(PREFIX);
  }

  /** Poz yazıldıktan sonra, her çizimde çağrılır. */
  draw(seconds: number): void {
    if (!this.strands.length) return;
    for (const { hip, knee, from, to } of this.legs) {
      hip.getWorldPosition(from);
      knee.getWorldPosition(to);
    }
    const steps = Math.min(4, Math.ceil(seconds / STEP - 0.01));
    // Zincirde üst kemik önce gelir; alttaki onun yeni yerinden başlar.
    for (const strand of this.strands) this.swing(strand, steps, Math.min(seconds, STEP * 4) / Math.max(1, steps));
  }

  /** Kumaşı duruşuna döndürür. Yavaş telefonda sallanma kapanınca çağrılır. */
  reset(): void {
    for (const strand of this.strands) {
      strand.bone.quaternion.copy(strand.rest);
      strand.settled = false;
    }
  }

  private swing(strand: Strand, steps: number, dt: number): void {
    const { bone, cloth, rest, along, tip, velocity, lastHead, lastGoal } = strand;
    const parent = bone.parent!;
    parent.updateWorldMatrix(false, false);
    newHead.copy(bone.position).applyMatrix4(parent.matrixWorld);
    newGoal.copy(along).multiplyScalar(cloth.length).add(bone.position).applyMatrix4(parent.matrixWorld);
    if (!strand.settled || tip.distanceTo(newGoal) > JUMP) {
      tip.copy(newGoal);
      lastGoal.copy(newGoal);
      lastHead.copy(newHead);
      velocity.set(0, 0, 0);
      strand.settled = true;
    }
    for (let i = 1; i <= steps; i++) {
      // Dövüşçü de adım adım ilerler; yoksa yavaş telefonda kumaş her çizimde silkelenir.
      goal.lerpVectors(lastGoal, newGoal, i / steps);
      head.lerpVectors(lastHead, newHead, i / steps);
      velocity.addScaledVector(arm.subVectors(goal, tip), cloth.spring * dt);
      velocity.y -= cloth.gravity * dt;
      if (cloth.wind) {
        strand.blown += dt;
        const gust = 0.55 + 0.45 * Math.sin(strand.blown * 4.7 + bone.position.y * 9) + 0.35 * Math.sin(strand.blown * 9.3 + bone.name.length * 2);
        velocity.addScaledVector(way.copy(strand.outward).transformDirection(strand.body.matrixWorld), cloth.wind * gust * dt);
      }
      velocity.multiplyScalar(Math.exp(-cloth.drag * dt));
      const [x, y, z] = [tip.x, tip.y, tip.z];
      tip.addScaledVector(velocity, dt);
      this.hold(strand);
      // Boyu ve bacaklar ucu durdurduysa hızı da durur.
      if (dt > 0) velocity.set(tip.x - x, tip.y - y, tip.z - z).divideScalar(dt);
    }
    if (!steps) {
      goal.copy(newGoal);
      head.copy(newHead);
      this.hold(strand);
    }
    lastGoal.copy(newGoal);
    lastHead.copy(newHead);

    // Ayna dahil her durumda doğru olsun diye yön, üst kemiğin içinde bulunur.
    local.copy(tip).applyMatrix4(inverse.copy(parent.matrixWorld).invert()).sub(bone.position).normalize();
    bone.quaternion.copy(turn.setFromUnitVectors(along, local)).multiply(rest);
    bone.updateMatrix();
    bone.matrixWorld.multiplyMatrices(parent.matrixWorld, bone.matrix);
  }

  /** Ucu kumaşın boyunda, izin verilen açıda ve bacakların dışında tutar. */
  private hold({ cloth, tip, clearance, body, outward }: Strand): void {
    if (cloth.apron) {
      const { room, half } = cloth.apron;
      way.copy(outward).transformDirection(body.matrixWorld);
      for (const { from, to } of this.legs) {
        nearest(tip, from, to, near);
        near.subVectors(tip, near);
        const ahead = near.dot(way);
        const aside = Math.max(0, near.addScaledVector(way, -ahead).setY(0).length() - half);
        const short = Math.sqrt(Math.max(0, room * room - aside * aside)) - ahead;
        if (aside < room && short > 0) tip.addScaledVector(way, short);
      }
    }
    if (cloth.hitsLegs) {
      for (const { from, to } of this.legs) {
        nearest(tip, from, to, near);
        const distance = near.distanceTo(tip);
        if (distance > 1e-4 && distance < clearance) tip.sub(near).multiplyScalar(clearance / distance).add(near);
      }
    }
    tip.sub(head).setLength(cloth.length);
    arm.subVectors(goal, head).setLength(cloth.length);
    const angle = tip.angleTo(arm);
    if (angle > cloth.limit) tip.lerp(arm, 1 - cloth.limit / angle).setLength(cloth.length);
    tip.add(head);
  }
}

/** `a` ile `b` arasındaki çizginin `point`e en yakın noktası. */
function nearest(point: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
  out.subVectors(b, a);
  const t = THREE.MathUtils.clamp((point.x - a.x) * out.x + (point.y - a.y) * out.y + (point.z - a.z) * out.z, 0, out.lengthSq()) / (out.lengthSq() || 1);
  return out.multiplyScalar(t).add(a);
}
