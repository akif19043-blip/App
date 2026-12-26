import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { STONE } from './acts/act';

/** Duvarın boyu ve kameradan uzağa eni (metre). */
export const WALL = { height: 1.38, depth: 1.5 };
const SLABS = 6;

/** Yan yana duran, köşeleri kırık taş bloklar. Yapıldıktan sonra değişmez; tek çizimdir. */
export function createRampart(): THREE.Mesh {
  // Her açılışta aynı duvar çıksın diye sayılar sıradan üretilir.
  const chip = (n: number) => Math.abs(Math.sin(n * 91.7) * 43758.5) % 1;
  const slabs = Array.from({ length: SLABS }, (_, i) => {
    const middle = 1 - Math.abs(i - (SLABS - 1) / 2) / SLABS;
    const height = WALL.height * (0.62 + 0.42 * middle + 0.1 * chip(i));
    const slab = new THREE.BoxGeometry(0.36 + 0.1 * chip(i + 7), height, (WALL.depth / SLABS) * 1.18, 3, 7, 2).toNonIndexed();
    const place = slab.getAttribute('position');
    for (let n = 0; n < place.count; n++) {
      const [x, y, z] = [place.getX(n), place.getY(n), place.getZ(n)];
      // Aynı köşe her üçgende aynı yere oynar; arada yarık açılmaz.
      const at = Math.round(x * 50) + Math.round(y * 50) * 7 + Math.round(z * 50) * 13 + i * 101;
      const narrow = 1 - 0.3 * Math.max(0, y / height);
      place.setXYZ(n, x * narrow + (chip(at) - 0.5) * 0.07, y + height / 2 - 0.05 + (chip(at + 1) - 0.5) * 0.09, z * narrow + (chip(at + 2) - 0.5) * 0.05);
    }
    const color = new THREE.Color();
    const shades = new Float32Array(place.count * 3);
    for (let n = 0; n < place.count; n++) {
      // Üçgenin üç köşesi aynı renktedir. Üstü açık, dibi topraklı ve koyudur.
      const face = Math.floor(n / 3);
      const lit = 0.34 + 0.5 * Math.min(1, Math.max(0, place.getY(face * 3)) / WALL.height);
      color.set(STONE[i % STONE.length]).multiplyScalar(lit * (0.88 + 0.24 * chip(face + i * 31))).toArray(shades, n * 3);
    }
    slab.setAttribute('color', new THREE.BufferAttribute(shades, 3));
    slab.rotateX((chip(i + 3) - 0.5) * 0.16).rotateZ((chip(i + 5) - 0.5) * 0.14);
    return slab.translate((chip(i + 11) - 0.5) * 0.1, 0, (i - (SLABS - 1) / 2) * (WALL.depth / SLABS));
  });
  const geometry = mergeGeometries(slabs);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 }));
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.visible = false;
  return mesh;
}
