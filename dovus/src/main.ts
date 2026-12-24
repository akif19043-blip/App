import { FixedClock } from './game/clock';
import { createFight, stepFight } from './game/fight';
import type { InputSource } from './game/input';
import { KeyboardInput, PLAYER_1_KEYS, PLAYER_2_KEYS } from './input/keyboard';
import { loadModel } from './render/models';
import { Stage } from './render/stage';

async function start(): Promise<void> {
  const models = await Promise.all([loadModel('kor'), loadModel('poyraz')]);
  const fight = createFight();
  const stage = new Stage(document.getElementById('game')!, fight, models);
  const clock = new FixedClock();
  const players: [InputSource, InputSource] = [
    new KeyboardInput(window, PLAYER_1_KEYS),
    new KeyboardInput(window, PLAYER_2_KEYS),
  ];

  window.addEventListener('keydown', (event) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === 'KeyH') stage.boxes.toggle();
    if (event.code === 'KeyR') Object.assign(fight, createFight());
  });

  let last = performance.now();
  function frame(now: number): void {
    const seconds = Math.max(0, now - last) / 1000;
    last = now;
    for (let steps = clock.advance(seconds); steps > 0; steps--) {
      stepFight(fight, [players[0].read(), players[1].read()]);
      stage.step();
    }
    stage.draw(clock.alpha, seconds);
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
