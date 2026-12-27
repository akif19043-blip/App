import * as THREE from 'three';
import type { ArenaId } from './arena';

interface Kind {
  count: number;
  colors: number[];
  /** Kanat açıklığı (metre). */
  size: number;
  /** Saniyede düşme ve yana savrulma (metre). */
  fall: number;
  drift: number;
  /** Rüzgârın hep aynı yana sürüklemesi (saniyede metre). */
  wind?: number;
  /** Döne döne mi düşer? */
  tumble: boolean;
}

/** Yaprak veya kar düşen, kıvılcım yükselen yerler. Fotoğraf kımıldamaz; bunlar yeri canlı gösterir. */
const KINDS: Partial<Record<ArenaId, Kind>> = {
  orman: { count: 26, colors: [0xc98a1e, 0xb5561a, 0xd9b030, 0x8f3f14], size: 0.075, fall: 0.55, drift: 0.35, tumble: true },
  // Havada asılı kalan deniz serpintisi.
  sahil: { count: 34, colors: [0xffe6c8, 0xffc79a], size: 0.012, fall: -0.05, drift: 0.45, tumble: false },
  // Rüzgârın önünde yan yatarak geçen kuru otlar ve yapraklar.
  avlu: { count: 24, colors: [0xb99a55, 0x8f7a3c, 0x7c8a3e, 0xd8c48a], size: 0.055, fall: 0.18, drift: 0.22, tumble: true, wind: 2.1 },
  gol: { count: 90, colors: [0xffffff, 0xcfe6fa], size: 0.022, fall: 0.5, drift: 0.25, tumble: false },
  // Eksi hızla düşen, yükselir.
  gece: { count: 22, colors: [0xff8a3a, 0xffb45e], size: 0.014, fall: -0.45, drift: 0.3, tumble: false },
  yanardag: { count: 70, colors: [0xff5a1e, 0xff8a3a, 0xffc070], size: 0.02, fall: -0.6, drift: 0.35, tumble: false },
};
/** Düştükleri hacim: kameranın çevresi. */
const [WIDE, TALL, NEAR, FAR] = [12, 4.2, 3.2, -5];

interface Flake {
  x: number;
  y: number;
  z: number;
  phase: number;
  pace: number;
}

export class Weather {
  readonly root = new THREE.Group();
  private kind: Kind | null = null;
  private mesh: THREE.InstancedMesh | null = null;
  private flakes: Flake[] = [];
  private time = 0;
  private readonly pose = new THREE.Object3D();

  set(arena: ArenaId): void {
    if (this.mesh) {
      this.root.remove(this.mesh);
      this.mesh.geometry.dispose();
      (this.mesh.material as THREE.Material).dispose();
      this.mesh.dispose();
      this.mesh = null;
    }
    const kind = (this.kind = KINDS[arena] ?? null);
    if (!kind) return;
    const { size, count, colors, tumble } = kind;
    const shape = tumble ? leaf(size) : new THREE.CircleGeometry(size / 2, 6);
    const material = tumble
      ? new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 })
      : new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.75, depthWrite: false, toneMapped: false });
    this.mesh = new THREE.InstancedMesh(shape, material, count);
    this.mesh.frustumCulled = false;
    const color = new THREE.Color();
    this.flakes = Array.from({ length: count }, (_, i) => {
      this.mesh!.setColorAt(i, color.set(colors[i % colors.length]));
      return {
        x: (Math.random() - 0.5) * WIDE,
        y: Math.random() * TALL,
        z: FAR + Math.random() * (NEAR - FAR),
        phase: Math.random() * 6.28,
        pace: 0.7 + Math.random() * 0.6,
      };
    });
    this.root.add(this.mesh);
  }

  draw(cameraX: number, seconds: number): void {
    const { mesh, kind, pose } = this;
    if (!mesh || !kind) return;
    this.time += Math.min(seconds, 0.1);
    this.flakes.forEach((flake, i) => {
      flake.y -= kind.fall * flake.pace * Math.min(seconds, 0.1);
      if (kind.wind) {
        flake.x += kind.wind * flake.pace * Math.min(seconds, 0.1);
        if (flake.x > cameraX + WIDE / 2) flake.x -= WIDE;
      }
      if (flake.y < 0 || flake.y > TALL) {
        flake.y += flake.y < 0 ? TALL : -TALL;
        flake.x = cameraX + (Math.random() - 0.5) * WIDE;
      }
      const t = this.time * flake.pace * 1.6 + flake.phase;
      pose.position.set(flake.x + Math.sin(t) * kind.drift, flake.y, flake.z);
      if (kind.tumble) pose.rotation.set(t * 1.3, t * 0.7, Math.sin(t) * 1.2);
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Ortasından hafif kıvrık, ucu sivri yaprak. */
export function leaf(size: number): THREE.BufferGeometry {
  const half = size / 2;
  const outline = [[-1, 0], [-0.45, 0.5], [0.2, 0.55], [1, 0], [0.2, -0.55], [-0.45, -0.5]];
  const points = [0, 0, 0, ...outline.flatMap(([x, y]) => [x * half, y * half, Math.abs(y) * half * 0.6])];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setIndex(outline.flatMap((_, i) => [0, i + 1, ((i + 1) % outline.length) + 1]));
  geometry.computeVertexNormals();
  return geometry;
}
