import * as THREE from 'three';

/** Halkanın yarıçapı ve alevin en yüksek hali (metre). */
export const RING_RADIUS = 0.66;
const TALL = 1.15;

/** Yerde yanan ateş halkası. Alevler tek bir silindirin üstünde hesaplanır; tek çizim çağrısıdır. */
export class FireRing {
  readonly mesh: THREE.Mesh;
  private readonly uniforms = { time: { value: 0 }, power: { value: 0 }, closed: { value: 0 }, start: { value: 0.25 } };

  constructor() {
    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      // Arka ve ön yüz tek çizimde.
      forceSinglePass: true,
      // Parçacıklar gibi: renk saydamlıkla baştan çarpılır.
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `
        varying vec2 vAt;
        void main() {
          vAt = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform float time, power, closed, start;
        varying vec2 vAt;
        float speck(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        // Halkanın eki belli olmasın diye yatayda başa sarar.
        float noise(vec2 p, float wrap) {
          vec2 cell = floor(p), at = smoothstep(0.0, 1.0, fract(p));
          float left = mod(cell.x, wrap), right = mod(cell.x + 1.0, wrap);
          return mix(mix(speck(vec2(left, cell.y)), speck(vec2(right, cell.y)), at.x),
                     mix(speck(vec2(left, cell.y + 1.0)), speck(vec2(right, cell.y + 1.0)), at.x), at.y);
        }
        void main() {
          float around = vAt.x, up = vAt.y;
          float flow = 0.5 * noise(vec2(around * 17.0, up * 1.7 - time * 2.2), 17.0)
                     + 0.32 * noise(vec2(around * 37.0, up * 3.6 - time * 3.9), 37.0)
                     + 0.18 * noise(vec2(around * 71.0, up * 8.0 - time * 6.3), 71.0);
          // Öndeki alevler alçaktır; arkasındaki rakibi kapatmaz.
          float back = 0.5 - 0.5 * cos(around * 6.2832);
          float tall = power * (0.5 + 0.5 * noise(vec2(around * 13.0, time * 1.3), 13.0)) * mix(0.62, 1.0, back);
          float heat = flow * 1.5 - 0.06 - up / max(tall, 0.02);
          // Alevin dibi yere düz bir çizgi çizmez.
          float foot = smoothstep(0.0, 0.05 + 0.1 * flow, up);
          // Alev, geldiği yerden iki yana koşup arkada birleşir.
          float away = abs(fract(around - start + 0.5) - 0.5) * 2.0;
          float strength = foot * smoothstep(0.0, 0.32, heat) * smoothstep(closed + 0.02, closed - 0.1, away);
          vec3 color = mix(vec3(0.95, 0.12, 0.01), vec3(1.0, 0.42, 0.04), smoothstep(0.15, 0.55, heat));
          color = mix(color, vec3(1.0, 0.86, 0.42), smoothstep(0.6, 1.15, heat));
          gl_FragColor = vec4(color, 1.0);
          #include <colorspace_fragment>
          gl_FragColor = vec4(gl_FragColor.rgb * strength, strength * 0.45);
        }`,
    });
    const shape = new THREE.CylinderGeometry(RING_RADIUS * 0.86, RING_RADIUS, TALL, 48, 1, true).translate(0, TALL / 2, 0);
    this.mesh = new THREE.Mesh(shape, material);
    this.mesh.renderOrder = 2;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  /** `power` alevin boyu, `closed` halkanın ne kadarının yandığı (ikisi de 0-1), `from` ateşin geldiği yön. */
  draw(x: number, from: 1 | -1, power: number, closed: number, seconds: number): void {
    this.mesh.visible = power > 0.01 && closed > 0;
    if (!this.mesh.visible) return;
    const { uniforms } = this;
    this.mesh.position.x = x;
    uniforms.time.value += seconds;
    uniforms.power.value = power;
    // Son dilim de kapansın.
    uniforms.closed.value = closed * 1.12;
    uniforms.start.value = from === 1 ? 0.25 : 0.75;
  }
}
