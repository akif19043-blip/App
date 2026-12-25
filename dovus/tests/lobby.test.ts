import { describe, expect, it } from 'vitest';
import type { CharacterId, Pair } from '../src/game/config';
import type { FightEvent } from '../src/game/fight';
import { Echo } from '../src/net/echo';
import { Lobby, readSide, type Side, type Start } from '../src/net/lobby';

/** Birbirini duyan iki telefon. Sözler `deliver` denince ulaşır. */
function friends(host: Pair = ['kor', 'derya'], guest: Pair = ['ayaz', 'kor'], guestRules = 'a') {
  const starts: [Start[], Start[]] = [[], []];
  const said: [Side[], Side[]] = [[], []];
  const make = (seat: 0 | 1, likes: Pair, rules: string) =>
    new Lobby(seat, rules, likes, () => 0, seat === 0 ? 'orman' : 'gol', {
      onSay: (mine) => said[seat].push(mine),
      onStart: (start) => starts[seat].push(start),
    });
  const lobbies = [make(0, host, 'a'), make(1, guest, guestRules)] as const;
  const deliver = (): void => {
    while (said.some(({ length }) => length > 0)) {
      for (const seat of [0, 1] as const) {
        // Yolda metne dönüşür.
        const last = said[seat].splice(0).at(-1);
        if (last) lobbies[1 - seat].hear(JSON.parse(JSON.stringify(last)));
      }
    }
  };
  deliver();
  return { host: lobbies[0], guest: lobbies[1], starts, deliver };
}

const picks = ({ host, guest }: { host: Lobby; guest: Lobby }) => [host.mine.pick, guest.mine.pick];

describe('dövüşçü seçilen oda', () => {
  it('ikisi de hazır olunca iki telefonda aynı maç başlar', () => {
    const room = friends();
    room.host.place('gece');
    room.guest.dress(2);
    room.host.setReady(true);
    room.deliver();
    expect(room.starts).toEqual([[], []]);
    room.guest.setReady(true);
    room.deliver();
    const start: Start = { match: 1, pair: ['kor', 'ayaz'], outfits: [0, 2], arena: 'gece' };
    expect(room.starts).toEqual([[start], [start]]);
    expect(room.host.ready || room.guest.ready).toBe(false);
  });

  it('tekrar oynamak için ikisi de yeniden hazır olmalı', () => {
    const room = friends();
    for (let match = 1; match <= 3; match++) {
      room.guest.setReady(true);
      room.deliver();
      expect(room.starts[0].length).toBe(match - 1);
      expect(room.host.theirsReady).toBe(true);
      room.host.setReady(true);
      room.deliver();
      expect(room.starts.map((list) => list.at(-1)?.match)).toEqual([match, match]);
    }
  });

  it('ikisi aynı dövüşçüyü seçerse odayı kuranınki kalır', () => {
    const same = friends(['kor', 'derya'], ['kor', 'ayaz']);
    expect(picks(same)).toEqual(['kor', 'ayaz']);
    // Aynı anda.
    same.host.pick('toprak');
    same.guest.pick('toprak');
    same.guest.setReady(true);
    same.host.setReady(true);
    same.deliver();
    const [host, guest] = picks(same);
    expect(host).toBe('toprak');
    expect(guest).not.toBe('toprak');
    expect(same.starts).toEqual([[], []]);
    expect(same.host.pair).toEqual(same.guest.pair);
    same.guest.setReady(true);
    same.deliver();
    expect(same.starts.map(({ length }) => length)).toEqual([1, 1]);
  });

  it('karşının dövüşçüsü alınamaz; seçim değişince hazır olmaktan çıkılır', () => {
    const room = friends();
    room.guest.setReady(true);
    room.guest.pick('kor');
    expect(room.guest.mine).toMatchObject({ pick: 'ayaz', ready: 1 });
    room.guest.pick('simsek');
    expect(room.guest.ready).toBe(false);
  });

  it('kuran başlatırken katılan seçimini değiştirirse ikisi de kuranın başlattığı maça girer', () => {
    const room = friends();
    room.guest.setReady(true);
    room.deliver();
    room.host.setReady(true);
    room.guest.pick('simsek');
    room.deliver();
    expect(room.starts[0]).toEqual(room.starts[1]);
    expect(room.guest.mine.pick).toBe('ayaz');
  });

  it('farklı sürümle maç başlamaz', () => {
    const room = friends(undefined, undefined, 'b');
    expect([room.host.different, room.guest.different]).toEqual([true, true]);
    room.host.setReady(true);
    room.guest.setReady(true);
    room.deliver();
    expect(room.starts).toEqual([[], []]);
  });

  it('çıkanın yerine gelen, oynanmış maçı başlatmaz', () => {
    const room = friends();
    room.host.setReady(true);
    room.guest.setReady(true);
    room.deliver();
    const later: Start[] = [];
    const third = new Lobby(1, 'a', ['derya', 'kor'], () => 0, 'orman', { onSay: () => {}, onStart: (start) => later.push(start) });
    third.hear(room.host.mine);
    expect(later).toEqual([]);
    third.setReady(true);
    expect(third.mine.ready).toBe(2);
  });

  it('bozuk sözler yok sayılır', () => {
    const good = friends().host.mine;
    expect(readSide(good)).toEqual(good);
    const bad: unknown[] = [
      null, 5, 'x', [], {}, { ...good, pick: 'yok' as CharacterId }, { ...good, outfit: -1 }, { ...good, arena: '../x' }, { ...good, done: 3 },
      { ...good, start: { match: 1, pair: ['kor', 'kor'], outfits: [0, 0], arena: 'gol' } }, { ...good, start: { match: 1 } },
    ];
    for (const value of bad) expect(readSide(value)).toBeNull();
  });
});

describe('düzeltilen karelerin sesi ve kıvılcımı', () => {
  const jump = (fighter: 0 | 1): FightEvent => ({ type: 'jump', fighter });

  it('yeniden işletilen karenin olayı ikinci kez gösterilmez', () => {
    const echo = new Echo();
    echo.step(10, [jump(0)]);
    expect(echo.take()).toHaveLength(1);
    for (const frame of [9, 10, 11]) echo.step(frame, frame === 10 ? [jump(0)] : []);
    expect(echo.take()).toEqual([]);
  });

  it('birkaç kare kayan olay bir kez, tahminde olmayan hemen gösterilir', () => {
    const echo = new Echo();
    echo.step(10, [jump(0)]);
    echo.take();
    for (const frame of [8, 9, 10, 11, 12]) echo.step(frame, frame === 12 ? [jump(0)] : frame === 9 ? [jump(1)] : []);
    expect(echo.take()).toEqual([jump(1)]);
  });

  it('art arda gelen aynı olayların hepsi gösterilir', () => {
    const echo = new Echo();
    for (const frame of [10, 14, 18]) echo.step(frame, [jump(0)]);
    expect(echo.take()).toHaveLength(3);
  });
});
