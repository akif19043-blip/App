import * as THREE from 'three';

const JOINTS = 26;
/** Geniş koyu gövde ve ince parlak sırt. */
const LAYERS = [
  { width: 1, light: 0.5, solid: 0.8 },
  { width: 0.36, light: 0.8, solid: 0.6 },
];

export interface Bend {
  x: number;
  y: number;
}

/** Elden çıkıp kıvrılan şerit; kameraya hep düz yüzünü gösterir. Tek çizimdir. */
export class Ribbon {
  readonly mesh: THREE.Mesh;
  private readonly points = new THREE.BufferAttribute(new Float32Array(JOINTS * LAYERS.length * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage);
  private readonly colors = new THREE.BufferAttribute(new Float32Array(JOINTS * LAYERS.length * 2 * 4), 4).setUsage(THREE.DynamicDrawUsage);
  private readonly tints: THREE.Color[];

  constructor(dark: number, bright: number) {
    this.tints = [new THREE.Color(dark), new THREE.Color(bright)];
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', this.points);
    geometry.setAttribute('color', this.colors);
    const triangles: number[] = [];
    for (let i = 0; i < JOINTS * LAYERS.length; i++) if (i % JOINTS !== JOINTS - 1) triangles.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    geometry.setIndex(triangles);
    const material = new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.visible = false;
  }

  /** `path(t)`: şeridin 0'dan (el) 1'e (uç) giden yolu. `width` en kalın yeri (metre), `power` görünürlüğü. */
  trace(path: (t: number) => Bend, width: number, power: number): void {
    const bends = Array.from({ length: JOINTS }, (_, i) => path(i / (JOINTS - 1)));
    LAYERS.forEach((layer, l) => {
      const tint = this.tints[l];
      bends.forEach(({ x, y }, i) => {
        const [before, after] = [bends[Math.max(0, i - 1)], bends[Math.min(JOINTS - 1, i + 1)]];
        const [dx, dy] = [after.x - before.x, after.y - before.y];
        const long = Math.hypot(dx, dy) || 1;
        const t = i / (JOINTS - 1);
        const thick = width * layer.width * Math.sqrt(Math.min(1, t * 8 + 0.25)) * (1 - 0.72 * t);
        const corner = (l * JOINTS + i) * 2;
        this.points.setXYZ(corner, x - (dy / long) * thick, y + (dx / long) * thick, 0.3 + 0.02 * l);
        this.points.setXYZ(corner + 1, x + (dy / long) * thick, y - (dx / long) * thick, 0.3 + 0.02 * l);
        const [light, solid] = [layer.light * power, layer.solid * power];
        for (const c of [corner, corner + 1]) this.colors.setXYZW(c, tint.r * light, tint.g * light, tint.b * light, solid);
      });
    });
    this.points.needsUpdate = this.colors.needsUpdate = true;
  }
}
