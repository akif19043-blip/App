/**
 * Dövüşün bütün ayarları. Oyunun hissini değiştirmek için tek bakılacak yer burası.
 *
 * Süreler kare (1/60 sn), uzunluklar metre, hızlar metre/kare cinsindendir.
 */

export type SpecialId = 'ember' | 'gale' | 'tide' | 'quake' | 'bolt' | 'frost';
/** Bir yöne basarken Özel'e basınca çıkan güçler. */
export type PowerId = 'knee' | 'firewall' | 'pillar' | 'pull' | 'drift' | 'twister' | 'whip' | 'backwash' | 'whirlpool' | 'charge' | 'stoneskin' | 'rampart' | 'blink' | 'snare' | 'skybolt' | 'spikes' | 'glass' | 'snow';
/** Kendi kombolarının vuruşları. */
export type ComboId = 'uppercut' | 'whirlkick' | 'swell' | 'anvil' | 'flurry' | 'spark' | 'icepalm';
export type AttackId = 'punch' | 'kick' | 'lowKick' | 'airKick' | 'hook' | 'finisher' | 'grab' | SpecialId | PowerId | ComboId;
export const CHARACTER_IDS = ['kor', 'poyraz', 'derya', 'toprak', 'simsek', 'ayaz'] as const;
export type CharacterId = (typeof CHARACTER_IDS)[number];
/** Soldaki ve sağdaki dövüşçü. */
export type Pair = readonly [CharacterId, CharacterId];

/** Kombonun sıradaki tuşu ve vuruşu. */
export interface FollowUp {
  button: 'punch' | 'kick';
  attack: AttackId;
}

export interface AttackConfig {
  /** Vuruş çıkmadan önceki hazırlık. */
  startup: number;
  /** Vuruşun değebildiği süre. */
  active: number;
  /** Vuruştan sonra savunmasız kalınan süre. */
  recovery: number;
  damage: number;
  /** Rakibin toplam ne kadar geri itildiği. Eksiyse vurana doğru çekilir. */
  pushback: number;
  /** Vurulan rakibin hareket edemediği süre. */
  hitStun: number;
  /** Bloklayan rakibin hareket edemediği süre. */
  blockStun: number;
  /** Hitbox: karakterin ortasından ileriye ve yerden yukarıya. */
  box: { from: number; to: number; bottom: number; top: number };
  /** İleri atılma mesafesi. Hazırlığın yarısında başlar; değince veya vuruş bitince durur. Eksiyse geri süzülür. */
  lunge: number;
  /** Değince oyunun donduğu süre. */
  freeze: number;
  /** Değince ekranın titreme gücü, 0 ile 1 arası. */
  shake: number;
  /** Kombo: bu saldırı değdiyse ve tuşa basıldıysa kalan süre beklenmeden bu saldırı başlar. */
  next?: FollowUp;
  /** Eliyle vurmak yerine ileri giden veya yerinde duran bir şey çıkarır. Yüksekliği `box` belirler. */
  projectile?: {
    /** 0 ise çıktığı yerde durur. */
    speed: number;
    frames: number;
    halfWidth: number;
    /** Yerde belirdikten bu kadar kare sonra yakar; o zamana kadar kaçılabilir. */
    delay?: number;
    /** Önünde değil, en çok bu kadar uzaktaki rakibin durduğu yerde çıkar. */
    seek?: number;
    /** Rakibin attığı şeyler buna çarpınca söner. */
    stops?: boolean;
    /** Rakip içinden geçemez; vurursa kırar. Yalnızca çıkarken, bu kadar kare can yakar. */
    solid?: number;
  };
  /** Eğilerek yapılır; vuranın kutusu da alçak kalır. */
  low?: boolean;
  /** Zıplarken yapılır. `recovery` yere değince başlar. */
  air?: boolean;
  /** Bloklanmazsa rakibi yere düşürür; `hitStun` yerine düşme ve kalkma süresi geçer. */
  fells?: boolean;
  /** Bloklanmazsa rakibi bu hızla havaya kaldırır; inince sırtüstü düşer, havadayken bir kez daha vurulabilir. */
  lifts?: number;
  /** Bu kareler arasında vurulamaz ve tutulamaz. */
  evades?: readonly [from: number, to: number];
  /** `at` karesinde, en çok `reach` metre uzaktaki rakibin arkasında belirir. Rakip duvara dayanmışsa önünde kalır. */
  behind?: { at: number; reach: number };
  /** Vuruş süresince, önüne gelen atışı atana geri yollar. */
  reflects?: boolean;
  /** Bloklanmazsa rakip bu kadar kare yürüyemez, atılamaz ve zıplayamaz. */
  roots?: number;
  /** Bloklanmazsa rakip bu kadar kare yavaş yürür ve atılır. */
  slows?: number;
  /** Vurmaz; vuruş süresince önünden vuranın vuruşunu ona geri çevirir. Atılanı kırar; tutmayı durdurmaz. */
  counters?: boolean;
  /** Vurmaz; yapanı bu kadar kare taş kaplar. Taş, yediği ilk vuruşu yutup dökülür. Tutmayı durdurmaz. */
  armours?: number;
  /** Vurmaz, tutar: blok durdurmaz. Hasarı fırlatılan rakip yere çarpınca verir (`THROW`). */
  grabs?: boolean;
}

