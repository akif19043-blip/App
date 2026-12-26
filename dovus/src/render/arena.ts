import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Glow } from './glow';

export const ARENA_IDS = ['orman', 'sahil', 'gol', 'avlu', 'gece', 'yanardag'] as const;
export type ArenaId = (typeof ARENA_IDS)[number];

/** `arena/build.py` yazar. Açılar derece, uzaklıklar metredir. */
interface ArenaInfo {
  /** Görüntünün bakış yönünün iki yanına, yukarısına ve aşağısına ne kadar uzandığı. */
  side: number;
  up: number;
  down: number;
  /** Zeminin bitip arkadaki görüntünün dikildiği uzaklık. */
  wall: number;
  /** Güneşe giden yön, rengi ve gücü. */
  sun: [number, number, number];
  sunColor: [number, number, number];
  sunPower: number;
  /** Gölgenin koyuluğu, 0 ile 1 arası. */
  shadow: number;
  /** Önde duran yapılar: ayrı, saydam bir resimden kesilen düz levhalar. */
  front?: Card[];
  /** Ekranın dibinden kayan ön taşlar (metre); `front` ile aynı resimdedir. */
  brink?: Piece | null;
  /** Zemindeki lav yavaşça parlayıp söner. */
  lava?: boolean;
  /** Yer resim değil gerçek 3D'dir (`arena/bake.py`): zemin ve yapılar `ad.glb` içinde, gök resimdedir. */
  solid?: boolean;
  envSize: [number, number];
  /** Işık küresi: RGBE pikselleri, base64. */
  env: string;
}

/** Kameradan `far` metre ötedeki levha. Kenarları, olağan bakıştan görünen eğimlerdir. */
interface Card extends Piece {
  far: number;
}

/** Resimden kesilen dikdörtgen: nerede durduğu ve resimdeki yeri. */
interface Piece {
  left: number;
  right: number;
  bottom: number;
  top: number;
  uv: [number, number, number, number];
}

export interface ArenaLook {
  root: THREE.Group;
  /** Dövüşçüleri her yönden aydınlatan ışık küresi. */
  light: THREE.DataTexture;
  info: ArenaInfo;
  /** Fotoğrafı karartır: 0 olağan, 1 siyah. Dövüşçülerin ışığı değişmez. */
  darken(amount: number): void;
  /** Lavı, kristali ve kuzey ışığını canlandırır; `time` saniyedir. */
  draw(time: number): void;
  /** Zeminin yansıtmasını açar kapar; yansıtmayan yerlerde yoktur. */
  mirror?(on: boolean): void;
  /** Göğü ve ön taşları kameranın yerine göre kaydırır. `rise`: 1 yerinde, 0 ekranın altında. */
  slide(camera: THREE.PerspectiveCamera, lift: number, rise: number): void;
}

/** Fotoğrafın çekildiği yer: kameranın dövüşteki olağan konumu. */
const EYE = new THREE.Vector3(0, 1.6, 5);
/** Bu açıdan sonrası, 90 dereceyi doldursun diye genişletilir; yalnızca geriden bakınca görünür. */
const TRUE_SIDE = 52;
const COLUMNS = 64;
const GROUND_ROWS = 30;
const WALL_ROWS = 10;

/** 3D yerin gök resminde dağların bittiği ve kuzey ışığının tam dalgalandığı yükseklik (0 dip, 1 tepe). */
const [UV_CALM, UV_ALIVE] = ['0.30', '0.48'];

const radians = THREE.MathUtils.degToRad;

/**
 * Fotoğrafı düz zemine ve arkadaki kavisli duvara yansıtır. Kamera fotoğrafın çekildiği
 * yerdeyken görüntü fotoğrafın aynısıdır; yana kayınca zemin gerçek gibi akar.
 */
