/**
 * The board: draws a game state in 3D and plays events back as animation.
 *
 * It never decides anything. `sync()` makes the scene match the state,
 * `play(events)` shows how it got there, and `onTap` reports which tile was
 * touched. Everything is drawn from what the player's kingdom can see.
 */

import * as THREE from '../vendor/three/three.module.min.js';
import { CITY, FACTIONS, UNITS } from './data.js';
import { Effects, arrowMesh, markTexture, slashMesh, waveMesh } from './effects.js';
import { Figure } from './figures.js';
import { gridFor } from './hex.js';
import { Land } from './land.js';
import {
  NOBODY, cityAt, cityById, gridOf, landOwner, targetsOf, unitById, visibleTo, wallsOf,
} from './rules.js';
import { Tag, drawFloat, drawHealth, drawPlate } from './tags.js';
import { chimneys, townShape } from './towns.js';

const SPENT = new THREE.Color('#b3aabb');
const WHITE = new THREE.Color('#ffffff');
const SKY = '#cbb6d2';
const TOWN_SIZE = 1.12;
/** Per unit: size on the board, height of its badge, how far it turns away. */
const BUILD = {
  infantry: { size: 0.54, badge: 1.08, turn: -0.25 },
  archer: { size: 0.54, badge: 1.08, turn: -0.3 },
  mage: { size: 0.52, badge: 1.08, turn: -0.2 },
  knight: { size: 0.5, badge: 1.36, turn: -0.72 },
  dragon: { size: 0.58, badge: 1.45, turn: 0.42 },
};
/** Seconds into a blow at which it lands. */
const IMPACT = { infantry: 0.3, knight: 0.34, archer: 0.28, mage: 0.34, dragon: 0.34 };

