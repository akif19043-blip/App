/**
 * What the panels say. Every function here takes the game state and returns
 * markup built from the rule tables, so the text can never disagree with the
 * rules. Names all come from data.js; nothing typed by a person gets in.
 */

import {
  CITY, FACTIONS, RULES, TERRAIN, UNITS, UNIT_ORDER,
} from './data.js';
import {
  NOBODY, attackOf, cityAt, cityIncome, costOf, forecast, trainBlock, unitAt, upgradeBlock,
  wallsOf,
} from './rules.js';

export const icon = (name) => `<svg aria-hidden="true"><use href="#${name}"/></svg>`;
const num = (n) => String(Math.round(n * 10) / 10).replace('.', ',');
const factionOf = (state, pid) => state.players[pid].faction;
const tone = (state, pid) => (pid === NOBODY ? '#7a6656' : FACTIONS[factionOf(state, pid)].color);

function facts(list) {
  return `<div class="facts">${list.map(([i, text, title]) =>
    `<span title="${title}">${icon(i)}${text}</span>`).join('')}</div>`;
}

export function tipPanel(text) { return `<p class="tip">${text}</p>`; }

export function unitPanel(state, unit, art, note) {
  const spec = UNITS[unit.type];
  const faction = FACTIONS[factionOf(state, unit.owner)];
  return `<div class="who" style="--tone:${faction.color}">
    <img src="${art[unit.type]}" alt="">
    <div><h2>${spec.name}${unit.vet ? icon('i-star') : ''}</h2>
    ${facts([
    ['i-heart', `${unit.hp}/${unit.max}`, 'Can'],
    ['i-sword', num(attackOf(state, unit)), 'Saldırı'],
    ['i-shield', num(spec.def), 'Savunma'],
    ['i-boot', spec.move, 'Hareket'],
    ['i-bow', spec.range, 'Menzil'],
  ])}
    <p class="sub">${unit.owner === 0 ? spec.trait : `${faction.name} · ${spec.trait}`}</p></div></div>
    ${note ? `<p class="sub">${note}</p>` : ''}`;
}

export function tilePanel(state, pos) {
  const tile = state.tiles[pos];
  const land = TERRAIN[tile.t];
  const note = tile.ruin
    ? 'İlk giren birlik altın, eski bir harita ya da kıdem bulur.' : land.note;
  return `<div class="who"><div><h2>${tile.ruin ? 'Harabe' : land.name}</h2><p class="sub">${note}</p></div></div>`;
}

export function cityPanel(state, city, art, chosen) {
  const mine = city.owner === state.current && !state.players[city.owner]?.ai;
  const free = city.owner === NOBODY;
  const crest = free ? 'i-tower' : 'e-' + factionOf(state, city.owner);
  const title = free ? 'Boş köy' : `${city.capital ? 'Başkent' : CITY.titles[city.level]}, ${city.level}. seviye`;
  const head = `<div class="who" style="--tone:${tone(state, city.owner)}">
    <svg class="crest" aria-hidden="true"><use href="#${crest}"/></svg>
    <div><h2>${city.name}</h2>${free ? '' : facts([
    ['i-tower', `${city.hp}/${wallsOf(city)}`, 'Sur'],
    ['i-coin', `+${cityIncome(state, city)}`, 'Tur başına altın'],
  ])}<p class="sub">${title}</p></div></div>`;
  if (free) return `${head}<p class="sub">Bir birliğini içine sokarsan senin olur ve her tur altın verir.</p>`;
  if (!mine) {
    return `${head}<p class="sub">Önce surlarını yık, sonra içine gir.${city.capital && city.founder === city.owner
      ? ' Başkenti düşen krallık yok olur.' : ''}</p>`;
  }

  const cards = UNIT_ORDER.map((type) => {
    const block = trainBlock(state, city, type);
    const locked = city.level < UNITS[type].needs;
    return `<button type="button" data-type="${type}" class="${block ? 'no' : ''}" aria-pressed="${chosen === type}">
      <img src="${art[type]}" alt="">${UNITS[type].name}
      <span>${locked ? icon('i-lock') : icon('i-coin')}${locked ? CITY.titles[UNITS[type].needs] : costOf(state, city.owner, type)}</span></button>`;
  }).join('');

  let deal;
  if (chosen && chosen !== 'upgrade') {
    const spec = UNITS[chosen];
    const block = trainBlock(state, city, chosen);
    deal = `<div class="deal"><div>${facts([
      ['i-heart', spec.hp, 'Can'], ['i-sword', num(spec.atk), 'Saldırı'], ['i-shield', num(spec.def), 'Savunma'],
      ['i-boot', spec.move, 'Hareket'], ['i-bow', spec.range, 'Menzil']])}
      <p class="sub">${spec.trait}</p></div>
      <button type="button" class="plate" data-buy="${chosen}" ${block ? 'disabled' : ''}>${block || 'Eğit'}</button></div>`;
  } else if (city.level < CITY.maxLevel) {
    const block = upgradeBlock(state, city);
    const next = city.level + 1;
    const opens = UNIT_ORDER.filter((t) => UNITS[t].needs === next).map((t) => UNITS[t].name.toLocaleLowerCase('tr'));
    deal = `<div class="deal"><p>${next}. seviye: ${opens.join(' ve ')} açılır, altın ve sur artar, orduya bir yer daha eklenir.</p>
      <button type="button" class="plate" data-upgrade ${block ? 'disabled' : ''}>${icon('i-coin')}${CITY.upgradeCost[city.level]} Geliştir</button></div>`;
  } else deal = '<p class="sub">Bu şehir en üst seviyede.</p>';
  const full = unitAt(state, city.pos) && !chosen
    ? '<p class="sub">Asker eğitmek için önce şehirdeki birliği dışarı çıkar.</p>' : '';
  return `${head}<div class="shop">${cards}</div>${full}${deal}`;
}

