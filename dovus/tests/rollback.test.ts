import { describe, expect, it } from 'vitest';
import { AiInput } from '../src/game/ai';
import { MATCH, type Pair } from '../src/game/config';
import type { FightEvent } from '../src/game/fight';
import type { InputFrame } from '../src/game/input';
import { createMatch, introduce, stepMatch, type Match } from '../src/game/match';
import { Echo } from '../src/net/echo';
import { pack, toInput, toKeys, unpack, type Packet } from '../src/net/packet';
import { DELAY, GUESS, Rollback, summary } from '../src/net/rollback';
import { press } from './helpers';
import { seeded } from './players';

const PAIR: Pair = ['kor', 'derya'];

function newMatch(): Match {
  const match = createMatch(PAIR);
  match.finishers = [true, true];
  return match;
}

/** Yavaş, düzensiz ve kayıplı internet. Süreler karedir. */
interface Road {
  slow: number;
  uneven?: number;
  lost?: number;
  /** Bu kareler arasında hiçbir paket geçmez. */
  cut?: [number, number];
}

/** İki telefon. `late`: ikincisi maça bu kadar kare geç başlar. */
class Phones {
  readonly matches = [newMatch(), newMatch()];
  readonly sessions: [Rollback, Rollback];
  readonly keys: [InputFrame[], InputFrame[]] = [[], []];
  readonly settled: [Map<number, number>, Map<number, number>] = [new Map(), new Map()];
  /** Her telefonda gösterilen olaylar. */
  readonly echoes = [new Echo(), new Echo()];
  readonly heard: { side: number; frame: number; again: boolean }[] = [];
  private readonly mail: { at: number; to: number; data: ArrayBuffer }[] = [];
  private readonly random = seeded(7);
  private readonly players: AiInput[];
  private readonly clocks = [0, 0];
  time = 0;

  constructor(private readonly road: Road, private readonly late = 0) {
    this.sessions = [0, 1].map((side) => new Rollback(this.matches[side], side as 0 | 1, 3, (frame, again) => {
      this.heard.push({ side, frame, again });
      this.echoes[side].step(frame, this.matches[side].fight.events);
    })) as [Rollback, Rollback];
    // Tuşlara insan gibi basan iki oyuncu: her biri kendi ekranını görür.
    this.players = [0, 1].map((side) => new AiInput(this.matches[side].fight, side as 0 | 1, 'hard', seeded(side + 40)));
  }

  tick(): void {
    this.time++;
    const { slow, uneven = 0, lost = 0, cut = [0, 0] } = this.road;
    for (const letter of this.mail.filter(({ at }) => at <= this.time)) {
      this.mail.splice(this.mail.indexOf(letter), 1);
      this.sessions[letter.to].receive(unpack(letter.data)!);
    }
    for (const side of [0, 1] as const) {
      if (side === 1 && this.time <= this.late) continue;
      const session = this.sessions[side];
      this.clocks[side] += session.pace;
      if (this.clocks[side] >= 1) {
        this.clocks[side]--;
        const input = this.players[side].read();
        if (session.advance(input)) this.keys[side].push(input);
      }
      const { settled } = session;
      const at = Math.min(session.known + 1, session.frame);
      if (settled && !this.settled[side].has(at)) this.settled[side].set(at, summary(settled));
      if (this.random() < lost || (this.time >= cut[0] && this.time < cut[1])) continue;
      this.mail.push({ at: this.time + slow + Math.floor(this.random() * uneven), to: 1 - side, data: pack(session.packet()) });
    }
  }

  run(frames: number): this {
    for (let i = 0; i < frames; i++) this.tick();
    return this;
  }

  /** İki tarafın kesinleşmiş kareleri birbirinin ve tek cihazda oynanan maçın aynısı mı? */
  check(): number {
    const alone = newMatch();
    const played = ([0, 1] as const).map((side) => [...Array.from({ length: DELAY }, () => press()), ...this.keys[side]]);
    const last = Math.min(...this.settled.map((sums) => Math.max(...sums.keys())));
    let compared = 0;
    for (let frame = 0; frame <= last; frame++) {
      const sum = summary(alone);
      for (const side of [0, 1] as const) {
        const seen = this.settled[side].get(frame);
        if (seen === undefined) continue;
        expect(seen, `${side}. telefon, ${frame}. kare`).toBe(sum);
        compared++;
      }
      stepMatch(alone, [played[0][frame], played[1][frame]]);
    }
    return compared;
  }
}

