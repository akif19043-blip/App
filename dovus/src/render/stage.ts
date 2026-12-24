import * as THREE from 'three';
import { ATTACKS, IMPACT } from '../game/config';
import type { Fight } from '../game/fight';
import { createArena } from './arena';
import { BoxView } from './boxView';
import { Effects } from './effects';
import { FighterView } from './fighterView';
import type { FighterModel } from './models';
import { QUALITY_LEVELS } from './quality';
import { Shake } from './shake';

const SKY = 0x171326;

/** Dövüşü ekrana çizer. Dövüş durumunu yalnızca okur. */
export class Stage {
  readonly boxes = new BoxView();
  private readonly renderer = new THREE.WebGLRenderer({ antialias: true });
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(35, 1, 0.1, 60);
  private readonly views: FighterView[];
  private readonly effects = new Effects();
  private readonly shake = new Shake(!matchMedia('(prefers-reduced-motion: reduce)').matches);
  private cameraX = 0;
  private cameraLift = 0;
  private cameraZ = 0;
  private readonly sun = new THREE.DirectionalLight(0xfff1e2, 2.5);
  private quality = QUALITY_LEVELS[0];

  constructor(
    private readonly parent: HTMLElement,
    private readonly fight: Fight,
    models: [FighterModel, FighterModel],
  ) {
    this.scene.background = new THREE.Color(SKY);
    this.scene.fog = new THREE.Fog(SKY, 11, 26);

    this.renderer.shadowMap.enabled = true;

    const { sun } = this;
    sun.position.set(1.5, 6.5, 6);
    sun.castShadow = true;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.02;
    const area = sun.shadow.camera;
    [area.left, area.right, area.top, area.bottom, area.near, area.far] = [-6.5, 6.5, 4, -3, 1, 16];
    // Arkadan vuran ışık karakterleri koyu zeminden ayırır.
    const rim = new THREE.DirectionalLight(0x9db4ff, 1.4);
    rim.position.set(-3, 4, -6);
    this.scene.add(new THREE.HemisphereLight(0xdcdcf0, 0x6a5a5c, 1.6), sun, rim, createArena());

    this.views = fight.fighters.map((fighter, i) => new FighterView(fighter, models[i]));
    this.scene.add(...this.views.map((view) => view.root), this.effects.root, this.boxes.root);

    parent.appendChild(this.renderer.domElement);
    this.setQuality(0);
    // Telefon dönünce veya adres çubuğu gizlenince kutunun boyutu değişir.
    new ResizeObserver(() => this.resize()).observe(parent);
  }

  /** Çözünürlüğü ve gölge ayrıntısını değiştirir; `level` QUALITY_LEVELS içindeki sıradır. */
  setQuality(level: number): void {
    this.quality = QUALITY_LEVELS[level];
    const { shadow } = this.sun;
    shadow.mapSize.setScalar(this.quality.shadowSize);
    shadow.map?.dispose();
    shadow.map = null;
    this.resize();
  }

  /** Dövüşün her sabit adımından sonra çağrılır. */
  step(): void {
    const { fighters, frozen, events } = this.fight;
    this.views.forEach((view, i) => view.step(fighters[i], frozen));
    this.effects.step(this.fight);
    for (const event of events) {
      if (event.type !== 'hit') continue;
      this.shake.add(event.ko ? 1 : ATTACKS[event.attack].shake * (event.blocked ? IMPACT.blocked : 1));
    }
  }

  draw(alpha: number, seconds: number): void {
    for (const view of this.views) view.draw(alpha);
    this.effects.draw(this.fight, this.views.map((view) => view.fist), alpha, seconds);
    this.boxes.draw(this.fight);
    this.follow(seconds);
    this.renderer.render(this.scene, this.camera);
  }

  /** Kamera karakterlerin ortasını izler; uzaklaşınca geri çekilir, zıplayınca yükselir. */
  private follow(seconds: number): void {
    const [a, b] = this.views.map((view) => view.drawn);
    const ease = 1 - Math.exp(-8 * seconds);
    this.cameraX += ((a.x + b.x) / 2 - this.cameraX) * ease;
    const height = Math.max(a.y, b.y);
    this.cameraLift += (height * 0.28 - this.cameraLift) * ease;

    const halfHeight = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const neededWidth = Math.abs(a.x - b.x) / 2 + 1.2;
    const distance = Math.max(5 + height * 0.7, neededWidth / (halfHeight * this.camera.aspect));
    const x = this.cameraX;
    this.cameraZ += (distance - this.cameraZ) * (this.cameraZ ? ease : 1);
    this.camera.position.set(x, 1.6 + this.cameraLift, this.cameraZ);
    this.camera.lookAt(x, 1.25 + this.cameraLift, 0);
    const shake = this.shake.next(seconds);
    this.camera.position.x += shake.x;
    this.camera.position.y += shake.y;
  }

  private resize(): void {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.quality.pixelRatio));
    const { clientWidth: width, clientHeight: height } = this.parent;
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    // Boyut değişince tuval silinir; sonraki kareye kadar siyah kalmasın.
    this.renderer.render(this.scene, this.camera);
  }
}