export const ATTACKS: Record<AttackId, AttackConfig> = {
  // Hızlı ama zayıf. Yüksekten gider: eğilen rakibi ıskalar.
  punch: {
    startup: 5,
    active: 3,
    recovery: 8,
    damage: 6,
    pushback: 0.25,
    hitStun: 13,
    blockStun: 10,
    box: { from: 0.2, to: 1.0, bottom: 1.2, top: 1.5 },
    lunge: 0,
    freeze: 4,
    shake: 0.25,
    next: { button: 'punch', attack: 'hook' },
  },
  // Yavaş ama güçlü ve uzun. Eğilen rakibe de değer.
  kick: {
    startup: 10,
    active: 4,
    recovery: 13,
    damage: 10,
    pushback: 0.7,
    hitStun: 19,
    blockStun: 9,
    box: { from: 0.2, to: 1.15, bottom: 0.7, top: 1.05 },
    lunge: 0,
    freeze: 7,
    shake: 0.45,
  },
  // Eğilirken tekme: bacağa süpürür. Çabuk çıkar, az can götürür; zıplayan kaçar.
  lowKick: {
    startup: 7,
    active: 3,
    recovery: 11,
    damage: 6,
    pushback: 0.45,
    hitStun: 14,
    blockStun: 7,
    box: { from: 0.2, to: 1.05, bottom: 0, top: 0.35 },
    lunge: 0,
    freeze: 5,
    shake: 0.25,
    low: true,
  },
  // Zıplarken tekme: yukarıdan gelir, alçak tekmenin üstünden geçer. Boşa giderse inişte açık kalır.
  airKick: {
    startup: 6,
    active: 12,
    recovery: 8,
    damage: 9,
    pushback: 0.6,
    hitStun: 20,
    blockStun: 11,
    box: { from: 0.1, to: 0.95, bottom: 0.25, top: 0.8 },
    lunge: 0,
    freeze: 6,
    shake: 0.4,
    air: true,
  },
  // Kombonun ikinci vuruşu: diğer elle kroşe. Yalnızca yumruk değince çıkar.
  hook: {
    startup: 6,
    active: 3,
    recovery: 15,
    damage: 6,
    pushback: 0.25,
    hitStun: 18,
    blockStun: 13,
    box: { from: 0.2, to: 1.1, bottom: 1.15, top: 1.55 },
    lunge: 0.35,
    freeze: 5,
    shake: 0.35,
    next: { button: 'kick', attack: 'finisher' },
  },
  // Kombonun son vuruşu: yüksek döner tekme, yere düşürür. Bloklanırsa vuran uzun süre açık kalır.
  finisher: {
    startup: 10,
    active: 4,
    recovery: 18,
    damage: 11,
    pushback: 1.3,
    hitStun: 30,
    blockStun: 9,
    box: { from: 0.2, to: 1.25, bottom: 0.9, top: 1.65 },
    lunge: 0.45,
    freeze: 10,
    shake: 0.8,
    fells: true,
  },
  // Kor'un kendi kombosu: üçüncü yumruk aşağıdan gelen ateşli aparkattır. Yere düşürür ama uzağa itmez; Kor dibinde kalır.
  uppercut: {
    startup: 9,
    active: 4,
    recovery: 21,
    damage: 10,
    pushback: 0.5,
    hitStun: 30,
    blockStun: 9,
    box: { from: 0.15, to: 1.05, bottom: 0.9, top: 1.9 },
    lunge: 0.5,
    freeze: 10,
    shake: 0.7,
    fells: true,
  },
  // Tutma: bloklayanı da yakalar. Yumruktan biraz uzun, tekmeden kısadır; zıplayana değmez, boşa giderse uzun süre açık bırakır.
  grab: {
    startup: 8,
    active: 3,
    recovery: 18,
    damage: 12,
    pushback: 0,
    hitStun: 0,
    blockStun: 0,
    box: { from: 0.2, to: 0.9, bottom: 0.9, top: 1.5 },
    lunge: 0.2,
    freeze: 9,
    shake: 0.8,
    grabs: true,
  },
  // Kor'un özel hareketi: yanan yumrukla uzaktan atılır.
  ember: {
    startup: 18,
    active: 8,
    recovery: 18,
    damage: 11,
    pushback: 1.4,
    hitStun: 26,
    blockStun: 11,
    box: { from: 0.2, to: 1.0, bottom: 0.8, top: 1.45 },
    lunge: 2.1,
    freeze: 12,
    shake: 1,
  },
  // Alevli Diz (ileri + Özel): kısa ve çabuk atılış. Az iter; Kor rakibin dibinde kalır.
  knee: {
    startup: 9,
    active: 5,
    recovery: 14,
    damage: 12,
    pushback: 0.4,
    hitStun: 22,
    blockStun: 14,
    box: { from: 0.15, to: 0.75, bottom: 0.6, top: 1.35 },
    lunge: 1,
    freeze: 8,
    shake: 0.6,
  },
  // Ateş Duvarı (geri + Özel): önünde bir süre yanar. İçinden geçeni yakar, atılanı söndürür; üstünden zıplanır.
  firewall: {
    startup: 14,
    active: 6,
    recovery: 16,
    damage: 8,
    pushback: 0.9,
    hitStun: 22,
    blockStun: 12,
    box: { from: 0.2, to: 1.15, bottom: 0, top: 1.25 },
    lunge: 0,
    freeze: 6,
    shake: 0.4,
    projectile: { speed: 0, frames: 84, halfWidth: 0.16, stops: true },
  },
  // Alev Sütunu (aşağı + Özel): yeri yumruklar, rakibin durduğu yer önce ısınır, sonra alev fışkırır. Yerinden ayrılan kurtulur.
  pillar: {
    startup: 16,
    active: 6,
    recovery: 18,
    damage: 11,
    pushback: 0.5,
    hitStun: 30,
    blockStun: 14,
    box: { from: 0.2, to: 0.8, bottom: 0, top: 2 },
    lunge: 0,
    freeze: 9,
    shake: 0.8,
    fells: true,
    projectile: { speed: 0, frames: 36, halfWidth: 0.26, delay: 24, seek: 3.6 },
  },
  // Poyraz'ın özel hareketi: iki avcuyla rüzgâr dalgası fırlatır. Üstünden zıplanabilir.
  gale: {
    startup: 18,
    active: 8,
    recovery: 17,
    damage: 9,
    pushback: 1.6,
    hitStun: 30,
    blockStun: 16,
    box: { from: 0.2, to: 0.9, bottom: 0.35, top: 1.4 },
    lunge: 0,
    freeze: 9,
    shake: 0.8,
    projectile: { speed: 0.1, frames: 60, halfWidth: 0.28 },
  },
  // Çeken Rüzgâr (ileri + Özel): uzaktaki rakibi dibine getirir. Az can götürür; üstünden zıplanır.
  pull: {
    startup: 15,
    active: 6,
    recovery: 16,
    damage: 5,
    pushback: -1.7,
    hitStun: 28,
    blockStun: 13,
    box: { from: 0.4, to: 2.9, bottom: 0.5, top: 1.4 },
    lunge: 0,
    freeze: 5,
    shake: 0.4,
  },
  // Süzülüş (geri + Özel): havalanıp geriye kayar, kayarken vuruşlar değmez. Durduğu yerde bıraktığı esinti üstüne geleni iter.
  drift: {
    startup: 4,
    active: 16,
    recovery: 9,
    damage: 6,
    pushback: 1,
    hitStun: 20,
    blockStun: 12,
    box: { from: 0.2, to: 0.45, bottom: 0, top: 1.3 },
    lunge: -2.4,
    freeze: 5,
    shake: 0.35,
    evades: [2, 20],
    projectile: { speed: 0, frames: 18, halfWidth: 0.45 },
  },
  // Hortum (aşağı + Özel): rakibin durduğu yerde önce toz döner, sonra hortum onu havaya kaldırır. İnerken vurulabilir.
  twister: {
    startup: 16,
    active: 6,
    recovery: 16,
    damage: 8,
    pushback: 0,
    hitStun: 30,
    blockStun: 14,
    box: { from: 0.2, to: 0.8, bottom: 0, top: 2 },
    lunge: 0,
    freeze: 7,
    shake: 0.5,
    lifts: 0.165,
    projectile: { speed: 0, frames: 36, halfWidth: 0.28, delay: 24, seek: 3.4 },
  },
  // Poyraz'ın kendi kombosu: tekmesi değince dönüp ikinci tekmeyle rakibi uzağa savurur.
  whirlkick: {
    startup: 9,
    active: 4,
    recovery: 17,
    damage: 5,
    pushback: 1.6,
    hitStun: 24,
    blockStun: 9,
    box: { from: 0.2, to: 1.2, bottom: 0.8, top: 1.5 },
    lunge: 0.75,
    freeze: 8,
    shake: 0.6,
  },
  // Derya'nın özel hareketi: yerden ilerleyen geniş su dalgası. Yavaş gider, kolay zıplanır.
  tide: {
    startup: 17,
    active: 8,
    recovery: 16,
    damage: 9,
    pushback: 1.8,
    hitStun: 30,
    blockStun: 17,
    box: { from: 0.2, to: 0.9, bottom: 0, top: 0.95 },
    lunge: 0,
    freeze: 8,
    shake: 0.7,
    projectile: { speed: 0.08, frames: 72, halfWidth: 0.42 },
  },
  // Su Kamçısı (ileri + Özel): uzun ve hızlıdır, az iter. Yalnızca üstünden zıplanır.
  whip: {
    startup: 14,
    active: 5,
    recovery: 18,
    damage: 11,
    pushback: 0.6,
    hitStun: 22,
    blockStun: 12,
    box: { from: 0.3, to: 2.3, bottom: 0.8, top: 1.4 },
    lunge: 0,
    freeze: 7,
    shake: 0.5,
  },
  // Su Aynası (geri + Özel): önünde dönen su, atılanı atana geri yollar; dibine geleni de iter.
  backwash: {
    startup: 4,
    active: 26,
    recovery: 12,
    damage: 9,
    pushback: 1.3,
    hitStun: 20,
    blockStun: 10,
    box: { from: 0.2, to: 0.85, bottom: 0.3, top: 1.7 },
    lunge: 0,
    freeze: 5,
    shake: 0.35,
    reflects: true,
  },
  // Girdap (aşağı + Özel): rakibin ayağının dibinde döner, yakalarsa bir süre yerinden ayrılamaz. Üstünden zıplanır.
  whirlpool: {
    startup: 15,
    active: 6,
    recovery: 15,
    damage: 9,
    pushback: 0,
    hitStun: 16,
    blockStun: 12,
    box: { from: 0.2, to: 0.8, bottom: 0, top: 0.5 },
    lunge: 0,
    freeze: 6,
    shake: 0.4,
    roots: 90,
    projectile: { speed: 0, frames: 48, halfWidth: 0.34, delay: 24, seek: 3.4 },
  },
  // Derya'nın kendi kombosu: yumruğu değince alttan kabaran tekmeyle rakibi hafifçe havaya kaldırır.
  swell: {
    startup: 9,
    active: 4,
    recovery: 18,
    damage: 12,
    pushback: 0.5,
    hitStun: 24,
    blockStun: 9,
    box: { from: 0.2, to: 1.15, bottom: 0.7, top: 1.6 },
    lunge: 0.5,
    freeze: 8,
    shake: 0.6,
    lifts: 0.12,
  },
  // Toprak'ın özel hareketi: yere vurur, kayalar kısa bir yol boyunca fırlar. Ağır ama en serti.
  quake: {
    startup: 22,
    active: 8,
    recovery: 21,
    damage: 12,
    pushback: 1.3,
    hitStun: 32,
    blockStun: 18,
    box: { from: 0.2, to: 0.8, bottom: 0, top: 0.6 },
    lunge: 0,
    freeze: 13,
    shake: 1,
    projectile: { speed: 0.17, frames: 17, halfWidth: 0.34 },
  },
  // Boğa Koşusu (ileri + Özel): koşar, yetiştiğini tutup fırlatır. Blok durdurmaz; vurulursa veya üstünden zıplanırsa boşa gider.
  charge: {
    startup: 18,
    active: 20,
    recovery: 26,
    damage: 12,
    pushback: 0,
    hitStun: 0,
    blockStun: 0,
    box: { from: 0.2, to: 0.85, bottom: 0.7, top: 1.4 },
    lunge: 2.4,
    freeze: 9,
    shake: 0.9,
    grabs: true,
  },
  // Taş Zırh (geri + Özel): yediği ilk vuruş canını azaltmaz ve onu durdurmaz.
  stoneskin: {
    startup: 10,
    active: 5,
    recovery: 17,
    damage: 0,
    pushback: 0,
    hitStun: 0,
    blockStun: 0,
    box: { from: 0, to: 0, bottom: 0, top: 0 },
    lunge: 0,
    freeze: 0,
    shake: 0,
    armours: 180,
  },
  // Taş Duvar (aşağı + Özel): önünden taş duvar çıkar; atılanı ve yürüyeni durdurur, vurulunca kırılır.
  rampart: {
    startup: 18,
    active: 6,
    recovery: 18,
    damage: 8,
    pushback: 0.9,
    hitStun: 24,
    blockStun: 14,
    box: { from: 0.2, to: 1.05, bottom: 0, top: 1.35 },
    lunge: 0,
    freeze: 8,
    shake: 0.6,
    projectile: { speed: 0, frames: 150, halfWidth: 0.22, stops: true, solid: 8 },
  },
  // Toprak'ın kendi kombosu: tekmesi değince kenetlediği yumruklarını tepeden indirip rakibi yere serer.
  anvil: {
    startup: 11,
    active: 4,
    recovery: 20,
    damage: 6,
    pushback: 0.4,
    hitStun: 30,
    blockStun: 9,
    box: { from: 0.15, to: 1.1, bottom: 0.6, top: 1.8 },
    lunge: 0.7,
    freeze: 11,
    shake: 0.9,
    fells: true,
  },
  // Şimşek'in özel hareketi: bir anda ileri atılıp çarpar. En hızlısı, hasarı az.
  bolt: {
    startup: 13,
    active: 7,
    recovery: 17,
    damage: 9,
    pushback: 1.2,
    hitStun: 22,
    blockStun: 9,
    box: { from: 0.2, to: 1.0, bottom: 0.8, top: 1.45 },
    lunge: 1.9,
    freeze: 9,
    shake: 0.8,
  },
  // Göz Kırpma (ileri + Özel): kaybolur, rakibin arkasında belirip çakar. Bloklanırsa açık kalır.
  blink: {
    startup: 12,
    active: 4,
    recovery: 18,
    damage: 7,
    pushback: 0.7,
    hitStun: 20,
    blockStun: 9,
    box: { from: 0.2, to: 1.05, bottom: 0.8, top: 1.55 },
    lunge: 0,
    freeze: 6,
    shake: 0.45,
    evades: [4, 9],
    behind: { at: 7, reach: 3.8 },
  },
  // Elektrik Tuzağı (geri + Özel): önüne kurar. Bir süre sonra çalışır, basanı uzun süre çarpar. Üstünden zıplanır.
  snare: {
    startup: 12,
    active: 5,
    recovery: 13,
    damage: 7,
    pushback: 0,
    hitStun: 46,
    blockStun: 16,
    box: { from: 0.2, to: 0.6, bottom: 0, top: 0.28 },
    lunge: 0,
    freeze: 8,
    shake: 0.5,
    projectile: { speed: 0, frames: 300, halfWidth: 0.24, delay: 26 },
  },
  // Gök Yıldırımı (aşağı + Özel): rakip nerede olursa olsun durduğu yere düşer. Yer önce kıvılcımlanır; yürüyen kurtulur.
  skybolt: {
    startup: 16,
    active: 6,
    recovery: 16,
    damage: 8,
    pushback: 0.5,
    hitStun: 26,
    blockStun: 14,
    box: { from: 0.2, to: 0.8, bottom: 0, top: 2.4 },
    lunge: 0,
    freeze: 9,
    shake: 0.8,
    projectile: { speed: 0, frames: 32, halfWidth: 0.2, delay: 26, seek: 10 },
  },
  // Şimşek'in kendi kombosu: kroşesi değince iki yumruk daha; sonuncusu iki avcuyla çarpar.
  flurry: {
    startup: 5,
    active: 3,
    recovery: 16,
    damage: 4,
    pushback: 0.2,
    hitStun: 17,
    blockStun: 10,
    box: { from: 0.2, to: 1.1, bottom: 1.15, top: 1.55 },
    lunge: 0.35,
    freeze: 4,
    shake: 0.3,
  },
  spark: {
    startup: 8,
    active: 4,
    recovery: 18,
    damage: 9,
    pushback: 1.7,
    hitStun: 28,
    blockStun: 9,
    box: { from: 0.2, to: 1.15, bottom: 0.9, top: 1.5 },
    lunge: 0.45,
    freeze: 10,
    shake: 0.8,
  },
  // Ayaz'ın özel hareketi: yüksekten giden buz parçası. Altından eğilinir; değerse uzun dondurur.
  frost: {
    startup: 18,
    active: 8,
    recovery: 17,
    damage: 9,
    pushback: 0.6,
    hitStun: 36,
    blockStun: 16,
    box: { from: 0.2, to: 0.9, bottom: 1.15, top: 1.5 },
    lunge: 0,
    freeze: 9,
    shake: 0.6,
    projectile: { speed: 0.105, frames: 56, halfWidth: 0.24 },
  },
  // Buz Dikenleri (ileri + Özel): yerden sıra sıra çıkar. Uzundur ama alçaktır; üstünden zıplanır.
  spikes: {
    startup: 15,
    active: 7,
    recovery: 18,
    damage: 9,
    pushback: 0.5,
    hitStun: 25,
    blockStun: 13,
    box: { from: 0.3, to: 2.3, bottom: 0, top: 0.75 },
    lunge: 0,
    freeze: 8,
    shake: 0.5,
  },
  // Buz Aynası (geri + Özel): o sırada vuranın vuruşu kendisine döner. Vuran olmazsa Ayaz açık kalır.
  glass: {
    startup: 6,
    active: 18,
    recovery: 18,
    damage: 10,
    pushback: 0.8,
    hitStun: 30,
    blockStun: 12,
    box: { from: 0.2, to: 0.7, bottom: 0.2, top: 1.8 },
    lunge: 0,
    freeze: 10,
    shake: 0.7,
    counters: true,
  },
  // Ağır Kar (aşağı + Özel): rakibin üstüne yağar. İçinde kalan bir süre yavaşlar; zıplamak kurtarmaz, çıkmak gerekir.
  snow: {
    startup: 16,
    active: 6,
    recovery: 16,
    damage: 6,
    pushback: 0,
    hitStun: 15,
    blockStun: 12,
    box: { from: 0.2, to: 0.8, bottom: 0, top: 2.2 },
    lunge: 0,
    freeze: 5,
    shake: 0.25,
    slows: 180,
    projectile: { speed: 0, frames: 96, halfWidth: 0.5, delay: 24, seek: 3.6 },
  },
  // Ayaz'ın kendi kombosu: tekmesi değince buz tutan avcuyla kısa süre dondurur.
  icepalm: {
    startup: 9,
    active: 4,
    recovery: 19,
    damage: 8,
    pushback: 0.4,
    hitStun: 26,
    blockStun: 9,
    box: { from: 0.2, to: 1.1, bottom: 0.9, top: 1.5 },
    lunge: 0.7,
    freeze: 12,
    shake: 0.6,
  },
};

