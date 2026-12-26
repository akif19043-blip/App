import * as THREE from 'three';
import { iceMaterial } from './projectiles';

/** Sıra sıra buz dikeni; her birinin yeri, boyu ve eğimi sabittir. */
interface Crystal {
  /** Ayaz'dan uzaklığı ve kameraya göre derinliği (metre). */
  away: number;
  depth: number;
  height: number;
  lean: number;
}

/** Sayılar her açılışta aynı çıksın diye sıradan üretilir. */
const chip = (n: number) => Math.abs(Math.sin(n * 91.7) * 43758.5) % 1;

export class Spikes {
  readonly mesh: THREE.InstancedMesh;
  private readonly crystals: Crystal[];
  private readonly pose = new THREE.Object3D();

  /** `from` ile `to` arasına dizilir. */
  constructor(private readonly from: number, private readonly to: number) {
    this.crystals = Array.from({ length: 13 }, (_, i) => {
      const t = i / 12;
      return { away: from + 0.15 + (to - from - 0.15) * t, depth: (chip(i) - 0.5) * 0.5, height: 0.5 + 0.3 * t + 0.28 * chip(i + 20), lean: 0.12 + 0.4 * chip(i + 40) };
    });
    // Dibi yerin biraz altındadır; altı köşeli, ucu sivri.
    const shape = new THREE.ConeGeometry(0.13, 1, 6, 1).translate(0, 0.44, 0);
    this.mesh = new THREE.InstancedMesh(shape, iceMaterial(), this.crystals.length);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.visible = false;
  }

  /** `reach`: dalganın vardığı yer, 0 ile 1 arası. `melt`: erimesi, 0 ile 1 arası. */
  place(x: number, facing: 1 | -1, reach: number, melt: number): void {
    const { pose, mesh } = this;
    const front = this.from + (this.to - this.from + 0.3) * reach;
    this.crystals.forEach(({ away, depth, height, lean }, i) => {
      const up = THREE.MathUtils.clamp((front - away) / 0.3, 0, 1);
      pose.position.set(x + facing * away, 0, depth);
      pose.rotation.set(depth * 0.5, i, -facing * lean);
      pose.scale.set(1 - melt * 0.5, Math.max(0.001, height * up * (1 - melt)), 1 - melt * 0.5);
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }

  /** Dikenlerden birinin tepesi. */
  tip(x: number, facing: 1 | -1): { x: number; y: number } {
    const { away, height } = this.crystals[Math.floor(Math.random() * this.crystals.length)];
    return { x: x + facing * away, y: height * 0.8 };
  }
}

/** Köşeleri kırık, içinden görünen buz cam; ön yüzü +z'ye bakar. */
export function createGlass(): THREE.Mesh {
  const edge = Array.from({ length: 9 }, (_, i) => {
    const angle = (i / 9) * Math.PI * 2;
    const far = 0.86 + 0.2 * chip(i + 3);
    return [Math.cos(angle) * 0.52 * far, Math.sin(angle) * 0.86 * far] as const;
  });
  const points: number[] = [];
  edge.forEach(([x, y], i) => {
    const [nextX, nextY] = edge[(i + 1) % edge.length];
    // Ortası azıcık önde: her üçgen ışığı başka yansıtır.
    points.push(0.05, 0.08, 0.06, x, y, 0, nextX, nextY, 0);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.computeVertexNormals();
  const material = iceMaterial();
  material.side = THREE.DoubleSide;
  material.depthWrite = false;
  material.opacity = 0.6;
  material.color.set(0x8fd4ff);
  material.emissiveIntensity = 0.9;
  const mesh = new THREE.Mesh(geometry, material);
  const rim = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(edge.map(([x, y]) => new THREE.Vector3(x, y, 0))),
    new THREE.LineBasicMaterial({ color: 0xeafaff, transparent: true, opacity: 0.9, toneMapped: false }),
  );
  mesh.add(rim);
  mesh.renderOrder = 2;
  mesh.frustumCulled = false;
  mesh.visible = false;
  return mesh;
}

/** Yere yağan karın bıraktığı, kenarı yumuşak beyazlık. */
export function createDrift(): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  const geometry = new THREE.RingGeometry(0, 1, 28, 5).rotateX(-Math.PI / 2);
  const place = geometry.getAttribute('position');
  const colors = new Float32Array(place.count * 4);
  for (let i = 0; i < place.count; i++) {
    const far = Math.hypot(place.getX(i), place.getZ(i));
    colors.set([0.86, 0.94, 1, Math.max(0, 1 - far) ** 0.8 * (0.75 + 0.25 * chip(i))], i * 4);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4));
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
  mesh.position.y = 0.012;
  mesh.renderOrder = 1;
  mesh.visible = false;
  return mesh;
}
