import * as THREE from 'three';

const MAX = 360;

export interface Burst {
  x: number;
  y: number;
  count: number;
  colors: readonly number[];
  /** Saniyede metre; her parçacık bunun yarısı ile tamamı arasında bir hız alır. */
  speed: number;
  /** Gidilen yönün açısı ve iki yana açılması (radyan). */
  angle?: number;
  spread?: number;
  /** Ömür (saniye). */
  life: number;
  /** Kalınlık (metre). */
  size: number;
  /** Hızına göre uzama; 0 iken yuvarlak kalır. */
  stretch?: number;
  /** Saniyede hız değişimi; eksi değer yukarı çeker. */
  gravity?: number;
  /** Hızın saniyede ne kadar söndüğü. */
  drag?: number;
  alpha?: number;
  /** 0: ışık gibi arkasını aydınlatır, 1: toz gibi arkasını örter. */
  solid?: number;
  /** Doğdukları yerin dağınıklığı (metre). */
  scatter?: number;
  /** Doğdukları derinlik. Yazılmazsa dövüşçülerin önündedir. */
  z?: number;
}

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  stretch: number;
  gravity: number;
  drag: number;
  alpha: number;
  solid: number;
  color: THREE.Color;
}

/** Bütün parçacıkları tek çizim çağrısıyla gösterir. */
export class Particles {
  readonly mesh: THREE.Mesh;
  private readonly alive: Particle[] = [];
  private readonly geometry = new THREE.InstancedBufferGeometry();
  private readonly center = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  private readonly axis = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
  private readonly tint = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);

  constructor() {
    const corners = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0];
    this.geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
    this.geometry.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [name, attribute] of Object.entries({ center: this.center, axis: this.axis, tint: this.tint })) {
      attribute.setUsage(THREE.DynamicDrawUsage);
      this.geometry.setAttribute(name, attribute);
    }
    this.geometry.instanceCount = 0;
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      // Renk saydamlıkla baştan çarpılır; `solid` arkadakinin ne kadar örtüleceğini belirler.
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      // `axis.xy` parçacığın uzandığı yön ve boyu, `axis.z` kalınlığı, `center.w` örtücülüğüdür.
      vertexShader: `
        attribute vec4 center;
        attribute vec3 axis;
        attribute vec4 tint;
        varying vec2 vCorner;
        varying vec4 vTint;
        varying float vSolid;
        void main() {
          vCorner = position.xy;
          vTint = tint;
          vSolid = center.w;
          vec2 side = normalize(vec2(-axis.y, axis.x)) * axis.z;
          vec4 p = modelViewMatrix * vec4(center.xyz, 1.0);
          p.xy += axis.xy * position.x + side * position.y;
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: `
        varying vec2 vCorner;
        varying vec4 vTint;
        varying float vSolid;
        void main() {
          float glow = max(0.0, 1.0 - length(vCorner));
          float strength = vTint.a * glow * sqrt(glow);
          gl_FragColor = vec4(vTint.rgb * (1.0 + glow * (1.0 - vSolid)), 1.0);
          #include <colorspace_fragment>
          gl_FragColor = vec4(gl_FragColor.rgb * strength, strength * vSolid);
        }`,
    });
    this.mesh = new THREE.Mesh(this.geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  emit(burst: Burst): void {
    const { angle = 0, spread = Math.PI, stretch = 0, gravity = 0, drag = 0, alpha = 1, solid = 0.3, scatter = 0 } = burst;
    for (let i = 0; i < burst.count && this.alive.length < MAX; i++) {
      const direction = angle + (Math.random() * 2 - 1) * spread;
      const speed = burst.speed * (0.5 + Math.random() * 0.5);
      this.alive.push({
        x: burst.x + (Math.random() - 0.5) * scatter,
        y: burst.y + (Math.random() - 0.5) * scatter,
        z: burst.z ?? 0.3 + Math.random() * 0.15, // Dövüşçülerin önünde.
        vx: Math.cos(direction) * speed,
        vy: Math.sin(direction) * speed,
        age: 0,
        life: burst.life * (0.6 + Math.random() * 0.4),
        size: burst.size * (0.7 + Math.random() * 0.6),
        stretch,
        gravity,
        drag,
        alpha,
        solid,
        color: new THREE.Color(burst.colors[Math.floor(Math.random() * burst.colors.length)]),
      });
    }
  }

  draw(seconds: number): void {
    let kept = 0;
    for (const p of this.alive) {
      p.age += seconds;
      if (p.age >= p.life) continue;
      const slow = Math.exp(-p.drag * seconds);
      p.vx *= slow;
      p.vy = p.vy * slow - p.gravity * seconds;
      p.x += p.vx * seconds;
      p.y = Math.max(0.02, p.y + p.vy * seconds);

      const left = 1 - p.age / p.life;
      const size = p.size * (p.stretch ? left : 0.6 + 0.4 * left);
      const speed = Math.hypot(p.vx, p.vy) || 1;
      const reach = size + p.stretch * speed;
      this.center.setXYZW(kept, p.x, p.y, p.z, p.solid);
      this.axis.setXYZ(kept, (p.vx / speed) * reach || size, (p.vy / speed) * reach, size);
      this.tint.setXYZW(kept, p.color.r, p.color.g, p.color.b, p.alpha * Math.min(1, left * 2));
      this.alive[kept++] = p;
    }
    this.alive.length = kept;
    this.geometry.instanceCount = kept;
    this.mesh.visible = kept > 0;
    for (const attribute of [this.center, this.axis, this.tint]) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, kept * attribute.itemSize);
      attribute.needsUpdate = true;
    }
  }
}
