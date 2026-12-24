import { ATTACKS, type AttackId } from '../game/config';
import type { Fighter } from '../game/fighter';

/**
 * Kutu karakterin eklem açıları (radyan). Sıfırda kollar ve bacaklar aşağı sarkar;
 * artı değerler öne kaldırır. Diz arkaya büküldüğü için eksidir.
 */
export interface Pose {
  /** Gövdenin eğimi: eksi öne, artı arkaya. */
  lean: number;
  /** Bütün vücudun öne kayması (metre). */
  shift: number;
  /** Bütün vücudun arkaya devrilmesi. */
  fall: number;
  frontShoulder: number;
  frontElbow: number;
  backShoulder: number;
  backElbow: number;
  frontHip: number;
  frontKnee: number;
  backHip: number;
  backKnee: number;
}

const IDLE: Pose = {
  lean: -0.12,
  shift: 0,
  fall: 0,
  frontShoulder: 0.9,
  frontElbow: 1.5,
  backShoulder: 0.4,
  backElbow: 1.9,
  frontHip: 0.45,
  frontKnee: -0.4,
  backHip: -0.25,
  backKnee: -0.4,
};

const CROUCH: Pose = {
  ...IDLE,
  lean: -0.4,
  shift: -0.14,
  frontHip: 1.7,
  frontKnee: -2.1,
  backHip: 1.1,
  backKnee: -2.3,
};

const JUMP: Pose = {
  ...IDLE,
  lean: -0.25,
  frontShoulder: 1.4,
  frontElbow: 0.9,
  backShoulder: -0.5,
  backElbow: 0.9,
  frontHip: 1.4,
  frontKnee: -1.9,
  backHip: 0.7,
  backKnee: -1.8,
};

const BLOCK: Pose = {
  ...IDLE,
  lean: 0.05,
  frontShoulder: 1.35,
  frontElbow: 1.45,
  backShoulder: 1.1,
  backElbow: 1.6,
};

const HIT: Pose = {
  ...IDLE,
  lean: 0.5,
  shift: -0.05,
  frontShoulder: 0.9,
  frontElbow: 0.4,
  backShoulder: -0.6,
  backElbow: 0.5,
};

const KNOCKDOWN: Pose = {
  ...IDLE,
  lean: 0,
  fall: Math.PI / 2,
  frontShoulder: 1.9,
  frontElbow: 0.3,
  backShoulder: 0.2,
  backElbow: 0.2,
  frontHip: 0.35,
  frontKnee: -0.6,
  backHip: 0,
  backKnee: 0,
};

const WIN: Pose = {
  ...IDLE,
  lean: 0.08,
  frontShoulder: 2.9,
  frontElbow: 0.2,
  backShoulder: 2.7,
  backElbow: 0.3,
  frontHip: 0.15,
  frontKnee: -0.05,
  backHip: -0.15,
  backKnee: -0.05,
};

const ATTACK_POSES: Record<AttackId, { windup: Pose; strike: Pose }> = {
  punch: {
    windup: { ...IDLE, lean: 0.05, backShoulder: -0.6, backElbow: 2.1 },
    strike: {
      ...IDLE,
      lean: -0.28,
      shift: 0.08,
      frontShoulder: 0.5,
      frontElbow: 2.0,
      backShoulder: 1.85,
      backElbow: 0,
      frontHip: 0.6,
      frontKnee: -0.6,
      backHip: -0.5,
      backKnee: -0.15,
    },
  },
  kick: {
    windup: { ...IDLE, lean: 0.1, backHip: 1.5, backKnee: -2.0, frontHip: 0.1, frontKnee: -0.2 },
    strike: {
      ...IDLE,
      lean: 0.45,
      shift: 0.15,
      frontShoulder: 0.2,
      frontElbow: 1.4,
      backShoulder: -0.4,
      backElbow: 0.8,
      backHip: 1.6,
      backKnee: 0,
      frontHip: -0.1,
      frontKnee: -0.1,
    },
  },
};

const KEYS = Object.keys(IDLE) as (keyof Pose)[];

export function idlePose(): Pose {
  return { ...IDLE };
}

export function mix(out: Pose, a: Pose, b: Pose, t: number): Pose {
  for (const key of KEYS) out[key] = a[key] + (b[key] - a[key]) * t;
  return out;
}

/** Saldırının karesine denk gelen poz. Kol veya bacak tam ilk active karede uzanır. */
function attackPose(out: Pose, id: AttackId, frame: number, from: Pose): void {
  const { startup, active, recovery } = ATTACKS[id];
  const { windup, strike } = ATTACK_POSES[id];
  const half = startup / 2;
  if (frame < half) mix(out, from, windup, frame / half);
  else if (frame < startup) mix(out, windup, strike, (frame - half) / half);
  else if (frame < startup + active) mix(out, strike, strike, 0);
  else mix(out, strike, IDLE, Math.min(1, (frame - startup - active) / recovery));
}

/** Bir karakterin pozunu, dövüş mantığıyla aynı 60 Hz adımlarla ilerletir. */
export class PoseAnimator {
  readonly previous = idlePose();
  readonly current = idlePose();
  private readonly attackFrom = idlePose();
  private readonly target = idlePose();
  private lastAttackFrame = -1;
  private tick = 0;

  step(f: Fighter): void {
    this.tick++;
    mix(this.previous, this.current, this.current, 0);

    if (f.attack !== null) {
      if (f.stateFrame <= this.lastAttackFrame || this.lastAttackFrame < 0) {
        mix(this.attackFrom, this.current, this.current, 0);
      }
      this.lastAttackFrame = f.stateFrame;
      attackPose(this.current, f.attack, f.stateFrame, this.attackFrom);
      return;
    }
    this.lastAttackFrame = -1;
    const speed = this.setTarget(f);
    mix(this.current, this.current, this.target, speed);
  }

  /** Hedef pozu yazar ve ona ne hızla yaklaşılacağını verir. */
  private setTarget(f: Fighter): number {
    const target = this.target;
    const use = (pose: Pose) => mix(target, pose, pose, 0);
    switch (f.state) {
      case 'walk': {
        use(IDLE);
        const swing = Math.sin(f.stateFrame * 0.22 * Math.sign(f.vx * f.facing));
        target.frontHip = 0.1 + swing * 0.5;
        target.backHip = 0.1 - swing * 0.5;
        target.frontKnee = -0.35 - Math.max(0, -swing) * 0.4;
        target.backKnee = -0.35 - Math.max(0, swing) * 0.4;
        return 0.35;
      }
      case 'crouch':
        use(CROUCH);
        return 0.4;
      case 'jump':
        use(JUMP);
        return 0.3;
      case 'block':
        use(BLOCK);
        return 0.5;
      case 'hit':
        use(HIT);
        return 0.6;
      case 'knockdown':
        use(KNOCKDOWN);
        return 0.13;
      case 'win':
        use(WIN);
        return 0.15;
      default: {
        use(IDLE);
        // Dururken hafif nefes alma.
        const breath = Math.sin(this.tick * 0.09) * 0.05;
        target.lean += breath * 0.6;
        target.frontShoulder += breath;
        target.backShoulder += breath;
        target.frontKnee -= breath;
        target.backKnee -= breath;
        return 0.25;
      }
    }
  }
}
