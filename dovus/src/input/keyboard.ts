import type { Button, InputFrame, InputSource } from '../game/input';

export type KeyMap = Record<Button, string>;

// Değerler tuşun klavyedeki yeridir (KeyboardEvent.code).
export const PLAYER_1_KEYS: KeyMap = {
  left: 'KeyA',
  right: 'KeyD',
  up: 'KeyW',
  down: 'KeyS',
  punch: 'KeyJ',
  kick: 'KeyK',
  block: 'KeyL',
  special: 'Semicolon', // Türkçe klavyede Ş
  grab: 'KeyH',
};

export const PLAYER_2_KEYS: KeyMap = {
  left: 'ArrowLeft',
  right: 'ArrowRight',
  up: 'ArrowUp',
  down: 'ArrowDown',
  punch: 'KeyI',
  kick: 'KeyO',
  block: 'KeyP',
  special: 'BracketLeft', // Türkçe klavyede Ğ
  grab: 'KeyU',
};

export class KeyboardInput implements InputSource {
  private readonly held = new Set<string>();
  /** Son okumadan beri basılanlar. İki adım arasında basılıp bırakılan tuş kaybolmaz. */
  private readonly tapped = new Set<string>();

  constructor(
    target: EventTarget,
    private readonly keys: KeyMap,
  ) {
    const used = new Set(Object.values(keys));
    target.addEventListener('keydown', (e) => {
      const event = e as KeyboardEvent;
      if (!used.has(event.code) || event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault();
      if (event.repeat) return;
      this.held.add(event.code);
      this.tapped.add(event.code);
    });
    target.addEventListener('keyup', (e) => this.held.delete((e as KeyboardEvent).code));
    // Pencere odağı kaybedince keyup gelmez; tuş basılı kalmış gibi olmasın.
    target.addEventListener('blur', () => {
      this.held.clear();
      this.tapped.clear();
    });
  }

  read(): InputFrame {
    const down = (button: Button) =>
      this.held.has(this.keys[button]) || this.tapped.has(this.keys[button]);
    const frame: InputFrame = {
      left: down('left'),
      right: down('right'),
      up: down('up'),
      down: down('down'),
      punch: down('punch'),
      kick: down('kick'),
      block: down('block'),
      special: down('special'),
      grab: down('grab'),
    };
    this.tapped.clear();
    return frame;
  }
}
