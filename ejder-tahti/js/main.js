/**
 * The game itself: screens, turns and what a tap means.
 *
 * Everything the player does goes through `act()`, which runs a rule, saves,
 * and lets the board play back what happened. While that runs the board is
 * locked, so the state can never change under an animation.
 */

import { Audio } from './audio.js';
import { playTurn } from './ai.js';
import { Board } from './board.js';
import { DIFFICULTY, FACTIONS, FACTION_ORDER } from './data.js';
import { loadPack } from './pack.js';
import {
  cityPanel, duelPanel, helpText, icon, tilePanel, tipPanel, unitPanel,
} from './panels.js';
import { shuffle } from './rng.js';
import {
  NOBODY, attack, citiesOf, cityAt, cityById, endTurn, idleUnits, incomeOf, moveUnit,
  newGame, reach, roomOf, targetsOf, train, trainBlock, unitAt, unitById, unitsOf, upgrade,
  upgradeBlock, visibleTo,
} from './rules.js';
import { saves } from './save.js';

const $ = (id) => document.getElementById(id);
const ME = 0;
const RUSH = 6;
const SCREENS = ['home', 'setup', 'help', 'pause', 'over'];

const app = {
  state: null,
  busy: false,
  run: 0, // changes whenever the game on the board does; stale loops check it
  pick: null, // { kind: 'unit' | 'city' | 'tile', id | pos, target?, type? }
  undo: null,
  setup: { faction: 'human', rivals: 2, difficulty: 'normal' },
};

let board;
const audio = new Audio();

// ----------------------------------------------------------------- screens

function show(name) {
  for (const id of SCREENS) $(id).hidden = id !== name;
  $('hud').hidden = !(name === null || name === 'pause' || (name === 'help' && app.state));
  measure();
}

/** Tell the board which part of the screen the panels leave free. */
function measure() {
  if (!board) return;
  const wide = innerWidth >= innerHeight;
  const sheet = SCREENS.map($).find((el) => !el.hidden && !el.classList.contains('cover'));
  const inset = { left: 0, bottom: 0, top: 0 };
  if (sheet) {
    const body = sheet.querySelector('.sheet').getBoundingClientRect();
    if (wide) inset.left = body.right;
    else {
      inset.bottom = innerHeight - body.top;
      inset.top = sheet.querySelector('h1').getBoundingClientRect().bottom;
    }
  } else if (!$('hud').hidden) {
    const dock = $('dock').getBoundingClientRect();
    if (wide) inset.left = dock.right; else inset.bottom = innerHeight - dock.top;
  }
  board.inset = inset;
}

function goHome() {
  app.run += 1;
  app.state = null;
  app.busy = false;
  const saved = saves.loadGame();
  $('btn-continue').hidden = !saved;
  $('btn-new').classList.toggle('dark', !!saved);
  if (saved) $('continue-note').textContent = `${FACTIONS[saved.players[ME].faction].name}, ${saved.turn}. tur`;
  const { won, played, best } = saves.record;
  const quick = Object.entries(best).map(([d, t]) => `${DIFFICULTY[d].name} ${t} tur`).join(', ');
  $('record').textContent = played ? `${played} oyunda ${won} zafer${quick ? `. En hızlısı: ${quick}` : ''}` : '';
  board.show(saved ? saved.players[ME].faction : app.setup.faction);
  show('home');
}

/** Playback speed: rivals move a little quicker than the player does. */
function pace(rival = false) {
  return (saves.settings.fast ? 2.2 : 1) * (rival ? 1.4 : 1);
}

function drawSettings() {
  const names = { sfx: 'Ses', music: 'Müzik', fast: 'Hızlı oynatma' };
  for (const box of document.querySelectorAll('[data-settings]')) {
    box.innerHTML = Object.entries(names).map(([k, name]) =>
      `<button type="button" data-set="${k}" aria-pressed="${saves.settings[k]}">${name}</button>`).join('');
  }
  audio.sfx = saves.settings.sfx;
  audio.music = saves.settings.music;
  board.speed = pace();
}