const ease = (t) => t * t * (3 - 2 * t);
const hash = (a, b) => {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const calm = matchMedia('(prefers-reduced-motion: reduce)');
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
    this.scene.background = new THREE.Color(SKY);
    this.camera = new THREE.PerspectiveCamera(30, 1, 1, 120);

    // Late-afternoon light: a warm sun, and shade that leans violet.
    this.scene.add(new THREE.HemisphereLight('#fff0e0', '#8a74a6', 1.65));
    this.sun = new THREE.DirectionalLight('#ffe6bd', 2.35);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.025;
    this.scene.add(this.sun, this.sun.target);

    this.world = new THREE.Group();
    this.scene.add(this.world);
    this.fx = new Effects(this.scene);
    this.shake = 0;
    this.slow = 0;
    this.sharpness = Math.min(2, devicePixelRatio || 1);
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
    // Per tile: how uncovered it is and how much in sight, both 0 to 1.
    this.open = new Float32Array(this.grid.size);
    this.lit = new Float32Array(this.grid.size);
    this.grid.cells.forEach((i) => {
      this.open[i] = state.players[pid].seen[i] ? 1 : 0;
      this.lit[i] = this.vis.has(i) ? 1 : 0;
    });
    this.land = new Land(this.grid, state.tiles, state.cities.map((c) => c.pos));
    this.world.add(this.land.group);
    this.paintLand();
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
    for (const u of this.units.values()) { u.tag.dispose(); u.figure.dispose(); }
    for (const c of this.cities.values()) c.tag.dispose();
    for (const m of Object.values(this.marks ?? {})) m.dispose();
    this.border?.geometry.dispose();
    this.land?.dispose();
    this.units.clear();
    this.cities.clear();
    this.world.clear();
    this.fx.clear();
    this.land = null;
    this.border = null;
    this.state = null;
  }

  spot(i, y = 0) {
    const { x, z } = this.grid.center(i);
    return new THREE.Vector3(x, y, z);
  }

  heightOf(i) { return this.land.heightOf(i); }

  /** Hand every tile's state to the land. Returns whether anything changed. */
  paintLand() {
    if (!this.land) return false;
    let changed = false;
    for (const i of this.grid.cells) changed = this.land.set(i, ease(this.open[i]), this.lit[i]) || changed;
    if (changed) this.stale = true;
    return changed;
  }

  /** Let tiles brighten and dim smoothly as things come in and out of sight. */
  driftSight(dt) {
    let moving = false;
    const pace = calm.matches ? 1 : dt * 3.4;
    for (const i of this.grid.cells) {
      const goal = this.vis.has(i) ? 1 : 0;
      const now = this.lit[i];
      if (now === goal) continue;
      this.lit[i] = now < goal ? Math.min(goal, now + pace) : Math.max(goal, now - pace);
      moving = true;
    }
    if (moving) this.paintLand();
  }

  // ------------------------------------------------------------ highlights

  buildMarks() {
    const make = (kind, tint, size, count) => {
      pictures[kind] ??= markTexture(kind);
      const mesh = new THREE.InstancedMesh(
        new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: tint, map: pictures[kind], transparent: true, depthWrite: false }), count);
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.renderOrder = 2;
      this.world.add(mesh);
      return mesh;
    };
    const n = this.grid.cells.length;
    this.marks = {
      move: make('move', '#fffbe6', 2.06, n),
      hit: make('hit', '#ff3a24', 2.08, n),
      picked: make('picked', '#ffd23f', 2.12, 1),
      ready: make('ring', '#fffbe6', 1.05, 64),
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
    put(this.marks.move, moves, 0.03);
    put(this.marks.hit, targets, 0.034);
    put(this.marks.picked, unit ?? city ? [unit ?? city] : [], 0.032);
    let k = 0;
    for (const pos of ready) {
      dummy.position.copy(this.footing(pos)).setY(this.heightOf(pos) + 0.036);
      dummy.scale.setScalar(1);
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
    const build = BUILD[unit.type];
    const figure = new Figure(unit.type, faction);
    figure.root.scale.setScalar(build.size);
    figure.root.rotation.y = this.restingTurn(unit.id, unit.type);
    figure.drift(hash(unit.id, 3) * 2);
    const tag = new Tag(112, 112, 0.42);
    tag.sprite.renderOrder = 12;
    tag.sprite.position.set(0.42, build.badge, 0.12);
    const root = new THREE.Group();
    root.add(figure.root, tag.sprite);
    root.position.copy(this.footing(unit.pos));
    this.world.add(root);
    view = { root, figure, tag, id: unit.id, type: unit.type, owner: unit.owner };
    this.units.set(unit.id, view);
    return view;
  }

  restingTurn(id, type) { return (hash(id, 9) - 0.5) * 0.4 + BUILD[type].turn; }

  dressUnit(unit) {
    const view = this.unitView(unit);
    const mine = unit.owner === this.pid;
    const spent = mine && this.state.current === this.pid && unit.moved
      && (unit.attacked || !targetsOf(this.state, unit, this.vis).length);
    drawHealth(view.tag, {
      hp: unit.hp, max: unit.max, vet: unit.vet, spent,
      color: FACTIONS[this.state.players[unit.owner].faction].color,
    });
    view.figure.material.color.copy(spent ? SPENT : WHITE);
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
      view = { root, tag, key: '', puff: hash(city.id, 4) };
      this.cities.set(city.id, view);
    }
    if (view.key !== key) {
      if (view.model) { view.model.removeFromParent(); view.model.dispose(); view.model.geometry.dispose(); }
      view.model = this.land.plant(townShape(owner, city.level, city.capital), [{ i: city.pos, x: 0, z: 0 }]);
      view.model.scale.setScalar(TOWN_SIZE);
      view.model.frustumCulled = true;
      view.root.add(view.model);
      view.chimneys = chimneys(owner, city.level, city.capital);
      view.key = key;
      this.stale = true;
    }
    const lit = this.vis.has(city.pos);
    view.tag.sprite.visible = this.open[city.pos] > 0.5;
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
    const band = (c, y, d, r0, r1, a0, a1) => {
      const [ax, az] = corner(c, (d + 5) % 6, r0);
      const [bx, bz] = corner(c, d, r0);
      const [cx, cz] = corner(c, (d + 5) % 6, r1);
      const [dx, dz] = corner(c, d, r1);
      pos.push(ax, y, az, cx, y, cz, bx, y, bz, bx, y, bz, cx, y, cz, dx, y, dz);
      for (const a of [a0, a1, a0, a0, a1, a1]) col.push(tmpColor.r, tmpColor.g, tmpColor.b, a);
    };
    for (const i of grid.cells) {
      const pid = owner.get(i);
      if (pid === NOBODY || !state.players[this.pid].seen[i]) continue;
      const c = grid.center(i);
      const y = this.heightOf(i) + 0.024;
      for (let d = 0; d < 6; d += 1) {
        const n = grid.step(i, d);
        if (n !== -1 && owner.get(n) === pid) continue;
        tmpColor.set(FACTIONS[state.players[pid].faction].color);
        band(c, y, d, 0.9, 0.52, 0.5, 0);
        band(c, y + 0.002, d, 0.97, 0.9, 1, 1);
        tmpColor.lerp(WHITE, 0.45);
        band(c, y + 0.004, d, 0.905, 0.885, 0.85, 0.85);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    this.border = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }));
    this.border.frustumCulled = false;
    this.border.renderOrder = 1;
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
      if (view.figure.word === 'run') view.figure.play('idle');
    }
    for (const [id, view] of this.units) {
      if (alive.has(id)) continue;
      view.tag.dispose();
      view.figure.dispose();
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

  /** Show a short-lived mesh: `shape(k)` poses it while it fades. */
  flash(mesh, seconds, shape) {
    this.world.add(mesh);
    return this.tween(seconds, shape).then(() => {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    });
  }

  wave(at, tint, radius = 1, seconds = 0.45) {
    const mesh = waveMesh(tint);
    mesh.position.copy(at).setY(at.y + 0.06);
    this.flash(mesh, seconds, (k) => {
      mesh.scale.setScalar(0.1 + radius * ease(Math.min(1, k * 1.2)));
      mesh.material.opacity = (1 - k) * 0.9;
    });
  }

  /** The arc a blade leaves in the air, in front of the one who swings it. */
  slash(from, to, tint = '#fff4d6') {
    const mesh = slashMesh(tint);
    const facing = Math.atan2(to.x - from.x, to.z - from.z);
    mesh.position.lerpVectors(from, to, 0.42).setY(from.y + 0.55);
    mesh.rotation.order = 'YXZ';
    this.flash(mesh, 0.22, (k) => {
      mesh.rotation.set(-Math.PI / 2 + 0.5, facing + Math.PI, 0.4 + 1.9 - k * 2.4);
      mesh.scale.setScalar(0.85 + k * 0.4);
      mesh.material.opacity = 1 - k * k;
    });
  }

  /** A struck figure flares white-hot for an instant and staggers. */
  wound(view, tint = '#ff5a3a') {
    view.figure.play('hit', { once: true, rate: 1.2, fade: 0.05 });
    const { emissive } = view.figure.material;
    this.tween(0.28, (k) => emissive.set(tint).multiplyScalar((1 - k) * 0.55)).then(() => emissive.set('#000000'));
  }

  jolt(power) { if (!calm.matches) this.shake = Math.max(this.shake, power); }

  turnTo(view, to) {
    const p = view.root.position;
    const goal = Math.atan2(to.x - p.x, to.z - p.z);
    const from = view.figure.root.rotation.y;
    const way = Math.atan2(Math.sin(goal - from), Math.cos(goal - from));
    this.tween(0.12, (k) => { view.figure.root.rotation.y = from + way * ease(k); });
  }

  /** Back to the camera-side pose figures stand in when nothing happens. */
  relax(view) {
    const goal = this.restingTurn(view.id, view.type);
    const from = view.figure.root.rotation.y;
    const way = Math.atan2(Math.sin(goal - from), Math.cos(goal - from));
    this.tween(0.25, (k) => { view.figure.root.rotation.y = from + way * ease(k); });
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
    const flies = view.type === 'dragon';
    const quick = flies || view.type === 'knight';
    if (e.path.length > 1) view.figure.play('run', { rate: Math.max(1, this.speed * 0.8) * (quick ? 1 : 1.25) });
    for (let k = 1; k < e.path.length; k += 1) {
      const from = this.footing(e.path[k - 1]);
      const to = this.footing(e.path[k]);
      view.root.visible = mine || this.vis.has(e.path[k]) || this.vis.has(e.path[k - 1]);
      this.turnTo(view, to);
      if (view.root.visible) this.sound(flies ? 'wing' : 'step');
      if (e.reveals[k].length && mine) this.uncover(e.reveals[k], e.path[k]);
      let trod = 0;
      await this.tween(quick ? 0.2 : 0.28, (t) => {
        view.root.position.lerpVectors(from, to, t);
        if (!flies && view.root.visible && t - trod > 0.45) {
          trod = t;
          this.fx.dust(view.root.position, quick ? 4 : 2);
        }
        this.stale = true;
      });
    }
    view.root.visible = mine || this.vis.has(e.path[e.path.length - 1]);
    view.figure.play('idle', { fade: 0.2 });
    this.relax(view);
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

    /** One side's blow, up to the moment it lands. */
    const strike = async (view, type, from, to, sound) => {
      const rate = 1.25;
      view?.figure.play('attack', { once: true, rate, fade: 0.08 });
      if (type === 'archer' || type === 'mage') {
        await this.wait(IMPACT[type] / rate);
        this.sound(type === 'archer' ? 'bow' : 'magic');
        await this.missile(view, from, to, type);
      } else if (type === 'dragon') {
        await this.wait(IMPACT.dragon / rate);
        this.sound('fire');
        await this.breathe(view, to);
      } else if (view) {
        this.tween(0.62, (t) => {
          view.root.position.lerpVectors(from, to, Math.sin(Math.min(1, t * 1.15) * Math.PI) * 0.34);
          this.stale = true;
        }).then(() => view.root.position.copy(from));
        await this.wait(IMPACT[type] / rate);
        this.slash(from, to, type === 'knight' ? '#ffe9a8' : '#fff4d6');
        this.sound(sound);
      }
    };
    await strike(attacker, e.type, home, goal, e.victim ? 'hit' : 'siege');

    if (e.walls) {
      this.fx.rubble(this.spot(e.pos, 0.45));
      this.jolt(0.09);
      this.float(`Sur −${e.walls}`, '#e6ddcd', this.spot(e.pos), e.victim ? 1.75 : 1.2);
      const city = cityById(this.state, e.city);
      if (city) this.dressCity(city);
    }
    if (e.damage && victim) {
      this.fx.hit(goal.clone().setY(goal.y + 0.5));
      this.wound(victim);
      this.jolt(0.02 + Math.min(0.1, e.damage * 0.008));
      this.float(`−${e.damage}`, '#ff8d78', goal);
    }
    for (const hit of e.splash) {
      const view = this.units.get(hit.id);
      if (!view || !view.root.visible) continue;
      this.fx.hit(view.root.position.clone().setY(view.root.position.y + 0.4), e.type === 'mage' ? ['#e9d6ff', '#b98aff'] : ['#ffd27a', '#ff7a2a']);
      this.wound(view, e.type === 'mage' ? '#a56bff' : '#ff7a2a');
      this.float(`−${hit.damage}`, '#ffb36b', view.root.position);
    }
    await this.wait(0.32);

    const fallen = e.dead.filter((id) => id !== e.id);
    const collapse = (id) => this.collapse(id);
    if (fallen.length) await Promise.all(fallen.map(collapse));
    if (e.counter) {
      if (victim) {
        this.turnTo(victim, home);
        const near = this.grid.distance(e.from, e.pos) === 1;
        await strike(victim, near && !['archer', 'mage', 'dragon'].includes(victim.type) ? victim.type : near && victim.type !== 'dragon' ? 'infantry' : victim.type, goal, home, 'hit');
      }
      this.sound('hit');
      this.fx.hit(home.clone().setY(home.y + 0.5));
      if (attacker) this.wound(attacker);
      this.float(`−${e.counter}`, '#ff8d78', home);
      await this.wait(0.32);
      if (e.dead.includes(e.id)) await collapse(e.id);
    }
    if (e.healed) {
      this.float(`+${e.healed}`, '#b7f29a', home);
      this.fx.twinkle(home.clone().setY(home.y + 0.5), ['#c9ff9a', '#8dffb0'], 14, 0.35);
    }
    if (e.veteran) {
      const view = this.units.get(e.veteran);
      if (view) {
        this.sound('level');
        this.float('Kıdemli!', '#ffd257', view.root.position, 1.6);
        this.wave(view.root.position, '#ffd257', 0.9);
        this.fx.twinkle(view.root.position.clone().setY(view.root.position.y + 0.6), undefined, 18, 0.4);
        view.figure.play('cheer', { once: true, rate: 1.5 });
      }
      await this.wait(0.4);
    }
    for (const view of [attacker, victim]) if (view && !view.fallen) this.relax(view);
  }

  async missile(view, from, to, type) {
    const magic = type === 'mage';
    const a = view?.root.visible && !magic ? view.figure.spot('handslot_l') : from.clone().setY(from.y + 0.75);
    if (magic && view?.root.visible) view.figure.spot('hand_r', a);
    const b = to.clone().setY(to.y + 0.5);
    const shot = magic ? new THREE.Object3D() : arrowMesh();
    this.world.add(shot);
    const arc = a.distanceTo(b) * (magic ? 0.08 : 0.2);
    const next = new THREE.Vector3();
    const at = (k, out) => { out.lerpVectors(a, b, k); out.y += Math.sin(k * Math.PI) * arc; return out; };
    if (magic) this.fx.spray({ at: a, count: 12, colors: ['#e9d6ff', '#b98aff'], glow: true, speed: [0.2, 0.8], up: [0, 0.8], fall: 0, life: [0.2, 0.4], size: [0.1, 0.2] });
    await this.tween(0.1 + a.distanceTo(b) * 0.075, (t) => {
      at(t, shot.position);
      if (t < 0.98) shot.lookAt(at(t + 0.02, next));
      if (magic) {
        this.fx.spray({ at: shot.position, count: 5, colors: ['#ffffff', '#d9b8ff', '#9a5bff'], glow: true, speed: [0, 0.25], up: [-0.1, 0.25], fall: 0, life: [0.14, 0.34], size: [0.22, 0.42], grow: 0.15, spread: 0.05 });
      }
    });
    shot.removeFromParent();
    if (magic) {
      this.wave(to, '#b98aff', 1.35);
      this.jolt(0.05);
      this.fx.spray({ at: b, count: 34, colors: ['#ffffff', '#d9b8ff', '#9a5bff', '#6be0ff'], glow: true, speed: [0.6, 3], up: [0.2, 2.6], fall: 2.4, drag: 2.4, life: [0.3, 0.7], size: [0.12, 0.28], grow: 0.2 });
    }
  }

  async breathe(view, to) {
    const mouth = new THREE.Vector3();
    const aim = to.clone().setY(to.y + 0.35);
    const start = () => (view?.root.visible ? view.figure.spot('d_jaw', mouth) : mouth.copy(aim).add(new THREE.Vector3(0, 1.4, 1)));
    let scorched = false;
    await this.tween(0.58, (k) => {
      this.fx.flame(start(), aim, 9);
      if (k > 0.35 && !scorched) {
        scorched = true;
        this.wave(to, '#ff9a3c', 1.3, 0.5);
        this.jolt(0.08);
      }
    });
    this.fx.spray({ at: aim, count: 26, colors: ['#fff2b8', '#ffc14a', '#ff6a26'], glow: true, speed: [0.4, 2.4], up: [0.6, 2.8], fall: 1.5, drag: 2, life: [0.3, 0.8], size: [0.12, 0.26], grow: 0.2, spread: 0.2 });
  }

  async collapse(id) {
    const view = this.units.get(id);
    if (!view || !view.root.visible) return;
    view.fallen = true;
    this.sound('fall');
    view.tag.sprite.visible = false;
    view.figure.play('death', { once: true, hold: true, rate: 1.3, fade: 0.06 });
    await this.tween(0.55, () => { this.stale = true; });
    this.fx.dust(view.root.position, 12);
    const pale = view.figure.faction === 'undead' ? ['#c8ffd8', '#8dffc0'] : ['#ffffff', '#fff0c8'];
    this.fx.spray({ at: view.root.position.clone().setY(view.root.position.y + 0.3), count: 14, colors: pale, glow: true, speed: [0.05, 0.3], up: [0.5, 1.3], fall: -0.2, drag: 0.8, life: [0.5, 1], size: [0.1, 0.2], grow: 0.4, spread: 0.25 });
    const { size } = BUILD[view.type];
    await this.tween(0.3, (t) => {
      view.figure.root.scale.setScalar(size * (1 - ease(t) * 0.9));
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
    const at = this.spot(e.pos, 0.4);
    this.wave(this.spot(e.pos), tint, 1.5, 0.7);
    this.fx.spray({ at, count: 40, colors: [tint, '#ffffff', '#ffd257'], speed: [0.5, 2.2], up: [1.8, 4], fall: 4.5, drag: 0.8, life: [0.7, 1.2], size: [0.07, 0.13], grow: 0.9, spread: 0.3 });
    this.fx.dust(this.spot(e.pos), 12);
    const unit = this.units.get(e.id);
    if (unit) unit.figure.play('cheer', { once: true, rate: 1.4 });
    const view = this.cities.get(city.id);
    await this.tween(0.5, (t) => {
      const k = t < 0.6 ? 0.55 + (t / 0.6) * 0.55 : 1.1 - ((t - 0.6) / 0.4) * 0.1;
      view.model.scale.set(TOWN_SIZE, TOWN_SIZE * k, TOWN_SIZE);
      this.stale = true;
    });
    view.model.scale.setScalar(TOWN_SIZE);
    if (e.loot && e.by === this.pid) this.float(`+${e.loot} altın`, '#ffd257', this.spot(e.pos), 1.7);
  }

  async on_ruin(e) {
    if (e.owner !== this.pid) return;
    this.sound('treasure');
    const text = { gold: `+${e.amount} altın`, veteran: 'Kıdemli!', map: 'Eski harita!' }[e.kind];
    this.wave(this.spot(e.pos), '#ffd257', 1.1, 0.6);
    this.fx.spray({ at: this.spot(e.pos, 0.4), count: 30, colors: ['#ffe27a', '#ffc23a', '#fff7cf'], glow: true, speed: [0.3, 1.6], up: [1.4, 3.4], fall: 4, drag: 0.8, life: [0.6, 1.1], size: [0.1, 0.2], grow: 0.4, spread: 0.2 });
    this.float(text, '#ffd257', this.spot(e.pos), 1.5);
    if (e.fresh) await this.uncover(e.fresh, e.pos);
    await this.wait(0.35);
  }

  async on_train(e) {
    if (e.owner === this.pid && e.fresh.length) this.uncover(e.fresh, e.pos);
    const unit = unitById(this.state, e.id);
    if (!unit || !this.vis.has(e.pos)) return;
    const view = this.dressUnit(unit);
    if (e.owner === this.pid) this.sound('train');
    this.wave(view.root.position, FACTIONS[this.state.players[e.owner].faction].color, 0.8, 0.5);
    this.fx.dust(view.root.position, 8);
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
    this.fx.dust(this.spot(e.pos), 18);
    this.fx.twinkle(this.spot(e.pos, 0.7), undefined, 26, 0.7);
    this.wave(this.spot(e.pos), '#ffe9b0', 1.4, 0.6);
    await this.tween(0.45, (t) => {
      view.model.scale.set(TOWN_SIZE, TOWN_SIZE * (0.4 + 0.6 * ease(t) + Math.sin(t * Math.PI) * 0.14), TOWN_SIZE);
      this.stale = true;
    });
    view.model.scale.setScalar(TOWN_SIZE);
    if (e.owner === this.pid) this.float(CITY.titles[e.level], '#ffd257', this.spot(e.pos), 1.7);
  }

  async on_turn(e) {
    if (e.pid !== this.pid) return;
    for (const h of e.heals) {
      const view = this.units.get(h.id);
      if (!view) continue;
      this.float(`+${h.amount}`, '#b7f29a', view.root.position);
      this.fx.twinkle(view.root.position.clone().setY(view.root.position.y + 0.5), ['#c9ff9a', '#8dffb0'], 8, 0.3);
    }
  }

  async on_fall(e) {
    this.sound(e.pid === this.pid ? 'defeat' : 'capture');
    await Promise.all(e.gone.map((id) => this.collapse(id)));
  }

  // ----------------------------------------------------------------- camera

  idealDistance() {
    // Aim for about five tiles across a phone held upright, more when wide.
    const across = this.camera.aspect < 1 ? 7.9 : 15;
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
    if (this.shake > 0.002) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake;
      this.camera.position.y += (Math.random() - 0.5) * this.shake;
    }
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
    this.renderer.setPixelRatio(this.sharpness);
    this.renderer.setSize(this.width, this.height, false);
    this.fx.resize((this.height * this.sharpness) / (2 * Math.tan((this.camera.fov * Math.PI) / 360)));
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

  /** The menu's picture: a kingdom's champions before their capital. */
  show(faction) {
    if (this.stage?.faction === faction) return;
    this.clear();
    const grid = gridFor(2);
    const kinds = {
      '0,-2': 'mountain', '1,-2': 'mountain', '2,-2': 'forest', '-1,-1': 'forest', '2,-1': 'forest', '-2,0': 'forest', '2,0': 'water', '1,1': 'water',
      '-2,1': 'water', '-2,2': 'water',
    };
    const tiles = new Array(grid.size).fill(null);
    for (const i of grid.cells) {
      const { q, r } = grid.at(i);
      tiles[i] = { t: kinds[`${q},${r}`] ?? 'plain', shade: hash(i, 6) };
    }
    const seat = grid.index(0, -1);
    const land = new Land(grid, tiles, [seat], { farms: false });
    for (const i of grid.cells) land.set(i, 1, 1);
    const at = grid.center(seat);
    const town = land.plant(townShape(faction, 3, true), [{ i: seat, x: at.x + 0.75, z: at.z + 0.1, scale: 1.4 }]);
    const cast = [
      ['dragon', 0, 0.1, 0.84, -0.3], ['knight', -1.62, 0.72, 0.62, 0.42], ['mage', 1.6, 0.7, 0.62, -0.42],
      ['infantry', -0.72, 1.72, 0.62, 0.2], ['archer', 0.8, 1.72, 0.62, -0.25],
    ].map(([type, x, z, size, turn]) => {
      const f = new Figure(type, faction);
      f.root.position.set(x, 0, z);
      f.root.scale.setScalar(size);
      f.root.rotation.y = turn;
      f.drift(Math.abs(x) + z);
      land.group.add(f.root);
      return f;
    });
    this.world.add(land.group);
    this.stage = { faction, land, cast, town };
    this.stale = true;
  }

  endShow() {
    if (!this.stage) return;
    this.stage.cast.forEach((f) => f.dispose());
    this.stage.land.dispose();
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
    const gap = now - this.last;
    const dt = Math.min(0.1, gap / 1000);
    // Nothing is happening: half the frames look the same and save the battery.
    if (!this.tweens.length && !this.fx.busy && gap < 30) return;
    this.last = now;
    this.keepPace(gap);
    this.step(dt);
  }

  /** On a phone that cannot keep up, trade sharpness for smoothness. */
  keepPace(gap) {
    if (document.hidden || gap > 400) return;
    this.slow = Math.max(0, this.slow + (gap > 46 ? 1 : -1.5));
    if (this.slow < 40) return;
    this.slow = 0;
    if (this.sharpness > 1) {
      this.sharpness = Math.max(1, this.sharpness * 0.8);
      this.resize();
    } else if (this.sun.shadow.mapSize.x > 1024) {
      this.sun.shadow.mapSize.set(1024, 1024);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
      this.stale = true;
    }
  }

  step(dt) {
    this.time += dt;
    this.ticks = (this.ticks ?? 0) + 1;
    const running = this.tweens;
    this.tweens = [];
    for (const t of running) {
      t.age += dt;
      const k = Math.min(1, t.age / t.length);
      t.step(k);
      if (k < 1) this.tweens.push(t); else t.done();
    }
    this.shake *= Math.exp(-dt * 9);
    const beat = calm.matches ? 0 : dt;
    if (this.stage) {
      this.placeShowCamera();
      this.stage.land.step(calm.matches ? 3 : this.time);
      for (const f of this.stage.cast) f.step(beat);
    } else if (this.state) {
      this.placeCamera();
      this.driftSight(dt);
      this.land.step(calm.matches ? 3 : this.time);
      this.camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(sight.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse));
      let active = false;
      for (const view of this.units.values()) {
        if (!view.root.visible) continue;
        view.bounds ??= new THREE.Sphere(new THREE.Vector3(), 1.3);
        view.bounds.center.copy(view.root.position);
        const near = frustum.intersectsSphere(view.bounds);
        view.figure.mesh.visible = near;
        // Reduced motion still plays blows and falls, just not the breathing.
        if (near || view.figure.word !== 'idle') view.figure.step(view.figure.word === 'idle' ? beat : dt * Math.max(1, this.speed));
        active ||= near && view.figure.word !== 'idle';
      }
      if (active && this.ticks % 2) this.stale = true; // shadows act along
      if (!calm.matches) this.breatheTowns(dt);
      const pulse = 0.5 + 0.5 * Math.sin(this.time * (calm.matches ? 0 : 4));
      this.marks.move.material.opacity = 0.86 + pulse * 0.14;
      this.marks.hit.material.opacity = 0.7 + pulse * 0.3;
      this.marks.picked.material.opacity = 0.72 + pulse * 0.28;
      this.marks.ready.material.opacity = 0.5 + pulse * 0.5;
    }
    this.fx.step(dt);
    if (this.stale) { this.renderer.shadowMap.needsUpdate = true; this.stale = false; }
    this.renderer.render(this.scene, this.camera);
  }

  /** Smoke from the chimneys in sight, and a glint over undisturbed ruins. */
  breatheTowns(dt) {
    for (const [id, view] of this.cities) {
      const city = cityById(this.state, id);
      if (!city || !this.vis.has(city.pos)) continue;
      view.puff -= dt;
      if (view.puff > 0 || !view.chimneys.length) continue;
      view.puff = 0.55 + Math.random() * 0.5;
      const c = view.chimneys[Math.floor(Math.random() * view.chimneys.length)];
      const undead = city.owner !== NOBODY && this.state.players[city.owner].faction === 'undead';
      this.fx.smoke(c.clone().multiplyScalar(TOWN_SIZE).add(view.root.position), undead ? ['#b8ffd0', '#7a6b96'] : undefined);
    }
    this.glint = (this.glint ?? 0) - dt;
    if (this.glint > 0) return;
    this.glint = 0.22;
    for (const i of this.grid.cells) if (this.state.tiles[i].ruin && this.lit[i] > 0.9 && Math.random() < 0.5) this.fx.twinkle(this.spot(i, 0.3));
  }

  /** Small transparent pictures of each unit, for the panels. */
  portraits(faction) {
    this.pictures ??= {};
    if (this.pictures[faction]) return this.pictures[faction];
    const studio = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    studio.setSize(160, 160, false);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight('#fff4e0', '#8d7aa6', 2));
    const sun = new THREE.DirectionalLight('#fff0d2', 2.4);
    sun.position.set(-3, 5, 5);
    scene.add(sun);
    const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 20);
    const out = {};
    for (const type of Object.keys(UNITS)) {
      const figure = new Figure(type, faction);
      figure.root.rotation.y = { knight: -0.7, dragon: 0.55 }[type] ?? -0.45;
      figure.step(0.3);
      scene.add(figure.root);
      const [y, away] = { dragon: [1.55, 10.4], knight: [1.45, 7.6], mage: [1.25, 6.8] }[type] ?? [1.08, 5.9];
      camera.position.set(0, y + away * 0.24, away);
      camera.lookAt(0, y, 0);
      studio.render(scene, camera);
      out[type] = studio.domElement.toDataURL();
      figure.dispose();
    }
    studio.dispose();
    studio.forceContextLoss();
    this.pictures[faction] = out;
    return out;
  }
}

const ray = new THREE.Raycaster();
const GROUND = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const frustum = new THREE.Frustum();
const sight = new THREE.Matrix4();
const pictures = {};
