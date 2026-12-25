import { CHARACTER_IDS, FIRST_PAIR, type CharacterId, type Difficulty, type Level, type Pair } from '../game/config';
import { ARENA_IDS, type ArenaId } from '../render/arena';
import { OUTFITS } from '../render/outfits';

/** Karşındaki: bilgisayarın zorluğu veya aynı klavyedeki ikinci kişi. */
export type Rival = Difficulty | 'human';
export const LEVELS: readonly [Difficulty, string][] = [['easy', 'Kolay'], ['normal', 'Normal'], ['medium', 'Orta'], ['hard', 'Zor']];

/** Turnuvadaki rakiplerin zorluğu da dahil. */
export const LEVEL_NAMES = { ...Object.fromEntries(LEVELS), expert: 'Usta', champion: 'Şampiyon' } as Record<Level, string>;

/** Oyuncunun ayarları ve son seçimleri. Telefonda saklanır. */
export interface Settings {
  /** Vuruş sesleri ve müzik, 0 ile 1 arası. */
  volume: number;
  music: number;
  /** Yakın plan ve vuruşta titreme. Telefonda "hareketi azalt" açıksa bu ayar açık olsa da ikisi de olmaz. */
  camera: boolean;
  fps: boolean;
  boxes: boolean;
  /** `auto` iken telefon yavaşlarsa görüntü kendiliğinden sadeleşir. */
  picture: 'auto' | 'light';
  /** Dokunmatik ekranda yürüme: yerinde duran oklar veya parmağın bastığı yerde açılan joystick. */
  move: 'arrows' | 'stick';
  pair: Pair;
  /** Her dövüşçünün seçili kıyafet rengi (`OUTFITS` içindeki sırası). */
  outfits: Record<CharacterId, number>;
  arena: ArenaId;
  level: Difficulty;
}

export const DEFAULTS: Settings = {
  volume: 0.8,
  music: 0.6,
  camera: true,
  fps: false,
  boxes: false,
  picture: 'auto',
  move: 'arrows',
  pair: FIRST_PAIR,
  outfits: { kor: 0, poyraz: 0, derya: 0, toprak: 0, simsek: 0, ayaz: 0 },
  arena: 'orman',
  level: 'easy',
};

/** Telefonun "hareketi azalt" ayarı. Oyun açıkken de değişebilir. */
export const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)') ?? { matches: false };

const KEY = 'alti-guc';

/** Kayıt bozuksa veya eski sürümdense geçersiz olanların yerine ilk ayarları koyar. */
export function readSettings(text: string | null, fallback: Settings = DEFAULTS): Settings {
  let saved: Partial<Record<keyof Settings | 'shake', unknown>> = {};
  try {
    const parsed: unknown = JSON.parse(text ?? '{}');
    if (parsed && typeof parsed === 'object') saved = parsed;
  } catch {
    // Bozuk kayıt: ilk ayarlarla başla.
  }
  const pick = <T>(value: unknown, allowed: readonly T[], otherwise: T) => (allowed.includes(value as T) ? (value as T) : otherwise);
  const flag = (value: unknown, otherwise: boolean) => (typeof value === 'boolean' ? value : otherwise);
  const level = (value: unknown, otherwise: number) => (typeof value === 'number' && value >= 0 && value <= 1 ? value : otherwise);
  const { pair } = saved;
  const worn = (saved.outfits ?? {}) as Record<CharacterId, unknown>;
  const outfit = (id: CharacterId) => pick(worn[id], [...OUTFITS[id].keys()], fallback.outfits[id]);
  const known = Array.isArray(pair) && pair.length === 2 && pair[0] !== pair[1] && pair.every((id) => CHARACTER_IDS.includes(id));
  return {
    volume: level(saved.volume, fallback.volume),
    music: level(saved.music, fallback.music),
    // Eski sürümde yalnızca titreme vardı, adı `shake` idi.
    camera: flag(saved.camera ?? saved.shake, fallback.camera),
    fps: flag(saved.fps, fallback.fps),
    boxes: flag(saved.boxes, fallback.boxes),
    picture: pick(saved.picture, ['auto', 'light'], fallback.picture),
    move: pick(saved.move, ['arrows', 'stick'], fallback.move),
    pair: known ? (pair as unknown as Pair) : fallback.pair,
    outfits: Object.fromEntries(CHARACTER_IDS.map((id) => [id, outfit(id)])) as Settings['outfits'],
    arena: pick(saved.arena, ARENA_IDS, fallback.arena),
    level: pick(saved.level, LEVELS.map(([id]) => id), fallback.level),
  };
}

// Gizli sekmede veya kısıtlı sayfada kayıt tutulamayabilir; oyun yine de çalışır.
export function loadSettings(fallback: Settings): Settings {
  try {
    return readSettings(localStorage.getItem(KEY), fallback);
  } catch {
    return { ...fallback };
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Kaydedilemedi; ayarlar bu açılış boyunca geçerli.
  }
}