function projection({ side, up, down, wall }: ArenaInfo): THREE.BufferGeometry {
  const nearest = EYE.y / Math.tan(radians(down));
  const rows: { distance: number; height: number; tilt: number }[] = [{ distance: 0, height: 0, tilt: -down }];
  for (let i = 0; i <= GROUND_ROWS; i++) {
    const distance = nearest * (wall / nearest) ** (i / GROUND_ROWS);
    rows.push({ distance, height: 0, tilt: -THREE.MathUtils.radToDeg(Math.atan(EYE.y / distance)) });
  }
  const horizon = rows.at(-1)!.tilt;
  for (let i = 1; i <= WALL_ROWS; i++) {
    const tilt = horizon + ((up - horizon) * i) / WALL_ROWS;
    rows.push({ distance: wall, height: EYE.y + wall * Math.tan(radians(tilt)), tilt });
  }

  const points: number[] = [];
  const uvs: number[] = [];
  const triangles: number[] = [];
  /** `back` -1 iken zemin kameranın arkasına aynalanır; dik ekranda kamera çok geri çekilir. */
  const sheet = (sheetRows: typeof rows, back: 1 | -1) => {
    const first = points.length / 3;
    sheetRows.forEach(({ distance, height, tilt }, row) => {
      for (let column = 0; column <= COLUMNS; column++) {
        const turn = -side + (2 * side * column) / COLUMNS;
        const extra = Math.max(0, Math.abs(turn) - TRUE_SIDE) * ((90 - TRUE_SIDE) / (side - TRUE_SIDE) - 1);
        const angle = radians(turn + Math.sign(turn) * extra);
        points.push(EYE.x + distance * Math.sin(angle), height, EYE.z - back * distance * Math.cos(angle));
        uvs.push(column / COLUMNS, (tilt + down) / (up + down));
        if (row === 0 || column === 0) continue;
        const corner = first + row * (COLUMNS + 1) + column;
        const under = corner - COLUMNS - 1;
        triangles.push(under - 1, under, corner, under - 1, corner, corner - 1);
      }
    });
  };
  sheet(rows, 1);
  sheet(rows.slice(0, GROUND_ROWS + 2), -1);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geometry.setIndex(triangles);
}

/** Levhaların hepsi tek parça: uzaktaki önce çizilsin diye uzaktan yakına dizilir. */
function standing(cards: Card[]): THREE.BufferGeometry {
  const points: number[] = [];
  const uvs: number[] = [];
  const triangles: number[] = [];
  [...cards].sort((a, b) => b.far - a.far).forEach(({ far, left, right, bottom, top, uv: [u0, v0, u1, v1] }, i) => {
    for (const [x, y, u, v] of [[left, bottom, u0, v0], [right, bottom, u1, v0], [right, top, u1, v1], [left, top, u0, v1]]) {
      points.push(EYE.x + x * far, EYE.y + y * far, EYE.z - far);
      uvs.push(u, v);
    }
    triangles.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geometry.setIndex(triangles);
}

/** Ön taşlar kameradan bu kadar uzaktadır (metre). */
const BRINK_AWAY = 2.4;

/** Ekranın dibine yapışık şerit: dövüşçülerin ayağını hiç örtmez, kamera kayınca önlerinden geçer. */
function brinkMesh({ left, right, bottom, top, uv: [u0, v0, u1, v1] }: Piece, map: THREE.Texture) {
  const at = { value: new THREE.Vector3() };
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([left, bottom, 0, right, bottom, 0, right, top, 0, left, top, 0], 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([u0, v0, u1, v0, u1, v1, u0, v1], 2));
  const mesh = new THREE.Mesh(geometry.setIndex([0, 1, 2, 0, 2, 3]), new THREE.MeshBasicMaterial({
    map, toneMapped: false, transparent: true, depthTest: false, depthWrite: false,
  }));
  mesh.material.onBeforeCompile = (shader) => {
    shader.uniforms.at = at;
    shader.vertexShader = `uniform vec3 at;\n${shader.vertexShader}`
      .replace('#include <project_vertex>', 'vec4 mvPosition = vec4(position + at, 1.0);\ngl_Position = projectionMatrix * mvPosition;');
  };
  mesh.frustumCulled = false;
  mesh.renderOrder = 50;
  return { mesh, at: at.value };
}

/** Renk + ortak üs olarak yazılmış ışığı three.js'in okuyacağı sayılara açar. */
export function decodeLight(env: string, [width, height]: [number, number]): Uint16Array {
  const bytes = Uint8Array.from(atob(env), (letter) => letter.charCodeAt(0));
  if (bytes.length !== width * height * 4) throw new Error('Işık küresinin boyutu yanlış');
  const out = new Uint16Array(bytes.length);
  for (let i = 0; i < bytes.length; i += 4) {
    const scale = 2 ** (bytes[i + 3] - 128 - 8);
    for (let c = 0; c < 3; c++) out[i + c] = THREE.DataUtils.toHalfFloat(Math.min(65000, bytes[i + c] * scale));
    out[i + 3] = THREE.DataUtils.toHalfFloat(1);
  }
  return out;
}

/** Özel hareketin ışığını yerin fotoğrafına işler. Işık yaklaştıkça fotoğrafın kendi renkleri parlar. */
function lit(material: THREE.MeshBasicMaterial, ground: Glow['ground'], time: { value: number } | null): THREE.MeshBasicMaterial {
  // Sıcak ve parlak yerler lavdır; dalga dalga parlar.
  const beat = time ? `
        float hot = smoothstep(0.45, 0.85, seen.r - seen.b * 1.4) * step(vPlace.y, 0.5);
        seen *= 1.0 + hot * 0.22 * sin(time * 1.3 + vPlace.x * 0.9 + 1.7 * sin(vPlace.z * 0.8 + time * 0.4));` : '';
  material.customProgramCacheKey = () => (time ? 'yer-lav' : 'yer');
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { glowAt: ground.at, glowColor: ground.color, ...(time && { time }) });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPlace;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 glowAt, glowColor;\nuniform float time;\nvarying vec3 vPlace;')
      .replace('#include <map_fragment>', `
        vec3 seen = texture2D(map, vMapUv).rgb;${beat}
        vec3 away = glowAt - vPlace;
        float near = dot(away, away);
        // Mavi ışık kızıl toprakta da görünsün diye yerin rengi yarı yarıya griye çekilir.
        vec3 surface = mix(seen, vec3(dot(seen, vec3(0.3, 0.6, 0.1)) + 0.03), 0.5);
        diffuseColor.rgb = seen * diffuseColor.rgb + surface * glowColor * max(away.y, 0.0) / (near * sqrt(near));`);
  };
  return material;
}

