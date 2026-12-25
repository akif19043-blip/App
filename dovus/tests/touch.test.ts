import { describe, expect, it } from 'vitest';
import { combine, NO_INPUT, type Button, type InputFrame } from '../src/game/input';
import { nearestButton, padButtons, Stick, TouchInput, type ButtonCircle } from '../src/input/touch';
import { fightAt, press } from './helpers';
import { stepFight } from '../src/game/fight';

const pressed = (frame: InputFrame) =>
  (Object.keys(frame) as Button[]).filter((button) => frame[button]).sort();

describe('parmaklar', () => {
  it('bir parmak yürütürken diğeri vurur; vuran kalkınca yürüme sürer', () => {
    const touch = new TouchInput();
    touch.press(1, ['right']);
    touch.press(2, ['kick']);
    expect(pressed(touch.read())).toEqual(['kick', 'right']);
    touch.release(2);
    expect(pressed(touch.read())).toEqual(['right']);
    touch.release(1);
    expect(touch.read()).toEqual(NO_INPUT);
  });

  it('üç parmak aynı anda çalışır', () => {
    const touch = new TouchInput();
    touch.press(1, ['left']);
    touch.press(2, ['block']);
    touch.press(3, ['punch']);
    expect(pressed(touch.read())).toEqual(['block', 'left', 'punch']);
  });

  it('iki adım arasındaki kısa dokunuş kaybolmaz ve bir kez okunur', () => {
    const touch = new TouchInput();
    touch.press(1, ['punch']);
    touch.release(1);
    expect(pressed(touch.read())).toEqual(['punch']);
    expect(touch.read()).toEqual(NO_INPUT);
  });

  it('kayan parmak yeni tuşa geçer, basmamış parmak bir şey yapmaz', () => {
    const touch = new TouchInput();
    touch.press(1, ['left']);
    touch.read();
    touch.move(1, ['right']);
    touch.move(9, ['kick']);
    expect(pressed(touch.read())).toEqual(['right']);
  });

  it('pencere odağı gidince hiçbir tuş basılı kalmaz', () => {
    const touch = new TouchInput();
    touch.press(1, ['right']);
    touch.clear();
    expect(touch.read()).toEqual(NO_INPUT);
  });

  it('klavyeyle birlikte tek oyuncu gibi okunur ve dövüşte aynı sonucu verir', () => {
    const touch = new TouchInput();
    const player = combine({ read: () => press('right') }, touch);
    touch.press(1, ['kick']);
    expect(pressed(player.read())).toEqual(['kick', 'right']);

    const byTouch = fightAt(1);
    const byKeyboard = fightAt(1);
    const finger = new TouchInput();
    finger.press(1, ['kick']);
    for (let i = 0; i < 40; i++) {
      stepFight(byTouch, [finger.read(), NO_INPUT]);
      stepFight(byKeyboard, [press('kick'), NO_INPUT]);
    }
    expect(byTouch).toEqual(byKeyboard);
    expect(byTouch.fighters[1].health).toBeLessThan(100);
  });
});

describe('yön tuşu', () => {
  const at = (degrees: number) => {
    const angle = (degrees * Math.PI) / 180;
    return padButtons(Math.cos(angle) * 60, -Math.sin(angle) * 60, 80).sort();
  };

  it('dört yönü ve çaprazları tanır', () => {
    expect(at(0)).toEqual(['right']);
    expect(at(90)).toEqual(['up']);
    expect(at(180)).toEqual(['left']);
    expect(at(270)).toEqual(['down']);
    expect(at(45)).toEqual(['right', 'up']);
    expect(at(135)).toEqual(['left', 'up']);
  });

  it('yürürken parmak 30 derece kaysa da zıplamaz', () => {
    expect(at(30)).toEqual(['right']);
    expect(at(150)).toEqual(['left']);
  });

  it('tam ortası boştur, düğmenin dışına kayan parmak yönü korur', () => {
    expect(padButtons(5, 5, 80)).toEqual([]);
    expect(padButtons(200, 10, 80)).toEqual(['right']);
  });
});

describe('joystick', () => {
  it('ortası parmağın ilk dokunduğu yerdir', () => {
    const stick = new Stick(300, 500, 64);
    expect(stick.follow(300, 500)).toEqual([]);
    expect(stick.follow(310, 495)).toEqual([]);
    expect(stick.follow(340, 500)).toEqual(['right']);
    expect(stick.follow(260, 505)).toEqual(['left']);
    expect(stick.follow(300, 460)).toEqual(['up']);
    expect(stick.follow(300, 540)).toEqual(['down']);
    expect(stick.follow(335, 465).sort()).toEqual(['right', 'up']);
    expect([stick.x, stick.y]).toEqual([300, 500]);
  });

  it('kenardan taşan parmağın peşinden gelir, ters yöne kısa bir hareket yeter', () => {
    const stick = new Stick(100, 100, 64);
    expect(stick.follow(400, 100)).toEqual(['right']);
    expect(stick.x).toBeCloseTo(336);
    expect(stick.follow(310, 100)).toEqual(['left']);
  });
});

describe('vuruş düğmeleri', () => {
  const circles: ButtonCircle[] = [
    { button: 'punch', x: 50, y: 100, radius: 40 },
    { button: 'kick', x: 140, y: 100, radius: 40 },
  ];

  it('en yakın düğmeyi seçer, kenarın az dışını da sayar', () => {
    expect(nearestButton(55, 95, circles)).toEqual(['punch']);
    expect(nearestButton(98, 100, circles)).toEqual(['kick']);
    expect(nearestButton(50, 150, circles)).toEqual(['punch']);
  });

  it('uzağa dokununca hiçbirine basmaz', () => {
    expect(nearestButton(50, 170, circles)).toEqual([]);
  });
});