export interface CharacterConfig {
  /** Yönsüz Özel. */
  special: SpecialId;
  /** Baktığı yöne, geriye veya aşağı basarken Özel. Hepsi aynı dolmayı harcar. */
  powers: Record<PowerDirection, PowerId>;
  /** Yalnızca onun yapabildiği kombo: hangi vuruştan sonra hangi tuş? */
  combo: Partial<Record<AttackId, FollowUp>>;
}
export type PowerDirection = 'forward' | 'back' | 'down';

export const CHARACTERS: Record<CharacterId, CharacterConfig> = {
  kor: {
    special: 'ember',
    powers: { forward: 'knee', back: 'firewall', down: 'pillar' },
    combo: { hook: { button: 'punch', attack: 'uppercut' } },
  },
  poyraz: {
    special: 'gale',
    powers: { forward: 'pull', back: 'drift', down: 'twister' },
    combo: { kick: { button: 'kick', attack: 'whirlkick' } },
  },
  derya: {
    special: 'tide',
    powers: { forward: 'whip', back: 'backwash', down: 'whirlpool' },
    combo: { punch: { button: 'kick', attack: 'swell' } },
  },
  toprak: {
    special: 'quake',
    powers: { forward: 'charge', back: 'stoneskin', down: 'rampart' },
    combo: { kick: { button: 'punch', attack: 'anvil' } },
  },
  simsek: {
    special: 'bolt',
    powers: { forward: 'blink', back: 'snare', down: 'skybolt' },
    combo: { hook: { button: 'punch', attack: 'flurry' }, flurry: { button: 'punch', attack: 'spark' } },
  },
  ayaz: {
    special: 'frost',
    powers: { forward: 'spikes', back: 'glass', down: 'snow' },
    combo: { kick: { button: 'punch', attack: 'icepalm' } },
  },
};

