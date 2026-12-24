import type { Button } from '../src/game/input';
import { PLAYER_1_KEYS, PLAYER_2_KEYS } from '../src/input/keyboard';

// Ekran düğmeleri, oyunun zaten dinlediği klavye tuşlarına basar. Oyun dokunmayı bilmez.
const byId = (id: string) => document.getElementById(id)!;
const fingers = new Map<number, Button[]>();
let keys = PLAYER_1_KEYS;
let pressed = new Set<string>();

const send = (type: 'keydown' | 'keyup', code: string) =>
  window.dispatchEvent(new KeyboardEvent(type, { code }));

function update(): void {
  const buttons = new Set([...fingers.values()].flat());
  const next = new Set([...buttons].map((button) => keys[button]));
  for (const code of pressed) if (!next.has(code)) send('keyup', code);
  for (const code of next) if (!pressed.has(code)) send('keydown', code);
  pressed = next;
  for (const element of document.querySelectorAll<HTMLElement>('[data-button]')) {
    element.classList.toggle('on', buttons.has(element.dataset.button as Button));
  }
}

/** Parmağın yön tuşunun ortasına göre yeri. Çaprazda iki yön birden basılır. */
function directions(pad: HTMLElement, event: PointerEvent): Button[] {
  const box = pad.getBoundingClientRect();
  const x = event.clientX - (box.left + box.width / 2);
  const y = event.clientY - (box.top + box.height / 2);
  const length = Math.hypot(x, y);
  if (length < box.width * 0.1) return [];
  const result: Button[] = [];
  if (Math.abs(x) > length * 0.38) result.push(x < 0 ? 'left' : 'right');
  if (Math.abs(y) > length * 0.5) result.push(y < 0 ? 'up' : 'down');
  return result;
}

function release(event: PointerEvent): void {
  if (fingers.delete(event.pointerId)) update();
}

function listen(element: HTMLElement, read: (event: PointerEvent) => Button[]): void {
  element.addEventListener('pointerdown', (event) => {
    element.setPointerCapture(event.pointerId);
    fingers.set(event.pointerId, read(event));
    update();
  });
  element.addEventListener('pointermove', (event) => {
    if (!fingers.has(event.pointerId)) return;
    fingers.set(event.pointerId, read(event));
    update();
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    element.addEventListener(type, release);
  }
  // Uzun basınca yazı seçme ve menü açılmasın.
  element.addEventListener('touchstart', (event) => event.preventDefault(), { passive: false });
  element.addEventListener('contextmenu', (event) => event.preventDefault());
}

const pad = byId('pad');
listen(pad, (event) => directions(pad, event));
for (const button of document.querySelectorAll<HTMLElement>('#attacks [data-button]')) {
  listen(button, () => [button.dataset.button as Button]);
}

window.addEventListener('blur', () => {
  fingers.clear();
  update();
});
window.addEventListener('touchstart', () => document.documentElement.classList.add('touch'), {
  once: true,
  passive: true,
});

byId('restart').addEventListener('click', () => send('keydown', 'KeyR'));
byId('boxes').addEventListener('click', () => send('keydown', 'KeyH'));
byId('swap').addEventListener('click', () => {
  fingers.clear();
  update();
  keys = keys === PLAYER_1_KEYS ? PLAYER_2_KEYS : PLAYER_1_KEYS;
  const name = keys === PLAYER_1_KEYS ? 'Kor' : 'Poyraz';
  byId('swap').textContent = `Sen: ${name}`;
  document.documentElement.dataset.fighter = name.toLowerCase();
});
