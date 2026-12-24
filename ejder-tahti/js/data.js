/**
 * Every number and name in the game.
 *
 * Balance lives here and only here: the rules, the AI, the panels and the
 * help screen all read these tables, so what the player is told is always
 * what the game does.
 */

export const TERRAIN = {
  plain: { name: 'Ova', cost: 1, defense: 1, note: 'Kolay yürünür, koruma sağlamaz.' },
  forest: { name: 'Orman', cost: 2, defense: 1.3, note: 'Savunma +%30, ama yavaşlatır.' },
  mountain: { name: 'Dağ', cost: 2, defense: 1.6, note: 'Savunma +%60, görüş +1. Şövalye çıkamaz.' },
  water: { name: 'Su', cost: Infinity, defense: 1, note: 'Yalnızca ejderha geçebilir.' },
};

/**
 * `needs` is the city level that trains the unit. `range` is how far it can
 * strike; a defender only strikes back at something inside its own range.
 */
export const UNITS = {
  infantry: {
    name: 'Piyade', cost: 30, hp: 12, atk: 2.5, def: 2.5, move: 2, range: 1, sight: 2,
    needs: 1, trait: 'Surlara %50 fazla hasar verir.',
  },
  archer: {
    name: 'Okçu', cost: 45, hp: 9, atk: 2.5, def: 1, move: 2, range: 2, sight: 2,
    needs: 1, trait: 'İki altıgen uzaktan vurur, karşılık yemez.',
  },
  knight: {
    name: 'Şövalye', cost: 70, hp: 14, atk: 3.5, def: 1.5, move: 4, range: 1, sight: 3,
    needs: 2, trait: 'Düşmanı yok ederse yeniden saldırabilir.',
  },
  mage: {
    name: 'Büyücü', cost: 90, hp: 9, atk: 3.5, def: 1, move: 2, range: 2, sight: 2,
    needs: 2, trait: 'Araziyi ve surları dinlemez, çevredekilere de yarım hasar verir.',
  },
  dragon: {
    name: 'Ejderha', cost: 160, hp: 28, atk: 5, def: 3, move: 4, range: 1, sight: 3,
    needs: 3, fly: true,
    trait: 'Uçar, alevi çevredekileri de yakar. Şehir ele geçiremez.',
  },
};

export const UNIT_ORDER = ['infantry', 'archer', 'knight', 'mage', 'dragon'];

export const FACTIONS = {
  human: {
    name: 'Aslan Krallığı', people: 'İnsanlar', color: '#2f74d8', incomeBonus: 1.2,
    perk: 'Şehirleri %20 fazla altın verir.',
    cities: ['Aslanpayı', 'Karataş', 'Yelkaya', 'Altınova', 'Bozkale', 'Gökçetepe', 'Demirkapı', 'Harmanlı'],
  },
  elf: {
    name: 'Gümüşorman', people: 'Elfler', color: '#12b3a4', forestCost: 1, atkBonus: { archer: 0.2 },
    perk: 'Ormanda yavaşlamaz, okçuları daha sert vurur.',
    cities: ['Gümüşdal', 'Ayışığı', 'Selvili', 'Yaprakhan', 'Suşehri', 'Yıldızkoru', 'Söğütlü', 'Sisliçam'],
  },
  orc: {
    name: 'Kızıldiş', people: 'Orklar', color: '#d93a2b', infantryCost: 25, atkBonus: { infantry: 0.5, knight: 0.5 },
    perk: 'Piyade ve şövalyesi daha sert vurur, piyadesi 25 altın.',
    cities: ['Kemikkıran', 'Kızılocak', 'Kütükhisar', 'Taşdiş', 'Çamurlu', 'Kurtini', 'Balyoz', 'Dumantepe'],
  },
  undead: {
    name: 'Kül Tacı', people: 'Ölümsüzler', color: '#8f55d6', infantryCost: 20, killHeal: 5,
    perk: 'Düşmanı yok eden birliği 5 can yeniler, piyadesi 20 altın.',
    cities: ['Külhisar', 'Mezartaşı', 'Soğukkuyu', 'Karanlıkdere', 'Solgunay', 'Hayaletli', 'Kuzgunluk', 'Sessizova'],
  },
};

export const FACTION_ORDER = ['human', 'elf', 'orc', 'undead'];

export const VILLAGES = [
  'Akpınar', 'Dereboyu', 'Kavaklı', 'Çınarcık', 'Yenice', 'Taşköprü', 'Kuzuluk',
  'Değirmen', 'Balkaya', 'Üçpınar', 'Ortaca', 'İncirli', 'Kervan', 'Sazlık',
];

/** Indexed by city level; slot 0 is unused. */
export const CITY = {
  maxLevel: 3,
  income: [0, 12, 20, 30],
  walls: [0, 12, 18, 24],
  room: [0, 2, 3, 4],
  upgradeCost: [0, 50, 90],
  titles: ['', 'Kasaba', 'Kale', 'Hisar'],
  capitalIncome: 8,
  capitalWalls: 14,
  capitalRoom: 1,
  wallDefense: 2.5,
  repair: 3,
  sight: 2,
  plunder: 25,
};

export const RULES = {
  startGold: 60,
  lateGold: 20, // extra per seat, for whoever moves later
  damageScale: 4.5,
  siegeBonus: 1.5,
  healHome: 4,
  healAway: 2,
  veteranKills: 2,
  veteranHp: 3,
  veteranAtk: 0.5,
  ruinGold: 60,
  ruinReveal: 4,
};

/** `income` multiplies the rivals' gold, never the player's. */
export const DIFFICULTY = {
  easy: { name: 'Kolay', income: 0.7, note: 'Rakipler %30 az altın kazanır ve sık hata yapar.' },
  normal: { name: 'Normal', income: 1, note: 'Rakipler seninle aynı kurallarla oynar.' },
  hard: { name: 'Zor', income: 1.35, note: 'Rakipler %35 fazla altın kazanır.' },
};

/** World radius by number of kingdoms. */
export const WORLD_RADIUS = { 2: 6, 3: 6, 4: 7 };
