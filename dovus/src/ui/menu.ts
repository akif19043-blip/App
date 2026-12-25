import { CHARACTER_IDS, TOURNAMENT, type CharacterId, type Difficulty, type Pair } from '../game/config';
import { createTournament, isWon, nextRival } from '../game/tournament';
import { ARENA_IDS, type ArenaId } from '../render/arena';
import { OUTFITS } from '../render/outfits';
import { CUP } from './cup';
import { add, button } from './dom';
import './menu.css';
import type { Progress } from './progress';
import { ARENA_NAMES, HOMES, ROSTER } from './roster';
import { calm, LEVEL_NAMES, LEVELS, type Rival, type Settings } from './settings';

/**
 * `you` ve `rival` dövüşçü seçimi, `fight` menüsüz oyundur. Turnuvada `entrant` dövüşçü seçimi,
 * `ladder` rakiplerin sırası, `trophy` kupadır. `learned` öğreticinin sonudur.
 */
export type Screen = 'home' | 'you' | 'rival' | 'arena' | 'entrant' | 'ladder' | 'trophy' | 'learned' | 'settings' | 'pause' | 'result' | 'fight';
/** Maç bitince ne yapılabilir? Turnuvada kazanan sıradaki rakibe geçer, kaybeden yeniden dener. */
export type Outcome = 'match' | 'next' | 'again';

export interface MenuEvents {
  /** Ekran değişti. */
  onScreen(screen: Screen): void;
  /** Ayar veya seçim değişti; `settings` nesnesi güncellendi. */
  onChange(): void;
  onStart(rival: Rival): void;
  /** Turnuva başladı veya baştan başladı; `progress` güncellendi. */
  onEnter(): void;
  /** Turnuvada sıradaki rakiple dövüş. */
  onTournament(): void;
  onLesson(): void;
  onResume(): void;
  onRestart(): void;
}

const base = import.meta.env.BASE_URL;

/** Dövüş dışındaki bütün ekranlar. Arkada oyunun kendi sahnesi görünür. */
export class Menu {
  screen: Screen = 'home';
  private readonly root: HTMLElement;
  /** Ayarlardan geri dönülecek ekran. */
  private back: Screen = 'home';
  private twoPlayers = false;
  private outcome = { title: '', note: '', kind: 'match' as Outcome };

  constructor(
    private readonly parent: HTMLElement,
    private readonly settings: Settings,
    private readonly progress: Progress,
    private readonly events: MenuEvents,
  ) {
    this.root = add(parent, 'div', 'menu');
    this.root.addEventListener('keydown', (event) => this.moveFocus(event));
  }

  get rival(): Rival {
    return this.twoPlayers ? 'human' : this.settings.level;
  }

  showResult(title: string, note: string, kind: Outcome): void {
    this.outcome = { title, note, kind };
    this.show('result');
  }

  show(screen: Screen): void {
    if (screen === 'settings' && this.screen !== 'settings') this.back = this.screen;
    this.screen = screen;
    this.parent.classList.toggle('menu-open', screen !== 'fight');
    this.parent.dataset.screen = screen;
    this.draw();
    this.events.onScreen(screen);
  }

  /** Geri tuşu: bir önceki ekrana döner. Gidecek yer kalmadıysa false döner. */
  goBack(): boolean {
    const previous: Partial<Record<Screen, Screen>> = {
      you: 'home', rival: 'you', arena: 'rival', settings: this.back, result: 'home',
      entrant: this.standing() ?? 'home', ladder: 'home', trophy: 'home', learned: 'home',
    };
    if (this.screen === 'pause') this.events.onResume();
    else if (previous[this.screen]) this.show(previous[this.screen]!);
    else return false;
    return true;
  }

  private draw(): void {
    const { root, screen } = this;
    root.replaceChildren();
    // Turnuvanın ekranları, benzedikleri ekranın düzenini kullanır.
    const like: Partial<Record<Screen, string>> = { entrant: 'you', ladder: 'rival', trophy: 'you', learned: 'result' };
    root.className = `menu ${screen} ${like[screen] ?? ''}`;
    root.hidden = screen === 'fight';
    if (screen === 'fight') return (document.activeElement as HTMLElement | null)?.blur();
    const panel = add(root, 'div', 'menu-panel');
    const screens = {
      home: this.drawHome,
      you: this.drawYou,
      rival: this.drawRival,
      arena: this.drawArena,
      entrant: this.drawEntrant,
      ladder: this.drawLadder,
      trophy: this.drawTrophy,
      learned: this.drawLearned,
      settings: this.drawSettings,
      pause: this.drawPause,
      result: this.drawResult,
    };
    screens[screen].call(this, panel);
    // Klavyeyle oynayan doğrudan Enter'a basabilsin.
    panel.querySelector<HTMLElement>('.main')?.focus({ preventScroll: true });
  }

