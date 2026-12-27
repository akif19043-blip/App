import * as THREE from 'three';

/**
 * Deniz: dibi ve derinliği dokuda hazırdır (`arena/sahil.py`), kımıltısı burada çizilir. Dalga yoktur, dalganın eğimi vardır:
 * yüzey düz kalır, ışığı ve yansımayı eğim böler. Böylece üçgen ve ışık hesabı eklenmez.
 */

/** Dökülen su: ortasının x ve z'si, yarıçapı, başladığı ve bittiği açı (derece; 0 kameraya doğru), üstü, altı, gücü. */
export type Fall = [number, number, number, number, number, number, number, number];

const SIZE = 256;

/** Her yanından eklenebilen gürültü: `cells` hücrede bir yinelenir. */
function wrapped(cells: number, seed: number): (x: number, y: number) => number {
  const values = new Float32Array(cells * cells);
  let state = seed;
  for (let i = 0; i < values.length; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    values[i] = state / 2 ** 32;
  }
  const ease = (t: number) => t * t * (3 - 2 * t);
  return (x, y) => {
    const [px, py] = [x * cells, y * cells];
    const [i, j] = [Math.floor(px), Math.floor(py)];
    const [u, v] = [ease(px - i), ease(py - j)];
    const at = (a: number, b: number) => values[((b % cells) * cells) + (a % cells)];
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
  };
}

let kept: THREE.DataTexture | null = null;

/** Su yüzeyinin dokusu: kırmızı ve yeşil eğim, mavi köpüğün danteli, saydamlık geniş lekeler. Bir kez hesaplanır, yer değişse de saklanır. */
export function ripples(): THREE.DataTexture {
  if (kept) return kept;
  const waves = [5, 11, 23, 47].map((cells, i) => wrapped(cells, 71 + i));
  const lace = [9, 19, 41].map((cells, i) => wrapped(cells, 131 + i));
  const broad = [3, 7].map((cells, i) => wrapped(cells, 211 + i));
  const heights = new Float32Array(SIZE * SIZE);
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let i = 0; i < heights.length; i++) {
    const [x, y] = [(i % SIZE) / SIZE, Math.floor(i / SIZE) / SIZE];
    heights[i] = waves.reduce((sum, wave, k) => sum + wave(x, y) * 0.5 ** k, 0);
    // Dantel: gürültünün ortasından geçen ince çizgiler, köpüğün gözenekleri olur.
    data[i * 4 + 2] = 255 * lace.reduce((sum, wave, k) => sum + (1 - Math.abs(2 * wave(x, y) - 1)) * [0.5, 0.32, 0.18][k], 0);
    data[i * 4 + 3] = 255 * (broad[0](x, y) * 0.65 + broad[1](x, y) * 0.35);
  }
  const at = (x: number, y: number) => heights[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)];
  for (let i = 0; i < heights.length; i++) {
    const [x, y] = [i % SIZE, Math.floor(i / SIZE)];
    data[i * 4] = 128 + THREE.MathUtils.clamp((at(x + 1, y) - at(x - 1, y)) * 700, -127, 127);
    data[i * 4 + 1] = 128 + THREE.MathUtils.clamp((at(x, y + 1) - at(x, y - 1)) * 700, -127, 127);
  }
  const map = new THREE.DataTexture(data, SIZE, SIZE);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return (kept = map);
}

