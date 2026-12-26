import { describe, expect, it } from 'vitest';
import { FpsMeter, QUALITY_LEVELS, QualityControl } from '../src/render/quality';

const LAST = QUALITY_LEVELS.length - 1;

/** `fpsAt` her kademede kaç FPS alındığını söyler. Gezilen kademeleri verir. */
function play(quality: QualityControl, seconds: number, fpsAt: (level: number) => number): number[] {
  const levels = [quality.level];
  for (let time = 0; time < seconds; time += 1 / fpsAt(quality.level)) {
    if (quality.add(1 / fpsAt(quality.level))) levels.push(quality.level);
  }
  return levels;
}

describe('görüntü kademesi', () => {
  it('kademeler indikçe hiçbir ayrıntı geri gelmez', () => {
    for (let i = 1; i <= LAST; i++) {
      const [better, lighter] = [QUALITY_LEVELS[i - 1], QUALITY_LEVELS[i]];
      for (const key of Object.keys(better) as (keyof typeof better)[]) expect(Number(lighter[key])).toBeLessThanOrEqual(Number(better[key]));
    }
    expect(QUALITY_LEVELS[LAST]).toMatchObject({ expressions: false, cloth: false, glow: false, mirror: false, litter: 0 });
  });

  it('akıcı telefonda en güzel kademede kalır', () => {
    expect(play(new QualityControl(), 60, () => 60)).toEqual([0]);
    expect(play(new QualityControl(), 60, () => 120)).toEqual([0]);
  });

  it('yavaş telefonda akıcı olana kadar iner, sonra durur', () => {
    expect(play(new QualityControl(), 60, (level) => [35, 45, 58, 60][level])).toEqual([0, 1, 2]);
  });

  it('en hafif kademe biraz olsun hızlandırdıysa orada kalır', () => {
    const levels = play(new QualityControl(), 60, (level) => [20, 25, 30, 36][level]);
    expect(levels.at(-1)).toBe(LAST);
  });

  it('pil tasarrufu 30 FPS yapıyorsa görüntüyü boşuna bozmaz', () => {
    const levels = play(new QualityControl(), 60, () => 30);
    expect(levels.at(-1)).toBe(0);
    expect(levels).toHaveLength(LAST + 2); // Bir kez dener, bir daha denemez.
  });

  it('arada bir takılan ama akıcı telefonda görüntüyü bozmaz', () => {
    const quality = new QualityControl();
    for (let second = 0; second < 60; second++) {
      // Dört saniyede bir çeyrek saniyelik donma.
      if (second % 4 === 0) expect(quality.add(0.24)).toBe(false);
      if (second % 4 === 0) expect(quality.add(0.24)).toBe(false);
      for (let i = 0; i < 60; i++) expect(quality.add(1 / 60)).toBe(false);
    }
    expect(quality.level).toBe(0);
  });

  it('sekme değişimi gibi uzun aralar takılma sayılmaz', () => {
    const quality = new QualityControl();
    for (let i = 0; i < 100; i++) expect(quality.add(3)).toBe(false);
    expect(quality.level).toBe(0);
  });
});

describe('FPS göstergesi', () => {
  it('yarım saniyede bir ortalamayı verir', () => {
    const meter = new FpsMeter();
    const shown: number[] = [];
    for (let i = 0; i < 61; i++) {
      const fps = meter.add(1 / 60);
      if (fps !== null) shown.push(fps);
    }
    expect(shown.length).toBeGreaterThanOrEqual(1);
    for (const fps of shown) expect(fps).toBe(60);
  });
});
