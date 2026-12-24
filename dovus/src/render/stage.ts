import * as THREE from 'three';
import type { Fight } from '../game/fight';
import { createArena } from './arena';
import { BoxView } from './boxView';
import { FighterView } from './fighterView';

const SKY = 0x171326;
const COLORS = [
  { outfit: 0xd9542b, accent: 0xffc94d, skin: 0xe0a878 },
  { outfit: 0x1f8f8a, accent: 0xc7f05a, skin: 0x9a6a48 },
];

/** Dövüşü ekrana çizer. Dövüş durumunu yalnızca okur. */
export class Stage {
  readonly boxes = new BoxView();
  private readonly renderer = new THREE.WebGLRenderer({ antialias: true });
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(35, 1, 0.1, 60);
  private readonly views: FighterView[];
  private cameraX = 0;
  private cameraLift = 0;

  constructor(parent: HTMLElement, private readonly fight: Fight) {
    this.scene.background = new THREE.Color(SKY);
    this.scene.fog = new THREE.Fog(SKY, 11, 26);

    const sun = new THREE.DirectionalLight(0xfff0dd, 2.6);
    sun.position.set(3, 6, 5);
    this.scene.add(new THREE.HemisphereLight(0xb9b4ff, 0x4a3550, 1.8), sun, createArena());

    this.views = fight.fighters.map((fighter, i) => new FighterView(fighter, COLORS[i]));
    this.scene.add(...this.views.map((view) => view.root), this.boxes.root);

    parent.appendChild(this.renderer.domElement);
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  /** Dövüşün her sabit adımından sonra çağrılır. */
  step(): void {
    this.views.forEach((view, i) => view.step(this.fight.fighters[i]));
  }

  draw(alpha: number, seconds: number): void {
    for (const view of this.views) view.draw(alpha);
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
    const distance = Math.max(6 + height * 0.5, neededWidth / (halfHeight * this.camera.aspect));
    const z = this.camera.position.z || distance;
    this.camera.position.set(this.cameraX, 1.8 + this.cameraLift, z + (distance - z) * ease);
    this.camera.lookAt(this.cameraX, 1.4 + this.cameraLift, 0);
  }

  private resize(): void {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
  }
}
