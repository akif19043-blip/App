/**
 * Every figure, castle and tree, built from primitives in code.
 *
 * The look is a painted board-game miniature: chunky proportions, flat facets,
 * and a round base in the kingdom's colour so a unit reads at thumb size. Each
 * model is baked into one vertex-coloured geometry, which makes it a single
 * draw call. Models face +z.
 */

import * as THREE from '../vendor/three/three.module.min.js';
import { FACTIONS } from './data.js';

const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  ball: new THREE.IcosahedronGeometry(1, 1),
  gem: new THREE.OctahedronGeometry(1, 0),
};
const cache = new Map();
/** Cylinder of unit height: `top` and `bottom` radii, `n` sides. */
function drum(top, bottom, n = 8) {
  const key = `${top}/${bottom}/${n}`;
  if (!cache.has(key)) cache.set(key, new THREE.CylinderGeometry(top, bottom, 1, n));
  return cache.get(key);
}
const ring = (radius, tube, arc) => new THREE.TorusGeometry(radius, tube, 4, 12, arc);

const matrix = new THREE.Matrix4();
const quat = new THREE.Quaternion();
const euler = new THREE.Euler();
const vec = new THREE.Vector3();
const color = new THREE.Color();

/** Collects placed, coloured primitives and bakes them into one geometry. */
export class Sculpt {
  constructor() { this.pos = []; this.col = []; this.stack = [new THREE.Matrix4()]; }

  /** Place everything added inside `fn` relative to a parent transform. */
  at(p, r, s, fn) {
    const top = this.stack[this.stack.length - 1];
    this.stack.push(top.clone().multiply(place(p, r, s)));
    fn();
    this.stack.pop();
    return this;
  }

  add(geometry, tint, p = [0, 0, 0], s = 1, r = [0, 0, 0]) {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    const src = flat.attributes.position;
    const m = this.stack[this.stack.length - 1].clone().multiply(place(p, r, s));
    color.set(tint);
    const base = this.pos.length / 9;
    for (let i = 0; i < src.count; i += 1) {
      vec.fromBufferAttribute(src, i).applyMatrix4(m);
      this.pos.push(vec.x, vec.y, vec.z);
      // A little per-facet variation keeps flat colour from looking like plastic.
      const facet = base + Math.floor(i / 3);
      const k = 0.95 + 0.1 * (((facet * 2654435761) >>> 16) & 255) / 255;
      this.col.push(color.r * k, color.g * k, color.b * k);
    }
    return this;
  }

  box(tint, p, s, r) { return this.add(G.box, tint, p, s, r); }
  ball(tint, p, s, r) { return this.add(G.ball, tint, p, s, r); }
  gem(tint, p, s, r) { return this.add(G.gem, tint, p, s, r); }
  drum(tint, p, top, bottom, height, n, r) {
    return this.add(drum(top, bottom, n), tint, p, [1, height, 1], r);
  }

  bake() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geometry.computeVertexNormals();
    return geometry;
  }
}

function place(p = [0, 0, 0], r = [0, 0, 0], s = 1) {
  const scale = typeof s === 'number' ? [s, s, s] : s;
  return matrix.compose(
    new THREE.Vector3(...p), quat.setFromEuler(euler.set(...r)), new THREE.Vector3(...scale),
  );
}

// ---------------------------------------------------------------- palettes

