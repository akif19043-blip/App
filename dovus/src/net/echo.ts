import type { FightEvent } from '../game/fight';

/** Tahmin tutmayınca bir vuruş birkaç kare kayabilir; bu kadar yakındaki aynı olay ikinci kez gösterilmez. */
const NEAR = 10;

interface Shown {
  frame: number;
  name: string;
  /** Şu anki akışta bir karşılığı var mı? */
  matched: boolean;
}

/** Yeri ve yüksekliği tahminle biraz kayabildiği için adına katılmaz. */
function nameOf(event: FightEvent): string {
  const { type, fighter } = event;
  if (type === 'hit') return `${type} ${fighter} ${event.attack} ${event.blocked} ${event.ko}`;
  if (type === 'attack') return `${type} ${fighter} ${event.attack}`;
  return `${type} ${fighter} ${type === 'finale' ? event.moment : ''}`;
}

/**
 * Düzeltilen kareler yeniden işletilince aynı ses ve kıvılcım ikinci kez çıkmasın, tahminde olmayan
 * vuruş da kaybolmasın: her olay bir kez, ilk öğrenildiğinde gösterilir.
 */
export class Echo {
  private shown: Shown[] = [];
  private fresh: FightEvent[] = [];
  private last = -1;

  /** Maç bir kare işletildi. Kare numarası geri gittiyse geçmiş düzeltiliyordur. */
  step(frame: number, events: readonly FightEvent[]): void {
    if (frame <= this.last) for (const one of this.shown) if (one.frame >= frame) one.matched = false;
    this.last = frame;
    for (const event of events) {
      const name = nameOf(event);
      const near = this.shown.filter((one) => !one.matched && one.name === name && Math.abs(one.frame - frame) <= NEAR);
      const same = near.sort((a, b) => Math.abs(a.frame - frame) - Math.abs(b.frame - frame))[0];
      if (same) Object.assign(same, { frame, matched: true });
      else {
        this.shown.push({ frame, name, matched: true });
        this.fresh.push(event);
      }
    }
    if (this.shown.length > 60) this.shown = this.shown.filter((one) => one.frame > frame - 60);
  }

  /** Henüz gösterilmeyen olaylar. */
  take(): FightEvent[] {
    const { fresh } = this;
    this.fresh = [];
    return fresh;
  }
}
