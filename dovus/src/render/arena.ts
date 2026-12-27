import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Glow } from './glow';
import { FALL_LOOK, falls, ripples, SEA_HEAD, SEA_LOOK, type Fall } from './sea';
import { CHARGED_LOOK, DESERT_LOOK, flashes, SAND_HEAD, SAND_LOOK, SPARK_HEAD, SPARK_LOOK, SPARK_MOVE, sparks, STAR_LOOK, stars, STORM_HEAD, STORM_LOOK, type Spark, type Star, type Storm } from './storm';
import { CLOTH_HEAD, CLOTH_LOOK, CLOTH_MOVE, cloths, CLOUD_LOOK, MIST_HEAD, MIST_LOOK, mists, WHEEL_TURN, type Flag, type Line, type Mist } from './wind';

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
  /** 3D yerin türü. Yazılmazsa buz: zemin yansıtır, gökte kuzey ışığı vardır. Ormanda zemin mattır, yapraklar kımıldar. Denizde su yürür. Yüksekte bulutlar kayar, bayraklar dalgalanır. Çölde şimşek çakar, kum süzülür. */
  nature?: 'forest' | 'sea' | 'high' | 'desert';
  /** Denizin yüksekliği (metre), resimdeki güneşin yönü (yana ve yukarı, derece) ve dökülen sular. */
  level?: number;
  low?: [number, number];
  falls?: Fall[];
  /** Ufukta şimşeğin çaktığı yerler, direklerdeki kıvılcımlar ve titreyen yıldızlar. */
  storms?: Storm[];
  arcs?: Spark[];
  stars?: Star[];
  /** Direkteki bayraklar, ipe dizili flamalar ve kayan bulut (çölde kum) perdeleri. */
  flags?: Flag[];
  strings?: Line[];
  mists?: Mist[];
  /** Bitkiler: `ad-yaprak.webp` içinden kesilen saydam levhalar. `hung` 1 ise üstten sarkar, 0 ise yerden çıkar, 2 ise ortasında döner (rüzgâr çarkı). */
  leaves?: (Card & { hung: number })[];
  /** Süzülen ışık demetleri: üst ve alt ucun x ve yüksekliği, z, iki uçtaki en, güç (metre). */
  beams?: [number, number, number, number, number, number, number, number][];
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

/** Bitki levhaları tek parçadır. `_live`: köşenin rüzgârda kaç metre oynadığı; sapın bağlı olduğu yan kımıldamaz. */
function foliage(cards: NonNullable<ArenaInfo['leaves']>): THREE.BufferGeometry {
  const geometry = standing(cards);
  // `standing` uzaktan yakına dizer; köşeler sol alt, sağ alt, sağ üst, sol üsttür.
  const sway = [...cards].sort((a, b) => b.far - a.far).flatMap(({ hung, top, bottom, far }) => {
    if (hung === 2) return [2, 2, 2, 2];
    const reach = Math.min(0.09, (top - bottom) * far * 0.03);
    return hung ? [reach, reach, 0, 0] : [0, 0, reach, reach];
  });
  return geometry.setAttribute('_live', new THREE.Float32BufferAttribute(sway, 1));
}

