import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { FinaleMoment } from '../../game/finale';
import { approach, between, ROCK, STONE, type Act, type Kit, type Scene } from './act';

/** Rakibin çevresinde kabaran toprağın yarıçapı (metre). */
const MOUND = 0.44;
const LUMPS = 22;
const UP = new THREE.Vector3(0, 1, 0);

function painted(shape: THREE.BufferGeometry, color: (x: number, y: number, z: number) => THREE.Color): THREE.BufferGeometry {
  const flat = shape.index ? shape.toNonIndexed() : shape;
  flat.deleteAttribute('uv');
  const points = flat.getAttribute('position');
  const colors: number[] = [];
  for (let i = 0; i < points.count; i++) color(points.getX(i), points.getY(i), points.getZ(i)).toArray(colors, i * 3);
  flat.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  flat.computeVertexNormals();
  return flat;
}

/** Sap ve iki yaprak. Dibi sıfır noktasındadır. */
function stem(): THREE.BufferGeometry {
  const green = new THREE.Color(0x4c9a32);
  const pale = new THREE.Color(0x86c94e);
  const parts = [painted(new THREE.CylinderGeometry(0.007, 0.011, 0.2, 6, 1).translate(0, 0.1, 0), () => green)];
  for (const side of [1, -1]) {
    const blade = new THREE.SphereGeometry(1, 8, 4).scale(0.05, 0.006, 0.02).translate(0.05, 0, 0).rotateZ(0.6).rotateY(side === 1 ? 0.3 : Math.PI - 0.3).translate(0, 0.07, 0);
    parts.push(painted(blade, (x) => green.clone().lerp(pale, Math.min(1, Math.abs(x) * 12))));
  }
  return mergeGeometries(parts);
}

/** Yedi yapraklı çiçek. Yüzü +Z yönüne bakar. */
function blossom(): THREE.BufferGeometry {
  const [inner, outer, heart] = [new THREE.Color(0xffc93a), new THREE.Color(0xf0305e), new THREE.Color(0x8a4a10)];
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const petal = new THREE.SphereGeometry(1, 8, 6).scale(0.034, 0.058, 0.009).translate(0, 0.066, 0).rotateX(0.32);
    const color = (x: number, y: number) => inner.clone().lerp(outer, THREE.MathUtils.smoothstep(Math.hypot(x, y), 0.02, 0.055));
    parts.push(painted(petal, color).rotateZ((i / 7) * Math.PI * 2));
  }
  parts.push(painted(new THREE.SphereGeometry(0.026, 10, 6).scale(1, 1, 0.6).translate(0, 0, 0.012), () => heart));
  return mergeGeometries(parts);
}

/** Toprak, Bahçıvan: yer yarılır, rakip gömülür, başında çiçek açar. */
export class Garden implements Act<'garden'> {
  readonly root = new THREE.Group();
  private readonly lumps: THREE.InstancedMesh;
  private readonly soil: THREE.Mesh;
  private readonly flower = new THREE.Group();
  private readonly stem: THREE.Mesh;
  private readonly bloom: THREE.Mesh;
  private grown = 0;
  private opened = 0;

