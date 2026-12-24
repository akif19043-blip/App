export const STEPS_PER_SECOND = 60;

/** Uzun bir takılmadan sonra oyun hızlanarak yetişmeye çalışmasın diye sınır. */
const MAX_STEPS_PER_FRAME = 5;

/**
 * Geçen gerçek süreyi sabit 1/60 sn adımlara çevirir. Böylece dövüş, ekran
 * 30, 60 veya 144 Hz olsa da aynı hızda işler.
 */
export class FixedClock {
  private pending = 0;

  /** Bu çizimden önce kaç adım işletilmesi gerektiğini verir. */
  advance(seconds: number): number {
    this.pending = Math.min(this.pending + seconds * STEPS_PER_SECOND, MAX_STEPS_PER_FRAME);
    // 1/60'ın yuvarlama hatası bir adımı bir sonraki çizime kaydırmasın.
    const steps = Math.floor(this.pending + 1e-6);
    this.pending = Math.max(0, this.pending - steps);
    return steps;
  }

  /** Son adım ile sonraki adım arasında neredeyiz? 0 ile 1 arası. */
  get alpha(): number {
    return this.pending;
  }
}
