import type { Lobby } from '../net/lobby';
import type { End } from '../net/online';
import type { ArenaId } from '../render/arena';
import type { CharacterId } from '../game/config';
import { add, button } from './dom';
import './friend.css';
import type { Menu } from './menu';

/** Oda kodunda bulunan harfler (`sunucu/room.ts`). */
const LETTERS = 'BCDFGHJKLMNPRSTVYZ';
const CODE_LENGTH = 4;

/** Menünün odadan gördükleri. */
export interface Friend {
  code: string | null;
  here: boolean;
  lobby: Lobby | null;
  end: End | null;
}

export interface FriendEvents {
  onHost(): void;
  onJoin(code: string): void;
  onPick(id: CharacterId): void;
  onDress(outfit: number): void;
  onPlace(arena: ArenaId): void;
  onReady(ready: boolean): void;
  /** Odadan çıkıldı. */
  onLeave(): void;
}

export const ENDINGS: Record<End, string> = {
  missing: 'Böyle bir oda yok. Kodu arkadaşınla karşılaştır.',
  full: 'Bu oda dolu.',
  offline: 'Oda sunucusuna ulaşılamadı. İnternetini kontrol et.',
  left: 'Arkadaşın odadan çıktı.',
  lost: 'Bağlantı 10 saniye boyunca geri gelmedi, maç bitti.',
  broken: 'İki telefon farklı maçlar görmeye başladı, maç durduruldu. Yeni oda kurun.',
};

/** Çizilen ekranı baştan kurmadan yenileyen işlev. */
type Refresh = () => void;

/** "Arkadaşınla oyna": oda kurma veya kodla katılma. */
export function drawOnline(menu: Menu, panel: HTMLElement): void {
  add(panel, 'h2', '', 'Arkadaşınla oyna');
  add(panel, 'p', '', 'Biriniz oda kursun, öbürü çıkan kodu yazsın. İkinizde de oyunun aynı sürümü olmalı.');
  button(panel, 'main', 'Oda kur', () => menu.friendly.onHost());
  button(panel, '', 'Koda katıl', () => menu.show('join'));
  button(panel, '', 'Geri', () => menu.show('home'));
}

/** Kod, oyunun kendi harfleriyle yazılır; telefonun klavyesi ekranı kapatmaz. */
export function drawJoin(menu: Menu, panel: HTMLElement): Refresh {
  let code = '';
  let busy = false;
  add(panel, 'h2', '', 'Arkadaşının kodu');
  const boxes = add(panel, 'div', 'menu-code');
  boxes.setAttribute('role', 'status');
  const letters = Array.from({ length: CODE_LENGTH }, () => add(boxes, 'b'));
  const pad = add(panel, 'div', 'menu-letters');
  const type = (letter: string) => {
    if (busy) return;
    code = (code + letter).slice(0, CODE_LENGTH);
    note.textContent = '';
    mark();
  };
  for (const letter of LETTERS) button(pad, '', letter, () => type(letter));
  const erase = button(pad, 'erase', '⌫', () => {
    code = code.slice(0, -1);
    mark();
  });
  erase.setAttribute('aria-label', 'Son harfi sil');
  const note = add(panel, 'p', 'menu-warning');
  note.setAttribute('role', 'status');
  const row = add(panel, 'div', 'menu-steps');
  button(row, '', 'Geri', () => menu.show('online'));
  const join = button(row, 'main', 'Katıl', () => {
    busy = true;
    mark();
    menu.friendly.onJoin(code);
  });
  const mark = () => {
    letters.forEach((box, i) => {
      box.textContent = code[i] ?? '';
      box.classList.toggle('now', i === code.length);
    });
    boxes.setAttribute('aria-label', code ? `Kod: ${[...code].join(' ')}` : 'Kod boş');
    join.disabled = busy || code.length < CODE_LENGTH;
    join.textContent = busy ? 'Bağlanıyor…' : 'Katıl';
  };
  // Klavyesi olan yazabilsin.
  panel.tabIndex = -1;
  panel.addEventListener('keydown', (event) => {
    const letter = event.key.toUpperCase();
    if (event.key === 'Backspace') erase.click();
    else if (letter.length === 1 && LETTERS.includes(letter)) type(letter);
  });
  panel.focus({ preventScroll: true });
  mark();
  return () => {
    const end = menu.friend?.end;
    if (!end) return;
    busy = false;
    note.textContent = ENDINGS[end];
    mark();
  };
}

