import * as THREE from 'three';
import type { CharacterId } from '../game/config';
import { Surface } from './surface';

/** Kıyafetin ana rengi ve ikinci rengi. */
export interface Outfit {
  name: string;
  main: string;
  accent: string;
}

/** Her dövüşçünün renkleri. İlki modelin kendi rengidir; `blender/<dövüşçü>.py` ile aynı olmalı (test denetler). */
export const OUTFITS: Record<CharacterId, readonly Outfit[]> = {
  kor: [
    { name: 'Turuncu', main: '#c04a1a', accent: '#cf963a' },
    { name: 'Koyu kırmızı', main: '#7d1420', accent: '#8f949c' },
    { name: 'Kül grisi', main: '#4a4c52', accent: '#c23a1c' },
  ],
  poyraz: [
    { name: 'Turkuaz', main: '#1b7f7b', accent: '#a9c24c' },
    { name: 'Gece moru', main: '#4a3a86', accent: '#c4b8dc' },
    { name: 'Kum rengi', main: '#a08a62', accent: '#2f8f84' },
  ],
  derya: [
    { name: 'Mavi', main: '#1f4a94', accent: '#63becb' },
    { name: 'Mercan', main: '#96363f', accent: '#d8ac86' },
    { name: 'Yosun yeşili', main: '#1f6b50', accent: '#b4cc78' },
  ],
  toprak: [
    { name: 'Toprak', main: '#8a5a33', accent: '#5f6b45' },
    { name: 'Kot mavisi', main: '#3a526e', accent: '#8a4030' },
    { name: 'Kömür', main: '#4c4a48', accent: '#a87c2c' },
  ],
  simsek: [
    { name: 'Sarı', main: '#d9a21e', accent: '#202024' },
    { name: 'Kırmızı', main: '#b02a26', accent: '#1c2438' },
    { name: 'Mor', main: '#6a3aa0', accent: '#1c2a2a' },
  ],
  ayaz: [
    { name: 'Buz beyazı', main: '#bbd0de', accent: '#1e3854' },
    { name: 'Gece siyahı', main: '#2c313c', accent: '#5c1a2a' },
    { name: 'Çam yeşili', main: '#4c7a6c', accent: '#1f2a2c' },
  ],
};

const LUMINANCE = new THREE.Vector3(0.2126, 0.7152, 0.0722);
const brightness = ({ r, g, b }: THREE.Color) => LUMINANCE.dot(new THREE.Vector3(r, g, b));

/** Modelin kumaşındaki parlaklıkla çarpılınca yeni rengi veren renk; kırışık ve solma izleri aynı kalır. */
export function newDye(from: string, to: string): THREE.Color {
  const color = new THREE.Color(to);
  const grey = brightness(color);
  // Modeldeki kumaş gibi azıcık soluk olsun.
  return color.lerp(new THREE.Color(grey, grey, grey), 0.14).multiplyScalar(1 / brightness(new THREE.Color(from)));
}

/** Gövdeyi kaplayanın koyu ve açık rengi. `edge`: parçaların kenarı ne kadar yumuşak? */
export const CRUST = {
  stone: { dark: new THREE.Color(0x3d352c), light: new THREE.Color(0x9b8b76), edge: 0.12 },
  frost: { dark: new THREE.Color(0x86bfe2), light: new THREE.Color(0xe9f8ff), edge: 1 },
} as const;

/** Kumaşı oyunda boyar. Nerenin ne kadar değişeceği modelin dokusundadır (`blender/build.py`). */
export class Dye {
  readonly main = { value: new THREE.Color() };
  readonly accent = { value: new THREE.Color() };
  /** 0: modelin kendi rengi, 1: seçilen renk. */
  readonly on = { value: 0 };
  /** Kumaştaki is, 0 ile 1 arası. */
  readonly soot = { value: 0 };
  /** Üstünü kaplayan taşın veya kırağının payı, 0 ile 1 arası; koyu ve açık rengi. */
  readonly crust = { value: 0 };
  readonly crustDark = { value: new THREE.Color() };
  readonly crustLight = { value: new THREE.Color() };
  readonly crustEdge = { value: 0.12 };
  readonly surface = new Surface();

