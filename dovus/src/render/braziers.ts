import * as THREE from 'three';
import type { ArenaId } from './arena';

interface Fire {
  /** Çanakların yeri ve ağzının yüksekliği. Çanak ve zemine düşen ışığı yerin kendi modelindedir; `arena/` içindeki yerleriyle aynı olmalı. */
  places: [number, number][];
  height: number;
  flame: { width: number; height: number };
  /** Alevin dışı, ortası ve en sıcak yeri; yazılmazsa turuncu. */
  colors?: [number, number, number];
}

export const FIRES: Partial<Record<ArenaId, Fire>> = {
  // `arena/gece.py`: BOWLS ve BOWL_TOP.
  gece: { places: [[-4.3, -4], [4.3, -4]], height: 1.02, flame: { width: 1.0, height: 1.35 } },
  // `arena/temple.py`: BOWLS ve TERRACE.
  yanardag: { places: [[-5.3, -14.7], [5.3, -14.7]], height: 2.1, flame: { width: 1.5, height: 2.3 } },
  // `arena/gol.py`: BOWLS ve BOWL_TOP. Buz alevi.
  gol: { places: [[-4.6, -11.2], [4.6, -11.2]], height: 1.45, flame: { width: 1.35, height: 1.7 }, colors: [0x0b3fd0, 0x1f9dff, 0xb8f4ff] },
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

  private build({ places, height, flame: size, colors }: Fire): THREE.Group {
    const group = new THREE.Group();
    const flame = new THREE.PlaneGeometry(size.width, size.height);

    places.forEach(([x, z], i) => {
      const burning = new THREE.Mesh(flame, this.burning(i * 7.3, colors));
      burning.position.set(x, height + 0.2 + size.height * 0.45, z);
      group.add(burning);
    });
    return group;
  }

  /** Yukarı akan gürültüyle yanan alev. Kamera hep önden baktığı için tek düz yüzey yeter. */
  private burning(seed: number, colors = [0xf22b05, 0xff851a, 0xffdb7a]): THREE.ShaderMaterial {
    // Renkler ekranda görünecekleri gibidir; alev film eğrisinden geçmez.
    const [outer, middle, core] = colors.map((hex) => ({ value: new THREE.Color().setHex(hex, THREE.LinearSRGBColorSpace) }));
    return new THREE.ShaderMaterial({
      uniforms: { time: this.time, seed: { value: seed }, outer, middle, core },
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform float time, seed;
        uniform vec3 outer, middle, core;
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
          vec3 color = mix(outer, middle, smoothstep(0.25, 0.8, heat));
          color = mix(color, core, smoothstep(0.8, 1.4, heat));
          gl_FragColor = vec4(color * a, a * 0.55);
        }`,
    });
  }

  draw(seconds: number): void {
    this.time.value += Math.min(seconds, 0.1);
  }
}
