import { cuesFor } from './audio/cues';
import { MusicPlayer, type Track } from './audio/music';
import { SoundPlayer } from './audio/player';
import { AiInput } from './game/ai';
import { FixedClock } from './game/clock';
import { stepFight } from './game/fight';
import { combine, NO_INPUT, type InputFrame, type InputSource } from './game/input';
import { TOURNAMENT, type Level, type Pair } from './game/config';
import { createLesson, lessonAt, skipStep, stepLesson } from './game/lesson';
import { createMatch, introduce, introduced, matchWinner, resetMatch, skipEntrance, skipFinale, stepMatch } from './game/match';
import { isWon, nextRival, record } from './game/tournament';
import { KeyboardInput, PLAYER_1_KEYS, PLAYER_2_KEYS } from './input/keyboard';
import type { Start } from './net/lobby';
import { Online, type End } from './net/online';
import { roomServer } from './net/server';
import type { ArenaId } from './render/arena';
import { closeUp, dusk, pace } from './render/cinema';
import { FpsMeter, QUALITY_LEVELS, QualityControl } from './render/quality';
import { Stage, type Focus } from './render/stage';
import { charge, nameOf } from './ui/announce';
import { Coach } from './ui/coach';
import { Hud } from './ui/hud';
import { Menu, type Screen } from './ui/menu';
import { loadProgress, saveProgress } from './ui/progress';
import { HOMES } from './ui/roster';
import { calm, DEFAULTS, LEVEL_NAMES, loadSettings, saveSettings, type Rival } from './ui/settings';
import { TouchControls } from './ui/touchControls';

const FOCUS: Record<Screen, Focus | null> = {
  home: 'home', you: 'left', rival: 'right', arena: 'place', result: 'fight', fight: 'fight',
  entrant: 'left', ladder: 'right', trophy: 'left', learned: 'fight',
  online: 'home', join: 'home', room: 'home', parted: 'home', lobby: 'left', place: 'place',
  // Kamera olduğu yerde kalır.
  pause: null, settings: null, moves: null, quit: null,
};

const MUSIC: Record<Screen, Track | null> = {
  home: 'menu', you: 'menu', rival: 'menu', arena: 'menu', fight: 'fight',
  entrant: 'menu', ladder: 'menu', trophy: 'menu', learned: 'menu',
  online: 'menu', join: 'menu', room: 'menu', parted: 'menu', lobby: 'menu', place: 'menu',
  // Çalan müzik sürer.
  result: null, pause: null, settings: null, moves: null, quit: null,
};

/** Seçim ekranında ve kupada sevinen dövüşçü. */
const CHEER: Partial<Record<Screen, 0 | 1>> = { you: 0, entrant: 0, trophy: 0, rival: 1, ladder: 1 };
/** Açılınca maçın bırakıldığı, dövüşçülerin yerine döndüğü ekranlar. */
const RESTING: readonly Screen[] = ['home', 'you', 'entrant', 'ladder', 'trophy', 'learned', 'online', 'parted', 'lobby'];
/** Öğretici, "Dövüş!" yazısı geçmiş bir raundun ortasında başlar. */
const LESSON_START = 60;

const message = document.getElementById('message')!;
const container = document.getElementById('game')!;

const settings = loadSettings(DEFAULTS);
const progress = loadProgress();
const match = createMatch(settings.pair);
const { fight } = match;
const stage = new Stage(container, fight);
const clock = new FixedClock();
const quality = new QualityControl();
const fps = new FpsMeter();
const sounds = new SoundPlayer();
const music = new MusicPlayer();
// Oyun sesleri beklemez; ses yüklenemezse sessiz oynanır.
sounds.load().catch((error: unknown) => console.warn('Sesler yüklenemedi', error));

const touch = new TouchControls(document.body);
const keyboard2 = new KeyboardInput(window, PLAYER_2_KEYS);
const player1 = combine(new KeyboardInput(window, PLAYER_1_KEYS), touch.input);
let player2: InputSource = keyboard2;
let rival: Rival = settings.level;
/** Oynanan: seçilen maç, turnuva maçı, öğretici veya internetten maç. */
let mode: 'match' | 'tournament' | 'lesson' | 'online' = 'match';
let lesson = createLesson();
/** Arkadaşla açılan oda. */
let online: Online | null = null;
const server = roomServer();
/** Duraklatılınca, ayarlara veya hareketlere bakılsa da, dövüş olduğu yerde bekler. */
let paused = false;

