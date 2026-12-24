/**
 * Towns: what a city looks like for each kingdom, level and rank.
 *
 * A town is a layout of buildings from the model pack, painted for its owner
 * and baked into one shape. The front of the tile stays open, because that is
 * where a garrison stands.
 */

import * as THREE from '../vendor/three/three.module.min.js';
import { compose, put } from './pack.js';

/** Paint per swatch column of the KayKit building sheet. */
const PAINT = {
  human: {
    '0,3': '#5a9ff5 #1c448f', '2,0': '#e6e1da #8b8592', '3,0': '#8f8b98 #57525f', '1,0': '#fff8ea #d9cbb8',
    '6,0': '#a9673f #6a3c26', '5,0': '#c98a55 #87532f', '3,1': '#ffd977 #c98a2c',
  },
  elf: {
    '0,3': '#46dcc0 #0b6f6c', '2,0': '#fbfbf0 #a3b5a8', '3,0': '#b9c9ba #758a7f', '1,0': '#fffff4 #d5e2cb',
    '6,0': '#c9b48a #84704e', '5,0': '#e0cfa2 #a08a5e', '3,1': '#f3f7c4 #a8bd6a', '6,1': '#c9d6c4 #8a9b88',
  },
  orc: {
    '0,3': '#f0573a #8a1a26', '2,0': '#b39a8c #5f4a4c', '3,0': '#6b5555 #3a2c32', '1,0': '#e0c39a #a07a58',
    '6,0': '#7c4a30 #472619', '5,0': '#9a6038 #5e3520', '3,1': '#f0dcae #a98350', '6,1': '#9a8478 #5e4c4c',
  },
  undead: {
    '0,3': '#ab72f0 #3d1d7c', '2,0': '#8d889f #45405a', '3,0': '#57516b #2c2740', '1,0': '#b9b0c6 #766c8a',
    '6,0': '#5c4a5e #33263a', '5,0': '#7a6480 #493a52', '3,1': '#b8ffcf #3f9a7a', '6,1': '#7a748a #48425a', '4,0': '#8dffc0 #37c98a',
  },
  free: {
    '0,3': '#e0bd74 #a37338', '2,0': '#d9d0c4 #857c86', '3,0': '#96908f #5f595f', '1,0': '#fff4e0 #d6c4ac',
    '6,0': '#a26a45 #66402a', '5,0': '#c08a5a #855632',
  },
};

/** Fences along the hex's edges; edges 1 and 2 face the camera and stay open. */
function ring(part, edges, size, tall) {
  return edges.map((k) => [part, 0, 0, (k * Math.PI) / 3, [size, size * tall, size]]);
}

/** [part, x, z, turn, scale]: back to front, sized to one tile. */
function layout(owner, level, capital) {
  const wall = owner === 'orc' ? ['palisade', 0.78, 1.0] : ['stonewall', 0.78, 1.7];
  const fence = (edges) => ring(wall[0], edges, wall[1], wall[2]);
  if (!owner) {
    return [['home_a', -0.36, -0.28, 0.5, 0.58], ['home_b', 0.34, -0.36, -0.35, 0.52], ['well', 0.02, 0.02, 0.4, 0.46],
      ['crate', 0.6, 0.02, 0.4, 0.8], ['barrel', 0.72, -0.06, 0, 0.8], ['flag', 0.02, -0.44, -1.35, 1.6]];
  }
  if (capital && level === 1) {
    return [['keep', 0, -0.32, 0, [0.6, 0.66, 0.6]], ['home_a', -0.6, -0.02, 0.7, 0.44], ['home_b', 0.6, -0.06, -0.6, 0.42],
      ['flag', -0.3, 0.24, -1.35, 1.7], ['flag', 0.36, 0.2, -1.35, 1.7], ['barrel', 0.36, 0.3, 0, 0.7]];
  }
  if (capital && level === 2) {
    return [['castle', 0, -0.32, 0, [0.46, 0.42, 0.46]], ['home_a', -0.64, 0.02, 0.8, 0.42], ['home_b', 0.62, 0.0, -0.7, 0.42],
      ['flag', -0.34, 0.3, -1.35, 1.7], ['flag', 0.38, 0.28, -1.35, 1.7], ...fence([4, 5])];
  }
  if (capital) {
    return [['castle', 0, -0.3, 0, [0.54, 0.47, 0.54]], ['tower_b', -0.66, -0.12, 0.6, [0.36, 0.4, 0.36]], ['church', 0.64, -0.14, -0.5, 0.42],
      ['home_a', -0.58, 0.32, 0.9, 0.36], ['home_b', 0.62, 0.3, -0.8, 0.34], ['flag', -0.28, 0.36, -1.35, 1.7], ['flag', 0.32, 0.34, -1.35, 1.7],
      ...fence([3, 4, 5, 0])];
  }
  if (level === 1) {
    return [['tower_a', 0.04, -0.44, 0.2, [0.44, 0.42, 0.44]], ['home_a', -0.48, -0.16, 0.6, 0.52], ['home_b', 0.5, -0.14, -0.5, 0.48],
      ['flag', 0.12, 0.16, -1.35, 1.6], ['crate', -0.7, 0.2, 0.4, 0.8], ['barrel', 0.68, 0.24, 0, 0.8]];
  }
  if (level === 2) {
    return [['tower_b', 0, -0.42, 0.2, [0.44, 0.46, 0.44]], ['home_a', -0.54, -0.12, 0.6, 0.5], ['church', 0.52, -0.16, -0.45, 0.48],
      ['home_b', -0.12, 0.1, 0.1, 0.34], ['flag', 0.36, 0.28, -1.35, 1.6], ...fence([4, 5])];
  }
  return [['keep', 0, -0.34, 0, [0.62, 0.72, 0.62]], ['tower_a', -0.64, -0.12, 0.4, [0.4, 0.44, 0.4]], ['church', 0.62, -0.1, -0.5, 0.44],
    ['home_a', -0.52, 0.32, 0.8, 0.36], ['home_b', 0.56, 0.32, -0.7, 0.34], ['flag', -0.22, 0.32, -1.35, 1.7], ['flag', 0.26, 0.3, -1.35, 1.7],
    ...fence([3, 4, 5, 0])];
}

const built = new Map();

/** Geometry of a town. `owner` is a kingdom's key, or null for a free village. */
export function townShape(owner, level, capital) {
  const key = `${owner}/${level}/${capital}`;
  if (built.has(key)) return built.get(key);
  const paint = PAINT[owner ?? 'free'];
  const shape = compose(layout(owner, level, capital).map(([part, x, z, turn, scale]) => ({
    part, paint, at: put(x, 0, z, turn, scale), sway: part === 'flag' ? 1.2 : 0,
  })));
  built.set(key, shape);
  return shape;
}

/** Where smoke rises from: the chimneys of the houses. */
export function chimneys(owner, level, capital) {
  return layout(owner, level, capital)
    .filter(([part]) => part.startsWith('home'))
    .map(([part, x, z, turn, scale]) => new THREE.Vector3(0.2, part === 'home_a' ? 0.92 : 1.22, -0.12)
      .multiplyScalar(scale).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn).add(new THREE.Vector3(x, 0, z)));
}
