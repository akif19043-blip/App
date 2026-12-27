import * as THREE from 'three';

/**
 * Çölün gecesi: ufukta çakan şimşek, bakır direklerdeki kıvılcım, titreyen yıldızlar ve yerde süzülen kum.
 * Yerleri `arena/gece.py` içinden, yerin `json` dosyasıyla gelir. Hepsini ekran kartı oynatır; ışık eklenmez.
 */

/** Fırtınanın çaktığı yer: yönü (yana, yukarı; derece) ve ışığının yayıldığı açı. */
export type Storm = [number, number, number];
/** Kıvılcım: iki ucu (x, yukarı, z), kalınlığı ve ne sıklıkta göründüğü (0-1). */
export type Spark = [number, number, number, number, number, number, number, number];
/** Parlak yıldız: yana, yukarı (derece) ve boyu (derece). */
export type Star = [number, number, number];

/** Gök bu kadar saniyede bir çakabilir; sıra her seferinde fırtınalardan birine ya da sessizliğe düşer. Göz yormasın diye ikisi birden çakmaz. */
const TURN = 2.9;
/** Sıranın hangi fırtınaya düştüğü: bu paylardan sonrası sessizliktir. */
const SHARES = [0.26, 0.50, 0.62];
/** İkinci, sönük parlama ilkinden bu kadar sonra gelir. */
const AGAIN = 0.55;

const random = (a: number, b: number) => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Fırtınaların o anki parlaklığı (0 sönük, 1 en parlak). */
export function flashes(time: number): [number, number, number] {
  const turn = Math.floor(time / TURN);
  const luck = random(turn, 1);
  const since = time - turn * TURN - random(turn, 7) * (TURN - 1.7);
  const beat = (after: number, fade: number) => (after < 0 ? 0 : Math.min(1, after / 0.05) * Math.exp(-Math.max(0, after - 0.05) * fade));
  const power = Math.max(beat(since, 5), 0.55 * beat(since - AGAIN, 3.6)) * THREE.MathUtils.smoothstep(TURN - (time - turn * TURN), 0, 0.3);
  return SHARES.map((share, i) => (luck < share && luck >= (SHARES[i - 1] ?? 0) ? power : 0)) as [number, number, number];
}

const RIBS = 12;

/**
 * Kıvılcımlar ve ufuktaki şimşekler tek çizimdir. `_jag`: şeridin boyunca yeri, yana sapması, tohumu ve kalınlığı.
 * `_live`: kıvılcımda ne sıklıkta göründüğü; şimşekte eksi sıra numarası.
 */
