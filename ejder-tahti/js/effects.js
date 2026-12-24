/**
 * Sparks, dust, smoke, flame and blades of light.
 *
 * Every particle lives in one of two point clouds (glowing or solid), so a
 * whole battle's worth costs two draw calls and nothing is created per hit.
 */

import * as THREE from '../vendor/three/three.module.min.js';

const POOL = 420;

/** A soft round dot; the shader squeezes it into a crisper bead for sparks. */
class Cloud {
  constructor(glow) {
    this.live = [];
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(POOL * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.look = new THREE.BufferAttribute(new Float32Array(POOL * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.size = new THREE.BufferAttribute(new Float32Array(POOL), 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos);
    g.setAttribute('look', this.look);
    g.setAttribute('size', this.size);
    g.setDrawRange(0, 0);
    this.material = new THREE.ShaderMaterial({
      uniforms: { zoom: { value: 1 } },
      transparent: true, depthWrite: false,
      // Light added to sunlit grass would vanish, so glowing dots also cover a
      // little of what is behind them.
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `
        attribute vec4 look; attribute float size; uniform float zoom; varying vec4 vLook;
        void main() {
          vLook = look;
          vec4 p = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * p;
          gl_PointSize = size * zoom / -p.z;
        }`,
      fragmentShader: `
        varying vec4 vLook;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          if (d > 1.0) discard;
          float a = vLook.a * smoothstep(1.0, ${glow ? '0.15' : '0.55'}, d);
          gl_FragColor = vec4(vLook.rgb, 1.0);
          #include <colorspace_fragment>
          gl_FragColor = vec4(gl_FragColor.rgb * a, a * ${glow ? '0.72' : '1.0'});
        }`,
    });
    this.points = new THREE.Points(g, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = glow ? 9 : 8;
  }

  step(dt) {
    let n = 0;
    for (const p of this.live) {
      p.age += dt;
      if (p.age >= p.life) continue;
      this.live[n] = p;
      const drag = Math.exp(-p.drag * dt);
      p.vx *= drag; p.vz *= drag;
      p.vy = p.vy * drag - p.fall * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < p.floor) { p.y = p.floor; p.vy *= -0.35; }
      if (p.age >= 0) {
        const t = p.age / p.life;
        const i = n;
        this.pos.setXYZ(i, p.x, p.y, p.z);
        const fade = Math.min(1, t * 8) * (1 - t) ** 0.8;
        this.look.setXYZW(i, p.r, p.g, p.b, p.alpha * fade);
        this.size.setX(i, p.from + (p.to - p.from) * t);
      } else this.size.setX(n, 0);
      n += 1;
    }
    this.live.length = n;
    this.points.geometry.setDrawRange(0, n);
    if (n) { this.pos.needsUpdate = true; this.look.needsUpdate = true; this.size.needsUpdate = true; }
  }
}

const tint = new THREE.Color();
const range = (v) => (Array.isArray(v) ? v[0] + Math.random() * (v[1] - v[0]) : v);

export class Effects {
  constructor(scene) {
    this.glow = new Cloud(true);
    this.solid = new Cloud(false);
    this.scene = scene;
    scene.add(this.glow.points, this.solid.points);
  }

  get busy() { return this.glow.live.length + this.solid.live.length > 0; }

  clear() { this.glow.live.length = 0; this.solid.live.length = 0; }

  /** Tell the shader how many pixels a unit is at distance one. */
  resize(pixels) { this.glow.material.uniforms.zoom.value = pixels; this.solid.material.uniforms.zoom.value = pixels; }

  step(dt) { this.glow.step(dt); this.solid.step(dt); }

  /**
   * Throw particles from a point. Numbers may be [low, high] ranges; `toward`
   * adds a direction, `delay` spreads their birth over time.
   */
  spray({
    at, count = 12, colors = ['#ffffff'], glow = false, speed = [0.5, 1.5], up = [0.5, 1.5], fall = 3, drag = 1.5,
    life = [0.3, 0.6], size = [0.08, 0.16], grow = 0.4, alpha = 1, spread = 0.05, toward = null, delay = 0, floor = -0.1,
  }) {
    const cloud = glow ? this.glow : this.solid;
    for (let k = 0; k < count && cloud.live.length < POOL; k += 1) {
      const a = Math.random() * Math.PI * 2;
      const v = range(speed);
      const from = range(size);
      tint.set(colors[Math.floor(Math.random() * colors.length)]);
      cloud.live.push({
        x: at.x + (Math.random() - 0.5) * 2 * spread, y: at.y + (Math.random() - 0.5) * 2 * spread, z: at.z + (Math.random() - 0.5) * 2 * spread,
        vx: Math.cos(a) * v + (toward?.x ?? 0), vy: range(up) + (toward?.y ?? 0), vz: Math.sin(a) * v + (toward?.z ?? 0),
        r: tint.r, g: tint.g, b: tint.b, alpha, fall, drag, floor, life: range(life), from, to: from * grow, age: -Math.random() * delay,
      });
    }
  }

  hit(at, colors = ['#fff3b0', '#ffb347', '#ffffff']) {
    this.spray({ at, count: 16, colors, glow: true, speed: [0.8, 3], up: [0.4, 2.4], fall: 6, life: [0.18, 0.42], size: [0.1, 0.2], grow: 0.2 });
    this.spray({ at, count: 5, colors: ['#ffffff'], glow: true, speed: 0.1, up: 0, fall: 0, life: 0.14, size: 0.8, grow: 1.5, alpha: 0.8, spread: 0.02 });
  }

  dust(at, count = 4, colors = ['#e9dcc0', '#d8c6a4']) {
    this.spray({ at, count, colors, speed: [0.2, 0.7], up: [0.1, 0.5], fall: 0.4, drag: 3, life: [0.35, 0.7], size: [0.1, 0.18], grow: 2.4, alpha: 0.6, spread: 0.12, floor: 0.02 });
  }

  rubble(at, count = 18) {
    this.spray({ at, count, colors: ['#d8cfc0', '#a89c94', '#8b7f84'], speed: [0.6, 1.9], up: [1, 2.8], fall: 7, drag: 0.6, life: [0.45, 0.8], size: [0.07, 0.16], grow: 0.8, spread: 0.2 });
    this.dust(at, 10, ['#e6ddcd', '#cfc3b2']);
  }

  smoke(at, colors = ['#fbf6f0', '#e6dde2']) {
    this.spray({ at, count: 1, colors, speed: 0.05, up: [0.22, 0.34], fall: -0.02, drag: 0.2, life: [1.8, 2.6], size: [0.09, 0.13], grow: 3, alpha: 0.55, spread: 0.02, toward: { x: 0.1, y: 0, z: 0 } });
  }

  twinkle(at, colors = ['#ffe27a', '#fff7cf'], count = 1, spread = 0.4) {
    this.spray({ at, count, colors, glow: true, speed: 0.03, up: [0.15, 0.4], fall: 0, drag: 0.4, life: [0.6, 1.1], size: [0.08, 0.17], grow: 0.3, spread });
  }

  /** Embers streaming from a mouth to a target; call every frame of a breath. */
  flame(from, to, count = 7) {
    const d = to.clone().sub(from).multiplyScalar(2.7);
    this.spray({ at: from, count, colors: ['#ff8a26', '#ff5a1c', '#e0341a'], glow: true, speed: [0, 0.6], up: [-0.2, 0.4], fall: -1.2, drag: 0.4, life: [0.3, 0.52], size: [0.24, 0.42], grow: 3, toward: d });
    this.spray({ at: from, count: count >> 1, colors: ['#fff6c8', '#ffd45a'], glow: true, speed: [0, 0.25], up: [-0.1, 0.2], fall: -0.6, drag: 0.4, life: [0.24, 0.36], size: [0.16, 0.26], grow: 2, toward: d });
    this.spray({ at: to, count: 1, colors: ['#5a4650', '#7a6670'], speed: 0.4, up: [0.7, 1.3], fall: -0.4, drag: 1, life: [0.5, 0.9], size: 0.2, grow: 3, alpha: 0.45, spread: 0.3 });
  }
}

/** A crescent of light that follows a swing. The caller fades and removes it. */
export function slashMesh(color) {
  const g = new THREE.RingGeometry(0.3, 0.74, 28, 1, 0, 2.5);
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 4);
  tint.set(color);
  for (let i = 0; i < n; i += 1) {
    const x = g.attributes.position.getX(i);
    const y = g.attributes.position.getY(i);
    const along = Math.atan2(y, x) / 2.5;
    const outer = Math.hypot(x, y) > 0.5;
    col.set([tint.r, tint.g, tint.b, (outer ? 1 : 0) * Math.sin(Math.PI * Math.min(1, Math.max(0, along))) ** 0.7], i * 4);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }));
  mesh.renderOrder = 9;
  return mesh;
}

