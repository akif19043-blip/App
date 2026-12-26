import * as THREE from 'three';
import { ATTACKS, IMPACT, type CharacterId } from '../game/config';
import type { Fight } from '../game/fight';
import { turning, type FinaleMoment } from '../game/finale';
import { loadArena, type ArenaId, type ArenaLook } from './arena';
import { BoxView } from './boxView';
import { Banners } from './banners';
import { Braziers } from './braziers';
import type { Shot } from './cinema';
import type { ClipName } from './clips';
import { Effects } from './effects';
import { elementOf } from './element';
import { FighterView } from './fighterView';
import { sooty } from './finales';
import { fightDistance } from './framing';
import { Glow } from './glow';
import { loadModel, releaseModel, type FighterModel } from './models';
import { QUALITY_LEVELS } from './quality';
import { Shake } from './shake';
import { CLOCK, EDGE } from './surface';
import { Weather } from './weather';

/** Kameranın baktığı yer: dövüşte ikisinin ortası, menüde boş kalan yana sığacak biçimde dövüşçüler. */
export type Focus = 'fight' | 'home' | 'left' | 'right' | 'place';

/** Özel harekette arka planın ne kadar karardığı. */
const DUSK = 0.72;
/** Tanıtımda dövüşçü ortadan bu kadar yana durur; adı boş yana yazılır (metre). */
const NAME_ROOM = 0.45;
/** Yakın plan yarıda kesilirse (özele hazırlanan vurulursa) görüntü bu hızla yerine döner; tek karede sıçramaz. */
const SETTLE = 25;
/** Bitirişin sarsan anları. */
const FINALE_SHAKE: Partial<Record<FinaleMoment, number>> = { slam: 1, stomp: 1, strike: 1, hit: 0.4 };

