/**
 * Hex grid arithmetic.
 *
 * Tiles are pointy-top hexes in axial coordinates (q, r) inside a big hexagon
 * of radius R. Everything outside this file passes a tile around as one
 * integer: its slot in a (2R+1) x (2R+1) array whose corners are null. That
 * keeps the game state plain JSON and makes a lookup an array index.
 */

export const DIRS = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];

const SQRT3 = Math.sqrt(3);

export class Grid {
  constructor(radius) {
    this.R = radius;
    this.W = radius * 2 + 1;
    this.size = this.W * this.W;
    this.cells = [];
    for (let i = 0; i < this.size; i += 1) {
      const { q, r } = this.at(i);
      if (this.has(q, r)) this.cells.push(i);
    }
    this.near = new Array(this.size).fill(null);
    for (const i of this.cells) {
      const { q, r } = this.at(i);
      this.near[i] = DIRS
        .filter(([dq, dr]) => this.has(q + dq, r + dr))
        .map(([dq, dr]) => this.index(q + dq, r + dr));
    }
  }

  at(i) {
    return { q: (i % this.W) - this.R, r: Math.floor(i / this.W) - this.R };
  }

  index(q, r) { return (r + this.R) * this.W + (q + this.R); }

  has(q, r) {
    return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) <= this.R;
  }

  /** Neighbour in direction d (0-5), or -1 over the edge of the world. */
  step(i, d) {
    const { q, r } = this.at(i);
    const [dq, dr] = DIRS[d];
    return this.has(q + dq, r + dr) ? this.index(q + dq, r + dr) : -1;
  }

  distance(a, b) {
    const A = this.at(a);
    const B = this.at(b);
    const dq = A.q - B.q;
    const dr = A.r - B.r;
    return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
  }

  /** Every tile within `radius` steps, the centre included. */
  disc(center, radius) {
    const { q, r } = this.at(center);
    const out = [];
    for (let dq = -radius; dq <= radius; dq += 1) {
      const lo = Math.max(-radius, -dq - radius);
      const hi = Math.min(radius, -dq + radius);
      for (let dr = lo; dr <= hi; dr += 1) {
        if (this.has(q + dq, r + dr)) out.push(this.index(q + dq, r + dr));
      }
    }
    return out;
  }

  /** Centre of a tile on the ground plane, for hexes of circumradius 1. */
  center(i) {
    const { q, r } = this.at(i);
    return { x: SQRT3 * (q + r / 2), z: 1.5 * r };
  }

  /** The tile under a ground-plane point, or -1. */
  pick(x, z) {
    const r = z / 1.5;
    const q = x / SQRT3 - r / 2;
    let rq = Math.round(q);
    let rr = Math.round(r);
    const rs = Math.round(-q - r);
    const dq = Math.abs(rq - q);
    const dr = Math.abs(rr - r);
    const ds = Math.abs(rs + q + r);
    if (dq > dr && dq > ds) rq = -rr - rs;
    else if (dr > ds) rr = -rq - rs;
    return this.has(rq, rr) ? this.index(rq, rr) : -1;
  }
}

const grids = new Map();

/** Grids are pure functions of their radius, so every state shares them. */
export function gridFor(radius) {
  if (!grids.has(radius)) grids.set(radius, new Grid(radius));
  return grids.get(radius);
}
