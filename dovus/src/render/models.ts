import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { CharacterId } from '../game/config';
import type { ClipName, ClipTable } from './clips';

export interface FighterModel {
  scene: THREE.Group;
  clips: Map<ClipName, THREE.AnimationClip>;
  table: ClipTable;
}

export async function loadModel(id: CharacterId): Promise<FighterModel> {
  const base = `${import.meta.env.BASE_URL}models/${id}`;
  const [gltf, table] = await Promise.all([
    new GLTFLoader().loadAsync(`${base}.glb`),
    fetch(`${base}.json`).then((response) => {
      if (!response.ok) throw new Error(`${base}.json: ${response.status}`);
      return response.json() as Promise<ClipTable>;
    }),
  ]);
  gltf.scene.traverse((object) => {
    if (object instanceof THREE.Mesh) dress(object.material as THREE.MeshStandardMaterial);
  });
  return {
    scene: gltf.scene,
    clips: new Map(gltf.animations.map((clip) => [clip.name as ClipName, clip])),
    table,
  };
}

function dress(material: THREE.MeshStandardMaterial): void {
  if (material.map) material.map.anisotropy = 4;
  if (!material.name.endsWith('_hair')) return;
  // Saç telleri saydam değil, kesik çizilir: sıralama hatası olmaz, telefonda da hızlıdır.
  material.transparent = false;
  material.depthWrite = true;
  material.alphaTest = 0.42;
  material.alphaToCoverage = true;
  material.side = THREE.DoubleSide;
}

/** Ekrandan çıkan dövüşçünün ekran kartındaki yerini boşaltır; yine gerekirse kendiliğinden yüklenir. */
export function releaseModel({ scene }: FighterModel): void {
  scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    object.geometry.dispose();
    const material = object.material as THREE.MeshStandardMaterial;
    for (const texture of [material.map, material.normalMap, material.roughnessMap]) texture?.dispose();
    material.dispose();
  });
}