/** Bu dövüşçünün, bu vuruşu değince yapabileceği devam vuruşları. */
export const followUps = (character: CharacterId, attack: AttackId): FollowUp[] =>
  [ATTACKS[attack].next, CHARACTERS[character].combo[attack]].filter((next) => next !== undefined);

/** Tutulan rakibin fırlatılması. Bütün dövüşçülerde süreler ve hasar aynıdır; görünüşleri `THROWS` içindedir. */
export const THROW = {
  /** Tutulan, bu kadar kare içinde Tut'a basarsa kurtulur. */
  escape: 15,
  /** Tuttuğu rakibi bu sürede kendine çeker; aradaki uzaklık bu olur (metre). */
  pull: 8,
  hold: 0.62,
  /** Rakip yere bu karede çarpar, atan bu karede serbest kalır. */
  land: 40,
  end: 60,
  /** Tutuştan kurtulan iki taraf da bu kadar geri itilir (metre) ve bu kadar kare toparlanır. */
  apart: { push: 0.55, stun: 14 },
};

export type ThrowKind = 'shoulder' | 'pinwheel' | 'breaker' | 'boulder' | 'flash' | 'glide';

export interface ThrowConfig {
  kind: ThrowKind;
  /** Rakibin ayağı bu karede yerden kesilir. */
  lift: number;
  /** Atanın öbür yana döndüğü kare, rakip yere çarpmadan önce. Önüne attığında yazılmaz. */
  turn?: number;
  /** Rakibin düştüğü yer, atanın önünden (metre). Eksi değer arkasıdır. */
  to: number;
}

