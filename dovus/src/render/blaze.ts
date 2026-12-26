import * as THREE from 'three';
import { ATTACKS } from '../game/config';
import type { Projectile } from '../game/fight';

/** Alevin çizildiği boy (metre). `column`: 0 duvar, 1 yerden fışkıran sütun. */
const SHAPES = {
  firewall: { width: 1.25, height: 1.85, column: 0 },
  pillar: { width: 1.05, height: 3, column: 1 },
};
type Kind = keyof typeof SHAPES;
/** Yerdeki kor lekesinin eni ve derinliği (metre). */
const SPOT = { width: 1.5, depth: 1 };
/** Önde ve arkada birer alev yüzü; içindeki dövüşçü ikisinin arasında kalır (metre). */
const FACES = [-0.32, 0.34];
/** Sönerken alevin ve yerdeki korun saniyede azalma hızı. */
const FADE = { flame: 10, spot: 4 };
/** Fışkıran alev, rakibe hemen değse de bu kadar saniyede yükselir, durur ve söner. */
const SPOUT = { up: 0.05, hold: 0.22, out: 0.5 };

interface Burning {
  mesh: THREE.Mesh;
  /** Fışkıralı geçen saniye. */
  age: number;
  uniforms: Record<'time' | 'power' | 'heat' | 'column' | 'seed', { value: number }>;
}

