export interface QualityLevel {
  /** Ekranın her noktasına en çok kaç piksel çizileceği. */
  pixelRatio: number;
  shadowSize: number;
  /** Yüz ifadeleri ve açılan eller. */
  expressions: boolean;
  /** Sallanan kuşak, saç ve kol uçları. */
  cloth: boolean;
  /** Özel hareketin çevreye vuran ışığı. */
  glow: boolean;
  /** Buzun, üstündeki yapıları yansıtması. */
  mirror: boolean;
  /** Ağır düşüşte yerden ne kadar yaprak, kar, kum kalktığı: 1 hepsi, 0 yalnızca biraz toz. */
  litter: number;
}

/** En güzelden en hafife. */
export const QUALITY_LEVELS: readonly QualityLevel[] = [
  { pixelRatio: 2, shadowSize: 1024, expressions: true, cloth: true, glow: true, mirror: true, litter: 1 },
  { pixelRatio: 1.5, shadowSize: 1024, expressions: true, cloth: true, glow: true, mirror: true, litter: 0.7 },
  { pixelRatio: 1.2, shadowSize: 512, expressions: true, cloth: false, glow: true, mirror: false, litter: 0.4 },
  { pixelRatio: 1, shadowSize: 512, expressions: false, cloth: false, glow: false, mirror: false, litter: 0 },
];

const SMOOTH_FPS = 52;
/** Hızın ölçüldüğü süre (saniye). */
const WINDOW = 1.5;
/** Bir anlık takılma sayılmasın diye art arda kaç ölçümün yavaş çıkması gerektiği. */
const SLOW_WINDOWS = 2;
/** Bundan uzun ara takılma değil, sekme değişimi veya kilitlenen ekrandır. */
const PAUSE = 0.25;
/** Görüntüyü sadeleştirmenin işe yaradı sayılması için gereken hızlanma. */
const WORTHWHILE = 1.15;

/**
 * Telefon yetişemiyorsa görüntüyü kademe kademe sadeleştirir. En hafif kademe
 * de hızlandırmazsa (örneğin pil tasarrufu 30 FPS'e kilitlemişse) sorun görüntüde
 * değildir; en güzel kademeye döner ve bir daha denemez.
 */
export class QualityControl {
  level = 0;
  private time = 0;
  private frames = 0;
  private slowWindows = 0;
  private firstFps: number | null = null;
  private settled = false;

  /** Her çizimde çağrılır. Kademe değiştiyse true döner. */
  add(seconds: number): boolean {
    if (this.settled || seconds > PAUSE) return false;
    this.time += seconds;
    this.frames++;
    if (this.time < WINDOW) return false;
    const fps = this.frames / this.time;
    this.time = this.frames = 0;

    if (fps >= SMOOTH_FPS) {
      this.slowWindows = 0;
      return false;
    }
    if (++this.slowWindows < SLOW_WINDOWS) return false;
    this.slowWindows = 0;
    this.firstFps ??= fps;
    if (this.level < QUALITY_LEVELS.length - 1) {
      this.level++;
      return true;
    }
    this.settled = true;
    if (fps >= this.firstFps * WORTHWHILE) return false;
    this.level = 0;
    return true;
  }
}

/** Yarım saniyede bir ortalama FPS verir, arada null döner. */
export class FpsMeter {
  private time = 0;
  private frames = 0;

  add(seconds: number): number | null {
    this.time += seconds;
    this.frames++;
    if (this.time < 0.5) return null;
    const fps = Math.round(this.frames / this.time);
    this.time = this.frames = 0;
    return fps;
  }
}