interface Eye {
  x: number;
  y: number;
  z: number;
  aim: number;
}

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
  /** Dokunmatik düğmelerin her bir yandan örttüğü pay; maç başında dövüşçüler aralarında kalır. */
  covered = 0;
  /** Kapalıyken yakın plan ve titreme olmaz; kamera yalnızca dövüşçüleri izler. */
  private lively = true;
  private readonly renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(35, 1, 0.1, 120);
  private readonly views: [FighterView | null, FighterView | null] = [null, null];
  private readonly models: [FighterModel | null, FighterModel | null] = [null, null];
  private readonly wanted: [CharacterId | null, CharacterId | null] = [null, null];
  private readonly effects = new Effects();
  private readonly glow = new Glow();
  private readonly weather = new Weather();
  private readonly braziers = new Braziers();
  private readonly banners = new Banners();
  private clock = 0;
  /** Ön taşların görünürlüğü: yalnızca olağan dövüş bakışında, yatay ekranda dururlar. */
  private rise = 0;
  private readonly sun = new THREE.DirectionalLight();
  private readonly model = keep(3, loadModel);
  private readonly arenaLook = keep(2, (id: ArenaId) => loadArena(id, this.glow.ground));
  private arena: ArenaLook | null = null;
  private wantedArena: ArenaId | null = null;
  /** Kimin hangi duruşu gösterdiği. */
  private shown: { side: 0 | 1; clip: ClipName } | null = null;
  private introducing: 0 | 1 | null = null;
  /** Yakın planın bakışa o an eklediği ve arka planı o an kararttığı kadar. */
  private readonly nudge: Eye = { x: 0, y: 0, z: 0, aim: 0 };
  private dusk = 0;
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
    sun.shadow.normalBias = 0.045;
    sun.shadow.radius = 2;
    const area = sun.shadow.camera;
    [area.left, area.right, area.top, area.bottom, area.near, area.far] = [-6.8, 6.8, 5, -5, 1, 22];
    this.scene.add(sun, sun.target, this.glow.light, this.effects.root, this.weather.root, this.braziers.root, this.banners.root, this.boxes.root);

    parent.prepend(this.renderer.domElement);
    this.setQuality(0);
    // Telefon dönünce veya adres çubuğu gizlenince kutunun boyutu değişir.
    new ResizeObserver(() => this.resize()).observe(parent);
  }

  /** Dövüşçüyü yükleyip yerine koyar. Beklerken başkası seçilirse eskisi gösterilmez. `outfit`: kıyafet renginin sırası. */
  async setFighter(side: 0 | 1, id: CharacterId, outfit = 0): Promise<void> {
    this.wanted[side] = id;
    let model: FighterModel;
    try {
      model = await this.model(id);
    } catch (error) {
      if (this.wanted[side] === id) this.wanted[side] = null;
      throw error;
    }
    if (this.wanted[side] !== id) return;
    model.dye.set(outfit);
    if (this.models[side] === model) return;
    // Aynı dövüşçü öbür taraftaysa önce oradan kalkar; iki yerde birden duramaz.
    for (const place of [0, 1] as const) if (place === side || this.models[place] === model) this.remove(place);
    const view = new FighterView(this.fight.fighters[side], model);
    this.enliven(view);
    view.show = this.shown?.side === side ? this.shown.clip : null;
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
    look.mirror?.(this.quality.mirror);
    this.scene.add(look.root);
    this.weather.set(id);
    this.effects.litter.arena = id;
    this.braziers.set(id);
    this.banners.set(id);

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
    EDGE.value.setRGB(...sunColor).multiplyScalar(Math.min(0.42, 0.09 * sunPower));
    // Efektler dövüşün ortasında ilk kez görünürken takılmasın diye şimdiden hazırlanır.
    this.renderer.compile(this.effects.root, this.camera, this.scene);
    this.warmShadows();
  }

  /** `compile` gölgeleri hazırlamaz; gölge düşüren efektler bir kez küçük, görünmeyen bir resme çizilir. */
  private warmShadows(): void {
    const undo: (() => void)[] = [];
    const casters: THREE.Mesh<THREE.BufferGeometry, THREE.Material>[] = [];
    this.effects.root.traverse((object) => {
      if (object instanceof THREE.Light) return;
      const { visible, frustumCulled } = object;
      undo.push(() => Object.assign(object, { visible, frustumCulled }));
      Object.assign(object, { visible: true, frustumCulled: false });
      if (object instanceof THREE.Mesh && object.castShadow) casters.push(object);
      if (object instanceof THREE.InstancedMesh && object.count === 0) {
        undo.push(() => (object.count = 0));
        object.count = 1;
      }
    });
    const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    this.renderer.setRenderTarget(target);
    // Tek yüzlü ve iki yüzlü olanların gölgesi ayrı programdır; karışık çizilirse biri eksik kalır.
    for (const twoSided of [false, true]) {
      for (const mesh of casters) mesh.castShadow = (mesh.material.side === THREE.DoubleSide) === twoSided;
      this.renderer.render(this.scene, this.camera);
    }
    this.renderer.setRenderTarget(null);
    target.dispose();
    for (const mesh of casters) mesh.castShadow = true;
    for (const restore of undo) restore();
  }

  /** Görünmeyen yerin resimlerini ve modelini ekran kartından atar; yeniden gösterilince kendiliğinden yüklenir. */
  private hide({ root, light }: ArenaLook): void {
    this.scene.remove(root);
    light.dispose();
    root.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.geometry.dispose();
      (object.material as THREE.MeshBasicMaterial).map?.dispose();
    });
  }

  set cameraMoves(on: boolean) {
    this.lively = this.shake.enabled = on;
  }

  /** Seçim ekranında dövüşçünün zafer duruşunu gösterir. */
  cheer(side: 0 | 1 | null): void {
    this.introducing = null;
    this.pose(side, 'win');
  }

  /** Maç başında dövüşçüyü tanıtır; kamera ona yaklaşır. */
  introduce(side: 0 | 1 | null): void {
    if (side === this.introducing) return;
    this.introducing = side;
    this.pose(side, 'entrance');
  }

  private pose(side: 0 | 1 | null, clip: ClipName): void {
    this.shown = side === null ? null : { side, clip };
    for (const i of [0, 1] as const) if (this.views[i]) this.views[i].show = i === side ? clip : null;
  }

  /** Çözünürlüğü ve gölge ayrıntısını değiştirir; `level` QUALITY_LEVELS içindeki sıradır. */
  setQuality(level: number): void {
    this.quality = QUALITY_LEVELS[level];
    const { shadow } = this.sun;
    shadow.mapSize.setScalar(this.quality.shadowSize);
    shadow.map?.dispose();
    shadow.map = null;
    this.glow.enabled = this.quality.glow;
    this.arena?.mirror?.(this.quality.mirror);
    this.effects.litter.amount = this.quality.litter;
    for (const view of this.views) if (view) this.enliven(view);
    this.resize();
  }

  private enliven(view: FighterView): void {
    view.expressions = this.quality.expressions;
    view.cloth = this.quality.cloth;
  }

  /** Dövüşün her sabit adımından sonra çağrılır. */
  step(): void {
    const { fighters, frozen, events, finale } = this.fight;
    for (const event of events) if (event.type === 'hit') this.views[event.fighter]?.struck(event.height);
    const spun = turning(this.fight);
    this.views.forEach((view, i) => view?.step(fighters[i], frozen, spun?.side === i ? spun.angle : null));
    const burnt = finale && this.views[1 - finale.by];
    if (burnt) burnt.soot += Math.max(0, sooty(finale) - burnt.soot) * 0.15;
    this.effects.step(this.fight);
    this.glow.step(this.fight);
    for (const event of events) {
      if (event.type === 'finale') this.shake.add(FINALE_SHAKE[event.moment] ?? 0);
      if (event.type !== 'hit') continue;
      this.shake.add(event.ko ? 1 : ATTACKS[event.attack].shake * (event.blocked ? IMPACT.blocked : 1));
      if (elementOf(event.attack) === 'frost' && !event.blocked) this.views[event.fighter]?.freeze();
    }
  }

  /** `flow` ağır çekimde `seconds`tan azdır; parçacıklar da onunla yavaşlar. `dusk` arka planın kararmasıdır. */
  draw(alpha: number, seconds: number, flow = seconds, shot: Shot | null = null, dusk = 0): void {
    for (const view of this.views) view?.draw(alpha, flow);
    this.effects.draw(this.fight, this.views, alpha, flow);
    this.glow.draw(this.fight, this.views, flow);
    this.boxes.draw(this.fight);
    this.follow(seconds, this.lively ? shot : null);
    this.dusk += (dusk - this.dusk) * (1 - Math.exp(-SETTLE * seconds));
    this.arena?.darken(this.dusk * DUSK);
    this.weather.draw(this.look.x, flow);
    this.braziers.draw(flow);
    this.clock += Math.min(flow, 0.1);
    CLOCK.value = this.clock;
    this.arena?.draw(this.clock);
    this.banners.draw(this.clock, this.dusk * DUSK);
    this.renderer.render(this.scene, this.camera);
  }

  /** Kamera karakterlerin ortasını izler; uzaklaşınca geri çekilir, zıplayınca yükselir. */
  private follow(seconds: number, shot: Shot | null): void {
    const { look, camera, focus } = this;
    const [a, b] = this.fight.fighters.map((f, i) => this.views[i]?.drawn ?? { x: f.x, y: f.y });
    const halfHeight = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const height = Math.max(a.y, b.y);

    // Zıplayanın başı da yerdekinin ayağı da ekranda kalır.
    let goal = {
      x: (a.x + b.x) / 2,
      lift: height * 0.45,
      z: Math.max(5 + height * 1.2, fightDistance(Math.abs(a.x - b.x) / 2, halfHeight * camera.aspect, this.covered)),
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
    if (focus === 'fight' && this.introducing !== null && this.lively) {
      const x = this.introducing === 0 ? a.x : b.x;
      goal = { x: x + Math.sign(x) * NAME_ROOM, lift: 0, z: tall ? 6 : 3.7, aim: tall ? 0.9 : 1.02, side: 0 };
    }
    const ease = look.z === 0 ? 1 : 1 - Math.exp(-(focus === 'fight' ? 8 : 5) * seconds);
    for (const key of ['x', 'lift', 'z', 'aim', 'side'] as const) look[key] += (goal[key] - look[key]) * ease;
    // Yana kaydırma bakışı döndürmez; yalnızca görüntüyü iter.
    const push = look.side * look.z * halfHeight * camera.aspect * 2;
    const eye = { x: look.x + push, y: 1.6 + look.lift, z: look.z, aim: look.aim + look.lift };
    const nudge = shot ? this.approach(eye, shot, [a, b], halfHeight) : { x: 0, y: 0, z: 0, aim: 0 };
    for (const key of ['x', 'y', 'z', 'aim'] as const) {
      this.nudge[key] += (nudge[key] - this.nudge[key]) * (1 - Math.exp(-SETTLE * seconds));
      eye[key] += this.nudge[key];
    }
    camera.position.set(eye.x, eye.y, eye.z);
    camera.lookAt(eye.x, eye.aim, 0);
    const shake = this.shake.next(seconds);
    camera.position.x += shake.x;
    camera.position.y += shake.y;
    const plain = focus === 'fight' && this.introducing === null && !shot && !tall;
    this.rise += ((plain ? 1 : 0) - this.rise) * (1 - Math.exp(-6 * seconds));
    this.arena?.slide(camera, look.lift, this.rise);
  }

  /** Olağan bakışa yakın plan için ne kadar ekleneceği. */
  private approach(eye: Eye, { weight, on, kind }: Shot, at: { x: number; y: number }[], halfHeight: number): Eye {
    const wide = halfHeight * this.camera.aspect;
    const middle = on.reduce<number>((sum, i) => sum + at[i].x, 0) / on.length;
    const apart = Math.abs(at[0].x - at[1].x) / 2;
    const height = Math.max(at[0].y, at[1].y);
    // Ekranın üstündeki can barları başları kapatmasın diye görünen yüksekliğin bir kısmı boş kalır.
    const seen = kind === 'ko' ? 2.25 : kind === 'finale' ? 2.55 + height * 0.3 : 2.45 + height;
    const z = Math.max(seen / (2 * halfHeight), (kind === 'ko' ? 1.15 : apart + 0.75) / wide);
    // Rakip de karede kalır: özelden kaçmak için onu görmek gerekir.
    const room = kind === 'ko' ? Infinity : Math.min(0.5, Math.max(0, z * wide - apart - 0.75));
    const both = (at[0].x + at[1].x) / 2;
    // Bitirişte yerdeki ateşin önü de görünür.
    const aim = seen / 2 - (kind === 'finale' ? 0.36 : 0.14);
    const near = { x: both + Math.sign(middle - both) * Math.min(Math.abs(middle - both), room), y: aim + 0.3, z, aim };
    // Zaten daha yakından bakılıyorsa uzaklaşmaz.
    near.z = Math.min(near.z, eye.z);
    return { x: (near.x - eye.x) * weight, y: (near.y - eye.y) * weight, z: (near.z - eye.z) * weight, aim: (near.aim - eye.aim) * weight };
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