const LOOK = {
  human: {
    skin: '#e2ad84', metal: '#c3cbd6', trim: '#f0c04a', cloth: '#2f74d8', dark: '#1c4a93',
    leather: '#6d4a30', mount: '#8a5a38', mane: '#3b2618',
    stone: '#b9b5ac', wood: '#7d5836', roof: '#2f74d8', scale: '#3576d6', belly: '#e9d49a',
  },
  elf: {
    skin: '#f0cfae', metal: '#e8eee6', trim: '#e6f3c0', cloth: '#12b3a4', dark: '#0b6f68',
    leather: '#7b6844', mount: '#efe9dc', mane: '#c8b795',
    stone: '#e6e4d6', wood: '#8d7a55', roof: '#12b3a4', scale: '#19a999', belly: '#eef3cf',
  },
  orc: {
    skin: '#7fa04a', metal: '#7c7570', trim: '#e8d9b0', cloth: '#d93a2b', dark: '#8a2018',
    leather: '#4c3324', mount: '#5a463a', mane: '#2a1d17',
    stone: '#8c7258', wood: '#5b3d28', roof: '#d93a2b', scale: '#cf3a28', belly: '#e6b26a',
  },
  undead: {
    skin: '#e9e4d2', metal: '#6f7285', trim: '#c9a6ff', cloth: '#8f55d6', dark: '#4f2b80',
    leather: '#3c3644', mount: '#b9b4a6', mane: '#8f55d6',
    stone: '#77748a', wood: '#4c4757', roof: '#8f55d6', scale: '#5b3f86', belly: '#d9cfe9',
  },
};

// ------------------------------------------------------------------- units

function stand(s, look) {
  s.drum('#2a1a17', [0, 0.03, 0], 0.46, 0.48, 0.06, 18);
  s.drum(look.cloth, [0, 0.075, 0], 0.4, 0.45, 0.05, 18);
}

function face(s, id, look, y, size = 0.15) {
  s.ball(look.skin, [0, y, 0], [size, size * 1.05, size]);
  const eye = id === 'undead' ? '#3b1466' : '#20140f';
  const e = size * (id === 'undead' ? 0.26 : 0.17);
  s.box(eye, [-size * 0.38, y + size * 0.05, size * 0.88], [e, e * 1.3, 0.03]);
  s.box(eye, [size * 0.38, y + size * 0.05, size * 0.88], [e, e * 1.3, 0.03]);
  if (id === 'elf') {
    s.gem(look.skin, [-size * 1.15, y + size * 0.3, 0], [size * 0.55, size * 0.2, size * 0.16], [0, 0, -0.5]);
    s.gem(look.skin, [size * 1.15, y + size * 0.3, 0], [size * 0.55, size * 0.2, size * 0.16], [0, 0, 0.5]);
  }
  if (id === 'orc') {
    s.gem('#f6efd8', [-size * 0.42, y - size * 0.42, size * 0.85], [0.022, 0.055, 0.022]);
    s.gem('#f6efd8', [size * 0.42, y - size * 0.42, size * 0.85], [0.022, 0.055, 0.022]);
  }
  if (id === 'undead') s.box('#3b1466', [0, y - size * 0.5, size * 0.82], [size * 0.7, size * 0.12, 0.03]);
}

function helmet(s, id, look, y, size = 0.17) {
  s.drum(look.metal, [0, y + size * 0.5, 0], size * 0.55, size * 1.02, size * 0.9, 8);
  s.drum(look.trim, [0, y + size * 0.08, 0], size * 1.06, size * 1.06, size * 0.18, 8);
  if (id === 'human') {
    s.box(look.cloth, [0, y + size * 1.25, -0.02], [0.05, 0.15, 0.24], [-0.15, 0, 0]);
  } else if (id === 'elf') {
    s.gem(look.trim, [0, y + size * 1.35, 0], [0.04, 0.17, 0.09]);
  } else if (id === 'orc') {
    s.drum(look.trim, [-size * 1.15, y + size * 0.75, 0], 0, 0.05, 0.22, 5, [0, 0, 0.7]);
    s.drum(look.trim, [size * 1.15, y + size * 0.75, 0], 0, 0.05, 0.22, 5, [0, 0, -0.7]);
  } else {
    for (let k = 0; k < 5; k += 1) {
      const a = (k / 5) * Math.PI * 2;
      s.drum(look.trim, [Math.sin(a) * size * 0.8, y + size * 1.05, Math.cos(a) * size * 0.8], 0, 0.03, 0.13, 4);
    }
  }
}

