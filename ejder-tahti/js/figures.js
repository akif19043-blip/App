/**
 * The armies: who wears what, and how they move.
 *
 * A figure is a soldier from the model pack dressed for a kingdom, standing on
 * a base in that kingdom's colour. Riders are a soldier and an animal sharing
 * one skeleton; the dragon's flight and the animals' gaits are written here as
 * formulas, the soldiers' moves come recorded in the pack. Models face +z.
 */

import * as THREE from '../vendor/three/three.module.min.js';
import { FACTIONS } from './data.js';
import { compose, invented, makeBones, recorded } from './pack.js';

/** Paint by swatch: 'atlas:column,row' or, for the animals, 'beast:name'. */
const STYLE = {
  human: {
    team: '#5aa0ff #1d4690', deep: '#2f6fd0 #17336e', trim: '#ffe08a #c98f2c', steel: '#eef3f6 #7f8d9b',
    hair: '#8a5a34 #4a2c1a', skin: null, leather: '#a86a44 #6b3d28',
    dragon: { hide: '#4f93e8 #173f8f', belly: '#ffe9b5 #d99c45', plate: '#fff0c4 #d59a42', membrane: '#ffcf6a #c8671f', horn: '#fff6df #c0a070', eye: '#fff27a #ffb52e' },
    mount: { hide: '#f3ece0 #a9998e', belly: '#d8c7b4 #9c8473', mane: '#8d5a34 #4c2c1c', hoof: '#5a4a48 #2b2227' },
  },
  elf: {
    team: '#3fe0c4 #08736e', deep: '#17a998 #0a5a5a', trim: '#f4f7d2 #a9bf78', steel: '#f4fbf0 #8fb0a6',
    hair: '#fff3c0 #c9a24f', skin: '#ffe6cf #e0a78c', leather: '#7f9a5a #45603a',
    dragon: { hide: '#3cc79a #0d5f5a', belly: '#f3f8d8 #a8c087', plate: '#fbffe6 #a9c58d', membrane: '#c9f29a #3b9a6a', horn: '#fffdf0 #c4c79a', eye: '#fffbd0 #ffe14a' },
    mount: { hide: '#c98f5e #7a4a34', belly: '#fff0d8 #c9a686', mane: '#fff0d8 #c9a686', hoof: '#4a3a34 #241c1c' },
  },
  orc: {
    team: '#ff6a4a #97182a', deep: '#cf3a2c #6e1424', trim: '#f0dcae #a98350', steel: '#b9b4b4 #5a5058',
    hair: '#3a2b2f #1c1216', skin: '#a9cf5e #4c7a33', leather: '#8d5636 #4f2b20',
    dragon: { hide: '#e8482f #6d1026', belly: '#ffc97a #c26a2a', plate: '#ffd98f #c0702c', membrane: '#ff9a3c #9c2418', horn: '#4d3c42 #1f151b', eye: '#fff27a #ffb52e' },
    mount: { hide: '#7a5a4a #3a2426', belly: '#c08a6a #7a4c3c', mane: '#3a2428 #1b1014', hoof: '#2f2226 #160f12' },
  },
  undead: {
    team: '#bd86ff #4b2391', deep: '#8a54d8 #391a72', trim: '#b8ffcf #3f9a7a', steel: '#a7a9bd #4b4a66',
    hair: '#d8d3e6 #7d7799', skin: null, leather: '#6b5a72 #362b45',
    dragon: { hide: '#efe6d2 #7f6f86', belly: '#8a76a8 #43305e', plate: '#c9b6e0 #5e4585', membrane: '#a565f0 #3c1a7d', horn: '#3c3350 #181227', eye: '#c8ffd8 #46f0a0' },
    mount: { hide: '#5a5068 #241c33', belly: '#3d3450 #1a1428', mane: '#b06cff #4a1f96', hoof: '#1f1a2a #0f0c18', eye: '#c8ffd8 #46f0a0', skull: '#f3ead6 #a99a90' },
  },
};

