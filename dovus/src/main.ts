import { AiInput } from './game/ai';
import { FixedClock } from './game/clock';
import { stepFight } from './game/fight';
import { NO_INPUT, type InputSource } from './game/input';
import { createMatch, resetMatch, stepMatch } from './game/match';
import { KeyboardInput, PLAYER_1_KEYS, PLAYER_2_KEYS } from './input/keyboard';
import { loadModel } from './render/models';
import { Stage } from './render/stage';
import { Hud, type Rival } from './ui/hud';

async function start(): Promise<void> {
  const models = await Promise.all([loadModel('kor'), loadModel('poyraz')]);
  const match = createMatch();
  const { fight } = match;
  const container = document.getElementById('game')!;
  const stage = new Stage(container, fight, models);
  const clock = new FixedClock();
  const keyboard2 = new KeyboardInput(window, PLAYER_2_KEYS);
  const players: [InputSource, InputSource] = [new KeyboardInput(window, PLAYER_1_KEYS), keyboard2];

  // Zorluk seçilene kadar dövüşçüler yerinde bekler.
  let playing = false;
  const hud = new Hud(container, (rival: Rival) => {
    players[1] = rival === 'human' ? keyboard2 : new AiInput(fight, 1, rival);
    resetMatch(match);
    playing = true;
  });

  window.addEventListener('keydown', (event) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === 'KeyH') stage.boxes.toggle();
    if (event.code === 'KeyR' && playing) {
      playing = false;
      resetMatch(match);
      hud.openMenu();
    }
  });

  let last = performance.now();
  function frame(now: number): void {
    const seconds = Math.max(0, now - last) / 1000;
    last = now;
    for (let steps = clock.advance(seconds); steps > 0; steps--) {
      const inputs = [players[0].read(), players[1].read()] as const;
      if (playing) stepMatch(match, inputs);
      else stepFight(fight, [NO_INPUT, NO_INPUT]);
      stage.step();
    }
    stage.draw(clock.alpha, seconds);
    hud.update(match);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

const message = document.getElementById('message')!;
start()
  .then(() => (message.textContent = ''))
  .catch((error: unknown) => {
    console.error(error);
    message.textContent = 'Oyun yüklenemedi. Sayfayı yenileyip tekrar dene.';
  });