function sword(s, look, p, r, length = 0.42) {
  s.at(p, r, 1, () => {
    s.box(look.metal, [0, length * 0.55, 0], [0.055, length, 0.022]);
    s.gem(look.metal, [0, length * 1.05, 0], [0.03, 0.06, 0.012]);
    s.box(look.trim, [0, 0.02, 0], [0.16, 0.035, 0.04]);
    s.box(look.leather, [0, -0.05, 0], [0.035, 0.11, 0.035]);
  });
}

function shield(s, look, p, r, size = 0.19) {
  s.at(p, r, 1, () => {
    s.drum(look.trim, [0, 0, 0], size, size, 0.04, 10, [Math.PI / 2, 0, 0]);
    s.drum(look.cloth, [0, 0, 0.02], size * 0.82, size * 0.82, 0.04, 10, [Math.PI / 2, 0, 0]);
    s.gem(look.trim, [0, 0, 0.05], [size * 0.3, size * 0.42, 0.03]);
  });
}

function infantry(s, id, look) {
  const wide = id === 'orc' ? 1.16 : 1;
  s.at([0, 0.1, 0], [0, 0, 0], [wide, 1, wide], () => {
    s.box(look.leather, [-0.08, 0.09, 0], [0.11, 0.18, 0.13]);
    s.box(look.leather, [0.08, 0.09, 0], [0.11, 0.18, 0.13]);
    s.drum(look.cloth, [0, 0.31, 0], 0.15, 0.21, 0.3, 8);
    s.drum(look.trim, [0, 0.22, 0], 0.205, 0.21, 0.04, 8);
    s.ball(look.metal, [-0.2, 0.43, 0], [0.09, 0.07, 0.09]);
    s.ball(look.metal, [0.2, 0.43, 0], [0.09, 0.07, 0.09]);
    face(s, id, look, 0.6);
    helmet(s, id, look, 0.64);
    s.box(look.skin, [-0.24, 0.34, 0.1], [0.08, 0.08, 0.17]);
    if (id === 'orc') {
      s.drum(look.wood, [-0.25, 0.48, 0.18], 0.02, 0.02, 0.55, 5);
      s.gem(look.metal, [-0.25, 0.7, 0.24], [0.03, 0.15, 0.15]);
    } else sword(s, look, [-0.25, 0.36, 0.19], [0.25, 0, 0.18]);
    shield(s, look, [0.17, 0.32, 0.22], [0, 0.25, 0]);
  });
}

function archer(s, id, look) {
  s.at([0, 0.1, 0], [0, 0, 0], 1, () => {
    s.box(look.leather, [-0.07, 0.1, 0], [0.09, 0.2, 0.11]);
    s.box(look.leather, [0.07, 0.1, 0], [0.09, 0.2, 0.11]);
    s.drum(look.leather, [0, 0.32, 0], 0.12, 0.17, 0.28, 7);
    s.drum(look.cloth, [0, 0.36, -0.06], 0.13, 0.24, 0.42, 7);
    face(s, id, look, 0.58, 0.14);
    s.drum(look.cloth, [0, 0.72, -0.03], 0.01, 0.19, 0.28, 7, [-0.25, 0, 0]);
    s.drum(look.dark, [0, 0.6, -0.05], 0.18, 0.2, 0.1, 7);
    s.drum(look.wood, [0.12, 0.5, -0.2], 0.05, 0.05, 0.3, 6, [0.2, 0, -0.35]);
    s.box(look.trim, [0.18, 0.68, -0.22], [0.1, 0.07, 0.05], [0.2, 0, -0.35]);
    s.box(look.skin, [-0.2, 0.42, 0.14], [0.07, 0.07, 0.26], [0, -0.3, 0]);
    // The bow, held out in front and drawn from half a ring.
    s.at([-0.26, 0.42, 0.27], [0, -0.5, 0], 1, () => {
      s.add(ring(0.27, 0.022, Math.PI), look.trim, [0, 0, 0], 1, [0, Math.PI / 2, Math.PI / 2 * 0]);
      s.box('#f4efe2', [0, 0, 0], [0.008, 0.008, 0.52]);
    });
  });
}

