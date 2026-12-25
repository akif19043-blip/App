import { describe, expect, it } from 'vitest';
import { ATTACKS, BODY, DASH } from '../src/game/config';
import type { Fight } from '../src/game/fight';
import type { Button } from '../src/game/input';
import { fightAt, run } from './helpers';

/** Aynı yöne iki kez basar: basılı, boş, basılı. */
function tapTwice(fight: Fight, button: Button, pause = 4, between: Button[] = []): void {
  run(fight, 3, [button]);
  run(fight, pause, between);
  run(fight, 1, [button]);
}

describe('atılma', () => {
  it.each([['right', 'dash', DASH.forward], ['left', 'backdash', DASH.back]] as const)('%s yönüne iki kez basınca %s', (button, state, { frames, distance }) => {
    const fight = fightAt(6);
    const [me] = fight.fighters;
    tapTwice(fight, button);
    expect(me.state).toBe(state);
    const from = me.x - me.vx;
    run(fight, frames - 1);
    expect(me.state).toBe(state);
    expect(Math.abs(me.x - from)).toBeCloseTo(distance, 5);
    run(fight, 1);
    expect(me.state).toBe('idle');
  });

  it('yürümekten çok daha hızlıdır; basılı tutulursa ardından yürür', () => {
    const fight = fightAt(6);
    const [me] = fight.fighters;
    tapTwice(fight, 'right');
    run(fight, DASH.forward.frames, ['right']);
    expect(me.state).toBe('walk');
    expect(DASH.forward.distance / DASH.forward.frames).toBeGreaterThan(0.045 * 1.5);
  });

  it.each<[string, (fight: Fight) => void]>([
    ['bir kez basınca', (fight) => run(fight, 10, ['right'])],
    ['iki basış arası uzunsa', (fight) => tapTwice(fight, 'right', DASH.window + 1)],
    ['araya başka tuş girerse', (fight) => tapTwice(fight, 'right', 4, ['block'])],
    ['önce öbür yöne basılırsa', (fight) => { run(fight, 3, ['left']); run(fight, 2); run(fight, 1, ['right']); }],
  ])('%s atılmaz', (_, play) => {
    const fight = fightAt(6);
    play(fight);
    expect(fight.fighters[0].state).toBe('walk');
  });

  it('rakibin önünde durur, onu itmez', () => {
    const fight = fightAt(1.2);
    const [me, rival] = fight.fighters;
    const at = rival.x;
    tapTwice(fight, 'right');
    run(fight, DASH.forward.frames);
    expect(rival.x).toBeCloseTo(at, 5);
    expect(rival.x - me.x).toBeCloseTo(2 * BODY.halfWidth, 2);
  });

  it('erken basılan vuruş hatırlanır, atılma kesilince çıkar', () => {
    for (const [button, attack] of [['punch', 'punch'], ['grab', 'grab'], ['kick', 'kick']] as const) {
      const fight = fightAt(3);
      const [me] = fight.fighters;
      tapTwice(fight, 'right');
      run(fight, 1);
      run(fight, 1, [button]);
      expect(me.state).toBe('dash');
      run(fight, DASH.commit - 2);
      expect([me.state, me.attack]).toEqual(['attack', attack]);
    }
  });

  it('ortasından sonra blokla kesilebilir', () => {
    const fight = fightAt(3);
    const [me] = fight.fighters;
    tapTwice(fight, 'right');
    run(fight, DASH.commit - 1, ['block']);
    expect(me.state).toBe('dash');
    run(fight, 1, ['block']);
    expect(me.state).toBe('block');
  });

  it('atılıp tutmak uzaktaki rakibe yetişir', () => {
    const fight = fightAt(1.9);
    tapTwice(fight, 'right');
    run(fight, 1, ['grab']);
    run(fight, DASH.commit + ATTACKS.grab.startup + ATTACKS.grab.active);
    expect(fight.hold).not.toBeNull();
  });
});
