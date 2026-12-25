import { describe, expect, it } from 'vitest';
import { DEFAULTS, loadSettings, readSettings, saveSettings } from '../src/ui/settings';

describe('ayarlar', () => {
  it('kaydedilen geri okunur', () => {
    const chosen = { ...DEFAULTS, volume: 0.35, music: 0, shake: false, fps: true, boxes: true, picture: 'light', pair: ['ayaz', 'derya'], arena: 'gol', level: 'hard' } as const;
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
    expect(read({ shake: 1 })).toEqual(expected);
    for (const pair of [['kor', 'kor'], ['kor'], ['kor', 'biri'], 'kor', null]) expect(read({ pair })).toEqual(expected);
  });

  it('kayıt tutulamayan yerde oyun yine açılır', () => {
    // Testte localStorage yoktur; kısıtlı sayfa da böyle davranır.
    const mine = { ...DEFAULTS, shake: false };
    expect(() => saveSettings(mine)).not.toThrow();
    expect(loadSettings(mine)).toEqual(mine);
  });
});