/** A flat ring that races outwards: magic landing, a banner raised. */
export function waveMesh(color) {
  const mesh = new THREE.Mesh(new THREE.RingGeometry(0.72, 1, 40), new THREE.MeshBasicMaterial({
    color, transparent: true, depthWrite: false,
  }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = 7;
  return mesh;
}

/** An arrow with a head and flights, pointing along +z. */
export function arrowMesh() {
  const g = new THREE.Group();
  const mat = (color) => new THREE.MeshLambertMaterial({ color });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.44, 5).rotateX(Math.PI / 2), mat('#9a5f38'));
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.11, 4).rotateX(Math.PI / 2).translate(0, 0, 0.26), mat('#e9eef2'));
  const flight = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.012, 0.11).translate(0, 0, -0.2), mat('#ffffff'));
  g.add(shaft, tip, flight);
  return g;
}

/** Soft-edged pictures for marking tiles, drawn once. */
export function markTexture(kind) {
  const N = 192;
  const canvas = document.createElement('canvas');
  canvas.width = N;
  canvas.height = N;
  const ctx = canvas.getContext('2d');
  ctx.translate(N / 2, N / 2);
  ctx.lineJoin = 'round';
  const hex = (r) => {
    ctx.beginPath();
    for (let k = 0; k < 6; k += 1) {
      const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
  };
  const R = N / 2;
  if (kind === 'ring') {
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.84, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // A fill that gathers towards the edge, and a rounded outline.
    hex(R * 0.86);
    ctx.save();
    ctx.clip();
    const glow = ctx.createRadialGradient(0, 0, R * 0.2, 0, 0, R * 0.9);
    const [mid, edge] = kind === 'move' ? [0.1, 0.42] : kind === 'hit' ? [0.28, 0.62] : [0, 0.34];
    glow.addColorStop(0, `rgba(255,255,255,${mid})`);
    glow.addColorStop(1, `rgba(255,255,255,${edge})`);
    ctx.fillStyle = glow;
    ctx.fillRect(-R, -R, N, N);
    ctx.restore();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = kind === 'move' ? 6 : 10;
    hex(R * 0.84);
    ctx.stroke();
    if (kind === 'move') {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(0, 0, R * 0.12, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
