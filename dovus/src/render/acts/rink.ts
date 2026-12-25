import * as THREE from 'three';
import type { FinaleConfig } from '../../game/config';
import type { FinaleMoment } from '../../game/finale';
import { approach, between, ICE, type Act, type Kit, type Scene } from './act';

/** Buzun en geniş yarıçapı (metre). */
const WIDE = 3.1;

/** Buzun ne kadarının yayıldığı, 0 ile 1 arası. Raunt bitene kadar erimez. */
export const frozen = ({ snap, frozen: done }: FinaleConfig<'rink'>, frame: number): number => between(snap, done, frame);

/** Ayaz, Buz Pisti: yer buz tutar. */
export class Rink implements Act<'rink'> {
  readonly root = new THREE.Group();
  private readonly uniforms = { reach: { value: 0 }, eye: { value: new THREE.Vector3() } };
  private readonly ice: THREE.Mesh;
  private spread = 0;

  constructor(private readonly kit: Kit) {
    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        varying vec2 vAt;
        varying vec3 vPlace;
        void main() {
          vAt = position.xz;
          vPlace = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * viewMatrix * vec4(vPlace, 1.0);
        }`,
      fragmentShader: `
        uniform float reach;
        varying vec2 vAt;
        varying vec3 vPlace;
        float speck(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 cell = floor(p), at = smoothstep(0.0, 1.0, fract(p));
          return mix(mix(speck(cell), speck(cell + vec2(1.0, 0.0)), at.x), mix(speck(cell + vec2(0.0, 1.0)), speck(cell + 1.0), at.x), at.y);
        }
        // İki gürültünün eşitlendiği yerde ince, ak bir çatlak geçer.
        float vein(vec2 p, float thin) { return smoothstep(thin, 0.0, abs(noise(p) - noise(p + 19.7))); }
        void main() {
          float away = length(vAt);
          float angle = atan(vAt.y, vAt.x);
          // Kenarı kırağı gibi dilim dilim uzar.
          float ragged = 0.72 + 0.28 * noise(vec2(angle * 5.0, 3.0)) - 0.10 * noise(vec2(angle * 23.0, away * 5.0));
          float edge = reach * ragged - away;
          float inside = smoothstep(0.0, 0.16, edge);
          float rime = inside * smoothstep(0.5, 0.0, edge);
          float cracks = 0.75 * vein(vAt * 1.7, 0.03) + 0.4 * vein(vAt * 4.3 + 7.0, 0.045);
          // Işığın buzda parladığı yer kamerayla birlikte gezer.
          vec3 look = normalize(cameraPosition - vPlace);
          float glare = pow(max(0.0, 1.0 - look.y), 3.0) * 0.55 + 0.5 * exp(-3.0 * abs(vPlace.x - cameraPosition.x + 0.8)) * noise(vAt * vec2(9.0, 2.0));
          float frost = noise(vAt * 7.0) * 0.5 + noise(vAt * 19.0) * 0.5;
          vec3 color = mix(vec3(0.16, 0.36, 0.55), vec3(0.62, 0.82, 0.95), 0.25 + 0.4 * frost);
          color = mix(color, vec3(0.93, 0.98, 1.0), clamp(cracks + glare * 0.6 + rime * 0.8, 0.0, 1.0));
          float solid = inside * clamp(0.58 + 0.2 * frost + 0.4 * cracks + 0.3 * rime, 0.0, 0.93);
          gl_FragColor = vec4(color, solid);
          #include <colorspace_fragment>
        }`,
    });
    this.ice = new THREE.Mesh(new THREE.CircleGeometry(WIDE, 40).rotateX(-Math.PI / 2), material);
    this.ice.position.y = 0.004;
    this.ice.scale.z = 0.62;
    this.ice.renderOrder = 0.5;
    this.ice.frustumCulled = false;
    this.root.add(this.ice);
  }

  moment(moment: FinaleMoment, { winner, loser, limbs }: Scene<'rink'>): void {
    const { particles, shards } = this.kit;
    const fist = limbs.winner?.fist;
    if (moment === 'snap' && fist) {
      particles.emit({ x: fist.x, y: fist.y, colors: ICE, count: 18, speed: 2.6, life: 0.4, size: 0.02, stretch: 0.025, drag: 4 });
      particles.emit({ x: fist.x, y: fist.y, colors: ICE, count: 1, speed: 0.01, life: 0.16, size: 0.35, alpha: 0.7, solid: 0.15 });
    }
    if (moment === 'slip') shards.throw({ x: loser.x, y: 0.05, count: 5, up: 1.6, size: 0.03, life: 0.6 });
    if (moment === 'glide') shards.throw({ x: winner.x, y: 0.05, count: 4, up: 1.4, forward: -winner.facing, size: 0.026, life: 0.6 });
  }

  draw({ config, frame, winner, loser, loserX, limbs }: Scene<'rink'>, steps: number, seconds: number): void {
    this.spread = approach(this.spread, frozen(config, frame), seconds, 20);
    this.ice.visible = this.spread > 0.01;
    this.ice.position.x = loserX;
    this.uniforms.reach.value = this.spread * WIDE;
    const { snap, slip, drop, glide, stop } = config;
    const { particles, litter } = this.kit;
    for (let i = 0; i < steps; i++) {
      if (frame > snap && frame < config.frozen + 4) this.creep(loserX);
      const heel = limbs.loser?.foot;
      if (heel && frame > slip && frame < drop && frame % 3 === 0) {
        particles.emit({ x: heel.x, y: 0.05, angle: Math.PI / 2, spread: 1.2, colors: ICE, count: 3, speed: 1.6, life: 0.4, size: 0.016, gravity: 6, solid: 0.6, scatter: 0.1 });
      }
      if (frame > glide && frame < stop && litter.amount > 0) {
        particles.emit({ x: winner.x - winner.facing * 0.1, y: 0.04, angle: winner.facing === 1 ? 2.5 : 0.64, spread: 0.4, colors: ICE, count: 2, speed: 1.5, life: 0.4, size: 0.016, gravity: 4, solid: 0.6 });
      }
      // Düşen, buzun üstünde biraz daha kayar.
      if (frame > drop + 8 && frame < drop + 40 && frame % 2 === 0) {
        particles.emit({ x: loser.x - loser.facing * 0.4, y: 0.05, colors: ICE, angle: Math.PI / 2, spread: 1.3, count: 1, speed: 1, life: 0.5, size: 0.09, alpha: 0.25, solid: 0.8, scatter: 0.5 });
      }
    }
  }

  reset(): void {
    this.spread = 0;
  }

  /** Buzun ilerleyen kenarında kırağı tüter. */
  private creep(x: number): void {
    const count = 1 + Math.round(3 * this.kit.litter.amount);
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const away = this.spread * WIDE * 0.85;
      this.kit.particles.emit({
        x: x + Math.cos(angle) * away, y: 0.06, z: Math.sin(angle) * away * 0.62, angle: Math.PI / 2, spread: 0.8, colors: ICE, count: 1, speed: 0.8, life: 0.6, size: 0.1,
        gravity: -0.3, alpha: 0.35, solid: 0.7,
      });
    }
  }
}