function drawSetup() {
  const { faction, rivals, difficulty } = app.setup;
  const choice = (list, chosen, attr) => list.map(([value, label]) =>
    `<button type="button" role="radio" data-${attr}="${value}" aria-checked="${value === chosen}">${label}</button>`).join('');
  $('factions').innerHTML = FACTION_ORDER.map((f) =>
    `<button type="button" role="radio" data-faction="${f}" aria-checked="${f === faction}" style="--tone:${FACTIONS[f].color}">${icon('e-' + f)}${FACTIONS[f].people}</button>`).join('');
  $('perk').innerHTML = `<b>${FACTIONS[faction].name}</b>${FACTIONS[faction].perk}`;
  $('rivals').innerHTML = choice([[1, 1], [2, 2], [3, 3]], rivals, 'rivals');
  $('levels').innerHTML = choice(Object.entries(DIFFICULTY).map(([k, d]) => [k, d.name]), difficulty, 'level');
  $('level-note').textContent = DIFFICULTY[difficulty].note;
  board.show(faction);
}

function openHelp(back) {
  const faction = app.state ? app.state.players[ME].faction : app.setup.faction;
  $('help-text').innerHTML = helpText(board.portraits(faction));
  $('btn-help-close').onclick = () => show(back);
  show('help');
  document.querySelector('#help .book').scrollTop = 0;
}

// ------------------------------------------------------------------- toasts

function toast(text, { tone = '', big = false, seconds = 2.2 } = {}) {
  const el = document.createElement('div');
  el.className = big ? 'toast big' : 'toast';
  if (tone) el.style.setProperty('--tone', tone);
  el.textContent = text;
  const box = $('toasts');
  box.append(el);
  while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => el.classList.add('gone'), seconds * 1000);
  setTimeout(() => el.remove(), seconds * 1000 + 320);
  return el;
}

/** News the player should not have to spot on the map. */
function announce(events) {
  const { state } = app;
  for (const e of events) {
    const tone = (pid) => FACTIONS[state.players[pid].faction].color;
    if (e.k === 'capture') {
      const { name } = cityById(state, e.city);
      if (e.by === ME) toast(e.from === NOBODY ? `${name} artık senin` : `${name} fethedildi`, { tone: tone(ME) });
      else if (e.from === ME) toast(`${name} düştü, ${FACTIONS[state.players[e.by].faction].name} aldı`, { tone: tone(e.by), seconds: 3.2 });
    }
    if (e.k === 'fall' && e.pid !== ME) {
      toast(`${FACTIONS[state.players[e.pid].faction].name} yıkıldı`, { tone: tone(e.pid), big: true, seconds: 3 });
    }
  }
}

// ------------------------------------------------------------------- panels

const art = (pid) => board.portraits(app.state.players[pid].faction);

/** One line of advice, picked from what is actually possible right now. */
function advice() {
  const { state } = app;
  if (state.current !== ME) return `${FACTIONS[state.players[state.current].faction].name} oynuyor. Hızlandırmak için haritaya dokun.`;
  const me = state.players[ME];
  const idle = idleUnits(state, ME);
  const mine = citiesOf(state, ME);
  if (state.turn === 1 && unitsOf(state, ME).some((u) => !u.moved)) {
    return 'Piyadene dokun, sonra parlayan altıgenlerden birine yürüt.';
  }
  const canTrain = mine.some((c) => !trainBlock(state, c, 'infantry'));
  if (canTrain && state.turn < 4) return `Şehrine dokun ve asker eğit. ${me.gold} altının var.`;
  if (idle.length) {
    const village = state.cities.some((c) => c.owner === NOBODY && me.seen[c.pos]);
    return village && state.turn < 8
      ? 'Boş köylere gir. Her köy altın ve askerlerin için yer demek.'
      : `${idle.length} birlik emir bekliyor.`;
  }
  if (canTrain) return 'Bir şehrinde yeni asker eğitebilirsin.';
  if (mine.some((c) => !upgradeBlock(state, c))) return 'Altının bir şehri geliştirmeye yetiyor.';
  return 'Yapacak iş kalmadı, turu bitirebilirsin.';
}

function drawPanel() {
  const { state, pick } = app;
  const mine = state.current === ME && !app.busy;
  let html = '';
  if (pick?.kind === 'unit') {
    const unit = unitById(state, pick.id);
    if (pick.target !== undefined) html = duelPanel(state, unit, pick.target, art);
    else {
      let note = '';
      if (unit.owner === ME && mine) {
        const targets = targetsOf(state, unit);
        if (targets.length) note = 'Saldırmak için kırmızı işaretli hedefe dokun.';
        else if (unit.moved) note = 'Bu tur işi bitti.';
        else if (cityAt(state, unit.pos)?.owner === ME) note = 'Şehri açmak için bir daha dokun.';
      }
      html = unitPanel(state, unit, art(unit.owner), note);
    }
  } else if (pick?.kind === 'city') html = cityPanel(state, cityById(state, pick.id), art(ME), pick.type);
  else if (pick?.kind === 'tile') html = tilePanel(state, pick.pos);
  else html = tipPanel(advice());
  $('panel').innerHTML = html;
}

