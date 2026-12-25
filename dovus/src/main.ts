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
  // Kamera olduğu yerde kalır.
  pause: null, settings: null,
};

const MUSIC: Record<Screen, Track | null> = {
  home: 'menu', you: 'menu', rival: 'menu', arena: 'menu', fight: 'fight',
  entrant: 'menu', ladder: 'menu', trophy: 'menu', learned: 'menu',
  // Çalan müzik sürer.
  result: null, pause: null, settings: null,
};

/** Seçim ekranında ve kupada sevinen dövüşçü. */
const CHEER: Partial<Record<Screen, 0 | 1>> = { you: 0, entrant: 0, trophy: 0, rival: 1, ladder: 1 };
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
/** Oynanan: seçilen maç, turnuva maçı veya öğretici. */
let mode: 'match' | 'tournament' | 'lesson' = 'match';
let lesson = createLesson();
/** Duraklatılınca, ayarlara girilse de, dövüş olduğu yerde bekler. */
let paused = false;

const hud = new Hud(container);
const menu = new Menu(container, settings, progress, {
  onScreen(screen) {
    if (screen === 'pause') paused = true;
    else if (screen !== 'settings') paused = false;
    if (screen === 'ladder' || screen === 'trophy') mode = 'tournament';
    else if (screen === 'home' || screen === 'you' || screen === 'entrant') mode = 'match';
    // Maçtan çıkılınca dövüşçüler başlangıç yerine döner.
    if (['home', 'you', 'entrant', 'ladder', 'trophy', 'learned'].includes(screen)) {
      resetMatch(match, lineup().pair);
      show().catch(failed);
    }
    container.classList.toggle('lesson', mode === 'lesson');
    stage.covered = touch.covered();
    stage.focus = FOCUS[screen] ?? stage.focus;
    // Ayarlarda müzik çalar ki sesi ayarlanırken duyulsun.
    music.paused = screen === 'pause';
    if (MUSIC[screen]) music.play(MUSIC[screen]);
    stage.cheer(CHEER[screen] ?? null);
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
});

const coach = new Coach(container, () => skipStep(lesson, fight), () => menu.show('home'));

/** Sahnede olması gerekenler: turnuvada sıradaki rakip kendi yerinde, yoksa seçilenler. */
function lineup(): { pair: Pair; arena: ArenaId } {
  const { tournament } = progress;
  if (mode !== 'tournament' || !tournament) return settings;
  const { id } = nextRival(tournament);
  return { pair: [tournament.fighter, id], arena: HOMES[id] };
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
async function show(): Promise<void> {
  const { pair, arena } = lineup();
  const { outfits } = settings;
  await Promise.all([stage.setArena(arena), ...([0, 1] as const).map((side) => stage.setFighter(side, pair[side], outfits[pair[side]]))]);
}

function failed(error: unknown): void {
  console.error(error);
  message.textContent = 'Yüklenemedi. İnternetini kontrol edip tekrar dene.';
  setTimeout(() => (message.textContent = ''), 4000);
}

function begin(): void {
  const loading = setTimeout(() => (message.textContent = 'Yükleniyor…'), 150);
  show()
    .then(() => {
      clearTimeout(loading);
      message.textContent = '';
      resetMatch(match, lineup().pair);
      if (mode === 'lesson') beginLesson();
      else beginMatch();
      menu.show('fight');
      clearInputs();
    })
    .catch((error: unknown) => {
      clearTimeout(loading);
      failed(error);
    });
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

function pause(): void {
  if (menu.screen === 'fight') menu.show('pause');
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
document.addEventListener('visibilitychange', () => document.hidden && pause());
container.addEventListener('click', (event) => {
  if ((event.target as Element).closest('button')) sounds.play({ sound: 'click', volume: 0.4, pan: 0 });
});
// Android uygulamasında telefonun geri tuşu.
if ('Capacitor' in window) import('./android').then(({ onBackButton }) => onBackButton(goBack)).catch(console.warn);

/** Tanıtım ve bitiriş, ekrana dokununca veya bir tuşa basınca geçilir. */
function skip(): void {
  if (paused || menu.screen !== 'fight') return;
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
  const flow = seconds * (paused ? 1 : pace(match));
  const steps = clock.advance(flow);
  const inMatch = menu.screen === 'fight' || menu.screen === 'result';
  for (let i = 0; i < steps && !paused; i++) {
    const inputs = [player1.read(), player2.read()] as const;
    if (mode === 'lesson' && menu.screen === 'fight') teach(inputs[0]);
    else if (inMatch) stepMatch(match, menu.screen === 'fight' ? inputs : [NO_INPUT, NO_INPUT]);
    else stepFight(fight, [NO_INPUT, NO_INPUT]);
    stage.introduce(introduced(match));
    stage.step();
    if (!inMatch) continue;
    hud.step(match);
    for (const cue of cuesFor(match)) sounds.play(cue);
  }
  const alpha = paused ? 1 : clock.alpha;
  stage.draw(alpha, paused ? 0 : seconds, paused ? 0 : flow, closeUp(match, alpha), dusk(match, alpha));
  hud.update(match, menu.screen !== 'fight');
  touch.showCharge(charge(match, 0));
  touch.hint(mode === 'lesson' && menu.screen === 'fight' ? coach.update(lesson, fight) : []);
  if (match.phase === 'matchEnd' && menu.screen === 'fight') showResult();

  const measured = fps.add(seconds);
  if (measured !== null && settings.fps) hud.showFps(measured);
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
