import { FIGHTER, IMPACT, MATCH } from '../game/config';
import { canSkipFinale, introduced, type Match } from '../game/match';
import { announcement, chanceLeft, charge, curtain, nameOf, secondsLeft } from './announce';
import { add } from './dom';
import './hud.css';
import { ROSTER } from './roster';

const LOW_HEALTH = 0.25;
const LOW_SECONDS = 10;
/** "3 vuruş!" yazısının süresi (kare). */
const COMBO_FRAMES = 55;

/** Türkçe klavyede iki oyuncunun özel tuşu (`src/input/keyboard.ts`). */
const SPECIAL_KEYS = ['Ş', 'Ğ'];

/** Bir dövüşçünün can barı, adı ve kazandığı rauntlar. */
class Side {
  private readonly root: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly lost: HTMLElement;
  private readonly left: HTMLElement;
  private readonly label: HTMLElement;
  private readonly pips: HTMLElement[];
  private readonly charge: HTMLElement;
  private shown = '';
  private shownCharge = -1;

  constructor(parent: HTMLElement) {
    this.root = add(parent, 'div', 'hud-side');
    this.bar = add(this.root, 'div', 'hud-bar');
    this.bar.setAttribute('role', 'img');
    this.lost = add(this.bar, 'i', 'lost');
    this.left = add(this.bar, 'i', 'left');
    this.charge = add(add(this.root, 'div', 'hud-charge'), 'i');
    const row = add(this.root, 'div', 'hud-name');
    this.label = add(row, 'span');
    this.pips = Array.from({ length: MATCH.winsNeeded }, () => add(row, 'i', 'hud-pip'));
  }

