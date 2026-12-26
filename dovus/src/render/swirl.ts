import * as THREE from 'three';

export interface Swirl {
  mesh: THREE.Mesh;
  /** Dönüşün zamanı ve suyun gücü, 0 ile 1 arası. */
  uniforms: Record<'time' | 'power', { value: number }>;
}

/** Dönen su: yarıçapı 1 olan düz bir daire. Yere yatırılınca girdap, dikilince ayna olur. */
export function createSwirl(): Swirl {
  const uniforms = { time: { value: 0 }, power: { value: 0 } };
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
      varying vec2 at;
      void main() {
        at = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float time, power;
      varying vec2 at;
      float speck(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(speck(i), speck(i + vec2(1, 0)), f.x), mix(speck(i + vec2(0, 1)), speck(i + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        float far = length(at);
        // Kollar ortaya doğru hızlanarak sarılır.
        float turn = time * 7.0 - 3.4 * log(far + 0.08);
        vec2 q = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * at / max(far, 0.001);
        float n = 0.6 * noise(q * 2.6 + far * 3.0 + 9.0) + 0.4 * noise(q * 6.0 + far * 9.0 + 31.0);
        float foam = smoothstep(0.52, 0.74, n);
        float rim = smoothstep(1.0, 0.80, far + 0.10 * n);
        float eye = smoothstep(0.02, 0.22, far);
        float ring = smoothstep(0.16, 0.0, abs(far - 0.84 + 0.08 * n));
        float strength = power * rim * eye;
        vec3 color = mix(vec3(0.02, 0.20, 0.62), vec3(0.34, 0.74, 1.0), clamp(0.85 * foam + 0.6 * ring, 0.0, 1.0));
        float solid = 0.42 + 0.42 * foam + 0.3 * ring;
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * strength * solid, strength * solid * 0.75);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(1, 40), material);
  mesh.renderOrder = 2;
  mesh.frustumCulled = false;
  mesh.visible = false;
  return { mesh, uniforms };
}
