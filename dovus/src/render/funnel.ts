import * as THREE from 'three';

const TALL = 2.15;

export interface Funnel {
  mesh: THREE.Mesh;
  /** Dönüşün zamanı (tur) ve hortumun gücü, 0 ile 1 arası. */
  uniforms: Record<'time' | 'power', { value: number }>;
}

/** Dönen rüzgâr şeritlerinden hortum. Poyraz'ın hem gücünde hem bitirişinde kullanılır. */
export function createFunnel(): Funnel {
  const uniforms = { time: { value: 0 }, power: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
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
  const mesh = new THREE.Mesh(shape, material);
  mesh.renderOrder = 2;
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}