/** Kod burada görünür, arkadaş beklenir. */
export function drawRoom(menu: Menu, panel: HTMLElement): Refresh {
  add(panel, 'h2', '', 'Oda kodun');
  const boxes = add(panel, 'div', 'menu-code');
  boxes.setAttribute('role', 'status');
  const note = add(panel, 'p');
  button(panel, '', 'Vazgeç', () => menu.friendly.onLeave());
  const mark = () => {
    const code = menu.friend?.code;
    boxes.replaceChildren();
    for (const letter of code ?? '    ') add(boxes, 'b', '', letter.trim());
    boxes.setAttribute('aria-label', code ? `Kod: ${[...code].join(' ')}` : 'Kod hazırlanıyor');
    note.textContent = code ? 'Bu kodu yalnızca tanıdığın arkadaşına söyle. O da “Arkadaşınla oyna”, sonra “Koda katıl” desin.' : 'Oda kuruluyor…';
  };
  mark();
  return mark;
}

/** Herkes kendi telefonunda dövüşçüsünü seçer. */
export function drawLobby(menu: Menu, panel: HTMLElement): Refresh {
  const { lobby } = menu.friend!;
  if (!lobby) return () => {};
  add(panel, 'h2', '', 'Dövüşçünü seç');
  const refresh = menu.fighters(panel, {
    chosen: () => lobby.mine.pick,
    taken: () => lobby.theirs?.pick ?? null,
    outfit: () => lobby.mine.outfit,
    choose: (id) => menu.friendly.onPick(id),
    dress: (outfit) => menu.friendly.onDress(outfit),
  });
  const note = add(panel, 'p', 'menu-friend');
  note.setAttribute('role', 'status');
  const row = add(panel, 'div', 'menu-steps');
  button(row, '', 'Çık', () => menu.friendly.onLeave());
  if (lobby.seat === 0) button(row, '', 'Yer', () => menu.show('place'));
  const go = button(row, 'main', '', () => menu.friendly.onReady(!lobby.ready));
  const mark = () => {
    refresh();
    note.classList.toggle('good', lobby.theirsReady);
    note.textContent = standing(menu.friend!);
    go.textContent = lobby.ready ? 'Bekliyor… (vazgeç)' : 'Hazırım';
    go.disabled = lobby.different;
  };
  mark();
  return mark;
}

/** Arkadaşın durumu, tek satır. */
export function standing({ lobby, here, end }: Friend): string {
  if (end) return ENDINGS[end];
  if (!lobby?.theirs && !lobby?.different) return 'Arkadaşın bekleniyor…';
  if (lobby.different) return 'Oyunlarınızın sürümü farklı. İkiniz de aynı APK’yı kurun.';
  if (!here) return 'Arkadaşının bağlantısı koptu, bekleniyor…';
  return lobby.theirsReady ? 'Arkadaşın hazır, seni bekliyor.' : lobby.ready ? 'Sen hazırsın, arkadaşın seçiyor.' : 'Arkadaşın dövüşçüsünü seçiyor.';
}

export function drawQuit(menu: Menu, panel: HTMLElement): void {
  add(panel, 'h2', '', 'Maç sürüyor');
  add(panel, 'p', '', 'İnternetten maç duraklatılamaz; arkadaşın dövüşmeye devam ediyor.');
  button(panel, 'main', 'Devam et', () => menu.show('fight'));
  button(panel, '', 'Maçtan çık', () => menu.friendly.onLeave());
}

/** Oda, maçın sonucu görülmeden bitti. */
export function drawParted(menu: Menu, panel: HTMLElement): void {
  add(panel, 'h2', '', 'Oda kapandı');
  add(panel, 'p', '', menu.friend?.end ? ENDINGS[menu.friend.end] : '');
  button(panel, 'main', 'Yeni oda', () => menu.show('online'));
  button(panel, '', 'Ana menü', () => menu.show('home'));
}

/** Maç bitti: aynı odada yeniden oynanabilir. */
export function drawAgain(menu: Menu, panel: HTMLElement): Refresh {
  const note = add(panel, 'p', 'menu-friend');
  note.setAttribute('role', 'status');
  const again = button(panel, 'main', '', () => {
    const { lobby } = menu.friend!;
    menu.friendly.onReady(!lobby!.ready);
  });
  const change = button(panel, '', 'Dövüşçü değiştir', () => {
    menu.friendly.onReady(false);
    menu.show('lobby');
  });
  button(panel, '', 'Ana menü', () => menu.friendly.onLeave());
  const mark = () => {
    const friend = menu.friend!;
    const { lobby, end } = friend;
    again.textContent = lobby?.ready ? 'Bekliyor… (vazgeç)' : 'Tekrar oyna';
    again.disabled = change.disabled = end !== null;
    note.classList.toggle('good', !end && !!lobby?.theirsReady);
    note.textContent = end || !friend.here || lobby?.ready || lobby?.theirsReady ? againNote(friend) : '';
  };
  mark();
  return mark;
}

const againNote = (friend: Friend) =>
  !friend.end && friend.here && friend.lobby?.ready && !friend.lobby.theirsReady ? 'Arkadaşın bekleniyor…' : standing(friend).replace('Arkadaşın hazır, seni bekliyor.', 'Arkadaşın tekrar oynamak istiyor.');