/** Kareler `blender/motion.py` içindeki THROWS ile aynıdır. Rakip hepsinde aynı uzaklığa düşer. */
export const THROWS: Record<CharacterId, ThrowConfig> = {
  // Omuzdan Aşırma: arkasını dönüp rakibi omzunun üstünden yere atar.
  kor: { kind: 'shoulder', lift: 16, turn: 16, to: -1.5 },
  // Rüzgâr Gülü: bileğinden tutup yanından geçirir, rakip havada pervane gibi döner.
  poyraz: { kind: 'pinwheel', lift: 16, turn: 18, to: -1.5 },
  // Aşan Dalga: geriye yatar, ayağıyla rakibi üstünden arkasına aşırır.
  derya: { kind: 'breaker', lift: 16, turn: 28, to: -1.5 },
  // Kaya: başının üstüne kaldırır, önüne çarpar.
  toprak: { kind: 'boulder', lift: 16, to: 1.5 },
  // Çakan Çelme: yere çöküp döner, rakibin ayaklarını yerden keser.
  simsek: { kind: 'flash', lift: 16, to: 1.5 },
  // Tek El: bir eli arkasında, tek eli ve bacağıyla devirir.
  ayaz: { kind: 'glide', lift: 16, to: 1.5 },
};

/** Atılma: aynı yöne iki kez hızlı basınca. */
export const DASH = {
  /** İki basış arasında geçebilecek en uzun süre. */
  window: 18,
  /** İkinci basış, dövüşçü bir şey yaparken geldiyse bu kadar kare hatırlanır. */
  memory: 6,
  forward: { frames: 16, distance: 1.25 },
  back: { frames: 18, distance: 1.1 },
  /** Bu kareden sonra atılma vuruşla veya blokla kesilebilir. */
  commit: 8,
};

