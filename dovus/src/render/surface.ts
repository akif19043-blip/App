import * as THREE from 'three';

/** Yakından görünen ince dokunun tende ve deride kaç kez tekrarlandığı; kenarı (piksel). */
const REPEAT = { skin: 46, hide: 30 };
const SIZE = 256;
/** Kor ve buz bu kadar parlar; güç dolunca parlaklığı artar. */
const EMBER = { low: 1.0, high: 2.1, speed: 0.06 };

/** Kenardan vuran ışığın rengi. Yeri değişince değişir; bütün dövüşçüler paylaşır. */
export const EDGE = { value: new THREE.Color(0.5, 0.5, 0.5) };
/** Işıyan yerlerin soluk alıp vermesi için geçen süre (saniye); bütün dövüşçüler paylaşır. */
export const CLOCK = { value: 0 };

/**
 * Dövüşçünün malzemesi: tende gözenek ve içine işleyen ışık, gözde parıltı, kor çatlağında kendi ışığı.
 * Nerenin ne olduğunu modelin köşeleri söyler (`_kind`, `blender/build.py`: ten, ışıyabilir, göz, dokuma).
 */
export class Surface {
  readonly ember = { value: EMBER.low };
  private wanted = EMBER.low;

  /** Gücü hazır olanın koru daha parlak yanar. */
  set charged(on: boolean) {
    this.wanted = on ? EMBER.high : EMBER.low;
  }

  step(): void {
    this.ember.value += (this.wanted - this.ember.value) * EMBER.speed;
  }

  /** `material.onBeforeCompile` içinde çağrılır. */
  write(shader: { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string }): void {
    Object.assign(shader.uniforms, { grain: { value: grain() }, ember: this.ember, edgeColor: EDGE, clock: CLOCK });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 _kind;\nvarying vec4 vKind;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvKind = _kind;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 vKind;
        uniform sampler2D grain;
        uniform vec3 edgeColor;
        uniform float ember, clock;
        float fleshy;`)
      // Işık tenin içinden geçer: gölgeye dönen yer kızarır, birden kararmaz.
      .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace(
        'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );',
        `float turned = dot( geometryNormal, directLight.direction );
         vec3 through = saturate( ( turned + vec3( 0.26, 0.09, 0.05 ) ) / vec3( 1.26, 1.09, 1.05 ) );
         // Yalnızca renge işler; parlamaya karışırsa ışığa arkası dönük yer bembeyaz patlar.
         reflectedLight.directDiffuse += mix( irradiance, through * directLight.color, fleshy ) * diffuseBRDF * ( 1.0 - F );`,
      ))
      .replace('#include <map_fragment>', `#include <map_fragment>
        fleshy = vKind.x;
        vec4 fine = texture2D( grain, vMapUv * mix( ${REPEAT.hide.toFixed(1)}, ${REPEAT.skin.toFixed(1)}, fleshy ) );
        // Çok doygun ateş ve buz rengi kendi ışığıyla parlar.
        float hot = vKind.y * smoothstep( 0.55, 0.80, abs( diffuseColor.r - diffuseColor.b ) );`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize( normal + tbn * vec3( ( fine.xy - 0.5 ) * 0.30 * fleshy + ( fine.zw - 0.5 ) * 0.26 * ( 1.0 - fleshy - vKind.z - vKind.w ) * ( 1.0 - metal ), 0.0 ) );`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float breath = 0.82 + 0.18 * sin( clock * 2.1 + vMapUv.x * 31.0 + vMapUv.y * 23.0 );
        totalEmissiveRadiance += diffuseColor.rgb * hot * ember * breath * ( 1.0 - crust );
        // Gözün ıslak parıltısı hep aynı yandadır; bakış canlı görünür.
        totalEmissiveRadiance += vKind.z * 0.8 * smoothstep( 0.9880, 0.9950, dot( normal, normalize( vec3( -0.26, 0.34, 0.90 ) ) ) );`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        float facing = dot( normal, geometryViewDir );
        // Arkasını dönmüş kıvrımda kenar ışığı olmaz.
        float rim = pow( 1.0 - saturate( facing ), 3.2 ) * smoothstep( -0.25, 0.1, facing ) * smoothstep( -0.35, 0.75, normal.y + 0.35 * abs( normal.x ) );
        reflectedLight.directSpecular += edgeColor * rim * ( 0.2 + 0.8 * ( 1.0 - material.roughness ) );`);
  }
}

let made: THREE.DataTexture | null = null;

/** Bir kez çizilen, uç uca eklenen ince doku. Kırmızı ve yeşil: gözenek; mavi ve saydamlık: deri ve demir pürüzü. Hepsi yüzey eğimidir. */
function grain(): THREE.DataTexture {
  if (made) return made;
  const skin = cells(34, 0.9);
  const hide = cells(22, 0.7);
  const data = new Uint8Array(SIZE * SIZE * 4);
  const at = (map: Float32Array, x: number, y: number) => map[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)];
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const slopes = [skin, hide].flatMap((map) => [at(map, x - 1, y) - at(map, x + 1, y), at(map, x, y - 1) - at(map, x, y + 1)]);
      slopes.forEach((slope, k) => (data[(y * SIZE + x) * 4 + k] = 127.5 + 127.5 * THREE.MathUtils.clamp(slope * 2.4, -1, 1)));
    }
  }
  made = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  made.wrapS = made.wrapT = THREE.RepeatWrapping;
  made.magFilter = THREE.LinearFilter;
  made.minFilter = THREE.LinearMipmapLinearFilter;
  made.generateMipmaps = true;
  made.anisotropy = 4;
  made.needsUpdate = true;
  return made;
}

/** Düzensiz hücreler: ortası tümsek, araları çukur. Kenarları karşı kenarla birleşir. */
function cells(count: number, jitter: number): Float32Array {
  const random = (n: number) => {
    const s = Math.sin(n * 127.1 + count * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const out = new Float32Array(SIZE * SIZE);
  const wide = SIZE / count;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const [cx, cy] = [Math.floor(x / wide), Math.floor(y / wide)];
      let near = 9;
      let second = 9;
      for (let j = -1; j <= 1; j++) {
        for (let i = -1; i <= 1; i++) {
          const n = ((cy + j + count) % count) * count + ((cx + i + count) % count);
          const far = Math.hypot(cx + i + 0.5 + (random(n) - 0.5) * jitter - x / wide, cy + j + 0.5 + (random(n + 9973) - 0.5) * jitter - y / wide);
          if (far < near) [near, second] = [far, near];
          else if (far < second) second = far;
        }
      }
      out[y * SIZE + x] = Math.min(1, (second - near) * 1.7) ** 0.6;
    }
  }
  return out;
}
