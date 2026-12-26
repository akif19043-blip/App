import * as THREE from 'three';
import type { ArenaId } from './arena';

interface Banner {
  /** Üst kenarının ortası. */
  at: [number, number, number];
  width: number;
  height: number;
  /** Uzaktaki pusun içinde ne kadar kaybolduğu, 0 ile 1 arası. */
  haze: number;
}

/** Asıldıkları demirler resimdedir: `arena/temple.py` içindeki HANGERS ile aynı olmalı. */
export const BANNERS: Partial<Record<ArenaId, Banner[]>> = {
  yanardag: [
    { at: [-3.85, 3.86, -6.2], width: 0.86, height: 2.05, haze: 0.06 },
    { at: [3.85, 3.86, -6.2], width: 0.86, height: 2.05, haze: 0.06 },
  ],
};
const CLOTH = '#7c2411';
const EDGE = '#c98a35';
const ROWS = 14;

/** Rüzgârda sallanan uzun bayraklar. Üzerlerinde oyunun arması durur; hepsi tek çizimdir. */
export class Banners {
  readonly root = new THREE.Group();
  private readonly time = { value: 0 };
  private readonly light = { value: 1 };
  private readonly sets = new Map<ArenaId, THREE.Mesh>();
  private material: THREE.ShaderMaterial | null = null;

  set(arena: ArenaId): void {
    if (BANNERS[arena] && !this.sets.has(arena)) {
      this.material ??= this.cloth();
      const mesh = new THREE.Mesh(shape(BANNERS[arena]), this.material);
      mesh.frustumCulled = false;
      this.sets.set(arena, mesh);
      this.root.add(mesh);
    }
    this.sets.forEach((mesh, id) => (mesh.visible = id === arena));
  }

  draw(time: number, dark: number): void {
    this.time.value = time;
    this.light.value = 1 - dark;
  }

  private cloth(): THREE.ShaderMaterial {
    const map = new THREE.CanvasTexture(emblem());
    map.anisotropy = 4;
    return new THREE.ShaderMaterial({
      uniforms: { map: { value: map }, time: this.time, light: this.light },
      side: THREE.DoubleSide,
      vertexShader: `
        attribute vec2 own;
        uniform float time;
        varying vec2 at;
        varying float slope, haze;
        void main() {
          at = uv;
          haze = own.y;
          float down = 1.0 - uv.y;
          float beat = time * 1.7 + own.x - down * 4.2 + uv.x * 1.6;
          float gust = 0.55 + 0.45 * sin(time * 0.43 + own.x);
          vec3 p = position;
          p.z += sin(beat) * 0.16 * down * gust;
          p.x += (sin(time * 0.8 + own.x) * 0.10 + 0.05) * down * down * gust;
          // Kıvrımın kameraya bakmayan yanı koyu kalır.
          slope = cos(beat) * gust * smoothstep(0.0, 0.35, down) + 0.6 * sin(uv.x * 19.0 + own.x) * (1.0 - 0.6 * down);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        uniform sampler2D map;
        uniform float light;
        varying vec2 at;
        varying float slope, haze;
        void main() {
          vec4 seen = texture2D(map, at);
          if (seen.a < 0.5) discard;
          vec3 color = seen.rgb * (0.80 + 0.26 * slope) * mix(0.72, 1.0, at.y);
          gl_FragColor = vec4(mix(color, vec3(0.36, 0.19, 0.16), haze) * light, 1.0);
        }`,
    });
  }
}

function shape(banners: Banner[]): THREE.BufferGeometry {
  const points: number[] = [];
  const uvs: number[] = [];
  const own: number[] = [];
  const triangles: number[] = [];
  banners.forEach(({ at: [x, y, z], width, height, haze }, i) => {
    const first = points.length / 3;
    for (let row = 0; row <= ROWS; row++) {
      for (let column = 0; column <= 4; column++) {
        points.push(x + (column / 4 - 0.5) * width, y - (row / ROWS) * height, z);
        uvs.push(column / 4, 1 - row / ROWS);
        own.push(i * 2.1, haze);
        if (row === 0 || column === 0) continue;
        const corner = first + row * 5 + column;
        triangles.push(corner - 6, corner - 1, corner, corner - 6, corner, corner - 5);
      }
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('own', new THREE.Float32BufferAttribute(own, 2));
  return geometry.setIndex(triangles);
}

/** Bayrağın resmi: ucu çatallı, yıpranmış kumaş; altın kenar ve oyunun arması. */
function emblem(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const [w, h] = [canvas.width, canvas.height] = [256, 640];
  const pen = canvas.getContext('2d')!;
  const outline = (inset: number) => {
    pen.beginPath();
    pen.moveTo(inset, 0);
    pen.lineTo(w - inset, 0);
    pen.lineTo(w - inset, h - inset * 1.6);
    pen.lineTo(w / 2, h - 96 - inset);
    pen.lineTo(inset, h - inset * 1.6);
    pen.closePath();
  };
  outline(3);
  pen.fillStyle = CLOTH;
  pen.fill();
  pen.save();
  pen.clip();
  // Dokuma: ince enine ve boyuna iplikler.
  for (let i = 0; i < 520; i++) {
    const dark = (i * 7919) % 13 < 6;
    pen.fillStyle = dark ? 'rgba(20,4,0,0.10)' : 'rgba(255,170,110,0.06)';
    if (i % 2) pen.fillRect(0, (i * 53) % h, w, 1.5);
    else pen.fillRect((i * 37) % w, 0, 1.5, h);
  }
  pen.restore();
  pen.strokeStyle = EDGE;
  pen.lineWidth = 7;
  outline(17);
  pen.stroke();
  // Logodaki altı kıymık (`logo/build.py`).
  const [cx, cy, r] = [w / 2, 230, 88];
  pen.fillStyle = EDGE;
  for (let i = 0; i < 6; i++) {
    pen.beginPath();
    for (const [far, turn] of [[1, 3], [0.9, 30], [1, 57], [0.6, 52], [0.24, 66], [0.52, 22]]) {
      const angle = ((turn + i * 60 - 90) * Math.PI) / 180;
      pen.lineTo(cx + r * far * Math.cos(angle), cy + r * far * Math.sin(angle));
    }
    pen.fill();
  }
  return canvas;
}