/** Oyun ilk açıldığında karşılaşan iki dövüşçü. */
export const FIRST_PAIR: Pair = ['kor', 'poyraz'];

export const SPECIAL = {
  /** Özel hareketin yeniden dolma süresi. Raunt başında da boştur. */
  cooldown: 180,
};

export const IMPACT = {
  /** Bloklanan vuruşta donma ve titremenin oranı. */
  blocked: 0.5,
  /** Raundu bitiren vuruşta oyunun donduğu süre. */
  koFreeze: 24,
};

export const BLOCK = {
  /** Blok sırasında alınan hasar oranı. */
  damage: 0.2,
  /** Blok sırasında geri itme oranı. */
  pushback: 0.5,
};

export const FIGHTER = {
  maxHealth: 100,
  /** Can bu payın altına inince dövüşçü yorgun görünür. Gücü değişmez. */
  tiredShare: 0.25,
  walkForward: 0.045,
  walkBack: 0.035,
  jumpVelocity: 0.191,
  jumpDrift: 0.07,
  /** Karda yavaşlayanın yürümesi, atılması ve zıplayınca gittiği yol bu kadar azalır. */
  slowed: 0.5,
  gravity: 0.0087,
  /** Geri itme hızının her karede korunan kısmı. */
  pushFriction: 0.8,
  /** Düşen karakterin sırtının yere değdiği kare. Yere düşme animasyonuyla aynıdır. */
  fallFrames: 17,
  /** Canı kalan, düşmeye başladıktan bu kadar kare sonra kalkmaya başlar. */
  downFrames: 38,
  /** Kalkma süresi. Yerdeyken ve kalkarken vurulamaz. */
  riseFrames: 28,
};

/** Hurtbox ölçüleri. Karakterlerin birbirini itmesi de aynı kutuyla hesaplanır. */
export const BODY = {
  halfWidth: 0.3,
  standHeight: 1.8,
  crouchHeight: 1.1,
  /** Yerde yatanın üstünden zıplanır, içinden yürünmez. */
  lyingHeight: 0.5,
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
  /** Maç başında bir dövüşçünün tanıtım süresi. */
  entranceFrames: 90,
  /** Raunt başlarken "1. Raunt" ve "Dövüş!" yazılarının süresi. */
  introFrames: 110,
  /** Raunt bittikten sonra K.O. ve kazanan yazılarının süresi. */
  roundEndFrames: 210,
  /** Bitirişten sonra yalnızca kazananın adı yazar. */
  finaleEndFrames: 110,
};