export function duelPanel(state, unit, pos, artOf) {
  const plan = forecast(state, unit, pos);
  const victim = unitAt(state, pos);
  const city = cityAt(state, pos);
  const line = (before, loss) => (loss
    ? `<b class="${before - loss <= 0 ? 'dead' : ''}">${before} → ${Math.max(0, before - loss)}</b>` : `<b>${before}</b>`);
  const mine = `<div style="--tone:${tone(state, unit.owner)}"><img src="${artOf(unit.owner)[unit.type]}" alt="">${UNITS[unit.type].name}${line(unit.hp, plan.counter)}</div>`;
  const theirs = victim
    ? `<div style="--tone:${tone(state, victim.owner)}"><img src="${artOf(victim.owner)[victim.type]}" alt="">${UNITS[victim.type].name}${line(victim.hp, plan.damage)}</div>`
    : `<div style="--tone:${tone(state, city.owner)}"><svg class="crest"><use href="#i-tower"/></svg>${city.name} surları${line(city.hp, plan.walls)}</div>`;
  const notes = [];
  if (plan.kills) notes.push(`${UNITS[victim.type].name} yok olur.`);
  if (plan.dies) notes.push('Dikkat, birliğin bu saldırıda ölür.');
  else if (!plan.counter) notes.push('Karşılık yemezsin.');
  if (victim && plan.walls) notes.push(`Surlar ${plan.walls} hasarı üstlenir.`);
  if (!victim && city.hp - plan.walls <= 0) notes.push('Sur yıkılır, şehre girilebilir.');
  if (plan.splash.length) notes.push(`Çevredeki ${plan.splash.length} birlik daha hasar alır.`);
  return `<div class="duel">${mine}<span class="vs">karşı</span>${theirs}</div>
    <p class="verdict">${notes.join(' ')}</p>
    <div class="pair"><button type="button" class="plate dark" data-cancel>Vazgeç</button>
    <button type="button" class="plate war" data-strike>Saldır</button></div>`;
}

export function helpText(art) {
  const percent = (n) => Math.round((n - 1) * 100);
  return `
  <div><h3>Amaç</h3><p>Rakiplerin başkentlerini ele geçir. Başkenti düşen krallık yok olur, seninki düşerse oyun biter.</p></div>
  <div><h3>Bir tur</h3><p>Her birlik bir kez yürür ve bir kez saldırır. Saldırdıktan sonra yürüyemez. Düşmanın yanına gelen kara birliği orada durur. Bir tur hiç kıpırdamayan birlik kendi toprağında ${RULES.healHome}, dışarıda ${RULES.healAway} can yeniler.</p></div>
  <div><h3>Savaş</h3><p>Zar yok. Saldırmadan önce iki tarafın kaç can kaybedeceğini görürsün ve aynen o olur. Yaralı birlik daha zayıf vurur. ${RULES.veteranKills} düşman yok eden birlik kıdemli olur: canı dolar, ${RULES.veteranHp} can ve biraz saldırı kazanır.</p></div>
  <div><h3>Şehirler</h3><p>Boş köye giren birlik onu alır. Düşman şehrinin önce surlarını yıkmak gerekir. Surlar, içerideki birliğin yiyeceği hasarın yarısını üstlenir. Şehir geliştikçe altını, suru ve besleyebildiği asker sayısı artar.</p></div>
  <div><h3>Birlikler</h3><ul>${UNIT_ORDER.map((t) => `<li><img src="${art[t]}" alt=""><span><b>${UNITS[t].name}</b>, ${UNITS[t].cost} altın${UNITS[t].needs > 1 ? `, ${CITY.titles[UNITS[t].needs].toLocaleLowerCase('tr')} ister` : ''}. ${UNITS[t].trait}</span></li>`).join('')}</ul></div>
  <div><h3>Arazi</h3><ul>
    <li><i style="--tone:#8fc04c"></i><span><b>Ova.</b> ${TERRAIN.plain.note}</span></li>
    <li><i style="--tone:#4b8a3f"></i><span><b>Orman.</b> Savunma +%${percent(TERRAIN.forest.defense)}, ama yavaşlatır.</span></li>
    <li><i style="--tone:#a89a86"></i><span><b>Dağ.</b> Savunma +%${percent(TERRAIN.mountain.defense)}, görüş +1. Şövalye çıkamaz.</span></li>
    <li><i style="--tone:#2f93c4"></i><span><b>Su.</b> ${TERRAIN.water.note}</span></li></ul></div>
  <div><h3>Harabeler</h3><p>İlk giren birlik ${RULES.ruinGold} altın, eski bir harita ya da kıdem bulur.</p></div>
  <div><h3>Kumanda</h3><p>Haritayı parmağınla sürükle, iki parmakla yaklaş ya da uzaklaş. Şehirde duran birliğe bir daha dokunursan şehir açılır. Yeni bir yer açığa çıkarmayan yürüyüşü geri alabilirsin.</p></div>`;
}
