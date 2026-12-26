import * as THREE from 'three';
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
  /** Lavı canlandırır; `time` saniyedir. */
  draw(time: number): void;
  /** Ön taşları kameranın yerine göre kaydırır. `rise`: 1 yerinde, 0 ekranın altında. */
  slide(camera: THREE.PerspectiveCamera, lift: number, rise: number): void;
}

/** Fotoğrafın çekildiği yer: kameranın dövüşteki olağan konumu. */
const EYE = new THREE.Vector3(0, 1.6, 5);
/** Bu açıdan sonrası, 90 dereceyi doldursun diye genişletilir; yalnızca geriden bakınca görünür. */
const TRUE_SIDE = 52;
const COLUMNS = 64;
const GROUND_ROWS = 30;
const WALL_ROWS = 10;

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

export async function loadArena(id: ArenaId, ground: Glow['ground']): Promise<ArenaLook> {
  const base = `${import.meta.env.BASE_URL}arenas/${id}`;
  const picture = (file: string) => new THREE.TextureLoader().loadAsync(file);
  const reading = fetch(`${base}.json`).then((response) => {
    if (!response.ok) throw new Error(`${base}.json: ${response.status}`);
    return response.json() as Promise<ArenaInfo>;
  });
  const [photo, info, front] = await Promise.all([
    picture(`${base}.webp`),
    reading,
    reading.then((found) => (found.front ? picture(`${base}-on.webp`) : null)),
  ]);
  for (const map of [photo, front]) {
    if (!map) continue;
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
  }

  const root = new THREE.Group();
  const time = info.lava ? { value: 0 } : null;
  const view = new THREE.Mesh(
    projection(info),
    lit(new THREE.MeshBasicMaterial({ map: photo, side: THREE.DoubleSide, toneMapped: false }), ground, time),
  );
  view.frustumCulled = false;
  const seen: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [view];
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
  // Zemin fotoğraftır; üstüne yalnızca dövüşçülerin gölgesi düşer.
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 9).rotateX(-Math.PI / 2),
    new THREE.ShadowMaterial({ opacity: info.shadow }),
  );
  floor.position.y = 0.002;
  floor.receiveShadow = true;
  const brink = front && info.brink ? brinkMesh(info.brink, front) : null;
  if (brink) seen.push(brink.mesh);
  root.add(...seen, floor);

  const [width, height] = info.envSize;
  const light = new THREE.DataTexture(decodeLight(info.env, info.envSize), width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  light.mapping = THREE.EquirectangularReflectionMapping;
  light.magFilter = light.minFilter = THREE.LinearFilter;
  light.needsUpdate = true;
  const darken = (amount: number) => seen.forEach(({ material }) => material.color.setScalar(1 - amount));
  const draw = (now: number) => {
    if (time) time.value = now;
  };
  const slide = (camera: THREE.PerspectiveCamera, lift: number, rise: number) => {
    if (!brink) return;
    brink.mesh.visible = rise > 0.02;
    const low = -BRINK_AWAY * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    brink.at.set(-camera.position.x * 0.8, low - 0.04 - lift * 0.4 - (1 - rise) * 0.4, -BRINK_AWAY);
  };
  return { root, light, info, darken, draw, slide };
}