/** Raundu kazandıran son vuruştan sonra kaybeden hemen düşmez; kazanan bu sürede Özel'e basarsa bitirişini yapar. */
export const CHANCE = {
  /** Donma geçtikten sonra 3 saniye. */
  frames: 180,
  /** Bitiriş, yazı ekranda en az bu kadar durduktan sonra başlar; hızlı hızlı basan da yazıyı görür. */
  notice: 40,
  /** Bitirişin iyi görünmesi için iki dövüşçünün arasında olması gereken en az ve en çok uzaklık. */
  near: 1.8,
  far: 2.6,
};

/** Her bitirişte olan anlar: bitiriş başladıktan kaç kare sonra ne olduğu. */
interface FinaleTimes {
  /** Rakip düşmeye başlar. Düşmeyeceği bitirişte yazılmaz. */
  drop?: number;
  /** Kazanan sevinir. */
  cheer: number;
  /** Bitiriş biter. */
  end: number;
  /** Kararan arka planın iki adımda yeniden aydınlandığı kareler. */
  dawn: readonly [number, number];
}

/** Bitiriş türleri ve kendilerine özgü anları. Uzaklıklar metredir. */
interface FinaleKinds {
  /** Kor, Sıcak Hava: ateş halkasının sıcağı rakibi balon gibi kaldırır. */
  hotAir: {
    drop: number;
    /** Yere vurur. */
    slam: number;
    /** Rakibin çevresindeki ateş halkası tamamlanır. */
    ring: number;
    /** Rakip yerden kesilmeye başlar ve en yükseğe varır. */
    lift: number;
    top: number;
    /** Ellerini çırpar; ateş söner. */
    clap: number;
    /** Rakibin yükseldiği yer. Buradan düşen tam `fallFrames` sonra yere değer. */
    height: number;
  };
  /** Poyraz, Topaç: rüzgâr rakibi topaç gibi döndürür. */
  whirl: {
    drop: number;
    /** Rüzgâr başlar ve en hızlı haline ulaşır. */
    gust: number;
    full: number;
    /** Parmağını kaldırır, rüzgâr kesilir; rakibin dönmesi biter. */
    halt: number;
    still: number;
    /** Rakibin kaç kez döndüğü. */
    turns: number;
  };
  /** Derya, Gelgit: dalga rakibi götürür, geri çekilirken getirir. */
  ebb: {
    drop: number;
    /** Dalga kabarır ve rakibe ulaşır. */
    rise: number;
    hit: number;
    /** Rakip en uzaktadır; sonra su geri dönmeye başlar. */
    far: number;
    turn: number;
    /** Rakip Derya'nın önündedir. */
    back: number;
    /** Rakibin ne kadar uzağa gittiği ve Derya'nın ne kadar önüne bırakıldığı. */
    reach: number;
    gap: number;
  };
  /** Toprak, Bahçıvan: rakip beline kadar gömülür, başında çiçek açar. */
  garden: {
    /** Ayağını yere vurur. */
    stomp: number;
    /** Rakip gömülmeye başlar ve durur. */
    sink: number;
    deep: number;
    /** Çiçek filizlenir ve açılır. */
    bloom: number;
    open: number;
    /** Ne kadar gömüldüğü. */
    depth: number;
  };
  /** Şimşek, Geç Gelen Gök Gürültüsü: ışık gibi geçer, üçe kadar sayar, yıldırım sonra düşer. */
  thunder: {
    drop: number;
    /** Fırlar ve rakibin arkasında durur. */
    dash: number;
    past: number;
    /** Parmaklarıyla sayar. */
    one: number;
    two: number;
    three: number;
    /** Yıldırım düşer. */
    strike: number;
    /** Rakibi ne kadar geçtiği. */
    beyond: number;
  };
  /** Ayaz, Buz Pisti: yer buz tutar, rakip kayar; Ayaz süzülüp selam verir. */
  rink: {
    drop: number;
    /** Parmağını şıklatır; buz yayılır. */
    snap: number;
    frozen: number;
    /** Rakibin ayakları kaymaya başlar. */
    slip: number;
    /** Ayaz kaymaya başlar ve rakibin önünde durur. */
    glide: number;
    stop: number;
    /** Rakibin düştükten sonra ne kadar kaydığı ve Ayaz'ın önünde kalan uzaklık. */
    slide: number;
    gap: number;
  };
}

export type FinaleKind = keyof FinaleKinds;
/** Bir türün bütün ayarları; `K` verilmezse herhangi biri. */
export type FinaleConfig<K extends FinaleKind = FinaleKind> = { [T in K]: { kind: T } & FinaleTimes & FinaleKinds[T] }[K];