  private drawHome(panel: HTMLElement): void {
    const logo = add(panel, 'img', 'menu-logo');
    logo.src = `${base}logo.svg`;
    logo.alt = 'Altı Güç';
    const start = (twoPlayers: boolean) => () => {
      this.twoPlayers = twoPlayers;
      this.show('you');
    };
    button(panel, 'main', 'Oyna', start(false));
    const row = add(panel, 'div', 'menu-pair');
    button(row, '', 'Turnuva', () => this.show(this.standing() ?? 'entrant'));
    button(row, '', 'Öğren', () => this.events.onLesson());
    button(panel, 'needs-keyboard', '2 kişi oyna', start(true));
    button(panel, '', 'Ayarlar', () => this.show('settings'));
  }

  /** Süren turnuvanın sırası, kazanılmışsa kupası. Turnuva yoksa boştur. */
  private standing(): 'ladder' | 'trophy' | null {
    const { tournament } = this.progress;
    return tournament && (isWon(tournament) ? 'trophy' : 'ladder');
  }

  private drawEntrant(panel: HTMLElement): void {
    const standing = this.standing();
    add(panel, 'h2', '', 'Turnuvaya kiminle?');
    this.fighters(panel, 0);
    if (standing === 'ladder') add(panel, 'p', 'menu-warning', 'Başlarsan eski turnuvan silinir.');
    this.steps(panel, standing ?? 'home', 'Turnuvaya başla', () => {
      this.progress.tournament = createTournament(this.settings.pair[0]);
      this.events.onEnter();
      this.show('ladder');
    });
  }

  private drawLadder(panel: HTMLElement): void {
    const tournament = this.progress.tournament!;
    const { rivals, beaten } = tournament;
    const { id, level } = nextRival(tournament);
    add(panel, 'h2', '', `Turnuva: ${beaten + 1}. rakip`);
    const list = add(panel, 'ol', 'menu-ladder');
    rivals.forEach((rival, i) => {
      const { name, color } = ROSTER[rival];
      const item = add(list, 'li', i < beaten ? 'beaten' : i === beaten ? 'next' : '');
      item.style.setProperty('--power', color);
      const face = add(item, 'img');
      face.src = `${base}portraits/${rival}.webp`;
      face.alt = '';
      add(item, 'b', '', name);
      add(item, 'small', '', i < beaten ? 'Yenildi' : LEVEL_NAMES[TOURNAMENT[i]]);
      if (i === beaten) item.setAttribute('aria-current', 'step');
    });
    const about = add(panel, 'p', 'menu-about');
    add(about, 'strong', '', `${ROSTER[id].name} (${LEVEL_NAMES[level]})`);
    about.append(`, ${ARENA_NAMES[HOMES[id]]}. ${ROSTER[id].special}: ${ROSTER[id].about}`);
    const row = add(panel, 'div', 'menu-steps');
    button(row, '', 'Geri', () => this.show('home'));
    button(row, '', 'Baştan', () => this.show('entrant'));
    button(row, 'main', 'Dövüş!', () => this.events.onTournament());
  }

  private drawTrophy(panel: HTMLElement): void {
    const { fighter } = this.progress.tournament!;
    add(panel, 'div', 'menu-cup').innerHTML = CUP;
    add(panel, 'h2', 'menu-title', 'Kupa senin!');
    add(panel, 'p', '', `${ROSTER[fighter].name}, 5 rakibini de yendi.`);
    this.steps(panel, 'home', 'Yeni turnuva', () => this.show('entrant'));
  }

  private drawLearned(panel: HTMLElement): void {
    add(panel, 'h2', 'menu-title', 'Hazırsın!');
    add(panel, 'p', '', 'Şimdi hepsini dövüşte dene. Hareketlerini karıştır: rakip, hep aynısını yapana alışır.');
    button(panel, 'main', 'Oyna', () => this.show('you'));
    button(panel, '', 'Baştan öğren', () => this.events.onLesson());
    button(panel, '', 'Ana menü', () => this.show('home'));
  }

  private drawYou(panel: HTMLElement): void {
    add(panel, 'h2', '', this.twoPlayers ? '1. oyuncu dövüşçüsünü seçsin' : 'Dövüşçünü seç');
    this.fighters(panel, 0);
    this.steps(panel, 'home', 'Devam', () => this.show('rival'));
  }