function drawBar() {
  const { state } = app;
  const me = state.players[ME];
  $('gold').textContent = me.gold;
  $('income').textContent = `+${incomeOf(state, ME)}`;
  $('army').textContent = `${unitsOf(state, ME).length}/${roomOf(state, ME)}`;
  $('turn').textContent = `${state.turn}. tur`;
  const mine = state.current === ME;
  const idle = mine ? idleUnits(state, ME).length : 0;
  $('dock').classList.toggle('locked', !mine);
  $('idle').textContent = idle;
  $('btn-next').disabled = !idle || app.busy;
  $('btn-end').disabled = app.busy;
  $('btn-end').classList.toggle('done', mine && !idle && !app.busy);
  $('btn-undo').disabled = !app.undo || app.busy;
}

function refresh() {
  const { state, pick } = app;
  if (!state) return;
  if (pick?.kind === 'unit' && !unitById(state, pick.id)) app.pick = null;
  const marks = {};
  const mine = state.current === ME && !app.busy;
  if (app.pick?.kind === 'unit') {
    const unit = unitById(state, app.pick.id);
    marks.unit = unit.pos;
    if (unit.owner === ME && mine) {
      const vis = visibleTo(state, ME);
      if (app.pick.target === undefined) marks.moves = [...reach(state, unit, vis).keys()];
      marks.targets = app.pick.target === undefined ? targetsOf(state, unit, vis) : [app.pick.target];
    }
  } else if (app.pick?.kind === 'city') marks.city = cityById(state, app.pick.id).pos;
  else if (app.pick?.kind === 'tile') marks.city = app.pick.pos;
  else if (mine) marks.ready = idleUnits(state, ME).map((u) => u.pos);
  board.select(marks);
  drawBar();
  drawPanel();
  measure();
}

// ------------------------------------------------------------------ actions

/** Run one player action and show it. `rule` returns the events. */
async function act(rule, { undoable = false } = {}) {
  if (app.busy || !app.state || app.state.current !== ME) return;
  const { state, run } = app;
  const before = undoable ? JSON.stringify(state) : null;
  const events = rule(state);
  if (!events.length) return;
  const quiet = events.length === 1 && events[0].k === 'move' && !events[0].ambush
    && events[0].reveals.every((r) => !r.length);
  app.undo = quiet ? before : null;
  app.busy = true;
  if (!state.over) saves.storeGame(state);
  if (app.pick) delete app.pick.target;
  if (app.pick?.kind === 'unit' && !unitById(state, app.pick.id)) app.pick = null;
  board.select({});
  drawBar();
  drawPanel();
  announce(events);
  await board.play(events);
  if (app.run !== run) return;
  app.busy = false;
  if (state.over) { finish(); return; }
  // Keep a unit selected only while it still has something to do.
  if (app.pick?.kind === 'unit') {
    const unit = unitById(state, app.pick.id);
    if (!unit || !targetsOf(state, unit).length) app.pick = null;
    else delete app.pick.target;
  }
  refresh();
}

function tap(pos) {
  const { state, pick } = app;
  // A touch while the rivals move means "get on with it".
  if (state && state.current !== ME) { board.speed = RUSH; return; }
  if (!state || app.busy || state.current !== ME || $('hud').hidden || !$('pause').hidden) return;
  audio.play('tap');
  if (pos < 0 || !state.tiles[pos] || !state.players[ME].seen[pos]) { app.pick = null; refresh(); return; }
  const vis = visibleTo(state, ME);
  const unit = vis.has(pos) ? unitAt(state, pos) : null;
  const city = cityAt(state, pos);

  if (pick?.kind === 'unit') {
    const chosen = unitById(state, pick.id);
    if (chosen.owner === ME) {
      if (targetsOf(state, chosen, vis).includes(pos)) {
        if (pick.target === pos) strike();
        else { pick.target = pos; refresh(); }
        return;
      }
      if (pick.target === undefined && reach(state, chosen, vis).has(pos)) {
        act((s) => moveUnit(s, chosen.id, pos), { undoable: true });
        return;
      }
    }
    if (chosen.pos === pos) {
      app.pick = city && pick.target === undefined ? { kind: 'city', id: city.id } : null;
      refresh();
      return;
    }
  }
  const same = (pick?.kind === 'city' && city?.id === pick.id) || (pick?.kind === 'tile' && pick.pos === pos);
  if (same) app.pick = unit && pick.kind === 'city' ? { kind: 'unit', id: unit.id } : null;
  else if (unit) app.pick = { kind: 'unit', id: unit.id };
  else if (city) app.pick = { kind: 'city', id: city.id };
  else app.pick = { kind: 'tile', pos };
  refresh();
  if (app.pick?.kind === 'city') board.follow(pos);
}