/** Çanağın ağzından dökülen sular: çanağa sarılı, aşağı indikçe açılan perdeler. `_live`: gücü. */
export function falls(list: Fall[]): THREE.BufferGeometry {
  const points: number[] = [];
  const uvs: number[] = [];
  const live: number[] = [];
  const triangles: number[] = [];
  const [across, down] = [10, 5];
  for (const [x, z, radius, from, to, top, bottom, power] of list) {
    const first = points.length / 3;
    for (let row = 0; row <= down; row++) {
      const t = row / down;
      for (let i = 0; i <= across; i++) {
        const angle = THREE.MathUtils.degToRad(from + ((to - from) * i) / across);
        const reach = radius + 0.22 * Math.sqrt(t);
        points.push(x + reach * Math.sin(angle), top + (bottom - top) * t ** 1.5, z + reach * Math.cos(angle));
        uvs.push(i / across, 1 - t);
        live.push(power);
        if (row === 0 || i === 0) continue;
        const corner = first + row * (across + 1) + i;
        const above = corner - across - 1;
        triangles.push(above - 1, corner - 1, corner, above - 1, corner, above);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('_live', new THREE.Float32BufferAttribute(live, 1));
  return geometry.setIndex(triangles);
}

/**
 * `skyAt`: gök resmine bir yönden bakış. `frame`: resmin yana (radyan), yukarı ve aşağı (derece) uzandığı yer.
 * `flowing`: gürültü dokusunun kayan yeri. Doku yandan bakışta keskinleştirilmez (anisotropy): telefonda en pahalı iş o olur.
 */
export const SEA_HEAD = `
uniform sampler2D skyMap, ripples;
uniform vec3 lowSun, frame;
vec3 skyAt(vec3 way) {
  float tilt = degrees(asin(clamp(way.y, -1.0, 1.0)));
  return textureLod(skyMap, vec2(clamp(0.5 + 0.5 * atan(way.x, -way.z) / frame.x, 0.0, 1.0), (max(tilt, -frame.z) + frame.z) / (frame.y + frame.z)), 0.0).rgb;
}
vec2 flowing(vec2 p, vec2 scale, vec2 flow) { return p * scale + time * flow; }`;

/** Zemin ve deniz tek parçadır: dokunun saydamlığı suyun derinliğidir, deniz inip çıktıkça kıyı ıslanır. */
export const SEA_LOOK = `
  vec4 whole = texture2D(map, vMapUv);
  vec3 seen = whole.rgb;
  diffuseColor.a = 1.0;
  vec2 p = vPlace.xz;
  // Döşemedeki birikintiler durgundur.
  float open = smoothstep(-3.2, -4.4, p.y);
  float bend = texture2D(ripples, flowing(p, vec2(0.021), vec2(0.002))).a;
  float surge = open * (0.050 * sin(time * 0.75 + p.x * 0.21 + bend * 5.0) + 0.016 * sin(time * 1.9 - p.x * 0.7 + p.y * 0.8));
  float depth = (1.0 - whole.a) * 0.525 - 0.12 + surge;
  float water = smoothstep(-0.006, 0.014, depth);
  seen *= 1.0 - 0.42 * open * smoothstep(-0.055, -0.004, depth);
  float carved = smoothstep(0.25, 0.5, seen.b - seen.r) * smoothstep(0.3, 0.6, seen.g) * (1.0 - open);
  seen *= 1.0 + carved * 0.5 * sin(time * 1.15 + p.x * 0.35);
  // Yerleri koşulun dışında bulunur; içeride bulunsa birikintilerin kıyısında bulanıklık yanlış seçilir.
  vec2 wideAt = flowing(p, vec2(0.13, 0.21), vec2(0.010, 0.026)), fineAt = flowing(p, vec2(0.37, 0.52), vec2(-0.021, 0.040)), tinyAt = flowing(p, vec2(1.1, 1.7), vec2(0.050, 0.075));
  // Kuru taşta su hesabı hiç yapılmaz.
  if (water > 0.0) {
    vec3 view = normalize(cameraPosition - vPlace);
    float away = smoothstep(-26.0, -46.0, p.y);
    vec4 wide = texture2D(ripples, wideAt);
    vec4 fine = texture2D(ripples, fineAt);
    vec4 tiny = texture2D(ripples, tinyAt);
    vec2 slope = 0.8 * wide.rg + fine.rg + 0.7 * tiny.rg - 1.25;
    // Kıyıya doğru yürüyen iki dalga boyu.
    slope.y += open * (0.42 * cos(1.75 * -p.y + 0.22 * p.x + time * 1.45 + bend * 7.0) + 0.26 * cos(0.95 * -p.y - 0.18 * p.x + time * 1.05 + bend * 4.0));
    vec3 normal = normalize(vec3(-slope.x, 1.0 / mix(0.07, 0.20, open), -slope.y));
    float graze = 1.0 - max(dot(view, normal), 0.0);
    float fresnel = 0.04 + 0.96 * graze * graze * graze * graze * graze;
    vec3 ray = reflect(-view, normal);
    ray.y = abs(ray.y) + 0.01;
    // Dalganın bize bakan yüzü suyun içini, sırtı göğü gösterir.
    vec3 body = mix(seen, vec3(0.045, 0.200, 0.235), open * smoothstep(0.05, 0.75, depth + 0.35 * smoothstep(-10.0, -20.0, p.y)));
    vec3 skin = mix(body, skyAt(ray) * vec3(0.90, 0.94, 1.0), clamp(fresnel * 1.1, 0.0, 0.80 + 0.12 * (1.0 - open)));
    skin += open * 2.4 * pow(max(dot(normalize(ray), lowSun), 0.0), 220.0) * vec3(1.0, 0.60, 0.28);
    // Köpük: su çizgisinde ince bir hat, ardında dantel; açıkta kıyıya yürüyüp sönen kırıklar.
    float lace = 0.5 * (wide.b + fine.b);
    float front = fract(-p.y * 0.19 + time * 0.095 + bend * 1.6 + 0.03 * p.x);
    float rolling = smoothstep(0.0, 0.05, front) * smoothstep(0.45, 0.05, front) * smoothstep(-15.0, -6.5, p.y);
    float foam = open * water * clamp(
      smoothstep(0.022, 0.004, depth) * 0.8
      + smoothstep(0.075, 0.0, depth) * smoothstep(0.55, 0.72, lace)
      + rolling * smoothstep(0.60, 0.78, lace + 0.12 * rolling) * 0.85, 0.0, 1.0);
    seen = mix(seen, mix(skin, vec3(0.86, 0.66, 0.60), foam * 0.85), water);
    // Uzakta deniz, gök resmindeki denize karışır.
    if (away > 0.0) seen = mix(seen, skyAt(-view), away);
    // Altta ters çizilen yapılar dalganın sırtlarında görünür, yamaçlarında kırılır.
    float share = mix(0.30 + 0.55 * fresnel, (0.22 + 0.75 * fresnel) * smoothstep(-0.55, 0.45, slope.y), open);
    diffuseColor.a = 1.0 - water * (1.0 - foam) * share * (1.0 - away);
  }`;

/** Dökülen su: aşağı akan ince teller. */
export const FALL_LOOK = `
  float strand = texture2D(ripples, vec2(vUv.x * 1.7 + vPlace.x * 0.05, vUv.y * 0.10 + time * 0.16)).b;
  float thread = texture2D(ripples, vec2(vUv.x * 4.1 + 0.3, vUv.y * 0.22 + time * 0.30)).b;
  float body = smoothstep(0.42, 0.85, strand * 0.6 + thread * 0.5);
  float rim = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
  vec3 seen = mix(vec3(0.13, 0.36, 0.42), vec3(0.94, 0.86, 0.84), body);
  diffuseColor.a = vLive * rim * (0.22 + 0.72 * body) * mix(1.0, 0.8, vUv.y);`;