type Seen = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

async function picture(file: string): Promise<THREE.Texture> {
  const map = await new THREE.TextureLoader().loadAsync(file);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

export async function loadArena(id: ArenaId, ground: Glow['ground']): Promise<ArenaLook> {
  const base = `${import.meta.env.BASE_URL}arenas/${id}`;
  const response = await fetch(`${base}.json`);
  if (!response.ok) throw new Error(`${base}.json: ${response.status}`);
  const info = (await response.json()) as ArenaInfo;
  const { seen, draw, slide, mirror } = await (info.solid ? loadSolid(base, info, ground) : loadPhoto(base, info, ground));

  // Zeminin ışığı resimdedir; üstüne yalnızca dövüşçülerin gölgesi düşer.
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 9).rotateX(-Math.PI / 2),
    new THREE.ShadowMaterial({ opacity: info.shadow }),
  );
  floor.position.y = 0.002;
  floor.receiveShadow = true;
  const root = new THREE.Group().add(...seen, floor);

  const [width, height] = info.envSize;
  const light = new THREE.DataTexture(decodeLight(info.env, info.envSize), width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  light.mapping = THREE.EquirectangularReflectionMapping;
  light.magFilter = light.minFilter = THREE.LinearFilter;
  light.needsUpdate = true;
  const darken = (amount: number) => seen.forEach(({ material }) => material.color.setScalar(1 - amount));
  return { root, light, info, darken, draw, slide, mirror };
}

/** Bir yerin görünen parçaları ve onları her karede yenileyenler. */
type Parts = Pick<ArenaLook, 'draw' | 'slide' | 'mirror'> & { seen: Seen[] };

