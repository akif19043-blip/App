import { cuesFor } from './audio/cues';
import { MusicPlayer, type Track } from './audio/music';
import { SoundPlayer } from './audio/player';
import { AiInput } from './game/ai';
import { FixedClock } from './game/clock';
import { stepFight } from './game/fight';
import { combine, NO_INPUT, type InputSource } from './game/input';
import { createMatch, introduce, introduced, matchWinner, resetMatch, skipEntrance, skipFinale, stepMatch } from './game/match';
import { KeyboardInput, PLAYER_1_KEYS, PLAYER_2_KEYS } from './input/keyboard';
import { closeUp, dusk, pace } from './render/cinema';
import { FpsMeter, QUALITY_LEVELS, QualityControl } from './render/quality';
import { Stage, type Focus } from './render/stage';
import { charge, nameOf } from './ui/announce';
import { Hud } from './ui/hud';
import { Menu, type Screen } from './ui/menu';
import { calm, DEFAULTS, LEVELS, loadSettings, saveSettings, type Rival } from './ui/settings';
import { TouchControls } from './ui/touchControls';

const FOCUS: Record<Screen, Focus | null> = {
  home: 'home', you: 'left', rival: 'right', arena: 'place', result: 'fight', fight: 'fight',
  // Kamera olduğu yerde kalır.
  pause: null, settings: null,
};

const MUSIC: Record<Screen, Track | null> = {
  home: 'menu', you: 'menu', rival: 'menu', arena: 'menu', fight: 'fight',
  // Çalan müzik sürer.
  result: null, pause: null, settings: null,
};

const message = document.getElementById('message')!;
const container = document.getElementById('game')!;

const settings = loadSettings(DEFAULTS);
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
/** Duraklatılınca, ayarlara girilse de, dövüş olduğu yerde bekler. */
let paused = false;

const hud = new Hud(container);
const menu = new Menu(container, settings, {
  onScreen(screen) {
    if (screen === 'pause') paused = true;
    else if (screen !== 'settings') paused = false;
    // Maçtan çıkılınca dövüşçüler başlangıç yerine döner.
    if (screen === 'home' || screen === 'you') resetMatch(match, settings.pair);
    stage.focus = FOCUS[screen] ?? stage.focus;
    // Ayarlarda müzik çalar ki sesi ayarlanırken duyulsun.
    music.paused = screen === 'pause';
    if (MUSIC[screen]) music.play(MUSIC[screen]);
    stage.cheer(screen === 'you' ? 0 : screen === 'rival' ? 1 : null);
  },
  onChange() {
    saveSettings(settings);
    applySettings();
    if (!paused && match.characters !== settings.pair) resetMatch(match, settings.pair);
    show().catch(failed);
  },
  onStart(chosen) {
    rival = chosen;
    begin();
  },
  onRestart: begin,
  onResume() {
    menu.show('fight');
    clearInputs();
  },
});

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
  const { pair, outfits, arena } = settings;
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
      resetMatch(match, settings.pair);
      introduce(match);
      match.finishers = [true, rival === 'human'];
      player2 = rival === 'human' ? keyboard2 : new AiInput(fight, 1, rival);
      hud.begin(match, LEVELS.find(([id]) => id === rival)?.[1] ?? '');
      menu.show('fight');
      clearInputs();
    })
    .catch((error: unknown) => {
      clearTimeout(loading);
      failed(error);
    });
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
    if (inMatch) stepMatch(match, menu.screen === 'fight' ? inputs : [NO_INPUT, NO_INPUT]);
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
  const title = rival === 'human' ? `${name} kazandı!` : winner === 0 ? 'Kazandın!' : 'Kaybettin';
  menu.showResult(title, `${name} maçı ${score} aldı.`);
}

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