  constructor(private readonly id: CharacterId) {}

  set(outfit: number): void {
    const [own] = OUTFITS[this.id];
    const wanted = OUTFITS[this.id][outfit] ?? own;
    this.on.value = wanted === own ? 0 : 1;
    this.main.value.copy(newDye(own.main, wanted.main));
    this.accent.value.copy(newDye(own.accent, wanted.accent));
  }

  /** Pürüz dokusunun kırmızısı ana rengin, mavisi ikinci rengin payıdır. İkisi birden doluysa orası metaldir. `detailed`: köşeleri türünü biliyor mu? */
  apply(material: THREE.MeshStandardMaterial, detailed = false): void {
    // İki ayrı gölgelendirici çıkar; adı farklı olmazsa biri öbürünün yerine kullanılır.
    material.customProgramCacheKey = () => (detailed ? 'ayrıntılı' : 'düz');
    material.onBeforeCompile = (shader) => {
      if (detailed) this.surface.write(shader);
      Object.assign(shader.uniforms, { dyeMain: this.main, dyeAccent: this.accent, dyeOn: this.on, soot: this.soot, crust: this.crust, crustDark: this.crustDark, crustLight: this.crustLight, crustEdge: this.crustEdge });
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform vec3 dyeMain, dyeAccent;
          uniform vec3 crustDark, crustLight;
          uniform float dyeOn, soot, crust, crustEdge;
          float speck(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float smudge(vec2 p) {
            vec2 cell = floor(p), at = smoothstep(0.0, 1.0, fract(p));
            return mix(mix(speck(cell), speck(cell + vec2(1, 0)), at.x), mix(speck(cell + vec2(0, 1)), speck(cell + vec2(1, 1)), at.x), at.y);
          }`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          float both = texelRoughness.r + texelRoughness.b - 1.0;
          float metal = smoothstep(0.15, 0.85, both);
          // Az metalli yer de boya almaz; yoksa çelik zırh kıyafetin rengine kayar.
          vec2 share = texelRoughness.rb * (1.0 - smoothstep(0.10, 0.45, both)) * dyeOn;
          float cloth = dot(diffuseColor.rgb, vec3(${LUMINANCE.toArray().join(', ')}));
          diffuseColor.rgb = diffuseColor.rgb * max(0.0, 1.0 - share.x - share.y) + cloth * (dyeMain * share.x + dyeAccent * share.y);
          if (soot > 0.0) {
            // İs lekeleri kumaşta koyu ve büyük, tende seyrek ve açıktır.
            float cover = min(1.0, texelRoughness.r + texelRoughness.b);
            float grime = 0.65 * smudge(vMapUv * 23.0) + 0.35 * smudge(vMapUv * 71.0);
            float dark = soot * mix(0.5 * smoothstep(0.55, 0.8, grime), 0.52 + 0.44 * smoothstep(0.28, 0.58, grime), cover);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.028, 0.025, 0.023), dark);
          }
          if (crust > 0.0) {
            // Parça parça yayılır; parçaların arasında çatlaklar kalır.
            float lump = 0.6 * smudge(vMapUv * 26.0) + 0.4 * smudge(vMapUv * 67.0);
            float crack = smoothstep(0.0, 0.10, abs(smudge(vMapUv * 19.0 + 5.0) - 0.5));
            vec3 shell = mix(crustDark, crustLight, lump) * (0.3 + 0.7 * crack);
            diffuseColor.rgb = mix(diffuseColor.rgb, shell, 0.94 * smoothstep(lump - crustEdge, lump + crustEdge, crust * (1.0 + 2.0 * crustEdge) - crustEdge));
            metal *= 1.0 - crust;
          }`)
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal * (1.0 - 0.6 * soot);');
    };
  }
}
