/* Fusion Squad — oyunun bütün sayıları ve yazıları.
   Kod değil veri: Roblox sürümünde aynı tablo Luau'ya çevrilecek. Süreler saniye, oranlar saldırı gücünün katıdır. */
const VERI = (() => {
  'use strict';
  const ELEMENT = {
    ates: { ad: 'Fire', renk: '#ff7a2a', koyu: '#a82a1c', acik: '#ffd257' }, buz: { ad: 'Ice', renk: '#58b8f5', koyu: '#2457a8', acik: '#e8fbff' }, simsek: { ad: 'Volt', renk: '#ffd23e', koyu: '#4c46d6', acik: '#fffbe0' },
    toprak: { ad: 'Rock', renk: '#c98a4a', koyu: '#6a432a', acik: '#ffd79a' }, ruzgar: { ad: 'Wind', renk: '#3fd394', koyu: '#1c7a56', acik: '#e6fff2' }, golge: { ad: 'Shadow', renk: '#b45af0', koyu: '#3a2166', acik: '#f0d0ff' },
  };
  const NADIR = { rare: { ad: 'Rare', renk: '#58b8f5', pay: 50 }, epic: { ad: 'Epic', renk: '#c06af5', pay: 35 }, legend: { ad: 'Legendary', renk: '#ffb52e', pay: 15 } };
  /* on: ön sıra. hiz: iki vuruş arası. guc.vt: isabet anları, sure: gösterinin toplam süresi */
  const KADRO = [
    { id: 'can', ad: 'Blaze Cole', kisa: 'Cole', el: 'ates', rol: 'Fighter', nadir: 'rare', on: true, hp: 720, atk: 72, def: 30, hiz: 1.7, soz: 'Hits first, thinks later.', guc: { ad: 'Flare Fist', acik: 'One huge punch at the front enemy. Leaves it burning.', hedef: 'on', kat: 3.6, vt: [.95], sure: 1.55, yan: [.35, 4] } },
    { id: 'mert', ad: 'Gale Finn', kisa: 'Finn', el: 'ruzgar', rol: 'Healer', nadir: 'rare', uzak: true, hp: 460, atk: 44, def: 18, hiz: 1.8, soz: 'Every storm has a calm side.', guc: { ad: 'Healing Gale', acik: 'Heals the whole team and speeds everyone up.', hedef: 'dost', iyi: .21, hizT: 4, vt: [.85], sure: 1.5 } },
    { id: 'ela', ad: 'Frost Ivy', kisa: 'Ivy', el: 'buz', rol: 'Archer', nadir: 'rare', uzak: true, hp: 520, atk: 66, def: 20, hiz: 1.75, soz: 'Aim small, freeze big.', guc: { ad: 'Ice Rain', acik: 'Arrows fall on every enemy and freeze them.', hedef: 'hepsi', kat: 1.35, vt: [.95, 1.15], sure: 1.7, don: 2 } },
    { id: 'bora', ad: 'Boulder Max', kisa: 'Max', el: 'toprak', rol: 'Tank', nadir: 'epic', on: true, hp: 920, atk: 48, def: 40, hiz: 2.1, soz: 'Stand behind me.', guc: { ad: 'Stone Guard', acik: 'Smashes the ground, shields the team and draws every attack to himself.', hedef: 'hepsi', kat: .9, vt: [1.02], sure: 1.65, kalkan: .12, tahrik: 4 } },
    { id: 'efe', ad: 'Volt Ace', kisa: 'Ace', el: 'simsek', rol: 'Fighter', nadir: 'epic', on: true, hp: 650, atk: 78, def: 26, hiz: 1.35, soz: 'Blink and it is over.', guc: { ad: 'Lightning Dash', acik: 'Dashes through every enemy in a flash.', hedef: 'hepsi', kat: 2.0, vt: [1.0], sure: 1.55 } },
    { id: 'nil', ad: 'Shadow Nyx', kisa: 'Nyx', el: 'golge', rol: 'Assassin', nadir: 'legend', on: true, hp: 620, atk: 96, def: 24, hiz: 1.55, soz: 'You never saw me.', guc: { ad: 'Shadow Step', acik: 'Appears behind the weakest enemy for a sure critical hit and steals life.', hedef: 'zayif', kat: 4.6, krit: true, kendi: .3, vt: [.95], sure: 1.55 } },
    { id: 'roxy', ad: 'Quake Roxy', kisa: 'Roxy', el: 'toprak', rol: 'Fighter', nadir: 'rare', on: true, hp: 700, atk: 58, def: 32, hiz: 1.85, soz: 'I knock on doors. Doors fall down.', guc: { ad: 'Rock Breaker', acik: 'Punches the ground so hard that every enemy is stunned.', hedef: 'hepsi', kat: 1.25, vt: [1.0], sure: 1.6, sers: 1.8 } },
    { id: 'kai', ad: 'Glacier Kai', kisa: 'Kai', el: 'buz', rol: 'Lancer', nadir: 'epic', on: true, hp: 690, atk: 68, def: 30, hiz: 1.7, soz: 'One thrust is enough.', guc: { ad: 'Glacier Lance', acik: 'Pierces the strongest enemy and freezes it for a long time.', hedef: 'guclu', kat: 3.0, vt: [.98], sure: 1.6, don: 3.2 } },
    { id: 'zoe', ad: 'Spark Zoe', kisa: 'Zoe', el: 'simsek', rol: 'Support', nadir: 'epic', uzak: true, hp: 540, atk: 52, def: 20, hiz: 1.7, soz: 'Turn it up!', guc: { ad: 'Power Up', acik: 'Charges everyone else, so the next fusion is ready much sooner.', hedef: 'dost', enerji: 50, hizT: 4, vt: [.85], sure: 1.5 } },
    { id: 'vera', ad: 'Ember Vera', kisa: 'Vera', el: 'ates', rol: 'Mage', nadir: 'legend', uzak: true, hp: 680, atk: 112, def: 26, hiz: 1.85, soz: 'It is getting warm in here.', guc: { ad: 'Ember Rain', acik: 'Fireballs knock every enemy down and set them on fire.', hedef: 'hepsi', kat: 2.4, vt: [.95, 1.2], sure: 1.75, sers: 2, yan: [.45, 4] } },
    { id: 'ren', ad: 'Breeze Ren', kisa: 'Ren', el: 'ruzgar', rol: 'Fighter', nadir: 'rare', on: true, hp: 570, atk: 60, def: 22, hiz: 1.5, soz: 'The wind picks the road. I just walk.', guc: { ad: 'Gale Slash', acik: 'Cuts every enemy and blinds them. Half of their hits miss.', hedef: 'hepsi', kat: 1.5, vt: [.95, 1.1], sure: 1.6, kor: 3.5 } },
    { id: 'flint', ad: 'Elder Flint', kisa: 'Flint', el: 'toprak', rol: 'Support', nadir: 'rare', uzak: true, hp: 490, atk: 46, def: 20, hiz: 1.85, soz: 'I was old when the mountains were young.', guc: { ad: 'Crystal Skin', acik: 'Heals the team a little and covers everyone with a strong shield.', hedef: 'dost', iyi: .06, kalkan: .28, vt: [.85], sure: 1.5 } },
    { id: 'bolt', ad: 'Turbo Bolt', kisa: 'Bolt', el: 'simsek', rol: 'Gunner', nadir: 'epic', uzak: true, hp: 680, atk: 98, def: 28, hiz: 1.9, soz: 'Beep. Target found. Boop.', guc: { ad: 'Rail Cannon', acik: 'A giant beam hits the strongest enemy and stuns it.', hedef: 'guclu', kat: 5, vt: [.98], sure: 1.65, sers: 3 } },
    { id: 'bjorn', ad: 'Avalanche Bjorn', kisa: 'Bjorn', el: 'buz', rol: 'Tank', nadir: 'epic', on: true, hp: 930, atk: 54, def: 36, hiz: 2.05, soz: 'Cold? This is summer!', guc: { ad: 'Winter Rage', acik: 'A heavy axe blow. Heals himself and draws every attack.', hedef: 'on', kat: 2.6, vt: [1.02], sure: 1.65, kendi: .25, tahrik: 4 } },
    { id: 'luna', ad: 'Moonlit Luna', kisa: 'Luna', el: 'golge', rol: 'Reaper', nadir: 'legend', on: true, hp: 650, atk: 88, def: 28, hiz: 1.7, soz: 'Sweet dreams.', guc: { ad: 'Moon Curse', acik: 'Reaps every enemy. They take more damage and half of their hits miss.', hedef: 'hepsi', kat: 1.9, vt: [.98], sure: 1.6, zayif: 6, kor: 3 } },
    { id: 'ash', ad: 'Phoenix Ash', kisa: 'Ash', el: 'ates', rol: 'Guardian', nadir: 'legend', on: true, hp: 740, atk: 66, def: 34, hiz: 1.75, soz: 'Nobody stays down on my watch.', guc: { ad: 'Rebirth', acik: 'Burns every enemy and brings a fallen hero back.', hedef: 'hepsi', kat: 1.4, vt: [1.0], sure: 1.75, yan: [.3, 4], dirilt: .5 } },
  ];
  /* İki güç arka arkaya gelince çıkan birleşimler. fx: gösteri türü */
  const F = (a, b, ad, acik, o) => [[a, b].sort().join('+'), { ad, acik, el: [a, b], hedef: 'hepsi', vt: [1.35, 1.55, 1.75, 1.95], sure: 2.7, ...o }];
  const FUZYON = Object.fromEntries([
    F('ates', 'ruzgar', 'Fire Tornado', 'A burning tornado sweeps over every enemy.', { fx: 'hortum', kat: 3.2, yan: [.4, 4] }),
    F('ates', 'buz', 'Steam Burst', 'Boiling steam. Enemies take more damage for a while.', { fx: 'patlama', kat: 2.6, zayif: 6 }),
    F('ates', 'simsek', 'Plasma Beam', 'A white-hot beam through the whole line.', { fx: 'isin', kat: 3.6 }),
    F('ates', 'toprak', 'Meteor Drop', 'Burning rocks fall from the sky and stun.', { fx: 'meteor', kat: 3.0, sers: 1.6 }),
    F('ates', 'golge', 'Black Flame', 'Dark fire that burns for a very long time.', { fx: 'alev', kat: 1.9, yan: [.6, 7] }),
    F('buz', 'simsek', 'Frozen Thunder', 'Lightning jumps between frozen enemies.', { fx: 'zincir', kat: 2.7, don: 2.2 }),
    F('buz', 'toprak', 'Avalanche', 'Ice and rock bury every enemy.', { fx: 'meteor', kat: 2.9, don: 1.4 }),
    F('buz', 'ruzgar', 'Blizzard', 'A snowstorm freezes everyone solid.', { fx: 'kar', kat: 2.0, don: 3.4 }),
    F('buz', 'golge', 'Black Ice', 'Dark crystals shatter the strongest enemy.', { fx: 'kristal', hedef: 'guclu', kat: 6.4, don: 1.5 }),
    F('simsek', 'toprak', 'Magnet Storm', 'Pulls enemies together and stuns them.', { fx: 'miknatis', kat: 2.5, sers: 2.4 }),
    F('ruzgar', 'simsek', 'Thunderstorm', 'Bolts rain down again and again.', { fx: 'yildirim', kat: 3.7, vt: [1.2, 1.4, 1.6, 1.8, 2.0, 2.2] }),
    F('golge', 'simsek', 'Phantom Bolt', 'A hundred cuts at the speed of light.', { fx: 'kesik', hedef: 'guclu', kat: 6.8, krit: true, vt: [1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 2.0] }),
    F('ruzgar', 'toprak', 'Sandstorm', 'Blinds enemies. Half of their hits miss.', { fx: 'kum', kat: 2.4, kor: 7 }),
    F('golge', 'toprak', 'Night Spikes', 'Stone spikes burst out of the shadows.', { fx: 'diken', kat: 3.3 }),
    F('golge', 'ruzgar', 'Soul Drain', 'Steals life from every enemy for your team.', { fx: 'emme', kat: 2.4, iyi: .3 }),
  ]);
  /* Mega Fusion: gösterge doluyken yapılan füzyonun hemen ardından üçüncü bir elementin gücü gelince çıkar. Her element kendi etkisini katar, yazısı da buradan kurulur. fx: gösteri türü (mega.js) */
  const MEGA_ETKI = { ates: { yan: [.5, 5] }, buz: { don: 2.4 }, golge: { zayif: 6 }, simsek: { enerji: 30 }, toprak: { kalkan: .16 }, ruzgar: { iyi: .2 } }, MEGA_KAT = 8;
  const DUSMANA = { ates: 'burns', buz: 'freezes', golge: 'weakens' }, TAKIMA = { simsek: 'charges', toprak: 'shields', ruzgar: 'heals' }, liste = L => L.length < 2 ? L.join('') : L.slice(0, -1).join(', ') + ' and ' + L[L.length - 1];
  const MG = (a, b, c, ad, fx) => { const el = [a, b, c], d = el.map(e => DUSMANA[e]).filter(Boolean), t = el.map(e => TAKIMA[e]).filter(Boolean), s = `${d.length ? liste(d) + ' every enemy' : 'hits every enemy very hard'}${t.length ? `, and ${liste(t)} your team` : ''}.`; return [[...el].sort().join('+'), Object.assign({ ad, acik: s[0].toUpperCase() + s.slice(1), el, hedef: 'hepsi', fx, kat: MEGA_KAT, vt: [2.0, 2.2, 2.4, 2.9], sure: 3.7 }, ...el.map(e => MEGA_ETKI[e]))]; };
  const MEGA = Object.fromEntries([
    MG('ates', 'buz', 'simsek', 'Aurora Cannon', 'top'), MG('ates', 'buz', 'toprak', 'Comet Crash', 'yildiz'), MG('ates', 'buz', 'ruzgar', 'Storm Phoenix', 'kus'), MG('ates', 'buz', 'golge', 'Total Eclipse', 'delik'),
    MG('ates', 'simsek', 'toprak', 'Titan Hammer', 'cekic'), MG('ates', 'simsek', 'ruzgar', 'Sun Phoenix', 'kus'), MG('ates', 'simsek', 'golge', 'Dragon Fury', 'ejder'), MG('ates', 'toprak', 'ruzgar', 'Volcano Dragon', 'ejder'),
    MG('ates', 'toprak', 'golge', 'Meteor Fist', 'yumruk'), MG('ates', 'ruzgar', 'golge', 'Night Phoenix', 'kus'), MG('buz', 'simsek', 'toprak', 'Frost Hammer', 'cekic'), MG('buz', 'simsek', 'ruzgar', 'Sky Splitter', 'kilic'),
    MG('buz', 'simsek', 'golge', 'Star Blade', 'kilic'), MG('buz', 'toprak', 'ruzgar', 'Frozen Comet', 'yildiz'), MG('buz', 'toprak', 'golge', 'Frozen Fist', 'yumruk'), MG('buz', 'ruzgar', 'golge', 'Frost Dragon', 'ejder'),
    MG('simsek', 'toprak', 'ruzgar', 'Thunder Fist', 'yumruk'), MG('simsek', 'toprak', 'golge', 'Gravity Crush', 'delik'), MG('simsek', 'ruzgar', 'golge', 'Phantom Cannon', 'top'), MG('toprak', 'ruzgar', 'golge', 'Black Hole', 'delik'),
  ]);
  /* Kulede başlarken ve her bossun ardından üç bonustan biri seçilir. v: birinin değeri (üst üste eklenir), en: en çok kaç kez, acik'taki # v'nin yüzdesi.
     anlik: hemen çalışır, birikmez. mega: Mega açıksa gelir. elle: Auto açıkken gelmez */
  const BN = (ad, ikon, v, en, acik, ek) => ({ ad, ikon, v, en, acik: acik.replace('#', Math.round(v * 100) + '%'), ...ek });
  const BONUS = {
    guc: BN('Big Muscles', 'kilic', .35, 4, 'Heroes hit # harder.'), can: BN('Big Heart', 'kalp', .15, 5, 'Heroes have # more health.'), hiz: BN('Fast Feet', 'cizme', .15, 4, 'Heroes attack # faster.'), enerji: BN('Big Battery', 'pil', .15, 4, 'Powers charge # faster.'),
    fuzyon: BN('Fusion Core', 'cekirdek', .6, 4, 'Fusions hit # harder.'), zaaf: BN('Sharp Eyes', 'hedef', .6, 3, 'Weak spot hits deal # more damage.'), krit: BN('Lucky Clover', 'yonca', .3, 2, '# more chance of a critical hit.'), iyi: BN('Snack Break', 'elma', .3, 2, 'Heal # more health between waves.'),
    kalkan: BN('Rock Skin', 'kalkan', .25, 3, 'Every wave starts with a shield worth # health.'), patla: BN('Chain Blast', 'bomba', .25, 2, 'Beaten enemies explode and hurt the others for # of their health.'), emme: BN('Vampire Fangs', 'dis', .4, 3, 'Normal hits heal # of their damage.'), buz: BN('Cold Start', 'buz', 2, 2, 'Every wave starts with enemies frozen for 2 seconds.'),
    sans: BN('Second Chance', 'tuy', .5, 2, 'The next hero to fall gets back up with # health.'), ilk: BN('Head Start', 'simsek', .25, 3, 'Every wave starts with # more power charge.'), mega: BN('Mega Magnet', 'mega', 1, 1, 'Every fusion fills one more Mega box.', { mega: true }), tam: BN('Golden Touch', 'yildiz', .7, 2, 'Perfect fusions hit # harder.', { elle: true }),
    sifa: BN('Picnic', 'sepet', 1, 1, 'Heal every hero to full health now.', { anlik: true }), diril: BN('Wake Up!', 'saat', .6, 1, 'Bring back your fallen heroes with # health.', { anlik: true }),
  };
  /* zaaf: bu elementten gelen her vuruş AYAR.zaaf katı acıtır */
  const DUSMAN = {
    jole: { ad: 'Gloop', zaaf: 'ruzgar', hp: 250, atk: 26, def: 5, hiz: 2.3 }, yengec: { ad: 'Snipclaw', zaaf: 'simsek', hp: 330, atk: 32, def: 25, hiz: 2.5 }, yarasa: { ad: 'Flitter', zaaf: 'toprak', hp: 190, atk: 30, def: 0, hiz: 1.8, uzak: true, ucar: true }, mantar: { ad: 'Capling', zaaf: 'ates', hp: 270, atk: 30, def: 8, hiz: 2.2 },
    kjole: { ad: 'Shardgloop', zaaf: 'ruzgar', hp: 300, atk: 32, def: 12, hiz: 2.3 }, kyarasa: { ad: 'Echo Bat', zaaf: 'toprak', hp: 220, atk: 35, def: 0, hiz: 1.7, uzak: true, ucar: true }, kmantar: { ad: 'Gleamcap', zaaf: 'ates', hp: 310, atk: 34, def: 12, hiz: 2.1 }, golem: { ad: 'Craglet', zaaf: 'buz', hp: 520, atk: 42, def: 45, hiz: 2.9 },
    kaptan: { ad: 'Captain Claw', zaaf: 'simsek', boss: true, hp: 2300, atk: 46, def: 25, hiz: 2.3, guc: { ad: 'Tidal Slam', kat: 1.7, bekle: 9, sarj: 2.4, fx: 'dalga' } },
    titan: { ad: 'Crystal Titan', zaaf: 'toprak', boss: true, hp: 3000, atk: 52, def: 40, hiz: 2.5, guc: { ad: 'Crystal Quake', kat: 1.8, bekle: 9, sarj: 2.4, fx: 'kristal' } },
  };
  Object.assign(DUSMAN, { gjole: { ad: 'Sungloop', zaaf: 'golge', hp: 330, atk: 34, def: 15, hiz: 2.2 }, gyarasa: { ad: 'Dawn Bat', zaaf: 'toprak', hp: 240, atk: 38, def: 0, hiz: 1.65, uzak: true, ucar: true }, bulut: { ad: 'Nimbo', zaaf: 'ruzgar', hp: 290, atk: 36, def: 5, hiz: 1.9, uzak: true, ucar: true }, totem: { ad: 'Old Guard', zaaf: 'golge', hp: 560, atk: 45, def: 50, hiz: 2.8 },
    ejder: { ad: 'Tempest Wyrm', zaaf: 'golge', boss: true, hp: 3500, atk: 56, def: 40, hiz: 2.3, guc: { ad: 'Thunder Roar', kat: 1.8, bekle: 8.5, sarj: 2.4, fx: 'yildirim' } } });
  /* Lava Forge, Frost Peak, Shadow Castle. Boss güçlerinin ek etkisi: yan (yakar), don (dondurur), em (kendini iyileştirir) */
  Object.assign(DUSMAN, {
    ljole: { ad: 'Cindergloop', zaaf: 'buz', hp: 350, atk: 36, def: 15, hiz: 2.2 }, kor: { ad: 'Emberling', zaaf: 'buz', hp: 270, atk: 40, def: 0, hiz: 1.8, uzak: true }, lyengec: { ad: 'Magma Claw', zaaf: 'buz', hp: 430, atk: 40, def: 35, hiz: 2.4 }, lgolem: { ad: 'Scorchlet', zaaf: 'buz', hp: 600, atk: 46, def: 50, hiz: 2.8 },
    magma: { ad: 'Magma Brute', zaaf: 'buz', boss: true, hp: 3800, atk: 58, def: 40, hiz: 2.4, guc: { ad: 'Lava Rain', kat: 1.5, bekle: 8.5, sarj: 2.4, fx: 'lav', yan: [.22, 4] } },
    bjole: { ad: 'Frostgloop', zaaf: 'ates', hp: 370, atk: 37, def: 18, hiz: 2.2 }, penguen: { ad: 'Waddle', zaaf: 'ates', hp: 400, atk: 42, def: 15, hiz: 1.9 }, byarasa: { ad: 'Snow Bat', zaaf: 'ates', hp: 270, atk: 42, def: 0, hiz: 1.65, uzak: true, ucar: true }, bgolem: { ad: 'Glacielet', zaaf: 'ates', hp: 640, atk: 47, def: 55, hiz: 2.8 },
    yeti: { ad: 'Frost Yeti', zaaf: 'ates', boss: true, hp: 4100, atk: 60, def: 45, hiz: 2.4, guc: { ad: 'Blizzard Roar', kat: 1.5, bekle: 8.5, sarj: 2.4, fx: 'tipi', don: 1.8 } },
    gmantar: { ad: 'Gloomcap', zaaf: 'ates', hp: 400, atk: 40, def: 18, hiz: 2.1 }, nyarasa: { ad: 'Night Bat', zaaf: 'toprak', hp: 290, atk: 44, def: 0, hiz: 1.6, uzak: true, ucar: true }, hayalet: { ad: 'Wisp', zaaf: 'simsek', hp: 330, atk: 42, def: 10, hiz: 1.8, uzak: true, ucar: true }, sovalye: { ad: 'Dusk Guard', zaaf: 'simsek', hp: 620, atk: 50, def: 50, hiz: 2.4 },
    kral: { ad: 'Shadow King', zaaf: 'simsek', boss: true, hp: 4600, atk: 64, def: 45, hiz: 2.1, guc: { ad: 'Soul Harvest', kat: 1.7, bekle: 8, sarj: 2.4, fx: 'ruh', em: .05 } },
  });
  const LJ = 'ljole', K = 'kor', LY = 'lyengec', LG = 'lgolem', BJ = 'bjole', P = 'penguen', BB = 'byarasa', BG = 'bgolem', GM = 'gmantar', NB = 'nyarasa', HY = 'hayalet', S = 'sovalye';
  const GJ = 'gjole', GB = 'gyarasa', N = 'bulut', T = 'totem', J = 'jole', Y = 'yengec', B = 'yarasa', M = 'mantar', KJ = 'kjole', KB = 'kyarasa', KM = 'kmantar', G = 'golem';
  const DUNYA = [
    { ad: 'Dusk Harbor', yer: 'liman', dus: [J, M, Y, B], boss: 'kaptan' }, { ad: 'Crystal Caves', yer: 'magara', dus: [KJ, KM, G, KB], boss: 'titan' }, { ad: 'Sky Temple', yer: 'tapinak', dus: [GJ, T, N, GB], boss: 'ejder' },
    { ad: 'Lava Forge', yer: 'volkan', dus: [LJ, LY, LG, K], boss: 'magma' }, { ad: 'Frost Peak', yer: 'zirve', dus: [BJ, P, BG, BB], boss: 'yeti' }, { ad: 'Shadow Castle', yer: 'kale', dus: [GM, S, HY, NB], boss: 'kral' },
  ];
  /* g: düşman gücü katı */
  const BOLUM = [
    { d: 0, g: 1.4, dalga: [[J, J], [J, M]] }, { d: 0, g: 2.3, dalga: [[J, B], [M, J, B]] }, { d: 0, g: 3.4, dalga: [[Y, J], [B, B, M], [Y, M, B]] }, { d: 0, g: 4.7, dalga: [[M, M, B], [Y, Y], [Y, J, J, B]] }, { d: 0, g: 6.2, dalga: [[J, J, J], ['kaptan']] },
    { d: 1, g: 6.3, dalga: [[KJ, KJ], [KM, KB, KJ]] }, { d: 1, g: 7.1, dalga: [[KB, KB, KM], [G, KJ], [KM, KM, KB]] }, { d: 1, g: 7.4, dalga: [[KJ, KM, KB], [G, KB, KB], [G, KM, KJ]] }, { d: 1, g: 7.5, dalga: [[G, KJ, KJ], [KM, KM, KB, KB], [G, G, KB]] }, { d: 1, g: 7.8, dalga: [[KJ, KM, KB], ['titan']] },
    { d: 2, g: 8.6, dalga: [[GJ, GJ, N], [T, N, GJ]] }, { d: 2, g: 8.7, dalga: [[N, N, GJ], [T, GB, GB], [GJ, GJ, N, GB]] }, { d: 2, g: 8.8, dalga: [[T, GJ, N], [N, N, GB, GB], [T, T, N]] }, { d: 2, g: 9.1, dalga: [[T, T], [GJ, GJ, GJ, N], [T, GJ, GB, N]] }, { d: 2, g: 9.0, dalga: [[T, N, GB], ['ejder']] },
    { d: 3, g: 10.0, dalga: [[LJ, LJ, K], [LY, K, LJ]] }, { d: 3, g: 10.3, dalga: [[LJ, LY, K], [LG, K, K], [LY, LY, LJ]] }, { d: 3, g: 10.3, dalga: [[LG, LJ, K], [LY, LY, K, K], [LG, LG]] }, { d: 3, g: 10.3, dalga: [[LG, LY, K], [LJ, LJ, LJ, K], [LG, LG, K, K]] }, { d: 3, g: 10.2, dalga: [[LG, LY, K], ['magma']] },
    { d: 4, g: 11.5, dalga: [[BJ, BJ, BB], [P, P, P]] }, { d: 4, g: 11.4, dalga: [[P, BJ, BB], [BG, BB, BB], [P, P, BJ, BB]] }, { d: 4, g: 11.3, dalga: [[BG, P, BB], [P, P, P, P], [BG, BG, BB]] }, { d: 4, g: 11.9, dalga: [[BG, BG], [BJ, BJ, BB, BB], [BG, P, P, BB]] }, { d: 4, g: 11.9, dalga: [[BG, P, BB], ['yeti']] },
    { d: 5, g: 13.2, dalga: [[GM, GM, NB], [S, HY, GM]] }, { d: 5, g: 13.2, dalga: [[S, NB, NB], [GM, GM, HY, HY], [S, S]] }, { d: 5, g: 13.1, dalga: [[S, GM, HY], [S, HY, HY, NB], [S, S, NB]] }, { d: 5, g: 13.2, dalga: [[S, S, HY], [GM, GM, NB, NB], [S, S, HY, HY]] }, { d: 5, g: 13.2, dalga: [[S, S, HY], ['kral']] },
  ];
  /* Zor mod: aynı 30 bölüm bir kez daha (BOLUM'da 31-60). Düşman çok güçlüdür, her dünyanın kendi kuralı vardır (v kuralın değeri, bossta yarısı) ve boss iki yardımcıyla gelir. */
  const NORMAL = BOLUM.length, KURAL = [
    { k: 'hizli', v: .3, ad: 'Swift', ikon: 'cizme', acik: 'Enemies attack 30% faster.', ipucu: 'They are fast! Freeze, stun or blind them to win time.' }, { k: 'kalkanli', v: .35, ad: 'Shielded', ikon: 'kalkan', acik: 'Enemies start with a shield.', ipucu: 'Fusions break those shields quickly.' }, { k: 'ofke', v: .25, ad: 'Revenge', ikon: 'kilic', acik: 'When one falls, the others hit 25% harder.', ipucu: 'Use powers that hit every enemy, so they fall together.' },
    { k: 'yakan', v: .15, ad: 'Burning', ikon: 'ates', acik: 'Enemy hits set your heroes on fire.', ipucu: 'A healer or a shield helps against the fire.' }, { k: 'iyilesen', v: .02, ad: 'Healing', ikon: 'kalp', acik: 'Enemies keep healing. Freeze or stun them!', ipucu: 'Frozen or stunned enemies do not heal.' }, { k: 'dirilen', v: .4, ad: 'Undead', ikon: 'kafa', acik: 'Enemies get back up once.', ipucu: 'Save a power for the moment they get back up.' },
  ], ZOR = [40, 31, 26, 23.2, 20.5, 29, 24.5, 21.8, 21, 19.8, 26.5, 23.2, 21.2, 21.6, 16.5, 26.3, 22.2, 19.2, 18.9, 17.3, 26.2, 23.2, 20.6, 22.6, 18.8, 23.2, 20.4, 18.8, 17.9, 17.2];
  BOLUM.push(...BOLUM.map((b, i) => ({ d: b.d, g: ZOR[i], zor: true, kural: KURAL[b.d], dalga: b.dalga.map(L => { const w = DUNYA[b.d]; return L[0] === w.boss ? [w.dus[0], w.dus[1], w.boss] : L; }) })));
  const AYAR = {
    basla: { elmas: 200, altin: 100, takim: ['can', 'mert'] }, cekme: 100, yeniPay: .35, takimPay: .5, surum: 3, hediye: 300, haber: 'New: Mega Fusion, tower bonuses and Hard mode!', enCok: { lv: 30, yil: 6 },
    lvBedel: lv => Math.round(28 * Math.pow(lv, 1.32)), odul: (n, ilk, yil) => ({ altin: Math.round((55 + n * 28) * (ilk ? 1.6 : 1)), elmas: (ilk ? n > NORMAL ? 100 : 60 : 0) + (yil === 3 ? 5 : 0) }), fuzyonOdul: 30, 
    /* Mega Fusion. ac: bu kadar bölüm geçilince açılır, dol: göstergeyi dolduran puan (füzyon 1, Perfect füzyon 2), odul: her yeni Mega için elmas */
    mega: { ac: 5, dol: 4, odul: 50 }, sandik: { dk: 3, enFazlaSaat: 8 },
    /* Aynı bölümde üst üste yenilene yardım: her yenilgide takımın vuruşu ve canı biraz artar, kazanınca sıfırlanır */
    yardim: { adim: .08, en: .56 },
    /* Bitmeyen mod: her dalgada düşman "art" katı güçlenir, 5 dalgada bir boss gelir. odul: geçilen dalga sayısına göre altın; tas: her 5 yeni rekor dalgasına elmas */
    kule: { ac: 10, g: 4, art: 1.1, artV: 1.09, iyi: .3, dalga: 100, tas: 10, odul: n => Math.round(35 * n + 5 * n * n) },
    /* Günlük hediye (yedi günlük döngü) ve görevler. altin: oyuncunun geldiği bölümün ödülünün katı. Her gün üç gruptan birer görev gelir; ac: bu kadar bölüm geçilince açılır */
    gunluk: {
      hediye: [{ altin: 3 }, { elmas: 40 }, { altin: 5 }, { elmas: 60 }, { altin: 8 }, { elmas: 80 }, { elmas: 200 }], odul: { elmas: 20 }, bonus: { elmas: 40, altin: 3 },
      gorev: [
        [{ k: 'kazan', n: 3, ad: 'Win 3 battles' }, { k: 'yildiz', n: 2, ad: 'Get 3 stars 2 times' }, { k: 'boss', n: 1, ac: 5, ad: 'Defeat a boss' }],
        [{ k: 'fuzyon', n: 10, ad: 'Make 10 fusions' }, { k: 'tam', n: 5, ad: 'Land 5 Perfects' }, { k: 'zayif', n: 30, ad: 'Hit 30 weak spots' }, { k: 'guc', n: 20, ad: 'Use 20 powers' }, { k: 'mega', n: 2, ac: 6, ad: 'Make 2 Mega Fusions' }],
        [{ k: 'dusman', n: 25, ad: 'Defeat 25 enemies' }, { k: 'seviye', n: 2, ad: 'Level up 2 times' }, { k: 'kule', n: 8, ac: 10, ad: 'Clear 8 tower waves' }],
      ],
    },
    zaaf: 1.5, lvKat: .09, yilKat: .16, parca: y => y * 1,
  };
  /* birles: iki elementte füzyonu, üç elementte Mega'yı verir */
  const ciftId = (...e) => e.sort().join('+'), birles = (...e) => FUZYON[ciftId(...e)] || MEGA[ciftId(...e)] || null;
  return { ELEMENT, NADIR, KADRO, FUZYON, MEGA, BONUS, DUSMAN, DUNYA, BOLUM, NORMAL, KURAL, AYAR, bolumAd: i => i < NORMAL ? `Stage ${i + 1}` : `Hard ${i - NORMAL + 1}`, bul: id => KADRO.find(h => h.id === id), birles, ciftId };
})();
if (typeof module !== 'undefined') module.exports = VERI;