/** Which swatches of each KayKit figure become the kingdom's cloth. */
function wardrobe(faction) {
  const s = STYLE[faction];
  const skin = s.skin ? { '0,0': s.skin } : {};
  const beast = (table) => Object.fromEntries(Object.entries(table).map(([k, v]) => [`beast:${k}`, v]));
  return {
    knight: { ...skin, 'knight:0,1': s.team, 'knight:7,1': s.deep, 'knight:7,0': s.team, 'knight:2,1': s.trim },
    barbarian: { ...skin, 'barbarian:1,1': s.team, 'barbarian:0,1': s.team, 'barbarian:7,0': s.deep, 'barbarian:1,0': s.hair },
    rogue: { ...skin, 'rogue:0,1': s.team, 'rogue:1,1': s.deep, 'rogue:1,0': s.hair },
    mage: {
      ...skin, 'mage:0,1': s.team, 'mage:1,1': s.team, 'mage:2,1': s.deep, 'mage:7,1': s.deep, 'mage:7,2': s.skin ?? undefined,
      'mage:5,0': s.trim, 'mage:1,0': s.hair,
    },
    skeleton: { 'skeleton:2,2': s.team, 'skeleton:3,0': s.steel, 'skeleton:1,2': s.trim },
    shield: { '6,1': s.team, '5,1': s.deep, 'barbarian:4,1': s.team, 'barbarian:0,2': s.trim, 'barbarian:2,2': s.deep, 'skeleton:6,0': s.deep, 'skeleton:7,0': s.team, 'skeleton:4,2': s.team },
    gear: { 'beast:horn': '#fff6df #c9ab7c', 'beast:skin': s.skin ?? undefined, 'mage:6,2': s.team },
    mount: { ...beast({ team: s.team, trim: s.trim }), ...beast(s.mount) },
    dragon: beast(s.dragon),
  };
}

/** [figure, wardrobe key, gear..., animal]. Shields and cloth take the colour. */
const KITS = {
  human: {
    infantry: [['knight', 'sword'], ['shield_tower']],
    archer: [['rogue', 'bow', 'quiver'], []],
    knight: [['knight', 'sword'], ['shield_kite'], 'horse'],
    mage: [['mage', 'magehat', 'staff'], []],
  },
  elf: {
    infantry: [['rogue', 'ears', 'sword'], ['shield_round']],
    archer: [['hooded', 'bow', 'quiver'], []],
    knight: [['rogue', 'ears', 'greatsword'], [], 'stag'],
    mage: [['mage', 'ears', 'staff'], []],
  },
  orc: {
    infantry: [['barbarian', 'tusks', 'axe'], ['shield_wood']],
    archer: [['barbarian', 'tusks', 'bow', 'quiver'], []],
    knight: [['barbarian', 'bearhat', 'tusks', 'greataxe'], [], 'boar'],
    mage: [['mage', 'magehat', 'tusks', 'bone_staff'], []],
  },
  undead: {
    infantry: [['bones', 'bone_blade'], ['bone_buckler']],
    archer: [['bonehood', 'bow', 'bone_quiver'], []],
    knight: [['boneguard', 'bone_axe'], ['bone_shield'], 'dread'],
    mage: [['bonemage', 'bone_staff'], []],
  },
};
const CLOTHES = {
  knight: 'knight', barbarian: 'barbarian', bearhat: null, rogue: 'rogue', hooded: 'rogue', mage: 'mage', magehat: 'mage',
  bones: 'skeleton', boneguard: 'skeleton', bonehood: 'skeleton', bonemage: 'skeleton',
};

// -------------------------------------------------------------------- base

