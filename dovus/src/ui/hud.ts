import { FIGHTER, MATCH, SPECIAL, type Difficulty } from '../game/config';
import { matchWinner, type Match } from '../game/match';
import { announcement, curtain, NAMES, secondsLeft } from './announce';
import './hud.css';

/** Karşındaki: bilgisayarın zorluğu veya aynı klavyedeki ikinci kişi. */
export type Rival = Difficulty | 'human';

const RIVALS: [Rival, string][] = [
  ['easy', 'Kolay'],
  ['medium', 'Orta'],
  ['hard', 'Zor'],
  ['human', '2 kişi'],
];
const LOW_HEALTH = 0.25;
const LOW_SECONDS = 10;
/** "3 vuruş!" yazısının süresi (kare). */
const COMBO_FRAMES = 55;

function add<K extends keyof HTMLElementTagNameMap>(
  parent: HTMLElement,
  tag: K,
  className = '',
  text = '',
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  parent.append(element);
  return element;
}

/** Bir dövüşçünün can barı, adı ve kazandığı rauntlar. */
class Side {
  private readonly bar: HTMLElement;
  private readonly lost: HTMLElement;
  private readonly left: HTMLElement;
  private readonly label: HTMLElement;
  private readonly pips: HTMLElement[];
  private readonly charge: HTMLElement;
  private shown = '';
  private shownCharge = -1;

  constructor(parent: HTMLElement, name: string) {
    const side = add(parent, 'div', 'hud-side');
    this.bar = add(side, 'div', 'hud-bar');
    this.bar.setAttribute('role', 'img');
    this.lost = add(this.bar, 'i', 'lost');
    this.left = add(this.bar, 'i', 'left');
    this.charge = add(add(side, 'div', 'hud-charge'), 'i');
    const row = add(side, 'div', 'hud-name');
    this.label = add(row, 'span', '', name);
    this.pips = Array.from({ length: MATCH.winsNeeded }, () => add(row, 'i', 'hud-pip'));
  }

  rename(text: string): void {
    this.label.textContent = text;
  }

  /** Özel hareketin dolduğu kısım, 0 ile 1 arası. */
  updateCharge(ratio: number): void {
    const percent = Math.floor(ratio * 50) * 2;
    if (percent === this.shownCharge) return;
    this.shownCharge = percent;
    this.charge.style.transform = `scaleX(${percent / 100})`;
    this.charge.classList.toggle('ready', percent === 100);
  }

  update(health: number, wins: number): void {
    const key = `${health} ${wins}`;
    if (key === this.shown) return; // Değişmeyen ekrana dokunma; telefonda her kare önemli.
    this.shown = key;
    const ratio = health / FIGHTER.maxHealth;
    this.left.style.transform = this.lost.style.transform = `scaleX(${ratio})`;
    this.bar.classList.toggle('low', ratio > 0 && ratio <= LOW_HEALTH);
    this.bar.setAttribute('aria-label', `Can: ${health}`);
    this.pips.forEach((pip, i) => pip.classList.toggle('won', i < wins));
  }
}

/** Oyunun üstündeki yazılar ve zorluk seçimi. Maçı yalnızca okur. */
export class Hud {
  private readonly root: HTMLElement;
  private readonly top: HTMLElement;
  private readonly sides: [Side, Side];
  private readonly time: HTMLElement;
  private readonly call: HTMLElement;
  private readonly curtain: HTMLElement;
  private readonly menu: HTMLElement;
  private readonly title: HTMLElement;
  private readonly note: HTMLElement;
  private readonly buttons = new Map<Rival, HTMLButtonElement>();
  private rival: Rival = 'easy';
  private shownCall: string | null = null;
  private shownSeconds = -1;
  private shownCurtain = -1;
  private readonly fps: HTMLElement;
  private readonly combo: HTMLElement;
  private comboFrames = 0;

