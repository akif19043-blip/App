/**
 * The board: draws a game state in 3D and plays events back as animation.
 *
 * It never decides anything. `sync()` makes the scene match the state,
 * `play(events)` shows how it got there, and `onTap` reports which tile was
 * touched. Everything is drawn from what the player's kingdom can see.
 */

import * as THREE from '../vendor/three/three.module.min.js';
import { CITY, FACTIONS, UNITS } from './data.js';
import {
  NOBODY, cityAt, cityById, gridOf, landOwner, targetsOf, unitById, visibleTo, wallsOf,
} from './rules.js';
import { SCENERY, cityModel, unitModel } from './models.js';
import { Tag, drawFloat, drawHealth, drawPlate } from './tags.js';

const TINT = {
  plain: ['#8fc04c', '#a3c955', '#83b545'],
  forest: ['#5f9a45', '#578f42', '#67a24a'],
  mountain: ['#a89a86', '#9d9080', '#b0a28e'],
  water: ['#2f93c4', '#2b8abb', '#349bcb'],
};
const COVER = ['#5a2430', '#54212c', '#602834', '#4f1e29'];
const PINES = ['#2f7a45', '#3a8a4b', '#296c40', '#478f43'];
const OAKS = ['#6da83e', '#7fb548', '#5d9a3a', '#d9a13a'];
const DIM = new THREE.Color('#93879c');
const SPENT = new THREE.Color('#8f8791');
const WHITE = new THREE.Color('#ffffff');
const WATER_DROP = -0.13;
const FIGURE = 0.98;
const CITY_SIZE = 1.18;

