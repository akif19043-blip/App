import { describe, expect, it } from 'vitest';
import { flashes, sparks, stars } from '../src/render/storm';

describe('çölün fırtınası', () => {
  const step = 1 / 60;
  const seen = Array.from({ length: 60 * 600 }, (_, i) => flashes(i * step));

  it('şimşek ara sıra çakar, çoğu zaman gök sakindir', () => {
    for (const i of [0, 1, 2]) {
      const bright = seen.filter((all) => all[i] > 0.05).length / seen.length;
      expect(bright).toBeGreaterThan(0.02);
      expect(bright).toBeLessThan(0.2);
      expect(Math.max(...seen.map((all) => all[i]))).toBeLessThanOrEqual(1);
      expect(Math.min(...seen.map((all) => all[i]))).toBe(0);
    }
  });

  it('gözü yormaz: hiçbir saniyede üçten çok parlama olmaz', () => {
    const total = seen.map((all) => Math.min(1, all[0] + all[1] + 0.5 * all[2]));
    // Parlama: ışığın bir karede belirgin biçimde yükselmeye başladığı an.
    const starts = total.flatMap((v, i) => (i > 1 && v - total[i - 1] > 0.05 && total[i - 1] - total[i - 2] <= 0.05 ? [i] : []));
    expect(starts.length).toBeGreaterThan(50);
    for (let i = 3; i < starts.length; i++) expect((starts[i] - starts[i - 3]) * step).toBeGreaterThan(1);
  });

  it('aynı anda hep aynı görünür', () => expect(flashes(123.4)).toEqual(flashes(123.4)));

  it('kıvılcım, şimşek ve yıldızların biçimi eksiksiz', () => {
    for (const shape of [sparks([[0, 5, -10, 1, 5.5, -10, 0.03, 0.4]], [[24, 6, 7], [37, 7, 9], [-47, 4, 6]], 60), stars([[10, 20, 0.1], [-30, 12, 0.2]], 62)]) {
      const corners = shape.getAttribute('position').count;
      for (const name of Object.keys(shape.attributes)) {
        expect(shape.getAttribute(name).count).toBe(corners);
        expect(Array.from(shape.getAttribute(name).array).every(Number.isFinite)).toBe(true);
      }
      expect(Math.max(...Array.from(shape.index!.array))).toBeLessThan(corners);
    }
  });
});
