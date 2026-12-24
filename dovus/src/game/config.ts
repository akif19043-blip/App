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

export const MATCH = {
  /** Maçı kazanmak için gereken raunt sayısı. */
  winsNeeded: 2,
  /** Raunt süresi: 99 saniye. */
  roundFrames: 99 * 60,
  /** Raunt başlarken "1. Raunt" ve "Dövüş!" yazılarının süresi. */
  introFrames: 110,
  /** Raunt bittikten sonra K.O. ve kazanan yazılarının süresi. */
  roundEndFrames: 210,
};

export type Difficulty = 'easy' | 'medium' | 'hard';

export interface AiConfig {
  /** Rakip, oyuncunun yaptığını bu kadar kare geç görür. İnsanda bu yaklaşık 15 karedir. */
  reaction: number;
  /** Gördükten sonra rastgele eklenen en uzun duraksama. */
  hesitation: number;
  /** İki karar arasındaki en kısa ve en uzun süre. */
  think: [number, number];
  /** Mesafeyi en çok kaç metre yanlış tahmin eder. */
  misjudge: number;
  /** Aşağıdakiler 0 ile 1 arası olasılıktır. Menzildeyken saldırma: */
  attack: number;
  /** Tehlikedeyken blok yapma: */
  guard: number;
  /** Boşa giden saldırıyı veya sersemleyen rakibi cezalandırma: */
  punish: number;
  /** Uzaktayken yaklaşma: */
  advance: number;
}

export const AI: Record<Difficulty, AiConfig> = {
  easy: {
    reaction: 30,
    hesitation: 16,
    think: [18, 42],
    misjudge: 0.35,
    attack: 0.38,
    guard: 0.25,
    punish: 0.2,
    advance: 0.6,
  },
  medium: {
    reaction: 23,
    hesitation: 8,
    think: [20, 42],
    misjudge: 0.16,
    attack: 0.24,
    guard: 0.6,
    punish: 0.8,
    advance: 0.65,
  },
  hard: {
    reaction: 18,
    hesitation: 5,
    think: [16, 34],
    misjudge: 0.08,
    attack: 0.2,
    guard: 0.76,
    punish: 1,
    advance: 0.75,
  },
};
