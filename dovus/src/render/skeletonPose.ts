import * as THREE from 'three';
import type { ClipName } from './clips';
import { Sway } from './sway';

const FPS = 60;

interface Joint {
  target: THREE.Quaternion | THREE.Vector3;
  rest: number[];
  /** Geçişin başladığı poz. */
  from: number[];
  samplers: Map<ClipName, THREE.Interpolant>;
}

/**
 * İskelete bir hareketin istenen karesini yazar ve önceki pozdan yumuşak geçirir.
 * Zamanı dövüş mantığı belirlediği için AnimationMixer yerine doğrudan örneklenir.
 */
export class SkeletonPose {
  private readonly joints: Joint[] = [];
  private readonly scratch = new THREE.Quaternion();

  constructor(root: THREE.Object3D, clips: Map<ClipName, THREE.AnimationClip>) {
    const byTrack = new Map<string, Joint>();
    for (const [name, clip] of clips) {
      for (const track of clip.tracks) {
        if (track.name.endsWith('.scale') || Sway.owns(track.name)) continue;
        let joint = byTrack.get(track.name);
        if (!joint) {
          const dot = track.name.lastIndexOf('.');
          const bone = root.getObjectByName(track.name.slice(0, dot));
          if (!bone) continue;
          const target = track.name.endsWith('.quaternion') ? bone.quaternion : bone.position;
          joint = { target, rest: target.toArray(), from: target.toArray(), samplers: new Map() };
          byTrack.set(track.name, joint);
          this.joints.push(joint);
        }
        // createInterpolant three'nin tür tanımında yok; belgelenmiş bir iç yöntemdir.
        const factory = track as unknown as { createInterpolant(): THREE.Interpolant };
        joint.samplers.set(name, factory.createInterpolant());
      }
    }
  }

  /** Şu anki pozu, bir sonraki geçişin başlangıcı olarak saklar. */
  remember(): void {
    for (const joint of this.joints) joint.target.toArray(joint.from);
  }

  /** `blend` 0 iken saklanan poz, 1 iken hareketin kendisi görünür. */
  apply(clip: ClipName, frame: number, blend: number): void {
    for (const { target, rest, from, samplers } of this.joints) {
      const value: ArrayLike<number> = samplers.get(clip)?.evaluate(frame / FPS) ?? rest;
      if (target instanceof THREE.Quaternion) {
        this.scratch.set(value[0], value[1], value[2], value[3]);
        target.fromArray(from).slerp(this.scratch, blend);
      } else {
        target.set(
          from[0] + (value[0] - from[0]) * blend,
          from[1] + (value[1] - from[1]) * blend,
          from[2] + (value[2] - from[2]) * blend,
        );
      }
    }
  }
}
