import * as THREE from 'three';

/** Dalganın yandan görünüşü: [ileri, yukarı]. Sırtı yatık, tepesi öne kıvrılır. */
const PROFILE = [
  [-1.25, 0], [-1.0, 0.05], [-0.74, 0.16], [-0.5, 0.33], [-0.27, 0.54], [-0.06, 0.74], [0.13, 0.89], [0.3, 0.96], [0.43, 0.93], [0.5, 0.82],
  [0.45, 0.73], [0.35, 0.71], [0.24, 0.58], [0.2, 0.38], [0.24, 0.17], [0.36, 0],
];
const SLICES = 24;

/** Derya'nın bitirişindeki büyük dalga. Köpüğü ve akışı ekran kartında hesaplanır; tek çizim çağrısıdır. */
export class Sea {
  readonly mesh: THREE.Mesh;
  private readonly points: THREE.BufferAttribute;
  private readonly uniforms = { time: { value: 0 }, calm: { value: 0 }, thick: { value: 1 } };

  constructor() {
    const row = PROFILE.length;
    const geometry = new THREE.BufferGeometry();
    this.points = new THREE.BufferAttribute(new Float32Array((SLICES + 1) * row * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const at: number[] = [];
    const triangles: number[] = [];
    for (let s = 0; s <= SLICES; s++) {
      for (let i = 0; i < row; i++) {
        at.push((s / SLICES) * 2 - 1, i / (row - 1));
        if (s === 0 || i === 0) continue;
        const corner = s * row + i;
        triangles.push(corner - row - 1, corner - 1, corner, corner - row - 1, corner, corner - row);
      }
    }
    geometry.setAttribute('position', this.points);
    geometry.setAttribute('at', new THREE.Float32BufferAttribute(at, 2));
    geometry.setIndex(triangles);
    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      vertexShader: `
        attribute vec2 at;
        varying vec2 vAt;
        varying vec3 vPlace;
        void main() {
          vAt = at;
          vPlace = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * viewMatrix * vec4(vPlace, 1.0);
        }`,
      // vAt.x: dalganın bir ucundan öbürüne (-1, 1), vAt.y: sırtından önüne (0, 1).
      fragmentShader: `
        uniform float time, calm, thick;
        varying vec2 vAt;
        varying vec3 vPlace;
        float speck(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 cell = floor(p), at = smoothstep(0.0, 1.0, fract(p));
          return mix(mix(speck(cell), speck(cell + vec2(1.0, 0.0)), at.x), mix(speck(cell + vec2(0.0, 1.0)), speck(cell + 1.0), at.x), at.y);
        }
        void main() {
          float across = vAt.x, along = vAt.y;
          vec2 flow = vec2(across * 7.0, along * 5.0 + time * 1.6);
          float swirl = noise(flow + 1.3 * noise(flow * 0.7 + time * 0.3));
          // Sırttan tepeye çekilen ince su çizgileri.
          float lines = noise(vec2(across * 30.0 + 2.0 * swirl, along * 3.5 + time * 1.1));
          float fine = noise(vec2(across * 24.0, along * 17.0 + time * 3.0));
          float crest = smoothstep(0.30, 0.52, along) * smoothstep(0.92, 0.66, along);
          float end = abs(across);
          vec3 color = mix(vec3(0.010, 0.085, 0.20), vec3(0.03, 0.30, 0.48), 0.25 * lines + 0.75 * smoothstep(0.1, 0.55, along));
          color = mix(color, vec3(0.20, 0.62, 0.74), crest * (0.25 + 0.45 * lines));
          // Köpük: tepede ve kenarlarda yoğun, durulunca dantel gibi dağınık.
          float lace = smoothstep(0.10, 0.0, abs(swirl - 0.5)) * smoothstep(0.35, 0.65, fine);
          float foam = smoothstep(0.62, 0.95, crest * 0.75 + 0.35 * fine + 0.25 * swirl - 0.35 * calm);
          foam = max(foam, 0.7 * lace * mix(0.45, 1.0, calm));
          foam = max(foam, 0.75 * smoothstep(0.62, 0.95, end + 0.3 * swirl) * smoothstep(0.3, 0.6, fine));
          color = mix(color, vec3(0.80, 0.92, 0.97), clamp(foam, 0.0, 1.0));
          float solid = mix(mix(0.80, 0.52, calm), 0.95, foam);
          // Uçları ve arkası yere keskin bir çizgi çizmeden biter.
          solid *= smoothstep(1.0, 0.80, end + 0.16 * swirl) * smoothstep(0.0, 0.16, along - 0.07 * swirl) * mix(1.0, smoothstep(1.0, 0.86, along + 0.08 * swirl), calm);
          gl_FragColor = vec4(color, solid * thick);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1.5;
  }

  /** `forward` kıvrıldığı yön, `height` tepesi (metre), `calm` ne kadar durulup yayıldığı (0-1). */
  draw(x: number, forward: 1 | -1, height: number, calm: number, seconds: number): void {
    const { mesh, points, uniforms } = this;
    mesh.visible = height > 0.012;
    if (!mesh.visible) return;
    const time = (uniforms.time.value += seconds);
    uniforms.calm.value = calm;
    uniforms.thick.value = Math.min(1, height / 0.14);
    const row = PROFILE.length;
    for (let s = 0; s <= SLICES; s++) {
      const across = (s / SLICES) * 2 - 1;
      const swell = 1 - Math.abs(across) ** 2.6;
      const heave = 1 + 0.1 * Math.sin(across * 5 + time * 7) + 0.06 * Math.sin(across * 11 - time * 5);
      for (let i = 0; i < row; i++) {
        const [along, up] = PROFILE[i];
        const lap = 0.05 * Math.sin(across * 6 + i * 0.5 - time * 6);
        points.setXYZ(s * row + i, along + lap * (0.3 + up) - 0.4 * across * across, up * swell * heave * height, across);
      }
    }
    points.needsUpdate = true;
    mesh.position.x = x;
    mesh.scale.set(forward * (1.05 + 0.75 * calm), 1, 1.05);
  }
}
