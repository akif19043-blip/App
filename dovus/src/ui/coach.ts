import type { Fight } from '../game/fight';
import { lessonAt, LESSONS, wantedButtons, type Lesson, type LessonId } from '../game/lesson';
import type { Button } from '../game/input';
import './coach.css';
import { add, button } from './dom';

interface Text {
  title: string;
  touch: string;
  /** Türkçe klavyedeki tuşlarla (`src/input/keyboard.ts`). */
  keys: string;
}

export const LESSON_TEXTS: Record<LessonId, Text> = {
  walk: { title: 'Yürüme', touch: 'Önce bir yana, sonra öbür yana yürü.', keys: 'A ve D ile iki yana da yürü.' },
  block: { title: 'Blok', touch: 'Rakip yumruk atacak. Blok’a basılı tut.', keys: 'Rakip yumruk atacak. L’ye basılı tut.' },
  combo: { title: 'Kombo', touch: 'Yanına git, hızlıca bas: Yumruk, Yumruk, Tekme.', keys: 'Yanına git, hızlıca bas: J, J, K.' },
  special: { title: 'Özel', touch: 'Özel doldu, bas. Dövüşte 3 saniyede dolar.', keys: 'Özel doldu, Ş’ye bas. Dövüşte 3 saniyede dolar.' },
  power: { title: 'Güçler', touch: 'Rakibe doğru basarken Özel’e bas. Geri ve aşağı da dene.', keys: 'D’ye basarken Ş’ye bas. A ve S ile de dene.' },
  grab: { title: 'Tutma', touch: 'Rakip hep blokta. Yanına git, Tut’a bas.', keys: 'Rakip hep blokta. Yanına git, H’ye bas.' },
  escape: { title: 'Kurtulma', touch: 'Rakip seni tutacak. Tut parlayınca hemen bas.', keys: 'Rakip seni tutacak. Tutunca hemen H’ye bas.' },
  dash: { title: 'Atılma', touch: 'Aynı yöne iki kez hızlı bas.', keys: 'Aynı yöne iki kez hızlı bas: D, D.' },
};

/** Öğreticinin üstteki yazısı ve düğmeleri. */
export class Coach {
  private readonly title: HTMLElement;
  private readonly touch: HTMLElement;
  private readonly keys: HTMLElement;
  private readonly root: HTMLElement;
  private shown = '';

  constructor(parent: HTMLElement, onSkip: () => void, onExit: () => void) {
    this.root = add(parent, 'div', 'coach');
    const text = add(this.root, 'div', 'coach-text');
    text.setAttribute('role', 'status');
    this.title = add(text, 'b');
    this.touch = add(text, 'span', 'by-touch');
    this.keys = add(text, 'span', 'by-key');
    // Boşluk veya Enter dövüş tuşu değildir; yine de düğme odağı üstünde tutmasın.
    const act = (action: () => void) => () => {
      (document.activeElement as HTMLElement | null)?.blur();
      action();
    };
    button(this.root, '', 'Bu adımı geç', act(onSkip));
    button(this.root, '', 'Çık', act(onExit));
  }

  /** Yazıyı günceller ve parlaması gereken tuşları verir. */
  update(lesson: Lesson, fight: Fight): Button[] {
    const id = lessonAt(lesson);
    const done = lesson.praise !== null;
    const key = `${id} ${done}`;
    if (id && key !== this.shown) {
      this.shown = key;
      const { title, touch, keys } = LESSON_TEXTS[id];
      this.title.textContent = `${lesson.step + 1}/${LESSONS.length} ${title}`;
      this.touch.textContent = done ? 'Güzel!' : touch;
      this.keys.textContent = done ? 'Güzel!' : keys;
      this.root.classList.toggle('done', done);
    }
    return id ? wantedButtons(lesson, fight) : [];
  }
}