function knight(s, id, look) {
  s.at([0, 0.1, 0], [0, 0, 0], 1, () => {
    for (const [x, z] of [[-0.09, 0.2], [0.09, 0.2], [-0.09, -0.2], [0.09, -0.2]]) {
      s.drum(look.mount, [x, 0.11, z], 0.045, 0.035, 0.24, 5);
      s.drum(look.mane, [x, 0.02, z], 0.045, 0.05, 0.05, 5);
    }
    s.ball(look.mount, [0, 0.3, 0], [0.16, 0.15, 0.31]);
    // Caparison: the coloured cloth does the work of a flag.
    s.drum(look.cloth, [0, 0.27, -0.17], 0.15, 0.2, 0.2, 8);
    s.drum(look.cloth, [0, 0.28, 0.17], 0.14, 0.18, 0.18, 8);
    s.drum(look.mount, [0, 0.45, 0.29], 0.07, 0.11, 0.3, 6, [0.55, 0, 0]);
    s.box(look.mount, [0, 0.57, 0.42], [0.11, 0.12, 0.23], [0.45, 0, 0]);
    s.box(look.mane, [0, 0.52, 0.22], [0.04, 0.27, 0.08], [0.55, 0, 0]);
    s.drum(look.mane, [0, 0.27, -0.36], 0.05, 0.02, 0.24, 5, [0.35, 0, 0]);
    if (id === 'elf') {
      for (const x of [-1, 1]) {
        s.drum(look.trim, [x * 0.08, 0.75, 0.37], 0.008, 0.02, 0.26, 4, [0, 0, -x * 0.45]);
        s.drum(look.trim, [x * 0.15, 0.78, 0.4], 0.006, 0.015, 0.14, 4, [0.7, 0, -x * 0.2]);
      }
    } else if (id === 'orc') {
      for (const x of [-1, 1]) s.drum('#f6efd8', [x * 0.07, 0.52, 0.55], 0, 0.025, 0.15, 5, [0.6, 0, -x * 0.5]);
    } else {
      s.box(look.trim, [0, 0.6, 0.44], [0.12, 0.05, 0.14], [0.45, 0, 0]);
    }
    s.drum(look.metal, [0, 0.55, -0.04], 0.13, 0.12, 0.26, 7);
    s.box(look.metal, [-0.14, 0.38, 0.02], [0.07, 0.24, 0.1]);
    s.box(look.metal, [0.14, 0.38, 0.02], [0.07, 0.24, 0.1]);
    face(s, id, look, 0.77, 0.125);
    helmet(s, id, look, 0.8, 0.14);
    s.at([-0.22, 0.52, 0.1], [1.15, 0.05, 0], 1, () => {
      s.drum(look.wood, [0, 0.15, 0], 0.017, 0.03, 0.95, 6);
      s.drum(look.metal, [0, 0.68, 0], 0, 0.04, 0.14, 6);
      s.drum(look.trim, [0, -0.06, 0], 0.03, 0.07, 0.07, 6);
    });
    shield(s, look, [0.19, 0.53, 0.06], [0, 0.9, 0], 0.14);
  });
}

