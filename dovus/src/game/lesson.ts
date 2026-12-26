import { ATTACKS, CHARACTERS, FIGHTER, LESSON, SPECIAL } from './config';
import { stepFight, type Fight, type FightEvent } from './fight';
import { spendsSpecial, type Fighter } from './fighter';
import { NO_INPUT, type Button, type InputFrame } from './input';

/** Öğreticinin adımları, sırasıyla. */
export const LESSONS = ['walk', 'block', 'combo', 'special', 'power', 'grab', 'escape', 'dash'] as const;
export type LessonId = (typeof LESSONS)[number];

/** Öğretici: oyuncu her hareketi bir kez yapınca sıradakine geçilir. Kimse yenilmez, süre akmaz. */
export interface Lesson {
  /** Kaçıncı adımda; `LESSONS.length` olunca bitmiştir. */
  step: number;
  /** Adım yapıldıysa üstünden geçen kare. */
  praise: number | null;
  /** Yürüme adımında sola ve sağa yürünen yol. */
  walked: { left: number; right: number };
  /** Rakip oyuncunun dibinde kaç karedir bekliyor? */
  beside: number;
  /** Dövüş, kombonun sıradaki tuşunu kaç karedir bekliyor? */
  waited: number;
}

export function createLesson(): Lesson {
  return { step: 0, praise: null, walked: { left: 0, right: 0 }, beside: 0, waited: 0 };
}

export const lessonAt = ({ step }: Lesson): LessonId | null => LESSONS[step] ?? null;

function startStep(lesson: Lesson, fight: Fight, step: number): void {
  Object.assign(lesson, createLesson(), { step });
  // Özel, öğretilirken doludur; öbür adımlarda olağan dolar.
  if (lessonAt(lesson) === 'special' || lessonAt(lesson) === 'power') fight.fighters[0].specialWait = 0;
}

/** Bu adımı yapmadan geçer. */
export function skipStep(lesson: Lesson, fight: Fight): void {
  if (lessonAt(lesson)) startStep(lesson, fight, lesson.step + 1);
}

const gapOf = ({ fighters: [you, rival] }: Fight) => Math.abs(rival.x - you.x);
const towards = (f: Fighter, other: Fighter): Button => (other.x > f.x ? 'right' : 'left');
const free = ({ state }: Fighter) => state === 'idle' || state === 'walk';

/** Rakip de tuşlara basar: adım neyi gerektiriyorsa onu yapar. */
function rivalInput(lesson: Lesson, fight: Fight): InputFrame {
  const [you, rival] = fight.fighters;
  const press = (button: Button): InputFrame => ({ ...NO_INPUT, [button]: true });
  const id = lesson.praise === null ? lessonAt(lesson) : null;
  const { strike, grab, guard } = LESSON.near;
  const range = { walk: Infinity, block: strike, combo: strike, special: Infinity, power: Infinity, grab: guard, escape: grab, dash: Infinity };
  // Yerdekinin veya havadakinin üstüne yürümez, kalkmasını bekler.
  const calm = you.y === 0 && you.state !== 'knockdown' && you.state !== 'rise';
  if (!id || !calm) lesson.beside = 0;
  if (!id) return NO_INPUT;
  if (gapOf(fight) > range[id] && calm) {
    lesson.beside = 0;
    return press(towards(rival, you));
  }
  if (id === 'grab') return press('block');
  if (!calm || !free(rival) || (id !== 'block' && id !== 'escape')) return NO_INPUT;
  const [every, button] = id === 'block' ? ([LESSON.punchEvery, 'punch'] as const) : ([LESSON.grabEvery, 'grab'] as const);
  if (++lesson.beside < every) return NO_INPUT;
  lesson.beside = 0;
  return press(button);
}

