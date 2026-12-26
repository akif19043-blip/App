import * as THREE from 'three';
import type { ArenaId } from './arena';

interface Fire {
  /** Çanakların yeri ve ağzının yüksekliği. Zemine düşen ışıkları resimdedir; `arena/` içindeki yerleriyle aynı olmalı. */
  places: [number, number][];
  height: number;
  flame: { width: number; height: number };
  /** Resimde çanak yoksa demir mangalı oyun koyar. */
  iron: boolean;
}

export const FIRES: Partial<Record<ArenaId, Fire>> = {
  gece: { places: [[-3.9, -2.9], [3.9, -2.9]], height: 1.05, flame: { width: 0.75, height: 1.15 }, iron: true },
  // `arena/temple.py`: BOWLS ve TERRACE.
  yanardag: { places: [[-5.3, -14.7], [5.3, -14.7]], height: 2.1, flame: { width: 1.5, height: 2.3 }, iron: false },
};

/** Dövüş yerinin iki yanında yanan ateşler. */
export class Braziers {
  readonly root = new THREE.Group();
  private readonly time = { value: 0 };
  private readonly fires = new Map<ArenaId, THREE.Group>();

  constructor() {
    for (const [arena, fire] of Object.entries(FIRES) as [ArenaId, Fire][]) {
      const group = this.build(fire);
      group.visible = false;
      this.fires.set(arena, group);
      this.root.add(group);
    }
  }

  set(arena: ArenaId): void {
    this.fires.forEach((group, id) => (group.visible = id === arena));
  }

  private build({ places, height, flame: size, iron: standing }: Fire): THREE.Group {
    const group = new THREE.Group();
    const iron = new THREE.MeshStandardMaterial({ color: 0x1c1715, metalness: 0.7, roughness: 0.6, side: THREE.DoubleSide });
    const coals = new THREE.MeshBasicMaterial({ color: 0xff6a1c, toneMapped: false });
    const profile = [[0.02, 0], [0.16, 0.03], [0.27, 0.12], [0.33, 0.25], [0.35, 0.26]].map(([x, y]) => new THREE.Vector2(x, y));
    const bowl = new THREE.LatheGeometry(profile, 20);
    const leg = new THREE.CylinderGeometry(0.018, 0.024, height * 1.06, 6);
    const bed = new THREE.SphereGeometry(0.3, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    const flame = new THREE.PlaneGeometry(size.width, size.height);

    places.forEach(([x, z], i) => {
      const place = new THREE.Group();
      place.position.set(x, 0, z);
      if (standing) {
        const top = new THREE.Mesh(bowl, iron);
        top.position.y = height;
        const fire = new THREE.Mesh(bed, coals);
        fire.position.y = height + 0.2;
        fire.scale.y = 0.25;
        place.add(top, fire);
        for (let k = 0; k < 3; k++) {
          const angle = (k / 3) * Math.PI * 2 + 0.5;
          const post = new THREE.Mesh(leg, iron);
          post.position.set(Math.cos(angle) * 0.24, height / 2, Math.sin(angle) * 0.24);
          post.rotation.set(Math.sin(angle) * -0.14, 0, Math.cos(angle) * 0.14);
          place.add(post);
        }
      }
      const burning = new THREE.Mesh(flame, this.burning(i * 7.3));
      burning.position.set(0, height + 0.2 + size.height * 0.45, 0);
      place.add(burning);
      group.add(place);
    });
    return group;
  }

  /** Yukarı akan gürültüyle yanan alev. Kamera hep önden baktığı için tek düz yüzey yeter. */
  private burning(seed: number): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: { time: this.time, seed: { value: seed } },
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform float time, seed;
        varying vec2 at;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
        }
        void main() {
          vec2 p = vec2(at.x * 2.0 - 1.0, at.y);
          vec2 q = vec2(p.x * 2.4 + seed, p.y * 2.2 - time * 2.1);
          float n = noise(q) * 0.55 + noise(q * 2.1 + vec2(0, -time)) * 0.3 + noise(q * 4.3) * 0.15;
          p.x += (n - 0.5) * 0.9 * p.y;
          float body = 1.0 - abs(p.x) / (0.62 * (1.0 - p.y * 0.72));
          float heat = body * 1.15 + n * 1.3 - p.y * 1.55 - 0.25;
          float a = smoothstep(0.12, 0.62, heat) * smoothstep(0.0, 0.08, p.y);
          vec3 color = mix(vec3(0.95, 0.17, 0.02), vec3(1.0, 0.52, 0.10), smoothstep(0.25, 0.8, heat));
          color = mix(color, vec3(1.0, 0.86, 0.48), smoothstep(0.8, 1.4, heat));
          gl_FragColor = vec4(color * a, a * 0.55);
        }`,
    });
  }

  draw(seconds: number): void {
    this.time.value += Math.min(seconds, 0.1);
  }
}
