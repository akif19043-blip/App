import type { Button } from '../game/input';
import { nearestButton, padButtons, TouchInput, type ButtonCircle } from '../input/touch';
import './touch.css';

const PAD: Button[] = ['up', 'down', 'left', 'right'];
const ATTACKS: [Button, string][] = [
  ['block', 'Blok'],
  ['special', 'Özel'],
  ['punch', 'Yumruk'],
  ['kick', 'Tekme'],
];

function part(parent: HTMLElement, className: string, button?: Button, text = ''): HTMLElement {
  const element = document.createElement('div');
  element.className = className;
  element.textContent = text;
  if (button) element.dataset.button = button;
  parent.append(element);
  return element;
}

/** Ekrandaki düğmeler. Dokunulan yeri tuşa çevirip `input` nesnesine yazar. */
export class TouchControls {
  readonly input = new TouchInput();
  private readonly special: HTMLElement;
  private shownCharge = -1;
  private readonly buttons: HTMLElement[];

  constructor(parent: HTMLElement) {
    // Dokunma alanları görünen düğmelerden geniştir; bakmadan basınca ıskalanmaz.
    const left = part(parent, 'touch-zone touch-left');
    const right = part(parent, 'touch-zone touch-right');
    const pad = part(left, 'touch-pad');
    const directions = PAD.map((button) => part(pad, 'touch-arrow', button));
    const cluster = part(right, 'touch-attacks');
    const attacks = ATTACKS.map(([button, text]) => part(cluster, 'touch-button', button, text));
    this.buttons = [...directions, ...attacks];
    this.special = attacks[ATTACKS.findIndex(([button]) => button === 'special')];

    this.listen(left, () => {
      const box = pad.getBoundingClientRect();
      const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
      return (event) => padButtons(event.clientX - x, event.clientY - y, box.width / 2);
    });
    this.listen(right, () => {
      const circles = attacks.map((element): ButtonCircle => {
        const box = element.getBoundingClientRect();
        const radius = box.width / 2;
        const button = element.dataset.button as Button;
        return { button, radius, x: box.left + radius, y: box.top + radius };
      });
      return (event) => nearestButton(event.clientX, event.clientY, circles);
    });

    // Bildirim gelince veya ekran kilitlenince parmağın kalktığı haber verilmeyebilir.
    const clear = () => {
      this.input.clear();
      this.light();
    };
    window.addEventListener('blur', clear);
    document.addEventListener('visibilitychange', clear);

    // Parmak kullanan cihazda düğmeler baştan görünür, dokunmatik bilgisayarda ilk dokunuşta.
    const root = document.documentElement;
    if (matchMedia('(pointer: coarse)').matches) root.classList.add('touch');
    window.addEventListener('touchstart', () => root.classList.add('touch'), { passive: true });
  }

  /** `measure` parmak basınca düğmelerin yerini ölçer; kayarken yeniden ölçülmez. */
  private listen(zone: HTMLElement, measure: () => (event: PointerEvent) => Button[]): void {
    const readers = new Map<number, (event: PointerEvent) => Button[]>();
    zone.addEventListener('pointerdown', (event) => {
      zone.setPointerCapture(event.pointerId);
      const read = measure();
      readers.set(event.pointerId, read);
      this.input.press(event.pointerId, read(event));
      this.light();
    });
    zone.addEventListener('pointermove', (event) => {
      const read = readers.get(event.pointerId);
      if (!read) return;
      this.input.move(event.pointerId, read(event));
      this.light();
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      zone.addEventListener(type, (event) => {
        readers.delete(event.pointerId);
        this.input.release(event.pointerId);
        this.light();
      });
    }
    // Uzun basınca büyüteç ve menü açılmasın, çift dokununca sayfa yakınlaşmasın.
    zone.addEventListener('touchstart', (event) => event.preventDefault(), { passive: false });
    zone.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  /** Özel tuşunun dolduğu kısım, 0 ile 1 arası. */
  showCharge(ratio: number): void {
    const percent = Math.floor(ratio * 50) * 2;
    if (percent === this.shownCharge) return;
    this.shownCharge = percent;
    this.special.style.setProperty('--charge', `${percent}%`);
    this.special.classList.toggle('ready', percent === 100);
  }

  private light(): void {
    for (const element of this.buttons) {
      element.classList.toggle('on', this.input.isHeld(element.dataset.button as Button));
    }
  }
}
