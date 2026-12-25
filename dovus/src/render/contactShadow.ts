import * as THREE from 'three';

/** Bu yükseklikten sonra gölge görünmez (metre). */
const FADE = 0.9;

let blot: THREE.DataTexture | null = null;

/** Ortası koyu, kenarı yumuşak leke. */
function blotTexture(): THREE.DataTexture {
  if (blot) return blot;
  const size = 32;
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const x = ((i % size) + 0.5) / size - 0.5;
    const y = (Math.floor(i / size) + 0.5) / size - 0.5;
    const near = Math.max(0, 1 - 2 * Math.hypot(x, y));
    data[i * 4 + 3] = 255 * near * near * (3 - 2 * near);
  }
  blot = new THREE.DataTexture(data, size, size);
  blot.magFilter = blot.minFilter = THREE.LinearFilter;
  blot.needsUpdate = true;
  return blot;
}

/** Ayakların ve gövdenin yere değdiği yerdeki koyuluk. Dövüşçü yere basıyormuş gibi durur. */
export class ContactShadow {
  readonly root = new THREE.Group();
  private readonly place = new THREE.Vector3();

  constructor(private readonly parts: { bone: THREE.Object3D; width: number; dark: number; rest: number }[]) {
    for (const { width } of parts) {
      const material = new THREE.MeshBasicMaterial({ map: blotTexture(), transparent: true, depthWrite: false, toneMapped: false });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, width * 0.62).rotateX(-Math.PI / 2), material);
      mesh.position.y = 0.006;
      mesh.renderOrder = 1;
      this.root.add(mesh);
    }
  }

  draw(): void {
    this.parts.forEach(({ bone, dark, rest }, i) => {
      const mesh = this.root.children[i] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
      const { x, y, z } = bone.getWorldPosition(this.place);
      const away = Math.max(0, y - rest) / FADE;
      mesh.position.set(x, mesh.position.y, z);
      mesh.scale.setScalar(1 + away * 0.6);
      mesh.material.opacity = dark * Math.max(0, 1 - away) ** 2;
      mesh.visible = mesh.material.opacity > 0.01;
    });
  }
}
