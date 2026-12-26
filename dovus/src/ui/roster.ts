import type { CharacterId, PowerDirection } from '../game/config';
import type { ArenaId } from '../render/arena';

/** Bir hareketin adı ve nasıl işlediği. */
interface Move {
  name: string;
  about: string;
}

export interface Persona {
  name: string;
  power: string;
  /** Can barı ve seçim çerçevesinin rengi. */
  color: string;
  /** Özel hareketin adı ve nasıl işlediği. */
  special: string;
  about: string;
  /** Yön + Özel ile yaptıkları. */
  powers: Record<PowerDirection, Move>;
  /** Kendi kombosu ve sırayla basılan düğmeler. */
  combo: Move & { keys: string };
  /** Bitirişinin adı. */
  finale: string;
}

/** Herkesin yaptığı hareketler: basılacak düğmeler ve adı. */
export const COMMON_MOVES: readonly (readonly [keys: string, name: string])[] = [
  ['Yumruk, Yumruk, Tekme', 'Kombo'],
  ['Aşağı + Tekme', 'Alçak tekme'],
  ['Tut', 'Fırlatma'],
  ['Aynı yöne iki kez', 'Atılma'],
];

export const ROSTER: Record<CharacterId, Persona> = {
  kor: {
    name: 'Kor',
    power: 'Ateş',
    color: '#f0622f',
    special: 'Ateş Yumruğu',
    about: 'Uzaktan atılıp yumruğunu saplar.',
    powers: {
      forward: { name: 'Alevli Diz', about: 'En hızlı gücü. Yakından atılır.' },
      back: { name: 'Ateş Duvarı', about: 'Önünde yanar, atılanı söndürür. Üstünden zıplanır.' },
      down: { name: 'Alev Sütunu', about: 'Rakibin altından fışkırır. Yer kızarınca kaçılır.' },
    },
    combo: { name: 'Ateşli Aparkat', keys: 'Yumruk, Yumruk, Yumruk', about: 'Rakibi yere serer.' },
    finale: 'Sıcak Hava',
  },
  poyraz: {
    name: 'Poyraz',
    power: 'Rüzgâr',
    color: '#1fa892',
    special: 'Rüzgâr Dalgası',
    about: 'Uzağa giden dalga. Üstünden zıplanır.',
    powers: {
      forward: { name: 'Çeken Rüzgâr', about: 'Uzaktakini dibine çeker. Üstünden zıplanır.' },
      back: { name: 'Süzülüş', about: 'Geriye kayar. O sırada vuruşlar değmez.' },
      down: { name: 'Hortum', about: 'Rakibi havaya kaldırır. Yer tozuyunca kaçılır.' },
    },
    combo: { name: 'Fırdöndü', keys: 'Tekme, Tekme', about: 'Rakibi uzağa savurur.' },
    finale: 'Topaç',
  },
  derya: {
    name: 'Derya',
    power: 'Su',
    color: '#2f7fe6',
    special: 'Dev Dalga',
    about: 'Yavaş ama geniş su dalgası. Üstünden zıplanır.',
    powers: {
      forward: { name: 'Su Kamçısı', about: 'Uzun ve hızlı. Üstünden zıplanır.' },
      back: { name: 'Su Aynası', about: 'Atılanı atana geri yollar. Dibindekini iter.' },
      down: { name: 'Girdap', about: 'Rakibin ayağını tutar. Bir süre yürüyemez, zıplayamaz.' },
    },
    combo: { name: 'Kabaran Dalga', keys: 'Yumruk, Tekme', about: 'Rakibi biraz havaya kaldırır.' },
    finale: 'Gelgit',
  },
  toprak: {
    name: 'Toprak',
    power: 'Kaya',
    color: '#b0763c',
    special: 'Yer Sarsıntısı',
    about: 'En sert vuruş. Yavaştır, uzağa gitmez.',
    powers: {
      forward: { name: 'Boğa Koşusu', about: 'Koşup yakalar ve fırlatır. Blok durdurmaz.' },
      back: { name: 'Taş Zırh', about: 'Yediği ilk vuruş canını azaltmaz.' },
      down: { name: 'Taş Duvar', about: 'Atılanı ve yürüyeni durdurur. Vurulunca kırılır.' },
    },
    combo: { name: 'Örs', keys: 'Tekme, Yumruk', about: 'Rakibi yere düşürür.' },
    finale: 'Bahçıvan',
  },
  simsek: {
    name: 'Şimşek',
    power: 'Yıldırım',
    color: '#e9b200',
    special: 'Yıldırım Tekmesi',
    about: 'En hızlı atılış. Hasarı azdır.',
    powers: {
      forward: { name: 'Göz Kırpma', about: 'Kaybolur, rakibin arkasında çıkar.' },
      back: { name: 'Elektrik Tuzağı', about: 'Yere kurulur. Basanı uzun süre çarpar.' },
      down: { name: 'Gök Yıldırımı', about: 'Rakibin durduğu yere düşer. Yürüyen kurtulur.' },
    },
    combo: { name: 'Dörtlü Çakış', keys: '4 kez Yumruk', about: 'Sonuncusu elektrikle iter.' },
    finale: 'Geç Gelen Gök Gürültüsü',
  },
  ayaz: {
    name: 'Ayaz',
    power: 'Buz',
    color: '#6fb9e8',
    special: 'Buz Kıymığı',
    about: 'Değerse uzun süre dondurur. Altından eğilinir.',
    powers: {
      forward: { name: 'Buz Dikenleri', about: 'Yerden sıra sıra çıkar. Üstünden zıplanır.' },
      back: { name: 'Buz Aynası', about: 'O an vuranın vuruşu kendisine döner.' },
      down: { name: 'Ağır Kar', about: 'Rakibin üstüne yağar ve onu yavaşlatır.' },
    },
    combo: { name: 'Donduran El', keys: 'Tekme, Yumruk', about: 'Rakibi kısa süre dondurur.' },
    finale: 'Buz Pisti',
  },
};

/** Turnuvada her rakip kendi yerinde dövüşür. */
export const HOMES: Record<CharacterId, ArenaId> = {
  kor: 'yanardag',
  poyraz: 'avlu',
  derya: 'sahil',
  toprak: 'orman',
  simsek: 'gece',
  ayaz: 'gol',
};

export const ARENA_NAMES: Record<ArenaId, string> = {
  orman: 'Sonbahar Ormanı',
  sahil: 'Gün Batımı Sahili',
  gol: 'Donmuş Göl',
  avlu: 'Terk Edilmiş Avlu',
  gece: 'Yıldızlı Çöl',
  yanardag: 'Yanardağ Eteği',
};
