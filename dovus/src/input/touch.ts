import { NO_INPUT, type Button, type InputFrame, type InputSource } from '../game/input';

/**
 * Parmakları tuşlara çevirir. Her parmak ayrı izlenir; biri yürütürken diğeri
 * vurabilir. Ekranı bilmez, yerleri `ui/touchControls.ts` verir.
 */
export class TouchInput implements InputSource {
  private readonly fingers = new Map<number, readonly Button[]>();
  /** Son okumadan beri dokunulanlar. İki adım arasında dokunup kaldırılan tuş kaybolmaz. */
  private readonly tapped = new Set<Button>();

  press(finger: number, buttons: readonly Button[]): void {
    this.fingers.set(finger, buttons);
    for (const button of buttons) this.tapped.add(button);
  }

  /** Parmak kaldırılmadan kaydı. Ekrana basmamış parmağı yok sayar. */
  move(finger: number, buttons: readonly Button[]): void {
    if (this.fingers.has(finger)) this.fingers.set(finger, buttons);
  }

  /** Parmak hâlâ ekranda mı? */
  isDown(finger: number): boolean {
    return this.fingers.has(finger);
  }

  release(finger: number): void {
    this.fingers.delete(finger);
  }

  clear(): void {
    this.fingers.clear();
    this.tapped.clear();
  }

  isHeld(button: Button): boolean {
    for (const buttons of this.fingers.values()) if (buttons.includes(button)) return true;
    return false;
  }

  read(): InputFrame {
    const frame = { ...NO_INPUT };
    for (const button of this.tapped) frame[button] = true;
    for (const buttons of this.fingers.values()) for (const button of buttons) frame[button] = true;
    this.tapped.clear();
    return frame;
  }
}

/**
 * Parmağın yön tuşunun ortasına göre yeri (sağ ve aşağı artı). Çaprazda iki yön
 * birden basılır. Yürürken parmak biraz kayınca zıplamasın diye yukarı ve aşağı
 * yataydan en az 35 derece ister. `rest`: ortada hiçbir yöne basmayan payı.
 */
export function padButtons(x: number, y: number, radius: number, rest = 0.2): Button[] {
  const length = Math.hypot(x, y);
  if (length < radius * rest) return [];
  const buttons: Button[] = [];
  if (Math.abs(x) > length * 0.38) buttons.push(x < 0 ? 'left' : 'right');
  if (Math.abs(y) > length * 0.574) buttons.push(y < 0 ? 'up' : 'down');
  return buttons;
}

/** Ortası parmağın ilk dokunduğu yer olduğundan joystick'in boş payı oklardan geniştir. */
const STICK_REST = 0.28;

/**
 * Parmağın dokunduğu yerde açılan joystick. Parmak kenarından taşarsa ortası
 * peşinden gelir; böylece ters yöne dönmek hep kısa sürer.
 */
export class Stick {
  constructor(
    public x: number,
    public y: number,
    readonly radius: number,
  ) {}

  /** Parmak buraya geldi. Basılan yönleri verir. */
  follow(x: number, y: number): Button[] {
    const over = Math.hypot(x - this.x, y - this.y) / this.radius;
    if (over > 1) {
      this.x = x - (x - this.x) / over;
      this.y = y - (y - this.y) / over;
    }
    return padButtons(x - this.x, y - this.y, this.radius, STICK_REST);
  }
}

export interface ButtonCircle {
  button: Button;
  x: number;
  y: number;
  radius: number;
}

/** Parmağa en yakın düğme. Kenarın biraz dışına basmak da sayılır. */
export function nearestButton(x: number, y: number, circles: readonly ButtonCircle[]): Button[] {
  let best: Button[] = [];
  let bestDistance = 1.35;
  for (const circle of circles) {
    const distance = Math.hypot(x - circle.x, y - circle.y) / circle.radius;
    if (distance < bestDistance) [best, bestDistance] = [[circle.button], distance];
  }
  return best;
}
