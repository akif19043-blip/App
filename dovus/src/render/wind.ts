import * as THREE from 'three';

/**
 * Rüzgâr: bayraklar, ipe dizili flamalar ve aşağıda kayan bulutlar. Yerleri `arena/avlu.py` içinden, yerin `json` dosyasıyla gelir.
 * Kumaşı işlemci değil ekran kartı dalgalandırır; bütün bayraklar tek çizimdir, bulutlar da öyle.
 */

/** Direğe bağlı bayrak: üst köşesi (x, yukarı, z), uzunluk, yükseklik, ucunun yüksekliği, renk. */
export type Flag = [number, number, number, number, number, number, number, number, number];
/** İpe dizili flamalar: iki uç (x, yukarı, z), ipin sarkması, kaç tane. */
export type Line = [number, number, number, number, number, number, number, number];
/** Bulut perdesi: ortası (x, yukarı, z), en, boy, hız, güç. */
export type Mist = [number, number, number, number, number, number, number];

const DYES = [[0.05, 0.23, 0.085], [0.62, 0.29, 0.04], [0.62, 0.50, 0.34], [0.38, 0.085, 0.045]];
const ROPE = [0.10, 0.075, 0.05];
/** Uzaktaki kumaşa basan pus: başladığı ve bitirdiği uzaklık (metre), rengi. */
const HAZE = { from: 10, to: 60, color: [0.62, 0.68, 0.78] };

/** `_dye`: renk. `_wave`: yana savrulma, dalganın derinliği, inip çıkması ve kumaş boyunca yeri. `_live`: vuruşun kayması. */
export function cloths(flags: Flag[], lines: Line[]): THREE.BufferGeometry {
  const points: number[] = [];
  const uvs: number[] = [];
  const dyes: number[] = [];
  const waves: number[] = [];
  const beats: number[] = [];
  const triangles: number[] = [];
  const add = (place: number[], uv: number[], dye: number[], wave: number[], beat: number) => {
    const part = THREE.MathUtils.smoothstep(-place[2], HAZE.from, HAZE.to) * 0.8;
    points.push(...place);
    uvs.push(...uv);
    dyes.push(...dye.map((v, k) => v * (1 - part) + HAZE.color[k] * part));
    waves.push(...wave);
    beats.push(beat);
    return beats.length - 1;
  };

  flags.forEach(([x, y, z, long, tall, tip, ...dye], i) => {
    const [columns, rows] = [Math.round(long * 7), 2];
    const first = beats.length;
    for (let column = 0; column <= columns; column++) {
      const t = column / columns;
      // Ucu çatallı: ortası kenarlarından geride biter.
      const high = tall + (tip - tall) * t;
      for (let row = 0; row <= rows; row++) {
        const v = row / rows;
        const along = t * long * (row === 1 ? 0.86 : 1);
        const k = along / long;
        const sag = 0.10 * long * k * k;
        add([x + along * 0.97, y - (tall - high) * 0.5 - high * v - sag, z], [along, v], dye, [0, 0.20 * k ** 0.7, 0.075 * k, along], i * 2.3 + v * 0.5);
        if (column === 0 || row === 0) continue;
        const corner = first + column * (rows + 1) + row;
        const before = corner - rows - 1;
        triangles.push(before - 1, before, corner, before - 1, corner, corner - 1);
      }
    }
  });

  lines.forEach(([x0, y0, z0, x1, y1, z1, sag, count], n) => {
    const at = (t: number) => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - sag * 4 * t * (1 - t), z0 + (z1 - z0) * t];
    // İp: iki ucu bağlı, ortası rüzgârla biraz şişer.
    const steps = 14;
    const first = beats.length;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const [x, y, z] = at(t);
      const belly = [0.10 * t * (1 - t) * 4, 0, 0, 0];
      add([x, y + 0.012, z], [9, 0.5], ROPE, belly, n);
      const corner = add([x, y - 0.012, z], [9, 0.5], ROPE, belly, n);
      if (k > 0) triangles.push(corner - 3, corner - 2, corner, corner - 3, corner, corner - 1);
    }
    const wide = 0.30 / Math.hypot(x1 - x0, y1 - y0, z1 - z0);
    for (let k = 0; k < count; k++) {
      const t = (k + 0.5) / count;
      const belly = 0.10 * t * (1 - t) * 4;
      const dye = DYES[(k + n) % DYES.length];
      const beat = k * 1.7 + n;
      const [a, b, c] = [at(t - wide / 2), at(t + wide / 2), at(t)];
      const corner = first + (steps + 1) * 2 + k * 3;
      add(a, [9, 0.5], dye, [belly, 0, 0, 0], beat);
      add(b, [9, 0.5], dye, [belly, 0, 0, 0], beat);
      add([c[0] + 0.06, c[1] - 0.44, c[2]], [9, 0.5], dye, [belly + 0.22, 0.13, 0.05, 0.4], beat);
      triangles.push(corner, corner + 2, corner + 1);
    }
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('_dye', new THREE.Float32BufferAttribute(dyes, 3));
  geometry.setAttribute('_wave', new THREE.Float32BufferAttribute(waves, 4));
  geometry.setAttribute('_live', new THREE.Float32BufferAttribute(beats, 1));
  return geometry.setIndex(triangles);
}

