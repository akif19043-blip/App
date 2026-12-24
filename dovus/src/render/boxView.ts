import * as THREE from 'three';
import { hitbox, hurtbox, type Box } from '../game/boxes';
import type { Fight } from '../game/fight';

const HURT_COLOR = 0x35e06b;
const HIT_COLOR = 0xff3344;
const DEPTH = 0.5;

/** Çarpışma kutularını gösterir: yeşil vurulabilen yer, kırmızı vuran yer. */
export class BoxView {
  readonly root = new THREE.Group();
  private readonly hurt = [marker(HURT_COLOR), marker(HURT_COLOR)];
  private readonly hit = [marker(HIT_COLOR), marker(HIT_COLOR)];

  constructor() {
    this.root.visible = false;
    this.root.add(...this.hurt, ...this.hit);
  }

  toggle(): void {
    this.root.visible = !this.root.visible;
  }

  draw(fight: Fight): void {
    if (!this.root.visible) return;
    fight.fighters.forEach((fighter, i) => {
      place(this.hurt[i], hurtbox(fighter));
      place(this.hit[i], hitbox(fighter));
    });
  }
}

function marker(color: number): THREE.Mesh {
  const geometry = new THREE.BoxGeometry(1, 1, DEPTH);
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.25, depthTest: false }),
  );
  mesh.add(
    new THREE.LineSegments(
      new THREE.EdgesGeometry(geometry),
      new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true }),
    ),
  );
  mesh.renderOrder = 10;
  return mesh;
}

function place(mesh: THREE.Mesh, box: Box | null): void {
  mesh.visible = box !== null;
  if (!box) return;
  mesh.position.set((box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2, 0);
  mesh.scale.set(box.maxX - box.minX, box.maxY - box.minY, 1);
}