  show(name: string, color: string): void {
    this.label.textContent = name;
    this.root.style.setProperty('--power', color);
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

/** Dövüş sırasında ekranın üstündeki yazılar. Maçı yalnızca okur. */
export class Hud {
  private readonly root: HTMLElement;
  private readonly sides: [Side, Side];
  private readonly time: HTMLElement;
  private readonly call: HTMLElement;
  private readonly curtain: HTMLElement;
  private readonly fps: HTMLElement;
  private readonly combo: HTMLElement;
  private readonly card: HTMLElement;
  private readonly cardName: HTMLElement;
  private readonly cardPower: HTMLElement;
  private readonly timer: HTMLElement;
  private readonly key: HTMLElement;
  private readonly wait: HTMLElement;
  private shownWait: number | null = null;
  /** İnternetten maçta bu telefonun tarafı. Tek cihazda oynanırken null; ekrandaki düğmeler birinci oyuncunundur. */
  private mine: 0 | 1 | null = null;
  private shownCard: 0 | 1 | null = null;
  private comboFrames = 0;
  private shownCall: string | null = null;
  private shownSeconds = -1;
  private shownCurtain = -1;

  constructor(private readonly parent: HTMLElement) {
    this.root = add(parent, 'div', 'hud');
    this.curtain = add(this.root, 'div', 'hud-curtain');
    const top = add(this.root, 'div', 'hud-top');
    const left = new Side(top);
    const middle = add(top, 'div', 'hud-middle');
    this.time = add(middle, 'div', 'hud-time');
    this.fps = add(middle, 'div', 'hud-fps');
    this.sides = [left, new Side(top)];
    this.call = add(this.root, 'div', 'hud-call');
    this.call.setAttribute('role', 'status');
    const chance = add(this.root, 'div', 'hud-chance');
    const hint = add(chance, 'p');
    add(hint, 'span', 'by-touch', "Özel'e bas");
    this.key = add(hint, 'span', 'by-key');
    this.timer = add(add(chance, 'div'), 'i');
    this.combo = add(this.root, 'div', 'hud-combo');
    this.combo.hidden = true;
    this.card = add(this.root, 'div', 'hud-card');
    this.card.setAttribute('role', 'status');
    this.cardName = add(this.card, 'b');
    this.cardPower = add(this.card, 'span');
    this.wait = add(this.root, 'div', 'hud-wait');
    this.wait.setAttribute('role', 'status');
    this.wait.hidden = true;
    const skip = add(this.root, 'p', 'hud-skip');
    add(skip, 'span', 'by-touch', 'Geçmek için dokun');
    add(skip, 'span', 'by-key', 'Geçmek için bir tuşa bas');
  }

  /** Maç başında sırası gelen dövüşçünün adı ve gücü. Bu sırada can barları ve düğmeler görünmez. */
  private introduce(match: Match): void {
    const side = introduced(match);
    if (side === this.shownCard) return;
    this.shownCard = side;
    this.parent.classList.toggle('entrance', side !== null);
    if (side === null) return;
    const { name, power, color } = ROSTER[match.characters[side]];
    this.cardName.textContent = name;
    this.cardPower.textContent = power;
    this.card.style.setProperty('--power', color);
    this.card.classList.toggle('right', side === 1);
    this.card.classList.remove('pop');
    void this.card.offsetWidth; // Animasyon baştan başlasın.
    this.card.classList.add('pop');
  }

  /** Son söz beklenirken hangi tuşa basılacağı ve kalan süre; bitirişte yalnızca görüntü. */
  private finale(match: Match): void {
    const { phase, result } = match;
    const left = chanceLeft(match);
    const { classList } = this.parent;
    if (classList.toggle('chance', left !== null && match.phaseFrame >= IMPACT.koFreeze)) {
      this.key.textContent = `${SPECIAL_KEYS[this.mine === null ? result!.winner! : 0]} tuşuna bas`;
      this.timer.style.transform = `scaleX(${left})`;
    }
    const others = phase === 'chance' && result!.winner !== (this.mine ?? 0);
    classList.toggle('second', others);
    // İnternette öbür oyuncunun tuşu bu cihazda değildir.
    classList.toggle('away', others && this.mine !== null);
    classList.toggle('finale', phase === 'finale');
    classList.toggle('skippable', this.mine === null && canSkipFinale(match));
    classList.toggle('over', left === null && (phase === 'chance' || phase === 'finale' || phase === 'roundEnd' || phase === 'matchEnd'));
  }

  /** Yeni maç: adlar ve renkler. `note` rakibin adının yanına yazılır. `mine`: internetten maçta bu telefonun tarafı. */
  begin(match: Match, note: string, mine: 0 | 1 | null = null): void {
    this.mine = mine;
    this.sides.forEach((side, i) => {
      const name = nameOf(match, i as 0 | 1);
      const tag = mine === i ? 'Sen' : i === 1 - (mine ?? 0) ? note : '';
      side.show(tag ? `${name} (${tag})` : name, ROSTER[match.characters[i]].color);
    });
    this.combo.hidden = true;
    this.comboFrames = 0;
  }

  /** `road`: internetten maçta gecikme ve yol. */
  showFps(fps: number | null, road = ''): void {
    this.fps.textContent = fps === null ? '' : `${fps} FPS${road && `, ${road}`}`;
  }

  /** Bağlantı koptu; `seconds` sonra maç biter. Bağlantı varsa null. */
  showWait(seconds: number | null): void {
    if (seconds === this.shownWait) return;
    this.shownWait = seconds;
    this.wait.hidden = seconds === null;
    this.wait.replaceChildren('Bağlantı bekleniyor…');
    add(this.wait, 'b', '', String(seconds ?? ''));
  }

  /** Dövüşün her adımından sonra çağrılır. */
  step({ fight, phase, characters }: Match): void {
    for (const event of fight.events) {
      if (event.type !== 'hit' || event.combo < 2) continue;
      this.combo.textContent = `${event.combo} vuruş!`;
      this.combo.style.setProperty('--power', ROSTER[characters[1 - event.fighter]].color);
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

  /** Her çizimde çağrılır. `quiet` iken menü açıktır; ortadaki yazılar görünmez. */
  update(match: Match, quiet: boolean): void {
    match.fight.fighters.forEach((f, i) => {
      this.sides[i].update(f.health, match.wins[i]);
      this.sides[i].updateCharge(charge(match, i as 0 | 1));
    });

    this.introduce(match);
    this.finale(match);

    const seconds = secondsLeft(match);
    if (seconds !== this.shownSeconds) {
      this.shownSeconds = seconds;
      this.time.textContent = String(seconds);
      this.time.classList.toggle('low', seconds <= LOW_SECONDS);
    }

    const call = quiet ? null : announcement(match, this.mine);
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

    const dark = quiet ? 0 : curtain(match);
    if (dark !== this.shownCurtain) this.curtain.style.opacity = String((this.shownCurtain = dark));
  }
}