/** Kareler `blender/motion.py` içindeki hareketle aynıdır (test denetler). */
export const FINALES: Record<CharacterId, FinaleConfig> = {
  kor: { kind: 'hotAir', slam: 30, ring: 50, lift: 66, top: 150, clap: 196, drop: 208, cheer: 238, end: 285, height: 1.25, dawn: [196, 218] },
  poyraz: { kind: 'whirl', gust: 28, full: 72, halt: 134, still: 158, drop: 208, cheer: 236, end: 284, turns: 9, dawn: [134, 218] },
  derya: { kind: 'ebb', rise: 30, hit: 46, far: 98, turn: 108, back: 158, drop: 164, cheer: 204, end: 252, reach: 2.2, gap: 0.95, dawn: [158, 186] },
  toprak: { kind: 'garden', stomp: 30, sink: 34, deep: 66, bloom: 96, open: 142, cheer: 216, end: 264, depth: 0.9, dawn: [96, 206] },
  simsek: { kind: 'thunder', dash: 24, past: 33, one: 84, two: 108, three: 132, strike: 162, drop: 178, cheer: 212, end: 260, beyond: 1.9, dawn: [164, 196] },
  ayaz: { kind: 'rink', snap: 26, frozen: 56, slip: 48, drop: 122, glide: 140, stop: 196, cheer: 240, end: 288, slide: 0.55, gap: 1.25, dawn: [140, 220] },
};

/** Bitirişin ilk 2 saniyesi geçilmez: tuşlara hızlı hızlı basan yanlışlıkla atlamasın. */
export const FINALE_LOCK = 120;

/** Menüden seçilen zorluklar. */
export type Difficulty = 'easy' | 'normal' | 'medium' | 'hard';
/** `expert` ve `champion` yalnızca turnuvanın son iki rakibidir. */
export type Level = Difficulty | 'expert' | 'champion';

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
  /** Değen yumruğu komboya çevirme: */
  combo: number;
  /** Dolunca ve menzildeyken özel hareket yapma: */
  special: number;
  /** Yakındaki saldırıda alçak tekmeyi seçme: */
  low: number;
  /** Uygun mesafeden zıplayıp uçan tekme atma: */
  dive: number;
  /** Aynı hareketi tekrar edenin ne yapacağını önceden bilme: */
  habit: number;
  /** Dibindeyken tutma; bloklayanı iki kat sık tutar: */
  grab: number;
  /** Tutulunca zamanında kurtulma: */
  escape: number;
  /** Yaklaşırken veya geri çekilirken yürümek yerine atılma: */
  dash: number;
}

/** Zor rakibin ayarları; şampiyon da bunları kullanır. */
const HARD: AiConfig = {
  reaction: 16,
  hesitation: 5,
  think: [16, 34],
  misjudge: 0.08,
  attack: 0.2,
  guard: 0.8,
  punish: 1,
  advance: 0.75,
  combo: 0.85,
  special: 0.6,
  low: 0.2,
  dive: 0.1,
  habit: 0,
  grab: 0.15,
  escape: 0.6,
  dash: 0.2,
};

export const AI: Record<Level, AiConfig> = {
  easy: {
    reaction: 30,
    hesitation: 16,
    think: [18, 42],
    misjudge: 0.35,
    attack: 0.38,
    guard: 0.25,
    punish: 0.2,
    advance: 0.6,
    combo: 0.1,
    special: 0.15,
    low: 0.15,
    dive: 0.05,
    habit: 0,
    grab: 0.03,
    escape: 0.1,
    dash: 0.03,
  },
  normal: {
    reaction: 24,
    hesitation: 12,
    think: [18, 42],
    misjudge: 0.25,
    attack: 0.32,
    guard: 0.45,
    punish: 0.6,
    advance: 0.62,
    combo: 0.15,
    special: 0.18,
    low: 0.18,
    dive: 0.06,
    habit: 0.5,
    grab: 0.07,
    escape: 0.5,
    dash: 0.07,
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
    combo: 0.2,
    special: 0.2,
    low: 0.2,
    dive: 0.08,
    habit: 0.9,
    grab: 0.12,
    escape: 0.45,
    dash: 0.12,
  },
  hard: HARD,
  // Orta ile zor arası.
  expert: {
    reaction: 20,
    hesitation: 6,
    think: [18, 38],
    misjudge: 0.12,
    attack: 0.22,
    guard: 0.68,
    punish: 0.9,
    advance: 0.7,
    combo: 0.5,
    special: 0.4,
    low: 0.2,
    dive: 0.09,
    habit: 0.9,
    grab: 0.14,
    escape: 0.48,
    dash: 0.16,
  },
  // Zor gibi dövüşür; ezbere oynayanı da öğrenir.
  champion: { ...HARD, habit: 0.9 },
};

/** Turnuvada sırayla gelen rakiplerin zorluğu. */
export const TOURNAMENT: readonly Level[] = ['easy', 'normal', 'medium', 'expert', 'champion'];

/** Öğretici. Süreler kare, uzunluklar metredir. */
export const LESSON = {
  /** Yürüme adımında her iki yöne de bu kadar yürünür. */
  stride: 0.5,
  /** Adım yapılınca "Güzel!" yazısının süresi; sonra sıradaki adım başlar. */
  praise: 70,
  /** Rakip dibine gelince vurmadan önce bu kadar, tutmadan önce şu kadar bekler; oyuncu hazırlansın. */
  punchEvery: 55,
  grabEvery: 60,
  /** Kombo adımı bu kadar vuruş art arda değince yapılmış sayılır. */
  combo: 3,
  /** Kombo adımında vuruş değince dövüş, sıradaki tuşa basılsın diye en çok bu kadar durur. */
  patience: 45,
  /** Tut düğmesi, rakip tutmaya başlamadan bu kadar önce parlar. */
  grabWarning: 10,
  /** Rakibin adıma göre ne kadar yaklaştığı. */
  near: { strike: 1.1, grab: 0.85, guard: 1.4 },
};
