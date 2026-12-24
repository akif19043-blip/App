/**
 * The land: ground, coast and sea, forests and peaks, and the clouds that hide
 * whatever has not been explored.
 *
 * What the player knows changes all the time while the land itself never does.
 * So the shapes are built once, and each tile's state (uncovered? in sight?)
 * lives in a tiny texture with one pixel per tile. Every material here reads
 * it in the vertex shader, which makes lifting the fog a matter of writing a
 * few bytes: ground clears, clouds part and trees grow together.
 */

import * as THREE from '../vendor/three/three.module.min.js';
import { DIRS } from './hex.js';
import { compose, put } from './pack.js';

const SQRT3 = Math.sqrt(3);
const MARGIN = 3; // rings of cloud around the world
const FINE = 6; // ground triangles along a hex edge
export const WATER_LEVEL = -0.11;

const hash = (a, b) => {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const ease = (t) => t * t * (3 - 2 * t);
const clamp = (x) => Math.min(1, Math.max(0, x));

// ------------------------------------------------------------- noise image

/** A small tiling picture: broad noise, fine noise, cell edges, speckle. */
function noiseTexture() {
  const N = 128;
  const lattice = (size, seed) => {
    const v = Array.from({ length: size * size }, (_, i) => hash(i, seed));
    return (x, y) => {
      const gx = (x / N) * size;
      const gy = (y / N) * size;
      const ix = Math.floor(gx);
      const iy = Math.floor(gy);
      const fx = ease(gx - ix);
      const fy = ease(gy - iy);
      const at = (a, b) => v[((iy + b) % size) * size + ((ix + a) % size)];
      return (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy;
    };
  };
  const broad = [lattice(4, 1), lattice(8, 2), lattice(16, 3)];
  const fine = [lattice(16, 4), lattice(32, 5), lattice(64, 6)];
  const C = 9;
  const seeds = Array.from({ length: C * C }, (_, i) => [hash(i, 7), hash(i, 8)]);
  const data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y += 1) {
    for (let x = 0; x < N; x += 1) {
      const mix = (l) => l[0](x, y) * 0.55 + l[1](x, y) * 0.3 + l[2](x, y) * 0.15;
      const cx = (x / N) * C;
      const cy = (y / N) * C;
      let near = 9;
      let next = 9;
      for (let b = -1; b <= 1; b += 1) {
        for (let a = -1; a <= 1; a += 1) {
          const ix = Math.floor(cx) + a;
          const iy = Math.floor(cy) + b;
          const [sx, sy] = seeds[((iy + C) % C) * C + ((ix + C) % C)];
          const d = Math.hypot(ix + sx - cx, iy + sy - cy);
          if (d < near) { next = near; near = d; } else if (d < next) next = d;
        }
      }
      data.set([mix(broad) * 255, mix(fine) * 255, clamp(next - near) * 255, hash(x, y + 200) * 255], (y * N + x) * 4);
    }
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

// ----------------------------------------------------------------- shaders

const TONES = {
  grassLit: '#a4d256', grassLow: '#7fbd48', grassDry: '#cfd76a', moss: '#5c9a43', rock: '#a99d92', rockLow: '#83797a', tilled: '#c69a4c',
  sand: '#f6deaa', wet: '#d2ab72', shallow: '#74e0d2', sea: '#2fa9d0', deep: '#2168b0', foam: '#fbfffc',
  cloudLit: '#fff6ea', cloudLow: '#d8c6e2', cloudDeep: '#a08cc4',
};
const linear = (hex) => {
  const c = new THREE.Color(hex);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};
const toneCode = Object.entries(TONES).map(([k, v]) => `const vec3 ${k} = ${linear(v)};`).join('\n');

const LOOKUP = `
uniform highp sampler2D tileMap;
uniform float tileSpan;
vec2 tileState(float cell) {
  ivec2 at = ivec2(int(mod(cell, tileSpan) + 0.5), int(floor(cell / tileSpan + 0.0001)));
  return texelFetch(tileMap, at, 0).rg;
}`;

/** Seen before, not in sight now: a cool, faded memory of the place. */
const MEMORY = `
vec3 remembered(vec3 c) {
  float grey = dot(c, vec3(0.30, 0.55, 0.15));
  return mix(vec3(grey), c, 0.5) * vec3(0.52, 0.52, 0.66) + vec3(0.012, 0.010, 0.030);
}`;

export class Land {
  /**
   * tiles: the state's tile list. towns: tiles kept clear for cities.
   * farms: whether fields and mills surround them.
   */
  constructor(grid, tiles, towns = [], { farms = true } = {}) {
    this.grid = grid;
    this.tiles = tiles;
    this.towns = new Set(towns);
    this.farms = farms;
    this.group = new THREE.Group();
    this.span = grid.W + MARGIN * 2;
    this.state = new Uint8Array(this.span * this.span * 4);
    this.tileMap = new THREE.DataTexture(this.state, this.span, this.span, THREE.RGBAFormat);
    this.tileMap.needsUpdate = true;
    this.uniforms = {
      tileMap: { value: this.tileMap }, tileSpan: { value: this.span },
      noiseMap: { value: (noise ??= noiseTexture()) }, time: { value: 0 },
    };
    this.disposables = [this.tileMap];
    this.buildGround();
    this.buildScenery();
    this.buildClouds();
  }

  /** Pixel number of an axial coordinate, which may lie outside the world. */
  cellAt(q, r) {
    const o = this.grid.R + MARGIN;
    return (r + o) * this.span + (q + o);
  }

  cellOf(i) { const { q, r } = this.grid.at(i); return this.cellAt(q, r); }

  heightOf(i) { return this.tiles[i].t === 'water' ? WATER_LEVEL : 0; }

  /** open: 0 under cloud to 1 uncovered. lit: 0 remembered to 1 in sight. */
  set(i, open, lit) {
    const at = this.cellOf(i) * 4;
    const a = Math.round(open * 255);
    const b = Math.round(lit * 255);
    if (this.state[at] === a && this.state[at + 1] === b) return false;
    if (this.clouds && a !== this.state[at]) this.clouds.stale = true;
    this.state[at] = a;
    this.state[at + 1] = b;
    this.tileMap.needsUpdate = true;
    return true;
  }

  // --------------------------------------------------------------- ground

  /** Terrain of any axial position; the sea of cloud borrows its neighbour's. */
  typeAt(q, r) {
    const { grid } = this;
    if (grid.has(q, r)) return this.tiles[grid.index(q, r)].t;
    const kinds = DIRS.filter(([a, b]) => grid.has(q + a, r + b)).map(([a, b]) => this.tiles[grid.index(q + a, r + b)].t);
    return kinds.includes('water') || !kinds.length ? 'water' : 'plain';
  }

  buildGround() {
    const { grid } = this;
    // How far out to sea each water tile lies, for the colour of the deep.
    const depth = new Map(grid.cells.filter((i) => this.tiles[i].t === 'water').map((i) => [i,
      grid.near[i].every((n) => this.tiles[n].t === 'water') ? 1 : 0.35]));
    this.fields = this.farms ? this.pickFields() : new Map();
    const around = new Map();
    const site = (q, r) => {
      const key = this.cellAt(q, r);
      if (!around.has(key)) {
        const i = grid.has(q, r) ? grid.index(q, r) : -1;
        const t = this.typeAt(q, r);
        around.set(key, {
          x: SQRT3 * (q + r / 2), z: 1.5 * r, water: t === 'water' ? 1 : 0, wood: t === 'forest' ? 1 : 0, rock: t === 'mountain' ? 1 : 0,
          // Above 1 the tone means ploughed earth.
          tone: t === 'water' ? depth.get(i) ?? 1 : i < 0 ? 0.5 : this.fields.has(i) ? 3 : this.tiles[i].shade, key,
        });
      }
      return around.get(key);
    };
    const nearby = (x, z) => {
      const r0 = Math.round(z / 1.5);
      const q0 = Math.round(x / SQRT3 - z / 3);
      const out = [];
      for (let r = r0 - 1; r <= r0 + 1; r += 1) for (let q = q0 - 1; q <= q0 + 1; q += 1) out.push(site(q, r));
      return out;
    };
    const ripple = (x, z) => Math.sin(x * 2.7 + z * 1.3) * 0.5 + Math.sin(x * -1.9 + z * 3.4 + 1.7) * 0.5;
    /** Blend of what surrounds a point, wide enough to round off hex corners. */
    const field = (x, z) => {
      const wx = x + ripple(x, z) * 0.07;
      const wz = z + ripple(z + 4.1, x - 2.2) * 0.07;
      let sum = 0;
      const f = { water: 0, wood: 0, rock: 0, tone: 0 };
      for (const s of nearby(x, z)) {
        const d = ((wx - s.x) ** 2 + (wz - s.z) ** 2) / 2.3;
        if (d >= 1) continue;
        const w = (1 - d) ** 3;
        sum += w;
        f.water += w * s.water; f.wood += w * s.wood; f.rock += w * s.rock; f.tone += w * s.tone;
      }
      for (const k of Object.keys(f)) f[k] /= sum;
      return f;
    };
    const height = (x, z, f = field(x, z)) => {
      const bank = ease(clamp((f.water - 0.36) / 0.16));
      const roll = ripple(x * 0.8, z * 0.8) * 0.012 * (1 - bank);
      return roll + ease(clamp((f.rock - 0.45) / 0.5)) * 0.07 + bank * WATER_LEVEL;
    };

    const ring = [];
    for (let q = -grid.R - 1; q <= grid.R + 1; q += 1) {
      for (let r = -grid.R - 1; r <= grid.R + 1; r += 1) {
        if (Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) <= grid.R + 1) ring.push([q, r]);
      }
    }
    const perHex = 1 + 3 * FINE * (FINE + 1);
    const total = ring.length * perHex;
    const pos = new Float32Array(total * 3);
    const nrm = new Float32Array(total * 3);
    const cells = new Float32Array(total * 3);
    const shares = new Float32Array(total * 3);
    const soil = new Float32Array(total * 4);
    const rim = new Float32Array(total);
    const tri = new Uint32Array(ring.length * 6 * FINE * FINE * 3);
    const corner = Array.from({ length: 6 }, (_, k) => {
      const a = ((k * 60 + 30) * Math.PI) / 180;
      return [Math.cos(a), Math.sin(a)];
    });
    let v = 0;
    let t = 0;
    for (const [q, r] of ring) {
      const home = site(q, r);
      const first = v;
      const start = (k) => (k === 0 ? 0 : 1 + 3 * k * (k - 1));
      for (let k = 0; k <= FINE; k += 1) {
        for (let j = 0; j < Math.max(1, 6 * k); j += 1) {
          const side = k ? Math.floor(j / k) : 0;
          const f = k ? (j % k) / k : 0;
          const [ax, az] = corner[side];
          const [bx, bz] = corner[(side + 1) % 6];
          const x = home.x + (ax * (1 - f) + bx * f) * (k / FINE);
          const z = home.z + (az * (1 - f) + bz * f) * (k / FINE);
          const here = field(x, z);
          const y = height(x, z, here);
          pos.set([x, y, z], v * 3);
          const e = 0.06;
          const nx = (y - height(x + e, z)) / e;
          const nz = (y - height(x, z + e)) / e;
          const n = Math.hypot(nx, 1, nz);
          nrm.set([nx / n, 1 / n, nz / n], v * 3);
          soil.set([here.water, here.wood, here.rock, here.tone], v * 4);
          rim[v] = 1 - k / FINE;
          // The three nearest centres enclose the point: blend tile states over them.
          const three = nearby(x, z).map((s) => [s, (s.x - x) ** 2 + (s.z - z) ** 2]).sort((a, b) => a[1] - b[1]).slice(0, 3).map((p) => p[0]);
          const [a, b, c] = three;
          const det = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z);
          const wa = clamp(((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / det);
          const wb = clamp(((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / det);
          cells.set([a.key, b.key, c.key], v * 3);
          shares.set(k ? [wa, wb, clamp(1 - wa - wb)] : [1, 0, 0], v * 3); // a centre is all its own
          v += 1;
        }
      }
      for (let k = 1; k <= FINE; k += 1) {
        const outer = first + start(k);
        const inner = first + start(k - 1);
        const no = 6 * k;
        const ni = Math.max(1, 6 * (k - 1));
        for (let side = 0; side < 6; side += 1) {
          for (let j = 0; j < k; j += 1) {
            const o0 = outer + ((side * k + j) % no);
            const o1 = outer + ((side * k + j + 1) % no);
            const i0 = inner + (k === 1 ? 0 : (side * (k - 1) + j) % ni);
            tri[t] = i0; tri[t + 1] = o1; tri[t + 2] = o0; t += 3;
            if (j < k - 1) {
              const i1 = inner + ((side * (k - 1) + j + 1) % ni);
              tri[t] = i0; tri[t + 1] = i1; tri[t + 2] = o1; t += 3;
            }
          }
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    g.setAttribute('cells', new THREE.BufferAttribute(cells, 3));
    g.setAttribute('shares', new THREE.BufferAttribute(shares, 3));
    g.setAttribute('soil', new THREE.BufferAttribute(soil, 4));
    g.setAttribute('rim', new THREE.BufferAttribute(rim, 1));
    g.setIndex(new THREE.BufferAttribute(tri.slice(0, t), 1));
    const material = new THREE.MeshLambertMaterial();
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          ${LOOKUP}
          attribute vec3 cells; attribute vec3 shares; attribute vec4 soil; attribute float rim;
          varying vec2 vPlace; varying vec4 vSoil; varying vec2 vKnown; varying float vRim;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vPlace = position.xz; vSoil = soil; vRim = rim;
          vKnown = tileState(cells.x) * shares.x + tileState(cells.y) * shares.y + tileState(cells.z) * shares.z;
          transformed.y *= smoothstep(0.3, 0.8, vKnown.x);`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform sampler2D noiseMap; uniform float time;
          varying vec2 vPlace; varying vec4 vSoil; varying vec2 vKnown; varying float vRim;
          ${toneCode}
          ${MEMORY}`)
        .replace('#include <color_fragment>', GROUND_PAINT);
    };
    const mesh = new THREE.Mesh(g, material);
    mesh.receiveShadow = true;
    this.group.add(mesh);
    this.disposables.push(g, material);

    // Beyond the last ring there is only cloud, all the way to the horizon.
    const far = new THREE.MeshLambertMaterial();
    far.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPlace;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = vec2(position.x, -position.y);');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
          uniform sampler2D noiseMap; uniform float time; varying vec2 vPlace; ${toneCode}`)
        .replace('#include <color_fragment>', `
          float billow = texture2D(noiseMap, vPlace * 0.045 + vec2(time * 0.0016, 0.0)).r;
          diffuseColor.rgb = mix(cloudDeep, cloudLow, smoothstep(0.3, 0.7, billow));`);
    };
    const sky = new THREE.Mesh(new THREE.CircleGeometry(90, 40), far);
    sky.rotation.x = -Math.PI / 2;
    sky.position.y = -0.16;
    this.group.add(sky);
    this.disposables.push(sky.geometry, far);
  }

  // -------------------------------------------------------------- scenery

  /** Lambert with vertex colours that grows, sways and fades with its tile. */
  sceneryMaterial() {
    const vertex = (shader, depthOnly) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          ${LOOKUP}
          uniform float time;
          attribute float cell; attribute float sway;
          ${depthOnly ? '' : 'varying float vLit;'}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec2 known = tileState(cell);
          float grow = smoothstep(0.45, 1.0, known.x);
          grow *= 1.0 + 0.25 * sin(grow * 3.14159);
          transformed *= grow;
          ${depthOnly ? '' : `
          vec2 stand = instanceMatrix[3].xz;
          float gust = sin(time * 1.5 + stand.x * 0.7 + stand.y * 0.4) + 0.5 * sin(time * 2.9 + stand.x * 1.7);
          transformed.xz += sway * gust * vec2(0.035, 0.014);
          vLit = known.y;`}`);
    };
    const material = new THREE.MeshLambertMaterial({ vertexColors: true });
    material.onBeforeCompile = (shader) => {
      vertex(shader, false);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying float vLit;\n${MEMORY}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          diffuseColor.rgb = mix(remembered(diffuseColor.rgb), diffuseColor.rgb, vLit);`);
    };
    material.customProgramCacheKey = () => 'scenery';
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    depth.onBeforeCompile = (shader) => vertex(shader, true);
    depth.customProgramCacheKey = () => 'scenery-depth';
    this.disposables.push(material, depth);
    return { material, depth };
  }

  /** Many copies of one shape: items are { i, x, y, z, turn, scale, color }. */
  plant(geometry, items, { shadow = true } = {}) {
    this.look ??= this.sceneryMaterial();
    const g = geometry.clone();
    g.setAttribute('cell', new THREE.InstancedBufferAttribute(Float32Array.from(items, (o) => this.cellOf(o.i)), 1));
    const mesh = new THREE.InstancedMesh(g, this.look.material, items.length);
    items.forEach((o, k) => {
      mesh.setMatrixAt(k, put(o.x, o.y ?? 0, o.z, o.turn ?? 0, o.scale ?? 1));
      mesh.setColorAt(k, tint.set(o.color ?? '#ffffff'));
    });
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.customDepthMaterial = this.look.depth;
    this.group.add(mesh);
    this.disposables.push(g, mesh);
    return mesh;
  }

  buildScenery() {
    const { grid, tiles } = this;
    const sets = {};
    const add = (kind, item) => (sets[kind] ??= []).push(item);
    const { fields } = this;
    for (const i of grid.cells) {
      const { x, z } = grid.center(i);
      const { t, ruin } = tiles[i];
      const roll = (k) => hash(i, k);
      const y = this.heightOf(i);
      const place = (kind, dx, dz, more = {}) => add(kind, { i, x: x + dx, y, z: z + dz, turn: roll(kind.length + dx * 9) * 6.28, ...more });
      if (ruin) { place('ruin', 0, -0.16, { turn: roll(2) * 6, scale: 0.8 }); place('rock_b', 0.55, 0.3, { scale: 1.1 }); continue; }
      if (this.towns.has(i)) continue;
      if (fields.has(i)) {
        this.sow(i, roll(3) * 0.8 - 0.4, place, fields.get(i) === 'mill');
        continue;
      }
      if (t === 'forest') {
        // Trees all round, thickest at the back, with room for a unit inside.
        const leafy = roll(4) > 0.62;
        for (let k = 0; k < 9; k += 1) {
          const a = (k / 9) * Math.PI * 2 + roll(k + 10) * 0.45;
          const d = 0.56 + roll(k + 20) * 0.2;
          const front = Math.cos(a) > 0.45;
          const kind = (roll(k + 30) > 0.72) !== leafy ? 'oak' : 'pine';
          place(kind, Math.sin(a) * d * 1.02, Math.cos(a) * d, {
            scale: (front ? 0.46 : 0.82) * (0.8 + roll(k + 40) * 0.45),
            color: LEAVES[kind][Math.floor(roll(k + 60) * LEAVES[kind].length)],
          });
        }
      } else if (t === 'mountain') {
        const kind = ['crag_a', 'crag_b', 'crag_c'][Math.floor(roll(2) * 3)];
        place(kind, 0, -0.17, { turn: Math.floor(roll(3) * 6) * (Math.PI / 3), scale: [0.8, 0.82 + roll(5) * 0.2, 0.74] });
        place('rock_b', -0.5, 0.55, { scale: 1.2 });
        place('rock_a', 0.62, 0.42, { scale: 1.2 });
      } else if (t === 'plain') {
        for (let k = 0; k < 5; k += 1) {
          if (roll(k + 4) > 0.66) continue;
          const a = roll(k + 70) * Math.PI * 2;
          const d = 0.3 + roll(k + 80) * 0.48;
          const bloom = roll(k + 90) > 0.62;
          place(bloom ? 'bloom' : 'tuft', Math.sin(a) * d, Math.cos(a) * d, {
            scale: 0.8 + roll(k + 95) * 0.6, color: bloom ? BLOOMS[Math.floor(roll(k + 33) * BLOOMS.length)] : '#ffffff',
          });
        }
        if (roll(8) > 0.8) place('rock_a', 0.52, -0.3);
        if (roll(12) > 0.8) place('oak', -0.55, -0.36, { scale: 0.72, color: LEAVES.oak[Math.floor(roll(13) * LEAVES.oak.length)] });
        if (roll(14) > 0.88) place('pine', 0.56, -0.44, { scale: 0.75, color: LEAVES.pine[0] });
      } else {
        const coast = grid.near[i].some((n) => tiles[n].t !== 'water');
        if (coast && roll(8) > 0.5) for (let k = 0; k < 4; k += 1) place('lily', roll(k + 40) * 0.8 - 0.4, roll(k + 50) * 0.8 - 0.4, { scale: 1.2 + roll(k + 55) });
        if (roll(9) > 0.8) { place('rock_c', 0.2, -0.15, { scale: 1.7 }); place('rock_a', 0.42, 0.02, { scale: 1.2 }); }
      }
    }
    for (const [kind, items] of Object.entries(sets)) this.plant(shapeOf(kind), items, { shadow: !['tuft', 'bloom', 'lily', 'wheat'].includes(kind) });
  }

  /** Rows of wheat across a tile, behind a windmill if it has one. */
  sow(i, turn, place, mill) {
    if (mill) place('mill', 0.05, -0.38, { turn: -0.35, scale: 0.78 });
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    for (let row = -3; row <= 3; row += 1) {
      for (let k = -4; k <= 4; k += 1) {
        const u = row * 0.2;
        const v = k * 0.155 + (row % 2) * 0.07;
        const x = u * c - v * s;
        const z = u * s + v * c;
        // Inside the hex with a margin, and not where the mill or a unit stands.
        if (Math.max(Math.abs(x), Math.abs(x) * 0.5 + Math.abs(z) * 0.866) > 0.7) continue;
        if (mill && Math.hypot(x - 0.05, z + 0.38) < 0.42) continue;
        place('wheat', x, z, { turn: k + row * 2.1, scale: 0.85 + hash(i, row * 9 + k) * 0.3 });
      }
    }
  }

  /** Farmland beside some of the towns: a field, and a mill for the largest. */
  pickFields() {
    const out = new Map();
    let k = 0;
    for (const town of this.towns) {
      const free = this.grid.near[town].filter((n) => this.tiles[n].t === 'plain' && !this.tiles[n].ruin && !out.has(n));
      free.sort((a, b) => hash(a, 77) - hash(b, 77));
      if (free.length > 2 && k % 3 !== 2) out.set(free[0], k % 3 ? 'grain' : 'mill');
      k += 1;
    }
    return out;
  }

  // --------------------------------------------------------------- clouds

  buildClouds() {
    const { grid } = this;
    const span = grid.R + MARGIN;
    const items = [];
    for (let q = -span; q <= span; q += 1) {
      for (let r = -span; r <= span; r += 1) {
        if (Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) > span) continue;
        const inside = grid.has(q, r);
        const seed = this.cellAt(q, r);
        const x = SQRT3 * (q + r / 2);
        const z = 1.5 * r;
        // One heap covers the tile; now and then a second rises behind it.
        const more = hash(seed, 5) > 0.8 ? 2 : 1;
        for (let k = 0; k < more; k += 1) {
          const s = (inside ? 0.9 : 1.02) + hash(seed, k + 21) * (inside ? 0.16 : 0.42);
          items.push({
            cell: seed, x: x + (hash(seed, k + 1) - 0.5) * 0.4, z: z + (hash(seed, k + 11) - 0.5) * 0.4, turn: hash(seed, k + 41) * 6.28,
            s: s * (k ? 0.8 : 1), tall: (0.62 + hash(seed, k + 31) * 0.6) * (k ? 1.5 : 1),
          });
        }
      }
    }
    const g = heap().clone();
    g.setAttribute('cell', new THREE.InstancedBufferAttribute(Float32Array.from(items, (o) => o.cell), 1));
    const material = new THREE.MeshBasicMaterial();
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          ${LOOKUP}
          uniform float time; attribute float cell; varying vec3 vFace; varying vec3 vSpot;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float cover = 1.0 - smoothstep(0.0, 0.72, tileState(cell).x);
          vec2 stand = instanceMatrix[3].xz;
          float breath = sin(time * 0.5 + stand.x * 1.3 + stand.y * 2.1);
          transformed *= cover * (1.0 + breath * 0.03);
          transformed.y += (1.0 - cover) * 0.9;
          vFace = mat3(instanceMatrix) * normal;
          vSpot = (instanceMatrix * vec4(transformed, 1.0)).xyz;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform sampler2D noiseMap; uniform float time;
          varying vec3 vFace; varying vec3 vSpot; ${toneCode}`)
        // Painted by hand: sun from the left, violet where heaps sink together,
        // and no hard terminator, which is what makes a ball look like a stone.
        .replace('#include <color_fragment>', `
          vec3 n = normalize(vFace);
          float sun = 0.5 + 0.5 * dot(n, normalize(vec3(-0.55, 0.62, 0.42)));
          float high = smoothstep(0.02, 0.62, vSpot.y);
          float wisp = texture2D(noiseMap, vSpot.xz * 0.16 + vec2(time * 0.004, vSpot.y * 0.2)).r - 0.5;
          float light = sun * 0.66 + high * 0.34 + wisp * 0.5;
          diffuseColor.rgb = mix(cloudDeep, cloudLow, smoothstep(0.22, 0.6, light));
          diffuseColor.rgb = mix(diffuseColor.rgb, cloudLit, smoothstep(0.56, 1.02, light));`);
    };
    const mesh = new THREE.InstancedMesh(g, material, items.length);
    mesh.frustumCulled = false;
    this.group.add(mesh);
    this.disposables.push(g, material, mesh);
    this.clouds = { mesh, items, stale: true };
  }

  /** Clouds that have parted for good are no longer worth drawing. */
  gatherClouds() {
    const { mesh, items } = this.clouds;
    const { cell } = mesh.geometry.attributes;
    let n = 0;
    for (const o of items) {
      if (this.state[o.cell * 4] === 255) continue;
      mesh.setMatrixAt(n, put(o.x, -0.1, o.z, o.turn, [o.s, o.s * o.tall, o.s]));
      cell.setX(n, o.cell);
      n += 1;
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    cell.needsUpdate = true;
    this.clouds.stale = false;
  }

  step(time) {
    this.uniforms.time.value = time;
    if (this.clouds.stale) this.gatherClouds();
  }

  dispose() {
    this.group.removeFromParent();
    for (const d of this.disposables) d.dispose();
  }
}
let noise = null;
const tint = new THREE.Color();

const GROUND_PAINT = `
  float broad = texture2D(noiseMap, vPlace * 0.083).r;
  float patchy = texture2D(noiseMap, vPlace * 0.21 + 0.37).g;
  float grain = texture2D(noiseMap, vPlace * 0.9).g;
  float speck = texture2D(noiseMap, vPlace * 2.1).a;

  // Meadow in two greens with sun-dried patches, then moss and bare rock.
  float lush = smoothstep(0.34, 0.66, broad + (min(vSoil.w, 1.0) - 0.5) * 0.22);
  vec3 c = mix(grassLow, grassLit, lush);
  c = mix(c, grassDry, smoothstep(0.58, 0.72, patchy) * 0.5);
  c *= 0.94 + 0.12 * smoothstep(0.4, 0.6, grain);
  float rough = (patchy - 0.5) * 0.35 + (grain - 0.5) * 0.12;
  c = mix(c, moss * (0.92 + 0.2 * smoothstep(0.45, 0.6, grain)), smoothstep(0.34, 0.6, vSoil.y + rough));
  c = mix(c, mix(rockLow, rock, smoothstep(0.35, 0.62, grain)), smoothstep(0.36, 0.58, vSoil.z + rough));
  c = mix(c, tilled * (0.88 + 0.24 * grain), smoothstep(1.55, 2.0, vSoil.w + rough * 1.5));
  // A faint seam keeps the tiles countable without drawing a grid.
  float seam = 1.0 - smoothstep(0.012, 0.05, vRim);
  c *= 1.0 - 0.17 * seam;

  // Shore: dry sand, wet sand, then the water with its foam.
  float shore = vSoil.x + (patchy - 0.5) * 0.06;
  c = mix(c, sand * (0.96 + 0.08 * speck), smoothstep(0.285, 0.325, shore));
  c = mix(c, wet, smoothstep(0.42, 0.455, shore));
  float out_ = max(0.0, (shore - 0.47) / 0.53);
  float isWater = smoothstep(0.468, 0.478, shore);
  if (isWater > 0.0) {
    vec3 w = mix(shallow, sea, smoothstep(0.05, 0.62, out_));
    w = mix(w, deep, smoothstep(0.55, 1.0, vSoil.w) * smoothstep(0.55, 1.0, out_) * 0.85);
    float webA = texture2D(noiseMap, vPlace * 0.26 + time * vec2(0.010, 0.006)).b;
    float webB = texture2D(noiseMap, vPlace * 0.31 - time * vec2(0.007, 0.009) + 0.5).b;
    float web = 1.0 - smoothstep(0.02, 0.16, min(webA, webB) + 0.03);
    w += web * mix(0.16, 0.05, smoothstep(0.1, 0.7, out_));
    float reach = sin(time * 0.9 + broad * 14.0) * 0.022;
    float foamy = 1.0 - smoothstep(0.045, 0.075, out_ + reach + (grain - 0.5) * 0.08);
    float roller = sin(out_ * 26.0 - time * 1.1 + patchy * 7.0);
    foamy = max(foamy, smoothstep(0.86, 0.97, roller + (grain - 0.5) * 0.5) * (1.0 - smoothstep(0.12, 0.42, out_)) * 0.8);
    float glint = texture2D(noiseMap, vPlace * vec2(0.9, 1.7) + time * vec2(0.016, -0.012)).g * texture2D(noiseMap, vPlace * vec2(0.7, 1.4) - time * 0.013).g;
    w = mix(w + smoothstep(0.40, 0.46, glint) * vec3(0.30, 0.34, 0.32), foam, foamy);
    w *= 1.0 - 0.06 * seam;
    c = mix(c, w, isWater);
  }

  // Shadows of clouds that pass overhead.
  float drift = texture2D(noiseMap, vPlace * 0.028 + time * vec2(0.0042, 0.0026)).r;
  c *= 1.0 - 0.17 * smoothstep(0.52, 0.68, drift);

  float inSight = smoothstep(0.32, 0.68, vKnown.y);
  c = mix(remembered(c), c, inSight);
  float open_ = smoothstep(0.34, 0.72, vKnown.x + (patchy - 0.5) * 0.22);
  float billow = texture2D(noiseMap, vPlace * 0.09 + vec2(time * 0.003, 0.0)).r;
  c = mix(mix(cloudDeep, cloudLow, smoothstep(0.3, 0.7, billow)), c, open_);
  diffuseColor.rgb = c;
`;

const LEAVES = {
  pine: ['#ffffff', '#d6f0c8', '#e8ffd0', '#bfe0c0'],
  oak: ['#f2ffb8', '#ffffff', '#d8f59a', '#ffe08a'],
};
const BLOOMS = ['#ffffff', '#ffe36b', '#ff9fb0', '#c9b0ff'];
const PAINT = {
  crag: { '2,2': '#cfc4c0 #6b6072', '0,2': '#ffffff #c9d6ee' },
  pine: { '1,2': '#5fbf62 #1f6b4c', '6,0': '#8a5a3c #55341f' },
  oak: { '1,2': '#a9d94f #4f9a3c', '6,0': '#8a5a3c #55341f' },
  ruin: { '6,1': '#cfc6b8 #7d7580', '7,1': '#a59a90 #5d5562', '2,0': '#d8d0c4 #847c86' },
  mill: { '0,3': '#f0d79a #b8864a' },
  rock: { '2,2': '#d8cfcb #857a86' },
};
const shapes = new Map();
/** Shared geometry of one kind of scenery. */
function shapeOf(kind) {
  if (!shapes.has(kind)) {
    const family = kind.split('_')[0];
    const loose = { pine: 0.9, oak: 0.8 }[kind] ?? 0;
    shapes.set(kind, SPRIGS[kind] ? sprig(kind)
      : compose([{ part: kind, paint: PAINT[family], sway: loose }]));
  }
  return shapes.get(kind);
}

const SPRIGS = {
  tuft: { root: '#5c9a3c', tip: '#c3e06a', blades: 6, width: 0.017, height: 0.13, lean: 0.05 },
  wheat: { root: '#c98f35', tip: '#ffe08a', blades: 5, width: 0.024, height: 0.2, lean: 0.045 },
  bloom: { root: '#ffffff', tip: '#ffffff', heads: 3 },
};
/** Grass, wheat or small flower heads, in a handful of triangles each. */
function sprig(kind) {
  const { root, tip, blades = 0, heads = 0, width, height, lean } = SPRIGS[kind];
  const pos = [];
  const nrm = [];
  const col = [];
  const sway = [];
  const low = new THREE.Color(root);
  const high = new THREE.Color(tip);
  for (let k = 0; k < heads; k += 1) {
    const a = (k / heads) * Math.PI * 2 + 0.4;
    const x = Math.sin(a) * 0.09;
    const z = Math.cos(a) * 0.09;
    const y = 0.075 + k * 0.012;
    for (let e = 0; e < 5; e += 1) {
      const p = (e / 5) * Math.PI * 2;
      const q = ((e + 1) / 5) * Math.PI * 2;
      pos.push(x, y + 0.012, z, x + Math.sin(p) * 0.036, y, z + Math.cos(p) * 0.036, x + Math.sin(q) * 0.036, y, z + Math.cos(q) * 0.036);
      for (let m = 0; m < 3; m += 1) { nrm.push(0, 1, 0); col.push(high.r, high.g, high.b); sway.push(y * 1.4); }
    }
  }
  for (let k = 0; k < blades; k += 1) {
    const a = (k / blades) * Math.PI * 2 + 0.4;
    const x = Math.sin(a) * 0.035;
    const z = Math.cos(a) * 0.035;
    const h = height * (1 + (k % 3) * 0.26);
    const out = lean + (k % 2) * 0.03;
    pos.push(x - Math.cos(a) * width, 0, z + Math.sin(a) * width, x + Math.cos(a) * width, 0, z - Math.sin(a) * width,
      x + Math.sin(a) * out, h, z + Math.cos(a) * out);
    nrm.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    col.push(low.r, low.g, low.b, low.r, low.g, low.b, high.r, high.g, high.b);
    sway.push(0, 0, h * 1.6);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('sway', new THREE.Float32BufferAttribute(sway, 1));
  return g;
}

let lump = null;
/** A heap of cloud: billows of several sizes grown into one another. */
function heap() {
  if (lump) return lump;
  const ball = new THREE.IcosahedronGeometry(1, 1);
  const p = ball.attributes.position;
  const pos = [];
  const nrm = [];
  // x, y, z, radius: a broad skirt, then a crown off to one side.
  const billows = [
    [0, 0.18, 0, 0.74], [0.62, 0.08, 0.16, 0.5], [-0.58, 0.1, 0.3, 0.52], [-0.3, 0.1, -0.62, 0.5], [0.42, 0.08, -0.56, 0.46],
    [0.16, 0.06, 0.66, 0.48], [-0.16, 0.56, -0.1, 0.5], [0.3, 0.46, 0.12, 0.36],
  ];
  const v = new THREE.Vector3();
  billows.forEach(([x, y, z, r], b) => {
    const others = billows.filter((_, k) => k !== b);
    for (let i = 0; i < p.count; i += 3) {
      const tri = [0, 1, 2].map((k) => v.fromBufferAttribute(p, i + k).clone().applyAxisAngle(UP, b * 1.3));
      const at = tri.map((t) => [x + t.x * r, y + t.y * r, z + t.z * r]);
      // Skip what is underground or swallowed by a neighbouring billow.
      if (at.every((c) => c[1] < 0)) continue;
      if (others.some(([ox, oy, oz, or]) => at.every((c) => Math.hypot(c[0] - ox, c[1] - oy, c[2] - oz) < or * 0.94))) continue;
      at.forEach((c, k) => { pos.push(...c); nrm.push(tri[k].x, tri[k].y, tri[k].z); });
    }
  });
  lump = new THREE.BufferGeometry();
  lump.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  lump.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  return lump;
}
const UP = new THREE.Vector3(0, 1, 0);