  private drawRival(panel: HTMLElement): void {
    add(panel, 'h2', '', this.twoPlayers ? '2. oyuncu dövüşçüsünü seçsin' : 'Rakibini seç');
    this.fighters(panel, 1);
    if (!this.twoPlayers) this.levels(panel);
    this.steps(panel, 'you', 'Devam', () => this.show('arena'));
  }

  private fighters(panel: HTMLElement, side: 0 | 1): void {
    const grid = add(panel, 'div', 'menu-fighters');
    const row = add(panel, 'div', 'menu-chosen');
    const about = add(row, 'p', 'menu-about');
    about.setAttribute('role', 'status');
    const colors = add(row, 'div', 'menu-colors');
    colors.setAttribute('role', 'group');
    colors.setAttribute('aria-label', 'Kıyafet rengi');
    const cards = new Map<CharacterId, HTMLButtonElement>();
    const mark = () => {
      const chosen = this.settings.pair[side];
      const other = this.settings.pair[1 - side];
      for (const [id, card] of cards) {
        card.setAttribute('aria-pressed', String(id === chosen));
        // Rakip seçilirken senin dövüşçün alınamaz.
        card.disabled = side === 1 && id === other;
      }
      const { special, about: text } = ROSTER[chosen];
      about.replaceChildren();
      add(about, 'strong', '', `${special}: `);
      about.append(text);
      this.outfits(colors, chosen);
    };
    for (const id of CHARACTER_IDS) {
      const { name, power, color } = ROSTER[id];
      const card = button(grid, 'menu-card', '', () => {
        this.choose(side, id);
        mark();
      });
      card.style.setProperty('--power', color);
      const face = add(card, 'img');
      face.src = `${base}portraits/${id}.webp`;
      face.alt = '';
      const label = add(card, 'span');
      add(label, 'b', '', name);
      add(label, 'small', '', power);
      cards.set(id, card);
    }
    mark();
  }

  /** Seçili dövüşçünün kıyafet renkleri. Seçilen, yandaki dövüşçünün üstünde hemen görünür. */
  private outfits(box: HTMLElement, id: CharacterId): void {
    const { settings } = this;
    box.replaceChildren();
    const buttons = OUTFITS[id].map(({ name, main, accent }, i) => {
      const choice = button(box, 'menu-color', '', () => {
        settings.outfits = { ...settings.outfits, [id]: i };
        this.events.onChange();
        mark();
      });
      choice.style.setProperty('--main', main);
      choice.style.setProperty('--accent', accent);
      choice.setAttribute('aria-label', name);
      return choice;
    });
    const mark = () => buttons.forEach((element, i) => element.setAttribute('aria-pressed', String(i === settings.outfits[id])));
    mark();
  }

  private choose(side: 0 | 1, id: CharacterId): void {
    const { pair } = this.settings;
    if (pair[side] === id) return;
    const other = pair[1 - side];
    // Rakibin dövüşçüsünü sen alırsan rakip seninkini alır.
    const next: Pair = side === 0 ? [id, other === id ? pair[0] : other] : [other, id];
    this.settings.pair = next;
    this.events.onChange();
  }

  private levels(panel: HTMLElement): void {
    this.options<Difficulty>(panel, 'Zorluk', LEVELS, this.settings.level, (level) => (this.settings.level = level));
  }

  private drawArena(panel: HTMLElement): void {
    add(panel, 'h2', '', 'Nerede dövüşülsün?');
    const strip = add(panel, 'div', 'menu-arenas');
    const cards = new Map<ArenaId, HTMLButtonElement>();
    const mark = () => {
      for (const [id, card] of cards) card.setAttribute('aria-pressed', String(id === this.settings.arena));
    };
    for (const id of ARENA_IDS) {
      const card = button(strip, 'menu-place', '', () => {
        this.settings.arena = id;
        this.events.onChange();
        mark();
      });
      const view = add(card, 'img');
      view.src = `${base}arenas/${id}-kucuk.webp`;
      view.alt = '';
      add(card, 'span', '', ARENA_NAMES[id]);
      cards.set(id, card);
    }
    mark();
    this.steps(panel, 'rival', 'Dövüş!', () => this.events.onStart(this.rival));
  }

