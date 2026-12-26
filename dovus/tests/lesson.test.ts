import { describe, expect, it } from 'vitest';
import { ARENA, FIGHTER, LESSON, THROW } from '../src/game/config';
import { createFight, type Fight } from '../src/game/fight';
import type { Button } from '../src/game/input';
import { createLesson, LESSONS, lessonAt, skipStep, stepLesson, wantedButtons, type Lesson, type LessonId } from '../src/game/lesson';
import { press } from './helpers';

function begin(id: LessonId): { lesson: Lesson; fight: Fight } {
  const [lesson, fight] = [createLesson(), createFight()];
  while (lessonAt(lesson) !== id) skipStep(lesson, fight);
  return { lesson, fight };
}

/** Parlayan düğmelere, onları gördükten `delay` kare sonra basan yeni oyuncu. Yaptığı karede durur. */
function follow(id: LessonId, delay: number, every = 8, limit = 60 * 20): number {
  const { lesson, fight } = begin(id);
  const seen: Button[][] = [];
  for (let frame = 0; frame < limit; frame++) {
    seen.push(wantedButtons(lesson, fight));
    const wanted = seen[frame - delay] ?? [];
    // Yönler ve blok basılı tutulur, vuruşlara tık tık basılır.
    const held = wanted.filter((b) => ['left', 'right', 'block'].includes(b) || frame % every < 4);
    // İki yön birden istenince önce birine, sonra öbürüne basar.
    const both = held.includes('left') && held.includes('right');
    if (stepLesson(lesson, fight, press(...(both ? [held[0]] : held)))) return frame;
  }
  return Infinity;
}

describe('öğretici', () => {
  it('sekiz hareketi sırayla öğretir', () => {
    expect(LESSONS).toEqual(['walk', 'block', 'combo', 'special', 'power', 'grab', 'escape', 'dash']);
  });

  it.each(['walk', 'block', 'combo', 'special', 'power', 'grab', 'escape'] as const)('%s: parlayan düğmeye geç de olsa basan yapar', (id) => {
    for (const delay of [10, 15, 20, 25]) expect(follow(id, delay), `${delay} kare geç`).toBeLessThan(60 * 10);
  });

  it('kombo: yavaş basan da yapar, takılıp kalmaz', () => {
    for (const every of [10, 14, 17, 22, 30, 40]) for (const delay of [0, 8, 15, 20]) expect(follow('combo', delay, every), `${every} karede bir, ${delay} kare geç`).toBeLessThan(60 * 15);
  });

  it('kombo: yumruktan sonra hiçbir şeye basılmazsa dövüş yine sürer', () => {
    const { lesson, fight } = begin('combo');
    fight.fighters[1].x = fight.fighters[0].x + 1;
    for (let i = 0; i < 120; i++) stepLesson(lesson, fight, i === 0 ? press('punch') : press());
    expect(fight.fighters[0].state).toBe('idle');
  });

  it('kombo: rakip uzaktayken yumruk değil, yürüme parlar', () => {
    const { lesson, fight } = begin('combo');
    fight.fighters[1].x = fight.fighters[0].x + 1.5;
    stepLesson(lesson, fight, press('punch'));
    expect(fight.fighters[0].attack).toBe('punch');
    expect(wantedButtons(lesson, fight)).toEqual(['right']);
  });

  it('atılma: aynı yöne iki kez basınca olur, bir kez basınca olmaz', () => {
    const { lesson, fight } = begin('dash');
    expect(wantedButtons(lesson, fight)).toEqual(['right']);
    const tap = (frames: number, ...buttons: Button[]) => Array.from({ length: frames }, () => stepLesson(lesson, fight, press(...buttons))).some(Boolean);
    expect(tap(4, 'right') || tap(40)).toBe(false);
    expect(tap(4, 'right') || tap(5) || tap(4, 'right')).toBe(true);
  });

  it('yapılınca "Güzel!" süresi kadar bekleyip sıradakine geçer', () => {
    const { lesson, fight } = begin('dash');
    skipStep(lesson, fight);
    expect(lessonAt(lesson)).toBeNull();

    const first = begin('special');
    expect(stepLesson(first.lesson, first.fight, press('special'))).toBe(true);
    expect(wantedButtons(first.lesson, first.fight)).toEqual([]);
    for (let i = 0; i < LESSON.praise - 1; i++) expect(stepLesson(first.lesson, first.fight, press())).toBe(false);
    expect(lessonAt(first.lesson)).toBe('special');
    stepLesson(first.lesson, first.fight, press());
    expect(first.lesson).toMatchObject({ praise: null });
    expect(lessonAt(first.lesson)).toBe('power');
  });

  it('hiçbir şey yapmayan yerinde sayar ama yenilmez', () => {
    for (const id of LESSONS) {
      const { lesson, fight } = begin(id);
      for (let i = 0; i < 60 * 30; i++) {
        expect(stepLesson(lesson, fight, press()), id).toBe(false);
        expect(fight.fighters[0].health, id).toBeGreaterThan(FIGHTER.maxHealth / 2);
      }
      expect(fight.over).toBe(false);
      expect(lessonAt(lesson)).toBe(id);
    }
  });

  it('özel, kendi adımında doludur', () => {
    expect(begin('combo').fight.fighters[0].specialWait).toBeGreaterThan(0);
    expect(begin('special').fight.fighters[0].specialWait).toBe(0);
  });

  it('güçler: yönsüz Özel sayılmaz; hemen yeniden dolar ve yönle yapılır', () => {
    const { lesson, fight } = begin('power');
    expect(stepLesson(lesson, fight, press('special'))).toBe(false);
    for (let i = 0; i < 80; i++) expect(stepLesson(lesson, fight, press())).toBe(false);
    expect(stepLesson(lesson, fight, press('right', 'special'))).toBe(true);
  });

  it('tutulunca düğme, kurtulma süresi dolmadan önce parlar', () => {
    const { lesson, fight } = begin('escape');
    let lit = 0;
    while (fight.fighters[0].state !== 'held' || fight.fighters[0].stateFrame < THROW.escape) {
      stepLesson(lesson, fight, press());
      if (wantedButtons(lesson, fight).includes('grab')) lit++;
    }
    // Yarım saniye: insan yaklaşık çeyrek saniyede basar.
    expect(lit).toBeGreaterThanOrEqual(30);
  });

  it('köşede de yapılır', () => {
    for (const id of ['block', 'combo', 'grab', 'escape'] as const) {
      const { lesson, fight } = begin(id);
      fight.fighters[0].x = -ARENA.halfWidth;
      fight.fighters[1].x = -ARENA.halfWidth + 1;
      let done = false;
      for (let i = 0; i < 900 && !done; i++) done = stepLesson(lesson, fight, press(...wantedButtons(lesson, fight).filter((b) => b === 'block' || i % 8 < 4)));
      expect(done, id).toBe(true);
    }
  });
});
