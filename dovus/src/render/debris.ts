import * as THREE from 'three';

const MAX = 40;
const GRAVITY = 9.8;

interface Chunk {
  place: THREE.Vector3;
  speed: THREE.Vector3;
  turn: THREE.Euler;
  spin: number;
  size: number;
  age: number;
  life: number;
}

export interface Throw {
  x: number;
  y: number;
  count: number;
  /** Saniyede metre: yukarı ve ileri. */
  up: number;
  forward?: number;
  size: number;
  life: number;
}

/** Yerden fırlayan taşlar ve kırılan buzlar. Hepsi tek çizim çağrısıdır. */
export class Debris {
  readonly mesh: THREE.InstancedMesh;
  private readonly chunks: Chunk[] = [];
  private readonly pose = new THREE.Object3D();

  constructor(material: THREE.MeshStandardMaterial, colors: readonly number[], stretch = 1) {
    // Köşeleri rastgele oynatılmış taş biçimi.
    const shape = new THREE.IcosahedronGeometry(1, 0);
    const corners = shape.getAttribute('position');
    for (let i = 0; i < corners.count; i++) {
      const [x, y, z] = [corners.getX(i), corners.getY(i), corners.getZ(i)];
      const bump = 0.8 + 0.35 * Math.abs(Math.sin(x * 7.1 + y * 3.7 + z * 5.3));
      corners.setXYZ(i, x * bump * stretch, y * bump * 0.8, z * bump);
    }
    shape.computeVertexNormals();
    this.mesh = new THREE.InstancedMesh(shape, material, MAX);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.count = 0;
    const color = new THREE.Color();
    for (let i = 0; i < MAX; i++) this.mesh.setColorAt(i, color.set(colors[i % colors.length]));
  }

  throw({ x, y, count, up, forward = 0, size, life }: Throw): void {
    for (let i = 0; i < count && this.chunks.length < MAX; i++) {
      const spread = () => (Math.random() - 0.5) * 2;
      this.chunks.push({
        place: new THREE.Vector3(x + spread() * 0.15, y, spread() * 0.35),
        speed: new THREE.Vector3(forward * (0.4 + Math.random() * 0.9) + spread() * 0.7, up * (0.5 + Math.random() * 0.6), spread() * 0.7),
        turn: new THREE.Euler(spread() * 3, spread() * 3, spread() * 3),
        spin: spread() * 7,
        size: size * (0.5 + Math.random() * 0.8),
        age: 0,
        life: life * (0.7 + Math.random() * 0.4),
      });
    }
  }

  draw(seconds: number): void {
    const { mesh, pose } = this;
    let kept = 0;
    for (const chunk of this.chunks) {
      chunk.age += seconds;
      if (chunk.age >= chunk.life) continue;
      const { place, speed, turn, size } = chunk;
      speed.y -= GRAVITY * seconds;
      place.addScaledVector(speed, seconds);
      turn.x += chunk.spin * seconds;
      turn.z += chunk.spin * 0.7 * seconds;
      const floor = size * 0.4;
      if (place.y < floor && speed.y < 0) {
        place.y = floor;
        speed.set(speed.x * 0.5, Math.abs(speed.y) > 1 ? -speed.y * 0.3 : 0, speed.z * 0.5);
        chunk.spin *= 0.4;
      }
      const left = chunk.life - chunk.age;
      pose.position.copy(place);
      pose.rotation.copy(turn);
      pose.scale.setScalar(size * Math.min(1, left * 5));
      pose.updateMatrix();
      mesh.setMatrixAt(kept, pose.matrix);
      this.chunks[kept++] = chunk;
    }
    this.chunks.length = kept;
    mesh.count = kept;
    mesh.visible = kept > 0;
    if (kept) mesh.instanceMatrix.needsUpdate = true;
  }
}