/** The round stand, in the kingdom's colour: what tells friend from foe. */
function stand(faction, radius) {
  const team = new THREE.Color(FACTIONS[faction].color);
  const rim = team.clone().lerp(new THREE.Color('#ffffff'), 0.22);
  const low = team.clone().lerp(new THREE.Color('#1c0a22'), 0.5);
  const top = team.clone().lerp(new THREE.Color('#2a1a24'), 0.62);
  const rings = [
    [0, 0.07, top], [0.76, 0.07, top], [0.8, 0.12, rim], [0.94, 0.12, rim], [1, 0.07, team], [1, -0.02, low],
  ];
  const n = 28;
  const pos = [];
  const nrm = [];
  const col = [];
  const tri = [];
  for (let k = 0; k < rings.length - 1; k += 1) {
    const [r0, y0, c0] = rings[k];
    const [r1, y1, c1] = rings[k + 1];
    const slope = new THREE.Vector2(y0 - y1, r1 - r0).normalize();
    for (let i = 0; i <= n; i += 1) {
      const a = (i / n) * Math.PI * 2;
      const x = Math.sin(a);
      const z = Math.cos(a);
      pos.push(x * r0 * radius, y0, z * r0 * radius, x * r1 * radius, y1, z * r1 * radius);
      nrm.push(x * slope.x, slope.y, z * slope.x, x * slope.x, slope.y, z * slope.x);
      col.push(c0.r, c0.g, c0.b, c1.r, c1.g, c1.b);
      if (i < n) {
        const b = (k * (n + 1) + i) * 2;
        tri.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(tri);
  return g;
}

// ---------------------------------------------------------------- material

/** Lambert plus a warm edge light, which lifts figures off the map. */
export function figureMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#000000' });
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float edge = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
      float sky = 0.35 + 0.65 * clamp(dot(normal, normalize(vec3(0.35, 0.9, 0.1))), 0.0, 1.0);
      outgoingLight += (diffuseColor.rgb * 0.75 + vec3(0.12, 0.10, 0.08)) * pow(edge, 2.6) * sky * 1.5;
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'figure';
  return m;
}

// ------------------------------------------------------------------ motion

const wave = (t, shift = 0) => Math.sin((t + shift) * Math.PI * 2);
const bump = (t, from, to) => (t <= from || t >= to ? 0 : Math.sin(((t - from) / (to - from)) * Math.PI));

const GAIT = {
  idle: (rig) => invented('idle', 2.4, rig, (t) => ({
    'm_body@': [0, wave(t) * 0.012, 0], m_neck: [wave(t, 0.1) * 0.035, 0, 0], m_head: [0.05 + wave(t, 0.3) * 0.06, wave(t, 0.15) * 0.08, 0],
    m_tail: [0.05, 0, wave(t) * 0.22], m_fl: [0, 0, 0], m_fr: [0, 0, 0], m_bl: [0, 0, 0], m_br: [0, 0, 0],
    m_fl2: [0, 0, 0], m_fr2: [0, 0, 0], m_bl2: [0, 0, 0], m_br2: [0, 0, 0],
  })),
  run: (rig) => invented('run', 0.46, rig, (t) => {
    const leg = (name, shift, hind) => {
      const s = wave(t, shift);
      return { [`m_${name}`]: [-s * 0.85, 0, 0], [`m_${name}2`]: [(hind ? 0.75 : 0.95) * Math.max(0, wave(t, shift + 0.28)), 0, 0] };
    };
    return {
      'm_body@': [0, 0.08 + wave(t, 0.1) * 0.09, 0], m_body: [wave(t, 0.35) * 0.1, 0, 0],
      m_neck: [0.12 + wave(t, 0.6) * 0.14, 0, 0], m_head: [0.05 - wave(t, 0.6) * 0.1, 0, 0], m_tail: [0.75 + wave(t) * 0.2, 0, 0],
      ...leg('fl', 0, false), ...leg('fr', 0.1, false), ...leg('bl', 0.5, true), ...leg('br', 0.6, true),
    };
  }),
  attack: (rig) => invented('attack', 0.9, rig, (t) => {
    const up = bump(t, 0, 0.75);
    return {
      'm_body@': [0, up * 0.2, 0], m_body: [-up * 0.42, 0, 0], m_neck: [up * 0.1, 0, 0], m_head: [up * 0.25, 0, 0], m_tail: [up * 0.6, 0, 0],
      m_fl: [-up * 1.0, 0, 0], m_fr: [-up * 0.7, 0, 0], m_bl: [up * 0.42, 0, 0], m_br: [up * 0.42, 0, 0],
      m_fl2: [up * 1.3, 0, 0], m_fr2: [up * 1.1, 0, 0], m_bl2: [0, 0, 0], m_br2: [0, 0, 0],
    };
  }),
  hit: (rig) => invented('hit', 0.6, rig, (t) => {
    const k = bump(t, 0, 1);
    return { m_body: [-k * 0.12, 0, k * 0.1], m_neck: [-k * 0.25, 0, 0], m_head: [k * 0.3, k * 0.25, 0], 'm_body@': [0, 0, -k * 0.1] };
  }),
  death: (rig) => invented('death', 0.8, rig, (t) => {
    const k = t * t * (3 - 2 * t);
    return {
      m_body: [k * 0.1, 0, k * 1.35], 'm_body@': [k * -0.2, -k * 0.45, 0], m_neck: [k * 0.4, 0, 0], m_head: [k * 0.3, 0, 0],
      m_fl: [-k * 0.6, 0, 0], m_fr: [-k * 0.4, 0, 0], m_bl: [k * 0.4, 0, 0], m_br: [k * 0.5, 0, 0],
    };
  }),
};

/** One beat of the wings; `lift` is how far off the ground the body rides. */
function wings(t, reach, lift) {
  const beat = wave(t);
  const late = wave(t, -0.13);
  const out = { 'd_body@': [0, lift - beat * 0.09, 0] };
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    out[`d_wing${side}1`] = [0, 0, s * (0.08 + beat * reach)];
    out[`d_wing${side}2`] = [0, 0, s * (-0.05 + late * reach * 0.75)];
    out[`d_wing${side}3`] = [0, 0, s * (-0.1 + wave(t, -0.24) * reach * 0.8)];
  }
  return out;
}
const FLIGHT = {
  idle: () => invented('idle', 2.2, 'dragon', (t) => ({
    ...wings(t, 0.34, 0.16), d_body: [-0.05, 0, 0], d_chest: [wave(t, 0.1) * 0.03, 0, 0],
    d_neck1: [wave(t, 0.2) * 0.05, 0, 0], d_neck2: [wave(t, 0.3) * 0.05, wave(t, 0.1) * 0.05, 0], d_head: [0.04 + wave(t, 0.45) * 0.05, wave(t, 0.05) * 0.1, 0],
    d_jaw: [0.05 + Math.max(0, wave(t, 0.2)) * 0.05, 0, 0],
    d_tail1: [wave(t, 0.5) * 0.05, wave(t) * 0.12, 0], d_tail2: [0, wave(t, -0.12) * 0.2, 0], d_tail3: [-0.1, wave(t, -0.24) * 0.3, 0],
    d_legL: [0.15 + wave(t) * 0.04, 0, 0], d_legR: [0.15 + wave(t) * 0.04, 0, 0], d_footL: [0.2, 0, 0], d_footR: [0.2, 0, 0],
    d_armL: [wave(t, 0.2) * 0.06, 0, 0], d_armR: [wave(t, 0.3) * 0.06, 0, 0], d_handL: [0, 0, 0], d_handR: [0, 0, 0],
  }), 24),
  run: () => invented('run', 0.62, 'dragon', (t) => ({
    ...wings(t, 0.62, 0.62), d_body: [0.32, 0, 0], d_chest: [0.05, 0, 0], d_neck1: [0.2, 0, 0], d_neck2: [0.12, 0, 0], d_head: [-0.55, 0, 0], d_jaw: [0.04, 0, 0],
    d_tail1: [-0.05 + wave(t, 0.5) * 0.08, 0, 0], d_tail2: [wave(t, 0.35) * 0.1, 0, 0], d_tail3: [wave(t, 0.2) * 0.14, 0, 0],
    d_legL: [0.75, 0, 0], d_legR: [0.75, 0, 0], d_footL: [0.6, 0, 0], d_footR: [0.6, 0, 0],
    d_armL: [0.5, 0, 0], d_armR: [0.5, 0, 0], d_handL: [0.4, 0, 0], d_handR: [0.4, 0, 0],
  })),
  attack: () => invented('attack', 1.25, 'dragon', (t) => {
    const draw = bump(t, 0, 0.36);
    const blow = bump(t, 0.24, 1);
    return {
      ...wings(t * 1.5, 0.3 + blow * 0.12, 0.2 + draw * 0.16), d_body: [-draw * 0.14 + blow * 0.1, 0, 0], d_chest: [-draw * 0.16 + blow * 0.12, 0, 0],
      d_neck1: [-draw * 0.4 + blow * 0.45, 0, 0], d_neck2: [-draw * 0.4 + blow * 0.4, 0, 0], d_head: [draw * 0.5 - blow * 0.45, 0, 0], d_jaw: [blow * 0.62, 0, 0],
      d_tail1: [draw * 0.2, 0, 0], d_tail2: [blow * 0.15, 0, 0], d_tail3: [0, 0, 0], d_legL: [0.2, 0, 0], d_legR: [0.2, 0, 0],
    };
  }, 24),
  hit: () => invented('hit', 0.6, 'dragon', (t) => {
    const k = bump(t, 0, 1);
    return { ...wings(t, 0.4, 0.16), d_body: [-k * 0.2, 0, k * 0.12], d_neck1: [-k * 0.25, k * 0.2, 0], d_neck2: [-k * 0.2, k * 0.2, 0], d_head: [k * 0.3, k * 0.25, 0], d_jaw: [k * 0.4, 0, 0] };
  }),
  death: () => invented('death', 1.0, 'dragon', (t) => {
    const k = t * t * (3 - 2 * t);
    return {
      'd_body@': [0, 0.16 - k * 0.62, 0], d_body: [k * 0.25, 0, k * 0.5], d_chest: [k * 0.3, 0, 0], d_neck1: [k * 0.65, k * 0.3, 0], d_neck2: [k * 0.6, k * 0.3, 0], d_head: [-k * 0.4, k * 0.2, 0], d_jaw: [k * 0.35, 0, 0],
      d_wingL1: [0, 0, -k * 0.7], d_wingR1: [0, 0, k * 0.7], d_wingL2: [0, 0, -k * 0.4], d_wingR2: [0, 0, k * 0.4], d_tail1: [-k * 0.2, k * 0.3, 0], d_tail2: [0, k * 0.5, 0],
    };
  }),
};
GAIT.cheer = GAIT.attack;
FLIGHT.cheer = FLIGHT.attack;

const STRIKE = { infantry: 'slash', archer: 'shoot', mage: 'cast', knight: 'ride_slash' };

/** The clips behind one word such as 'run', for this kind of figure. */
function moves(type, faction, word, animal) {
  if (type === 'dragon') return [FLIGHT[word]()];
  if (animal) {
    const rider = { idle: 'ride', run: 'ride', attack: 'ride_slash', hit: 'ride_hit', death: 'ride_hit', cheer: 'ride_cheer' }[word];
    return [recorded(rider), GAIT[word](animal)];
  }
  if (word === 'attack') return [recorded(faction === 'orc' && type === 'infantry' ? 'chop' : STRIKE[type])];
  if (word === 'idle') return [recorded('idle')];
  return [recorded(word)];
}

// ------------------------------------------------------------------ actors

const dressed = new Map();
const SEAT = -0.4;

function geometryOf(type, faction) {
  const key = `${type}/${faction}`;
  if (dressed.has(key)) return dressed.get(key);
  const paint = wardrobe(faction);
  let made;
  if (type === 'dragon') {
    made = { rigs: ['dragon'], pieces: [{ part: 'dragon', paint: paint.dragon }], radius: 0.98 };
  } else {
    const [body, shields, animal] = KITS[faction][type];
    const rigs = animal ? [animal, 'figure'] : ['figure'];
    const shift = animal ? makeBones(animal).bones.length : 0;
    const pieces = body.map((part) => ({ part, paint: CLOTHES[part] ? paint[CLOTHES[part]] : paint.gear, bones: shift }));
    shields.forEach((part) => pieces.push({ part, paint: paint.shield, bones: shift }));
    if (animal) pieces.push({ part: animal, paint: paint.mount });
    made = { rigs, pieces, animal, radius: animal ? 0.98 : 0.74 };
  }
  const total = made.rigs.reduce((n, rig) => n + makeBones(rig).bones.length, 0);
  made.pieces.push({ geometry: stand(faction, made.radius), bones: total });
  made.geometry = compose(made.pieces, { skinned: true });
  dressed.set(key, made);
  return made;
}

/** A living figure: `root` to place, `play` to act, `step` every frame. */
export class Figure {
  constructor(type, faction) {
    this.type = type;
    this.faction = faction;
    const { geometry, rigs, animal } = geometryOf(type, faction);
    this.animal = animal;
    this.root = new THREE.Group();
    this.material = figureMaterial();
    this.mesh = new THREE.SkinnedMesh(geometry, this.material);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    const sets = rigs.map(makeBones);
    const foot = new THREE.Bone();
    foot.name = 'stand';
    const bones = [...sets.flatMap((s) => s.bones), foot];
    const inverses = [...sets.flatMap((s) => s.inverses), new THREE.Matrix4()];
    this.mesh.add(sets[0].bones[0], foot);
    if (animal) {
      const saddle = sets[0].bones.find((b) => b.name === 'm_saddle');
      sets[1].bones[0].position.set(0, SEAT, -0.04);
      saddle.add(sets[1].bones[0]);
    }
    this.bones = new Map(bones.map((b) => [b.name, b]));
    this.mesh.bind(new THREE.Skeleton(bones, inverses), new THREE.Matrix4());
    this.root.add(this.mesh);
    this.mixer = new THREE.AnimationMixer(this.mesh);
    this.running = [];
    this.play('idle', { fade: 0 });
  }

  /**
   * Switch to a clip by name. One-shot clips return to idle on their own
   * unless `hold` keeps the last pose; resolves nothing, ask `length` instead.
   */
  play(word, { once = false, hold = false, rate = 1, fade = 0.12 } = {}) {
    if (this.word === word && !once) return;
    this.word = word;
    const next = moves(this.type, this.faction, word, this.animal).map((clip) => {
      const action = this.mixer.clipAction(clip);
      action.reset();
      action.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
      action.clampWhenFinished = true;
      action.setEffectiveTimeScale(rate).setEffectiveWeight(1);
      return action;
    });
    for (const a of this.running) if (!next.includes(a)) { if (fade) a.fadeOut(fade); else a.stop(); }
    for (const a of next) { if (fade && !this.running.includes(a)) a.fadeIn(fade); a.play(); }
    this.running = next;
    this.until = once && !hold ? Math.min(...next.map((a) => a.getClip().duration)) / rate - fade : Infinity;
    this.age = 0;
  }

  step(dt) {
    this.age += dt;
    if (this.age > this.until) this.play('idle', { fade: 0.18 });
    this.mixer.update(dt);
  }

  /** Start the idle loop somewhere in the middle, so armies do not breathe as one. */
  drift(seconds) { this.mixer.update(seconds); }

  /** World position of a bone: a mouth to breathe from, a hand to throw from. */
  spot(bone, out = new THREE.Vector3()) {
    this.root.updateWorldMatrix(true, true);
    return out.setFromMatrixPosition(this.bones.get(bone).matrixWorld);
  }

  dispose() {
    this.mixer.stopAllAction();
    this.mesh.skeleton.dispose();
    this.material.dispose();
    this.root.removeFromParent();
  }
}
