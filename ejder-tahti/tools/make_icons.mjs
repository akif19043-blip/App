/**
 * App icons, photographed from the game's own dragon.
 *
 *     node tools/make_icons.mjs
 */
import { writeFileSync } from 'node:fs';
import { openGame } from '../tests/browser.mjs';

const { page, close } = await openGame({ width: 600, height: 600 });
const shots = await page.evaluate(async () => {
  const THREE = await import('./vendor/three/three.module.min.js');
  const { Figure } = await import('./js/figures.js');
  const out = {};
  for (const size of [512, 192]) {
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(size, size, false);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#5a1826');
    scene.add(new THREE.HemisphereLight('#fff4e0', '#8d4a50', 1.9));
    const sun = new THREE.DirectionalLight('#fff0d2', 2.6);
    sun.position.set(-3, 4, 5);
    scene.add(sun);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.8, 6, Math.PI / 6),
      new THREE.MeshBasicMaterial({ color: '#ffd257' }));
    disc.position.set(0.35, 2.05, -3);
    scene.add(disc);
    const dragon = new Figure('dragon', 'orc');
    dragon.root.rotation.y = 0.62;
    dragon.step(0.7);
    scene.add(dragon.root);
    const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 40);
    camera.position.set(0.35, 3.1, 7.4);
    camera.lookAt(0.35, 2.3, 0);
    renderer.render(scene, camera);
    out[size] = renderer.domElement.toDataURL('image/png').split(',')[1];
    renderer.dispose();
  }
  return out;
});
for (const [size, data] of Object.entries(shots)) {
  writeFileSync(new URL(`../assets/icon-${size}.png`, import.meta.url), Buffer.from(data, 'base64'));
  console.log(`assets/icon-${size}.png`);
}
await close();
