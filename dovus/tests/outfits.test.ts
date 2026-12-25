import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CHARACTER_IDS } from '../src/game/config';
import * as THREE from 'three';
import { Dye, OUTFITS } from '../src/render/outfits';

const roster = readFileSync(new URL('../blender/roster.py', import.meta.url), 'utf8');

/** `blender/roster.py` içinde dövüşçünün boyanabilen iki rengi. */
function modelColors(id: string): string[] {
  const start = roster.indexOf(`"${id}", 1.`);
  const text = roster.slice(start, roster.indexOf('def pieces', start));
  const names = text.match(/dyes = \("(\w+)", "(\w+)"\)/)!.slice(1);
  return names.map((name) => {
    const line = text.split('\n').find((l) => l.includes('rgb(') && l.split('=')[0].split(',').some((word) => word.trim() === name))!;
    const at = line.split('=')[0].split(',').findIndex((word) => word.trim() === name);
    return `#${line.match(/rgb\("(\w+)"\)/g)![at].slice(5, 11).toLowerCase()}`;
  });
}

describe('kıyafet renkleri', () => {
  it.each(CHARACTER_IDS)('%s: üç rengi var, ilki modelin kendi rengi', (id) => {
    expect(OUTFITS[id]).toHaveLength(3);
    const [own] = OUTFITS[id];
    expect([own.main, own.accent]).toEqual(modelColors(id));
    expect(new Set(OUTFITS[id].map(({ name }) => name)).size).toBe(3);
  });

  it.each(CHARACTER_IDS)('%s: koyu kumaş aşırı parlatılıp bozulmaz', (id) => {
    const light = (hex: string) => new THREE.Color(hex).toArray().reduce((sum, part, i) => sum + part * [0.2126, 0.7152, 0.0722][i], 0);
    const [own, ...others] = OUTFITS[id];
    for (const { main, accent } of others) {
      expect(light(main) / light(own.main)).toBeLessThan(4);
      expect(light(accent) / light(own.accent)).toBeLessThan(4);
    }
  });

  it('ilk kıyafet modeli değiştirmez, bilinmeyen sıra ilkine döner', () => {
    const dye = new Dye('kor');
    expect(dye.on.value).toBe(0);
    dye.set(1);
    expect(dye.on.value).toBe(1);
    dye.set(0);
    expect(dye.on.value).toBe(0);
    dye.set(1);
    dye.set(7);
    expect(dye.on.value).toBe(0);
  });
});