function strike() {
  const { id, target } = app.pick;
  act((s) => attack(s, id, target));
}

function nextUnit() {
  const { state, pick } = app;
  if (app.busy || !state || state.current !== ME) return;
  const idle = idleUnits(state, ME);
  if (!idle.length) return;
  const at = pick?.kind === 'unit' ? idle.findIndex((u) => u.id === pick.id) : -1;
  const unit = idle[(at + 1) % idle.length];
  app.pick = { kind: 'unit', id: unit.id };
  refresh();
  board.follow(unit.pos, true);
}

function undo() {
  if (!app.undo || app.busy) return;
  app.state = JSON.parse(app.undo);
  app.undo = null;
  app.pick = null;
  saves.storeGame(app.state);
  board.state = app.state;
  board.sync();
  refresh();
}

/** End the player's turn, then let every rival play theirs. */
async function passTurn() {
  if (app.busy || !app.state || app.state.current !== ME) return;
  const { state, run } = app;
  const alive = () => app.run === run;
  app.busy = true;
  app.pick = null;
  app.undo = null;
  endTurn(state);
  board.speed = pace(true);
  while (state.current !== ME && !state.over) {
    const rival = FACTIONS[state.players[state.current].faction];
    refresh();
    const sign = toast(`${rival.name} oynuyor`, { tone: rival.color, seconds: 60 });
    await board.wait(0.35);
    if (!alive()) return;
    for (const events of playTurn(state)) {
      announce(events);
      await board.play(events);
      if (!alive()) return;
      if (state.over) break;
    }
    sign.remove();
    if (state.over) break;
    const events = endTurn(state);
    if (state.current === ME) {
      board.speed = pace();
      saves.storeGame(state);
      audio.play('turn');
      toast(`${state.turn}. tur, +${events[0].gold} altın`, { seconds: 1.8 });
    }
    await board.play(events);
    if (!alive()) return;
  }
  app.busy = false;
  board.speed = pace();
  if (state.over) finish(); else refresh();
}

// --------------------------------------------------------------- start, end

function begin(state) {
  app.run += 1;
  app.state = state;
  app.busy = false;
  app.pick = null;
  app.undo = null;
  board.speed = pace();
  board.load(state, ME);
  $('toasts').replaceChildren();
  show(null);
  refresh();
  board.distance = board.idealDistance();
}

function startNew() {
  const { faction, rivals, difficulty } = app.setup;
  const seed = Math.floor(Math.random() * 2 ** 31);
  const others = shuffle({ rng: seed }, FACTION_ORDER.filter((f) => f !== faction)).slice(0, rivals);
  const state = newGame({ factions: [faction, ...others], difficulty, seed });
  saves.storeGame(state);
  begin(state);
  toast(FACTIONS[faction].name, { tone: FACTIONS[faction].color, big: true, seconds: 2 });
}

function finish() {
  const { state } = app;
  const won = state.over.winner === ME;
  const me = state.players[ME];
  const best = saves.finish(won, state.difficulty, state.turn);
  saves.storeGame(null);
  const winner = FACTIONS[state.players[state.over.winner].faction];
  $('over-title').textContent = won ? 'Taht senin!' : 'Başkent düştü';
  $('over-text').textContent = won
    ? `${FACTIONS[me.faction].name} ${state.turn} turda bütün rakiplerini yendi.${best ? ` ${DIFFICULTY[state.difficulty].name} zorlukta en hızlı zaferin.` : ''}`
    : `Ejder Tahtı'na giden yolu ${winner.name} kesti. Başkentinde bir savunmacı bırakmak işe yarar.`;
  $('over-stats').innerHTML = [['Tur', state.turn], ['Yok edilen', me.stats.kills], ['Kaybedilen', me.stats.lost], ['Alınan şehir', me.stats.captured]]
    .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  audio.play(won ? 'victory' : 'defeat');
  app.state = null;
  app.pick = null;
  app.run += 1;
  board.show(state.players[state.over.winner].faction);
  show('over');
}