const hud = new Hud(container);
const menu = new Menu(container, settings, progress, {
  onScreen(screen) {
    if (screen === 'home' || screen === 'online') leave();
    if (screen === 'pause') {
      paused = true;
      menu.playing = match.characters[0];
    } else if (screen !== 'settings' && screen !== 'moves') paused = false;
    if (screen === 'ladder' || screen === 'trophy') mode = 'tournament';
    else if (screen === 'lobby') mode = 'online';
    else if (['home', 'you', 'entrant', 'online', 'parted'].includes(screen)) mode = 'match';
    if (screen === 'lobby') online!.rest();
    // Maçtan çıkılınca dövüşçüler başlangıç yerine döner.
    if (RESTING.includes(screen)) {
      resetMatch(match, lineup().pair);
      show().catch(failed);
    }
    container.classList.toggle('lesson', mode === 'lesson');
    stage.covered = touch.covered();
    const guest = screen === 'lobby' && online!.seat === 1;
    stage.focus = guest ? 'right' : (FOCUS[screen] ?? stage.focus);
    // Ayarlarda müzik çalar ki sesi ayarlanırken duyulsun.
    music.paused = screen === 'pause';
    if (MUSIC[screen]) music.play(MUSIC[screen]);
    stage.cheer(screen === 'lobby' ? online!.seat : (CHEER[screen] ?? null));
  },
  onChange() {
    saveSettings(settings);
    applySettings();
    if (!paused && String(match.characters) !== String(lineup().pair)) resetMatch(match, lineup().pair);
    show().catch(failed);
  },
  onStart(chosen) {
    mode = 'match';
    rival = chosen;
    begin();
  },
  onEnter: () => saveProgress(progress),
  onTournament() {
    mode = 'tournament';
    begin();
  },
  onLesson() {
    mode = 'lesson';
    begin();
  },
  onRestart: begin,
  onResume() {
    menu.show('fight');
    clearInputs();
  },
}, {
  onHost: () => meet(null),
  onJoin: meet,
  onPick(id) {
    online?.lobby?.pick(id);
    roomChanged();
  },
  onDress(outfit) {
    const { lobby } = online!;
    settings.outfits = { ...settings.outfits, [lobby!.mine.pick]: outfit };
    saveSettings(settings);
    lobby!.dress(outfit);
    roomChanged();
  },
  onPlace(arena) {
    online?.lobby?.place(arena);
    roomChanged();
  },
  onReady(ready) {
    online?.lobby?.setReady(ready);
    menu.refresh();
  },
  onLeave: () => menu.show('home'),
}, server !== null);

const coach = new Coach(container, () => skipStep(lesson, fight), () => menu.show('home'));

interface Lineup {
  pair: Pair;
  arena: ArenaId;
  outfits: readonly [number, number];
}

/** Sahnede olması gerekenler: turnuvada sıradaki rakip kendi yerinde, odada iki arkadaşın seçtikleri, yoksa seçilenler. */
function lineup(): Lineup {
  const { tournament } = progress;
  if (mode === 'online' && online?.lobby) return online.lobby;
  const dressed = (pair: Pair, arena: ArenaId): Lineup => ({ pair, arena, outfits: [settings.outfits[pair[0]], settings.outfits[pair[1]]] });
  if (mode !== 'tournament' || !tournament) return dressed(settings.pair, settings.arena);
  const { id } = nextRival(tournament);
  return dressed([tournament.fighter, id], HOMES[id]);
}

function applySettings(): void {
  sounds.volume = settings.volume;
  music.volume = settings.music;
  const moves = settings.camera && !calm.matches;
  stage.cameraMoves = moves;
  container.classList.toggle('still', !moves);
  touch.stick = settings.move === 'stick';
  stage.boxes.root.visible = settings.boxes;
  if (!settings.fps) hud.showFps(null);
  stage.setQuality(settings.picture === 'light' ? QUALITY_LEVELS.length - 1 : quality.level);
}

/** Seçilen yeri ve dövüşçüleri sahneye getirir. */
async function show({ pair, arena, outfits }: Lineup = lineup()): Promise<void> {
  await Promise.all([stage.setArena(arena), ...([0, 1] as const).map((side) => stage.setFighter(side, pair[side], outfits[side]))]);
}

function failed(error: unknown): void {
  console.error(error);
  message.textContent = 'Yüklenemedi. İnternetini kontrol edip tekrar dene.';
  setTimeout(() => (message.textContent = ''), 4000);
}

function begin(): void {
  load(lineup(), mode === 'lesson' ? beginLesson : beginMatch);
}

