import type { Button } from '../game/input';
import { nearestButton, padButtons, Stick, TouchInput, type ButtonCircle } from '../input/touch';
import './touch.css';

const PAD: Button[] = ['up', 'down', 'left', 'right'];
const ATTACKS: [Button, string][] = [
  ['block', 'Blok'],
  ['special', 'Özel'],
  ['grab', 'Tut'],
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

type Reader = (event: PointerEvent) => Button[];

/** Ekrandaki düğmeler. Dokunulan yeri tuşa çevirip `input` nesnesine yazar. */
export class TouchControls {
  readonly input = new TouchInput();
  private readonly left: HTMLElement;
  private readonly special: HTMLElement;
  private shownCharge = -1;
  private readonly buttons: HTMLElement[];
  /** Ekranın iki yanındaki düğme kümeleri. */
  private readonly clusters: HTMLElement[];
  private hinted = '';

  constructor(parent: HTMLElement) {
    // Dokunma alanları görünen düğmelerden geniştir; bakmadan basınca ıskalanmaz.
    const left = (this.left = part(parent, 'touch-zone touch-left'));
    const right = part(parent, 'touch-zone touch-right');
    const pad = part(left, 'touch-pad');
    const directions = PAD.map((button) => part(pad, 'touch-arrow', button));
    const cluster = part(right, 'touch-attacks');
    const attacks = ATTACKS.map(([button, text]) => part(cluster, 'touch-button', button, text));
    this.buttons = [...directions, ...attacks];
    this.special = attacks[ATTACKS.findIndex(([button]) => button === 'special')];

    const stick = part(left, 'touch-stick');
    this.clusters = [pad, stick, cluster];
    /** Joystick'i tutan parmak. İkinci bir parmak onu elinden almaz. */
    let holder = -1;
    const letGo = () => {
      holder = -1;
      stick.classList.remove('on');
      stick.removeAttribute('style');
    };
    this.listen(left, (event) => {
      if (left.classList.contains('stick')) {
        if (this.input.isDown(holder)) return () => [];
        holder = event.pointerId;
        return openStick(left, stick, event);
      }
      const box = pad.getBoundingClientRect();
      const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
      return (event) => padButtons(event.clientX - x, event.clientY - y, box.width / 2);
    }, (finger) => finger === holder && letGo());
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
      letGo();
      this.light();
    };
    window.addEventListener('blur', clear);
    document.addEventListener('visibilitychange', clear);

    // Parmak kullanan cihazda düğmeler baştan görünür, dokunmatik bilgisayarda ilk dokunuşta.
    const root = document.documentElement;
    if (matchMedia('(pointer: coarse)').matches) root.classList.add('touch');
    window.addEventListener('touchstart', () => root.classList.add('touch'), { passive: true });
  }

  /** Yürümek için ok yerine parmağın bastığı yerde açılan joystick kullanılır. */
  set stick(on: boolean) {
    this.left.classList.toggle('stick', on);
  }

  /** `measure` parmak basınca düğmelerin yerini ölçer; kayarken yeniden ölçülmez. */
  private listen(zone: HTMLElement, measure: (event: PointerEvent) => Reader, onRelease: (finger: number) => unknown = () => {}): void {
    const readers = new Map<number, Reader>();
    zone.addEventListener('pointerdown', (event) => {
      zone.setPointerCapture(event.pointerId);
      const read = measure(event);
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
        onRelease(event.pointerId);
        this.light();
      });
    }
    // Uzun basınca büyüteç ve menü açılmasın, çift dokununca sayfa yakınlaşmasın.
    zone.addEventListener('touchstart', (event) => event.preventDefault(), { passive: false });
    zone.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  /** Basılması istenen düğmeleri parlatır. */
  hint(buttons: readonly Button[]): void {
    const key = buttons.join();
    if (key === this.hinted) return;
    this.hinted = key;
    for (const element of this.buttons) element.classList.toggle('hint', buttons.includes(element.dataset.button as Button));
    this.left.classList.toggle('hint', buttons.some((button) => PAD.includes(button)));
  }

  /** Düğmelerin, ekranın iki yanından örttüğü genişliğin payı; büyük olanı. Düğmeler oyunun altındaysa 0. */
  covered(): number {
    if (innerHeight > innerWidth) return 0;
    const reach = this.clusters.map((element) => {
      const { left, right, width } = element.getBoundingClientRect();
      return width === 0 ? 0 : left + right < innerWidth ? right : innerWidth - left;
    });
    return Math.max(...reach) / innerWidth;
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

/** Joystick'i parmağın altında açar. Dönen işlev parmağı izler, topuzu çizer ve basılan yönleri verir. */
function openStick(zone: HTMLElement, element: HTMLElement, { clientX, clientY }: PointerEvent): Reader {
  const box = zone.getBoundingClientRect();
  const radius = element.offsetWidth / 2;
  // Ekranın kenarında da her yöne itecek yer kalsın.
  const inside = (at: number, size: number) => Math.min(Math.max(at, radius * 0.4), size - radius * 0.4);
  const stick = new Stick(inside(clientX, innerWidth), inside(clientY, innerHeight), radius);
  element.classList.add('on');
  return (event) => {
    const buttons = stick.follow(event.clientX, event.clientY);
    element.style.left = `${stick.x - box.left}px`;
    element.style.top = `${stick.y - box.top}px`;
    element.style.setProperty('--x', `${event.clientX - stick.x}px`);
    element.style.setProperty('--y', `${event.clientY - stick.y}px`);
    return buttons;
  };
}