function mage(s, id, look) {
  s.at([0, 0.1, 0], [0, 0, 0], 1, () => {
    s.drum(look.cloth, [0, 0.24, 0], 0.11, 0.27, 0.48, 9);
    s.drum(look.trim, [0, 0.03, 0], 0.275, 0.285, 0.05, 9);
    s.box(look.trim, [0, 0.27, 0.15], [0.07, 0.42, 0.05], [-0.33, 0, 0]);
    face(s, id, look, 0.57, 0.14);
    if (id !== 'undead' && id !== 'elf') {
      s.drum(id === 'orc' ? look.mane : '#eeeae0', [0, 0.42, 0.13], 0.1, 0.02, 0.24, 6, [-0.15, 0, 0]);
    }
    if (id === 'undead') {
      s.drum(look.dark, [0, 0.66, -0.05], 0.09, 0.2, 0.26, 7, [-0.2, 0, 0]);
    } else {
      s.drum(look.dark, [0, 0.67, 0], 0.26, 0.27, 0.03, 10);
      s.drum(look.cloth, [0, 0.82, -0.02], 0.05, 0.16, 0.28, 8, [-0.1, 0, 0]);
      s.drum(look.cloth, [0, 1.0, -0.08], 0, 0.055, 0.17, 8, [-0.5, 0, 0]);
      s.drum(look.trim, [0, 0.71, 0], 0.16, 0.17, 0.05, 8);
    }
    s.drum(look.cloth, [-0.17, 0.4, 0.1], 0.05, 0.08, 0.24, 6, [1.1, 0, 0.4]);
    s.drum(look.wood, [-0.27, 0.42, 0.2], 0.02, 0.025, 0.84, 5);
    s.add(ring(0.07, 0.018, Math.PI * 1.5), look.trim, [-0.27, 0.9, 0.2], 1, [0, 0, -0.8]);
    s.gem({ human: '#9fe0ff', elf: '#d5ff9a', orc: '#ffb13d', undead: '#d79bff' }[id],
      [-0.27, 0.91, 0.2], 0.065);
  });
}

function dragonBody(s, id, look) {
  const claw = '#f6efd8';
  s.ball(look.scale, [0, 0.42, -0.02], [0.2, 0.19, 0.33], [-0.2, 0, 0]);
  s.ball(look.belly, [0, 0.37, 0.05], [0.15, 0.16, 0.27], [-0.2, 0, 0]);
  // Neck and tail are chains of shrinking segments along a curve.
  const neck = [[0, 0.55, 0.24, 0.12], [0, 0.68, 0.33, 0.105], [0, 0.81, 0.36, 0.095], [0, 0.93, 0.38, 0.09]];
  for (const [x, y, z, r] of neck) {
    s.ball(look.scale, [x, y, z], r);
    s.drum(look.trim, [0, y + 0.04, z - r * 0.95], 0, 0.035, 0.1, 4, [-0.9, 0, 0]);
  }
  const tail = [[0, 0.38, -0.34, 0.12], [0.05, 0.31, -0.48, 0.095], [0.14, 0.25, -0.58, 0.075], [0.25, 0.22, -0.62, 0.055], [0.35, 0.23, -0.6, 0.04]];
  for (const [x, y, z, r] of tail) s.ball(look.scale, [x, y, z], r);
  s.gem(look.cloth, [0.46, 0.26, -0.55], [0.11, 0.03, 0.08], [0, 0.5, 0.3]);
  s.box(look.scale, [0, 1.0, 0.46], [0.18, 0.13, 0.2]);
  s.box(look.scale, [0, 0.98, 0.62], [0.13, 0.08, 0.17]);
  s.box(look.belly, [0, 0.91, 0.58], [0.11, 0.04, 0.2], [0.22, 0, 0]);
  for (const x of [-1, 1]) {
    s.box('#ffe27a', [x * 0.093, 1.03, 0.52], [0.02, 0.045, 0.055]);
    s.drum(look.trim, [x * 0.07, 1.12, 0.36], 0, 0.035, 0.24, 5, [-1.0, 0, -x * 0.25]);
    s.gem(claw, [x * 0.045, 0.93, 0.69], [0.015, 0.035, 0.015]);
    s.ball(look.scale, [x * 0.17, 0.26, 0.02], [0.075, 0.13, 0.1]);
    s.drum(look.scale, [x * 0.18, 0.15, 0.08], 0.05, 0.04, 0.14, 5, [-0.3, 0, 0]);
    s.box(claw, [x * 0.18, 0.08, 0.14], [0.1, 0.035, 0.09]);
  }
  for (let k = 0; k < 4; k += 1) {
    s.drum(look.trim, [0, 0.61 - k * 0.035, 0.05 - k * 0.12], 0, 0.045, 0.12, 4, [-0.5, 0, 0]);
  }
}

