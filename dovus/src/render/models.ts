import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { ClipName, ClipTable } from './clips';

export type ModelId = 'kor' | 'poyraz';

export interface FighterModel {
  scene: THREE.Group;
  clips: Map<ClipName, THREE.AnimationClip>;
  table: ClipTable;
}

export async function loadModel(id: ModelId): Promise<FighterModel> {
  const base = `${import.meta.env.BASE_URL}models/${id}`;
  const [gltf, table] = await Promise.all([
    new GLTFLoader().loadAsync(`${base}.glb`),
    fetch(`${base}.json`).then((response) => {
      if (!response.ok) throw new Error(`${base}.json: ${response.status}`);
      return response.json() as Promise<ClipTable>;
    }),
  ]);
  return {
    scene: gltf.scene,
    clips: new Map(gltf.animations.map((clip) => [clip.name as ClipName, clip])),
    table,
  };
}
