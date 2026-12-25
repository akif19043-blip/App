import type { Button, InputFrame } from '../game/input';

/** Tuşların pakette durduğu sıra. */
const BUTTONS: readonly Button[] = ['left', 'right', 'up', 'down', 'punch', 'kick', 'block', 'special', 'grab'];

/** Bir karede basılı tuşlar, her biri bir bit. */
export type Keys = number;
/** Tanıtımı geçmek için ekrana dokunuldu. */
export const SKIP: Keys = 1 << BUTTONS.length;

export function toKeys(input: InputFrame): Keys {
  return BUTTONS.reduce((keys, button, i) => keys | (Number(input[button]) << i), 0);
}

export function toInput(keys: Keys): InputFrame {
  return Object.fromEntries(BUTTONS.map((button, i) => [button, (keys & (1 << i)) !== 0])) as unknown as InputFrame;
}

/** Bir telefonun öbürüne durmadan yolladığı paket. Kaybolursa sonraki, içindekileri yeniden taşır. */
export interface Packet {
  /** Kaçıncı maç? Biten maçın geç kalan paketi yeni maça karışmaz. */
  match: number;
  /** İlk tuşun karesi. */
  from: number;
  keys: readonly Keys[];
  /** Karşıdan gelen tuşların eksiksiz bilindiği son kare. Hiç gelmediyse -1. */
  known: number;
  /** Yollayanın, karşıdan son duyduğundan kaç kare önde olduğu. */
  lead: number;
  /** İki tarafın aynı maçı gördüğünü denetlemek için bir karenin özeti. */
  check: { frame: number; sum: number };
}

const HEAD = 20;
/** Bir pakette en çok bu kadar tuş olur. */
export const MAX_KEYS = 120;

export function pack({ match, from, keys, known, lead, check }: Packet): ArrayBuffer {
  const view = new DataView(new ArrayBuffer(HEAD + keys.length * 2));
  view.setUint8(0, match & 255);
  view.setUint8(1, keys.length);
  view.setInt16(2, Math.max(-9999, Math.min(9999, Math.round(lead))));
  view.setInt32(4, from);
  view.setInt32(8, known);
  view.setInt32(12, check.frame);
  view.setUint32(16, check.sum);
  keys.forEach((key, i) => view.setUint16(HEAD + i * 2, key));
  return view.buffer as ArrayBuffer;
}

/** Bozuk veya yabancı bir paket için null döner. */
export function unpack(data: ArrayBuffer): Packet | null {
  if (data.byteLength < HEAD) return null;
  const view = new DataView(data);
  const count = view.getUint8(1);
  const [from, known] = [view.getInt32(4), view.getInt32(8)];
  if (count > MAX_KEYS || data.byteLength !== HEAD + count * 2 || from < 0 || known < -1) return null;
  return {
    match: view.getUint8(0),
    from,
    keys: Array.from({ length: count }, (_, i) => view.getUint16(HEAD + i * 2) & (SKIP * 2 - 1)),
    known,
    lead: view.getInt16(2),
    check: { frame: view.getInt32(12), sum: view.getUint32(16) },
  };
}