// ----------------------------------------------------------------- controls

function wire() {
  addEventListener('pointerdown', () => audio.wake(), { once: true });
  const on = (id, fn) => $(id).addEventListener('click', () => { audio.play('tap'); fn(); });
  on('btn-continue', () => { const s = saves.loadGame(); if (s) begin(s); });
  on('btn-new', () => { drawSetup(); show('setup'); });
  on('btn-back', goHome);
  on('btn-start', startNew);
  on('btn-help', () => openHelp('home'));
  on('btn-menu', () => show('pause'));
  on('btn-resume', () => show(null));
  on('btn-pause-help', () => openHelp('pause'));
  on('btn-quit', goHome);
  on('btn-over-home', goHome);
  on('btn-over-new', () => { drawSetup(); show('setup'); });
  on('btn-next', nextUnit);
  on('btn-undo', undo);
  on('btn-end', passTurn);

  $('setup').addEventListener('click', (e) => {
    const { faction, rivals, level } = e.target.closest('button')?.dataset ?? {};
    if (faction) app.setup.faction = faction;
    else if (rivals) app.setup.rivals = Number(rivals);
    else if (level) app.setup.difficulty = level;
    else return;
    audio.play('tap');
    drawSetup();
    measure();
  });
  document.addEventListener('click', (e) => {
    const key = e.target.closest('[data-set]')?.dataset.set;
    if (!key) return;
    saves.settings[key] = !saves.settings[key];
    saves.storeSettings();
    drawSettings();
    audio.play('tap');
  });
  $('panel').addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button || app.busy || button.disabled) return;
    const { type, buy } = button.dataset;
    if (type) {
      app.pick.type = app.pick.type === type ? undefined : type;
      audio.play('tap');
      refresh();
    } else if (buy) {
      const { id } = app.pick;
      app.pick = null;
      act((s) => train(s, id, buy));
    } else if ('upgrade' in button.dataset) {
      const { id } = app.pick;
      act((s) => upgrade(s, id));
    } else if ('strike' in button.dataset) strike();
    else if ('cancel' in button.dataset) { delete app.pick.target; refresh(); }
  });

  addEventListener('keydown', (e) => {
    if (!app.state || e.target.closest?.('button') && e.key === 'Enter') return;
    if (e.key === 'Escape') {
      if (!$('pause').hidden) show(null);
      else if (app.pick) { app.pick = null; refresh(); } else if (!$('hud').hidden) show('pause');
      return;
    }
    if (!$('pause').hidden || !$('help').hidden) return;
    if (e.key === 'n' || e.key === 'N') nextUnit();
    else if (e.key === 'u' || e.key === 'U') undo();
    else if (e.key === 'e' || e.key === 'E') passTurn();
    else if (e.key === 'Enter' && app.pick?.target !== undefined) strike();
  });
  addEventListener('resize', () => requestAnimationFrame(measure));
}

async function boot(kept) {
  try {
    await loadPack();
  } catch (err) {
    $('loading').textContent = 'Oyunun modelleri yüklenemedi. Bağlantını kontrol edip sayfayı yenile.';
    return;
  }
  try {
    board = new Board($('view'));
  } catch (err) {
    $('loading').textContent = 'Bu oyun 3B çizim (WebGL) istiyor, ama bu tarayıcı onu açamadı. Başka bir tarayıcıda dene.';
    return;
  }
  board.onTap = tap;
  board.sound = (name) => audio.play(name);
  if (kept?.game) saves.storeGame(kept.game);
  $('loading').hidden = true;
  $('home-buttons').hidden = false;
  drawSettings();
  wire();
  goHome();
  document.fonts?.ready.then(measure);
  window.game = { app, board, saves, begin, tap, passTurn, refresh, nextUnit, act }; // for tests

  // Installed or served normally, the game also works offline.
  if ('serviceWorker' in navigator && window === window.top) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

// Inside a hosted page a new version may replace this one mid-game.
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ game: saves.loadGame() }));
if (hot?.ready) hot.ready(boot); else boot(hot?.data);
