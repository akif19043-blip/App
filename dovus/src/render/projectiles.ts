import * as THREE from 'three';
import { ATTACKS, type SpecialId } from '../game/config';
import type { Projectile } from '../game/fight';

/** Fırlatılan şeyin görünüşü. `time` fırlatılalı geçen kare. */
export interface Shape {
  root: THREE.Object3D;
  animate(time: number): void;
}

/** Rüzgâr: ön kenarı parlak, arkaya doğru solan, uçları sivri hilal. */
function crescent(): THREE.BufferGeometry {
  const steps = 18;
  const spread = 1.3;
  /** Hilalin kalınlığı boyunca: [ön kenardan uzaklık, parlaklık]. */
  const rings = [[0, 1], [0.12, 0.5], [0.45, 0.09], [1, 0]];
  const bright = new THREE.Color(0xc8fff0);
  const points: number[] = [];
  const colors: number[] = [];
  const triangles: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const angle = -spread + (2 * spread * i) / steps;
    const width = 0.42 * Math.cos(((angle / spread) * Math.PI) / 2);
    const [x, y] = [0.6 * Math.cos(angle), 0.6 * Math.sin(angle)];
    rings.forEach(([away, light], ring) => {
      points.push(x - 0.45 - width * away, y, 0);
      colors.push(bright.r, bright.g, bright.b, light);
      if (i === steps || ring === rings.length - 1) return;
      const corner = i * rings.length + ring;
      const next = corner + rings.length;
      triangles.push(corner, next, corner + 1, corner + 1, next, next + 1);
    });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  return geometry.setIndex(triangles);
}

export function wind(): Shape {
  const root = new THREE.Group();
  const geometry = crescent();
  [0xffffff, 0x3fc9b2, 0x1f8f84].forEach((color, i) => {
    const material = new THREE.MeshBasicMaterial({
      color, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      opacity: 1 - 0.2 * i,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(-0.24 * i, 0, 0.1);
    mesh.scale.setScalar(1 - 0.16 * i);
    root.add(mesh);
  });
  return { root, animate: (time) => root.scale.setY(1 + 0.06 * Math.sin(time * 0.9)) };
}

/** Dalganın yandan görünüşü: sırtı yükselir, tepesi öne kıvrılır. */
const CURL = [
  [-0.75, 0], [-0.5, 0.14], [-0.28, 0.38], [-0.1, 0.66], [0.08, 0.88], [0.26, 0.96], [0.4, 0.9], [0.47, 0.76],
  [0.4, 0.68], [0.28, 0.7], [0.16, 0.58], [0.14, 0.34], [0.22, 0.12], [0.34, 0],
];

/** Su: kıvrılarak ilerleyen dalga. Yüzeyi yerin ışığını yansıtır. */
function water(): Shape {
  const slices = 16;
  const row = CURL.length;
  const geometry = new THREE.BufferGeometry();
  const points = new THREE.BufferAttribute(new Float32Array((slices + 1) * row * 3), 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', points);
  const colors: number[] = [];
  const triangles: number[] = [];
  const [deep, foam] = [new THREE.Color(0x0b4f8f), new THREE.Color(0xb5ecff)];
  for (let s = 0; s <= slices; s++) {
    for (let i = 0; i < row; i++) {
      const color = deep.clone().lerp(foam, i >= 4 && i <= 8 ? 0.75 : (CURL[i][1] * 0.35));
      colors.push(color.r, color.g, color.b);
      if (s === 0 || i === 0) continue;
      const corner = s * row + i;
      triangles.push(corner - row - 1, corner - 1, corner, corner - row - 1, corner, corner - row);
    }
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(triangles);
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.18, transparent: true, opacity: 0.84, side: THREE.DoubleSide,
      // Karanlık yerde de su rengi kalsın.
      emissive: 0x0b4a80, emissiveIntensity: 0.55,
    }),
  );
  mesh.frustumCulled = false;
  const root = new THREE.Group();
  root.add(mesh);
  return {
    root,
    animate(time) {
      for (let s = 0; s <= slices; s++) {
        const across = (s / slices) * 2 - 1;
        const swell = Math.sqrt(1 - Math.abs(across) ** 3 * 0.96);
        for (let i = 0; i < row; i++) {
          const [x, y] = CURL[i];
          const ripple = 0.035 * Math.sin(s * 1.7 + i * 0.9 - time * 0.55) + 0.02 * Math.sin(s * 3.1 - i + time * 0.8);
          points.setXYZ(s * row + i, x + ripple * (0.4 + y) - Math.abs(across) * 0.22, y * swell * (1 + ripple), across * 0.75);
        }
      }
      points.needsUpdate = true;
      geometry.computeVertexNormals();
    },
  };
}

/** Buz: uzun bir sivri parça ve çevresinde dönen küçükler. */
function ice(): Shape {
  const root = new THREE.Group();
  const material = iceMaterial();
  const shard = new THREE.OctahedronGeometry(1, 0);
  const main = new THREE.Mesh(shard, material);
  main.scale.set(0.34, 0.085, 0.085);
  main.castShadow = true;
  const ring = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const small = new THREE.Mesh(shard, material);
    const angle = (i / 5) * Math.PI * 2;
    small.position.set(-0.1 - 0.07 * (i % 3), 0.13 * Math.cos(angle), 0.13 * Math.sin(angle));
    small.scale.set(0.15 + 0.03 * (i % 2), 0.035, 0.035);
    ring.add(small);
  }
  root.add(main, ring);
  return {
    root,
    animate(time) {
      main.rotation.x = time * 0.18;
      ring.rotation.x = -time * 0.3;
    },
  };
}

export function iceMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0xbfe6ff, emissive: 0x1a6a9c, emissiveIntensity: 0.45, roughness: 0.06, transparent: true, opacity: 0.9, flatShading: true,
  });
}

const SHAPES: Partial<Record<SpecialId, () => Shape>> = { gale: wind, tide: water, frost: ice };

/** Fırlatılan her özel hareketin biçimi. İki dövüşçü aynı anda fırlatabilir. */
export class ProjectileView {
  readonly root = new THREE.Group();
  private readonly shapes = new Map<string, Shape>();

  draw(projectiles: readonly Projectile[], alpha: number): void {
    for (const { root } of this.shapes.values()) root.visible = false;
    for (const p of projectiles) {
      const shape = this.shapeOf(p);
      if (!shape) continue;
      const { box, projectile } = ATTACKS[p.attack];
      const { root } = shape;
      root.visible = true;
      shape.animate(p.frame + alpha);
      // `p.x` son adımın yeri; bir önceki adımla arası yumuşatılır.
      const grow = Math.min(1, (p.frame + 1 + alpha) / 7);
      root.position.set(p.x - p.direction * projectile!.speed * (1 - alpha), box.bottom === 0 ? 0 : (box.bottom + box.top) / 2, 0);
      root.scale.set(p.direction * grow, grow * (p.attack === 'gale' ? root.scale.y : 1), grow);
    }
  }

  private shapeOf({ attack, owner }: Projectile): Shape | null {
    const make = SHAPES[attack as SpecialId];
    if (!make) return null;
    const key = `${attack}${owner}`;
    let shape = this.shapes.get(key);
    if (!shape) {
      shape = make();
      this.shapes.set(key, shape);
      this.root.add(shape.root);
    }
    return shape;
  }
}
