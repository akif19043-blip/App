/**
 * Dövüşün bütün ayarları. Oyunun hissini değiştirmek için tek bakılacak yer burası.
 *
 * Süreler kare (1/60 sn), uzunluklar metre, hızlar metre/kare cinsindendir.
 */

export type AttackId = 'punch' | 'kick';

export interface AttackConfig {
  /** Vuruş çıkmadan önceki hazırlık. */
  startup: number;
  /** Vuruşun değebildiği süre. */
  active: number;
  /** Vuruştan sonra savunmasız kalınan süre. */
  recovery: number;
  damage: number;
  /** Rakibin toplam ne kadar geri itildiği. */
  pushback: number;
  /** Vurulan rakibin hareket edemediği süre. */
  hitStun: number;
  /** Bloklayan rakibin hareket edemediği süre. */
  blockStun: number;
  /** Hitbox: karakterin ortasından ileriye ve yerden yukarıya. */
  box: { from: number; to: number; bottom: number; top: number };
}

export const ATTACKS: Record<AttackId, AttackConfig> = {
  // Hızlı ama zayıf. Yüksekten gider: eğilen rakibi ıskalar.
  punch: {
    startup: 5,
    active: 3,
    recovery: 10,
    damage: 6,
    pushback: 0.25,
    hitStun: 15,
    blockStun: 10,
    box: { from: 0.2, to: 1.0, bottom: 1.2, top: 1.5 },
  },
  // Yavaş ama güçlü ve uzun. Eğilen rakibe de değer.
  kick: {
    startup: 10,
    active: 4,
    recovery: 18,
    damage: 10,
    pushback: 0.7,
    hitStun: 24,
    blockStun: 14,
    box: { from: 0.2, to: 1.15, bottom: 0.7, top: 1.05 },
  },
};

export const BLOCK = {
  /** Blok sırasında alınan hasar oranı. */
  damage: 0.2,
  /** Blok sırasında geri itme oranı. */
  pushback: 0.5,
};

export const FIGHTER = {
  maxHealth: 100,
  walkForward: 0.045,
  walkBack: 0.035,
  jumpVelocity: 0.191,
  jumpDrift: 0.07,
  gravity: 0.0087,
  /** Geri itme hızının her karede korunan kısmı. */
  pushFriction: 0.8,
};

/** Hurtbox ölçüleri. Karakterlerin birbirini itmesi de aynı kutuyla hesaplanır. */
export const BODY = {
  halfWidth: 0.3,
  standHeight: 1.8,
  crouchHeight: 1.1,
  /** Havada bacaklar toplanır, kutu yukarı çekilir. */
  airBottom: 0.3,
  airTop: 1.7,
};

export const ARENA = {
  halfWidth: 5,
  /** Maç başında karakterlerin ortaya uzaklığı. */
  startX: 1.4,
  /** İç içe geçen iki karakter bir karede en çok bu kadar ayrılır. */
  maxSeparation: 0.12,
};
