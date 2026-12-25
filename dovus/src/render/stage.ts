import * as THREE from 'three';
import { ATTACKS, IMPACT, type CharacterId } from '../game/config';
import type { Fight } from '../game/fight';
import { loadArena, type ArenaId, type ArenaLook } from './arena';
import { BoxView } from './boxView';
import { Braziers } from './braziers';
import { Effects } from './effects';
import { FighterView } from './fighterView';
import { loadModel, releaseModel, type FighterModel } from './models';
import { QUALITY_LEVELS } from './quality';
import { Shake } from './shake';
import { Weather } from './weather';

/** Kameranın baktığı yer: dövüşte ikisinin ortası, menüde boş kalan yana sığacak biçimde dövüşçüler. */
export type Focus = 'fight' | 'home' | 'left' | 'right' | 'place';

/** Son kullanılan birkaç tanesini hazır tutar; hepsini tutmak telefonun belleğini doldurur. */
function keep<K, V>(limit: number, load: (key: K) => Promise<V>): (key: K) => Promise<V> {
  const kept = new Map<K, Promise<V>>();
  return (key) => {
    const result = kept.get(key) ?? load(key);
    kept.delete(key);
    kept.set(key, result);
    for (const old of [...kept.keys()].slice(0, -limit)) kept.delete(old);
    // İnternet kesildiyse bir sonraki seçişte yeniden denensin.
    result.catch(() => kept.delete(key));
    return result;
  };
}

/** Dövüşü ekrana çizer. Dövüş durumunu yalnızca okur. */
export class Stage {
  readonly boxes = new BoxView();
  readonly shake = new Shake();
  focus: Focus = 'home';
  private readonly renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(35, 1, 0.1, 120);
  private readonly views: [FighterView | null, FighterView | null] = [null, null];
  private readonly models: [FighterModel | null, FighterModel | null] = [null, null];
  private readonly wanted: [CharacterId | null, CharacterId | null] = [null, null];
  private readonly effects = new Effects();
  private readonly weather = new Weather();
  private readonly braziers = new Braziers();
  private readonly sun = new THREE.DirectionalLight();
  private readonly model = keep(3, loadModel);
  private readonly arenaLook = keep(2, loadArena);
  private arena: ArenaLook | null = null;
  private wantedArena: ArenaId | null = null;
  private cheering: 0 | 1 | null = null;
  private light: THREE.WebGLRenderTarget | null = null;
  private quality = QUALITY_LEVELS[0];
  private readonly look = { x: 0, lift: 0, z: 0, aim: 1.25, side: 0 };

  constructor(
    private readonly parent: HTMLElement,
    private readonly fight: Fight,
  ) {
    this.scene.background = new THREE.Color(0x14110f);
    this.renderer.shadowMap.enabled = true;
    // Dövüşçülerin renkleri fotoğraf filmi gibi yumuşar; arkadaki fotoğrafa zaten uygulanmış.
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.88;

    const { sun } = this;
    sun.castShadow = true;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.02;
    sun.shadow.radius = 5;
    const area = sun.shadow.camera;
    [area.left, area.right, area.top, area.bottom, area.near, area.far] = [-6.8, 6.8, 5, -5, 1, 22];
    this.scene.add(sun, sun.target, this.effects.root, this.weather.root, this.braziers.root, this.boxes.root);

    parent.prepend(this.renderer.domElement);
    this.setQuality(0);
    // Telefon dönünce veya adres çubuğu gizlenince kutunun boyutu değişir.
    new ResizeObserver(() => this.resize()).observe(parent);
  }

  /** Dövüşçüyü yükleyip yerine koyar. Beklerken başkası seçilirse eskisi gösterilmez. */
  async setFighter(side: 0 | 1, id: CharacterId): Promise<void> {
    this.wanted[side] = id;
    let model: FighterModel;
    try {
      model = await this.model(id);
    } catch (error) {
      if (this.wanted[side] === id) this.wanted[side] = null;
      throw error;
    }
    if (this.wanted[side] !== id || this.models[side] === model) return;
    // Aynı dövüşçü öbür taraftaysa önce oradan kalkar; iki yerde birden duramaz.
    for (const place of [0, 1] as const) if (place === side || this.models[place] === model) this.remove(place);
    const view = new FighterView(this.fight.fighters[side], model);
    view.cheering = this.cheering === side;
    this.views[side] = view;
    this.models[side] = model;
    this.scene.add(view.root, view.shadow.root);
  }

  private remove(side: 0 | 1): void {
    const view = this.views[side];
    if (!view) return;
    this.scene.remove(view.root, view.shadow.root);
    releaseModel(this.models[side]!);
    this.views[side] = this.models[side] = null;
  }