/** Dövüşçüleri ve yeri yükler, sonra maçı `start` ile başlatır. */
function load(wanted: Lineup, start: () => void): void {
  const loading = setTimeout(() => (message.textContent = 'Yükleniyor…'), 150);
  show(wanted)
    .then(() => {
      clearTimeout(loading);
      message.textContent = '';
      resetMatch(match, wanted.pair);
      start();
      menu.show('fight');
      clearInputs();
    })
    .catch((error: unknown) => {
      clearTimeout(loading);
      failed(error);
    });
}

/** Oda kurar veya koda katılır. */
function meet(code: string | null): void {
  leave();
  online = new Online(server!, code, settings, { onChange: roomChanged, onStart: beginOnline, onEnd: roomEnded });
  menu.friend = online;
  if (code === null) menu.show('room');
}

function leave(): void {
  online?.close();
  online = null;
}

/** Arkadaş geldi, bir şey seçti veya bağlantısı değişti. */
function roomChanged(): void {
  if (!online || online.end) return;
  const { lobby, met, seat } = online;
  const waiting = menu.screen === 'room' || menu.screen === 'join';
  if (waiting && lobby && (met || seat === 1)) return menu.show('lobby');
  menu.refresh();
  if (menu.screen !== 'lobby' && menu.screen !== 'place') return;
  if (String(match.characters) !== String(lineup().pair)) resetMatch(match, lineup().pair);
  show().catch(failed);
}

function beginOnline(start: Start): void {
  const room = online;
  load(start, () => {
    introduce(match);
    match.finishers = [true, true];
    mode = 'online';
    room!.play(match, start);
    hud.begin(match, 'Arkadaşın', room!.seat);
  });
}

function roomEnded(end: End): void {
  // Yanlış kod, kodun yazıldığı ekranda söylenir.
  if (menu.screen === 'join') return menu.refresh();
  if (online?.wins && menu.screen !== 'lobby' && menu.screen !== 'place') {
    if (menu.screen === 'result') return menu.refresh();
    return showOnlineResult(online.wins);
  }
  console.info('Oda bitti:', end);
  menu.show('parted');
}

function showOnlineResult(wins: readonly [number, number]): void {
  const winner = wins[0] > wins[1] ? 0 : 1;
  menu.showResult(winner === online!.seat ? 'Kazandın!' : 'Kaybettin', `${nameOf(match, winner)} maçı ${wins[winner]}-${wins[1 - winner]} aldı.`, 'online');
}

function beginMatch(): void {
  introduce(match);
  const { tournament } = progress;
  const cup = mode === 'tournament' && tournament ? tournament : null;
  const level: Level | 'human' = cup ? nextRival(cup).level : rival;
  match.finishers = [true, level === 'human'];
  player2 = level === 'human' ? keyboard2 : new AiInput(fight, 1, level);
  hud.begin(match, cup ? `Turnuva ${cup.beaten + 1}/${TOURNAMENT.length}` : level === 'human' ? '' : LEVEL_NAMES[level]);
}

/** Öğreticide raunt, süre ve tanıtım yoktur; dövüş hep sürer. */
function beginLesson(): void {
  lesson = createLesson();
  match.phase = 'fight';
  match.phaseFrame = LESSON_START;
  hud.begin(match, '');
}

/** Öğreticinin bir adımı. Bitince son ekran açılır. */
function teach(input: InputFrame): void {
  if (stepLesson(lesson, fight, input)) sounds.play({ sound: 'bloom', volume: 0.7, pan: 0 });
  if (lessonAt(lesson) === null) menu.show('learned');
}

/** Menüde basılan tuş dövüşe vuruş olarak geçmesin. */
function clearInputs(): void {
  touch.input.clear();
  player1.read();
  keyboard2.read();
}

/** İnternetten maç duraklamaz; yalnızca çıkmak sorulur. */
function pause(): void {
  if (menu.screen === 'fight') menu.show(mode === 'online' ? 'quit' : 'pause');
}

/** Geri tuşu. Ana menüdeyken false döner; uygulama kapanabilir. */
function goBack(): boolean {
  if (menu.screen !== 'fight') return menu.goBack();
  pause();
  return true;
}

document.getElementById('pause')!.addEventListener('click', pause);
window.addEventListener('keydown', (event) => {
  if (event.code !== 'Escape' || event.repeat) return;
  event.preventDefault();
  goBack();
});
// Telefon çalınca veya başka uygulamaya geçince maç beklesin.
document.addEventListener('visibilitychange', () => document.hidden && mode !== 'online' && pause());
container.addEventListener('click', (event) => {
  if ((event.target as Element).closest('button')) sounds.play({ sound: 'click', volume: 0.4, pan: 0 });
});
// Android uygulamasında telefonun geri tuşu.
if ('Capacitor' in window) import('./android').then(({ onBackButton }) => onBackButton(goBack)).catch(console.warn);