/** One wing, hinged at the origin and reaching along +x (or -x). */
function dragonWing(s, look, side) {
  const x = (v) => v * side;
  const bones = [[0, 0], [0.32, 0.3], [0.86, 0.22], [0.7, -0.16], [0.42, -0.2], [0.14, -0.24]];
  const shape = new THREE.Shape();
  bones.forEach(([a, b], i) => (i ? shape.lineTo(x(a), b) : shape.moveTo(x(a), b)));
  const sheet = new THREE.ExtrudeGeometry(shape, { depth: 0.015, bevelEnabled: false });
  s.add(sheet, look.cloth, [0, 0, 0], 1, [-Math.PI / 2, 0, 0]);
  const bone = (a, b, r) => {
    const from = new THREE.Vector3(x(a[0]), 0.02, -a[1]);
    const to = new THREE.Vector3(x(b[0]), 0.02, -b[1]);
    const mid = from.clone().add(to).multiplyScalar(0.5);
    const dir = to.clone().sub(from);
    const e = new THREE.Euler().setFromQuaternion(
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()));
    s.drum(look.scale, mid.toArray(), r * 0.6, r, dir.length(), 5, [e.x, e.y, e.z]);
  };
  bone(bones[0], bones[1], 0.045);
  bone(bones[1], bones[2], 0.032);
  bone(bones[1], bones[3], 0.02);
  bone(bones[1], bones[4], 0.02);
}

const BUILD = { infantry, archer, knight, mage };
const material = new THREE.MeshLambertMaterial({ vertexColors: true });
const store = new Map();
function keep(key, make) {
  if (!store.has(key)) store.set(key, make());
  return store.get(key);
}

/** A unit's figure as a Group; dragons carry `wings` for the board to flap. */
export function unitModel(type, faction) {
  const look = LOOK[faction];
  const group = new THREE.Group();
  const mat = material.clone();
  const part = (geometry) => {
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };
  group.userData.material = mat;
  const base = part(keep('base/' + faction, () => { const s = new Sculpt(); stand(s, look); return s.bake(); }));
  group.add(base);
  const figure = new THREE.Group();
  group.add(figure);
  group.userData.figure = figure;
  if (type === 'dragon') {
    figure.add(part(keep('dragon/' + faction, () => { const s = new Sculpt(); dragonBody(s, faction, look); return s.bake(); })));
    group.userData.wings = [-1, 1].map((side) => {
      const wing = part(keep(`wing${side}/${faction}`, () => { const s = new Sculpt(); dragonWing(s, look, side); return s.bake(); }));
      wing.position.set(side * 0.12, 0.55, 0.02);
      figure.add(wing);
      return wing;
    });
    figure.position.y = 0.12;
  } else {
    figure.add(part(keep(`${type}/${faction}`, () => {
      const s = new Sculpt();
      BUILD[type](s, faction, look);
      return s.bake();
    })));
  }
  return group;
}

// ------------------------------------------------------------------ cities

function hut(s, look, x, z, size, turn, roof) {
  s.at([x, 0, z], [0, turn, 0], size, () => {
    s.box('#d9c4a0', [0, 0.11, 0], [0.26, 0.22, 0.32]);
    s.box(look.wood, [0, 0.08, 0.165], [0.08, 0.14, 0.02]);
    s.drum(roof, [0, 0.31, 0], 0.02, 0.27, 0.22, 4, [0, Math.PI / 4, 0]);
  });
}

function tower(s, id, look, x, z, radius, height) {
  const slim = id === 'elf' ? 1.5 : 1;
  s.drum(look.stone, [x, height / 2, z], radius * 0.9, radius * 1.1, height, 8);
  s.drum(look.stone, [x, height + 0.03, z], radius * 1.18, radius * 1.02, 0.08, 8);
  s.box(id === 'undead' ? '#d79bff' : '#3a2a22', [x, height * 0.68, z + radius], [radius * 0.36, radius * 0.7, 0.03]);
  if (id === 'orc') {
    for (let k = 0; k < 6; k += 1) {
      const a = (k / 6) * Math.PI * 2;
      s.drum(look.wood, [x + Math.sin(a) * radius, height + 0.14, z + Math.cos(a) * radius], 0, 0.03, 0.2, 4);
    }
    s.drum(look.roof, [x, height + 0.12, z], 0.01, radius * 0.85, 0.18, 6);
  } else {
    s.drum(look.roof, [x, height + 0.07 + radius * slim, z], 0.005, radius * 1.32, radius * 2 * slim, 8);
  }
}

