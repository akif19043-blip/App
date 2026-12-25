import * as THREE from 'three';
import type { FinaleConfig } from '../../game/config';
import type { FinaleMoment } from '../../game/finale';
import { approach, between, WIND, type Act, type Kit, type Scene } from './act';

const TALL = 2.15;
/** Rakibin çevresinde dönen kum, kar veya külün en çok kaç parça olduğu. */
const SPECKS = 16;

/** Rüzgârın gücü: hızlanır, parmak kalkınca kesilir. */
export const gust = ({ gust: start, full, halt, still }: FinaleConfig<'whirl'>, frame: number): number =>
  between(start, full, frame) * (1 - between(halt, still - 6, frame));

/** Poyraz, Topaç: rakibin çevresinde dönen hortum. */
export class Whirl implements Act<'whirl'> {
  readonly root = new THREE.Group();
  private readonly uniforms = { time: { value: 0 }, power: { value: 0 } };
  private readonly funnel: THREE.Mesh;
  private power = 0;
  private turned = 0;

  constructor(private readonly kit: Kit) {
    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `
        uniform float time;
        varying float vUp;
        varying vec2 vAround;
        varying float vFront;
        void main() {
          vUp = position.y / ${TALL.toFixed(2)};
          vAround = normalize(position.xz);
          // Hortumun gövdesi kıvrılarak salınır.
          vec3 place = position;
          place.xz += 0.07 * vUp * vec2(sin(vUp * 4.0 + time * 9.0), cos(vUp * 4.0 + time * 9.0));
          vFront = normalize(normalMatrix * vec3(vAround.x, 0.0, vAround.y)).z;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(place, 1.0);
        }`,
      fragmentShader: `
        uniform float time, power;
        varying float vUp;
        varying vec2 vAround;
        varying float vFront;
        float speck(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float layer(vec2 p, float z) {
          vec2 cell = floor(p), at = smoothstep(0.0, 1.0, fract(p));
          return mix(mix(speck(vec3(cell, z)), speck(vec3(cell + vec2(1.0, 0.0), z)), at.x),
                     mix(speck(vec3(cell + vec2(0.0, 1.0), z)), speck(vec3(cell + 1.0, z)), at.x), at.y);
        }
        float noise(vec3 p) { return mix(layer(p.xy, floor(p.z)), layer(p.xy, floor(p.z) + 1.0), smoothstep(0.0, 1.0, fract(p.z))); }
        void main() {
          // Hortumla birlikte döner; yukarısı biraz geriden gelir. Yatayda uzun, düşeyde ince şeritler olur.
          float turn = time * 6.2832 - vUp * 2.2;
          vec2 way = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * vAround;
          float up = vUp + 0.05 * way.x;
          float streak = 0.6 * noise(vec3(way * 1.5 + 9.0, up * 23.0)) + 0.4 * noise(vec3(way * 2.6 + 31.0, up * 58.0));
          float band = smoothstep(0.52, 0.80, streak);
          float ends = smoothstep(0.0, 0.16, vUp) * smoothstep(1.0, 0.62, vUp);
          // Şeritler iki yanda incelip yok olur; öndekiler, içindeki görünsün diye siliktir.
          float side = smoothstep(0.02, 0.42, abs(vFront));
          float strength = power * ends * (side * (0.06 + 0.94 * band) * (vFront > 0.0 ? 0.62 : 1.0) + 0.25 * band * (1.0 - side));
          vec3 color = mix(vec3(0.16, 0.66, 0.56), vec3(0.80, 1.0, 0.95), band);
          gl_FragColor = vec4(color, 1.0);
          #include <colorspace_fragment>
          gl_FragColor = vec4(gl_FragColor.rgb * strength * 0.8, strength * 0.3);
        }`,
    });
    // Dibi dar, yukarı doğru çan gibi açılır.
    const outline = Array.from({ length: 13 }, (_, i) => new THREE.Vector2(0.5 + 0.62 * (i / 12) ** 1.7, (i / 12) * TALL));
    const shape = new THREE.LatheGeometry(outline, 40);
    this.funnel = new THREE.Mesh(shape, material);
    this.funnel.renderOrder = 2;
    this.funnel.frustumCulled = false;
    this.root.add(this.funnel);
  }

  moment(moment: FinaleMoment, { loser }: Scene<'whirl'>): void {
    const { litter, particles } = this.kit;
    if (moment === 'gust') return litter.slam(loser.x);
    // Rüzgâr kesilince tuttuğu ne varsa çevreye savrulur.
    litter.puff(loser.x);
    for (const angle of [0.35, Math.PI - 0.35]) {
      particles.emit({ x: loser.x, y: 1, angle, spread: 0.7, count: 9, colors: WIND, speed: 4, life: 0.4, size: 0.02, stretch: 0.05, drag: 3, alpha: 0.7, scatter: 0.8 });
    }
  }

  draw({ config, frame, winner, loser, limbs }: Scene<'whirl'>, steps: number, seconds: number): void {
    this.power = approach(this.power, gust(config, frame), seconds, 18);
    const { power, uniforms, kit } = this;
    this.funnel.visible = power > 0.01;
    this.funnel.position.x = loser.x;
    this.turned += seconds * 1.5 * power;
    uniforms.time.value = this.turned;
    uniforms.power.value = power;
    kit.litter.whirl(loser.x, power);
    for (let i = 0; i < steps; i++) {
      if (power > 0.1) this.carry(loser.x, power);
      const from = limbs.winner?.fist;
      if (from && frame > config.gust - 10 && frame < config.gust + 14) this.send(from, winner.facing);
    }
  }

  reset(): void {
    this.power = 0;
    this.kit.litter.whirl(0, 0);
  }

  /** Yerden kalkan taneler halka halka döner; her karede kısa ömürlü bir iz bırakırlar. */
  private carry(x: number, power: number): void {
    const { particles, litter } = this.kit;
    const count = Math.round(5 + (SPECKS - 5) * litter.amount);
    for (let i = 0; i < count; i++) {
      const own = Math.abs(Math.sin(i * 12.9898) * 43.7585) % 1;
      const angle = this.turned * 2 * Math.PI * (0.8 + 0.4 * own) + i * 2.4;
      const y = 0.08 + 1.9 * ((own * 7 + this.turned * (0.12 + 0.1 * own)) % 1);
      const away = 0.55 + 0.26 * y + 0.1 * own;
      const [side, depth] = [Math.sin(angle), Math.cos(angle)];
      const across = depth * away * 9 * power;
      particles.emit({
        x: x + side * away, y, z: depth * away, colors: litter.grains, count: 1, angle: across > 0 ? 0 : Math.PI, spread: 0.05, speed: Math.abs(across) * 0.5,
        life: 0.12, size: 0.02 + 0.014 * own, stretch: 0.02, solid: 1, alpha: 0.9 * power,
      });
    }
  }

  /** Avuçlarından çıkan rüzgâr. */
  private send({ x, y }: { x: number; y: number }, facing: 1 | -1): void {
    this.kit.particles.emit({
      x, y, angle: facing === 1 ? 0 : Math.PI, spread: 0.35, count: 3, colors: WIND, speed: 7, life: 0.35, size: 0.022, stretch: 0.05, alpha: 0.7, scatter: 0.4,
    });
  }
}