  constructor(
    private readonly parent: HTMLElement,
    onChoose: (rival: Rival) => void,
  ) {
    this.root = add(parent, 'div', 'hud');
    this.curtain = add(this.root, 'div', 'hud-curtain');
    this.top = add(this.root, 'div', 'hud-top');
    const kor = new Side(this.top, NAMES[0]);
    const middle = add(this.top, 'div', 'hud-middle');
    this.time = add(middle, 'div', 'hud-time');
    this.fps = add(middle, 'div', 'hud-fps');
    this.sides = [kor, new Side(this.top, NAMES[1])];
    this.call = add(this.root, 'div', 'hud-call');
    this.call.setAttribute('role', 'status');

    this.combo = add(this.root, 'div', 'hud-combo');
    this.combo.hidden = true;

    this.menu = add(this.root, 'div', 'hud-menu');
    this.title = add(this.menu, 'h1');
    this.note = add(this.menu, 'p');
    const choices = add(this.menu, 'div', 'hud-choices');
    add(this.menu, 'p', 'hud-tip', 'Kombo: yumruk, yumruk, tekme. İnce çubuk sarı olunca Özel hazır.');
    for (const [rival, text] of RIVALS) {
      const button = add(choices, 'button', rival === 'human' ? 'needs-keyboard' : '', text);
      button.type = 'button';
      button.addEventListener('click', () => {
        this.rival = rival;
        this.closeMenu();
        onChoose(rival);
      });
      this.buttons.set(rival, button);
    }
    this.openMenu('Dövüş', 'Sen Kor’sun. Rakibin ne kadar zor olsun?');
  }

  /** Zorluk seçimini açar. */
  openMenu(title = 'Yeni maç', note = 'Zorluğu seç, maç baştan başlasın.'): void {
    this.title.textContent = title;
    this.note.textContent = note;
    this.menu.hidden = false;
    this.parent.classList.add('menu-open');
    for (const [rival, button] of this.buttons) button.classList.toggle('last', rival === this.rival);
    this.buttons.get(this.rival)!.focus({ preventScroll: true });
  }

  private closeMenu(): void {
    this.menu.hidden = true;
    this.parent.classList.remove('menu-open');
    (document.activeElement as HTMLElement | null)?.blur();
    const label = RIVALS.find(([rival]) => rival === this.rival)![1];
    this.sides[1].rename(this.rival === 'human' ? NAMES[1] : `${NAMES[1]} (${label})`);
  }

  showFps(fps: number): void {
    this.fps.textContent = `${fps} FPS`;
  }

  /** Dövüşün her adımından sonra çağrılır. */
  step({ fight, phase }: Match): void {
    for (const event of fight.events) {
      if (event.type !== 'hit' || event.combo < 2) continue;
      this.combo.textContent = `${event.combo} vuruş!`;
      this.combo.classList.toggle('poyraz', event.fighter === 0);
      this.combo.classList.remove('pop');
      this.combo.hidden = false;
      void this.combo.offsetWidth; // Animasyon baştan başlasın.
      this.combo.classList.add('pop');
      this.comboFrames = COMBO_FRAMES;
    }
    if (this.comboFrames > 0 && (--this.comboFrames === 0 || phase !== 'fight')) {
      this.comboFrames = 0;
      this.combo.hidden = true;
    }
  }

  /** Her çizimde çağrılır. */
  update(match: Match): void {
    const menuOpen = !this.menu.hidden;
    match.fight.fighters.forEach((f, i) => {
      this.sides[i].update(f.health, match.wins[i]);
      this.sides[i].updateCharge(1 - f.specialWait / SPECIAL.cooldown);
    });

    const seconds = secondsLeft(match);
    if (seconds !== this.shownSeconds) {
      this.shownSeconds = seconds;
      this.time.textContent = String(seconds);
      this.time.classList.toggle('low', seconds <= LOW_SECONDS);
    }

    const call = menuOpen ? null : announcement(match);
    if (call !== this.shownCall) {
      this.shownCall = call;
      this.call.textContent = call ?? '';
      this.call.classList.toggle('ko', call === 'K.O.');
      this.call.classList.remove('pop');
      if (call) {
        void this.call.offsetWidth; // Animasyon aynı yazıda da baştan başlasın.
        this.call.classList.add('pop');
      }
    }

    const dark = menuOpen ? 0 : curtain(match);
    if (dark !== this.shownCurtain) this.curtain.style.opacity = String((this.shownCurtain = dark));

    if (match.phase === 'matchEnd' && !menuOpen) this.showResult(match);
  }

  private showResult(match: Match): void {
    const winner = matchWinner(match) ?? 0;
    const score = `${match.wins[winner]}-${match.wins[1 - winner]}`;
    let title = `${NAMES[winner]} kazandı!`;
    if (this.rival !== 'human') title = winner === 0 ? 'Kazandın!' : 'Kaybettin';
    this.openMenu(title, `${NAMES[winner]} maçı ${score} aldı. Yeni maç için zorluğu seç.`);
  }
}