function banner(s, look, x, y, z, height = 0.3) {
  s.drum(look.wood, [x, y + height / 2, z], 0.01, 0.014, height, 4);
  s.box(look.cloth, [x + 0.085, y + height - 0.06, z], [0.16, 0.11, 0.014]);
}

function wallRing(s, id, look, radius, height, towers) {
  for (let k = 0; k < 6; k += 1) {
    const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
    const span = 2 * radius * Math.sin(Math.PI / 6);
    const mid = radius * Math.cos(Math.PI / 6);
    const b = a + Math.PI / 6;
    s.box(id === 'orc' ? look.wood : look.stone,
      [Math.sin(b) * mid, height / 2, Math.cos(b) * mid], [span, height, 0.09], [0, b, 0]);
    if (towers) tower(s, id, look, Math.sin(a) * radius, Math.cos(a) * radius, 0.085, height * 1.45);
  }
  // The gate faces the player.
  s.box(look.wood, [0, height * 0.42, radius * 0.92], [0.2, height * 0.84, 0.12]);
}

/** `faction` is null for a free village. */
export function cityModel(faction, level, capital) {
  const key = `city/${faction}/${level}/${capital}`;
  const geometry = keep(key, () => {
    const s = new Sculpt();
    if (!faction) {
      const look = { wood: '#7d5836' };
      hut(s, look, -0.26, 0.02, 1, 0.4, '#d9a441');
      hut(s, look, 0.26, -0.12, 1.1, -0.5, '#c98f35');
      hut(s, look, 0.02, -0.4, 0.95, 0.1, '#e0b257');
      s.drum('#9c968c', [0.08, 0.06, 0.2], 0.09, 0.1, 0.12, 7);
      return s.bake();
    }
    const look = LOOK[faction];
    if (level === 1) {
      hut(s, look, -0.36, 0.04, 1, 0.4, look.roof);
      hut(s, look, 0.36, 0.02, 1, -0.5, look.roof);
      hut(s, look, 0.28, -0.42, 0.9, 0.2, look.roof);
      tower(s, faction, look, -0.05, -0.2, 0.17, 0.52);
      if (!capital) banner(s, look, -0.3, 0, -0.42, 0.55);
    } else {
      wallRing(s, faction, look, level === 3 ? 0.72 : 0.66, level === 3 ? 0.27 : 0.22, level === 3);
      hut(s, look, -0.3, 0.16, 0.8, 0.5, look.roof);
      hut(s, look, 0.32, 0.14, 0.8, -0.4, look.roof);
      tower(s, faction, look, 0, -0.18, 0.2, level === 3 ? 0.86 : 0.66);
      if (level === 3) {
        tower(s, faction, look, -0.3, -0.26, 0.13, 0.6);
        tower(s, faction, look, 0.3, -0.26, 0.13, 0.66);
      }
      banner(s, look, 0.36, level === 3 ? 0.2 : 0.1, -0.42, 0.7);
    }
    if (capital) {
      // The throne tower: taller than anything else and crowned in gold.
      const h = 0.95 + level * 0.18;
      tower(s, faction, look, 0.02, -0.42, 0.16, h);
      for (let k = 0; k < 6; k += 1) {
        const a = (k / 6) * Math.PI * 2;
        s.gem('#ffd257', [0.02 + Math.sin(a) * 0.2, h + 0.13, -0.42 + Math.cos(a) * 0.2], [0.035, 0.08, 0.035]);
      }
      banner(s, look, -0.42, 0, -0.42, 0.95);
    }
    return s.bake();
  });
  const mesh = new THREE.Mesh(geometry, material.clone());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// ----------------------------------------------------------------- scenery

/** Geometry for the instanced scenery; tinted per instance. */
export const SCENERY = {
  tile() {
    const s = new Sculpt();
    s.drum('#ffffff', [0, -0.03, 0], 0.955, 0.985, 0.06, 6);
    s.drum('#9a7a5e', [0, -0.36, 0], 0.985, 0.985, 0.6, 6);
    return s.bake();
  },
  cover() {
    const s = new Sculpt();
    s.drum('#ffffff', [0, 0.0, 0], 0.86, 0.985, 0.12, 6);
    s.drum('#c8c8c8', [0, -0.36, 0], 0.985, 0.985, 0.6, 6);
    return s.bake();
  },
  pine() {
    const s = new Sculpt();
    s.drum('#7a5233', [0, 0.06, 0], 0.03, 0.04, 0.14, 5);
    s.drum('#ffffff', [0, 0.24, 0], 0.05, 0.19, 0.28, 6);
    s.drum('#ffffff', [0, 0.42, 0], 0, 0.14, 0.26, 6);
    return s.bake();
  },
  oak() {
    const s = new Sculpt();
    s.drum('#7a5233', [0, 0.08, 0], 0.03, 0.045, 0.18, 5);
    s.ball('#ffffff', [0, 0.3, 0], [0.18, 0.17, 0.18]);
    s.ball('#ffffff', [0.09, 0.24, 0.06], 0.11);
    return s.bake();
  },
  peak() {
    const s = new Sculpt();
    const cone = new THREE.CylinderGeometry(0.16, 0.6, 0.62, 7, 1);
    const snow = new THREE.CylinderGeometry(0, 0.165, 0.26, 7, 1);
    s.add(cone, '#8d8078', [-0.08, 0.3, -0.12]);
    s.add(snow, '#fbfaf5', [-0.08, 0.735, -0.12]);
    s.add(cone, '#9c8e84', [0.36, 0.17, 0.12], [0.6, 0.56, 0.6]);
    s.add(snow, '#fbfaf5', [0.36, 0.415, 0.12], [0.6, 0.56, 0.6]);
    s.add(cone, '#85776f', [-0.4, 0.12, 0.22], [0.5, 0.4, 0.5]);
    return s.bake();
  },
  rock() {
    const s = new Sculpt();
    s.gem('#ffffff', [0, 0.04, 0], [0.1, 0.09, 0.08], [0.2, 0.4, 0]);
    return s.bake();
  },
  tuft() {
    const s = new Sculpt();
    for (const [x, z, a] of [[0, 0, 0], [0.05, 0.02, 0.4], [-0.045, 0.02, -0.4]]) {
      s.drum('#ffffff', [x, 0.05, z], 0, 0.02, 0.12, 3, [0, 0, -a]);
    }
    return s.bake();
  },
  ruin() {
    const s = new Sculpt();
    const stone = '#cfc6b2';
    s.drum(stone, [0, 0.03, 0], 0.4, 0.44, 0.06, 8);
    for (const [a, h] of [[0.4, 0.46], [1.7, 0.24], [2.9, 0.5], [4.1, 0.34], [5.3, 0.16]]) {
      s.drum(stone, [Math.sin(a) * 0.31, 0.05 + h / 2, Math.cos(a) * 0.31], 0.055, 0.065, h, 6);
    }
    s.box(stone, [0.04, 0.08, 0.36], [0.3, 0.09, 0.1], [0, 0.4, 0.1]);
    // Something worth walking over for.
    s.box('#8a5a2c', [0, 0.13, 0], [0.2, 0.12, 0.14]);
    s.drum('#ffd257', [0, 0.19, 0], 0.07, 0.07, 0.2, 6, [0, 0, Math.PI / 2]);
    return s.bake();
  },
};

export const factionColor = (faction) => FACTIONS[faction].color;