  private drawSettings(panel: HTMLElement): void {
    const { settings } = this;
    add(panel, 'h2', '', 'Ayarlar');
    const list = add(panel, 'div', 'menu-list');

    this.slider(list, 'Vuruş sesleri', settings.volume, (value) => (settings.volume = value));
    this.slider(list, 'Müzik', settings.music, (value) => (settings.music = value));
    this.options(list, 'Hareket', [['arrows', 'Oklar'], ['stick', 'Joystick']] as const, settings.move, (move) => (settings.move = move)).classList.add('needs-touch');
    const onOff = [[true, 'Açık'], [false, 'Kapalı']] as const;
    if (calm.matches) {
      const row = this.options(list, 'Kamera hareketi (telefonun kapattı)', onOff, false, () => {});
      for (const choice of row.querySelectorAll('button')) choice.disabled = true;
    } else this.options(list, 'Kamera hareketi', onOff, settings.camera, (on) => (settings.camera = on));
    this.options(list, 'Görüntü', [['auto', 'Otomatik'], ['light', 'Hızlı']] as const, settings.picture, (picture) => (settings.picture = picture));
    this.options(list, 'FPS sayacı', onOff, settings.fps, (on) => (settings.fps = on));
    this.options(list, 'Çarpışma kutuları', onOff, settings.boxes, (on) => (settings.boxes = on));
    button(add(panel, 'div', 'menu-steps'), 'main', 'Tamam', () => this.goBack());
  }

  private drawPause(panel: HTMLElement): void {
    add(panel, 'h2', '', 'Duraklatıldı');
    button(panel, 'main', 'Devam et', () => this.events.onResume());
    button(panel, '', 'Baştan başla', () => this.events.onRestart());
    button(panel, '', 'Ayarlar', () => this.show('settings'));
    button(panel, '', 'Ana menü', () => this.show('home'));
    add(panel, 'p', 'menu-about', 'Kombo: yumruk, yumruk, tekme. Tut fırlatır; tutulunca sen de Tut’a bas, kurtul. Aynı yöne iki kez bas, atıl. İnce çubuk sarı olunca Özel hazır.');
  }

  private drawResult(panel: HTMLElement): void {
    add(panel, 'h2', 'menu-title', this.outcome.title);
    add(panel, 'p', '', this.outcome.note);
    const { kind } = this.outcome;
    if (kind === 'next') button(panel, 'main', 'Sıradaki rakip', () => this.show('ladder'));
    else button(panel, 'main', kind === 'again' ? 'Tekrar dene' : 'Tekrar oyna', () => this.events.onRestart());
    if (kind === 'match') button(panel, '', 'Dövüşçü değiştir', () => this.show('you'));
    button(panel, '', 'Ana menü', () => this.show('home'));
  }

  private slider(parent: HTMLElement, title: string, value: number, set: (value: number) => void): void {
    const row = add(parent, 'label', 'menu-row');
    add(row, 'span', '', title);
    const input = add(row, 'input');
    Object.assign(input, { type: 'range', min: '0', max: '100', step: '5', value: String(Math.round(value * 100)) });
    input.addEventListener('input', () => {
      set(Number(input.value) / 100);
      this.events.onChange();
    });
  }

  /** Yan yana duran seçeneklerden biri seçilir. */
  private options<T>(parent: HTMLElement, title: string, choices: readonly (readonly [T, string])[], value: T, set: (value: T) => void): HTMLElement {
    const row = add(parent, 'div', 'menu-row');
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', title);
    add(row, 'span', '', title);
    const box = add(row, 'div', 'menu-options');
    const buttons = choices.map(([choice, text]) =>
      button(box, '', text, () => {
        set(choice);
        mark(choice);
        this.events.onChange();
      }),
    );
    const mark = (chosen: T) => buttons.forEach((element, i) => element.setAttribute('aria-pressed', String(choices[i][0] === chosen)));
    mark(value);
    return row;
  }

  private steps(panel: HTMLElement, back: Screen, next: string, onNext: () => void): void {
    const row = add(panel, 'div', 'menu-steps');
    button(row, '', 'Geri', () => this.show(back));
    button(row, 'main', next, onNext);
  }

  /** Ok tuşları düğmeler arasında gezer. */
  private moveFocus(event: KeyboardEvent): void {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
    if (!step || (event.target as HTMLElement).tagName === 'INPUT') return;
    event.preventDefault();
    const buttons = [...this.root.querySelectorAll<HTMLElement>('button:not(:disabled)')].filter((b) => b.offsetParent);
    const at = buttons.indexOf(document.activeElement as HTMLElement);
    buttons[(at + step + buttons.length) % buttons.length]?.focus();
  }
}