const ease = (t) => t * t * (3 - 2 * t);
const hash = (a, b) => {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/** Instanced scenery where every instance belongs to a tile and fades with it. */
class Layer {
  constructor(geometry, count, { shadow = true, lit = true } = {}) {
    const Material = lit ? THREE.MeshLambertMaterial : THREE.MeshBasicMaterial;
    this.mesh = new THREE.InstancedMesh(
      geometry, new Material({ vertexColors: true }), Math.max(1, count));
    this.mesh.castShadow = shadow;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.items = [];
  }

  add(tile, x, y, z, { scale = 1, turn = 0, color = WHITE } = {}) {
    this.items.push({ tile, x, y, z, scale, turn, color: new THREE.Color(color) });
    this.mesh.count = this.items.length;
  }

  /** `shown(tile)` gives { grow 0-1, drop, tint } for the tile's present state. */
  write(shown) {
    this.items.forEach((item, i) => {
      const s = shown(item.tile);
      const k = Math.max(0.0001, item.scale * s.grow);
      dummy.position.set(item.x, item.y + s.drop, item.z);
      dummy.rotation.set(0, item.turn, 0);
      dummy.scale.setScalar(k);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i, dummy.matrix);
      this.mesh.setColorAt(i, tmpColor.copy(item.color).multiply(s.tint));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
const dummy = new THREE.Object3D();
const tmpColor = new THREE.Color();

export class Board {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#2b0d15');
    this.scene.fog = new THREE.Fog('#2b0d15', 30, 60);
    this.camera = new THREE.PerspectiveCamera(30, 1, 1, 120);

    this.scene.add(new THREE.HemisphereLight('#fff4e0', '#7d5a63', 1.75));
    this.sun = new THREE.DirectionalLight('#fff0d2', 2.3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.02;
    this.scene.add(this.sun, this.sun.target);

    this.table = new THREE.Mesh(
      new THREE.CircleGeometry(70, 48),
      new THREE.MeshLambertMaterial({ color: '#451521' }));
    this.table.rotation.x = -Math.PI / 2;
    this.table.position.y = -0.62;
    this.table.receiveShadow = true;
    this.scene.add(this.table);

    this.world = new THREE.Group();
    this.scene.add(this.world);
    this.units = new Map();
    this.cities = new Map();
    this.tweens = [];
    this.time = 0;
    this.speed = 1;
    this.target = new THREE.Vector3();
    this.distance = 17;
    this.inset = { bottom: 0, left: 0 };
    this.onTap = () => {};
    this.sound = () => {};
    this.selection = { unit: null, city: null, moves: [], targets: [], ready: [] };
    this.stage = null;
    this.bindPointer();
    addEventListener('resize', () => this.resize());
    this.resize();
    this.last = performance.now();
    this.renderer.setAnimationLoop((now) => this.frame(now));
  }

  // -------------------------------------------------------------- lifecycle

  /** Build the scene for a new or loaded game, seen by kingdom `pid`. */
  load(state, pid) {
    this.clear();
    this.state = state;
    this.pid = pid;
    this.grid = gridOf(state);
    this.vis = visibleTo(state, pid);
    // How uncovered each tile is, from 0 (covered) to 1.
    this.open = new Float32Array(this.grid.size);
    this.grid.cells.forEach((i) => { this.open[i] = state.players[pid].seen[i] ? 1 : 0; });
    this.buildLand();
    this.buildMarks();
    this.sync();
    const home = state.cities.find((c) => c.owner === pid && c.capital);
    this.home = home ? home.pos : this.grid.index(0, 0);
    this.distance = this.idealDistance();
    this.jump(this.home);
    this.target.multiplyScalar(0.82); // lean toward the middle, not the void
  }

  clear() {
    this.endShow();
    for (const t of this.tweens) t.done();
    this.tweens = [];
    for (const u of this.units.values()) u.tag.dispose();
    for (const c of this.cities.values()) c.tag.dispose();
    this.units.clear();
    this.cities.clear();
    this.world.clear();
    this.layers = null;
    this.border = null;
    this.state = null;
  }

  spot(i, y = 0) {
    const { x, z } = this.grid.center(i);
    return new THREE.Vector3(x, y, z);
  }

  heightOf(i) { return this.state.tiles[i].t === 'water' ? WATER_DROP : 0; }

  buildLand() {
    const { grid, state } = this;
    const cells = grid.cells;
    const count = (t) => cells.filter((i) => state.tiles[i].t === t).length;
    const layers = {
      tile: new Layer(SCENERY.tile(), cells.length, { shadow: false }),
      cover: new Layer(SCENERY.cover(), cells.length, { shadow: false }),
      pine: new Layer(SCENERY.pine(), count('forest') * 6),
      oak: new Layer(SCENERY.oak(), cells.length * 2),
      peak: new Layer(SCENERY.peak(), count('mountain')),
      rock: new Layer(SCENERY.rock(), cells.length * 2),
      tuft: new Layer(SCENERY.tuft(), cells.length * 4, { shadow: false }),
      ruin: new Layer(SCENERY.ruin(), 12),
    };
    for (const i of cells) {
      const { x, z } = grid.center(i);
      const { t, shade, ruin } = state.tiles[i];
      const roll = (k) => hash(i, k);
      const y = this.heightOf(i);
      layers.tile.add(i, x, y, z, { color: TINT[t][Math.floor(shade * 2.99)] });
      layers.cover.add(i, x, 0, z, { color: COVER[Math.floor(roll(1) * 4)] });
      if (ruin) { layers.ruin.add(i, x, 0, z, { turn: 0 }); continue; }
      if (cityAt(state, i)) continue;
      if (t === 'forest') {
        // A ring of trees with the middle left open, for whoever stands there.
        for (let k = 0; k < 6; k += 1) {
          const a = (k / 6) * Math.PI * 2 + roll(k + 10) * 0.7;
          const d = 0.58 + roll(k + 20) * 0.14;
          const front = Math.cos(a) > 0.55;
          const layer = roll(k + 30) > 0.25 ? layers.pine : layers.oak;
          layer.add(i, x + Math.sin(a) * d, 0, z + Math.cos(a) * d, {
            scale: (front ? 0.72 : 1.12) * (0.85 + roll(k + 40) * 0.35),
            turn: roll(k + 50) * 6,
            color: (layer === layers.pine ? PINES : OAKS)[Math.floor(roll(k + 60) * (layer === layers.pine ? 4 : 3))],
          });
        }
      } else if (t === 'mountain') {
        layers.peak.add(i, x, 0, z - 0.22, { turn: (roll(2) - 0.5) * 0.9, scale: 0.95 + roll(3) * 0.2 });
      } else if (t === 'plain') {
        for (let k = 0; k < 3; k += 1) {
          if (roll(k + 4) > 0.55) continue;
          const a = roll(k + 70) * Math.PI * 2;
          const d = 0.35 + roll(k + 80) * 0.38;
          layers.tuft.add(i, x + Math.sin(a) * d, 0, z + Math.cos(a) * d, {
            color: roll(k + 90) > 0.8 ? '#f3d76a' : '#6d9f37', scale: 0.9 + roll(k) * 0.5,
          });
        }
        if (roll(8) > 0.82) layers.rock.add(i, x + 0.5, 0, z - 0.3, { color: '#b5aa98', turn: roll(9) * 6 });
        if (roll(12) > 0.88) layers.oak.add(i, x - 0.52, 0, z - 0.34, { color: OAKS[Math.floor(roll(13) * 4)], scale: 0.95 });
      } else if (roll(8) > 0.86) {
        layers.rock.add(i, x + 0.3, y, z - 0.2, { color: '#8f9aa0', scale: 1.3, turn: roll(9) * 6 });
      }
    }
    for (const layer of Object.values(layers)) this.world.add(layer.mesh);
    this.layers = layers;
    this.paintLand();
  }

  /** Push fog of war and the uncovering animation into the instances. */
  paintLand() {
    if (!this.layers) return;
    const shown = { grow: 1, drop: 0, tint: new THREE.Color() };
    const land = (i) => {
      const open = this.open[i];
      const e = ease(open);
      shown.grow = e;
      shown.drop = (1 - e) * -0.5;
      shown.tint.copy(this.vis.has(i) ? WHITE : DIM);
      return shown;
    };
    for (const [name, layer] of Object.entries(this.layers)) {
      if (name === 'cover') {
        layer.write((i) => {
          const e = ease(this.open[i]);
          shown.grow = 1 - e;
          shown.drop = e * 0.5;
          shown.tint.copy(WHITE);
          return shown;
        });
      } else if (name === 'ruin') {
        layer.write((i) => {
          land(i);
          if (!this.state.tiles[i].ruin) shown.grow = 0;
          return shown;
        });
      } else layer.write(land);
    }
    this.stale = true;
  }

  // ------------------------------------------------------------ highlights

  buildMarks() {
    const flat = (geometry) => geometry.rotateX(-Math.PI / 2);
    const ring = (inner, outer) => flat(new THREE.RingGeometry(inner, outer, 6, 1, Math.PI / 6));
    const make = (geometry, tint, opacity, count) => {
      const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshBasicMaterial({
        color: tint, transparent: true, opacity, depthWrite: false,
      }), count);
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.renderOrder = 2;
      this.world.add(mesh);
      return mesh;
    };
    const n = this.grid.cells.length;
    this.marks = {
      moveFill: make(flat(new THREE.CircleGeometry(0.9, 6, Math.PI / 6)), '#fff6dc', 0.3, n),
      moveRing: make(ring(0.8, 0.92), '#fff6dc', 0.95, n),
      moveDot: make(flat(new THREE.CircleGeometry(0.13, 16)), '#fffdf4', 0.95, n),
      hitFill: make(flat(new THREE.CircleGeometry(0.9, 6, Math.PI / 6)), '#ff2d1c', 0.42, n),
      hitRing: make(ring(0.76, 0.94), '#ff4632', 1, n),
      picked: make(ring(0.74, 0.94), '#ffd257', 1, 1),
      ready: make(flat(new THREE.RingGeometry(0.5, 0.58, 28)), '#fff6dc', 0.95, 64),
    };
  }

  select(selection) {
    this.selection = { unit: null, city: null, moves: [], targets: [], ready: [], ...selection };
    this.drawMarks();
  }

  drawMarks() {
    if (!this.marks) return;
    const put = (mesh, tiles, y) => {
      tiles.forEach((i, k) => {
        dummy.position.copy(this.spot(i, this.heightOf(i) + y));
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        mesh.setMatrixAt(k, dummy.matrix);
      });
      mesh.count = tiles.length;
      mesh.instanceMatrix.needsUpdate = true;
    };
    const { unit, city, moves, targets, ready } = this.selection;
    put(this.marks.moveFill, moves, 0.012);
    put(this.marks.moveRing, moves, 0.016);
    put(this.marks.moveDot, moves, 0.02);
    put(this.marks.hitFill, targets, 0.014);
    put(this.marks.hitRing, targets, 0.02);
    put(this.marks.picked, unit ?? city ? [unit ?? city] : [], 0.018);
    put(this.marks.ready, [], 0);
    let k = 0;
    for (const pos of ready) {
      dummy.position.copy(this.footing(pos)).setY(this.heightOf(pos) + 0.024);
      dummy.updateMatrix();
      this.marks.ready.setMatrixAt(k, dummy.matrix);
      k += 1;
    }
    this.marks.ready.count = k;
    this.marks.ready.instanceMatrix.needsUpdate = true;
  }

  // ----------------------------------------------------------------- pieces

  /** Where a unit stands on a tile: in front of the city if there is one. */
  footing(i) {
    const p = this.spot(i, this.heightOf(i));
    if (cityAt(this.state, i)) { p.x -= 0.16; p.z += 0.5; }
    else if (this.state.tiles[i].t === 'mountain') p.z += 0.3;
    else p.z += 0.08;
    return p;
  }

  unitView(unit) {
    let view = this.units.get(unit.id);
    if (view) return view;
    const { faction } = this.state.players[unit.owner];
    const model = unitModel(unit.type, faction);
    model.scale.setScalar(unit.type === 'dragon' ? 1.1 : FIGURE);
    const tag = new Tag(112, 112, 0.44);
    tag.sprite.renderOrder = 12;
    tag.sprite.position.set(0.36, unit.type === 'dragon' ? 1.28 : 1.02, 0.1);
    const root = new THREE.Group();
    root.add(model, tag.sprite);
    root.position.copy(this.footing(unit.pos));
    this.world.add(root);
    view = { root, model, tag, id: unit.id, type: unit.type, owner: unit.owner, phase: hash(unit.id, 3) * 6 };
    model.rotation.y = this.restingTurn(unit.id);
    this.units.set(unit.id, view);
    return view;
  }

  restingTurn(id) { return (hash(id, 9) - 0.5) * 0.5 - 0.22; }

  dressUnit(unit) {
    const view = this.unitView(unit);
    const mine = unit.owner === this.pid;
    const spent = mine && this.state.current === this.pid && unit.moved
      && (unit.attacked || !targetsOf(this.state, unit, this.vis).length);
    drawHealth(view.tag, {
      hp: unit.hp, max: unit.max, vet: unit.vet, spent,
      color: FACTIONS[this.state.players[unit.owner].faction].color,
    });
    view.model.userData.material.color.copy(spent ? SPENT : WHITE);
    view.root.visible = this.vis.has(unit.pos);
    return view;
  }

  dressCity(city) {
    const owner = city.owner === NOBODY ? null : this.state.players[city.owner].faction;
    const key = [owner, city.level, city.capital].join();
    let view = this.cities.get(city.id);
    if (!view) {
      const root = new THREE.Group();
      const tag = new Tag(420, 84, 0.42);
      tag.sprite.renderOrder = 10;
      tag.sprite.position.set(0, 0.02, 1.0);
      root.add(tag.sprite);
      root.position.copy(this.spot(city.pos));
      this.world.add(root);
      view = { root, tag, key: '' };
      this.cities.set(city.id, view);
    }
    if (view.key !== key) {
      if (view.model) view.model.removeFromParent();
      view.model = cityModel(owner, city.level, city.capital);
      view.model.scale.setScalar(CITY_SIZE);
      view.model.position.z = owner ? -0.12 : 0.05;
      view.root.add(view.model);
      view.key = key;
      this.stale = true;
    }
    const lit = this.vis.has(city.pos);
    view.root.visible = this.open[city.pos] > 0.5;
    view.model.material.color.copy(lit ? WHITE : DIM);
    drawPlate(view.tag, {
      name: city.name, level: owner ? city.level : 0, capital: city.capital, dim: !lit,
      color: owner && FACTIONS[owner].color, walls: city.hp, full: wallsOf(city),
    });
    return view;
  }

  /** Coloured trim along the edge of every kingdom's land. */
  buildBorder() {
    if (this.border) { this.border.geometry.dispose(); this.border.removeFromParent(); }
    const { grid, state } = this;
    const owner = new Map(grid.cells.map((i) => [i, landOwner(state, i)]));
    const pos = [];
    const col = [];
    // Corner k of a pointy-top hex sits at 60k + 30 degrees; direction d of the
    // grid crosses the edge between two of them.
    const corner = (c, k, r) => {
      const a = ((k * 60 + 30) * Math.PI) / 180;
      return [c.x + Math.cos(a) * r, c.z + Math.sin(a) * r];
    };
    for (const i of grid.cells) {
      const pid = owner.get(i);
      if (pid === NOBODY || !state.players[this.pid].seen[i]) continue;
      tmpColor.set(FACTIONS[state.players[pid].faction].color);
      const c = grid.center(i);
      const y = this.heightOf(i) + 0.022;
      for (let d = 0; d < 6; d += 1) {
        const n = grid.step(i, d);
        if (n !== -1 && owner.get(n) === pid) continue;
        const a = (d + 5) % 6;
        const b = d;
        const [ax, az] = corner(c, a, 0.96);
        const [bx, bz] = corner(c, b, 0.96);
        const [cx, cz] = corner(c, a, 0.84);
        const [dx, dz] = corner(c, b, 0.84);
        pos.push(ax, y, az, cx, y, cz, bx, y, bz, bx, y, bz, cx, y, cz, dx, y, dz);
        for (let k = 0; k < 6; k += 1) col.push(tmpColor.r, tmpColor.g, tmpColor.b);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    this.border = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      vertexColors: true, side: THREE.DoubleSide,
    }));
    this.border.frustumCulled = false;
    this.world.add(this.border);
  }

  /** Make the scene match the state exactly. */
  sync() {
    if (!this.state) return;
    this.vis = visibleTo(this.state, this.pid);
    const { seen } = this.state.players[this.pid];
    this.grid.cells.forEach((i) => { if (!this.uncovering) this.open[i] = seen[i] ? 1 : 0; });
    const alive = new Set();
    for (const u of this.state.units) {
      alive.add(u.id);
      const view = this.dressUnit(u);
      view.root.position.copy(this.footing(u.pos));
    }
    for (const [id, view] of this.units) {
      if (alive.has(id)) continue;
      view.tag.dispose();
      view.root.removeFromParent();
      this.units.delete(id);
    }
    for (const c of this.state.cities) this.dressCity(c);
    this.buildBorder();
    this.paintLand();
  }

  // -------------------------------------------------------------- animation

  tween(seconds, step) {
    if (calm.matches) seconds = Math.min(seconds, 0.12);
    return new Promise((resolve) => {
      const t = { age: 0, length: Math.max(0.001, seconds / this.speed), step, done: resolve };
      this.tweens.push(t);
    });
  }

  wait(seconds) { return this.tween(seconds, () => {}); }

  /** Lift the covers off freshly seen tiles, nearest first. */
  async uncover(tiles, from) {
    if (!tiles.length) return;
    this.uncovering = (this.uncovering ?? 0) + 1;
    const delay = new Map(tiles.map((i) => [i, this.grid.distance(i, from) * 0.14]));
    const total = 0.32 + Math.max(...delay.values());
    await this.tween(total, (k) => {
      const now = k * total;
      for (const i of tiles) {
        this.open[i] = Math.max(this.open[i], Math.min(1, Math.max(0, (now - delay.get(i)) / 0.32)));
      }
      this.paintLand();
    });
    this.uncovering -= 1;
    for (const c of this.state.cities) if (tiles.includes(c.pos)) this.dressCity(c);
  }

  float(text, tint, at, height = 1.1) {
    const tag = new Tag(420, 96, 0.62);
    tag.sprite.renderOrder = 20;
    drawFloat(tag, text, tint);
    this.world.add(tag.sprite);
    const base = at.clone().setY(at.y + height);
    this.tween(1.15, (k) => {
      tag.sprite.position.set(base.x, base.y + ease(Math.min(1, k * 1.4)) * 0.55, base.z + 0.1);
      tag.sprite.material.opacity = k < 0.65 ? 1 : 1 - (k - 0.65) / 0.35;
    }).then(() => tag.dispose());
  }

  burst(at, tint, count = 14, spread = 0.7) {
    const mesh = new THREE.InstancedMesh(
      BIT, new THREE.MeshBasicMaterial({ color: tint, transparent: true }), count);
    mesh.frustumCulled = false;
    const bits = Array.from({ length: count }, () => ({
      a: Math.random() * Math.PI * 2, d: spread * (0.4 + Math.random() * 0.6),
      h: 0.4 + Math.random() * 0.9, s: 0.04 + Math.random() * 0.07,
    }));
    this.world.add(mesh);
    this.tween(0.6, (k) => {
      bits.forEach((b, i) => {
        dummy.position.set(at.x + Math.cos(b.a) * b.d * k, at.y + 0.4 + b.h * k - 1.3 * k * k, at.z + Math.sin(b.a) * b.d * k);
        dummy.rotation.set(k * 6, b.a, 0);
        dummy.scale.setScalar(b.s * (1 - k * 0.7));
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.material.opacity = 1 - k * k;
    }).then(() => { mesh.removeFromParent(); mesh.material.dispose(); mesh.dispose(); });
  }

  turnTo(view, to) {
    const p = view.root.position;
    view.model.rotation.y = Math.atan2(to.x - p.x, to.z - p.z);
  }

  /** Play a list of rule events, then settle on the true state. */
  async play(events) {
    this.busy = (this.busy ?? 0) + 1;
    const watched = this.state;
    for (const e of events) {
      if (this.state !== watched) break;
      const act = this['on_' + e.k];
      if (act) await act.call(this, e);
    }
    this.busy -= 1;
    if (this.state === watched) this.sync();
  }

  async on_move(e) {
    const mine = e.owner === this.pid;
    const unit = unitById(this.state, e.id);
    const seenPath = e.path.some((i) => this.vis.has(i));
    if (!mine && !seenPath) return;
    let view = this.units.get(e.id);
    if (!view) {
      if (!unit) return;
      view = this.dressUnit(unit);
    }
    view.root.position.copy(this.footing(e.path[0]));
    if (!mine) await this.follow(e.path.find((i) => this.vis.has(i)));
    if (e.reveals[0].length) this.uncover(e.reveals[0], e.path[0]);
    for (let k = 1; k < e.path.length; k += 1) {
      const from = this.footing(e.path[k - 1]);
      const to = this.footing(e.path[k]);
      view.root.visible = mine || this.vis.has(e.path[k]) || this.vis.has(e.path[k - 1]);
      this.turnTo(view, to);
      if (view.root.visible) this.sound(view.type === 'dragon' ? 'wing' : 'step');
      if (e.reveals[k].length && mine) this.uncover(e.reveals[k], e.path[k]);
      const hop = view.type === 'dragon' ? 0.1 : view.type === 'knight' ? 0.2 : 0.13;
      await this.tween(view.type === 'knight' || view.type === 'dragon' ? 0.17 : 0.23, (t) => {
        view.root.position.lerpVectors(from, to, t);
        view.root.position.y += Math.sin(t * Math.PI) * hop;
        this.stale = true;
      });
    }
    view.root.visible = mine || this.vis.has(e.path[e.path.length - 1]);
    view.model.rotation.y = this.restingTurn(e.id);
    if (e.ambush && mine) this.float('Pusu!', '#ffb1a3', view.root.position);
  }

  async on_attack(e) {
    const seen = this.vis.has(e.from) || this.vis.has(e.pos);
    if (!seen) return;
    const attacker = this.units.get(e.id);
    const victim = e.victim ? this.units.get(e.victim) : null;
    const home = this.footing(e.from);
    const goal = e.victim ? this.footing(e.pos) : this.spot(e.pos, 0);
    if (attacker) { attacker.root.visible = true; this.turnTo(attacker, goal); }
    await this.follow(e.pos);

    const lunge = (view, from, to, reach) => this.tween(0.3, (t) => {
      const k = Math.sin(t * Math.PI) * reach;
      view.root.position.lerpVectors(from, to, k);
      view.root.position.y += Math.sin(t * Math.PI) * 0.16;
      this.stale = true;
    });

    if (e.type === 'archer' || e.type === 'mage') {
      this.sound(e.type === 'archer' ? 'bow' : 'magic');
      await this.missile(home, goal, e.type);
    } else if (e.type === 'dragon') {
      this.sound('fire');
      await this.breathe(home, goal);
    } else if (attacker) {
      const swing = lunge(attacker, home, goal, 0.55);
      await this.wait(0.13);
      this.sound(e.victim ? 'hit' : 'siege');
      swing.then(() => attacker.root.position.copy(home));
    }

    if (e.walls) {
      this.burst(this.spot(e.pos, 0.2), '#d8cfc0', 12);
      this.float(`Sur −${e.walls}`, '#e6ddcd', this.spot(e.pos), e.victim ? 1.55 : 1.0);
      const city = cityById(this.state, e.city);
      if (city) this.dressCity(city);
    }
    if (e.damage && victim) {
      this.burst(goal, '#ff5a3c');
      this.float(`−${e.damage}`, '#ff8d78', goal);
    }
    for (const hit of e.splash) {
      const view = this.units.get(hit.id);
      if (!view || !view.root.visible) continue;
      this.burst(view.root.position, e.type === 'mage' ? '#c9a6ff' : '#ff9a3c', 8);
      this.float(`−${hit.damage}`, '#ffb36b', view.root.position);
    }
    await this.wait(0.3);

    const fallen = e.dead.filter((id) => id !== e.id);
    const collapse = (id) => this.collapse(id);
    if (fallen.length) await Promise.all(fallen.map(collapse));
    if (e.counter) {
      if (victim && attacker && this.grid.distance(e.from, e.pos) === 1) {
        this.turnTo(victim, home);
        const back = lunge(victim, goal, home, 0.45);
        await this.wait(0.13);
        back.then(() => victim.root.position.copy(goal));
      } else if (victim) await this.missile(goal, home, victim.type);
      this.sound('hit');
      this.burst(home, '#ff5a3c', 8);
      this.float(`−${e.counter}`, '#ff8d78', home);
      await this.wait(0.3);
      if (e.dead.includes(e.id)) await collapse(e.id);
    }
    if (e.healed) this.float(`+${e.healed}`, '#b7f29a', home);
    if (e.veteran) {
      const view = this.units.get(e.veteran);
      if (view) { this.sound('level'); this.float('Kıdemli!', '#ffd257', view.root.position, 1.4); }
      await this.wait(0.35);
    }
    for (const view of [attacker, victim]) {
      if (view) view.model.rotation.y = this.restingTurn(view.id);
    }
  }

  async missile(from, to, type) {
    const tint = type === 'mage' ? '#d9b8ff' : '#f6e7c4';
    const shot = new THREE.Mesh(type === 'mage' ? ORB : ARROW, new THREE.MeshBasicMaterial({ color: tint }));
    const a = from.clone().setY(from.y + 0.75);
    const b = to.clone().setY(to.y + 0.45);
    this.world.add(shot);
    const arc = a.distanceTo(b) * 0.22;
    const next = new THREE.Vector3();
    await this.tween(0.32, (t) => {
      const at = (k, out) => { out.lerpVectors(a, b, k); out.y += Math.sin(k * Math.PI) * arc; return out; };
      at(t, shot.position);
      if (t < 0.98) shot.lookAt(at(t + 0.02, next));
      if (type === 'mage') shot.scale.setScalar(1 + Math.sin(t * 30) * 0.2);
    });
    shot.removeFromParent();
    if (type === 'mage') this.burst(to, '#c9a6ff', 20, 0.95);
  }

  async breathe(from, to) {
    const count = 26;
    const mesh = new THREE.InstancedMesh(BIT, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95 }), count);
    mesh.frustumCulled = false;
    const a = from.clone().setY(from.y + 1.1);
    const b = to.clone().setY(to.y + 0.3);
    const heat = ['#fff1b0', '#ffc04a', '#ff7a2a', '#e8391c'].map((c) => new THREE.Color(c));
    const puffs = Array.from({ length: count }, (_, i) => ({
      start: (i / count) * 0.6, dx: Math.random() - 0.5, dy: Math.random() - 0.5, dz: Math.random() - 0.5,
    }));
    this.world.add(mesh);
    await this.tween(0.6, (k) => {
      puffs.forEach((p, i) => {
        const t = Math.min(1, Math.max(0, (k - p.start) / 0.4));
        dummy.position.lerpVectors(a, b, t);
        dummy.position.x += p.dx * t * 0.9;
        dummy.position.y += p.dy * t * 0.5;
        dummy.position.z += p.dz * t * 0.9;
        dummy.rotation.set(t * 5, i, 0);
        dummy.scale.setScalar(t <= 0 || t >= 1 ? 0.0001 : 0.07 + t * 0.17);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        mesh.setColorAt(i, heat[Math.min(3, Math.floor(t * 4))]);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    });
    mesh.removeFromParent();
    mesh.material.dispose();
    mesh.dispose();
  }

  async collapse(id) {
    const view = this.units.get(id);
    if (!view || !view.root.visible) return;
    this.sound('fall');
    view.tag.sprite.visible = false;
    await this.tween(0.42, (t) => {
      view.model.rotation.x = -ease(t) * 1.4;
      view.model.position.y = -t * t * 0.5;
      view.model.scale.setScalar(FIGURE * (1 - t * 0.35));
      this.stale = true;
    });
    view.root.visible = false;
  }

  async on_capture(e) {
    if (e.by === this.pid && e.fresh.length) this.uncover(e.fresh, e.pos);
    if (!this.vis.has(e.pos)) return;
    await this.follow(e.pos);
    const city = cityById(this.state, e.city);
    this.dressCity(city);
    this.buildBorder();
    this.sound(e.by === this.pid ? 'capture' : 'loss');
    const tint = city.owner === NOBODY ? '#f7ecd6' : FACTIONS[this.state.players[e.by].faction].color;
    this.burst(this.spot(e.pos, 0.3), tint, 26, 1.1);
    const view = this.cities.get(city.id);
    await this.tween(0.45, (t) => {
      const k = t < 0.6 ? 0.6 + (t / 0.6) * 0.5 : 1.1 - ((t - 0.6) / 0.4) * 0.1;
      view.model.scale.setScalar(k * CITY_SIZE);
      this.stale = true;
    });
    view.model.scale.setScalar(CITY_SIZE);
    if (e.loot && e.by === this.pid) this.float(`+${e.loot} altın`, '#ffd257', this.spot(e.pos), 1.5);
  }

  async on_ruin(e) {
    if (e.owner !== this.pid) return;
    this.sound('treasure');
    this.paintLand();
    const text = { gold: `+${e.amount} altın`, veteran: 'Kıdemli!', map: 'Eski harita!' }[e.kind];
    this.burst(this.spot(e.pos, 0.2), '#ffd257', 20, 0.9);
    this.float(text, '#ffd257', this.spot(e.pos), 1.4);
    if (e.fresh) await this.uncover(e.fresh, e.pos);
    await this.wait(0.35);
  }

  async on_train(e) {
    if (e.owner === this.pid && e.fresh.length) this.uncover(e.fresh, e.pos);
    const unit = unitById(this.state, e.id);
    if (!unit || !this.vis.has(e.pos)) return;
    const view = this.dressUnit(unit);
    if (e.owner === this.pid) this.sound('train');
    await this.tween(0.3, (t) => {
      const k = t < 0.7 ? (t / 0.7) * 1.15 : 1.15 - ((t - 0.7) / 0.3) * 0.15;
      view.root.scale.setScalar(Math.max(0.01, k));
      this.stale = true;
    });
    view.root.scale.setScalar(1);
  }

  async on_upgrade(e) {
    if (!this.vis.has(e.pos)) return;
    const view = this.dressCity(cityById(this.state, e.city));
    if (e.owner === this.pid) this.sound('upgrade');
    this.burst(this.spot(e.pos, 0.1), '#ffe9b0', 22, 1);
    await this.tween(0.4, (t) => {
      view.model.scale.set(CITY_SIZE, CITY_SIZE * (0.55 + 0.45 * ease(t) + Math.sin(t * Math.PI) * 0.12), CITY_SIZE);
      this.stale = true;
    });
    view.model.scale.setScalar(CITY_SIZE);
    if (e.owner === this.pid) this.float(CITY.titles[e.level], '#ffd257', this.spot(e.pos), 1.7);
  }

  async on_turn(e) {
    if (e.pid !== this.pid) return;
    for (const h of e.heals) {
      const view = this.units.get(h.id);
      if (view) this.float(`+${h.amount}`, '#b7f29a', view.root.position);
    }
  }

  async on_fall(e) {
    this.sound(e.pid === this.pid ? 'defeat' : 'capture');
    await Promise.all(e.gone.map((id) => this.collapse(id)));
  }

  // ----------------------------------------------------------------- camera

  idealDistance() {
    // Aim for about five tiles across a phone held upright, more when wide.
    const across = this.camera.aspect < 1 ? 8.6 : 15;
    const fit = across / (2 * Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.aspect);
    return Math.min(30, Math.max(11, fit));
  }

  jump(tile) { this.target.copy(this.spot(tile)); this.clampTarget(); }

  /** Pan just enough to bring a tile into the open part of the screen. */
  async follow(tile, always = false) {
    if (tile === undefined || !this.state) return;
    const goal = this.spot(tile);
    const p = goal.clone().project(this.camera);
    const low = -1 + (2 * (this.inset.bottom + 70)) / this.height;
    const left = -1 + (2 * this.inset.left) / this.width;
    const inside = p.x > left + 0.22 && p.x < 0.78 && p.y > low && p.y < 0.66;
    if (inside && !always) return;
    const from = this.target.clone();
    await this.tween(0.28, (t) => { this.target.lerpVectors(from, goal, ease(t)); this.clampTarget(); });
  }

  clampTarget() {
    const limit = this.grid ? this.grid.R * 1.55 : 0;
    this.target.y = 0;
    if (this.target.length() > limit) this.target.setLength(limit);
  }

  placeCamera() {
    const pitch = 0.93;
    const d = this.distance;
    this.camera.position.set(
      this.target.x, this.target.y + Math.sin(pitch) * d, this.target.z + Math.cos(pitch) * d);
    this.camera.lookAt(this.target);
    // Slide the picture away from the panels instead of hiding tiles there.
    const dx = this.inset.left / 2;
    const dy = this.inset.bottom / 2;
    this.camera.setViewOffset(this.width, this.height, -dx, dy * 0.75, this.width, this.height);
    this.sun.position.set(this.target.x - 7, 13, this.target.z + 5);
    this.sun.target.position.copy(this.target);
    const box = Math.min(22, d * 0.75);
    const cam = this.sun.shadow.camera;
    if (Math.abs(cam.right - box) > 0.5) {
      cam.left = -box; cam.right = box; cam.top = box; cam.bottom = -box;
      cam.near = 1; cam.far = 40;
      cam.updateProjectionMatrix();
      this.stale = true;
    }
  }

  resize() {
    this.width = this.canvas.clientWidth || innerWidth;
    this.height = this.canvas.clientHeight || innerHeight;
    const wide = this.camera.aspect >= 1;
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    this.renderer.setSize(this.width, this.height, false);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    if (this.state && wide !== this.camera.aspect >= 1) this.distance = this.idealDistance();
    this.stale = true;
  }

  // ------------------------------------------------------------------ input

  groundAt(x, y) {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
    this.camera.updateMatrixWorld();
    ray.setFromCamera(ndc, this.camera);
    return ray.ray.intersectPlane(GROUND, new THREE.Vector3());
  }

  bindPointer() {
    const held = new Map();
    let moved = 0;
    let pinch = 0;
    const el = this.canvas;
    const spread = () => {
      const [a, b] = [...held.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      held.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (held.size === 1) moved = 0;
      if (held.size === 2) { pinch = spread(); moved = 99; }
    });
    el.addEventListener('pointermove', (e) => {
      const p = held.get(e.pointerId);
      if (!p || !this.state) return;
      if (held.size === 1) {
        moved += Math.hypot(e.clientX - p.x, e.clientY - p.y);
        if (moved > 9) {
          const a = this.groundAt(p.x, p.y);
          const b = this.groundAt(e.clientX, e.clientY);
          if (a && b) { this.target.add(a.sub(b)); this.clampTarget(); this.placeCamera(); this.stale = true; }
        }
      }
      p.x = e.clientX;
      p.y = e.clientY;
      if (held.size === 2) {
        const now = spread();
        if (pinch > 0 && now > 0) this.zoom(pinch / now);
        pinch = now;
      }
    });
    const drop = (e) => {
      if (!held.delete(e.pointerId)) return;
      if (e.type === 'pointerup' && !held.size && moved <= 9 && this.state) {
        const hit = this.groundAt(e.clientX, e.clientY);
        const tile = hit ? this.grid.pick(hit.x, hit.z) : -1;
        this.onTap(tile);
      }
    };
    el.addEventListener('pointerup', drop);
    el.addEventListener('pointercancel', drop);
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.zoom(Math.exp(Math.sign(e.deltaY) * 0.1));
    }, { passive: false });
  }

  zoom(factor) {
    this.distance = Math.min(34, Math.max(8, this.distance * factor));
    this.stale = true;
  }

  // --------------------------------------------------------------- showcase

  /** The menu's picture: a kingdom's champions on a small piece of its land. */
  show(faction) {
    if (this.stage?.faction === faction) return;
    this.clear();
    const group = new THREE.Group();
    const place = (object, x, y, z, scale, turn) => {
      object.position.set(x, y, z);
      object.scale.setScalar(scale);
      object.rotation.y = turn;
      group.add(object);
      return object;
    };
    const tile = (x, z, tint) => {
      const mesh = new THREE.Mesh(SCENERY.tile(), new THREE.MeshLambertMaterial({ vertexColors: true, color: tint }));
      mesh.receiveShadow = true;
      return place(mesh, x, 0, z, 1, 0);
    };
    const w = Math.sqrt(3);
    [[0, 0, 0], [-w, 0, 1], [w, 0, 2], [-w / 2, 1.5, 2], [w / 2, 1.5, 0], [-w / 2, -1.5, 1], [w / 2, -1.5, 0]]
      .forEach(([x, z, k]) => tile(x, z, TINT.plain[k]));
    const grow = (make, x, z, scale, tint) => {
      const mesh = new THREE.Mesh(make(), new THREE.MeshLambertMaterial({ vertexColors: true, color: tint }));
      mesh.castShadow = true;
      place(mesh, x, 0, z, scale, x * 3);
    };
    grow(SCENERY.pine, -2.2, -0.35, 1.5, PINES[0]);
    grow(SCENERY.pine, -1.75, -0.6, 1.2, PINES[1]);
    grow(SCENERY.pine, 2.25, 0.25, 1.4, PINES[2]);
    grow(SCENERY.oak, 2.3, -0.4, 1.3, OAKS[0]);
    place(cityModel(faction, 3, true), 0.0, 0, -1.35, 1.5, 0);
    const dragon = place(unitModel('dragon', faction), 0, 0, 0.35, 1.75, -0.32);
    place(unitModel('knight', faction), -1.55, 0, 0.75, 1.15, 0.35);
    place(unitModel('mage', faction), 1.55, 0, 0.7, 1.15, -0.35);
    place(unitModel('infantry', faction), -0.75, 0, 1.75, 1.12, 0.15);
    place(unitModel('archer', faction), 0.78, 0, 1.75, 1.12, -0.2);
    this.world.add(group);
    this.stage = { group, faction, dragon };
    this.stale = true;
  }

  endShow() {
    if (!this.stage) return;
    this.stage.group.removeFromParent();
    this.stage = null;
  }

  placeShowCamera() {
    const { width, height, inset } = this;
    const openW = Math.max(120, width - inset.left);
    const openH = Math.max(120, height - inset.bottom - (inset.top ?? 0));
    const tan = Math.tan((this.camera.fov * Math.PI) / 360);
    // Far enough that the group fits the free part of the screen both ways.
    const d = Math.max((5.6 / 2 / tan) * (height / openW), (5.3 / 2 / tan) * (height / openH));
    const sway = calm.matches ? 0 : Math.sin(this.time * 0.25) * 0.16;
    this.camera.position.set(Math.sin(sway) * d * 0.88, d * 0.42 + 0.95, Math.cos(sway) * d * 0.88);
    this.camera.lookAt(0, 0.95, 0.1);
    this.camera.setViewOffset(width, height,
      -inset.left / 2, (inset.bottom - (inset.top ?? 0)) / 2, width, height);
    this.sun.position.set(-6, 9, 7);
    this.sun.target.position.set(0, 0, 0);
    const cam = this.sun.shadow.camera;
    if (cam.right !== 5) {
      cam.left = -5; cam.right = 5; cam.top = 5; cam.bottom = -5; cam.near = 1; cam.far = 40;
      cam.updateProjectionMatrix();
    }
    this.stale = true;
  }

  // ------------------------------------------------------------------ frame

  frame(now) {
    const dt = Math.min(0.1, (now - this.last) / 1000);
    // Nothing is happening: half the frames look the same and save the battery.
    if (!this.tweens.length && now - this.last < 30) return;
    this.last = now;
    this.step(dt);
  }

  step(dt) {
    this.time += dt;
    const running = this.tweens;
    this.tweens = [];
    for (const t of running) {
      t.age += dt;
      const k = Math.min(1, t.age / t.length);
      t.step(k);
      if (k < 1) this.tweens.push(t); else t.done();
    }
    if (this.stage) {
      this.placeShowCamera();
      this.flap(this.stage.dragon, this.time, 0);
    } else if (this.state) {
      this.placeCamera();
      const beat = calm.matches ? 0 : this.time;
      for (const view of this.units.values()) {
        if (!view.root.visible) continue;
        if (view.type === 'dragon') this.flap(view.model, beat, view.phase);
        else {
          const b = Math.sin(beat * 2.2 + view.phase) * 0.014;
          view.model.userData.figure.scale.set(1 - b, 1 + b, 1 - b);
        }
      }
      const pulse = 0.5 + 0.5 * Math.sin(beat * 4);
      this.marks.hitFill.material.opacity = 0.3 + pulse * 0.25;
      this.marks.picked.material.opacity = 0.7 + pulse * 0.3;
      this.marks.ready.material.opacity = 0.55 + pulse * 0.45;
    }
    if (this.stale) { this.renderer.shadowMap.needsUpdate = true; this.stale = false; }
    this.renderer.render(this.scene, this.camera);
  }

  flap(model, time, phase) {
    const { wings, figure } = model.userData;
    const beat = calm.matches ? 0.4 : Math.sin(time * 3.4 + phase);
    wings[0].rotation.z = -(0.32 + beat * 0.38);
    wings[1].rotation.z = 0.32 + beat * 0.38;
    figure.position.y = 0.16 - beat * 0.03;
  }

  /** Small transparent pictures of each unit, for the panels. */
  portraits(faction) {
    this.pictures ??= {};
    if (this.pictures[faction]) return this.pictures[faction];
    const studio = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    studio.setSize(160, 160, false);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight('#fff4e0', '#8d6a70', 2));
    const sun = new THREE.DirectionalLight('#fff0d2', 2.4);
    sun.position.set(-3, 5, 5);
    scene.add(sun);
    const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 20);
    const out = {};
    for (const type of Object.keys(UNITS)) {
      const model = unitModel(type, faction);
      const big = type === 'dragon';
      model.rotation.y = -0.4;
      if (big) this.flap(model, 0.3, 0);
      scene.add(model);
      camera.position.set(0, big ? 1.35 : 1.05, big ? 4.3 : type === 'knight' ? 3.1 : 2.75);
      camera.lookAt(0, type === 'infantry' || type === 'archer' ? 0.52 : 0.62, 0);
      studio.render(scene, camera);
      out[type] = studio.domElement.toDataURL();
      model.removeFromParent();
    }
    studio.dispose();
    studio.forceContextLoss();
    this.pictures[faction] = out;
    return out;
  }
}

const ray = new THREE.Raycaster();
const GROUND = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const BIT = new THREE.TetrahedronGeometry(1, 0);
const ORB = new THREE.IcosahedronGeometry(0.14, 1);
const ARROW = new THREE.BoxGeometry(0.03, 0.03, 0.42);
