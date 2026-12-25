import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cuesFor } from '../src/audio/cues';
import { TRACKS, type Track } from '../src/audio/music';
import { SOUND_FILES } from '../src/audio/player';
import { ATTACKS, MATCH, type AttackId } from '../src/game/config';
import type { FightEvent } from '../src/game/fight';
import { createMatch, stepMatch } from '../src/game/match';
import { press } from './helpers';

const names = Object.values(SOUND_FILES).flat();
const attacks = Object.keys(ATTACKS) as AttackId[];

function heard(...events: FightEvent[]): string[] {
  const match = createMatch();
  match.fight.events.push(...events);
  return cuesFor(match).map((cue) => cue.sound);
}
const hit = (attack: AttackId, more: Partial<FightEvent> = {}) =>
  ({ type: 'hit', fighter: 1, attack, blocked: false, ko: false, combo: 1, direction: 1, x: 2, y: 1, ...more }) as FightEvent;

describe('ses dosyaları', () => {
  it.each(names)('%s kısa, tek kanallı ve beklemeden başlar', (name) => {
    const url = new URL(`../public/sounds/${name}.wav`, import.meta.url);
    expect(existsSync(url)).toBe(true);
    const wav = readFileSync(url);
    expect(wav.toString('latin1', 0, 4)).toBe('RIFF');
    expect(wav.readUInt16LE(22)).toBe(1);
    const rate = wav.readUInt32LE(24);
    const samples = new Int16Array(wav.buffer.slice(wav.byteOffset + 44, wav.byteOffset + wav.length));
    expect(samples.length / rate).toBeLessThan(3);
    // Darbe sesi vuruştan yarım kareden geç duyulmasın.
    if (!/^(hit|heavy|blast|block)/.test(name)) return;
    const first = samples.findIndex((value) => Math.abs(value) > 0.3 * 32767);
    expect(first / rate).toBeLessThan(0.5 / 60);
  });

  it('hepsi birlikte telefon için küçük kalır', () => {
    const total = names.reduce((sum, name) => sum + readFileSync(new URL(`../public/sounds/${name}.wav`, import.meta.url)).length, 0);
    expect(total).toBeLessThan(1_300_000);
  });
});

describe('müzik', () => {
  it.each(Object.keys(TRACKS) as Track[])('%s müziği küçük, döngüsü dosyanın içinde kalır', (track) => {
    const file = readFileSync(new URL(`../public/music/${track}.mp3`, import.meta.url));
    expect(file.length).toBeLessThan(1_500_000);
    // Dosyalar saniyede 128 kilobittir (`sound/music.py`).
    const seconds = (file.length * 8) / 128_000;
    const { start, length } = TRACKS[track];
    expect(length).toBeGreaterThan(30);
    expect(start + length).toBeLessThan(seconds);
  });
});

describe('hangi olayda hangi ses', () => {
  it.each(attacks)('%s savrulurken, değince ve bloklanınca ses çıkar', (attack) => {
    expect(heard({ type: 'attack', fighter: 0, attack })).toHaveLength(1);
    expect(heard(hit(attack))).toHaveLength(1);
    expect(heard(hit(attack, { blocked: true }))).toEqual(['block']);
    expect(heard(hit(attack, { ko: true }))).toEqual([...heard(hit(attack)), 'ko']);
    // Son can blok yaparken de bitebilir.
    expect(heard(hit(attack, { ko: true, blocked: true }))).toEqual(['block', 'ko']);
  });

  it('ses vuruşun olduğu taraftan gelir', () => {
    const match = createMatch();
    match.fight.events.push(hit('punch'));
    expect(cuesFor(match)[0].pan).toBeGreaterThan(0);
  });

  it('raunt başında çan bir kez çalar', () => {
    const match = createMatch();
    let bells = 0;
    for (let i = 0; i < MATCH.introFrames + 60; i++) {
      stepMatch(match, [press(), press()]);
      bells += cuesFor(match).filter((cue) => cue.sound === 'bell').length;
    }
    expect(bells).toBe(1);
  });

  it('süre dolunca çan bir kez çalar', () => {
    const match = createMatch();
    match.phase = 'fight';
    match.timeLeft = 5;
    let bells = 0;
    for (let i = 0; i < 60; i++) {
      stepMatch(match, [press(), press()]);
      bells += cuesFor(match).filter((cue) => cue.sound === 'bell').length;
    }
    expect(bells).toBe(1);
  });
});