/** Süzülen ışık: her demet yana yatık bir dörtgen. `_live`: gücü. */
function shafts(beams: NonNullable<ArenaInfo['beams']>): THREE.BufferGeometry {
  const points: number[] = [];
  const uvs: number[] = [];
  const triangles: number[] = [];
  // Uçlarının eni farklıdır; dilimlenmezse iki üçgenin birleştiği köşegen belli olur.
  const slices = 10;
  beams.forEach(([x0, y0, x1, y1, z, top, bottom]) => {
    for (let k = 0; k <= slices; k++) {
      const up = k / slices;
      const [x, y, half] = [x1 + (x0 - x1) * up, y1 + (y0 - y1) * up, (bottom + (top - bottom) * up) / 2];
      const corner = points.length / 3;
      points.push(x - half, y, z, x + half, y, z);
      uvs.push(0, up, 1, up);
      if (k < slices) triangles.push(corner, corner + 1, corner + 3, corner, corner + 3, corner + 2);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('_live', new THREE.Float32BufferAttribute(beams.flatMap((beam) => Array<number>(2 * slices + 2).fill(beam[7])), 1));
  return geometry.setIndex(triangles);
}

/**
 * Gerçek 3D yer. Işıkları dokuya işlenmiştir, bu yüzden ışık hesabı istemez. Buz gerçekten yansıtır: yapılar ve gök,
 * zeminin altında bir kez daha ters çizilir; zeminin saydam yerlerinden, alçaktan bakınca daha çok, görünürler.
 */
async function loadSolid(base: string, info: ArenaInfo, ground: Glow['ground']): Promise<Parts> {
  const [sky, stones, floor, leaves, model] = await Promise.all([
    picture(`${base}.webp`),
    picture(`${base}-yapi.webp`),
    picture(`${base}-zemin.webp`),
    info.leaves ? picture(`${base}-yaprak.webp`) : null,
    new GLTFLoader().loadAsync(`${base}.glb`),
  ]);
  // Modelin doku yerleri yukarıdan aşağıdır.
  stones.flipY = floor.flipY = false;
  const part = (name: string) => (model.scene.getObjectByName(name) as THREE.Mesh).geometry;
  const time = { value: 0 };
  const [forest, sea, high, desert] = (['forest', 'sea', 'high', 'desert'] as const).map((nature) => info.nature === nature);
  const wheel = info.leaves?.find(({ hung }) => hung === 2);
  const hub = wheel ? new THREE.Vector2(EYE.x + ((wheel.left + wheel.right) / 2) * wheel.far, EYE.y + ((wheel.top + wheel.bottom) / 2) * wheel.far) : new THREE.Vector2();
  const uniforms: Record<string, THREE.IUniform> = { time, level: { value: info.level ?? 0 }, hub: { value: hub } };
  if (high) Object.assign(uniforms, { ripples: { value: ripples() }, horizon: { value: info.down / (info.up + info.down) } });
  const flash = new THREE.Vector3();
  if (desert) {
    const [wide, tall] = [2 * info.side, info.up + info.down];
    const spots = info.storms!.map(([turn, up, spread]) => new THREE.Vector3((turn + info.side) / wide, (up + info.down) / tall, spread));
    Object.assign(uniforms, { ripples: { value: ripples() }, flash: { value: flash }, storms: { value: spots }, span: { value: new THREE.Vector2(wide, tall) } });
  }
  if (sea) {
    const [turn, up] = info.low!.map(radians);
    const lowSun = new THREE.Vector3(Math.sin(turn) * Math.cos(up), Math.sin(up), -Math.cos(turn) * Math.cos(up));
    Object.assign(uniforms, { skyMap: { value: sky }, ripples: { value: ripples() }, lowSun: { value: lowSun }, frame: { value: new THREE.Vector3(radians(info.side), info.up, info.down) } });
  }
  const paint = (map: THREE.Texture | null, kind: Surface, more: THREE.MeshBasicMaterialParameters = {}) =>
    solidLit(new THREE.MeshBasicMaterial({ map, toneMapped: false, side: THREE.DoubleSide, ...more }), kind, ground, uniforms);

  const above = new THREE.Mesh(dome(info), paint(sky, forest ? 'woods' : sea ? 'air' : high ? 'clouds' : desert ? 'storm' : 'sky', { depthWrite: false, depthTest: false }));
  const slide = ({ position }: THREE.PerspectiveCamera) => {
    above.position.set(position.x * 0.92, EYE.y + (position.y - EYE.y) * 0.9, position.z);
    night?.position.copy(above.position);
  };
  const draw = (now: number) => {
    time.value = now;
    if (desert) flash.fromArray(flashes(now));
  };
  const inOrder = (seen: Seen[]) => {
    seen.forEach((mesh, i) => {
      mesh.frustumCulled = false;
      mesh.renderOrder = i - 10;
    });
    return seen;
  };
  // Yaprak kenarı saydamlıkla değil kenar yumuşatmayla incelir; böylece sıraya dizmek gerekmez.
  const plants = leaves ? [new THREE.Mesh(foliage(info.leaves!), paint(leaves, 'leaf', { alphaTest: 0.35, alphaToCoverage: true }))] : [];
  /** Resimsiz, saydam parçalar: ışık demetleri ve dökülen su. */
  const veil = (shape: THREE.BufferGeometry, kind: Surface, blending: THREE.Blending): Seen => {
    const material = paint(null, kind, { transparent: true, depthWrite: false, blending });
    material.defines = { USE_UV: '' };
    return new THREE.Mesh(shape, material);
  };
  const night = info.stars ? veil(stars(info.stars, info.wall), 'star', THREE.AdditiveBlending) : null;
  // Toprak ve taş yansıtmaz: yapılar bir kez çizilir.
  if (forest || high || desert) {
    const earth = paint(floor, desert ? 'desert' : 'earth');
    const seen: Seen[] = [above, new THREE.Mesh(part('zemin'), earth), new THREE.Mesh(behind(part('zemin')), earth), new THREE.Mesh(part('yapi'), paint(stones, desert ? 'charged' : 'carved')), ...plants];
    if (info.flags) {
      const cloth = paint(null, 'cloth');
      cloth.defines = { USE_UV: '' };
      seen.push(new THREE.Mesh(cloths(info.flags, info.strings ?? []), cloth));
    }
    if (night) seen.push(night);
    if (info.arcs) seen.push(veil(sparks(info.arcs, info.storms ?? [], info.wall - 2), 'spark', THREE.AdditiveBlending));
    if (info.mists) seen.push(veil(mists(info.mists), desert ? 'sand' : 'mist', THREE.NormalBlending));
    if (info.beams) seen.push(veil(shafts(info.beams), 'beam', THREE.AdditiveBlending));
    return { seen: inOrder(seen), draw, slide };
  }
  const mirrored = new THREE.Mesh(part('yapi'), paint(stones, 'mirror'));
  // Saydam ama hemen aynanın üstüne çizilir: dövüşçülerden ve efektlerden önce.
  const ice = paint(floor, sea ? 'sea' : 'floor', { blending: THREE.CustomBlending });
  const seen: Seen[] = [above, mirrored, new THREE.Mesh(part('zemin'), ice), new THREE.Mesh(behind(part('zemin')), ice), new THREE.Mesh(part('yapi'), paint(stones, 'stone')), ...plants];
  if (info.falls) seen.push(veil(falls(info.falls), 'fall', THREE.NormalBlending));
  return {
    seen: inOrder(seen),
    draw,
    mirror: (on) => {
      mirrored.visible = on;
      ice.blending = on ? THREE.CustomBlending : THREE.NormalBlending;
    },
    slide,
  };
}

type Surface = 'sky' | 'mirror' | 'floor' | 'stone' | 'woods' | 'earth' | 'carved' | 'leaf' | 'beam' | 'air' | 'sea' | 'fall' | 'clouds' | 'cloth' | 'mist' | 'storm' | 'desert' | 'charged' | 'star' | 'spark' | 'sand';

/** Yapraklar rüzgârda sallanır: yakın levhalar aynı esintiyle, sırayla kımıldar. */
const BREEZE = 'transformed.x += _live * (sin(time * 1.1 + position.z * 0.7 + position.x * 0.3) + 0.4 * sin(time * 2.7 + position.x));';

/** Özel hareketin ışığını, oymaların nabzını, kuzey ışığının akışını, ormanın esintisini ve denizi işlenmiş dokuya ekler. */
function solidLit(material: THREE.MeshBasicMaterial, kind: Surface, ground: Glow['ground'], uniforms: Record<string, THREE.IUniform>): THREE.MeshBasicMaterial {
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
    // Uzak ağaçların tepeleri hafifçe oynar; gövdeler ve yer kımıldamaz.
    woods: `
      float high = smoothstep(${UV_CALM}, ${UV_ALIVE}, vMapUv.y);
      vec3 seen = texture2D(map, vMapUv + high * 0.0007 * vec2(sin(time * 0.9 + vMapUv.y * 90.0 + vMapUv.x * 60.0), sin(time * 0.7 + vMapUv.x * 110.0))).rgb;`,
    // Oymaların payı dokunun saydamlığındadır.
    earth: `
      vec4 whole = texture2D(map, vMapUv);
      vec3 seen = whole.rgb * (1.0 + (1.0 - whole.a) * 0.6 * (${pulse} - 0.5));`,
    carved: `
      vec3 seen = texture2D(map, vMapUv).rgb;
      seen *= 1.0 + vLive * smoothstep(0.30, 0.65, seen.r - seen.b) * 0.5 * (${pulse} - 0.5);`,
    leaf: `
      vec4 whole = texture2D(map, vMapUv);
      vec3 seen = whole.rgb;
      diffuseColor.a = whole.a;`,
    beam: `
      float across = 1.0 - abs(vUv.x * 2.0 - 1.0);
      float dust = 0.72 + 0.28 * sin(vUv.x * 11.0 + time * 0.16 + vPlace.z) * sin(vUv.x * 27.0 - time * 0.11);
      float power = across * across * smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.75, vUv.y) * dust * (0.82 + 0.18 * sin(time * 0.5 + vPlace.z * 2.0));
      vec3 seen = vec3(1.0, 0.74, 0.38) * vLive * power;`,
    air: `
      vec3 seen = texture2D(map, vMapUv).rgb;`,
    sea: SEA_LOOK,
    fall: FALL_LOOK,
    clouds: CLOUD_LOOK,
    cloth: CLOTH_LOOK,
    mist: MIST_LOOK,
    storm: STORM_LOOK,
    desert: DESERT_LOOK,
    charged: CHARGED_LOOK,
    star: STAR_LOOK,
    spark: SPARK_LOOK,
    sand: SAND_LOOK,
  }[kind];
  const flat = kind === 'floor' || kind === 'earth' || kind === 'sea' || kind === 'desert';
  const glows = flat || kind === 'stone' || kind === 'carved' || kind === 'charged' || kind === 'leaf' || kind === 'cloth' ? `
      vec3 away = glowAt - vPlace;
      float near = dot(away, away);
      vec3 surface = mix(seen, vec3(dot(seen, vec3(0.3, 0.6, 0.1)) + 0.03), 0.5);
      seen += surface * glowColor * max(${flat ? 'away.y' : 'length(away) * 0.6'}, 0.0) / (near * sqrt(near));` : '';
  material.customProgramCacheKey = () => `yer-${kind}`;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { glowAt: ground.at, glowColor: ground.color, ...uniforms });
    const far = kind === 'sky' || kind === 'woods' || kind === 'air' || kind === 'clouds' || kind === 'storm';
    const head = {
      sea: SEA_HEAD, fall: SEA_HEAD, mist: MIST_HEAD, cloth: '\nvarying vec3 vDye;\nvarying float vFold;', clouds: '\nuniform float horizon;',
      storm: STORM_HEAD, desert: '\nuniform vec3 flash;', charged: '\nuniform vec3 flash;', spark: '\nvarying float vPower;', sand: SAND_HEAD,
    }[kind as string] ?? '';
    const move = { leaf: `${WHEEL_TURN} else {\n${BREEZE}\n}`, cloth: CLOTH_MOVE, spark: SPARK_MOVE, mirror: 'transformed.y = 2.0 * level - max(position.y, level) - 0.01;' }[kind as string] ?? '';
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${far ? '' : 'attribute float _live;'}\nuniform float time, level;\nuniform vec2 hub;\nvarying vec3 vPlace;\nvarying float vLive;${kind === 'cloth' ? `\n${CLOTH_HEAD}` : kind === 'spark' ? `\n${SPARK_HEAD}` : ''}`)
      // Ayna, buzun ya da suyun üstünde kalan yarının tersidir; gömülü dipler yukarı çıkmaz.
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvPlace = position;\nvLive = ${far ? '0.0' : '_live'};\n${move}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform vec3 glowAt, glowColor;\nuniform float time;\nvarying vec3 vPlace;\nvarying float vLive;${head}`)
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