  constructor(private readonly kit: Kit) {
    const material = new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true });
    this.lumps = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), material, LUMPS);
    this.lumps.castShadow = true;
    this.lumps.frustumCulled = false;
    const color = new THREE.Color();
    for (let i = 0; i < LUMPS; i++) this.lumps.setColorAt(i, color.set(STONE[i % STONE.length]));
    // Gövdenin yerle birleştiği çizgiyi örten toprak.
    this.soil = new THREE.Mesh(new THREE.ConeGeometry(MOUND, 0.09, 20, 1, true).translate(0, 0.03, 0), new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 1 }));
    const plant = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: 0xffffff, emissiveIntensity: 0.06, side: THREE.DoubleSide });
    this.stem = new THREE.Mesh(stem(), plant);
    this.bloom = new THREE.Mesh(blossom(), plant);
    this.stem.castShadow = this.bloom.castShadow = true;
    this.flower.add(this.stem, this.bloom);
    this.root.add(this.lumps, this.soil, this.flower);
  }

  moment(moment: FinaleMoment, { winner, limbs }: Scene<'garden'>): void {
    const { litter, rocks, particles } = this.kit;
    if (moment === 'stomp') {
      const x = winner.x + winner.facing * 0.42;
      litter.slam(x);
      rocks.throw({ x, y: 0.1, count: 7, up: 3.4, forward: winner.facing * 1.4, size: 0.08, life: 1 });
      return;
    }
    const top = limbs.loser?.crown;
    if (top) particles.emit({ x: top.x, y: top.y, colors: [0xd8ff9a, 0xfff0b0], count: 10, speed: 0.7, life: 0.8, size: 0.018, gravity: -0.3, drag: 2, scatter: 0.12 });
  }

  draw({ config, frame, winner, loser, limbs }: Scene<'garden'>, steps: number, seconds: number): void {
    const { stomp, sink, deep, bloom, open } = config;
    // Tümsek, gömülen gövdenin yerinden ittiği toprakla kabarır.
    const heap = between(sink - 2, deep - 8, frame);
    this.lumps.visible = this.soil.visible = heap > 0;
    if (heap > 0) this.heap(loser.x, heap);
    for (let i = 0; i < steps; i++) {
      if (frame >= stomp && frame <= sink + 4) this.crack(winner.x + winner.facing * 0.6, loser.x, (frame - stomp) / (sink + 2 - stomp));
      if (frame > sink && frame < deep && frame % 2 === 0) this.churn(loser.x);
    }

    this.grown = approach(this.grown, between(bloom, bloom + 26, frame), seconds, 20);
    this.opened = approach(this.opened, between(bloom + 20, open, frame), seconds, 20);
    const top = limbs.loser;
    this.flower.visible = this.grown > 0.01 && top !== null;
    if (!this.flower.visible) return;
    // Filizlenirken biraz fazla uzayıp yerine oturur; sonra hafifçe sallanır.
    const spring = 1 + 0.25 * Math.sin(this.grown * Math.PI);
    this.flower.position.copy(top!.crown).addScaledVector(top!.crownUp, -0.025);
    this.flower.quaternion.setFromUnitVectors(UP, top!.crownUp);
    this.flower.rotateZ(0.09 * Math.sin(frame / 17));
    this.stem.scale.set(this.grown, this.grown * spring, this.grown);
    this.bloom.position.y = 0.2 * this.grown * spring;
    const size = (0.18 * this.grown + 0.82 * this.opened) * (1 + 0.2 * Math.sin(this.opened * Math.PI));
    this.bloom.scale.setScalar(size * 1.3);
    // Kameraya bakar ki uzaktan da çiçek olduğu anlaşılsın.
    this.bloom.rotation.set(-0.35, 0, frame / 160);
  }

  reset(): void {
    this.grown = this.opened = 0;
  }

  private heap(x: number, up: number): void {
    const { lumps, soil } = this;
    const pose = new THREE.Object3D();
    for (let i = 0; i < LUMPS; i++) {
      const own = Math.abs(Math.sin(i * 78.233) * 43758.5453) % 1;
      const angle = (i / LUMPS) * Math.PI * 2 + own * 0.3;
      const size = 0.05 + 0.075 * own;
      const away = MOUND + 0.1 * own;
      pose.position.set(x + Math.cos(angle) * away * 1.08, (up - 1) * 0.16 + size * 0.25, Math.sin(angle) * away * 0.85);
      pose.rotation.set(own * 5, own * 9 + up * 0.8, own * 3);
      pose.scale.set(size, size * 0.8, size);
      pose.updateMatrix();
      lumps.setMatrixAt(i, pose.matrix);
    }
    lumps.instanceMatrix.needsUpdate = true;
    soil.position.x = x;
    soil.scale.set(1.12, up, 0.95);
  }

  /** Sarsıntı ayaktan rakibe doğru yerden koşar. */
  private crack(from: number, to: number, done: number): void {
    const x = from + (to - from) * Math.min(1, done);
    this.kit.rocks.throw({ x, y: 0.02, count: 2, up: 2.6, size: 0.075, life: 0.7 });
    this.dust(x, 0.9);
  }

  private churn(x: number): void {
    this.dust(x, 1.1);
    if (Math.random() < 0.6) this.kit.rocks.throw({ x: x + (Math.random() - 0.5) * MOUND * 2, y: 0.05, count: 1, up: 1.8, size: 0.05, life: 0.7 });
  }

  /** Yavaş telefonda seyrekleşir; üst üste binen duman çizmesi en pahalı şeydir. */
  private dust(x: number, speed: number): void {
    const { particles, litter } = this.kit;
    if (Math.random() > 0.3 + 0.7 * litter.amount) return;
    for (const angle of [0.3, Math.PI - 0.3]) {
      particles.emit({ x, y: 0.1, angle, count: 1, colors: ROCK, speed, spread: 0.4, life: 0.7, size: 0.21, drag: 3, alpha: 0.32, solid: 1, scatter: 0.45 });
    }
  }
}
