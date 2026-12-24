/**
 * The model pack: reads assets/models.bin and turns its parts into geometry.
 *
 * A part stores which colour swatch each vertex uses rather than a colour, so
 * the same soldier can be painted for any kingdom. `compose` paints a list of
 * parts and bakes them into one geometry, which is one draw call.
 * The file is made by tools/models/build.py.
 */

import * as THREE from '../vendor/three/three.module.min.js';

let head = null;
let bytes = null;
let offset = 0;
const decoded = new Map();

export async function loadPack(url = 'assets/models.bin') {
  if (head) return;
  const reply = await fetch(url);
  if (!reply.ok) throw new Error(`${url}: ${reply.status}`);
  const buffer = await reply.arrayBuffer();
  const view = new DataView(buffer);
  if (view.getUint32(0) !== 0x454a4452) throw new Error('Model paketi okunamadı');
  const length = view.getUint32(4, true);
  bytes = buffer;
  offset = 8 + length;
  head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, length)));
}

const slice = (Type, at, count) => new Type(bytes, offset + at, count);

/** One part, unpacked to plain arrays. */
function part(name) {
  if (decoded.has(name)) return decoded.get(name);
  const p = head.parts[name];
  if (!p) throw new Error(`Paket parçası yok: ${name}`);
  const packed = slice(Int16Array, p.pos, p.v * 3);
  const pos = Float32Array.from(packed, (x) => (x / 32767) * p.size);
  const folded = slice(Int8Array, p.nrm, p.v * 2);
  const nrm = new Float32Array(p.v * 3);
  for (let i = 0; i < p.v; i += 1) {
    let x = folded[i * 2] / 127;
    let y = folded[i * 2 + 1] / 127;
    const z = 1 - Math.abs(x) - Math.abs(y);
    if (z < 0) {
      const t = x;
      x = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1);
      y = (1 - Math.abs(t)) * (y >= 0 ? 1 : -1);
    }
    const n = Math.hypot(x, y, z) || 1;
    nrm.set([x / n, y / n, z / n], i * 3);
  }
  const out = {
    count: p.v, pos, nrm,
    look: slice(Uint8Array, p.look, p.v * 3),
    tri: slice(Uint16Array, p.tri, p.i),
    bone: p.bone === undefined ? null : slice(Uint8Array, p.bone, p.v * 4),
    weight: p.weight === undefined ? null : slice(Uint8Array, p.weight, p.v * 4),
  };
  decoded.set(name, out);
  return out;
}

// ------------------------------------------------------------------ colour

const WARM = new THREE.Color('#fff3c9');
const COOL = new THREE.Color('#2a1244');
const ramps = new Map();

/**
 * Eight steps from lit to shaded. Accepts 'top bottom' or a single colour,
 * whose shadow side then leans violet the way the KayKit swatches do.
 */
function ramp(spec) {
  if (ramps.has(spec)) return ramps.get(spec);
  const [a, b] = spec.split(' ');
  const base = new THREE.Color(a);
  const top = b ? base : base.clone().lerp(WARM, 0.2);
  const low = b ? new THREE.Color(b) : base.clone().lerp(COOL, 0.42);
  const out = Array.from({ length: 8 }, (_, k) => top.clone().lerp(low, k / 7));
  ramps.set(spec, out);
  return out;
}

const original = new Map();
function swatch(id) {
  if (!original.has(id)) original.set(id, head.swatches[id].c.map((c) => new THREE.Color(`#${c}`)));
  return original.get(id);
}

/** Painted light: deep corners go plum rather than black. */
const DEEP = [0.36, 0.25, 0.36];

function paintInto(out, at, p, paint) {
  const chosen = new Map();
  for (let i = 0; i < p.count; i += 1) {
    const id = p.look[i * 3];
    if (!chosen.has(id)) {
      const key = head.swatches[id].k;
      const spec = paint?.[key] ?? paint?.[key.slice(key.indexOf(':') + 1)];
      chosen.set(id, spec ? ramp(spec) : swatch(id));
    }
    const steps = chosen.get(id);
    const t = (p.look[i * 3 + 1] / 255) * 7;
    const k = Math.min(6, Math.floor(t));
    const open = (p.look[i * 3 + 2] / 255) ** 0.75;
    const a = steps[k];
    const b = steps[k + 1];
    const f = t - k;
    out[at + i * 3] = (a.r + (b.r - a.r) * f) * (DEEP[0] + (1 - DEEP[0]) * open);
    out[at + i * 3 + 1] = (a.g + (b.g - a.g) * f) * (DEEP[1] + (1 - DEEP[1]) * open);
    out[at + i * 3 + 2] = (a.b + (b.b - a.b) * f) * (DEEP[2] + (1 - DEEP[2]) * open);
  }
}

// ---------------------------------------------------------------- geometry

const point = new THREE.Vector3();
const straight = new THREE.Matrix3();

/**
 * Bake pieces into one geometry. A piece is { part, paint, at, bones } or a
 * ready { geometry, bones }; `at` places it, `bones` shifts its bone numbers,
 * and `sway` marks how much the wind may move it at a height of one.
 */