describe('internetten maç', () => {
  const ROADS: [string, Road, number][] = [
    ['aynı evde', { slow: 1 }, 0],
    ['iyi internet', { slow: 3, uneven: 2 }, 5],
    ['yavaş internet', { slow: 7, uneven: 4 }, 20],
    ['düzensiz ve kayıplı', { slow: 4, uneven: 8, lost: 0.25 }, 9],
    ['çok yavaş', { slow: 16, uneven: 3, lost: 0.05 }, 0],
  ];

  it.each(ROADS)('%s: iki telefon da hep aynı maçı görür', (_name, road, late) => {
    const phones = new Phones(road, late).run(60 * 60);
    expect(phones.check()).toBeGreaterThan(60 * 30);
    expect(phones.sessions.some(({ broken }) => broken)).toBe(false);
  });

  it('iyi internette oyun hiç yavaşlamaz', () => {
    const phones = new Phones({ slow: 4, uneven: 2 }).run(3000);
    for (const { frame } of phones.sessions) expect(frame).toBeGreaterThan(2950);
  });

  it('önce başlayan telefon öbürünü bekler; aralarındaki fark kapanır', () => {
    const phones = new Phones({ slow: 3 }, 9).run(1500);
    expect(Math.abs(phones.sessions[0].frame - phones.sessions[1].frame)).toBeLessThanOrEqual(2);
    // Yol 3 karedir.
    expect(phones.sessions[0].latency).toBeGreaterThan(30);
    expect(phones.sessions[0].latency).toBeLessThan(90);
  });

  it('kendi tuşun, karşı taraftan haber beklemeden işler', () => {
    const match = newMatch();
    match.phase = 'fight';
    const session = new Rollback(match, 0, 1);
    for (let i = 0; i <= DELAY; i++) session.advance(press('punch'));
    expect(match.fight.fighters[0].state).toBe('attack');
  });

  it('biri dokununca tanıtım ikisinde de geçilir', () => {
    const [left, right] = [newMatch(), newMatch()];
    const [a, b] = [new Rollback(left, 0, 1), new Rollback(right, 1, 1)];
    for (const match of [left, right]) introduce(match);
    for (let i = 0; i < 40; i++) {
      a.advance(press());
      b.advance(press(), i === 10);
      a.receive(b.packet());
      b.receive(a.packet());
    }
    a.advance(press());
    b.advance(press());
    expect([left.phase, right.phase]).toEqual(['intro', 'intro']);
    expect(summary(left)).toBe(summary(right));
  });

  it('bağlantı kopunca bekler, gelince kaldığı yerden sürer', () => {
    const phones = new Phones({ slow: 3, cut: [600, 900] }).run(890);
    for (const session of phones.sessions) {
      expect(session.waiting).toBe(true);
      expect(session.frame).toBeLessThan(600 + GUESS + 10);
    }
    phones.run(600);
    for (const session of phones.sessions) {
      expect(session.waiting).toBe(false);
      expect(session.frame).toBeGreaterThan(1100);
    }
    phones.check();
  });

  it('her kare bir kez ilerler; düzeltilen kareler "yeniden" diye bildirilir', () => {
    const { heard } = new Phones({ slow: 6, uneven: 3 }).run(1200);
    const first = heard.filter(({ side, again }) => side === 0 && !again).map(({ frame }) => frame);
    expect(first).toEqual(first.map((_, i) => i));
    expect(heard.some(({ again }) => again)).toBe(true);
  });

  it('her vuruş iki telefonda da görünür, çoğu tek kez', () => {
    const phones = new Phones({ slow: 5, uneven: 4, lost: 0.05 }).run(6000);
    const count = (events: readonly FightEvent[]) => events.filter(({ type }) => type === 'hit').length;
    const alone = newMatch();
    const played = ([0, 1] as const).map((side) => [...Array.from({ length: DELAY }, () => press()), ...phones.keys[side]]);
    let real = 0;
    for (let frame = 0; frame < Math.min(...played.map(({ length }) => length)); frame++) {
      stepMatch(alone, [played[0][frame], played[1][frame]]);
      real += count(alone.fight.events);
    }
    expect(real).toBeGreaterThan(20);
    for (const echo of phones.echoes) {
      const shown = count(echo.take());
      expect(shown).toBeGreaterThanOrEqual(real - 1);
      expect(shown).toBeLessThanOrEqual(real * 1.35);
    }
  });

  it('maç baştan sona oynanır ve ikisi de aynı sonucu görür', () => {
    const phones = new Phones({ slow: 5, uneven: 3, lost: 0.1 });
    for (const match of phones.matches) introduce(match);
    const longest = 3 * (MATCH.roundFrames + 1500);
    while (phones.sessions.some(({ settled }) => settled?.phase !== 'matchEnd') && phones.time < longest) phones.tick();
    expect(phones.sessions.map(({ settled }) => settled?.phase)).toEqual(['matchEnd', 'matchEnd']);
    expect(phones.matches[0].wins).toEqual(phones.matches[1].wins);
    expect(Math.max(...phones.matches[0].wins)).toBe(2);
  });

  it('iki taraf ayrı maç görürse fark eder', () => {
    const phones = new Phones({ slow: 2 }).run(200);
    phones.matches[0].fight.fighters[0].health -= 5;
    phones.run(200);
    expect(phones.sessions.some(({ broken }) => broken)).toBe(true);
  });

  it('eski kareler birikmez', () => {
    const { sessions } = new Phones({ slow: 5 }).run(4000);
    for (const session of sessions) {
      const { mine, theirs, past, checks } = session as unknown as Record<string, Map<number, unknown>>;
      for (const kept of [mine, theirs, past, checks]) expect(kept.size).toBeLessThan(80);
    }
  });
});

describe('paket', () => {
  const packet: Packet = { match: 7, from: 1234, keys: [0, 1, 256, 511], known: 1230, lead: -3, check: { frame: 1200, sum: 4_000_000_000 } };

  it('yollanan aynen okunur', () => {
    expect(unpack(pack(packet))).toEqual(packet);
    const input = press('left', 'kick', 'grab');
    expect(toInput(toKeys(input))).toEqual(input);
  });

  it('bozuk paket yok sayılır', () => {
    const good = pack(packet);
    for (const bad of [new ArrayBuffer(0), good.slice(0, 10), good.slice(0, -1), new ArrayBuffer(500)]) expect(unpack(bad)).toBeNull();
    const negative = pack({ ...packet, from: -5 });
    expect(unpack(negative)).toBeNull();
  });

  it('önceki maçın geç kalan paketi sayılmaz', () => {
    const session = new Rollback(newMatch(), 0, 2);
    session.receive({ ...packet, match: 1, from: DELAY, known: 0 });
    expect(session.known).toBe(DELAY - 1);
  });
});
