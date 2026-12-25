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
  envSize: [number, number];
  /** Işık küresi: RGBE pikselleri, base64. */
  env: string;
}

export interface ArenaLook {
  root: THREE.Group;
  /** Dövüşçüleri her yönden aydınlatan ışık küresi. */
  light: THREE.DataTexture;
  info: ArenaInfo;
  /** Fotoğrafı karartır: 0 olağan, 1 siyah. Dövüşçülerin ışığı değişmez. */
  darken(amount: number): void;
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
function lit(material: THREE.MeshBasicMaterial, ground: Glow['ground']): THREE.MeshBasicMaterial {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { glowAt: ground.at, glowColor: ground.color });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPlace;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 glowAt, glowColor;\nvarying vec3 vPlace;')
      .replace('#include <map_fragment>', `
        vec3 seen = texture2D(map, vMapUv).rgb;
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
  const [photo, info] = await Promise.all([
    new THREE.TextureLoader().loadAsync(`${base}.webp`),
    fetch(`${base}.json`).then((response) => {
      if (!response.ok) throw new Error(`${base}.json: ${response.status}`);
      return response.json() as Promise<ArenaInfo>;
    }),
  ]);
  photo.colorSpace = THREE.SRGBColorSpace;
  photo.anisotropy = 8;

  const root = new THREE.Group();
  const view = new THREE.Mesh(
    projection(info),
    lit(new THREE.MeshBasicMaterial({ map: photo, side: THREE.DoubleSide, toneMapped: false }), ground),
  );
  view.frustumCulled = false;
  // Zemin fotoğraftır; üstüne yalnızca dövüşçülerin gölgesi düşer.
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 9).rotateX(-Math.PI / 2),
    new THREE.ShadowMaterial({ opacity: info.shadow }),
  );
  floor.position.y = 0.002;
  floor.receiveShadow = true;
  root.add(view, floor);

  const [width, height] = info.envSize;
  const light = new THREE.DataTexture(decodeLight(info.env, info.envSize), width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  light.mapping = THREE.EquirectangularReflectionMapping;
  light.magFilter = light.minFilter = THREE.LinearFilter;
  light.needsUpdate = true;
  const darken = (amount: number) => void view.material.color.setScalar(1 - amount);
  return { root, light, info, darken };
}
