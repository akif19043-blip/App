import * as THREE from 'three';

const MAX = 14;
const JOINTS = 9;
/** Her kıvılcım iki şerittir: ince beyaz çekirdek ve geniş sarı parıltı. */
const LAYERS = [
  { width: 5, color: [1, 0.72, 0.12, 0.05] },
  { width: 1, color: [1, 0.97, 0.78, 0.9] },
];

interface Arc {
  from: { x: number; y: number };
  to: { x: number; y: number };
  width: number;
  age: number;
  life: number;
}

/** Zikzak çizen elektrik kıvılcımları. Her çizimde biçim değiştirir. */
export class Arcs {
  readonly mesh: THREE.Mesh;
  private readonly alive: Arc[] = [];
  private readonly points: THREE.BufferAttribute;
  private readonly colors: THREE.BufferAttribute;

  constructor() {
    const corners = MAX * LAYERS.length * JOINTS * 2;
    const geometry = new THREE.BufferGeometry();
    this.points = new THREE.BufferAttribute(new Float32Array(corners * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.colors = new THREE.BufferAttribute(new Float32Array(corners * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position', this.points);
    geometry.setAttribute('color', this.colors);
    const triangles: number[] = [];
    for (let i = 0; i < corners; i += 2) {
      if ((i / 2) % JOINTS !== JOINTS - 1) triangles.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
    }
    geometry.setIndex(triangles);
    geometry.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
  }

  add(from: Arc['from'], to: Arc['to'], width: number, life: number): void {
    if (this.alive.length < MAX) this.alive.push({ from: { ...from }, to: { ...to }, width, age: 0, life });
  }

  draw(seconds: number): void {
    let kept = 0;
    for (const arc of this.alive) {
      arc.age += seconds;
      if (arc.age < arc.life) this.alive[kept++] = arc;
    }
    this.alive.length = kept;
    this.mesh.visible = kept > 0;
    this.mesh.geometry.setDrawRange(0, kept * LAYERS.length * (JOINTS - 1) * 6);
    this.alive.forEach((arc, i) => this.trace(arc, i * LAYERS.length * JOINTS * 2));
    this.points.needsUpdate = this.colors.needsUpdate = kept > 0;
  }

  private trace({ from, to, width, age, life }: Arc, first: number): void {
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    const length = Math.hypot(dx, dy) || 1;
    const [nx, ny] = [-dy / length, dx / length];
    const fade = 1 - age / life;
    const bends = Array.from({ length: JOINTS }, (_, k) => {
      const inside = Math.sin((Math.PI * k) / (JOINTS - 1));
      return (Math.random() - 0.5) * length * 0.32 * Math.sqrt(inside);
    });
    LAYERS.forEach((layer, l) => {
      for (let k = 0; k < JOINTS; k++) {
        const t = k / (JOINTS - 1);
        const thick = width * layer.width * (0.25 + 0.75 * Math.sin(Math.PI * Math.min(1, t * 0.8 + 0.2))) * fade;
        const [x, y] = [from.x + dx * t + nx * bends[k], from.y + dy * t + ny * bends[k]];
        const corner = first + (l * JOINTS + k) * 2;
        this.points.setXYZ(corner, x + nx * thick, y + ny * thick, 0.35);
        this.points.setXYZ(corner + 1, x - nx * thick, y - ny * thick, 0.35);
        const [r, g, b, solid] = layer.color;
        const light = fade * (l === 0 ? 0.35 : 1);
        for (const c of [corner, corner + 1]) this.colors.setXYZW(c, r * light, g * light, b * light, solid * fade);
      }
    });
  }
}
