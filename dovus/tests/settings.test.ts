import { describe, expect, it } from 'vitest';
import { DEFAULTS, loadSettings, readSettings, saveSettings } from '../src/ui/settings';

describe('ayarlar', () => {
  it('kaydedilen geri okunur', () => {
    const chosen = { ...DEFAULTS, volume: 0.35, music: 0, camera: false, fps: true, boxes: true, picture: 'light', move: 'stick', pair: ['ayaz', 'derya'], outfits: { ...DEFAULTS.outfits, ayaz: 2, kor: 1 }, arena: 'gol', level: 'hard' } as const;
    expect(readSettings(JSON.stringify(chosen))).toEqual(chosen);
  });

  it('kayıt yoksa veya bozuksa ilk ayarlarla açılır', () => {
    for (const text of [null, '', '{bozuk', 'null', '3', '[]']) expect(readSettings(text)).toEqual(DEFAULTS);
  });

  it('yalnızca geçersiz olanı değiştirir', () => {
    const read = (part: object) => readSettings(JSON.stringify({ ...DEFAULTS, fps: true, ...part }));
    const expected = { ...DEFAULTS, fps: true };
    expect(read({ volume: 7 })).toEqual(expected);
    expect(read({ volume: 'yüksek' })).toEqual(expected);
    expect(read({ music: -1 })).toEqual(expected);
    // Müzikten önceki sürümün kaydı.
    expect(read({ music: undefined })).toEqual(expected);
    expect(read({ arena: 'ay' })).toEqual(expected);
    expect(read({ level: 'human' })).toEqual(expected);
    expect(read({ camera: 1 })).toEqual(expected);
    expect(read({ move: 'fare' })).toEqual(expected);
    // Kıyafet renklerinden önceki sürüm ve bozuk kayıt.
    for (const outfits of [undefined, null, 'mor', { kor: 9 }, { kor: '1' }, { biri: 1 }]) expect(read({ outfits })).toEqual(expected);
    expect(read({ outfits: { derya: 2, kor: -1 } })).toEqual({ ...expected, outfits: { ...DEFAULTS.outfits, derya: 2 } });
    for (const pair of [['kor', 'kor'], ['kor'], ['kor', 'biri'], 'kor', null]) expect(read({ pair })).toEqual(expected);
  });

  it('eski sürümde titremeyi kapatanın kamerası da kapalı kalır', () => {
    const { camera: _, ...old } = DEFAULTS;
    expect(readSettings(JSON.stringify({ ...old, shake: false })).camera).toBe(false);
    expect(readSettings(JSON.stringify({ ...old, shake: true })).camera).toBe(true);
  });

  it('kayıt tutulamayan yerde oyun yine açılır', () => {
    // Testte localStorage yoktur; kısıtlı sayfa da böyle davranır.
    const mine = { ...DEFAULTS, camera: false };
    expect(() => saveSettings(mine)).not.toThrow();
    expect(loadSettings(mine)).toEqual(mine);
  });
});
