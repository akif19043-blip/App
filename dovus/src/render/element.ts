import { CHARACTERS, type AttackId, type SpecialId } from '../game/config';

/** Her dövüşçünün kendi hareketleri özelinin rengiyle parlar: Kor'un dizi de duvarı da ateştir. */
const OWNERS = new Map<AttackId, SpecialId>(
  Object.values(CHARACTERS).flatMap(({ special, powers, combo }) =>
    [special, ...Object.values(powers ?? {}), ...Object.values(combo ?? {}).map(({ attack }) => attack)].map((id) => [id, special] as const),
  ),
);

/** Yumruktan başka yeriyle yaptığı hareketlerde gücün çıktığı yer. */
const LIMBS: Partial<Record<AttackId, 'foot' | 'knee'>> = { bolt: 'foot', knee: 'knee', whirlkick: 'foot', swell: 'foot' };
export const limbOf = (attack: AttackId): 'fist' | 'foot' | 'knee' => LIMBS[attack] ?? 'fist';

/** Hareketin gücü; yumruk ve tekme gibi ortak hareketlerde yoktur. */
export const elementOf = (attack: AttackId | null): SpecialId | null => (attack && OWNERS.get(attack)) ?? null;