/** Gökyüzü ve uzak dağlar: kamerayla birlikte kayan bir kavis. Ufkun altı, göğün buzdaki aynasıdır. */
function dome({ side, up, down, wall }: ArenaInfo): THREE.BufferGeometry {
  const tilts = [-up, -30, -18, -9, -4, 0, -down, 0, 4, 9, 18, 30, up];
  const points: number[] = [];
  const uvs: number[] = [];
  const triangles: number[] = [];
  tilts.forEach((tilt, row) => {
    const mirrored = row < 6;
    for (let column = 0; column <= COLUMNS; column++) {
      const angle = radians(-side + (2 * side * column) / COLUMNS);
      points.push(wall * Math.sin(angle), wall * Math.tan(radians(tilt)), -wall * Math.cos(angle));
      uvs.push(column / COLUMNS, ((mirrored ? -tilt : tilt) + down) / (up + down));
      if (row === 0 || row === 6 || column === 0) continue;
      const corner = row * (COLUMNS + 1) + column;
      const under = corner - COLUMNS - 1;
      triangles.push(under - 1, under, corner, under - 1, corner, corner - 1);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geometry.setIndex(triangles);
}

/** Zeminin kamera arkasında kalan yanı; yalnızca dik ekranda görünür. Yakındaki buz, art arda aynalanır. */
function behind(front: THREE.BufferGeometry): THREE.BufferGeometry {
  const place = front.getAttribute('position');
  const uv = front.getAttribute('uv');
  let near = -Infinity;
  for (let i = 0; i < place.count; i++) near = Math.max(near, place.getZ(i));
  const lines = new Map<number, number[]>();
  for (let i = 0; i < place.count; i++) if (place.getZ(i) > near - 5) lines.set(place.getZ(i), [...(lines.get(place.getZ(i)) ?? []), i]);
  const rows = [...lines.keys()].sort((a, b) => b - a);
  const [first, last] = [rows[0], rows.at(-1)!];
  const points: number[] = [];
  const uvs: number[] = [];
  const triangles: number[] = [];
  for (let step = 0; step < 9; step++) {
    // Çift adımlar kameradan uzaklaşır gibi, tek adımlar yaklaşır gibi okunur; ek yeri belli olmaz.
    for (const [end, row] of (step % 2 ? [last, first] : [first, last]).entries()) {
      for (const i of lines.get(row)!) {
        points.push(place.getX(i) * 1.6, 0, near + (step + end) * (first - last));
        uvs.push(uv.getX(i), uv.getY(i));
      }
    }
    const width = lines.get(first)!.length;
    const base = step * width * 2;
    for (let k = 1; k < width; k++) triangles.push(base + k - 1, base + k, base + width + k, base + k - 1, base + width + k, base + width + k - 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('_live', new THREE.Float32BufferAttribute(new Float32Array(points.length / 3), 1));
  return geometry.setIndex(triangles);
}

/**
 * Gerçek 3D yer. Işıkları dokuya işlenmiştir, bu yüzden ışık hesabı istemez. Buz gerçekten yansıtır: yapılar ve gök,
 * zeminin altında bir kez daha ters çizilir; zeminin saydam yerlerinden, alçaktan bakınca daha çok, görünürler.
 */
async function loadSolid(base: string, info: ArenaInfo, ground: Glow['ground']): Promise<Parts> {
  const [sky, stones, floor, model] = await Promise.all([
    picture(`${base}.webp`),
    picture(`${base}-yapi.webp`),
    picture(`${base}-zemin.webp`),
    new GLTFLoader().loadAsync(`${base}.glb`),
  ]);
  // Modelin doku yerleri yukarıdan aşağıdır.
  stones.flipY = floor.flipY = false;
  const part = (name: string) => (model.scene.getObjectByName(name) as THREE.Mesh).geometry;
  const time = { value: 0 };
  const paint = (map: THREE.Texture, kind: Surface, more: THREE.MeshBasicMaterialParameters = {}) =>
    solidLit(new THREE.MeshBasicMaterial({ map, toneMapped: false, side: THREE.DoubleSide, ...more }), kind, ground, time);

  const above = new THREE.Mesh(dome(info), paint(sky, 'sky', { depthWrite: false, depthTest: false }));
  const mirrored = new THREE.Mesh(part('yapi'), paint(stones, 'mirror'));
  // Saydam ama hemen aynanın üstüne çizilir: dövüşçülerden ve efektlerden önce.
  const ice = paint(floor, 'floor', { blending: THREE.CustomBlending });
  const seen: Seen[] = [above, mirrored, new THREE.Mesh(part('zemin'), ice), new THREE.Mesh(behind(part('zemin')), ice), new THREE.Mesh(part('yapi'), paint(stones, 'stone'))];
  seen.forEach((mesh, i) => {
    mesh.frustumCulled = false;
    mesh.renderOrder = i - 10;
  });
  return {
    seen,
    draw: (now) => (time.value = now),
    mirror: (on) => {
      mirrored.visible = on;
      ice.blending = on ? THREE.CustomBlending : THREE.NormalBlending;
    },
    slide: ({ position }) => above.position.set(position.x * 0.92, EYE.y + (position.y - EYE.y) * 0.9, position.z),
  };
}

type Surface = 'sky' | 'mirror' | 'floor' | 'stone';

/** Özel hareketin ışığını, kristallerin nabzını ve kuzey ışığının akışını işlenmiş dokuya ekler. */
function solidLit(material: THREE.MeshBasicMaterial, kind: Surface, ground: Glow['ground'], time: { value: number }): THREE.MeshBasicMaterial {
  const pulse = '(0.5 + 0.5 * sin(time * 1.15 + vPlace.x * 0.35))';
  const look = {
    // Perdeler yukarıda yana dalgalanır; dağlar kımıldamaz.
    sky: `
      float high = smoothstep(${UV_CALM}, ${UV_ALIVE}, vMapUv.y);
      vec2 at = vMapUv + vec2(high * (0.0035 * sin(vMapUv.y * 26.0 + time * 0.35 + vMapUv.x * 40.0) + 0.0025 * sin(vMapUv.x * 90.0 - time * 0.5)), 0.0);
      vec3 seen = texture2D(map, at).rgb;
      float green = max(seen.g - seen.r, 0.0) * high;
      seen *= 1.0 + green * 1.1 * sin(vMapUv.x * 34.0 + time * 0.45 + 2.0 * sin(vMapUv.x * 13.0 - time * 0.21));`,
    // Buzun altındaki görüntü bulanık ve biraz sönüktür.
    mirror: `
      vec3 seen = texture2D(map, vMapUv, 1.6).rgb * vec3(0.72, 0.84, 0.95);
      seen *= 1.0 + vLive * 0.3 * (${pulse} - 0.5);`,
    floor: `
      vec4 whole = texture2D(map, vMapUv);
      vec3 seen = whole.rgb;
      // Oymaların camgöbeği ışığı nabız gibi atar; kar ve buz atmaz.
      float carved = smoothstep(0.30, 0.55, seen.b - seen.r) * smoothstep(0.35, 0.7, seen.g) * vLive;
      seen *= 1.0 + carved * 0.45 * (${pulse} - 0.5);
      vec3 view = normalize(cameraPosition - vPlace);
      float graze = pow(1.0 - max(view.y, 0.0), 3.0);
      diffuseColor.a = 1.0 - (1.0 - whole.a) * 1.25 * (0.10 + 0.80 * graze);`,
    stone: `
      vec3 seen = texture2D(map, vMapUv).rgb;
      seen *= 1.0 + vLive * 0.3 * (${pulse} - 0.5);`,
  }[kind];
  const glows = kind === 'stone' || kind === 'floor' ? `
      vec3 away = glowAt - vPlace;
      float near = dot(away, away);
      vec3 surface = mix(seen, vec3(dot(seen, vec3(0.3, 0.6, 0.1)) + 0.03), 0.5);
      seen += surface * glowColor * max(${kind === 'floor' ? 'away.y' : 'length(away) * 0.6'}, 0.0) / (near * sqrt(near));` : '';
  material.customProgramCacheKey = () => `yer-${kind}`;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { glowAt: ground.at, glowColor: ground.color, time });
    const live = kind === 'sky' ? '0.0' : '_live';
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${kind === 'sky' ? '' : 'attribute float _live;'}\nvarying vec3 vPlace;\nvarying float vLive;`)
      // Ayna, zeminin üstünde kalan yarının tersidir; yere gömülü dipler yukarı çıkmaz.
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvPlace = position;\nvLive = ${live};${kind === 'mirror' ? '\ntransformed.y = -max(position.y, 0.0) - 0.01;' : ''}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 glowAt, glowColor;\nuniform float time;\nvarying vec3 vPlace;\nvarying float vLive;')
      .replace('#include <map_fragment>', `${look}${glows}\ndiffuseColor.rgb = seen * diffuseColor.rgb;`);
  };
  return material;
}

/** Yer bir resimdir: `arena/build.py`. */
async function loadPhoto(base: string, info: ArenaInfo, ground: Glow['ground']): Promise<Parts> {
  const [photo, front] = await Promise.all([picture(`${base}.webp`), info.front ? picture(`${base}-on.webp`) : null]);
  const time = info.lava ? { value: 0 } : null;
  const view = new THREE.Mesh(
    projection(info),
    lit(new THREE.MeshBasicMaterial({ map: photo, side: THREE.DoubleSide, toneMapped: false }), ground, time),
  );
  view.frustumCulled = false;
  const seen: Seen[] = [view];
  if (front) {
    // Fotoğraftan hemen sonra çizilir ve derinliğini yazar: uzaktaki alev sütunun arkasında kalır.
    const cards = new THREE.Mesh(standing(info.front!), new THREE.MeshBasicMaterial({
      map: front, toneMapped: false, depthFunc: THREE.AlwaysDepth, alphaTest: 0.03, blending: THREE.CustomBlending,
    }));
    cards.frustumCulled = false;
    view.renderOrder = -10;
    cards.renderOrder = -9;
    seen.push(cards);
  }
  const brink = front && info.brink ? brinkMesh(info.brink, front) : null;
  if (brink) seen.push(brink.mesh);
  const draw = (now: number) => {
    if (time) time.value = now;
  };
  const slide = (camera: THREE.PerspectiveCamera, lift: number, rise: number) => {
    if (!brink) return;
    brink.mesh.visible = rise > 0.02;
    const low = -BRINK_AWAY * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    brink.at.set(-camera.position.x * 0.8, low - 0.04 - lift * 0.4 - (1 - rise) * 0.4, -BRINK_AWAY);
  };
  return { seen, draw, slide };
}