export function compose(pieces, { skinned = false } = {}) {
  const list = pieces.map((piece) => {
    if (!piece.geometry) return { ...piece, p: part(piece.part) };
    const g = piece.geometry;
    return {
      ...piece,
      p: {
        count: g.attributes.position.count, pos: g.attributes.position.array, nrm: g.attributes.normal.array,
        color: g.attributes.color.array, tri: g.index ? g.index.array : null,
      },
    };
  });
  const points = list.reduce((n, { p }) => n + p.count, 0);
  const corners = list.reduce((n, { p }) => n + (p.tri ? p.tri.length : p.count), 0);
  const pos = new Float32Array(points * 3);
  const nrm = new Float32Array(points * 3);
  const col = new Float32Array(points * 3);
  const sway = new Float32Array(points);
  const bone = skinned ? new Uint8Array(points * 4) : null;
  const weight = skinned ? new Uint8Array(points * 4) : null;
  const tri = points > 65535 ? new Uint32Array(corners) : new Uint16Array(corners);
  let v = 0;
  let c = 0;
  for (const { p, at, paint, bones = 0, sway: loose = 0 } of list) {
    if (at) {
      straight.getNormalMatrix(at);
      for (let i = 0; i < p.count; i += 1) {
        point.fromArray(p.pos, i * 3).applyMatrix4(at).toArray(pos, (v + i) * 3);
        point.fromArray(p.nrm, i * 3).applyMatrix3(straight).normalize().toArray(nrm, (v + i) * 3);
      }
    } else { pos.set(p.pos, v * 3); nrm.set(p.nrm, v * 3); }
    if (p.color) col.set(p.color, v * 3);
    else paintInto(col, v * 3, p, paint);
    if (loose) for (let i = 0; i < p.count; i += 1) sway[v + i] = Math.max(0, p.pos[i * 3 + 1]) * loose;
    if (skinned) {
      for (let i = 0; i < p.count; i += 1) {
        for (let k = 0; k < 4; k += 1) {
          bone[(v + i) * 4 + k] = (p.bone ? p.bone[i * 4 + k] : 0) + bones;
          weight[(v + i) * 4 + k] = p.weight ? p.weight[i * 4 + k] : k ? 0 : 255;
        }
      }
    }
    if (p.tri) for (let i = 0; i < p.tri.length; i += 1) tri[c + i] = p.tri[i] + v;
    else for (let i = 0; i < p.count; i += 1) tri[c + i] = v + i;
    v += p.count;
    c += p.tri ? p.tri.length : p.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (skinned) {
    g.setAttribute('skinIndex', new THREE.BufferAttribute(bone, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4, true));
  } else g.setAttribute('sway', new THREE.BufferAttribute(sway, 1));
  g.setIndex(new THREE.BufferAttribute(tri, 1));
  return g;
}

/** Shorthand for a placement: position, turn about y, scale (number or xyz). */
export function put(x = 0, y = 0, z = 0, turn = 0, scale = 1) {
  const s = Array.isArray(scale) ? scale : [scale, scale, scale];
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromAxisAngle(UP, turn),
    new THREE.Vector3(...s));
}
const UP = new THREE.Vector3(0, 1, 0);

// ------------------------------------------------------------------- bones

/** Three's animation system reads dots in names as paths. */
export const boneName = (name) => name.replace('.', '_');

/** Fresh bones for a rig, and the inverse of each one's rest pose. */
export function makeBones(rig) {
  const bones = head.rigs[rig].map(([name, , t, r]) => {
    const b = new THREE.Bone();
    b.name = boneName(name);
    b.position.fromArray(t);
    b.quaternion.fromArray(r).normalize();
    return b;
  });
  head.rigs[rig].forEach(([, up], i) => { if (up !== null) bones[up].add(bones[i]); });
  bones[0].updateMatrixWorld(true);
  return { bones, inverses: bones.map((b) => b.matrixWorld.clone().invert()) };
}

const clips = new Map();
/** A recorded clip for the soldiers' skeleton. */
export function recorded(name) {
  if (clips.has(name)) return clips.get(name);
  const { n, len, rot, hips } = head.clips[name];
  const rig = head.rigs.figure;
  const times = Float32Array.from({ length: n }, (_, i) => (i / (n - 1)) * len);
  const all = slice(Int16Array, rot, n * rig.length * 4);
  const tracks = rig.map(([bone], b) => {
    const values = new Float32Array(n * 4);
    for (let f = 0; f < n; f += 1) {
      for (let k = 0; k < 4; k += 1) values[f * 4 + k] = all[(f * rig.length + b) * 4 + k] / 32767;
    }
    return new THREE.QuaternionKeyframeTrack(`${boneName(bone)}.quaternion`, times, values);
  });
  const path = Float32Array.from(slice(Int16Array, hips, n * 3), (x) => x / 8192);
  tracks.push(new THREE.VectorKeyframeTrack('hips.position', times, path));
  const clip = new THREE.AnimationClip(name, len, tracks).optimize();
  clips.set(name, clip);
  return clip;
}

/** A clip from a function: pose(t 0-1) gives { bone: [rx, ry, rz], 'bone@': [x, y, z] }. */
export function invented(name, length, rig, pose, frames = 16) {
  const key = `${name}/${rig}`;
  if (clips.has(key)) return clips.get(key);
  const times = Float32Array.from({ length: frames + 1 }, (_, i) => (i / frames) * length);
  const shots = Array.from(times, (_, i) => pose(i / frames));
  const rest = new Map(head.rigs[rig].map(([bone, , t]) => [bone, t]));
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const tracks = Object.keys(shots[0]).map((k) => {
    if (k.endsWith('@')) {
      const home = rest.get(k.slice(0, -1));
      return new THREE.VectorKeyframeTrack(`${k.slice(0, -1)}.position`, times,
        shots.flatMap((s) => s[k].map((x, a) => x + home[a])));
    }
    return new THREE.QuaternionKeyframeTrack(`${k}.quaternion`, times,
      shots.flatMap((s) => q.setFromEuler(e.set(...s[k])).toArray()));
  });
  const clip = new THREE.AnimationClip(key, length, tracks);
  clips.set(key, clip);
  return clip;
}
