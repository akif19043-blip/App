/** Titremenin sıfıra inme hızı (saniyede). */
const FADE = 2.8;
/** En güçlü vuruşta kameranın kayması (metre). */
const REACH = 0.13;

/** Vuruşta kamerayı kısa süre titretir. */
export class Shake {
  private power = 0;
  private time = 0;

  constructor(private readonly enabled: boolean) {}

  /** `power` 0 ile 1 arası. Süren titreme daha güçlüyse o kalır. */
  add(power: number): void {
    if (this.enabled) this.power = Math.max(this.power, power);
  }

  /** Bu çizimde kameranın ne kadar kayacağı. */
  next(seconds: number): { x: number; y: number } {
    this.time += seconds;
    this.power = Math.max(0, this.power - FADE * seconds);
    const reach = REACH * this.power * this.power;
    return { x: reach * Math.sin(this.time * 83), y: reach * Math.sin(this.time * 107 + 1) };
  }
}