/** Tanıtım ve bitiriş, ekrana dokununca veya bir tuşa basınca geçilir. */
function skip(): void {
  if (paused || menu.screen !== 'fight') return;
  if (mode === 'online') return online!.skipEntrance();
  skipEntrance(match);
  skipFinale(match);
}
window.addEventListener('pointerdown', (event) => {
  if (!(event.target as Element).closest('button')) skip();
});
window.addEventListener('keydown', (event) => {
  if (!event.repeat && event.code !== 'Escape') skip();
});
calm.addEventListener?.('change', applySettings);

let last = performance.now();
function frame(now: number): void {
  const seconds = Math.max(0, now - last) / 1000;
  last = now;
  // Ağır çekimde adımlar seyrekleşir; her adım yine aynı adımdır.
  const remote = mode === 'online' ? online : null;
  const flow = seconds * (paused ? 1 : pace(match)) * (remote?.pace ?? 1);
  const steps = clock.advance(flow);
  const inMatch = ['fight', 'result', 'quit'].includes(menu.screen);
  for (let i = 0; i < steps && !paused; i++) {
    const inputs = [player1.read(), player2.read()] as const;
    if (remote && inMatch) {
      if (!remote.step(menu.screen === 'fight' ? inputs[0] : NO_INPUT)) continue;
    } else if (mode === 'lesson' && menu.screen === 'fight') teach(inputs[0]);
    else if (inMatch) stepMatch(match, menu.screen === 'fight' ? inputs : [NO_INPUT, NO_INPUT]);
    else stepFight(fight, [NO_INPUT, NO_INPUT]);
    stage.introduce(introduced(match));
    stage.step();
    if (!inMatch) continue;
    hud.step(match);
    for (const cue of cuesFor(match)) sounds.play(cue);
  }
  if (remote && inMatch) remote.update();
  const alpha = paused || remote?.waiting ? 1 : clock.alpha;
  stage.draw(alpha, paused ? 0 : seconds, paused ? 0 : flow, closeUp(match, alpha), dusk(match, alpha));
  hud.update(match, menu.screen !== 'fight');
  hud.showWait(remote && inMatch ? remote.secondsLeft : null);
  touch.showCharge(charge(match, remote?.seat ?? 0));
  touch.hint(mode === 'lesson' && menu.screen === 'fight' ? coach.update(lesson, fight) : []);
  if (remote) {
    if (remote.wins && (menu.screen === 'fight' || menu.screen === 'quit')) showOnlineResult(remote.wins);
  } else if (match.phase === 'matchEnd' && menu.screen === 'fight') showResult();

  const measured = fps.add(seconds);
  if (measured !== null && settings.fps) hud.showFps(measured, remote?.road);
  if (quality.add(seconds) && settings.picture === 'auto') stage.setQuality(quality.level);
  requestAnimationFrame(frame);
}

function showResult(): void {
  const winner = matchWinner(match) ?? 0;
  const score = `${match.wins[winner]}-${match.wins[1 - winner]}`;
  const name = nameOf(match, winner);
  if (mode === 'tournament' && progress.tournament) return finishTournamentMatch(winner === 0, `${name} maçı ${score} aldı.`);
  const title = rival === 'human' ? `${name} kazandı!` : winner === 0 ? 'Kazandın!' : 'Kaybettin';
  menu.showResult(title, `${name} maçı ${score} aldı.`, 'match');
}

/** Sonucu hemen kaydeder: oyuncu burada çıksa da kaldığı yerden sürer. */
function finishTournamentMatch(won: boolean, note: string): void {
  const tournament = (progress.tournament = record(progress.tournament!, won));
  saveProgress(progress);
  if (isWon(tournament)) return menu.show('trophy');
  const left = TOURNAMENT.length - tournament.beaten;
  if (won) menu.showResult('Kazandın!', `${note} Kupaya ${left} rakip kaldı.`, 'next');
  else menu.showResult('Kaybettin', `${note} Aynı rakiple yeniden dövüşebilirsin.`, 'again');
}

// Düğmeler telefon dönünce veya ilk dokunuşta yer değiştirir.
const measure = () => (stage.covered = touch.covered());
window.addEventListener('resize', measure);
window.addEventListener('touchstart', () => requestAnimationFrame(measure), { once: true, passive: true });

applySettings();
show()
  .then(() => {
    message.textContent = '';
    menu.show('home');
    requestAnimationFrame(frame);
  })
  .catch((error: unknown) => {
    console.error(error);
    message.textContent = 'Oyun yüklenemedi. Sayfayı yenileyip tekrar dene.';
  });
