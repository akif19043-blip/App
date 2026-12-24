import { describe, expect, it } from 'vitest';
import { FixedClock } from '../src/game/clock';
import { KeyboardInput, PLAYER_1_KEYS } from '../src/input/keyboard';

describe('sabit adım', () => {
  it.each([30, 60, 90, 144])('%i Hz ekranda saniyede 60 adım işler', (hz) => {
    const clock = new FixedClock();
    let steps = 0;
    for (let i = 0; i < hz * 10; i++) steps += clock.advance(1 / hz);
    expect(Math.abs(steps - 600)).toBeLessThanOrEqual(1);
  });

  it('uzun takılmadan sonra hızlanarak yetişmeye çalışmaz', () => {
    const clock = new FixedClock();
    expect(clock.advance(10)).toBeLessThanOrEqual(5);
    expect(clock.advance(1 / 60)).toBeLessThanOrEqual(1);
  });
});

describe('klavye', () => {
  const send = (target: EventTarget, type: string, code: string, extra = {}) =>
    target.dispatchEvent(Object.assign(new Event(type), { code, ...extra }));

  it('basılı tutulan tuşu okur, bırakınca durur', () => {
    const target = new EventTarget();
    const keyboard = new KeyboardInput(target, PLAYER_1_KEYS);
    send(target, 'keydown', 'KeyD');
    expect(keyboard.read().right).toBe(true);
    expect(keyboard.read().right).toBe(true);
    send(target, 'keyup', 'KeyD');
    expect(keyboard.read().right).toBe(false);
  });

  it('iki adım arasında basılıp bırakılan tuşu kaçırmaz', () => {
    const target = new EventTarget();
    const keyboard = new KeyboardInput(target, PLAYER_1_KEYS);
    send(target, 'keydown', 'KeyJ');
    send(target, 'keyup', 'KeyJ');
    expect(keyboard.read().punch).toBe(true);
    expect(keyboard.read().punch).toBe(false);
  });

  it('pencere odağı kaybolunca tuşları bırakır', () => {
    const target = new EventTarget();
    const keyboard = new KeyboardInput(target, PLAYER_1_KEYS);
    send(target, 'keydown', 'KeyD');
    target.dispatchEvent(new Event('blur'));
    expect(keyboard.read().right).toBe(false);
  });
});