/** Oyuncu bu adımdaki hareketi yaptı mı? */
function isDone(lesson: Lesson, { fighters: [you], events }: Fight): boolean {
  const saw = (test: (event: FightEvent) => boolean) => events.some(test);
  switch (lessonAt(lesson)) {
    case 'walk':
      if (you.state === 'walk') lesson.walked[you.vx < 0 ? 'left' : 'right'] += Math.abs(you.vx);
      return Math.min(lesson.walked.left, lesson.walked.right) >= LESSON.stride;
    case 'block':
      return saw((e) => e.type === 'hit' && e.fighter === 0 && e.blocked);
    case 'combo':
      return saw((e) => e.type === 'hit' && e.fighter === 1 && e.combo >= LESSON.combo && !e.blocked);
    case 'special':
      return saw((e) => e.type === 'attack' && e.fighter === 0 && spendsSpecial(you.character, e.attack));
    case 'power':
      return saw((e) => e.type === 'attack' && e.fighter === 0 && Object.values<string>(CHARACTERS[you.character].powers).includes(e.attack));
    case 'grab':
      return saw((e) => e.type === 'hit' && e.fighter === 1 && e.attack === 'grab');
    case 'escape':
      return saw((e) => e.type === 'part');
    case 'dash':
      return saw((e) => e.type === 'dash' && e.fighter === 0);
    default:
      return false;
  }
}

/** Kombo öğretilirken değen vuruşun donması uzar; yeni oynayan sıradaki tuşa yetişir. Maçta böyle bir bekleme yoktur. */
function waitForNext(lesson: Lesson, fight: Fight): void {
  const { attack, attackHasHit, queued } = fight.fighters[0];
  const due = lessonAt(lesson) === 'combo' && attack !== null && attackHasHit && queued.length === 0 && ATTACKS[attack].next;
  lesson.waited = due ? lesson.waited + 1 : 0;
  if (due && lesson.waited <= LESSON.patience) fight.freeze = Math.max(fight.freeze, 1);
}

/** Öğreticiyi bir kare ilerletir. Adım bu karede yapıldıysa true döner. */
export function stepLesson(lesson: Lesson, fight: Fight, input: InputFrame): boolean {
  // Kendine gelenin canı hemen dolar; öğretici yenilgiyle bitmez.
  for (const f of fight.fighters) if (free(f)) f.health = FIGHTER.maxHealth;
  // Yönü unutup düz Özel yapan beklemeden bir daha dener.
  if (lessonAt(lesson) === 'power' && free(fight.fighters[0])) fight.fighters[0].specialWait = 0;
  waitForNext(lesson, fight);
  stepFight(fight, [input, rivalInput(lesson, fight)]);
  if (lesson.praise !== null) {
    if (++lesson.praise >= LESSON.praise) startStep(lesson, fight, lesson.step + 1);
    return false;
  }
  if (!isDone(lesson, fight)) return false;
  lesson.praise = 0;
  return true;
}

/** O anda basılması gereken tuşlar; ekrandaki düğmeleri parlar. */
export function wantedButtons(lesson: Lesson, fight: Fight): Button[] {
  const [you, rival] = fight.fighters;
  if (lesson.praise !== null) return [];
  const forward = towards(you, rival);
  switch (lessonAt(lesson)) {
    case 'walk':
      return (['left', 'right'] as const).filter((side) => lesson.walked[side] < LESSON.stride);
    case 'block':
      return ['block'];
    case 'combo': {
      // Boşa giden yumruğun arkası gelmez; önce yanına gidilir.
      if (gapOf(fight) > LESSON.near.strike && !you.attackHasHit) return [forward];
      return (you.queued.at(-1) ?? you.attack) === 'hook' ? ['kick'] : ['punch'];
    }
    case 'special':
      return you.specialWait === SPECIAL.cooldown ? [] : ['special'];
    case 'power':
      return you.attack ? [] : [forward, 'special'];
    case 'grab':
      return gapOf(fight) > LESSON.near.grab ? [forward] : ['grab'];
    case 'escape':
      return lesson.beside > LESSON.grabEvery - LESSON.grabWarning || rival.attack === 'grab' || you.state === 'held' ? ['grab'] : [];
    case 'dash':
      return [forward];
    default:
      return [];
  }
}