export function sparks(list: Spark[], storms: Storm[], away: number): THREE.BufferGeometry {
  const points: number[] = [];
  const uvs: number[] = [];
  const jags: number[] = [];
  const live: number[] = [];
  const triangles: number[] = [];
  const ribbon = (path: [number, number, number][], swing: number, seed: number, wide: (t: number) => number, power: number) => {
    const first = live.length;
    path.forEach(([x, y, z], k) => {
      const t = k / (path.length - 1);
      const [a, b] = [path[Math.max(0, k - 1)], path[Math.min(path.length - 1, k + 1)]];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const [nx, ny] = [-(b[1] - a[1]) / long, (b[0] - a[0]) / long];
      for (const side of [-1, 1]) {
        points.push(x + nx * wide(t) * side, y + ny * wide(t) * side, z);
        uvs.push((side + 1) / 2, t);
        jags.push(nx, ny, seed + k * 1.37, swing * Math.sin(Math.PI * t) ** 0.6);
        live.push(power);
      }
      const corner = first + k * 2;
      if (k > 0) triangles.push(corner - 2, corner - 1, corner + 1, corner - 2, corner + 1, corner);
    });
  };

  list.forEach(([x0, y0, z0, x1, y1, z1, wide, often], i) => {
    const long = Math.hypot(x1 - x0, y1 - y0);
    const path = Array.from({ length: RIBS }, (_, k): [number, number, number] => {
      const t = k / (RIBS - 1);
      return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t];
    });
    ribbon(path, Math.min(0.30, long * 0.14), i * 31.7, () => wide, often);
  });

  // Uzak şimşekler: buluttan ufka inen kırık çizgi ve ondan ayrılan kollar.
  storms.forEach(([turn, up, spread], i) => {
    const place = (side: number, rise: number): [number, number, number] => {
      const angle = THREE.MathUtils.degToRad(turn + side);
      return [away * Math.sin(angle), 1.6 + away * Math.tan(THREE.MathUtils.degToRad(rise)), 5 - away * Math.cos(angle)];
    };
    const trunk: [number, number][] = [];
    let side = (random(i, 3) - 0.5) * spread * 0.4;
    for (let k = 0; k <= 14; k++) {
      trunk.push([side, up * 0.75 + (0.7 - up * 0.75) * (k / 14)]);
      side += (random(k, i + 11) - 0.5) * 0.95;
    }
    ribbon(trunk.map(([s, r]) => place(s, r)), 0, i, (t) => 0.13 - 0.07 * t, -1 - i);
    for (const from of [4, 8]) {
      const way = random(from, i + 5) > 0.5 ? 1 : -1;
      const [s, r] = trunk[from];
      ribbon(Array.from({ length: 6 }, (_, k) => place(s + way * k * (0.30 + 0.25 * random(k, from + i)), r - k * 0.42 * (0.6 + 0.8 * random(k + 9, from + i)))), 0, i, (t) => 0.07 * (1 - 0.8 * t), -1 - i);
    }
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('_jag', new THREE.Float32BufferAttribute(jags, 4));
  geometry.setAttribute('_live', new THREE.Float32BufferAttribute(live, 1));
  return geometry.setIndex(triangles);
}

/** Her yıldız kameraya bakan küçük bir karedir; yeri gökle birlikte kayar. `_live`: titreme sırası. */
export function stars(list: Star[], away: number): THREE.BufferGeometry {
  const points: number[] = [];
  const uvs: number[] = [];
  const live: number[] = [];
  const triangles: number[] = [];
  list.forEach(([turn, up, size], i) => {
    const [a, b] = [turn, up].map(THREE.MathUtils.degToRad);
    const half = away * THREE.MathUtils.degToRad(size) * 1.6;
    const [x, y, z] = [away * Math.sin(a), away * Math.tan(b), -away * Math.cos(a)];
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      points.push(x + (u * 2 - 1) * half * Math.cos(a), y + (v * 2 - 1) * half, z + (u * 2 - 1) * half * Math.sin(a));
      uvs.push(u, v);
      live.push(i);
    }
    triangles.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('_live', new THREE.Float32BufferAttribute(live, 1));
  return geometry.setIndex(triangles);
}

/** Çakan bulutun ışığı göğe, zemine ve taşlara mor beyaz vurur. */
const FLASH = 'vec3(0.72, 0.80, 1.25)';
const LIGHTNING = `seen *= 1.0 + 0.30 * min(1.0, flash.x + flash.y + 0.5 * flash.z) * ${FLASH};`;

/** `storms`: çakan yerlerin resimdeki yeri ve yayıldığı açı. Işık kabarıkların açık yerinde daha çok görünür. */
export const STORM_HEAD = '\nuniform vec3 flash, storms[3];\nuniform vec2 span;';
export const STORM_LOOK = `
  vec3 seen = texture2D(map, vMapUv).rgb;
  float burst = 0.0;
  for (int i = 0; i < 3; i++) {
    vec2 off = (vMapUv - storms[i].xy) * span / storms[i].z;
    burst += flash[i] * exp(-dot(off, off) * 1.6);
  }
  seen += (seen * 3.2 + 0.035) * burst * ${FLASH};`;

/** Kumun rengi dokudadır; bakır kakmaların arasındaki takımyıldızlar nabız gibi atar. */
export const DESERT_LOOK = `
  vec4 whole = texture2D(map, vMapUv);
  vec3 seen = whole.rgb * (1.0 + (1.0 - whole.a) * 0.9 * (0.5 * sin(time * 1.6 + vPlace.x * 1.7 + vPlace.z * 2.3)));
  ${LIGHTNING}`;

/** Taşların mor beyaz oymaları ve gök taşının çatlakları: yavaş nabız, üstünde ince bir elektrik titremesi. */
export const CHARGED_LOOK = `
  vec3 seen = texture2D(map, vMapUv).rgb;
  float hot = vLive * smoothstep(0.02, 0.22, seen.b - seen.r);
  seen *= 1.0 + hot * (0.30 * sin(time * 1.4 + vPlace.y * 1.6 + vPlace.x * 0.8) + 0.10 * sin(time * 13.0 + vPlace.y * 9.0));
  ${LIGHTNING}`;

export const SPARK_HEAD = 'attribute vec4 _jag;\nuniform vec3 flash;\nvarying float vPower;';
/** Kıvılcım saniyede on altı kez biçim değiştirir ve kendi sırası gelince görünür. Şimşek yerinde durur, çakınca parlar. */
export const SPARK_MOVE = `
  float beat = floor(time * 16.0);
  float seed = floor(_jag.z / 31.7 + 0.01);
  vec2 jag = fract(sin(vec2(_jag.z * 12.9898 + beat * 4.137, _jag.z * 78.233 + beat * 2.713)) * 43758.5453) - 0.5;
  transformed.xy += _jag.xy * jag.x * 2.0 * _jag.w;
  transformed.z += jag.y * _jag.w;
  if (_live < 0.0) transformed.x += cameraPosition.x * 0.92; // Uzak şimşek gökle birlikte kayar.
  float turn = fract(sin(floor(time * 1.9 + seed * 0.37) * 91.7 + seed * 47.3) * 43758.5453);
  vPower = _live < 0.0 ? (_live > -1.5 ? flash.x : _live > -2.5 ? flash.y : flash.z) : step(1.0 - _live, turn) * (0.65 + 0.35 * jag.y * 2.0);`;
export const SPARK_LOOK = `
  float across = abs(vUv.x * 2.0 - 1.0);
  vec3 seen = (vec3(0.30, 0.34, 1.0) * pow(1.0 - across, 1.5) * 0.8 + vec3(0.92, 0.95, 1.0) * smoothstep(0.42, 0.10, across)) * vPower;`;

export const STAR_LOOK = `
  vec2 at = vUv * 2.0 - 1.0;
  float core = exp(-dot(at, at) * 9.0) + 0.30 * exp(-abs(at.x) * 16.0 - abs(at.y) * 3.0) + 0.30 * exp(-abs(at.y) * 16.0 - abs(at.x) * 3.0);
  float beat = 0.72 + 0.28 * sin(time * (1.3 + fract(vLive * 0.618) * 2.6) + vLive * 2.4);
  vec3 seen = mix(vec3(1.0, 0.86, 0.68), vec3(0.76, 0.86, 1.0), fract(vLive * 0.381)) * core * beat * smoothstep(1.0, 0.7, max(abs(at.x), abs(at.y)));`;

/** Yere yakın süzülen kum: yana uzamış, hızlı geçen ince perdeler. `vLive`: tam sayısı hız, kesri güç (`mists`). */
export const SAND_HEAD = '\nuniform sampler2D ripples;\nuniform vec3 flash;';
export const SAND_LOOK = `
  float speed = floor(vLive) * 0.001, power = fract(vLive);
  float wide = texture2D(ripples, vec2(vPlace.x * 0.030 - time * speed * 0.055, vPlace.y * 0.16 + vPlace.z * 0.13)).a;
  float fine = texture2D(ripples, vec2(vPlace.x * 0.085 - time * speed * 0.150, vPlace.y * 0.65 + vPlace.z * 0.31)).a;
  float body = smoothstep(0.42, 0.78, wide * 0.6 + fine * 0.55 - vUv.y * 0.22) * smoothstep(1.0, 0.35, vUv.y) * smoothstep(0.0, 0.10, vUv.y) * smoothstep(0.0, 0.15, vUv.x) * smoothstep(1.0, 0.85, vUv.x);
  diffuseColor.a = body * power;
  vec3 seen = vec3(0.50, 0.40, 0.42);
  ${LIGHTNING}`;
