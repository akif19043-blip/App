import * as THREE from 'three';
import { ARENA } from '../game/config';

/** Basit bir dövüş alanı: zemin, sınır çizgileri ve arkada sütunlar. */
export function createArena(): THREE.Group {
  const arena = new THREE.Group();
  const edge = ARENA.halfWidth + 0.4;

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 40).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: 0x2b2440 }),
  );
  ground.position.y = -0.2;

  const platform = new THREE.Mesh(
    new THREE.BoxGeometry(edge * 2, 0.2, 3.4),
    new THREE.MeshLambertMaterial({ color: 0x5b4f78 }),
  );
  platform.position.y = -0.1;
  platform.receiveShadow = true;

  // Zemindeki çizgiler yürürken hareketi belli eder.
  const lineMaterial = new THREE.MeshBasicMaterial({ color: 0x75679a });
  for (let x = -ARENA.halfWidth; x <= ARENA.halfWidth; x++) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 3.4).rotateX(-Math.PI / 2), lineMaterial);
    line.position.set(x, 0.002, 0);
    arena.add(line);
  }
  const edgeMaterial = new THREE.MeshBasicMaterial({ color: 0xffb454 });
  for (const side of [-1, 1]) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 3.4).rotateX(-Math.PI / 2), edgeMaterial);
    line.position.set(side * (edge - 0.05), 0.003, 0);
    arena.add(line);
  }

  const pillars = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.7, 5, 0.7),
    new THREE.MeshLambertMaterial({ color: 0x433863 }),
    7,
  );
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < pillars.count; i++) {
    pillars.setMatrixAt(i, matrix.makeTranslation((i - 3) * 3, 2.3, -5));
  }

  arena.add(ground, platform, pillars);
  return arena;
}