/** Kayan bulutlar: her perde kameraya bakan geniş bir dörtgen. `_live`: tam sayısı hız, kesri güç. */
export function mists(list: Mist[]): THREE.BufferGeometry {
  const points: number[] = [];
  const uvs: number[] = [];
  const live: number[] = [];
  const triangles: number[] = [];
  list.forEach(([x, y, z, wide, tall, speed, power], i) => {
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      points.push(x + (u - 0.5) * wide, y + (v - 0.5) * tall, z);
      uvs.push(u, v);
      live.push(Math.round(speed * 1000) + power);
    }
    triangles.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('_live', new THREE.Float32BufferAttribute(live, 1));
  return geometry.setIndex(triangles);
}

/** Esinti her yerde birdir: bayraklar, yapraklar ve çark birlikte güçlenip zayıflar. */
export const GUST = '(0.72 + 0.20 * sin(time * 0.53) + 0.08 * sin(time * 1.31 + 1.0))';

export const CLOTH_HEAD = 'attribute vec3 _dye;\nattribute vec4 _wave;\nvarying vec3 vDye;\nvarying float vFold;';
export const CLOTH_MOVE = `
  float gust = ${GUST};
  float beat = _wave.w * 3.4 - time * 7.5 + _live;
  transformed.x += _wave.x * (0.6 * gust + 0.4 * sin(time * 2.3 + _live)) - _wave.z * (1.0 - gust) * 2.0;
  transformed.z += _wave.y * sin(beat) * gust;
  transformed.y += _wave.z * (sin(beat * 0.71 + 1.3) - (1.0 - gust) * 5.0);
  vFold = cos(beat) * min(_wave.y * 7.0, 1.0);
  vDye = _dye;`;
export const CLOTH_LOOK = `
  // Kenar şeridi ve direğe yakın rüzgâr halkası; flamalarda ikisi de yoktur (vUv.x 9).
  float hem = max(smoothstep(0.36, 0.40, abs(vUv.y - 0.5)), 1.0 - smoothstep(0.05, 0.08, vUv.x));
  float ring = length(vec2(vUv.x - 0.58, (vUv.y - 0.5) * 0.66));
  hem = max(hem, smoothstep(0.035, 0.022, abs(ring - 0.145)) + smoothstep(0.055, 0.040, ring));
  vec3 seen = mix(vDye, vec3(0.66, 0.50, 0.27), clamp(hem, 0.0, 1.0) * step(vUv.x, 8.0) * 0.85);
  // Kıvrımın güneşe bakan yanı açılır, sırtı koyulaşır; direğe yakın yer eskidir.
  seen *= 0.92 + 0.42 * vFold;
  seen += vec3(0.05, 0.045, 0.03) * max(vFold, 0.0);`;

export const MIST_HEAD = '\nuniform sampler2D ripples;';
export const MIST_LOOK = `
  float speed = floor(vLive) * 0.001, power = fract(vLive);
  float wide = texture2D(ripples, vec2(vPlace.x * 0.011 - time * speed * 0.30, vPlace.y * 0.035 + vPlace.z * 0.13)).a;
  float fine = texture2D(ripples, vec2(vPlace.x * 0.034 - time * speed * 0.75, vPlace.y * 0.080 + vPlace.z * 0.31)).a;
  float lump = wide * 0.62 + fine * 0.38;
  // Üstü lüle lüle biter, altı ve yanları yumuşakça söner.
  float body = smoothstep(0.30, 0.62, lump + 0.32 - vUv.y * 0.62) * smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.80, vUv.y) * smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
  diffuseColor.a = body * power;
  vec3 seen = mix(vec3(0.58, 0.66, 0.80), vec3(0.97, 0.94, 0.90), smoothstep(0.35, 0.70, lump * 0.8 + vUv.y * 0.35));`;

/** Bulut denizi yavaşça kabarır; doruklar ve gök kımıldamaz. `horizon`: ufkun resimdeki yüksekliği. */
export const CLOUD_LOOK = `
  float low = smoothstep(horizon - 0.004, horizon - 0.05, vMapUv.y);
  vec2 at = vMapUv + low * vec2(0.0035 * sin(time * 0.10 + vMapUv.y * 60.0 + vMapUv.x * 9.0), 0.0016 * sin(time * 0.16 + vMapUv.x * 46.0));
  vec3 seen = texture2D(map, at).rgb;
  seen *= 1.0 + low * 0.05 * sin(time * 0.13 + vMapUv.x * 21.0);`;

/** Çark kendi düzleminde döner; esinti güçlenince biraz hızlanır. */
export const WHEEL_TURN = `
  if (_live > 1.5) {
    float turn = -time * 0.42 - 0.12 * sin(time * 0.53);
    vec2 arm = position.xy - hub;
    transformed.xy = hub + vec2(arm.x * cos(turn) - arm.y * sin(turn), arm.x * sin(turn) + arm.y * cos(turn));
  }`;