  async setArena(id: ArenaId): Promise<void> {
    this.wantedArena = id;
    let look: ArenaLook;
    try {
      look = await this.arenaLook(id);
    } catch (error) {
      if (this.wantedArena === id) this.wantedArena = null;
      throw error;
    }
    if (this.wantedArena !== id || this.arena === look) return;
    if (this.arena) this.hide(this.arena);
    this.arena = look;
    this.scene.add(look.root);
    this.weather.set(id);
    this.braziers.root.visible = id === 'gece';

    const maker = new THREE.PMREMGenerator(this.renderer);
    this.light?.dispose();
    this.light = maker.fromEquirectangular(look.light);
    maker.dispose();
    this.scene.environment = this.light.texture;
    this.scene.environmentIntensity = 1.2;

    const { sun, sunColor, sunPower } = look.info;
    this.sun.position.fromArray(sun).multiplyScalar(11);
    this.sun.color.setRGB(...sunColor);
    this.sun.intensity = sunPower;
  }

  /** Görünmeyen yerin fotoğrafını ekran kartından atar. */
  private hide({ root }: ArenaLook): void {
    this.scene.remove(root);
    root.traverse((object) => {
      if (object instanceof THREE.Mesh) (object.material as THREE.MeshBasicMaterial).map?.dispose();
    });
  }

  /** Seçim ekranında dövüşçünün zafer duruşunu gösterir. */
  cheer(side: 0 | 1 | null): void {
    this.cheering = side;
    this.views.forEach((view, i) => view && (view.cheering = i === side));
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
    this.views.forEach((view, i) => view?.step(fighters[i], frozen));
    this.effects.step(this.fight);
    for (const event of events) {
      if (event.type !== 'hit') continue;
      this.shake.add(event.ko ? 1 : ATTACKS[event.attack].shake * (event.blocked ? IMPACT.blocked : 1));
      if (event.attack === 'frost' && !event.blocked) this.views[event.fighter]?.freeze();
    }
  }

  draw(alpha: number, seconds: number): void {
    for (const view of this.views) view?.draw(alpha);
    this.effects.draw(this.fight, this.views, alpha, seconds);
    this.boxes.draw(this.fight);
    this.follow(seconds);
    this.weather.draw(this.look.x, seconds);
    this.braziers.draw(seconds);
    this.renderer.render(this.scene, this.camera);
  }

  /** Kamera karakterlerin ortasını izler; uzaklaşınca geri çekilir, zıplayınca yükselir. */
  private follow(seconds: number): void {
    const { look, camera, focus } = this;
    const [a, b] = this.fight.fighters.map((f, i) => this.views[i]?.drawn ?? { x: f.x, y: f.y });
    const halfHeight = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const height = Math.max(a.y, b.y);

    // Zıplayanın başı da yerdekinin ayağı da ekranda kalır.
    let goal = {
      x: (a.x + b.x) / 2,
      lift: height * 0.45,
      z: Math.max(5 + height * 1.2, (Math.abs(a.x - b.x) / 2 + 1.2) / (halfHeight * camera.aspect)),
      aim: 1.25,
      side: 0,
    };
    // Menüde dövüşçü ekranın bir yanında durur, öbür yan düğmelere kalır. Dik ekranda düğmeler alttadır.
    const tall = camera.aspect < 1;
    if (focus === 'left' || focus === 'right') {
      const x = focus === 'left' ? a.x : b.x;
      goal = { x, lift: -0.15, z: tall ? 5.6 : 4.1, aim: tall ? 0.45 : 1.12, side: tall ? 0 : focus === 'left' ? 0.25 : -0.25 };
    }
    if (focus === 'home') goal = { ...goal, lift: 0, z: tall ? goal.z : 5.2, aim: tall ? 0.2 : 1.15, side: tall ? 0 : -0.17 };
    if (focus === 'place') goal = { ...goal, lift: 0, z: Math.max(goal.z, 5.6), aim: tall ? 0.45 : 0.36 };
    const ease = look.z === 0 ? 1 : 1 - Math.exp(-(focus === 'fight' ? 8 : 5) * seconds);
    for (const key of ['x', 'lift', 'z', 'aim', 'side'] as const) look[key] += (goal[key] - look[key]) * ease;
    // Yana kaydırma bakışı döndürmez; yalnızca görüntüyü iter.
    const push = look.side * look.z * halfHeight * camera.aspect * 2;
    camera.position.set(look.x + push, 1.6 + look.lift, look.z);
    camera.lookAt(look.x + push, look.aim + look.lift, 0);
    const shake = this.shake.next(seconds);
    camera.position.x += shake.x;
    camera.position.y += shake.y;
  }

  private resize(): void {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.quality.pixelRatio));
    const { clientWidth: width, clientHeight: height } = this.parent;
    if (!width || !height) return;
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    // Boyut değişince tuval silinir; sonraki kareye kadar siyah kalmasın.
    this.renderer.render(this.scene, this.camera);
  }
}