/** İki alev yüzü ve yerdeki leke tek parçadır, tek çizimde gösterilir. */
function build(kind: Kind, seed: number): Burning {
  const { width, height, column } = SHAPES[kind];
  const faces = FACES.map((z) => new THREE.PlaneGeometry(width, height).translate(0, height / 2, z));
  const spot = new THREE.PlaneGeometry(SPOT.width, SPOT.depth).rotateX(-Math.PI / 2).translate(0, 0.012, 0);
  const parts = [spot, ...faces];
  const geometry = new THREE.BufferGeometry();
  const all = (name: string) => parts.flatMap((part) => [...part.getAttribute(name).array]);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(all('position'), 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(all('uv'), 2));
  // 0 yerdeki leke, 1 arkadaki yüz, 2 öndeki yüz.
  geometry.setAttribute('layer', new THREE.Float32BufferAttribute(parts.flatMap((_, i) => [i, i, i, i]), 1));
  geometry.setIndex(parts.flatMap((part, i) => [...part.getIndex()!.array].map((corner) => corner + i * 4)));
  const uniforms = { time: { value: 0 }, power: { value: 0 }, heat: { value: 0 }, column: { value: column }, seed: { value: seed } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    // Parçacıklar gibi: renk saydamlıkla baştan çarpılır.
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `
      attribute float layer;
      varying vec2 at;
      varying float part;
      void main() {
        at = uv;
        part = layer;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float time, power, heat, column, seed;
      varying vec2 at;
      varying float part;
      float speck(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(speck(i), speck(i + vec2(1, 0)), f.x), mix(speck(i + vec2(0, 1)), speck(i + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        vec2 p = vec2(at.x * 2.0 - 1.0, at.y);
        float strength, glow;
        if (part < 0.5) {
          // Yerdeki leke: ortadan dışa yayılan kızıl çatlaklar.
          vec2 q = vec2(p.x, at.y * 2.0 - 1.0);
          float far = length(q);
          float crack = 1.0 - smoothstep(0.0, 0.16, abs(noise(q * 4.5 + seed) - 0.5));
          float inside = 1.0 - smoothstep(heat * 0.5, heat, far + 0.22 * noise(q * 3.0 + time));
          strength = inside * heat * (0.4 + 0.6 * crack) * (0.82 + 0.18 * sin(time * 22.0));
          glow = crack * 0.6 + (1.0 - far) * 0.55;
        } else {
          float own = seed + part * 5.3;
          float rush = mix(2.0, 4.4, column);
          float rise = p.y * mix(2.2, 3.6, column);
          float n = noise(vec2(p.x * 2.6 + own, rise - time * rush)) * 0.52
                  + noise(vec2(p.x * 5.6 - own, rise * 2.1 - time * rush * 1.6)) * 0.31
                  + noise(vec2(p.x * 11.0 + own, rise * 4.0 - time * rush * 2.3)) * 0.17;
          float across = abs(p.x + (n - 0.5) * 0.55 * p.y);
          // Duvarın dilleri ayrı ayrı yükselir; sütun dimdik fışkırır ve tepesinde açılır.
          float tongue = 0.52 + 0.48 * noise(vec2(p.x * 3.4 + own, time * 1.8));
          float tall = max(power * mix(tongue, 1.0, column), 0.02);
          float side = mix(1.0 - smoothstep(0.5, 0.95, across), 1.0 - smoothstep(0.3, 0.72 + 0.25 * p.y, across), column);
          // Dibi yere düz bir çizgi çizmez: kenarlara doğru yükselir ve dalgalanır.
          float foot = p.y - 0.05 * p.x * p.x - 0.05 * n;
          float body = side * 0.75 + n * 1.25 - pow(p.y / tall, mix(1.0, 2.2, column)) * 1.1 - mix(0.52, 0.35, column);
          strength = smoothstep(0.02, 0.42, body) * smoothstep(0.0, 0.05, side) * smoothstep(-0.02, 0.09, foot) * step(0.01, power);
          glow = body;
        }
        vec3 color = mix(vec3(0.9, 0.13, 0.01), vec3(1.0, 0.46, 0.06), smoothstep(0.15, 0.6, glow));
        color = mix(color, vec3(1.0, 0.87, 0.5), smoothstep(0.62, 1.15, glow));
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
        // Arkadaki yüz dolu yanar, öndekinin içinden dövüşçü seçilir.
        float cover = part < 0.5 ? 0.9 : part < 1.5 ? 1.0 : 0.6;
        gl_FragColor = vec4(gl_FragColor.rgb * strength * cover, strength * cover * 0.6);
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 2;
  mesh.frustumCulled = false;
  mesh.visible = false;
  return { mesh, uniforms, age: Infinity };
}

/** Yerinde yanan ateşler: duvar ve sütun. Değince veya süresi dolunca bir anda kaybolmaz, söner. */
export class Blaze {
  readonly root = new THREE.Group();
  private readonly fires = new Map<string, Burning>();

  constructor() {
    for (const owner of [0, 1]) {
      for (const kind of Object.keys(SHAPES) as Kind[]) {
        const fire = build(kind, owner * 3.7 + 1.3);
        this.fires.set(`${kind}${owner}`, fire);
        this.root.add(fire.mesh);
      }
    }
  }

  /** Yerdeki leke patladı. */
  erupt(attack: string, owner: 0 | 1): void {
    const fire = this.fires.get(`${attack}${owner}`);
    if (fire) fire.age = 0;
  }

  draw(projectiles: readonly Projectile[], alpha: number, seconds: number): void {
    for (const [name, fire] of this.fires) {
      const { mesh, uniforms } = fire;
      const { time, power, heat } = uniforms;
      const now = projectiles.find(({ attack, owner }) => `${attack}${owner}` === name);
      if (now) {
        const { frames, delay = 0 } = ATTACKS[now.attack].projectile!;
        const frame = now.frame + alpha;
        mesh.position.x = now.x;
        power.value = delay ? 0 : Math.max(0, Math.min(1, frame / 5, (frames - frame) / 6));
        heat.value = Math.min(1, 0.25 + frame / (delay || 6));
      } else {
        power.value *= Math.exp(-FADE.flame * seconds);
        heat.value *= Math.exp(-FADE.spot * seconds);
      }
      fire.age += seconds;
      if (fire.age < SPOUT.out) power.value = Math.min(1, (fire.age + 0.02) / SPOUT.up, (SPOUT.out - fire.age) / (SPOUT.out - SPOUT.hold));
      mesh.visible = power.value > 0.02 || heat.value > 0.03;
      if (mesh.visible) time.value += seconds;
    }
  }
}
